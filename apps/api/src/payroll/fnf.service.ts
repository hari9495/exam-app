import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrgSecretsCryptoService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { todayIst } from '../org-structure/org-validation';
import type { ScopeUser } from '../access/scope';
import { AutomationService } from '../rules-engine/automation.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StatutoryRulesService } from '../statutory/statutory.service';
import { gratuityDue, inForce, retrenchment, serviceYears, type RuleSet } from '../statutory/evaluator';
import { workingDaysUntil } from '../lifecycle/exit-rules';
import { holidaysNear } from '../lifecycle/settlement';
import { LettersService } from '../documents/letters/letters.service';
import type { LetterFnf } from '../documents/letters/fields';
import { hashValue, sealValue } from '../people/profile.service';
import { asDate, dateOf, monthRange } from '../time/time-core';
import { addDays } from '../time/time-maths';
import { PAY_RUN_EDITABLE, entitiesFor, payHolders, payScope, payViewer, requireSelf } from './pay-access';
import { FNF_COMPONENTS } from './starter';
import { FlexBenefitsService } from './flex.service';
import { clawbackDue } from '../offers/offer-rules';
import { bondDue } from './fnf-recoveries';
import type { FnfPatchDto, FnfPayeesDto } from './dto-5g';

// Full and final settlement (M03-BUILD-DESIGN §9.9, PAY-7.04 … 7.06). When lifecycle freezes the payroll hand-off for an
// exit (exit.settlement_inputs.ready), the F&F settlement and its off-cycle run are made at once, with the deadline of
// 2 working days after the last day from the entity's holiday calendar (lifecycle works it out). The run pays salary to
// the last day and the settlement lines worked out here: leave encashment, gratuity, retrenchment compensation, notice
// pay or the notice buy-out recovered, the statutory bonus provided this year, recorded clearance recoveries, the whole
// loan balance. Lines that cannot be paid yet (an asset not returned, a missing permission) are held back with the
// reason: the rest is paid on time and the held lines go in a second F&F run. On death in service the pay goes to the
// nominees or legal heirs by share (their bank accounts encrypted). Anyone with payroll.fnf.manage for the entity edits
// the lines before the run is submitted; the run's approval is the usual maker ≠ checker approval.

// Founder decisions 5g-D2 … 5g-D5 (12 Oct 2026, M03 §19.9): on death the bank file pays each payee by share; no TDS on
// the heirs' shares (verify with the partner CA); exit exemptions come from the IN.EXIT-EXEMPT rules in the payslip's tax;
// leave encashment is paid on basic + DA unless the company chose gross; an unserved resignation notice is recovered
// unless the company's policy waives it or HR waives it for the person, with a reason.
const SYSTEM = '00000000-0000-0000-0000-000000000000';
const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x);

/** The monthly gross and the gratuity wage (basic + DA) in force on a date; also read for leave encashment (TIM-24). */
export async function payOn(tx: Tx, org: string, employmentId: string, on: string) {
  const comp = await tx.compensation.findFirst({
    where: { organizationId: org, employmentId, supersededAt: null, validFrom: { lte: asDate(on) }, OR: [{ validTo: null }, { validTo: { gte: asDate(on) } }] },
    orderBy: { validFrom: 'desc' },
  });
  const pkg = comp ? await tx.compensationPackage.findFirst({ where: { organizationId: org, changeId: comp.changeId } }) : null;
  const lines = pkg ? await tx.compensationLine.findMany({ where: { organizationId: org, packageId: pkg.id } }) : [];
  const comps = new Map((await tx.payComponent.findMany({ where: { organizationId: org, id: { in: lines.map((l) => l.componentId) } } })).map((x) => [x.id, x]));
  let gross = D(0);
  let gratuityWage = D(0);
  for (const l of lines) {
    const x = comps.get(l.componentId);
    if (!x || x.kind !== 'earning' || x.statutory) continue;
    gross = gross.add(l.monthly);
    if (x.gratuityWage) gratuityWage = gratuityWage.add(l.monthly);
  }
  return { gross, gratuityWage };
}
const r2 = (x: Prisma.Decimal) => x.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
// Indian grouping of whole rupees ("1,23,456") from the digits themselves (no floats).
const grouped = (i: string) => (i.length > 3 ? `${i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${i.slice(-3)}` : i);
// "₹1,23,456.78" for the statement letter.
export const inr = (x: Prisma.Decimal) => {
  const [i, f] = x.toFixed(2).split('.');
  return `₹${grouped(i)}.${f}`;
};
/** Money inside an explanation ("₹26000.00 a month") written as the page writes it ("₹26,000 a month", "₹1,008.33"). */
export const moneyText = (s: string) => s.replace(/₹(\d+)(?:\.(\d{2}))?/g, (_m, i: string, f?: string) => `₹${grouped(i)}${f && f !== '00' ? `.${f}` : ''}`);
type Settlement = Prisma.FnfSettlementGetPayload<object>;
type Payee = { kind: string; name: string; relation: string; sharePercent: string; accountEnc?: string | null; accountHash?: string | null; accountLast4?: string | null; ifsc?: string | null };
const EDITABLE = PAY_RUN_EDITABLE;
// The reason on the lines worked out here (a line payroll adds carries its own reason).
const WORKED_OUT = 'Full and final settlement';
// Wage lines: paid within the 2-working-day deadline (Code on Wages s.17(2)); gratuity has its own 30 days.
const WAGE = ['leave_encashment', 'bonus', 'notice_pay'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class FnfService implements OnModuleInit {
  private readonly logger = new Logger(FnfService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly automation: AutomationService,
    private readonly notifications: NotificationsService,
    private readonly rules: StatutoryRulesService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly letters: LettersService,
    private readonly flex: FlexBenefitsService,
  ) {}

  onModuleInit() {
    this.automation.subscribe(async (ev) => {
      if (ev.type === 'payroll.fnf.run_approved' && typeof ev.payload.fnfSettlementId === 'string' && typeof ev.payload.runId === 'string')
        await this.issueStatement(ev.organizationId, ev.payload.fnfSettlementId, ev.payload.runId).catch((e: Error) => this.logger.warn(`F&F statement for ${ev.payload.fnfSettlementId}: ${e.message}`));
      if (ev.type !== 'exit.settlement_inputs.ready' || typeof ev.payload.exitCaseId !== 'string') return;
      await this.fromInputs(ev.organizationId, ev.payload.exitCaseId).catch((e: Error) => this.logger.error(`F&F for exit ${ev.payload.exitCaseId}: ${e.message}`));
    });
  }

  /** "FNF-2026-0041": gap-free per company and year (the counter row is held by this transaction, like letter numbers). */
  private async runReference(tx: Tx, org: string) {
    const year = Number(todayIst().slice(0, 4));
    const [{ n }] = await tx.$queryRaw<{ n: number }[]>`
      INSERT INTO payroll_run_counters (organization_id, kind, year, last_no) VALUES (${org}::uuid, 'fnf', ${year}, 1)
      ON CONFLICT (organization_id, kind, year) DO UPDATE SET last_no = payroll_run_counters.last_no + 1 RETURNING last_no AS n`;
    return `FNF-${year}-${String(n).padStart(4, '0')}`;
  }

  /**
   * PPL-22: the F&F statement letter, issued by the system into the person's letters when an F&F run is approved (once
   * per run). A second run's statement supersedes the first. Needs the company's active "F&F statement" template.
   */
  async issueStatement(org: string, settlementId: string, runId: string) {
    const x = await this.tenantPrisma.forTenant(this.sys(org), async (tx) => {
      // The system reads the settlement under the pay guard of the company's entities, then of its own entity only.
      await payScope(tx, (await tx.legalEntity.findMany({ where: { organizationId: org }, select: { id: true } })).map((e) => e.id));
      const f = await tx.fnfSettlement.findFirst({ where: { organizationId: org, id: settlementId } });
      if (!f || (f.runId !== runId && f.secondRunId !== runId)) return null;
      const emp = await tx.employee.findFirst({ where: { organizationId: org, id: f.employeeId }, select: { personId: true } });
      if (!emp?.personId) return null;
      if (await tx.letterIssue.findFirst({ where: { organizationId: org, letterType: 'fnf_statement', subjectType: 'payroll_run', subjectId: runId, status: { notIn: ['rejected', 'withdrawn'] } }, select: { id: true } })) return null;
      const previous = await tx.letterIssue.findFirst({ where: { organizationId: org, personId: emp.personId, letterType: 'fnf_statement', status: 'issued' }, orderBy: { issuedAt: 'desc' }, select: { id: true } });
      await payScope(tx, [f.legalEntityId]);
      return { personId: emp.personId, supersedesId: previous?.id ?? null, fnf: await this.statement(tx, org, f) };
    });
    if (!x) return null;
    return this.letters.issueSystem({ organizationId: org, isSuperAdmin: false, userId: null }, { letterType: 'fnf_statement', personId: x.personId, subjectType: 'payroll_run', subjectId: runId, supersedesId: x.supersedesId, fnf: x.fnf });
  }

  /** The statement's figures: every approved F&F payslip of the settlement (first and second run), as the settlement view adds them. */
  private async statement(tx: Tx, org: string, f: Settlement): Promise<LetterFnf> {
    const runs = await tx.payrollRun.findMany({ where: { organizationId: org, id: { in: [f.runId, f.secondRunId].filter((x): x is string => !!x) }, status: { in: ['approved', 'paid'] } }, orderBy: { createdAt: 'asc' } });
    const slips = await tx.payslip.findMany({ where: { organizationId: org, runId: { in: runs.map((r) => r.id) }, employmentId: f.employmentId, status: 'approved' }, select: { id: true } });
    const lines = await tx.payslipLine.findMany({ where: { organizationId: org, payslipId: { in: slips.map((s) => s.id) } }, orderBy: [{ payslipId: 'asc' }, { position: 'asc' }] });
    const st = new Map((await tx.payComponent.findMany({ where: { organizationId: org, code: { in: [...new Set(lines.map((l) => l.componentCode))] } }, select: { code: true, statutory: true } })).map((c) => [c.code.toLowerCase(), c.statutory]));
    const statOf = (code: string) => st.get(code.toLowerCase()) ?? null;
    const sum = (xs: typeof lines) => xs.reduce((t, l) => t.add(l.amount), D(0));
    const earned = lines.filter((l) => l.kind === 'earning' || l.kind === 'reimbursement');
    const ded = lines.filter((l) => l.kind === 'deduction');
    const earnings = sum(earned);
    const recoveries = sum(ded.filter((l) => !statOf(l.componentCode)));
    const tds = sum(ded.filter((l) => statOf(l.componentCode) === 'tds'));
    const statutory = sum(ded.filter((l) => statOf(l.componentCode) && statOf(l.componentCode) !== 'tds'));
    const net = earnings.sub(recoveries).sub(tds).sub(statutory).add(sum(lines.filter((l) => l.componentCode === 'net_rounding')));
    return {
      run: runs.map((r) => r.reference ?? r.id).join(' and '),
      lines: [...earned.map((l) => `${l.name} ${inr(l.amount)}`), ...ded.map((l) => `less ${l.name} ${inr(l.amount)}`)].join('; ') || 'None',
      earnings: inr(earnings),
      recoveries: inr(recoveries),
      tds: inr(tds),
      statutory: inr(statutory),
      netLabel: net.lt(0) ? 'Net amount to be recovered from you' : 'Net payable to you',
      net: inr(net.abs()),
    };
  }

  private sys(org: string) {
    return { organizationId: org, isSuperAdmin: false, userId: null } as unknown as CompanyContext;
  }

  /** Makes or refreshes the settlement and its run from lifecycle's current hand-off revision (idempotent). */
  async fromInputs(org: string, exitCaseId: string) {
    const c = this.sys(org);
    await this.tenantPrisma.forTenant(c, async (tx) => {
      const k = await tx.exitCase.findFirst({ where: { organizationId: org, id: exitCaseId } });
      const em = k ? await tx.employment.findFirst({ where: { organizationId: org, id: k.employmentId } }) : null;
      if (!k || !em) return;
      await payScope(tx, [em.legalEntityId]);
      const input = await tx.exitSettlementInput.findFirst({ where: { organizationId: org, exitCaseId, supersededAt: null } });
      if (!input) return;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fnf:${exitCaseId}`}))`;
      let f = await tx.fnfSettlement.findFirst({ where: { organizationId: org, exitCaseId } });
      if (f && (f.status !== 'open' || f.inputRevision >= input.revision)) return;
      const run = f?.runId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.runId } }) : null;
      if (run && !EDITABLE.includes(run.status)) return; // submitted or approved: changes after that go to the second run.
      // A company that does not run payroll here (no pay group in the entity) gets no settlement.
      if (!f && !(await tx.payGroup.findFirst({ where: { organizationId: org, legalEntityId: em.legalEntityId }, select: { id: true } }))) return;
      const lwd = dateOf(input.lwd);
      const month = lwd.slice(0, 7);
      const lifePayees = (input.payees as { kind: string; name: string; relation: string; sharePercent: string }[]) ?? [];
      const keep = (f?.payees as Payee[] | undefined) ?? [];
      const payees: Payee[] = lifePayees.map((p) => ({ ...p, ...(keep.find((x) => x.name === p.name && x.relation === p.relation) ?? {}), sharePercent: p.sharePercent }));
      const data = { exitType: input.exitType, inputRevision: input.revision, lwd: input.lwd, deadline: input.wagesDueBy, payees: payees as unknown as Prisma.InputJsonValue };
      if (!f) f = await tx.fnfSettlement.create({ data: { organizationId: org, legalEntityId: em.legalEntityId, employeeId: em.employeeId, employmentId: em.id, exitCaseId, ...data } });
      else f = await tx.fnfSettlement.update({ where: { id: f.id }, data: { ...data, version: { increment: 1 } } });
      // The run: the leaver's pay group on the last day (else the entity's first), in the month of the last day.
      let runId = run?.id ?? null;
      const { from, to } = monthRange(month);
      if (run && dateOf(run.periodStart) !== from) await tx.payrollRun.update({ where: { id: run.id }, data: { periodStart: asDate(from), periodEnd: asDate(to), version: { increment: 1 } } });
      if (!run) {
        const member = await tx.payGroupMember.findFirst({
          where: { organizationId: org, employmentId: em.id, validFrom: { lte: input.lwd }, OR: [{ validTo: null }, { validTo: { gte: input.lwd } }] },
        });
        const group = member
          ? { id: member.payGroupId }
          : await tx.payGroup.findFirst({ where: { organizationId: org, legalEntityId: em.legalEntityId, status: 'active' }, orderBy: { createdAt: 'asc' } });
        if (group) {
          const r = await tx.payrollRun.create({
            data: {
              organizationId: org,
              legalEntityId: em.legalEntityId,
              payGroupId: group.id,
              periodStart: asDate(from),
              periodEnd: asDate(to),
              runType: 'offcycle',
              offcycleKind: 'fnf',
              reference: await this.runReference(tx, org),
              preparedBy: SYSTEM,
            },
          });
          runId = r.id;
          await tx.fnfSettlement.update({ where: { id: f.id }, data: { runId } });
          await audit(tx, c, 'payroll.run.created', 'payroll_run', r.id, { payGroupId: group.id, month, offcycle: 'fnf', fnfSettlementId: f.id });
        }
      }
      // Answer 2460: the flexible benefit exit settlement starts with the hand-off; a failure (a locked month) never stops the F&F.
      await tx.$executeRaw`SAVEPOINT fbp_exit`;
      try {
        await this.flex.settleExitOnHandoff(tx, c, em.employeeId, lwd, SYSTEM);
        await tx.$executeRaw`RELEASE SAVEPOINT fbp_exit`;
      } catch (e) {
        await tx.$executeRaw`ROLLBACK TO SAVEPOINT fbp_exit`;
        this.logger.warn(`FBP exit settlement for exit ${exitCaseId}: ${(e as Error).message}`);
      }
      await this.lines(tx, c, { ...f, runId }, k, from);
      await audit(tx, c, run ? 'payroll.fnf.refreshed' : 'payroll.fnf.created', 'fnf_settlement', f.id, { exitCaseId, revision: input.revision, lwd, deadline: dateOf(input.wagesDueBy), runId });
    });
  }

  /** The settlement lines worked out by the system (lines someone edited are kept as they are). */
  private async lines(tx: Tx, c: CompanyContext, f: Settlement, k: Prisma.ExitCaseGetPayload<object>, monthStart: string) {
    const org = c.organizationId;
    await tx.payComponent.createMany({ data: FNF_COMPONENTS.map(({ ...s }) => ({ organizationId: org, ...s, taxable: s.taxable ?? true, statutory: null, createdBy: null })), skipDuplicates: true });
    await tx.oneTimePay.updateMany({ where: { organizationId: org, source: 'fnf', sourceRef: f.id, createdBy: SYSTEM, status: 'approved' }, data: { status: 'cancelled' } });
    const edited = new Set(
      (await tx.oneTimePay.findMany({ where: { organizationId: org, source: 'fnf', sourceRef: f.id, status: 'approved' }, select: { componentCode: true, label: true } })).map(
        (x) => `${x.componentCode}|${x.label}`,
      ),
    );
    const em = await tx.employment.findFirstOrThrow({ where: { organizationId: org, id: f.employmentId } });
    const lwd = dateOf(f.lwd);
    const rules = await this.rules.published();
    const pay = await this.payOn(tx, org, em.id, lwd);
    const group = f.runId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.runId }, select: { payGroupId: true } }) : null;
    const basis = group ? (await tx.payGroup.findFirst({ where: { organizationId: org, id: group.payGroupId }, select: { dayBasis: true } }))?.dayBasis : null;
    const days = !basis || basis === 'calendar' ? Number(monthRange(lwd.slice(0, 7)).to.slice(8)) : Number(basis);
    const daily = pay.gross.div(days);
    const lev = { legalEntityId: f.legalEntityId };
    const encashOn = (await settingFor(tx, c, 'payroll.leave_encashment_basis', lev)) === 'gross' ? pay.gross : pay.gratuityWage;
    const encashDaily = encashOn.div(days);
    const items: { code: string; amount: Prisma.Decimal; label: string; hold?: string }[] = [];
    // Leave encashment: the balance of encashable leave on the last day at the daily rate the company chose (5g-D4).
    // TIM-27 Year end: a type may opt out of the exit payout, or fix its own daily rate (monthly pay ÷ 26 or ÷ 30).
    const types = (await tx.leaveType.findMany({ where: { organizationId: org } })).filter((t) => { const r = t.rules as { encashable?: boolean; encashAtExit?: boolean } | null; return r?.encashable && r.encashAtExit !== false; });
    for (const t of types) {
      const bal = (await tx.leaveLedgerEntry.aggregate({ where: { organizationId: org, employeeId: em.employeeId, leaveTypeId: t.id, entryOn: { lte: f.lwd } }, _sum: { days: true } }))._sum.days;
      const own = (t.rules as { encashDivisor?: number | null } | null)?.encashDivisor;
      const rate = own ? encashOn.div(own) : encashDaily;
      if (bal && D(bal).gt(0)) items.push({ code: 'leave_encashment', amount: r2(rate.mul(bal)), label: `${t.name}: ${D(bal).toFixed(2)} days at ₹${r2(rate).toFixed(2)} a day.` });
    }
    // YX-LC-06 / YX-LC-07 (Leave decision 6): leave taken beyond the balance (a negative balance on the last day) is
    // recovered at the daily rate of monthly pay, one line per leave type.
    for (const t of await tx.leaveType.findMany({ where: { organizationId: org }, select: { id: true, name: true } })) {
      const bal = (await tx.leaveLedgerEntry.aggregate({ where: { organizationId: org, employeeId: em.employeeId, leaveTypeId: t.id, entryOn: { lte: f.lwd } }, _sum: { days: true } }))._sum.days;
      if (bal && D(bal).lt(0)) items.push({ code: 'fnf_recovery', amount: r2(daily.mul(D(bal).neg())), label: `${t.name}: ${D(bal).neg().toFixed(2)} days taken beyond the balance at ₹${r2(daily).toFixed(2)} a day.` });
    }
    // YX-LC-06 / YX-LC-07 (M07 Q5): a training bond the person accepted that the last day falls inside is recovered pro
    // rata; held until HR confirms or waives it (enforceability varies), which is an edit of this line.
    const bonds = [
      ...(await tx.learningEnrolment.findMany({ where: { organizationId: org, employeeId: em.employeeId, bondAcceptedAt: { not: null }, status: { notIn: ['requested', 'waitlisted', 'cancelled', 'declined'] } }, select: { courseId: true, bondAcceptedAt: true } })).map((e) => ({ courseId: e.courseId, at: e.bondAcceptedAt!, cost: null as Prisma.Decimal | null, title: '' })),
      ...(await tx.learningExternalRequest.findMany({ where: { organizationId: org, employeeId: em.employeeId, bondAcceptedAt: { not: null }, status: 'approved' }, select: { title: true, cost: true, bondAcceptedAt: true } })).map((x) => ({ courseId: null as string | null, at: x.bondAcceptedAt!, cost: x.cost, title: x.title })),
    ];
    const courses = new Map((await tx.learningCourse.findMany({ where: { organizationId: org, id: { in: bonds.flatMap((b) => (b.courseId ? [b.courseId] : [])) } }, select: { id: true, title: true, cost: true } })).map((x) => [x.id, x]));
    for (const b of bonds) {
      const course = b.courseId ? courses.get(b.courseId) : null;
      const due = bondDue(course?.cost ?? b.cost ?? 0, b.at, lwd);
      if (due.gt(0)) items.push({ code: 'fnf_recovery', amount: due, label: `Training bond: ${course?.title ?? b.title} (left within 12 months of ${dateOf(b.at)}, the part not served).`.slice(0, 200), hold: 'HR confirms or waives the training bond recovery.' });
    }
    // Gratuity on the last wage (basic and DA), by the law in force on the last day.
    const grat = await this.gratuityTerms(tx, org, f, em.joinedOn);
    if (grat) {
      const g = gratuityDue(grat.rs, { ...grat.terms, lastWage: pay.gratuityWage });
      if (g.eligible && g.amount.gt(0))
        items.push({ code: 'gratuity', amount: g.amount, label: `Gratuity for ${g.years} years on the last wage ₹${pay.gratuityWage.toFixed(2)} (${grat.rs.statute} ${grat.rs.version}).` });
    }
    // Retrenchment (IR Code): compensation, notice pay in lieu, the re-skilling fund; held without the permission it needs.
    const rt = k.retrenchment as { noticeMode?: string; workers?: number } | null;
    const irRs = f.exitType === 'retrenchment' ? inForce(rules, 'IN.IR', ['IN'], lwd) : null;
    if (f.exitType === 'retrenchment') {
      if (!irRs) this.logger.warn(`F&F ${f.id}: no IN.IR rules in force on ${lwd}; retrenchment lines not worked out`);
      else {
        const recent = await tx.payslip.findMany({
          where: { organizationId: org, employmentId: em.id, status: 'approved', runType: 'regular' },
          orderBy: { periodStart: 'desc' },
          take: 3,
          select: { gross: true },
        });
        const average = recent.length ? recent.reduce((t, x) => t.add(x.gross), D(0)).div(recent.length) : pay.gross;
        const r = retrenchment(irRs, { averagePay: average, lastWage: pay.gross, joined: dateOf(em.joinedOn), lastDay: lwd, noticePaid: rt?.noticeMode === 'pay_in_lieu', workers: rt?.workers ?? 0 });
        const permitted = k.irPermissionId
          ? await tx.irPermissionRequest.findFirst({ where: { organizationId: org, id: k.irPermissionId, status: { in: ['granted', 'deemed'] } }, select: { id: true } })
          : null;
        const hold = r.permissionNeeded && !permitted ? `The establishment has ${rt?.workers ?? 0} workers: the government's permission for retrenchment is needed first.` : undefined;
        items.push({ code: 'retrenchment_comp', amount: r.compensation, label: `Retrenchment compensation for ${r.years} years on average pay ₹${r2(average).toFixed(2)}.`, hold });
        if (r.noticePay.gt(0)) items.push({ code: 'notice_pay', amount: r.noticePay, label: 'Notice pay in lieu of notice.', hold });
        items.push({ code: 'reskilling_fund', amount: r.reskillingFund, label: 'Worker re-skilling fund (paid by the employer to the government fund).', hold });
      }
    }
    // A notice buy-out: the employee's buy-out is recovered, the company's paid, at the daily rate of monthly pay.
    for (const a of ((k.noticeArrangement as { kind?: string; buyoutBy?: string | null; buyoutDays?: number | null }[] | null) ?? []).filter((x) => x.kind === 'buyout' && x.buyoutDays)) {
      const amount = r2(daily.mul(a.buyoutDays!));
      if (a.buyoutBy === 'employee') items.push({ code: 'notice_recovery', amount, label: `Notice buy-out: ${a.buyoutDays} days at ₹${r2(daily).toFixed(2)} a day.` });
      else items.push({ code: 'notice_pay', amount, label: `Notice bought out by the company: ${a.buyoutDays} days at ₹${r2(daily).toFixed(2)} a day.` });
    }
    // 5g-D5: a resignation that leaves before the standard last day, with no approved buy-out or release, recovers the
    // days not served (unless the company's policy or HR waives it).
    const arranged = ((k.noticeArrangement as { kind?: string }[] | null) ?? []).length > 0;
    const short = dateOf(k.standardLwd) > lwd ? Math.round((asDate(dateOf(k.standardLwd)).getTime() - f.lwd.getTime()) / 86_400_000) : 0;
    if (f.exitType === 'resignation' && !arranged && short > 0 && !f.noticeWaivedBy && (await settingFor(tx, c, 'payroll.notice_shortfall', lev)) === 'recover')
      items.push({ code: 'notice_recovery', amount: r2(daily.mul(short)), label: `Notice not served: ${short} days at ₹${r2(daily).toFixed(2)} a day.` });
    // The statutory bonus provided this accounting year and not yet paid.
    const fy = `${Number(lwd.slice(5, 7)) >= 4 ? lwd.slice(0, 4) : Number(lwd.slice(0, 4)) - 1}-04-01`;
    const slips = await tx.payslip.findMany({ where: { organizationId: org, employmentId: em.id, status: 'approved', periodStart: { gte: asDate(fy) } }, select: { id: true } });
    const provided =
      (await tx.payslipLine.aggregate({ where: { organizationId: org, payslipId: { in: slips.map((s) => s.id) }, componentCode: 'bonus_provision' }, _sum: { amount: true } }))._sum.amount ?? D(0);
    const paid =
      (await tx.payslipLine.aggregate({ where: { organizationId: org, payslipId: { in: slips.map((s) => s.id) }, componentCode: 'bonus', kind: 'earning' }, _sum: { amount: true } }))._sum.amount ??
      D(0);
    if (provided.sub(paid).gt(0)) items.push({ code: 'bonus', amount: r2(provided.sub(paid)), label: 'Statutory bonus provided this year and not yet paid.' });
    // HIR-09 founder answer 334: a joiner from an offer who leaves within its clawback months repays the joining bonus
    // (all of it, or the part for the days not served: company setting hiring.offer.clawback_basis). Only a bonus a run
    // already paid is recovered; one still waiting for its run is simply not paid.
    const pb = await tx.preboarding.findFirst({ where: { organizationId: org, employmentId: em.id, offerId: { not: null } }, select: { offerId: true } });
    const ov = pb?.offerId ? await tx.offer.findFirst({ where: { organizationId: org, id: pb.offerId }, select: { id: true, currentVersion: true } }) : null;
    const ver = ov?.currentVersion ? await tx.offerVersion.findFirst({ where: { organizationId: org, offerId: ov.id, version: ov.currentVersion }, select: { joiningBonus: true, clawbackMonths: true } }) : null;
    if (ov && ver && ver.joiningBonus.gt(0) && ver.clawbackMonths) {
      const bonusRow = await tx.oneTimePay.findFirst({ where: { organizationId: org, source: 'm10', sourceRef: `offer:${ov.id}:joining`, status: { not: 'cancelled' } } });
      const basis = (await settingFor(tx, c, 'hiring.offer.clawback_basis', lev)) === 'pro_rata' ? 'pro_rata' : 'full';
      const due = clawbackDue(ver.joiningBonus, dateOf(em.joinedOn), lwd, ver.clawbackMonths, basis);
      if (bonusRow && !bonusRow.runId && due.gt(0)) await tx.oneTimePay.update({ where: { id: bonusRow.id }, data: { status: 'cancelled' } });
      else if (bonusRow?.runId && due.gt(0))
        items.push({ code: 'fnf_recovery', amount: due, label: `Joining bonus repaid: left within ${ver.clawbackMonths} months of joining${basis === 'pro_rata' ? ' (the part not served)' : ''}.` });
    }
    // Clearance and asset recoveries from the hand-off: recorded ones recovered, open ones held until settled.
    const input = await tx.exitSettlementInput.findFirst({ where: { organizationId: org, exitCaseId: f.exitCaseId, supersededAt: null } });
    for (const r of ((input?.recoveries as { title: string; amount: string | null; reason: string | null; status: string }[] | undefined) ?? []).filter((x) => x.amount && D(x.amount).gt(0)))
      items.push({
        code: 'fnf_recovery',
        amount: D(r.amount!),
        label: `${r.title}${r.reason ? ` · ${r.reason}` : ''}`.slice(0, 200),
        hold: r.status === 'open' ? 'Not returned or signed off yet.' : undefined,
      });
    for (const i of items) {
      if (edited.has(`${i.code}|${i.label.slice(0, 200)}`)) continue;
      if (i.amount.lte(0)) continue;
      await tx.oneTimePay.create({
        data: {
          organizationId: org,
          legalEntityId: f.legalEntityId,
          employeeId: f.employeeId,
          employmentId: f.employmentId,
          componentCode: i.code,
          amount: i.amount,
          periodStart: asDate(monthStart),
          source: 'fnf',
          sourceRef: f.id,
          reason: WORKED_OUT,
          label: i.label.slice(0, 200),
          holdReason: i.hold?.slice(0, 300) ?? null,
          status: 'approved',
          runId: f.runId,
          createdBy: SYSTEM,
        },
      });
    }
    // M05: approved expense claims queued for payroll and not paid by an approved payslip yet are paid in the F&F run
    // (the claim is marked paid when the run is paid, as for any payroll run).
    if (f.runId) {
      const queued = (await tx.expensePayment.findMany({ where: { organizationId: org, employeeId: f.employeeId, route: 'payroll', status: 'queued' }, select: { oneTimePayIds: true } })).flatMap((p) => p.oneTimePayIds);
      const onSlips = queued.length ? await tx.payslipLine.findMany({ where: { organizationId: org, sourceRef: { in: queued } }, select: { sourceRef: true, payslipId: true } }) : [];
      const approved = new Set((await tx.payslip.findMany({ where: { organizationId: org, id: { in: onSlips.map((l) => l.payslipId) }, status: 'approved' }, select: { id: true } })).map((s) => s.id));
      const paid = new Set(onSlips.filter((l) => approved.has(l.payslipId)).map((l) => l.sourceRef));
      await tx.oneTimePay.updateMany({
        where: { organizationId: org, id: { in: queued.filter((x) => !paid.has(x)) }, employmentId: f.employmentId, source: 'm05', status: 'approved', runId: null, holdReason: null },
        data: { runId: f.runId, periodStart: asDate(monthStart) },
      });
      // PAY-27: an earned wage access draw not yet taken back by an approved payslip is recovered in the F&F run.
      const ewa = await tx.oneTimePay.findMany({ where: { organizationId: org, employmentId: f.employmentId, source: 'ewa', status: 'approved', runId: null, holdReason: null }, select: { id: true } });
      const ewaOn = ewa.length ? await tx.payslipLine.findMany({ where: { organizationId: org, sourceRef: { in: ewa.map((x) => x.id) } }, select: { sourceRef: true, payslipId: true } }) : [];
      const ewaPaid = new Set((await tx.payslip.findMany({ where: { organizationId: org, id: { in: ewaOn.map((l) => l.payslipId) }, status: 'approved' }, select: { id: true } })).map((s) => s.id));
      const taken = new Set(ewaOn.filter((l) => ewaPaid.has(l.payslipId)).map((l) => l.sourceRef));
      const left = ewa.map((x) => x.id).filter((x) => !taken.has(x));
      if (left.length) await tx.oneTimePay.updateMany({ where: { organizationId: org, id: { in: left }, runId: null }, data: { runId: f.runId, periodStart: asDate(monthStart) } });
    }
  }

  /** The gratuity rules in force on the last day and the leaver's terms for them (fixed term, death in service). */
  private async gratuityTerms(tx: Tx, org: string, f: Settlement, joinedOn: Date) {
    const lwd = dateOf(f.lwd);
    const rules = await this.rules.published();
    const rs = inForce(rules, 'IN.SS-CODE', ['IN'], lwd) ?? inForce(rules, 'IN.GRATUITY', ['IN'], lwd);
    if (rs?.values.kind !== 'gratuity') return null;
    const type = await tx.employeeAssignment.findFirst({
      where: { organizationId: org, employmentId: f.employmentId, supersededAt: null, validFrom: { lte: f.lwd } },
      orderBy: { validFrom: 'desc' },
      select: { employmentTypeId: true },
    });
    const cat = type ? (await tx.employmentType.findFirst({ where: { organizationId: org, id: type.employmentTypeId }, select: { category: true } }))?.category : null;
    return { rs, terms: { joined: dateOf(joinedOn), lastDay: lwd, fixedTerm: cat === 'fixed_term', death: f.exitType === 'death' } };
  }

  /** Monthly pay on a date: gross of the plain earnings, and the gratuity wage (components flagged for it). */
  private payOn(tx: Tx, org: string, employmentId: string, on: string) {
    return payOn(tx, org, employmentId, on);
  }

  // ------------------------------------------------------------------------------------------ reading and editing

  private async viewer(user: ScopeUser) {
    const v = await payViewer(this.prisma, this.tenantPrisma, user);
    requireSelf(v);
    return v;
  }

  private async view(tx: Tx, org: string, f: Settlement) {
    const runs = [f.runId, f.secondRunId].filter((x): x is string => !!x);
    // The settlement's lines, and the expense claims paid in its runs.
    const items = await tx.oneTimePay.findMany({
      where: { organizationId: org, status: 'approved', OR: [{ source: 'fnf', sourceRef: f.id }, ...(runs.length ? [{ source: { in: ['m05', 'ewa'] }, employmentId: f.employmentId, runId: { in: runs } }] : [])] },
      orderBy: { createdAt: 'asc' },
    });
    const run = f.runId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.runId } }) : null;
    const slip = run
      ? await tx.payslip.findFirst({ where: { organizationId: org, runId: run.id, employmentId: f.employmentId, status: { in: ['draft', 'approved'] }, calcVersion: run.calcVersion } })
      : null;
    const net = slip?.net ?? null;
    const today = todayIst();
    const lwd = dateOf(f.lwd);
    const deadline = dateOf(f.deadline);
    const slipLines = slip ? await tx.payslipLine.findMany({ where: { organizationId: org, payslipId: slip.id }, orderBy: { position: 'asc' } }) : [];
    // Each line says whether it is paid or recovered (a recovery is never shown as "To pay").
    const codes = [...new Set([...items.map((i) => i.componentCode), ...slipLines.map((l) => l.componentCode)])];
    const comps = new Map((await tx.payComponent.findMany({ where: { organizationId: org, code: { in: codes } }, select: { code: true, kind: true, name: true, statutory: true } })).map((c) => [c.code.toLowerCase(), c]));
    const comp = (code: string) => comps.get(code.toLowerCase());
    const kindOf = (code: string) => (comp(code)?.kind === 'deduction' ? ('deduction' as const) : comp(code)?.kind === 'employer' ? ('employer' as const) : ('earning' as const));
    const explain = (i: (typeof items)[number]) => {
      const e = explained(i);
      return { ...e, title: moneyText(e.title), how: moneyText(e.how) };
    };
    const explained = (i: (typeof items)[number]) => {
      const name = comp(i.componentCode)?.name ?? i.componentCode;
      if (i.source === 'm05') return { title: `Pending reimbursement: ${i.reason.replace(/^Expense claim: /, '')}`, how: 'An approved expense claim not paid yet: it is paid with this settlement.', auto: true };
      if (i.source === 'ewa') return { title: name, how: `${i.reason} Not taken back by a payslip yet: it is recovered in this settlement.`, auto: true };
      if (i.reason !== WORKED_OUT) return { title: i.label ?? name, how: `Added by payroll: ${i.reason}`, auto: false };
      if (i.componentCode === 'fnf_recovery') return { title: i.label ?? name, how: 'Recorded in the exit clearance; pulled automatically and refreshed until the run is approved.', auto: true };
      return { title: name, how: i.label ?? name, auto: false };
    };
    // The payslip is current when it pays exactly the unheld lines now in the run (else the run needs recalculating).
    const ids = new Set(items.map((i) => i.id));
    const paidHere = new Map(slipLines.filter((l) => l.sourceRef && ids.has(l.sourceRef)).map((l) => [l.sourceRef!, l.amount]));
    const refs = slipLines.map((l) => l.sourceRef).filter((x): x is string => !!x && UUID.test(x));
    const gone = refs.length ? await tx.oneTimePay.count({ where: { organizationId: org, id: { in: refs }, OR: [{ status: { not: 'approved' } }, { holdReason: { not: null } }] } }) : 0;
    const current = !!slip && gone === 0 && items.filter((i) => i.runId === run!.id && !i.holdReason).every((i) => paidHere.get(i.id)?.eq(i.amount));
    // The payslip's own lines: salary to the last day, statutory deductions, TDS, loans (shown only while current).
    const salary = current
      ? slipLines
          .filter((l) => !(l.sourceRef && ids.has(l.sourceRef)) && ['earning', 'reimbursement', 'deduction'].includes(l.kind))
          .map((l) => {
            const st = comp(l.componentCode)?.statutory;
            return { code: l.componentCode, name: l.name, group: l.kind !== 'deduction' ? ('earning' as const) : st === 'tds' ? ('tds' as const) : st ? ('statutory' as const) : ('recovery' as const), amount: l.amount.toFixed(2), how: moneyText(l.explanation) };
          })
      : null;
    const sum = (xs: Prisma.Decimal[]) => xs.reduce((t, x) => t.add(x), D(0));
    const unheld = items.filter((i) => !i.holdReason);
    const counted = salary ? unheld.filter((i) => paidHere.has(i.id)) : unheld;
    const of = (k: 'earning' | 'deduction') => sum(counted.filter((i) => kindOf(i.componentCode) === k).map((i) => i.amount));
    const group = (k: string) => sum((salary ?? []).filter((l) => l.group === k).map((l) => D(l.amount)));
    const earnings = of('earning').add(group('earning'));
    const recoveries = of('deduction').add(group('recovery'));
    const wageLines = sum(counted.filter((i) => WAGE.includes(i.componentCode)).map((i) => i.amount)).add(sum(slipLines.filter((l) => salary && l.kind === 'earning' && !(l.sourceRef && ids.has(l.sourceRef))).map((l) => l.amount)));
    const rounding = sum(slipLines.filter((l) => l.componentCode === 'net_rounding').map((l) => l.amount));
    const money = (x: Prisma.Decimal) => (salary ? x.toFixed(2) : null);
    // Working days to the deadline on the person's holiday calendar (the days lifecycle counted it with).
    const place = await tx.employeeAssignment.findFirst({ where: { organizationId: org, employmentId: f.employmentId, supersededAt: null, validFrom: { lte: f.lwd } }, orderBy: { validFrom: 'desc' }, select: { locationId: true } });
    const [a, b] = today < deadline ? [today, deadline] : [deadline, today];
    const workingDaysLeft = workingDaysUntil(today, deadline, await holidaysNear(tx, org, place?.locationId ?? null, a, b));
    // Gratuity: the service counted, whether it is due, and by when (within 30 days of falling due, PG Act s.7(3)).
    const em = await tx.employment.findFirst({ where: { organizationId: org, id: f.employmentId }, select: { joinedOn: true } });
    const grat = em ? await this.gratuityTerms(tx, org, f, em.joinedOn) : null;
    const service = grat ? serviceYears(grat.terms.joined, lwd) : null;
    const due = grat ? gratuityDue(grat.rs, { ...grat.terms, lastWage: 0 }) : null;
    // PPL-22 absconding: recovery-only. While the absconding salary hold is on, the net payable waits until the person
    // claims it (never forfeited), so no wage deadline runs and the settlement is never "overdue".
    const heldForClaim =
      f.exitType === 'absconding' && Boolean(await tx.payrollWithhold.findFirst({ where: { organizationId: org, employmentId: f.employmentId, reasonCode: 'absconding', releasedAt: null }, select: { id: true } }));
    return {
      id: f.id,
      employeeId: f.employeeId,
      exitCaseId: f.exitCaseId,
      exitType: f.exitType,
      lwd,
      deadline,
      overdue: f.status === 'open' && deadline < today && run?.status !== 'approved' && !heldForClaim,
      heldForClaim,
      workingDaysLeft,
      status: f.status,
      runId: f.runId,
      runReference: run?.reference ?? null,
      runStatus: run?.status ?? null,
      secondRunId: f.secondRunId,
      net: net?.toFixed(2) ?? null,
      items: items.map((i) => ({
        id: i.id,
        componentCode: i.componentCode,
        kind: kindOf(i.componentCode),
        amount: i.amount.toFixed(2),
        label: i.label,
        ...explain(i),
        wage: WAGE.includes(i.componentCode),
        claim: i.source === 'm05',
        held: i.holdReason,
        // The short tag for a hold the system made (lines() holds only for these two); payroll's own holds say why in full.
        heldTag: i.holdReason && i.source === 'fnf' && i.createdBy === SYSTEM ? (i.componentCode === 'fnf_recovery' ? 'not returned yet' : 'permission needed') : null,
        inRun: i.runId,
        byPayroll: i.source === 'fnf' && i.createdBy !== SYSTEM,
      })),
      // null until the run's payslip pays exactly these lines (worked out when the run is calculated).
      salary,
      totals: {
        earnings: earnings.toFixed(2),
        wageLines: wageLines.toFixed(2),
        recoveries: recoveries.toFixed(2),
        tds: money(group('tds')),
        statutory: money(group('statutory')),
        rounding: money(rounding),
        net: money(earnings.sub(recoveries).sub(group('tds')).sub(group('statutory')).add(rounding)),
        held: sum(items.filter((i) => i.holdReason && kindOf(i.componentCode) === 'earning').map((i) => i.amount)).toFixed(2),
      },
      gratuity: service && due ? { eligible: due.eligible, years: service.completed, months: service.months % 12, counted: service.counted, minYears: due.minYears, dueBy: addDays(lwd, 30) } : null,
      // Death in service: who is paid and how much each gets of the net (accounts shown by their last four digits only).
      payees: ((f.payees as Payee[]) ?? []).map((p) => ({
        kind: p.kind,
        name: p.name,
        relation: p.relation,
        sharePercent: p.sharePercent,
        accountLast4: p.accountLast4 ?? null,
        ifsc: p.ifsc ?? null,
        amount: net ? r2(net.mul(p.sharePercent).div(100)).toFixed(2) : null,
      })),
      noticeWaived: f.noticeWaivedBy ? { by: f.noticeWaivedBy, reason: f.noticeWaiveReason } : null,
      ...(f.exitType === 'death' ? { taxNote: "No TDS is deducted on the payees' shares (verify with the partner CA)." } : {}),
      // PAY-11 Retrenchment: the permission recorded in People › Exits, shown on the run.
      permission: await retrenchmentPermission(tx, org, f, await this.rules.published()),
      version: f.version,
    };
  }

  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      // 5j-D2: HR with payroll.notice.waive sees the settlements (to waive a notice) and changes nothing else.
      const ids = [...new Set([...(await entitiesFor(tx, c, v, 'payroll.fnf.manage')), ...(await entitiesFor(tx, c, v, 'payroll.notice.waive'))])];
      await payScope(tx, ids);
      const rows = await tx.fnfSettlement.findMany({ where: { organizationId: c.organizationId, legalEntityId: { in: ids } }, orderBy: [{ status: 'asc' }, { deadline: 'asc' }], take: 200 });
      return Promise.all(rows.map((f) => this.view(tx, c.organizationId, f)));
    });
  }

  private async settlementIn(tx: Tx, c: CompanyContext, v: Awaited<ReturnType<FnfService['viewer']>>, id: string, key: 'payroll.fnf.manage' | 'payroll.notice.waive' = 'payroll.fnf.manage') {
    const ids = await entitiesFor(tx, c, v, key);
    await payScope(tx, ids);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fnf-edit:${id}`}))`;
    const f = await tx.fnfSettlement.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!f || !ids.includes(f.legalEntityId)) throw new NotFoundException('Not found');
    return f;
  }

  async get(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => this.view(tx, c.organizationId, await this.settlementIn(tx, c, v, id)));
  }

  /** Edit lines (amount, hold back with a reason, release), add lines, and record the payees' bank accounts. */
  async patch(ctx: TenantContext, user: ScopeUser, id: string, dto: FnfPatchDto) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const f = await this.settlementIn(tx, c, v, id);
      if (f.version !== dto.version) throw new ConflictException('The settlement changed since you opened it. Reload it.');
      if (f.status !== 'open') throw new ConflictException('This settlement is closed.');
      const first = f.runId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.runId } }) : null;
      const second = f.secondRunId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.secondRunId } }) : null;
      const open = second ? EDITABLE.includes(second.status) : !first || EDITABLE.includes(first.status);
      // After the first run is approved, only held lines change (they go in the second run).
      const firstDone = first?.status === 'approved';
      if (!open && !firstDone) throw new ConflictException('The F&F run is waiting for approval or approved; lines cannot change now.');
      for (const x of dto.items ?? []) {
        const row = await tx.oneTimePay.findFirst({ where: { organizationId: org, id: x.id, source: 'fnf', sourceRef: f.id, status: 'approved' } });
        if (!row) throw new NotFoundException('Not found');
        if (firstDone && !second && row.runId) throw new ConflictException('This line was paid in the F&F run.');
        if (x.holdReason && (WAGE.includes(row.componentCode) || (await tx.payComponent.findFirst({ where: { organizationId: org, code: row.componentCode } }))?.kind !== 'earning'))
          throw new BadRequestException('Only a non-wage payment can be held: wage lines are due within 2 working days, and a recovery is not paid.');
        await tx.oneTimePay.update({
          where: { id: row.id },
          data: {
            ...(x.amount !== undefined ? { amount: x.amount } : {}),
            ...(x.holdReason !== undefined ? { holdReason: x.holdReason } : {}),
            ...(x.remove ? { status: 'cancelled' } : {}),
            createdBy: v.userId!,
          },
        });
        await audit(tx, c, 'payroll.fnf.line_changed', 'fnf_settlement', f.id, {
          lineId: row.id,
          componentCode: row.componentCode,
          amount: x.amount ?? null,
          held: x.holdReason ?? null,
          removed: !!x.remove,
          reason: dto.reason,
        });
      }
      for (const x of dto.add ?? []) {
        const comp = await tx.payComponent.findFirst({ where: { organizationId: org, code: x.componentCode, status: 'active' } });
        if (!comp || comp.statutory || !['earning', 'deduction', 'employer'].includes(comp.kind))
          throw new BadRequestException('Choose an earning, deduction or employer component (not a statutory one).');
        const runId = firstDone ? null : f.runId;
        const row = await tx.oneTimePay.create({
          data: {
            organizationId: org,
            legalEntityId: f.legalEntityId,
            employeeId: f.employeeId,
            employmentId: f.employmentId,
            componentCode: comp.code,
            amount: x.amount,
            periodStart: asDate(`${dateOf(f.lwd).slice(0, 7)}-01`),
            source: 'fnf',
            sourceRef: f.id,
            reason: dto.reason,
            label: x.label,
            status: 'approved',
            runId,
            createdBy: v.userId!,
          },
        });
        await audit(tx, c, 'payroll.fnf.line_added', 'fnf_settlement', f.id, { lineId: row.id, componentCode: comp.code, amount: x.amount, reason: dto.reason });
      }
      const fresh = await tx.fnfSettlement.update({ where: { id: f.id }, data: { version: { increment: 1 } } });
      return this.view(tx, org, fresh);
    });
  }

  /** Death in service: who is paid and their shares, with their bank accounts encrypted (step-up by the route). */
  async payees(ctx: TenantContext, user: ScopeUser, id: string, dto: FnfPayeesDto) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const f = await this.settlementIn(tx, c, v, id);
      if (f.version !== dto.version) throw new ConflictException('The settlement changed since you opened it. Reload it.');
      if (f.status !== 'open') throw new ConflictException('This settlement is closed.');
      if (f.exitType !== 'death') throw new BadRequestException('Payees are recorded only for a death in service.');
      if (dto.payees.some((p) => !!p.accountNumber !== !!p.ifsc)) throw new BadRequestException('Give the IFSC with each bank account.');
      const total = dto.payees.reduce((t, p) => t.add(p.sharePercent), D(0));
      if (!total.eq(100)) throw new BadRequestException('The shares must add up to 100%.');
      const payees: Payee[] = dto.payees.map((p) => ({
        kind: p.kind,
        name: p.name,
        relation: p.relation,
        sharePercent: D(p.sharePercent).toFixed(2),
        ...(p.accountNumber
          ? {
              accountEnc: sealValue(this.crypto, org, f.employeeId, p.accountNumber),
              accountHash: hashValue(this.crypto, org, 'payee_account', p.accountNumber),
              accountLast4: p.accountNumber.slice(-4),
              ifsc: p.ifsc ?? null,
            }
          : {}),
      }));
      await tx.fnfSettlement.update({ where: { id: f.id }, data: { payees: payees as unknown as Prisma.InputJsonValue } });
      await audit(tx, c, 'payroll.fnf.payees_changed', 'fnf_settlement', f.id, {
        payees: payees.map((p) => ({ name: p.name, sharePercent: p.sharePercent, accountLast4: p.accountLast4 ?? null })),
        reason: dto.reason,
      });
      const fresh = await tx.fnfSettlement.update({ where: { id: f.id }, data: { version: { increment: 1 } } });
      return this.view(tx, org, fresh);
    });
  }

  /** HR waives the unserved notice for this person (5g-D5), with a reason; the recovery line goes. */
  async waiveNotice(ctx: TenantContext, user: ScopeUser, id: string, reason: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const f = await this.settlementIn(tx, c, v, id, 'payroll.notice.waive');
      if (f.status !== 'open') throw new ConflictException('This settlement is closed.');
      if (f.noticeWaivedBy) throw new ConflictException('The notice is already waived.');
      const run = f.runId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.runId } }) : null;
      if (run && !EDITABLE.includes(run.status)) throw new ConflictException('The F&F run is waiting for approval or approved; the notice cannot be waived now.');
      await tx.fnfSettlement.update({ where: { id: f.id }, data: { noticeWaivedBy: v.userId, noticeWaiveReason: reason, version: { increment: 1 } } });
      const gone = await tx.oneTimePay.updateMany({ where: { organizationId: org, source: 'fnf', sourceRef: f.id, componentCode: 'notice_recovery', status: 'approved' }, data: { status: 'cancelled' } });
      await audit(tx, c, 'payroll.fnf.notice_waived', 'fnf_settlement', f.id, { reason, linesRemoved: gone.count });
      return this.view(tx, org, await tx.fnfSettlement.findFirstOrThrow({ where: { id: f.id } }));
    });
  }

  /** The second F&F run: the lines released after the first run was approved (held lines stay until released). */
  async secondRun(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const f = await this.settlementIn(tx, c, v, id);
      const first = f.runId ? await tx.payrollRun.findFirst({ where: { organizationId: org, id: f.runId } }) : null;
      if (!first || first.status !== 'approved') throw new ConflictException('Approve the F&F run first; the second run pays what was held back.');
      if (f.secondRunId) throw new ConflictException('This settlement already has its second run.');
      const ready = await tx.oneTimePay.findMany({ where: { organizationId: org, source: 'fnf', sourceRef: f.id, status: 'approved', runId: null, holdReason: null } });
      if (!ready.length) throw new ConflictException('Nothing is released for a second run yet. Release a held line first.');
      const { from, to } = monthRange(todayIst().slice(0, 7));
      const run = await tx.payrollRun.create({
        data: {
          organizationId: org,
          legalEntityId: f.legalEntityId,
          payGroupId: first.payGroupId,
          periodStart: asDate(from),
          periodEnd: asDate(to),
          runType: 'offcycle',
          offcycleKind: 'fnf',
          reference: await this.runReference(tx, org),
          preparedBy: v.userId!,
        },
      });
      await tx.oneTimePay.updateMany({ where: { id: { in: ready.map((x) => x.id) } }, data: { runId: run.id, periodStart: asDate(from) } });
      await tx.fnfSettlement.update({ where: { id: f.id }, data: { secondRunId: run.id, version: { increment: 1 } } });
      await audit(tx, c, 'payroll.fnf.second_run', 'fnf_settlement', f.id, { runId: run.id, lines: ready.length });
      return { runId: run.id, lines: ready.length };
    });
  }

  /** Daily (PAY-7.04 SLA): settlements whose deadline is today or tomorrow and whose run is not approved alert payroll. */
  async alertDue(today = todayIst()): Promise<number> {
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.organization.findMany({ select: { id: true } }));
    let n = 0;
    for (const o of orgs) {
      const c = this.sys(o.id);
      const due = await this.tenantPrisma.forTenant(c, async (tx) => {
        const entities = (await tx.legalEntity.findMany({ where: { organizationId: o.id }, select: { id: true } })).map((e) => e.id);
        await payScope(tx, entities);
        const rows = await tx.fnfSettlement.findMany({
          where: { organizationId: o.id, status: 'open', deadline: { lte: asDate(addDays(today, 1)) }, OR: [{ alertedOn: null }, { alertedOn: { lt: asDate(today) } }] },
        });
        const out: { users: string[]; id: string; text: string }[] = [];
        for (const f of rows) {
          const run = f.runId ? await tx.payrollRun.findFirst({ where: { organizationId: o.id, id: f.runId }, select: { status: true } }) : null;
          if (run?.status === 'approved' || run?.status === 'paid') continue;
          await tx.fnfSettlement.update({ where: { id: f.id }, data: { alertedOn: asDate(today) } });
          out.push({
            users: await payHolders(tx, o.id, 'payroll.fnf.manage', f.legalEntityId, today),
            id: f.id,
            text: `A full and final settlement is due by ${dateOf(f.deadline)}${dateOf(f.deadline) < today ? ' and is late' : ''}.`,
          });
        }
        return out;
      });
      for (const d of due) {
        n++;
        await this.notifications
          .notifySystem(
            { organizationId: o.id, isSuperAdmin: false },
            d.users,
            'payroll.fnf.due',
            { entityType: 'fnf_settlement', entityId: d.id, contextText: d.text, linkPath: '/yx/payroll/fnf' },
            { subject: 'A full and final settlement is due', html: `<p>${d.text} Open YukthiX to finish it.</p>` },
          )
          .catch(() => undefined);
      }
    }
    return n;
  }
}

/** The retrenchment lines of a settlement (held until the government's permission is recorded, when it is needed). */
export const RETRENCHMENT_CODES = ['retrenchment_comp', 'notice_pay', 'reskilling_fund'];

/** "18 Sep 2026": the house date in text the run shows. */
const houseDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * PAY-11 Retrenchment: whether the retrenchment needs the government's permission (IN.IR threshold on the workers recorded
 * on the exit case), and the permission recorded in People › Exits ("granted by … on …"), shown on the run.
 */
export async function retrenchmentPermission(tx: Tx, org: string, f: { exitType: string; exitCaseId: string; lwd: Date }, rules: RuleSet[]) {
  if (f.exitType !== 'retrenchment') return null;
  const k = await tx.exitCase.findFirst({ where: { organizationId: org, id: f.exitCaseId }, select: { irPermissionId: true, retrenchment: true } });
  const workers = (k?.retrenchment as { workers?: number } | null)?.workers ?? 0;
  const irRs = inForce(rules, 'IN.IR', ['IN'], dateOf(f.lwd));
  const threshold = (irRs?.values as { permissionThreshold?: number | string } | undefined)?.permissionThreshold;
  const needed = threshold != null && workers >= Number(threshold);
  const p = k?.irPermissionId ? await tx.irPermissionRequest.findFirst({ where: { organizationId: org, id: k.irPermissionId }, select: { authority: true, status: true, appliedOn: true, decidedOn: true, orderNumber: true } }) : null;
  const granted = !!p && (p.status === 'granted' || p.status === 'deemed');
  return {
    needed,
    workers,
    granted,
    status: p?.status ?? null,
    // Founder 2 Nov 2026: "authority, order no., granted on date" (the order number when one was recorded).
    reference: p ? `${p.authority}, ${p.orderNumber ? `order no. ${p.orderNumber}, ` : ''}${p.status === 'deemed' ? 'deemed granted' : p.status === 'granted' ? 'granted' : p.status === 'refused' ? 'refused' : 'applied'} ${p.decidedOn ? `on ${houseDate(p.decidedOn)}` : `(applied ${houseDate(p.appliedOn)})`}` : null,
  };
}
