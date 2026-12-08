import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import type { ScopeUser, Viewer } from '../access/scope';
import { NotificationsService } from '../notifications/notifications.service';
import { StatutoryRulesService } from '../statutory/statutory.service';
import { StatutoryError, inForce, type RuleSet } from '../statutory/evaluator';
import { asDate, dateOf, monthRange } from '../time/time-core';
import { calculatePayslip } from './calc';
import { monthRun } from './month-run';
import { nextMonth, taxYearOf } from './tax';
import { groupOf, periodDates } from './pay-dates';
import { PayRunsService } from './runs.service';
import { FNF_COMPONENTS } from './starter';
import { PayKey, entitiesFor, payScope, payViewer, requireSelf } from './pay-access';
import type { ConfirmBaseDto, OffcycleItemDto, OverpaymentDto, WorksheetApproveDto, WorksheetCreateDto } from './dto-5g';

// YX-HIS-08: an approved payslip never changes (payroll 5c trigger); a difference is paid or recovered in a later run.
// Batch 5g (M03-BUILD-DESIGN §5.8, PAY-7.01 … 7.03, 7.07):
//   off-cycle items   what a bonus, arrears, correction or payment run pays (the run's approval is the usual one);
//   arrears           per month and component, corrected − as-paid: the corrected pay is worked out again by the same
//                     engine from today's records; as-paid is the approved payslips (plus arrears already approved), else
//                     the imported history, else it is missing and someone confirms it with a reason. Approved by someone
//                     other than its maker: what is owed is paid as one-time pay under the same components (so PF, ESI and
//                     tax follow their flags); what was overpaid becomes a recovery the employee must agree to;
//   proposals         a rule set published for a past date that differs from what approved payslips used: one proposal per
//                     legal entity and rule version, accepted (worksheets for each person) or dismissed with a reason;
//   overpayments      a recovery plan by instalments, recovered only with the employee's consent, within the deduction
//                     limits; the rest written off by someone else (step-up); cross-year ones are flagged for tax.

const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x);
/** One decision at a time on a record (two approvals at once would pay twice). */
const lock = (tx: Tx, key: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
const NIL = '00000000-0000-0000-0000-000000000000';
const EDITABLE = ['draft', 'calculated', 'in_review', 'reopened'];
/** A regular run past its draft: its items are fixed, so nothing new is paid into its month. */
const PAST_DRAFT = ['calculating', 'calculated', 'in_review', 'submitted', 'approved', 'paid'];
// Founder decisions 5g-D6 / 5g-D7 (12 Oct 2026, M03 §19.9): worksheets carry PF, ESI, PT and LWF too; the employee share
// owed is recovered only with consent (like an overpayment), one deducted too much is refunded, and the employer share is
// the company's cost (shown on the worksheet). The tax of an earlier-year overpayment (revised Form 16, s.89) is handled
// by hand for the pilot; such recoveries are listed (crossYear).
const NOT_PAY = ['IN.TDS', 'IN.TAXDED'];
type Kind = 'earning' | 'deduction' | 'employer';
/** Which statutory lines a worksheet carries: the employee and employer shares of PF, ESI, PT and LWF. */
const EMPLOYEE_SHARE = ['pf_employee', 'esi_employee', 'pt', 'lwf_employee'];
const EMPLOYER_SHARE = ['pf_employer', 'esi_employer', 'lwf_employer'];
const EMPLOYER_LINES = ['eps_employer', 'edli_employer', 'pf_admin'];
/** The employee's net position (pay owed less contributions owed) and the company's extra cost. */
const totalsOf = (lines: { kind: string; difference: Prisma.Decimal | null }[]) => ({
  total: lines.reduce((t, l) => (l.difference === null || l.kind === 'employer' ? t : l.kind === 'deduction' ? t.sub(l.difference) : t.add(l.difference)), D(0)),
  employerCost: lines.reduce((t, l) => (l.difference !== null && l.kind === 'employer' ? t.add(l.difference) : t), D(0)),
});
/** E3: which "recalculate when" switch a trigger reads (answer 2651; LOP is not a trigger, 2786). */
export type Trigger = 'salary' | 'joining';
/** Drafts made by a trigger or an accepted proposal: a newer draft over the same months replaces them. */
const SYSTEM = ['rule', 'salary', 'joining'];
type Carried = { asPaid: Prisma.Decimal; confirmedBy: string | null; confirmReason: string | null };
type Line = { period: string; componentCode: string; asPaid: Prisma.Decimal | null; corrected: Prisma.Decimal; difference: Prisma.Decimal | null; baseSource: string; kind: Kind; confirmedBy: string | null; confirmReason: string | null };
const months = (from: string, to: string) => {
  const out: string[] = [];
  for (let m = from; m <= to; m = nextMonth(m)) out.push(m);
  return out;
};

/** Approved payslips whose rule versions are no longer the ones in force for their month, by statute and new version. */
export function staleRuleUses(slips: { employeeId: string; month: string; ruleVersions: Record<string, string>; on?: string }[], rules: readonly RuleSet[]) {
  const found = new Map<string, { statute: string; jur: string; version: string; periods: Set<string>; employees: Set<string> }>();
  for (const s of slips)
    for (const [k, used] of Object.entries(s.ruleVersions ?? {})) {
      const [statute, jur] = k.split('|');
      if (NOT_PAY.includes(statute)) continue;
      // The rule in force on the payslip's own last day (a weekly part of a month ends before the month does): a rule from
      // 17 Sep never touches a part that ended on 14 Sep.
      const now = inForce(rules, statute, [jur], s.on ?? monthRange(s.month).to);
      if (!now || now.version === used) continue;
      const key = `${statute}|${jur}|${now.version}`;
      const x = found.get(key) ?? { statute, jur, version: now.version, periods: new Set<string>(), employees: new Set<string>() };
      x.periods.add(s.month);
      x.employees.add(s.employeeId);
      found.set(key, x);
    }
  return [...found.values()].map((x) => ({ statute: x.statute, jurisdiction: x.jur, version: x.version, periods: [...x.periods].sort(), employees: [...x.employees].sort() }));
}

@Injectable()
export class ArrearsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly rules: StatutoryRulesService,
    private readonly runs: PayRunsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async viewer(user: ScopeUser) {
    const v = await payViewer(this.prisma, this.tenantPrisma, user);
    requireSelf(v);
    return v;
  }

  private async scoped(tx: Tx, c: CompanyContext, v: Viewer, keys: PayKey[]) {
    const ids = [...new Set((await Promise.all(keys.map((k) => entitiesFor(tx, c, v, k)))).flat())];
    await payScope(tx, ids);
    return ids;
  }

  /** The person's employment in one of the entities (the latest). */
  private async employment(tx: Tx, org: string, employeeId: string, entityIds: string[]) {
    const em = await tx.employment.findFirst({ where: { organizationId: org, employeeId, legalEntityId: { in: entityIds } }, orderBy: { joinedOn: 'desc' } });
    if (!em) throw new NotFoundException('Not found');
    return em;
  }

  // ------------------------------------------------------------------------------------------ off-cycle items (PAY-7.01)

  async addItem(ctx: TenantContext, user: ScopeUser, runId: string, dto: OffcycleItemDto) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const ids = await this.scoped(tx, c, v, ['payroll.offcycle.prepare']);
      const run = await tx.payrollRun.findFirst({ where: { organizationId: org, id: runId } });
      if (!run || !ids.includes(run.legalEntityId) || run.runType !== 'offcycle') throw new NotFoundException('Not found');
      if (run.offcycleKind === 'fnf') throw new ConflictException('F&F lines are changed on the settlement.');
      if (!EDITABLE.includes(run.status)) throw new ConflictException(`A ${run.status} run takes no new items.`);
      const em = await this.employment(tx, org, dto.employeeId, [run.legalEntityId]);
      const comp = await tx.payComponent.findFirst({ where: { organizationId: org, code: dto.componentCode, status: 'active' } });
      if (!comp || comp.statutory || !['earning', 'deduction'].includes(comp.kind)) throw new BadRequestException('Choose an earning or deduction component (not a statutory one).');
      const row = await tx.oneTimePay.create({
        data: {
          organizationId: org,
          legalEntityId: run.legalEntityId,
          employeeId: em.employeeId,
          employmentId: em.id,
          componentCode: comp.code,
          amount: dto.amount,
          periodStart: run.periodStart,
          reason: dto.reason,
          label: dto.label ?? null,
          status: 'approved',
          runId: run.id,
          createdBy: v.userId!,
        },
      });
      await audit(tx, c, 'payroll.offcycle.item_added', 'payroll_run', run.id, { itemId: row.id, employeeId: em.employeeId, componentCode: comp.code, amount: dto.amount, reason: dto.reason });
      return { id: row.id };
    });
  }

  /** PAY-11 Bonus (and every non-F&F off-cycle run): the run's own lines, per person, as the design's table shows them. */
  async items(ctx: TenantContext, user: ScopeUser, runId: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.offcycle.prepare', 'payroll.run.view', 'payroll.run.approve']);
      const run = await tx.payrollRun.findFirst({ where: { organizationId: c.organizationId, id: runId } });
      if (!run || !ids.includes(run.legalEntityId) || run.runType !== 'offcycle') throw new NotFoundException('Not found');
      const rows = await tx.oneTimePay.findMany({ where: { organizationId: c.organizationId, runId: run.id, status: 'approved' }, orderBy: { createdAt: 'asc' }, take: 5000 });
      return rows.map((r) => ({ id: r.id, employeeId: r.employeeId, componentCode: r.componentCode, label: r.label, amount: r.amount.toFixed(2), reason: r.reason, held: r.holdReason }));
    });
  }

  /**
   * PAY-05 "Add one-time pay · effect summary": the month worked out by the payroll calculator with and without the item,
   * so gross, PF, ESI, TDS and net pay change by exactly what the run would do (today's records and rules; nothing saved).
   */
  async oneTimeEffect(ctx: TenantContext, user: ScopeUser, dto: { employeeId: string; componentCode: string; amount: string; month: string }) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const ids = await this.scoped(tx, c, v, ['payroll.input.manage']);
      const em = await this.employment(tx, org, dto.employeeId, ids);
      const comp = await tx.payComponent.findFirst({ where: { organizationId: org, code: dto.componentCode, status: 'active' } });
      if (!comp || comp.statutory || !['earning', 'deduction', 'reimbursement'].includes(comp.kind)) throw new BadRequestException('Choose an earning, deduction or reimbursement component (not a statutory one).');
      const rules = await this.rules.published();
      const run = await monthRun(tx, org, em, dto.month, v.userId!);
      let before: ReturnType<typeof calculatePayslip>, after: ReturnType<typeof calculatePayslip>;
      try {
        const snap = await this.runs.snapshot(tx, c, run, em.id, rules);
        before = calculatePayslip(snap, rules);
        after = calculatePayslip({ ...snap, oneTime: [...snap.oneTime, { id: NIL, code: comp.code, amount: dto.amount, days: null }] }, rules);
      } catch (e) {
        if (e instanceof StatutoryError || (e as { field?: string }).field) throw new BadRequestException(`${dto.month}: ${(e as Error).message}`);
        throw e;
      }
      const statutes = new Map((await tx.payComponent.findMany({ where: { organizationId: org, statutory: { not: null } }, select: { code: true, statutory: true } })).map((x) => [x.code, x.statutory!]));
      type Result = ReturnType<typeof calculatePayslip>;
      const total = (r: Result, st: string[]) => r.lines.filter((l) => st.includes(statutes.get(l.code) ?? '')).reduce((t, l) => t.add(l.amount), D(0));
      const diff = (...st: string[]) => total(after, st).sub(total(before, st)).toFixed(2);
      return {
        month: dto.month,
        component: { code: comp.code, name: comp.name, kind: comp.kind },
        gross: D(after.gross).sub(before.gross).toFixed(2),
        pfEmployee: diff('pf_employee'),
        pfEmployer: diff('pf_employer'),
        esiEmployee: diff('esi_employee'),
        esiEmployer: diff('esi_employer'),
        esiCovered: total(after, ['esi_employee']).gt(0),
        tds: diff('tds'),
        net: D(after.net).sub(before.net).toFixed(2),
      };
    });
  }

  async removeItem(ctx: TenantContext, user: ScopeUser, runId: string, itemId: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.offcycle.prepare']);
      const run = await tx.payrollRun.findFirst({ where: { organizationId: c.organizationId, id: runId } });
      const row = run ? await tx.oneTimePay.findFirst({ where: { organizationId: c.organizationId, id: itemId, runId: run.id, status: 'approved' } }) : null;
      if (!run || !row || !ids.includes(run.legalEntityId) || run.offcycleKind === 'fnf') throw new NotFoundException('Not found');
      if (!EDITABLE.includes(run.status)) throw new ConflictException(`A ${run.status} run keeps its items.`);
      await tx.oneTimePay.update({ where: { id: row.id }, data: { status: 'cancelled' } });
      await audit(tx, c, 'payroll.offcycle.item_removed', 'payroll_run', run.id, { itemId: row.id });
      return { id: row.id, status: 'cancelled' };
    });
  }

  // ------------------------------------------------------------------------------------------ arrears worksheets (PAY-7.02)

  /** 2850: whoever approved the salary change a worksheet was drafted from (sources 'salary' and 'change'), else null. */
  private async changeApprover(tx: Tx, org: string, w: Prisma.ArrearsWorksheetGetPayload<object>): Promise<string | null> {
    if (!w.sourceRef || (w.source !== 'salary' && w.source !== 'change')) return null;
    const ch = await tx.employeeChange.findFirst({ where: { organizationId: org, id: w.sourceRef }, select: { decidedBy: true } });
    return ch?.decidedBy ?? null;
  }

  private async sheetView(tx: Tx, org: string, w: Prisma.ArrearsWorksheetGetPayload<object>) {
    const lines = await tx.arrearsWorksheetLine.findMany({ where: { organizationId: org, worksheetId: w.id }, orderBy: [{ period: 'asc' }, { componentCode: 'asc' }] });
    const changeApprovedBy = await this.changeApprover(tx, org, w);
    return {
      id: w.id,
      employeeId: w.employeeId,
      source: w.source,
      sourceRef: w.sourceRef,
      from: dateOf(w.fromMonth).slice(0, 7),
      to: dateOf(w.toMonth).slice(0, 7),
      status: w.status,
      total: w.total.toFixed(2),
      employerCost: w.employerCost.toFixed(2),
      reason: w.reason,
      payMonth: w.payMonth ? dateOf(w.payMonth).slice(0, 7) : null,
      runId: w.runId,
      createdBy: w.createdBy,
      changeApprovedBy,
      approvedBy: w.approvedBy,
      discardReason: w.discardReason,
      missing: lines.filter((l) => l.baseSource === 'missing').length,
      lines: lines.map((l) => ({
        id: l.id,
        period: dateOf(l.period).slice(0, 7),
        componentCode: l.componentCode,
        kind: l.kind,
        asPaid: l.asPaid?.toFixed(2) ?? null,
        corrected: l.corrected.toFixed(2),
        difference: l.difference?.toFixed(2) ?? null,
        base: l.baseSource,
        confirmReason: l.confirmReason,
      })),
    };
  }

  /**
   * One person's worksheet lines over the months, not saved: corrected (the engine on today's records) less as paid.
   * `trigger` leaves out the components whose "recalculate when" switch is off for it (E3, answer 2651); `carried` are
   * bases someone confirmed by hand on a draft this one replaces (E3: a re-draft never wipes them).
   */
  private async linesFor(tx: Tx, c: CompanyContext, by: string, em: Prisma.EmploymentGetPayload<object>, list: string[], trigger: Trigger | undefined, carried: Map<string, Carried>) {
    const org = c.organizationId;
    const rules = await this.rules.published();
    const comps = await tx.payComponent.findMany({ where: { organizationId: org }, select: { code: true, statutory: true, arrearsOnSalaryChange: true, arrearsOnJoining: true } });
    const kindOf = new Map<string, Kind>([...comps.filter((x) => x.statutory && [...EMPLOYEE_SHARE, ...EMPLOYER_SHARE].includes(x.statutory)).map((x) => [x.code, EMPLOYEE_SHARE.includes(x.statutory!) ? 'deduction' : 'employer'] as [string, Kind]), ...EMPLOYER_LINES.map((x) => [x, 'employer'] as [string, Kind])]);
    const off = new Set(trigger ? comps.filter((x) => !(trigger === 'salary' ? x.arrearsOnSalaryChange : x.arrearsOnJoining)).map((x) => x.code) : []);
    const kind = (code: string, lineKind?: string): Kind | null => (off.has(code) ? null : (kindOf.get(code) ?? (lineKind === undefined || lineKind === 'earning' ? 'earning' : null)));
    const rows: Line[] = [];
    for (const m of list) {
      const { from: ms, to: me } = monthRange(m);
      if (dateOf(em.joinedOn) > me || (em.exitedOn && dateOf(em.exitedOn) < ms)) continue;
      const run = await monthRun(tx, org, em, m, by);
      let corrected: Map<string, Prisma.Decimal>;
      try {
        // E3 review item 7: ESI coverage of the period's first month comes from that month's approved payslip, not today's wage.
        const r = calculatePayslip(await this.runs.snapshot(tx, c, run, em.id, rules, undefined, true, true), rules);
        corrected = new Map();
        for (const l of r.lines) if (kind(l.code, l.kind)) corrected.set(l.code, (corrected.get(l.code) ?? D(0)).add(l.amount));
      } catch (e) {
        if (e instanceof StatutoryError || (e as { field?: string }).field) throw new BadRequestException(`${m}: ${(e as Error).message}`);
        throw e;
      }
      // As paid: the approved regular payslip of the month (off-cycle pay is outside it), and arrears for the month approved
      // earlier; else the imported history.
      const slips = await tx.payslip.findMany({ where: { organizationId: org, employmentId: em.id, periodStart: asDate(ms), status: 'approved', runType: 'regular' }, select: { id: true } });
      const paid = new Map<string, Prisma.Decimal>();
      const put = (code: string, x: Prisma.Decimal.Value) => paid.set(code, (paid.get(code) ?? D(0)).add(x));
      let base: 'payslip' | 'import' | 'missing' = 'missing';
      if (slips.length) {
        base = 'payslip';
        for (const l of await tx.payslipLine.findMany({ where: { organizationId: org, payslipId: { in: slips.map((s) => s.id) } } })) if (kind(l.componentCode, l.kind)) put(l.componentCode, l.amount);
      } else {
        const imported = await tx.asPaidLine.findMany({ where: { organizationId: org, employmentId: em.id, periodStart: asDate(ms) } });
        if (imported.length) {
          base = 'import';
          for (const l of imported) if (kind(l.componentCode)) put(l.componentCode, l.amount);
        }
      }
      if (base !== 'missing') {
        const earlier = await tx.arrearsWorksheetLine.findMany({
          where: {
            organizationId: org,
            employeeId: em.employeeId,
            period: asDate(ms),
            difference: { not: null },
            worksheetId: { in: (await tx.arrearsWorksheet.findMany({ where: { organizationId: org, employmentId: em.id, status: 'approved' }, select: { id: true } })).map((x) => x.id) },
          },
        });
        for (const l of earlier) if (kind(l.componentCode)) put(l.componentCode, l.difference!);
      }
      for (const code of [...new Set([...corrected.keys(), ...paid.keys()])].sort()) {
        const cor = corrected.get(code) ?? D(0);
        const kept = base === 'missing' ? carried.get(`${ms}|${code}`) : undefined;
        const asPaid = kept ? kept.asPaid : base === 'missing' ? null : (paid.get(code) ?? D(0));
        if (asPaid && cor.eq(asPaid)) continue;
        rows.push({ period: ms, componentCode: code, asPaid, corrected: cor, difference: asPaid ? cor.sub(asPaid) : null, baseSource: kept ? 'confirmed' : base, kind: kind(code)!, confirmedBy: kept?.confirmedBy ?? null, confirmReason: kept?.confirmReason ?? null });
      }
    }
    return rows;
  }

  private checkMonths(from: string, to: string) {
    if (from > to) throw new BadRequestException('The first month is after the last.');
    if (to > todayIst().slice(0, 7)) throw new BadRequestException('Arrears are for months already paid, not future ones.');
    const list = months(from, to);
    if (list.length > 36) throw new BadRequestException('Arrears go back at most 36 months at a time.');
    return list;
  }

  /** E3 "impact preview" (answer 2652): what a worksheet would come to, nothing saved. */
  async previewIn(tx: Tx, c: CompanyContext, by: string, em: Prisma.EmploymentGetPayload<object>, from: string, to: string, trigger?: Trigger) {
    const rows = await this.linesFor(tx, c, by, em, this.checkMonths(from, to), trigger, new Map());
    return { ...totalsOf(rows), lines: rows.length };
  }

  /** Works out one person's worksheet (in the caller's transaction, the pay guard open for the entity). */
  async worksheetIn(
    tx: Tx,
    c: CompanyContext,
    by: string,
    em: Prisma.EmploymentGetPayload<object>,
    from: string,
    to: string,
    source: 'change' | 'rule' | 'manual' | 'salary' | 'joining',
    sourceRef: string | null,
    reason: string,
    trigger?: Trigger,
  ) {
    const org = c.organizationId;
    const list = this.checkMonths(from, to);
    // E3 review item 1: one worksheet at a time per employment, and never two open drafts over the same months (both
    // approved, they would pay the same money twice: an open draft's difference is not in the other's as-paid).
    await lock(tx, `arrears-employment:${em.id}`);
    const open = await tx.arrearsWorksheet.findMany({ where: { organizationId: org, employmentId: em.id, status: 'draft', fromMonth: { lte: asDate(`${to}-01`) }, toMonth: { gte: asDate(`${from}-01`) } } });
    // A hand-made draft (by payroll, alone or for a change) is never replaced; a newer draft over a trigger's or a rule's is.
    const hand = open.find((x) => !SYSTEM.includes(x.source));
    if (hand) throw new ConflictException({ statusCode: 409, code: 'OPEN_DRAFT', message: `An open draft worksheet already covers ${dateOf(hand.fromMonth).slice(0, 7)} to ${dateOf(hand.toMonth).slice(0, 7)} for this person. Approve or discard it first.` });
    // E3: a system draft (a salary change, joining date or rule) over the same months is replaced by the new one; bases
    // someone confirmed by hand on it are carried over, never wiped.
    const carried = new Map<string, Carried>();
    for (const x of open) {
      for (const l of await tx.arrearsWorksheetLine.findMany({ where: { organizationId: org, worksheetId: x.id, baseSource: 'confirmed' } }))
        carried.set(`${dateOf(l.period)}|${l.componentCode}`, { asPaid: l.asPaid!, confirmedBy: l.confirmedBy, confirmReason: l.confirmReason });
      await tx.arrearsWorksheet.update({ where: { id: x.id }, data: { status: 'discarded', discardReason: `Replaced by a newer draft (${source === 'joining' ? 'joining date' : source === 'rule' ? 'rule change' : source === 'salary' ? 'salary change' : 'by hand'}); bases confirmed by hand carried over.`, discardedBy: by, discardedAt: new Date(), version: { increment: 1 } } });
      await audit(tx, c, 'payroll.arrears.worksheet_replaced', 'arrears_worksheet', x.id, { source, sourceRef, carried: carried.size });
    }
    const rows = await this.linesFor(tx, c, by, em, list, trigger, carried);
    const { total, employerCost } = totalsOf(rows);
    const w = await tx.arrearsWorksheet.create({
      data: { organizationId: org, legalEntityId: em.legalEntityId, employeeId: em.employeeId, employmentId: em.id, source, sourceRef, fromMonth: asDate(`${from}-01`), toMonth: asDate(`${to}-01`), reason, createdBy: by, total, employerCost },
    });
    if (rows.length)
      await tx.arrearsWorksheetLine.createMany({
        data: rows.map((l) => ({ organizationId: org, legalEntityId: em.legalEntityId, employeeId: em.employeeId, worksheetId: w.id, period: asDate(l.period), componentCode: l.componentCode, asPaid: l.asPaid, corrected: l.corrected, difference: l.difference, baseSource: l.baseSource, kind: l.kind, confirmedBy: l.confirmedBy, confirmReason: l.confirmReason })),
      });
    await audit(tx, c, 'payroll.arrears.worksheet_created', 'arrears_worksheet', w.id, { employeeId: em.employeeId, from, to, source, sourceRef, total: total.toFixed(2), employerCost: employerCost.toFixed(2) });
    return w;
  }

  async createWorksheet(ctx: TenantContext, user: ScopeUser, dto: WorksheetCreateDto) {
    const v = await this.viewer(user);
    return inCompany(
      this.tenantPrisma,
      ctx,
      async (tx, c) => {
        const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve']);
        const em = await this.employment(tx, c.organizationId, dto.employeeId, ids);
        if (dto.changeId && !(await tx.employeeChange.findFirst({ where: { organizationId: c.organizationId, id: dto.changeId, employeeId: em.employeeId }, select: { id: true } })))
          throw new BadRequestException('That change is not this person’s.');
        const w = await this.worksheetIn(tx, c, v.userId!, em, dto.from, dto.to, dto.changeId ? 'change' : 'manual', dto.changeId ?? null, dto.reason);
        return this.sheetView(tx, c.organizationId, w);
      },
      { timeout: 60_000 },
    );
  }

  private async sheetIn(tx: Tx, c: CompanyContext, v: Viewer, id: string) {
    const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve']);
    await lock(tx, `arrears:${id}`);
    const w = await tx.arrearsWorksheet.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!w || !ids.includes(w.legalEntityId)) throw new NotFoundException('Not found');
    return w;
  }

  async worksheets(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve']);
      const rows = await tx.arrearsWorksheet.findMany({ where: { organizationId: c.organizationId, legalEntityId: { in: ids } }, orderBy: { createdAt: 'desc' }, take: 200 });
      return Promise.all(rows.map((w) => this.sheetView(tx, c.organizationId, w)));
    });
  }

  async worksheet(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => this.sheetView(tx, c.organizationId, await this.sheetIn(tx, c, v, id)));
  }

  /** A month with no payslip and no imported history: someone records what was paid, with a reason. */
  async confirmBase(ctx: TenantContext, user: ScopeUser, id: string, dto: ConfirmBaseDto) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.sheetIn(tx, c, v, id);
      if (w.status !== 'draft') throw new ConflictException('Only a draft worksheet changes.');
      const lines = await tx.arrearsWorksheetLine.findMany({ where: { organizationId: org, worksheetId: w.id, period: asDate(`${dto.period}-01`), baseSource: 'missing' } });
      if (!lines.length) throw new ConflictException(`${dto.period} needs no base.`);
      for (const x of dto.lines) if (!lines.some((l) => l.componentCode === x.componentCode)) throw new BadRequestException(`${x.componentCode} is not a line of ${dto.period}.`);
      for (const l of lines) {
        const asPaid = D(dto.lines.find((x) => x.componentCode === l.componentCode)?.asPaid ?? 0);
        await tx.arrearsWorksheetLine.update({ where: { id: l.id }, data: { asPaid, difference: l.corrected.sub(asPaid), baseSource: 'confirmed', confirmedBy: v.userId, confirmReason: dto.reason } });
      }
      const all = await tx.arrearsWorksheetLine.findMany({ where: { organizationId: org, worksheetId: w.id }, select: { kind: true, difference: true } });
      const done = await tx.arrearsWorksheet.update({ where: { id: w.id }, data: { ...totalsOf(all), version: { increment: 1 } } });
      await audit(tx, c, 'payroll.arrears.base_confirmed', 'arrears_worksheet', w.id, { period: dto.period, lines: dto.lines, reason: dto.reason });
      return this.sheetView(tx, org, done);
    });
  }

  /** Someone other than its maker approves: what is owed is paid, what was overpaid becomes a recovery to agree to. */
  async approveWorksheet(ctx: TenantContext, user: ScopeUser, id: string, dto: WorksheetApproveDto) {
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.sheetIn(tx, c, v, id);
      if (w.status !== 'draft') throw new ConflictException(`A ${w.status} worksheet is not approved again.`);
      if (w.createdBy === v.userId) throw new ForbiddenException('Someone other than the person who made the worksheet approves it.');
      // 2850: the salary change's approver does not approve its arrears either; a third person does.
      if ((await this.changeApprover(tx, org, w)) === v.userId) throw new ForbiddenException('You approved the salary change, so a third person approves its arrears.');
      // E3 review item 1: a worksheet for the same months approved after this draft was made changed what was paid, so this
      // draft's differences are stale: it is refused (discard it and draft again).
      await lock(tx, `arrears-employment:${w.employmentId}`);
      const since = await tx.arrearsWorksheet.findFirst({ where: { organizationId: org, employmentId: w.employmentId, id: { not: w.id }, status: 'approved', approvedAt: { gt: w.createdAt }, fromMonth: { lte: w.toMonth }, toMonth: { gte: w.fromMonth } } });
      if (since) throw new ConflictException(`A worksheet for ${dateOf(since.fromMonth).slice(0, 7)} to ${dateOf(since.toMonth).slice(0, 7)} was approved after this draft was made, so its amounts are out of date. Discard it and draft again.`);
      const lines = await tx.arrearsWorksheetLine.findMany({ where: { organizationId: org, worksheetId: w.id } });
      if (lines.some((l) => l.baseSource === 'missing')) throw new ConflictException('Confirm what was paid for the months with no payslip or imported history first.');
      // Net by component: owed amounts are paid under their own component; overpaid ones become one recovery.
      // Contributions: the employee's owed share joins the recovery (consent), one deducted too much is refunded.
      const net = new Map<string, Prisma.Decimal>();
      for (const l of lines.filter((x) => x.kind === 'earning')) net.set(l.componentCode, (net.get(l.componentCode) ?? D(0)).add(l.difference ?? 0));
      const contributions = lines.filter((x) => x.kind === 'deduction').reduce((t, l) => t.add(l.difference ?? 0), D(0));
      if (contributions.lt(0)) net.set('deduction_refund', contributions.neg());
      const owed = [...net.values()].some((x) => x.gt(0));
      if (contributions.lt(0)) await tx.payComponent.createMany({ data: FNF_COMPONENTS.filter((x) => x.code === 'deduction_refund').map(({ ...x }) => ({ organizationId: org, ...x, taxable: x.taxable ?? true, statutory: null, createdBy: null })), skipDuplicates: true });
      let run: Prisma.PayrollRunGetPayload<object> | null = null;
      let payMonth = dto.payMonth ?? todayIst().slice(0, 7);
      if (dto.runId) {
        run = await tx.payrollRun.findFirst({ where: { organizationId: org, id: dto.runId, legalEntityId: w.legalEntityId, runType: 'offcycle', offcycleKind: { in: ['arrears', 'correction'] } } });
        if (!run || !EDITABLE.includes(run.status)) throw new ConflictException('Choose a draft arrears or correction off-cycle run of the same legal entity.');
        payMonth = dateOf(run.periodStart).slice(0, 7);
      } else if (owed) {
        // E3 review item 4: a run picks up only its own month's items, so arrears never go into a month whose run is past
        // its draft (they would be lost). A chosen month is refused; otherwise they roll on past the cut-off and past such
        // runs, as one-time pay does after its cut-off.
        const g = await groupOf(tx, org, w.employmentId, monthRange(payMonth).to);
        const busy = (m: string) => tx.payrollRun.findFirst({ where: { organizationId: org, legalEntityId: w.legalEntityId, runType: 'regular', periodStart: asDate(`${m}-01`), status: { in: PAST_DRAFT }, ...(g ? { payGroupId: g.id } : {}) }, select: { status: true } });
        const late = async (m: string) => !!g && g.frequency === 'monthly' && todayIst() > (await periodDates(tx, org, g, m)).cutOff;
        if (dto.payMonth) {
          const r = await busy(payMonth);
          if (r) throw new ConflictException(`The ${payMonth} payroll is already ${r.status.replace('_', ' ')}, so it would not pay these arrears. Choose a later month or an off-cycle run.`);
        } else for (let i = 0; i < 24 && ((await late(payMonth)) || (await busy(payMonth))); i++) payMonth = nextMonth(payMonth);
        const p = await tx.payPeriod.findFirst({ where: { organizationId: org, legalEntityId: w.legalEntityId, payGroupId: null, periodStart: asDate(`${payMonth}-01`) } });
        if (p?.lockedByRunId || p?.stage === 'filed') throw new ConflictException(`${payMonth} is already paid and locked; pay the arrears next month or in an off-cycle run.`);
      }
      const span = `${dateOf(w.fromMonth).slice(0, 7)}${w.toMonth.getTime() === w.fromMonth.getTime() ? '' : ` to ${dateOf(w.toMonth).slice(0, 7)}`}`;
      let overpaid = Prisma.Decimal.max(D(0), contributions);
      for (const [code, amount] of net) {
        if (amount.lt(0)) overpaid = overpaid.add(amount.neg());
        if (amount.lte(0)) continue;
        await tx.oneTimePay.create({
          data: {
            organizationId: org,
            legalEntityId: w.legalEntityId,
            employeeId: w.employeeId,
            employmentId: w.employmentId,
            componentCode: code,
            amount,
            periodStart: asDate(`${payMonth}-01`),
            source: 'arrears',
            sourceRef: w.id,
            reason: w.reason,
            label: code === 'deduction_refund' ? `Contributions deducted too much for ${span}.` : `Arrears for ${span}.`,
            status: 'approved',
            runId: run?.id ?? null,
            createdBy: w.createdBy,
          },
        });
      }
      let recoveryId: string | null = null;
      if (overpaid.gt(0)) {
        const r = await tx.overpaymentRecovery.create({
          data: {
            organizationId: org,
            legalEntityId: w.legalEntityId,
            employeeId: w.employeeId,
            employmentId: w.employmentId,
            origin: 'arrears',
            originRef: w.id,
            originTaxYear: taxYearOf(dateOf(w.fromMonth).slice(0, 7)),
            amount: overpaid,
            instalment: overpaid,
            reason: `Overpaid for ${span}: ${w.reason}`.slice(0, 300),
            createdBy: w.createdBy,
          },
        });
        recoveryId = r.id;
      }
      await tx.arrearsWorksheet.update({
        where: { id: w.id },
        data: { status: 'approved', approvedBy: v.userId, approvedAt: new Date(), payMonth: asDate(`${payMonth}-01`), runId: run?.id ?? null, version: { increment: 1 } },
      });
      await audit(tx, c, 'payroll.arrears.worksheet_approved', 'arrears_worksheet', w.id, { total: w.total.toFixed(2), employerCost: w.employerCost.toFixed(2), payMonth, runId: run?.id ?? null, overpaid: overpaid.toFixed(2), recoveryId });
      const userId = recoveryId ? (await tx.employee.findFirst({ where: { organizationId: org, id: w.employeeId }, select: { userId: true } }))?.userId : null;
      return { id: w.id, status: 'approved', payMonth, runId: run?.id ?? null, overpaid: overpaid.toFixed(2), recoveryId, notify: userId ?? null };
    });
    if (out.notify && out.recoveryId) await this.askConsent(ctx, out.notify, out.recoveryId);
    return { id: out.id, status: out.status, payMonth: out.payMonth, runId: out.runId, overpaid: out.overpaid, recoveryId: out.recoveryId };
  }

  /** E3 review item 9: a draft is discarded with a reason, kept with who and when (nothing is paid from it). */
  async cancelWorksheet(ctx: TenantContext, user: ScopeUser, id: string, reason: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const w = await this.sheetIn(tx, c, v, id);
      if (w.status !== 'draft') throw new ConflictException('Only a draft worksheet is discarded.');
      await tx.arrearsWorksheet.update({ where: { id: w.id }, data: { status: 'discarded', discardReason: reason, discardedBy: v.userId!, discardedAt: new Date(), version: { increment: 1 } } });
      await audit(tx, c, 'payroll.arrears.worksheet_discarded', 'arrears_worksheet', w.id, { reason, total: w.total.toFixed(2) });
      return { id: w.id, status: 'discarded' };
    });
  }

  // ------------------------------------------------------------------------------------------ rule-change proposals (PAY-7.03)

  /** Finds approved payslips whose rules are no longer the ones in force for their month (refreshes open proposals). */
  private async refresh(tx: Tx, org: string, entityIds: string[]) {
    const rules = await this.rules.published();
    const since = asDate(`${Number(todayIst().slice(0, 4)) - 3}-04-01`);
    for (const entity of entityIds) {
      const slips = await tx.payslip.findMany({
        where: { organizationId: org, legalEntityId: entity, status: 'approved', runType: 'regular', periodStart: { gte: since } },
        select: { employeeId: true, periodStart: true, ruleVersions: true, runId: true },
      });
      const ends = new Map((await tx.payrollRun.findMany({ where: { organizationId: org, id: { in: [...new Set(slips.map((s) => s.runId).filter((x): x is string => !!x))] } }, select: { id: true, periodEnd: true } })).map((r) => [r.id, dateOf(r.periodEnd)]));
      for (const x of staleRuleUses(
        slips.map((s) => ({ employeeId: s.employeeId, month: dateOf(s.periodStart).slice(0, 7), ruleVersions: (s.ruleVersions as Record<string, string>) ?? {}, on: s.runId ? ends.get(s.runId) : undefined })),
        rules,
      )) {
        const data = { periods: x.periods, employees: x.employees, employeeCount: x.employees.length };
        const old = await tx.statutoryArrearsProposal.findFirst({ where: { organizationId: org, legalEntityId: entity, statute: x.statute, jurisdiction: x.jurisdiction, ruleVersion: x.version } });
        if (!old) await tx.statutoryArrearsProposal.create({ data: { organizationId: org, legalEntityId: entity, statute: x.statute, jurisdiction: x.jurisdiction, ruleVersion: x.version, ...data } });
        else if (old.status === 'open') await tx.statutoryArrearsProposal.update({ where: { id: old.id }, data });
      }
    }
  }

  private proposalView(p: Prisma.StatutoryArrearsProposalGetPayload<object>) {
    return {
      id: p.id,
      legalEntityId: p.legalEntityId,
      statute: p.statute,
      jurisdiction: p.jurisdiction,
      ruleVersion: p.ruleVersion,
      periods: p.periods,
      employeeCount: p.employeeCount,
      status: p.status,
      reason: p.reason,
      decidedBy: p.decidedBy,
      // E3 (answer 2787): the preview's people, total and largest change, once worked out.
      impact: p.impactStatus ? { status: p.impactStatus, people: p.impactPeople, total: p.impactTotal?.toFixed(2) ?? null, largest: p.impactLargest?.toFixed(2) ?? null } : null,
    };
  }

  async proposals(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve']);
      await this.refresh(tx, c.organizationId, ids);
      const rows = await tx.statutoryArrearsProposal.findMany({ where: { organizationId: c.organizationId, legalEntityId: { in: ids } }, orderBy: { createdAt: 'desc' }, take: 100 });
      return rows.map((p) => this.proposalView(p));
    });
  }

  private async proposalIn(tx: Tx, c: CompanyContext, v: Viewer, id: string) {
    const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve']);
    await lock(tx, `proposal:${id}`);
    const p = await tx.statutoryArrearsProposal.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!p || !ids.includes(p.legalEntityId)) throw new NotFoundException('Not found');
    if (p.status !== 'open') throw new ConflictException(`This proposal is already ${p.status}.`);
    return p;
  }

  async dismiss(ctx: TenantContext, user: ScopeUser, id: string, reason: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const p = await this.proposalIn(tx, c, v, id);
      await tx.statutoryArrearsProposal.update({ where: { id: p.id }, data: { status: 'dismissed', reason, decidedBy: v.userId, decidedAt: new Date() } });
      await audit(tx, c, 'payroll.arrears.proposal_dismissed', 'statutory_arrears_proposal', p.id, { statute: p.statute, ruleVersion: p.ruleVersion, reason });
      return { id: p.id, status: 'dismissed' };
    });
  }

  // ------------------------------------------------------------------------------------------ overpayments (PAY-7.07)

  private recoveryView(r: Prisma.OverpaymentRecoveryGetPayload<object>) {
    const ty = taxYearOf(todayIst().slice(0, 7));
    return {
      id: r.id,
      employeeId: r.employeeId,
      origin: r.origin,
      originRef: r.originRef,
      originTaxYear: r.originTaxYear,
      // Overpaid in an earlier tax year: the recovery does not reduce this year's taxable pay (tax handled by hand).
      crossYear: r.originTaxYear !== ty,
      amount: r.amount.toFixed(2),
      recovered: r.recovered.toFixed(2),
      writtenOff: r.writtenOff.toFixed(2),
      balance: r.amount.sub(r.recovered).sub(r.writtenOff).toFixed(2),
      instalment: r.instalment.toFixed(2),
      reason: r.reason,
      status: r.status,
      consentAt: r.consentAt,
      writeOffReason: r.writeOffReason,
    };
  }

  private async askConsent(ctx: TenantContext, userId: string, id: string) {
    await this.notifications
      .notifySystem(
        ctx,
        [userId],
        'payroll.overpayment.consent',
        { entityType: 'overpayment_recovery', entityId: id, contextText: 'Payroll asks you to agree to a repayment plan', linkPath: '/yx/me/pay' },
        { subject: 'Please review a repayment plan', html: '<p>Payroll found that you were paid more than due and proposes a repayment plan. Open YukthiX to agree or decline.</p>' },
      )
      .catch(() => undefined);
  }

  async createRecovery(ctx: TenantContext, user: ScopeUser, dto: OverpaymentDto) {
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve']);
      const em = await this.employment(tx, c.organizationId, dto.employeeId, ids);
      if (D(dto.instalment).gt(dto.amount)) throw new BadRequestException('The instalment is more than the amount.');
      const r = await tx.overpaymentRecovery.create({
        data: {
          organizationId: c.organizationId,
          legalEntityId: em.legalEntityId,
          employeeId: em.employeeId,
          employmentId: em.id,
          origin: 'manual',
          originTaxYear: dto.taxYear ?? taxYearOf(todayIst().slice(0, 7)),
          amount: dto.amount,
          instalment: dto.instalment,
          reason: dto.reason,
          createdBy: v.userId!,
        },
      });
      await audit(tx, c, 'payroll.overpayment.raised', 'overpayment_recovery', r.id, { employeeId: em.employeeId, amount: dto.amount, instalment: dto.instalment, reason: dto.reason });
      const userId = (await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: em.employeeId }, select: { userId: true } }))?.userId ?? null;
      return { view: this.recoveryView(r), userId };
    });
    if (out.userId) await this.askConsent(ctx, out.userId, out.view.id);
    return out.view;
  }

  async recoveries(ctx: TenantContext, user: ScopeUser, crossYear: boolean) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.arrears.approve', 'payroll.writeoff.approve']);
      const rows = await tx.overpaymentRecovery.findMany({
        where: { organizationId: c.organizationId, legalEntityId: { in: ids }, ...(crossYear ? { originTaxYear: { not: taxYearOf(todayIst().slice(0, 7)) } } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      return rows.map((r) => this.recoveryView(r));
    });
  }

  /** The employee's own recovery plans (no key: their own rows only, by the pay guard). */
  async mine(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const mine = (await tx.employee.findMany({ where: { organizationId: c.organizationId, userId: v.userId! }, select: { id: true } })).map((e) => e.id);
      const rows = await tx.overpaymentRecovery.findMany({ where: { organizationId: c.organizationId, employeeId: { in: mine } }, orderBy: { createdAt: 'desc' } });
      return rows.map((r) => this.recoveryView(r));
    });
  }

  /** The employee agrees (recovery starts with the next payroll) or declines (payroll follows up by hand). */
  async answer(ctx: TenantContext, user: ScopeUser, id: string, agree: boolean) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const mine = (await tx.employee.findMany({ where: { organizationId: c.organizationId, userId: v.userId! }, select: { id: true } })).map((e) => e.id);
      await lock(tx, `overpayment:${id}`);
      const r = await tx.overpaymentRecovery.findFirst({ where: { organizationId: c.organizationId, id, employeeId: { in: mine } } });
      if (!r) throw new NotFoundException('Not found');
      if (r.status !== 'proposed') throw new ConflictException('You have already answered.');
      const done = await tx.overpaymentRecovery.update({
        where: { id: r.id },
        data: agree ? { status: 'active', consentAt: new Date(), consentBy: v.userId, version: { increment: 1 } } : { status: 'declined', declinedAt: new Date(), version: { increment: 1 } },
      });
      await audit(tx, c, agree ? 'payroll.overpayment.consented' : 'payroll.overpayment.declined', 'overpayment_recovery', r.id, { employeeId: r.employeeId });
      return this.recoveryView(done);
    });
  }

  /** The rest is written off by someone other than who raised it (step-up by the route), with a reason. */
  async writeOff(ctx: TenantContext, user: ScopeUser, id: string, reason: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await this.scoped(tx, c, v, ['payroll.writeoff.approve']);
      await lock(tx, `overpayment:${id}`);
      const r = await tx.overpaymentRecovery.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!r || !ids.includes(r.legalEntityId)) throw new NotFoundException('Not found');
      if (!['proposed', 'active', 'declined'].includes(r.status)) throw new ConflictException(`A ${r.status} recovery has nothing left to write off.`);
      if (r.createdBy === v.userId) throw new ForbiddenException('Someone other than the person who raised the recovery writes it off.');
      const left = r.amount.sub(r.recovered).sub(r.writtenOff);
      const done = await tx.overpaymentRecovery.update({
        where: { id: r.id },
        data: { writtenOff: r.writtenOff.add(left), status: 'written_off', writeOffBy: v.userId, writeOffAt: new Date(), writeOffReason: reason, version: { increment: 1 } },
      });
      await audit(tx, c, 'payroll.overpayment.written_off', 'overpayment_recovery', r.id, { amount: left.toFixed(2), reason, crossYear: r.originTaxYear !== taxYearOf(todayIst().slice(0, 7)) });
      return this.recoveryView(done);
    });
  }
}

