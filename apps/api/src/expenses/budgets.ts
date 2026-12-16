import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { Prisma } from '@prisma/client';
import { IsIn, IsOptional, IsInt, Length, Matches } from 'class-validator';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { settingFor } from '../people/probation';
import { ScopeUser, buildViewer, tenantWide } from '../access/scope';

// Answer 3313 (1): expense budgets per category, department, cost centre or person, for a period, in one currency.
//   check     expense.budget.check: off (default), warn (a flag for the approver), or block (the claim cannot be sent
//             over the budget). expense.budget.warn_pct (default 80): the flag comes once a budget is that full.
//   actual    the lines of claims sent, approved or partly approved (the approved amount once decided), dated in the
//             period, in the budget's currency. shortcut: a department or cost-centre budget counts the people now in it
//             (their current job), not where they were on the bill's date; upgrade when people move often mid-period.
//   who       writing needs expense.policy.manage; finance (expense.finance.review, expense.payout.manage) sees every
//             budget against actual; a manager sees the budgets of their direct reports (person, department, cost centre).

export const BUDGET_SCOPES = ['category', 'department', 'cost_centre', 'employee'] as const;
type Scope = (typeof BUDGET_SCOPES)[number];
const COUNTED = ['submitted', 'approved', 'partly_approved'];
const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const ANY = { legalEntityId: '00000000-0000-0000-0000-000000000000' };
type Budget = Prisma.ExpenseBudgetGetPayload<object>;
type LineLike = { categoryCode: string; spentOn: Date; claimed: Prisma.Decimal; approved: Prisma.Decimal | null };

export class BudgetDto {
  @IsIn(BUDGET_SCOPES)
  scopeType!: Scope;

  @Length(1, 80)
  scopeKey!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fromOn!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  toOn!: string;

  @Matches(/^\d{1,12}(\.\d{1,2})?$/, { message: 'Enter the budget, for example 50000.' })
  amount!: string;
}

export class BudgetChangeDto {
  @Matches(/^\d{1,12}(\.\d{1,2})?$/, { message: 'Enter the budget, for example 50000.' })
  amount!: string;

  @IsInt()
  version!: number;

  @IsOptional()
  @IsIn(['end'])
  action?: 'end';
}

/** The person's current department and main cost centre (the largest share). */
async function placeOf(tx: Tx, org: string, employeeId: string) {
  const today = asDate(todayIst());
  const a = await tx.employeeAssignment.findFirst({ where: { organizationId: org, employeeId, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, orderBy: { validFrom: 'desc' }, select: { id: true, departmentId: true } });
  if (!a) return { departmentId: null, costCentreId: null };
  const cc = await tx.assignmentCostCentre.findFirst({ where: { organizationId: org, assignmentId: a.id }, orderBy: { percent: 'desc' }, select: { costCentreId: true } });
  return { departmentId: a.departmentId, costCentreId: cc?.costCentreId ?? null };
}

/** The people a department or cost-centre budget covers now. */
async function peopleIn(tx: Tx, org: string, b: Pick<Budget, 'scopeType' | 'scopeKey'>): Promise<string[] | null> {
  if (b.scopeType === 'employee') return [b.scopeKey];
  if (b.scopeType === 'category') return null;
  const today = asDate(todayIst());
  const live = { organizationId: org, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] };
  if (b.scopeType === 'department') return (await tx.employeeAssignment.findMany({ where: { ...live, departmentId: b.scopeKey }, select: { employeeId: true } })).map((x) => x.employeeId);
  const ccs = await tx.assignmentCostCentre.findMany({ where: { organizationId: org, costCentreId: b.scopeKey }, select: { assignmentId: true } });
  return (await tx.employeeAssignment.findMany({ where: { ...live, id: { in: ccs.map((x) => x.assignmentId) } }, select: { employeeId: true } })).map((x) => x.employeeId);
}

/** What the budget has used: counted claims' lines in its period, optionally leaving one claim out. */
export async function budgetUsed(tx: Tx, org: string, b: Budget, leaveOut: string | null = null) {
  const people = await peopleIn(tx, org, b);
  const claims = await tx.expenseClaim.findMany({ where: { organizationId: org, currency: b.currency, status: { in: COUNTED }, ...(people ? { employeeId: { in: people } } : {}), ...(leaveOut ? { id: { not: leaveOut } } : {}) }, select: { id: true } });
  const lines = await tx.expenseLine.findMany({ where: { organizationId: org, removedAt: null, claimId: { in: claims.map((x) => x.id) }, spentOn: { gte: b.fromOn, lte: b.toOn }, ...(b.scopeType === 'category' ? { categoryCode: b.scopeKey } : {}) }, select: { claimed: true, approved: true } });
  return lines.reduce((t, l) => t.plus(l.approved ?? l.claimed), D(0));
}

/**
 * The budget check of one claim (run with the claim's other checks): each budget the claim touches, with this claim's
 * lines added. Warn: a flag at the warning percent and over. Block: over the budget is a blocker.
 */
export async function budgetCheck(tx: Tx, c: CompanyContext, claim: { id: string; employeeId: string; currency: string; legalEntityId: string }, lines: LineLike[]) {
  const flags: { kind: 'budget'; detail: string; lineId: null }[] = [];
  const blockers: { lineId: null; text: string }[] = [];
  const mode = await settingFor(tx, c, 'expense.budget.check', { legalEntityId: claim.legalEntityId });
  if (mode === 'off' || !lines.length) return { flags, blockers };
  const warn = Number(await settingFor(tx, c, 'expense.budget.warn_pct', { legalEntityId: claim.legalEntityId }));
  const org = c.organizationId;
  const place = await placeOf(tx, org, claim.employeeId);
  const dates = lines.map((l) => l.spentOn);
  const min = new Date(Math.min(...dates.map((d) => d.getTime())));
  const max = new Date(Math.max(...dates.map((d) => d.getTime())));
  const keys: Prisma.ExpenseBudgetWhereInput[] = [
    { scopeType: 'category', scopeKey: { in: [...new Set(lines.map((l) => l.categoryCode))] } },
    { scopeType: 'employee', scopeKey: claim.employeeId },
    ...(place.departmentId ? [{ scopeType: 'department', scopeKey: place.departmentId }] : []),
    ...(place.costCentreId ? [{ scopeType: 'cost_centre', scopeKey: place.costCentreId }] : []),
  ];
  const budgets = await tx.expenseBudget.findMany({ where: { organizationId: org, endedAt: null, currency: claim.currency, fromOn: { lte: max }, toOn: { gte: min }, OR: keys } });
  for (const b of budgets) {
    const mine = lines.filter((l) => l.spentOn >= b.fromOn && l.spentOn <= b.toOn && (b.scopeType !== 'category' || l.categoryCode === b.scopeKey)).reduce((t, l) => t.plus(l.approved ?? l.claimed), D(0));
    if (mine.isZero()) continue;
    const used = (await budgetUsed(tx, org, b, claim.id)).plus(mine);
    const pct = used.div(b.amount).mul(100);
    const text = `${b.label} budget ${iso(b.fromOn)} to ${iso(b.toOn)}: ${b.currency} ${used.toFixed(2)} of ${b.currency} ${b.amount.toFixed(2)} with this claim (${pct.toFixed(0)} %).`;
    if (used.gt(b.amount) && mode === 'block') blockers.push({ lineId: null, text: `This claim takes the ${text} Your company does not allow claims over the budget.`.replace('takes the ', 'goes over the ') });
    else if (pct.gte(warn)) flags.push({ kind: 'budget', detail: used.gt(b.amount) ? `Over the ${text}` : text, lineId: null });
  }
  return { flags, blockers };
}

@Injectable()
export class ExpenseBudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  private viewer(user: ScopeUser) {
    return buildViewer(this.prisma, this.tenantPrisma, user, ['expense.policy.manage', 'expense.finance.review', 'expense.payout.manage']);
  }

  /** Budget against actual: finance sees all; a manager sees their direct reports' person, department and cost-centre budgets. */
  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const mode = await settingFor(tx, c, 'expense.budget.check', ANY);
      const finance = !v.actingForOther && ['expense.policy.manage', 'expense.finance.review', 'expense.payout.manage'].some((k) => tenantWide(v, k));
      const canEdit = !v.actingForOther && tenantWide(v, 'expense.policy.manage');
      let rows = await tx.expenseBudget.findMany({ where: { organizationId: org, endedAt: null }, orderBy: [{ fromOn: 'desc' }, { label: 'asc' }] });
      if (!finance) {
        const me = v.userId ? await tx.employee.findFirst({ where: { organizationId: org, userId: v.userId }, select: { id: true } }) : null;
        const today = asDate(todayIst());
        const reports = me ? (await tx.employeeAssignment.findMany({ where: { organizationId: org, managerEmployeeId: me.id, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, select: { employeeId: true } })).map((x) => x.employeeId) : [];
        if (!reports.length) throw new ForbiddenException('Budgets are for finance and managers.');
        const places = await Promise.all(reports.map((r) => placeOf(tx, org, r)));
        const mine = new Set([...reports, ...places.flatMap((p) => [p.departmentId, p.costCentreId]).filter((x): x is string => Boolean(x))]);
        rows = rows.filter((b) => b.scopeType !== 'category' && mine.has(b.scopeKey));
      }
      const warn = Number(await settingFor(tx, c, 'expense.budget.warn_pct', ANY));
      const out = [];
      for (const b of rows) {
        const used = await budgetUsed(tx, org, b);
        out.push({ id: b.id, scopeType: b.scopeType, scopeKey: b.scopeKey, label: b.label, fromOn: iso(b.fromOn), toOn: iso(b.toOn), amount: b.amount.toFixed(2), currency: b.currency, used: used.toFixed(2), left: b.amount.minus(used).toFixed(2), pct: Number(used.div(b.amount).mul(100).toFixed(0)), version: b.version });
      }
      // What a budget can be for (only to those who set budgets).
      const options = canEdit
        ? {
            category: (await tx.expenseCategory.findMany({ where: { organizationId: org, active: true, kind: 'spend' }, select: { code: true, name: true }, orderBy: { name: 'asc' } })).map((x) => ({ value: x.code, label: x.name })),
            department: (await tx.department.findMany({ where: { organizationId: org }, select: { id: true, name: true }, orderBy: { name: 'asc' } })).map((x) => ({ value: x.id, label: x.name })),
            cost_centre: (await tx.costCentre.findMany({ where: { organizationId: org }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } })).map((x) => ({ value: x.id, label: `${x.name} (${x.code})` })),
          }
        : null;
      return { mode, warnPct: warn, canEdit, options, budgets: out };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: BudgetDto) {
    const v = await this.viewer(user);
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (v.actingForOther || !tenantWide(v, 'expense.policy.manage')) throw new ForbiddenException('Setting budgets needs expense.policy.manage for the whole company.');
      if (dto.toOn < dto.fromOn) throw new BadRequestException({ statusCode: 400, message: 'The period ends before it starts.', fieldErrors: { toOn: 'The period ends before it starts.' } });
      if (D(dto.amount).lte(0)) throw new BadRequestException({ statusCode: 400, message: 'Enter a budget above zero.', fieldErrors: { amount: 'Enter a budget above zero.' } });
      const label = await this.labelOf(tx, org, dto.scopeType, dto.scopeKey);
      const entity = await tx.legalEntity.findFirst({ where: { organizationId: org, isDefault: true }, select: { currency: true } });
      const currency = entity?.currency ?? 'INR';
      if (await tx.expenseBudget.findFirst({ where: { organizationId: org, endedAt: null, scopeType: dto.scopeType, scopeKey: dto.scopeKey, currency, fromOn: { lte: asDate(dto.toOn) }, toOn: { gte: asDate(dto.fromOn) } }, select: { id: true } }))
        throw new ConflictException('There is already a budget for this in that period. Change it instead.');
      const b = await tx.expenseBudget.create({ data: { organizationId: org, scopeType: dto.scopeType, scopeKey: dto.scopeKey, label, fromOn: asDate(dto.fromOn), toOn: asDate(dto.toOn), amount: D(dto.amount), currency, createdBy: v.userId } });
      await audit(tx, c, 'expense.budget.created', 'expense_budget', b.id, { scope: dto.scopeType, key: dto.scopeKey, from: dto.fromOn, to: dto.toOn, amount: dto.amount });
    });
    return this.list(ctx, user);
  }

  async change(ctx: TenantContext, user: ScopeUser, id: string, dto: BudgetChangeDto) {
    const v = await this.viewer(user);
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (v.actingForOther || !tenantWide(v, 'expense.policy.manage')) throw new ForbiddenException('Changing budgets needs expense.policy.manage for the whole company.');
      const b = await tx.expenseBudget.findFirst({ where: { organizationId: c.organizationId, id, endedAt: null } });
      if (!b) throw new NotFoundException('No such budget.');
      const n = await tx.expenseBudget.updateMany({ where: { id, version: dto.version, endedAt: null }, data: dto.action === 'end' ? { endedAt: new Date(), endedBy: v.userId, version: { increment: 1 } } : { amount: D(dto.amount), version: { increment: 1 } } });
      if (!n.count) throw new ConflictException('Someone changed this budget a moment ago. Reload and try again.');
      await audit(tx, c, dto.action === 'end' ? 'expense.budget.ended' : 'expense.budget.changed', 'expense_budget', id, { from: b.amount.toFixed(2), to: dto.amount });
    });
    return this.list(ctx, user);
  }

  /** People to set a budget for (name or employee code), for those who set budgets. */
  async people(ctx: TenantContext, user: ScopeUser, q: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (v.actingForOther || !tenantWide(v, 'expense.policy.manage')) throw new ForbiddenException('Setting budgets needs expense.policy.manage for the whole company.');
      const org = c.organizationId;
      const s = q.trim().slice(0, 60);
      if (s.length < 2) return [];
      const codes = await tx.employment.findMany({ where: { organizationId: org, employeeCode: { startsWith: s, mode: 'insensitive' }, exitedOn: null }, select: { employeeId: true }, take: 20 });
      const rows = await tx.employee.findMany({ where: { organizationId: org, OR: [{ givenName: { startsWith: s, mode: 'insensitive' } }, { familyName: { startsWith: s, mode: 'insensitive' } }, { preferredName: { startsWith: s, mode: 'insensitive' } }, { id: { in: codes.map((x) => x.employeeId) } }] }, select: { id: true, givenName: true, familyName: true, preferredName: true }, take: 20, orderBy: { givenName: 'asc' } });
      return rows.map((e) => ({ id: e.id, name: [e.preferredName || e.givenName, e.familyName].filter(Boolean).join(' '), code: null }));
    });
  }

  /** The words for the budget's scope, checked to exist in the company. */
  private async labelOf(tx: Tx, org: string, scope: Scope, key: string) {
    const bad = () => new BadRequestException({ statusCode: 400, message: 'Choose what the budget is for.', fieldErrors: { scopeKey: 'Choose what the budget is for.' } });
    const uuid = /^[0-9a-f-]{36}$/i.test(key);
    if (scope === 'category') return (await tx.expenseCategory.findFirst({ where: { organizationId: org, code: key, active: true }, select: { name: true } }))?.name ?? Promise.reject(bad());
    if (!uuid) throw bad();
    if (scope === 'department') return (await tx.department.findFirst({ where: { organizationId: org, id: key }, select: { name: true } }))?.name ?? Promise.reject(bad());
    if (scope === 'cost_centre') return (await tx.costCentre.findFirst({ where: { organizationId: org, id: key }, select: { name: true } }))?.name ?? Promise.reject(bad());
    const e = await tx.employee.findFirst({ where: { organizationId: org, id: key }, select: { givenName: true, familyName: true, preferredName: true } });
    if (!e) throw bad();
    return [e.preferredName || e.givenName, e.familyName].filter(Boolean).join(' ');
  }
}

// GET   expenses/budgets       budget against actual (finance: all; a manager: their reports')
// POST  expenses/budgets       set a budget (expense.policy.manage)
// PATCH expenses/budgets/:id   change the amount, or end it (with the version)
@Controller('expenses')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ExpenseBudgetsController {
  constructor(private readonly budgets: ExpenseBudgetsService) {}

  @Get('budgets')
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.budgets.list(ctx, req.user as ScopeUser);
  }

  @Get('budgets/people')
  @RequirePermissions('expense.policy.manage')
  people(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query('q') q = '') {
    return this.budgets.people(ctx, req.user as ScopeUser, String(q));
  }

  @Post('budgets')
  @RequirePermissions('expense.policy.manage')
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: BudgetDto) {
    return this.budgets.create(ctx, req.user as ScopeUser, dto);
  }

  @Patch('budgets/:id')
  @RequirePermissions('expense.policy.manage')
  change(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BudgetChangeDto) {
    return this.budgets.change(ctx, req.user as ScopeUser, id, dto);
  }
}
