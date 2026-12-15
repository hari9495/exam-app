import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { projectTax, type TaxInputs, type TaxProjection } from './tax';
import { IN_STATES } from '../org-structure/org-validation';
import { rateInMonth, type EligibilityRateOn } from './bonus';
import { Citation, RuleSet, cite, StatutoryError, MissingRuleError, bonus, codeWage, deductionCap, esi, exitExempt, gratuity, inForce, injury, loanPerquisite, lwf, maternity, minWage, minWageTableFor, pf, pt, subsistence, type PerqLoanIn } from '../statutory/evaluator';

// The payroll calculation (M03-BUILD-DESIGN §9.4, PAY-3.04 … 3.16): a pure function of one person's month snapshot and the
// rule sets. It reads no database and no clock, so a payslip can be reproduced from its snapshot with the rule versions it
// used (§3.5), and golden and property tests call the same function. Money is Decimal; every line explains itself and
// cites the rule it came from. TDS (batch 5e, §8.5) comes from the same pure tax function as the employee's tax sheet.

export const ENGINE_VERSION = '5k.3';
const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x);
const ZERO = D(0);
const r2 = (x: Prisma.Decimal) => x.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
const roundFor = (x: Prisma.Decimal, how: string) => (how === 'none' ? r2(x) : how === 'up_rupee' ? x.ceil() : x.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP));
const rupees = (x: Prisma.Decimal.Value) => `₹${D(x).toFixed(2)}`;
const dayNo = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000;

/** A segment cut where a version of `statute` starts inside it: each part with its own days and its own rule (EPFO: September
 *  2026 PF on 15,000 for 1-16 Sep and 25,000 for 17-30 Sep, wages and ceilings pro rata by days, one ECR). */
export function ruleParts(rules: readonly RuleSet[], statute: string, jur: string, from: string, to: string) {
  const cuts = [...new Set(rules.filter((r) => r.statute === statute && r.jurisdiction === jur && r.validFrom > from && r.validFrom <= to).map((r) => r.validFrom))].sort();
  return [from, ...cuts].map((start, k) => {
    const end = k < cuts.length ? dayNo(cuts[k]) - 1 : dayNo(to);
    return { from: start, days: end - dayNo(start) + 1, rs: inForce(rules, statute, [jur], start) };
  });
}

export interface CalcComponent {
  code: string;
  name: string;
  kind: 'earning' | 'deduction' | 'employer' | 'reimbursement' | 'info';
  pfWage: boolean;
  /** B2: with pfWage, part of the PF wage only while the rest of the month's PF wage is below the ceiling. */
  pfBelowCeiling?: boolean;
  esiWage: boolean;
  ptWage: boolean;
  gratuityWage: boolean;
  bonusWage: boolean;
  codeWagePart: boolean;
  codeExclusion: boolean;
  prorated: boolean;
  rounding: 'none' | 'rupee' | 'up_rupee';
  statutory: string | null;
  /** Batch 5e: counts as salary income for tax (absent = taxable). */
  taxable?: boolean;
}

/** One stretch of the month with the same compensation and place (P06 segments). */
export interface Segment {
  from: string;
  to: string;
  days: number;
  /** Monthly amounts of the package in force (plain earnings only are used; statutory lines are worked out here). */
  lines: { code: string; monthly: string }[];
  payBasis: 'monthly' | 'hourly' | 'daily';
  rate: string | null;
  otMultiplier: string | null;
  holidayMultiplier: string | null;
  state: string;
  zone: string | null;
  /** 5c-D2: the job's skill class (minimum-wage tables); absent or null means the lowest class with a warning. */
  skill?: string | null;
  changeId: string | null;
}

export interface Snapshot {
  employeeId: string;
  employmentId: string;
  legalEntityId: string;
  period: { start: string; end: string; days: number };
  /** PAY-9.01: a weekly or fortnightly run; the one that ends the month carries PT, LWF and TDS on the month so far. */
  sub?: { k: number; final: boolean; mtd?: { taxable: string; ptWage: string; basic: string; hra: string } };
  dayBasis: 'calendar' | '30' | '26';
  segments: Segment[];
  components: CalcComponent[];
  /** Attendance (the frozen M02 feed) and manual LOP (assumed-present groups) as used. */
  attendance: { lopDays: string; source: 'feed' | 'manual' | 'none'; otMinutes: { normal: number; weeklyOff: number; holiday: number }; timesheetMinutes: number };
  profile: { pf: boolean; eps: boolean; vpfPercent: string; pfOnActualWage: boolean; esi: 'yes' | 'no' | 'by_wage'; esiCoveredThisPeriod: boolean; pwd: boolean; ptState: string; ptOff?: boolean; lwfState: string | null; gender: string | null; age: number };
  /** ptWage / halfPtWage (review M5, M6): the PT wage of approved payslips earlier in the financial year / half-year. */
  ytd: { pt: string; ptWage?: string; halfPtWage?: string };
  /** Review M3: the employment's joining date (LWF coverage by days employed). */
  joinedOn?: string;
  /** Answer 2762: the job record marks a manager or supervisor (LWF exclusions above the state's pay level). */
  supervisory?: boolean;
  /** `label`: the payslip text of an arrears or F&F item (batch 5g). */
  /** settled: arrears from an approved worksheet, which already carries their PF, ESI, PT and LWF (5g-D6, E3 review item 8). */
  oneTime: { id: string; code: string; amount: string; days: number | null; label?: string; separate?: boolean; grossUp?: boolean; settled?: boolean }[];
  /** inFeedDays: the part of `days` the Time feed already counts as unpaid (HLP-12 answer 65), not taken off again. */
  special: { kind: 'suspension' | 'maternity' | 'injury'; days: string; daysBefore: number; inFeedDays?: string }[];
  averageDailyWage: string | null;
  recoveries: {
    courtOrders: { id: string; ref: string; amount: string | null; percent: string | null; priorityDate: string; remaining: string | null }[];
    loans: { id: string; emi: string; outstanding: string }[];
    carryForwards: { id: string; balance: string }[];
    /** Batch 5g: overpayments the employee agreed to repay, by instalment (absent before 5g). */
    overpayments?: { id: string; instalment: string; balance: string }[];
  };
  /** bonusRateOn: the company's payroll.bonus.eligibility_rate_on (answer 3304; absent on earlier snapshots). */
  options: { bonusRate: string | null; bonusPayment: 'annual' | 'monthly'; bonusRateOn?: EligibilityRateOn; protectedNetPercent: string; netRounding: 'none' | 'rupee'; standardDailyHours: string };
  held: boolean;
  /** Batch 5e: the tax inputs (absent before 5e; then no TDS line). */
  tax?: TaxInputs | null;
  /** D14: the person's open loans and advances for the loan perquisite (absent before D14; then none). */
  perqLoans?: PerqLoanIn[];
  /**
   * Batch 5g: an off-cycle run (absent = the regular payslip). `fnf` is the leaver's last pay: salary to the last day plus
   * the settlement items. The others pay only their items: no salary, no monthly PT, LWF or provisions, and TDS is the
   * extra tax the items cause for the year, taken in full now.
   */
  offcycle?: 'fnf' | 'bonus' | 'arrears' | 'correction' | 'payment';
}

export interface CalcLine {
  code: string;
  name: string;
  kind: CalcComponent['kind'];
  segmentNo: number;
  amount: string;
  quantity?: string;
  rate?: string;
  explanation: string;
  rule?: Citation;
  verify?: boolean;
  sourceRef?: string;
  /** Enterprise E5 (O16): paid separately (its own bank file line and payslip section). */
  separate?: boolean;
}

export interface CalcResult {
  lines: CalcLine[];
  gross: string;
  deductions: string;
  net: string;
  employerCost: string;
  verify: boolean;
  ruleVersions: Record<string, string>;
  recoveries: { courtOrders: { id: string; amount: string }[]; loans: { id: string; amount: string }[]; carryForwards: { id: string; amount: string }[]; overpayments: { id: string; amount: string }[] };
  deferred: { kind: string; ref: string; amount: string }[];
  /** PAY-19 "Deduction cap check": the wages, the legal cap, the protected net and the statutory deductions it worked from. */
  cap?: { wages: string; limit: string; protectedNet: string; statutory: string };
  carryForward: string;
  minWage: { monthly: string; below: boolean; floorApplied: boolean; skillFallback: boolean } | null;
  /** Batch 5e: the projection behind the TDS line (the tax sheet shows this, YX-TAX-06). */
  tax: TaxProjection | null;
  resultHash: string;
}

/** A stable SHA-256 of any JSON value (keys sorted), for snapshot and result hashes. */
export function hashOf(v: unknown): string {
  const canon = (x: unknown): unknown => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x as object).sort().map((k) => [k, canon((x as Record<string, unknown>)[k])])) : x);
  return createHash('sha256').update(JSON.stringify(canon(v))).digest('hex');
}

/** The rule set of `statute` the calculation used (statute × jurisdiction → version, recorded on the payslip). */
export function calculatePayslip(s: Snapshot, rules: RuleSet[]): CalcResult {
  const on = s.period.end;
  const month = Number(on.slice(5, 7));
  const monthDays = s.period.days;
  const basis = s.dayBasis === 'calendar' ? monthDays : Number(s.dayBasis);
  const comps = new Map(s.components.map((c) => [c.code, c]));
  const used = new Map<string, RuleSet>();
  const rule = (statute: string, jur: string[] = ['IN']) => {
    const rs = inForce(rules, statute, jur, on);
    if (rs) used.set(`${rs.statute}|${rs.jurisdiction}`, rs);
    return rs;
  };
  const need = (rs: RuleSet | null, what: string) => {
    if (!rs) throw new StatutoryError(`No ${what} rules are in force on ${on}.`);
    return rs;
  };
  const lines: CalcLine[] = [];
  const add = (l: Omit<CalcLine, 'amount'> & { amount: Prisma.Decimal }) => {
    if (l.amount.isZero() && l.kind !== 'info') return;
    lines.push({ ...l, amount: l.amount.toFixed(2), ...(l.rule ? { verify: l.rule.verify } : {}) });
  };
  const nameOf = (code: string, fallback: string) => comps.get(code)?.name ?? fallback;
  const statCode = (key: string) => s.components.find((c) => c.statutory === key)?.code ?? key;

  // 1–2. Days: LOP from the feed or the manual entry, plus days paid as a benefit instead of salary; split by segment.
  const special = (k: string) => s.special.filter((x) => x.kind === k).reduce((t, x) => t.add(x.days), ZERO);
  // Injury days already counted as unpaid by the Time feed (an unpaid injury leave type) are not taken off twice.
  const inFeed = s.attendance.source === 'feed' ? s.special.filter((x) => x.kind === 'injury').reduce((t, x) => t.add(x.inFeedDays ?? 0), ZERO) : ZERO;
  const unpaid = D(s.attendance.lopDays).add(special('suspension')).add(special('maternity')).add(Prisma.Decimal.max(ZERO, special('injury').sub(inFeed)));
  if (unpaid.gt(monthDays)) throw new StatutoryError(`Unpaid days (${unpaid.toFixed(2)}) are more than the days in the month.`);
  const segDays = s.segments.reduce((t, g) => t + g.days, 0);
  const lopOf = (g: Segment) => (segDays ? unpaid.mul(g.days).div(segDays) : ZERO);

  const itemsOnly = !!s.offcycle && s.offcycle !== 'fnf';
  // 2. Earnings per segment: proration once (YX-PAY-02); rate-based pay (YX-PAY-24); OT.
  s.segments.forEach((g, i) => {
    if (itemsOnly) return;
    const lop = lopOf(g);
    if (g.payBasis !== 'monthly') {
      const rate = D(g.rate ?? 0);
      const qty = g.payBasis === 'hourly' ? D(s.attendance.timesheetMinutes).div(60).mul(g.days).div(segDays || 1) : D(g.days).sub(lop);
      add({ code: 'basic', name: nameOf('basic', 'Basic'), kind: 'earning', segmentNo: i, amount: r2(qty.mul(rate)), quantity: qty.toFixed(2), rate: rate.toFixed(4), explanation: `${qty.toFixed(2)} ${g.payBasis === 'hourly' ? 'hours' : 'days'} at ${rupees(rate)} (${g.payBasis} rate).` });
      return;
    }
    for (const pl of g.lines) {
      const c = comps.get(pl.code);
      if (!c || c.kind !== 'earning' || c.statutory) continue;
      const m = D(pl.monthly);
      const share = m.mul(g.days).div(monthDays);
      const cut = c.prorated ? m.div(basis).mul(lop) : ZERO;
      const amount = roundFor(Prisma.Decimal.max(ZERO, share.sub(cut)), c.rounding);
      const why = c.prorated && (g.days !== monthDays || !lop.isZero()) ? `${rupees(m)} a month × ${g.days} of ${monthDays} days${lop.isZero() ? '' : `, less ${lop.toFixed(2)} unpaid days at ${rupees(m)} ÷ ${basis}`}.` : g.days !== monthDays ? `${rupees(m)} a month × ${g.days} of ${monthDays} days (not reduced for unpaid days).` : `${rupees(m)} a month, the full month.`;
      add({ code: c.code, name: c.name, kind: 'earning', segmentNo: i, amount, explanation: why, sourceRef: g.changeId ?? undefined });
    }
  });
  const last = s.segments[s.segments.length - 1];
  // The ordinary rate of wages for overtime: basic and allowances of the package (not bonus, overtime or arrears, which
  // are never in the package), per day of the month and standard hour.
  const ordinaryMonthly = last ? last.lines.filter((l) => comps.get(l.code)?.kind === 'earning' && !comps.get(l.code)?.statutory).reduce((t, l) => t.add(l.monthly), ZERO) : ZERO;
  if (!itemsOnly && last && (s.attendance.otMinutes.normal || s.attendance.otMinutes.weeklyOff || s.attendance.otMinutes.holiday) && last.otMultiplier) {
    const hourly = last.payBasis === 'hourly' ? D(last.rate ?? 0) : ordinaryMonthly.div(D(monthDays).mul(s.options.standardDailyHours));
    for (const [k, mins, mult] of [['normal', s.attendance.otMinutes.normal, last.otMultiplier], ['weekly off', s.attendance.otMinutes.weeklyOff, last.otMultiplier], ['holiday', s.attendance.otMinutes.holiday, last.holidayMultiplier ?? last.otMultiplier]] as const) {
      if (!mins) continue;
      const hours = D(mins).div(60);
      add({ code: 'ot', name: nameOf('ot', 'Overtime'), kind: 'earning', segmentNo: s.segments.length - 1, amount: r2(hours.mul(hourly).mul(mult)), quantity: hours.toFixed(2), rate: hourly.mul(mult).toFixed(4), explanation: `${hours.toFixed(2)} ${k} overtime hours at ${mult} × the ordinary hourly rate ${rupees(hourly)}.` });
    }
  }
  // One-time pay (recurring items prorated in their last month, YX-PAY: fixes C-D9).
  for (const o of s.oneTime) {
    const c = comps.get(o.code);
    const amount = o.days === null ? D(o.amount) : D(o.amount).mul(o.days).div(monthDays);
    add({ code: o.code, name: c?.name ?? o.code, kind: c?.kind === 'deduction' || c?.kind === 'employer' || c?.kind === 'reimbursement' ? c.kind : 'earning', segmentNo: 0, amount: r2(amount), explanation: o.label ?? (o.days === null ? `One-time pay for this month${o.separate ? ', paid separately' : ''}.` : `Recurring pay ${rupees(o.amount)} for ${o.days} of ${monthDays} days (its last month).`), sourceRef: o.id, ...(o.separate ? { separate: true } : {}) });
  }

  // 3. Wage bases from flags; the Code wage add-back (YX-PAY-47).
  // E3 review item 8: worksheet arrears are in no PF, ESI, PT or LWF wage; their worksheet already has those differences.
  const settled = new Set(s.oneTime.filter((o) => o.settled).map((o) => o.id));
  const statWage = (l: { sourceRef?: string }) => !(l.sourceRef && settled.has(l.sourceRef));
  const pfEarned = (seg: number, below: boolean) => lines.filter((l) => l.kind === 'earning' && l.segmentNo === seg && statWage(l) && comps.get(l.code)?.pfWage === true && !!comps.get(l.code)?.pfBelowCeiling === below).reduce((t, l) => t.add(l.amount), ZERO);
  const earned = (flag: keyof CalcComponent, seg?: number) => lines.filter((l) => l.kind === 'earning' && (seg === undefined || l.segmentNo === seg) && (flag !== 'esiWage' && flag !== 'ptWage' || statWage(l)) && comps.get(l.code)?.[flag] === true).reduce((t, l) => t.add(l.amount), ZERO);
  // shortcut: the Code wage add-back tests a whole month's pay, so the regular run does it; item-only off-cycles skip it.
  const codeRs = itemsOnly ? null : rule('IN.WAGES-CODE');
  const cw = codeRs ? codeWage(codeRs, { wageParts: earned('codeWagePart'), exclusions: earned('codeExclusion') }) : null;
  const addBack = cw ? D(cw.addBack) : ZERO;
  if (cw && addBack.gt(0)) add({ code: 'code_wage_add_back', name: 'Code wage add-back', kind: 'info', segmentNo: 0, amount: addBack, explanation: `Allowances excluded from wages pass the limit; ${rupees(addBack)} is added back to the wage for PF, ESI, gratuity and bonus.`, rule: cw.citation });

  // Benefits paid instead of salary for special days (PAY-3.13 / 3.14).
  const dailyWage = ordinaryMonthly.div(monthDays);
  for (const x of s.special) {
    if (x.kind === 'suspension') {
      const r = subsistence(need(rule('IN.SUBSISTENCE'), 'subsistence allowance'), { dailyWage, days: Number(x.days), daysBefore: x.daysBefore });
      add({ code: 'subsistence', name: 'Subsistence allowance', kind: 'earning', segmentNo: 0, amount: r.amount, quantity: x.days, explanation: `${x.days} days of suspension: ${r.firstDays} at the first rate and ${r.laterDays} at the later rate of the daily wage ${rupees(dailyWage)}.`, rule: r.citation });
    } else if (x.kind === 'maternity') {
      const r = maternity(need(rule('IN.MATERNITY'), 'maternity benefit'), { averageDailyWage: s.averageDailyWage ?? dailyWage, days: Number(x.days), esiCovered: s.profile.esiCoveredThisPeriod });
      add({ code: 'maternity_benefit', name: 'Maternity benefit', kind: r.payer === 'esi' ? 'info' : 'earning', segmentNo: 0, amount: r.amount, quantity: x.days, explanation: r.payer === 'esi' ? `${x.days} days of maternity leave: ESI pays the benefit.` : `${x.days} days at the average daily wage ${rupees(s.averageDailyWage ?? dailyWage)}.`, rule: r.citation });
    } else {
      const r = injury(need(rule('IN.EC'), 'injury pay'), { monthlyWage: dailyWage.mul(monthDays), days: Number(x.days), monthDays, esiCovered: s.profile.esiCoveredThisPeriod });
      add({ code: 'injury_pay', name: 'Injury pay', kind: r.payer === 'esi' ? 'info' : 'earning', segmentNo: 0, amount: r.amount, quantity: x.days, explanation: r.payer === 'esi' ? `${x.days} days of injury leave: ESI pays the disablement benefit.` : `${x.days} days of temporary disablement at the half-monthly rate of monthly wages.`, rule: r.citation });
    }
  }

  // 4. Statutory: PF with its ceiling per segment (YX-PAY-17), ESI per contribution period, PT by work state with the
  //    annual cap, LWF, gratuity and bonus provisions.
  if (s.profile.pf) {
    const pfRs = need(rule('IN.PF'), 'PF');
    let emp = ZERO;
    let epf = ZERO;
    let eps = ZERO;
    let edli = ZERO;
    let base = ZERO;
    let paidOn = ZERO;
    let split = false;
    // shortcut: an item-only off-cycle takes PF on all its PF wage under one full-month ceiling, not each arrears month's own.
    (itemsOnly ? [{ ...s.segments[0], days: monthDays }] : s.segments).forEach((g, i) => {
      // A PF version that starts inside the segment splits it by days, each part on its own rule (any mid-month change).
      const parts = itemsOnly ? [{ days: g.days, rs: pfRs }] : ruleParts(rules, 'IN.PF', 'IN', g.from, g.to);
      if (parts.length > 1) split = true;
      for (const p of parts) {
        const rs = need(p.rs, 'PF');
        const f = D(p.days).div(monthDays);
        const share = D(p.days).div(g.days || 1);
        const v = rs.values as Record<string, string>;
        const scaled: RuleSet = { ...rs, values: { ...rs.values, wageCeiling: D(v.wageCeiling).mul(f).toFixed(2), epsCeiling: D(v.epsCeiling).mul(f).toFixed(2), edliCeiling: D(v.edliCeiling).mul(f).toFixed(2) } };
        // B2 (answer 2403): a "below the ceiling" component counts only while the rest of the PF wage (earned, after loss of
        // pay) is under this part's ceiling.
        const always = pfEarned(i, false).add(addBack.mul(g.days).div(segDays || 1)).mul(share);
        const wage = always.lt(D(scaled.values.wageCeiling as string)) ? always.add(pfEarned(i, true).mul(share)) : always;
        const r = pf(scaled, { pfWage: wage, onActualWage: s.profile.pfOnActualWage, age: s.profile.age });
        emp = emp.add(r.employee);
        edli = edli.add(r.edli);
        base = base.add(wage);
        paidOn = paidOn.add(r.base);
        if (s.profile.eps) {
          epf = epf.add(r.epf);
          eps = eps.add(r.eps);
        } else epf = epf.add(r.epf).add(r.eps);
      }
    });
    const c = pfRs ? { statute: pfRs.statute, jurisdiction: pfRs.jurisdiction, version: pfRs.version, verify: pfRs.verify } : undefined;
    const ceil = s.profile.pfOnActualWage ? 'on actual wage' : 'up to the wage ceiling for the days in each part of the month';
    add({ code: statCode('pf_employee'), name: nameOf(statCode('pf_employee'), 'Provident fund'), kind: 'deduction', segmentNo: 0, amount: emp, explanation: `Employee PF on the PF wage ${rupees(r2(base))} (${ceil}${split ? '; the PF rules changed during the month, so each part uses the rule in force for its days' : ''}).`, rule: c });
    if (D(s.profile.vpfPercent).gt(0)) add({ code: 'vpf', name: nameOf('vpf', 'Voluntary provident fund'), kind: 'deduction', segmentNo: 0, amount: roundFor(base.mul(s.profile.vpfPercent).div(100), 'rupee'), explanation: `Voluntary PF at ${s.profile.vpfPercent}% of the PF wage, as the employee chose.` });
    add({ code: statCode('pf_employer'), name: nameOf(statCode('pf_employer'), 'Provident fund (employer)'), kind: 'employer', segmentNo: 0, amount: epf, explanation: s.profile.eps ? 'Employer share to the provident fund (after the pension part).' : 'Employer share, all to the provident fund (not a pension member).', rule: c });
    add({ code: 'eps_employer', name: 'Pension fund (employer)', kind: 'employer', segmentNo: 0, amount: eps, explanation: `Employer share to the pension fund (capped; none from age ${String(pfRs.values.epsStopAge)}).`, rule: c });
    add({ code: 'edli_employer', name: 'EDLI (employer)', kind: 'employer', segmentNo: 0, amount: edli, explanation: 'Deposit-linked insurance on the PF wage up to its ceiling.', rule: c });
    add({ code: 'pf_admin', name: 'PF admin charges (employer)', kind: 'employer', segmentNo: 0, amount: roundFor(paidOn.mul(String(pfRs.values.adminRate)), 'rupee'), explanation: 'PF administration charges on this wage (the establishment minimum is settled on the challan).', rule: c });
  }
  const esiRs = rule('IN.ESI');
  if (esiRs && s.profile.esi !== 'no') {
    const covered = s.profile.esi === 'yes' || s.profile.esiCoveredThisPeriod;
    // The average daily wage is over the days paid in the period (days employed less unpaid days).
    const r = esi(esiRs, { esiWage: earned('esiWage').add(addBack), covered, days: Math.max(0, segDays - Number(unpaid)) });
    add({ code: statCode('esi_employee'), name: nameOf(statCode('esi_employee'), 'ESI'), kind: 'deduction', segmentNo: 0, amount: r.employee, explanation: !covered ? 'Not covered by ESI this contribution period.' : 'lowWage' in r && r.lowWage ? `No employee ESI: the average daily wage is at or below ₹${String(esiRs.values.dailyWageExempt)}; the employer still pays.` : `ESI on the ESI wage ${rupees(earned('esiWage').add(addBack))}, rounded up to the rupee (covered for this contribution period).`, rule: r.citation });
    add({ code: statCode('esi_employer'), name: nameOf(statCode('esi_employer'), 'ESI (employer)'), kind: 'employer', segmentNo: 0, amount: r.employer, explanation: 'Employer ESI on the same wage, rounded up.', rule: r.citation });
  }
  const partial = !!s.sub && !s.sub.final;
  const mtd = s.sub?.mtd;
  // Answer 3304: a state with no PT or LWF rule stops this person's pay instead of leaving the deduction out; a state
  // with no such tax by law has an explicit rule that charges none.
  const missing = (what: string, st: string) => {
    const place = st ? `${IN_STATES[st] ?? st} (${st})` : 'their state (none is recorded)';
    return new MissingRuleError(`YukthiX has no ${what} rule for ${place} on ${on}, so this pay was not worked out rather than leave ${what} out. Ask YukthiX support to load the state's rule, or correct the state on the person's statutory profile.`);
  };
  // Answer 3305 (17): professional tax off for this person on their statutory profile: none charged, and said so.
  const ptOff = !itemsOnly && !partial && !!s.profile.ptOff;
  if (ptOff) add({ code: 'pt_off', name: 'Professional tax off', kind: 'info', segmentNo: 0, amount: ZERO, explanation: 'No professional tax: it is off for this person on their statutory profile (the reason is recorded there).' });
  const ptRs = itemsOnly || partial || ptOff ? null : rule('IN.PT', [s.profile.ptState]);
  if (!itemsOnly && !partial && !ptOff && !ptRs) throw missing('professional tax', s.profile.ptState);
  if (ptRs) {
    const basis = (ptRs.values as { basis?: string }).basis;
    const ptWage = earned('ptWage').add(mtd?.ptWage ?? 0);
    // Half-yearly slabs are on the half-year's income, yearly ones (2385) on the year's. Review M5 / M6: what was paid
    // earlier in the half-year or year, this month, and this month's PT wage for each month left (not this month x 6 or 12).
    const leftIn = (lastMonth: number) => Math.min((lastMonth - month + 12) % 12, s.tax ? s.tax.futureMonths : 12);
    const halfEnd = month >= 4 && month <= 9 ? 9 : 3;
    const income = basis === 'half_yearly' ? (s.ytd.halfPtWage === undefined ? ptWage.mul(6) : D(s.ytd.halfPtWage).add(ptWage).add(ptWage.mul(leftIn(halfEnd)))) : basis === 'annual' ? (s.ytd.ptWage === undefined ? ptWage.mul(12) : D(s.ytd.ptWage).add(ptWage).add(ptWage.mul(leftIn(3)))) : ptWage;
    const r = pt(ptRs, { ptWage: income, month, gender: s.profile.gender, ...(basis === 'annual' && s.ytd.ptWage !== undefined ? { paidSoFar: s.ytd.pt, monthsLeft: leftIn(3) } : {}) });
    const capRs = rule('IN.PT');
    const room = capRs && capRs.values.kind === 'pt_limit' ? Prisma.Decimal.max(ZERO, D(String(capRs.values.annualMax)).sub(s.ytd.pt)) : r.amount;
    const amount = Prisma.Decimal.min(r.amount, room);
    add({ code: statCode('pt'), name: nameOf(statCode('pt'), 'Professional tax'), kind: 'deduction', segmentNo: 0, amount, explanation: `${s.profile.ptState} professional tax for this month on the PT wage ${rupees(ptWage)}${amount.lt(r.amount) ? ', limited by the yearly ceiling' : ''}.`, rule: r.citation });
  }
  const lwfRs = !itemsOnly && !partial && s.profile.lwfState ? rule('IN.LWF', [s.profile.lwfState]) : null;
  if (!itemsOnly && !partial && s.profile.lwfState && !lwfRs) throw missing('labour welfare fund', s.profile.lwfState);
  if (lwfRs) {
    // 2384: a rate-based LWF (Haryana) is on the month's gross earnings.
    const daysEmployed = s.joinedOn ? Math.round((Date.parse(`${on}T00:00:00Z`) - Date.parse(`${s.joinedOn}T00:00:00Z`)) / 86_400_000) + 1 : undefined;
    const r = lwf(lwfRs, { month, wage: lines.filter((l) => l.kind === 'earning' && statWage(l)).reduce((t, l) => t.add(l.amount), ZERO), daysEmployed, supervisory: s.supervisory });
    add({ code: statCode('lwf_employee'), name: nameOf(statCode('lwf_employee'), 'Labour welfare fund'), kind: 'deduction', segmentNo: 0, amount: r.employee, explanation: `${s.profile.lwfState} labour welfare fund for this month.`, rule: r.citation });
    add({ code: statCode('lwf_employer'), name: nameOf(statCode('lwf_employer'), 'Labour welfare fund (employer)'), kind: 'employer', segmentNo: 0, amount: r.employer, explanation: 'Employer labour welfare fund for this month.', rule: r.citation });
  }
  const gratRs = itemsOnly ? null : (rule('IN.SS-CODE') ?? rule('IN.GRATUITY'));
  if (gratRs && gratRs.values.kind === 'gratuity') {
    const r = gratuity(gratRs, { gratuityWage: earned('gratuityWage').add(addBack) });
    add({ code: statCode('gratuity_provision'), name: nameOf(statCode('gratuity_provision'), 'Gratuity provision'), kind: 'employer', segmentNo: 0, amount: r.monthly, explanation: 'Monthly gratuity provision on the gratuity wage (paid on exit by eligibility).', rule: r.citation });
  }
  const bonusRs = itemsOnly ? null : rule('IN.BONUS');
  const mwRs = itemsOnly ? null : rule('IN.MW');
  const gross0 = lines.filter((l) => l.kind === 'earning').reduce((t, l) => t.add(l.amount), ZERO);
  const mwTable = last && !itemsOnly ? minWageTableFor(rules, last.state, on) : null;
  if (mwTable) used.set(`${mwTable.statute}|${mwTable.jurisdiction}`, mwTable);
  const mw = mwRs ? minWage(mwRs, { table: mwTable, zone: last?.zone, skill: last?.skill ?? null }) : null;
  if (bonusRs) {
    // Answer 3304: eligibility (21,000) is tested on the full-month salary rate, as the yearly bonus does (bonus.service),
    // not on the month's wage after loss of pay; the amount stays on the earned wage. Snapshots made before the setting
    // (no bonusRateOn) and hourly or daily pay test the earned wage.
    const rateOn = s.options.bonusRateOn;
    const segs = s.segments;
    const salaryRate = rateOn && segs.length
      ? rateInMonth(segs.map((g) => ({ from: g.from, to: g.to, rate: g.payBasis === 'monthly' ? g.lines.filter((l) => comps.get(l.code)?.bonusWage).reduce((t, l) => t.add(l.monthly), ZERO) : null })), s.period.start.slice(0, 7), segs[0].from, segs[segs.length - 1].to, rateOn)
      : null;
    const r = bonus(bonusRs, { bonusWage: earned('bonusWage').add(addBack), rate: s.options.bonusRate ?? String(bonusRs.values.minRate), minWageMonthly: mw?.monthly ?? ZERO, eligibilityWage: salaryRate });
    if (r.eligible) {
      if (s.options.bonusPayment === 'monthly') add({ code: 'bonus', name: nameOf('bonus', 'Bonus'), kind: 'earning', segmentNo: 0, amount: r.monthly, explanation: 'Statutory bonus paid monthly, as the company chose.', rule: r.citation });
      else add({ code: statCode('bonus_provision'), name: nameOf(statCode('bonus_provision'), 'Statutory bonus provision'), kind: 'employer', segmentNo: 0, amount: r.monthly, explanation: 'Monthly provision for the statutory bonus (paid once a year).', rule: r.citation });
    }
  }

  // 5b. Income tax: the year's projection spread over the periods left (PAY-5.02); the same function makes the tax sheet.
  let tax: TaxProjection | null = null;
  if (s.tax) {
    rule('IN.TDS');
    rule('IN.TAXDED');
    const sumOf = (pick: (l: CalcLine) => boolean) => lines.filter(pick).reduce((t, l) => t.add(l.amount), ZERO).toFixed(2);
    const tdsRs = rule('IN.TDS');
    let taxable = sumOf((l) => l.kind === 'earning' && comps.get(l.code)?.taxable !== false);
    // 5g-D3: gratuity, leave encashment and retrenchment compensation are exempt up to their limits (rule data, verify).
    const exitLines = lines.filter((l) => l.kind === 'earning' && ['gratuity', 'leave_encashment', 'retrenchment_comp'].includes(l.code));
    const exemptRs = exitLines.length ? rule('IN.EXIT-EXEMPT') : null;
    if (exemptRs)
      for (const code of [...new Set(exitLines.map((l) => l.code))]) {
        const r = exitExempt(exemptRs, { code, amount: exitLines.filter((l) => l.code === code).reduce((t, l) => t.add(l.amount), ZERO) });
        if (r.exempt.isZero()) continue;
        taxable = D(taxable).sub(r.exempt).toFixed(2);
        add({ code: `${code}_exempt`, name: `${nameOf(code, code)} exempt from tax`, kind: 'info', segmentNo: 0, amount: r.exempt, explanation: `${rupees(r.exempt)} is exempt from income tax (${r.section}).`, rule: r.citation });
      }
    // D14 (answers 2404, 2405): the loan perquisite on the month's maximum outstanding is an information line and taxable:
    // it joins the year's perquisites (Form 12BA / Form No. 123), not salary. No SBI rate loaded: nothing (the run's checks say so).
    const perqRs = !itemsOnly && s.perqLoans?.length ? rule('IN.PERQ-LOAN') : null;
    let perqMonth = ZERO;
    if (perqRs && s.perqLoans) {
      const r = loanPerquisite(perqRs, { loans: s.perqLoans });
      perqMonth = r.total;
      for (const l of r.lines.filter((x) => x.value.gt(0))) {
        add({ code: 'loan_perquisite', name: 'Loan perquisite (taxable, not paid)', kind: 'info', segmentNo: 0, amount: l.value, explanation: `Interest benefit on a loan: ${rupees(l.maxOutstanding)}, the most owed this month, × (SBI rate ${l.refRate}% − loan rate ${D(s.perqLoans.find((x) => x.id === l.id)?.ratePct ?? 0).toString()}%) ÷ 12. Counted for income tax; not paid to you.`, rule: r.citation, sourceRef: l.id ?? undefined });
      }
    }
    // Enterprise E5 (O16, answer 2656): grossed-up one-time items: the company pays their tax, so the person gets the whole
    // amount. That tax is itself taxable pay, so it is found by repeating P = tax(with the items + P) − tax(without them).
    const upIds = new Set(s.oneTime.filter((o) => o.grossUp).map((o) => o.id));
    const up = lines.filter((l) => l.kind === 'earning' && !!l.sourceRef && upIds.has(l.sourceRef));
    const upAmount = up.reduce((t, l) => t.add(l.amount), ZERO);
    const upSeparate = up.length > 0 && up.every((l) => l.separate);
    const grossUp = (extraOf: (p: Prisma.Decimal) => Prisma.Decimal) => {
      let p = ZERO;
      for (let i = 0; i < 100; i++) {
        const next = extraOf(p).toDecimalPlaces(0, Prisma.Decimal.ROUND_UP);
        if (next.eq(p)) return p;
        p = next;
      }
      throw new StatutoryError('The tax paid by the company on a grossed-up item did not settle. Pay it without gross-up, or check the amount.');
    };
    const addGrossUp = (p: Prisma.Decimal) => {
      if (p.isZero()) return;
      const names = [...new Set(up.map((l) => l.name))].join(', ');
      add({ code: 'tax_paid_by_company', name: 'Tax paid by the company', kind: 'earning', segmentNo: 0, amount: p, explanation: `The income tax on ${names}, paid by the company (gross-up); it is taxable pay too, so it is included in the tax worked out.`, ...(upSeparate ? { separate: true } : {}) });
      add({ code: statCode('tds'), name: `${nameOf(statCode('tds'), 'Income tax (TDS)')} on ${names}`.slice(0, 80), kind: 'deduction', segmentNo: 0, amount: p, explanation: `The tax on ${names} and on the tax paid for it, deducted in full now and paid by the company, so ${names} is paid in full.`, rule: tdsRs ? cite(tdsRs) : undefined, ...(upSeparate ? { separate: true } : {}) });
    };
    if (itemsOnly) {
      // The extra tax for the year that these items cause (the year's pay with and without them), deducted in full now.
      const t = s.tax;
      const month0 = { month: on.slice(0, 7), gross: t.future.gross, basic: t.future.basic, hra: t.future.hra, pt: t.future.pt ?? '0' };
      const at = (g: Prisma.Decimal) => projectTax(t, rules, { ...month0, gross: D(t.future.gross).add(g).toFixed(2) });
      const without = projectTax(t, rules, month0);
      const rest = D(taxable).sub(upAmount);
      const withItems = at(rest);
      const extra = Prisma.Decimal.max(ZERO, D(withItems.tax.total).sub(without.tax.total));
      const p = upAmount.gt(0) ? grossUp((x) => Prisma.Decimal.max(ZERO, D(at(rest.add(upAmount).add(x)).tax.total).sub(withItems.tax.total))) : ZERO;
      const final = upAmount.gt(0) ? at(rest.add(upAmount).add(p)) : withItems;
      tax = { ...final, monthTds: extra.add(p).toFixed(2) };
      add({ code: statCode('tds'), name: nameOf(statCode('tds'), 'Income tax (TDS)'), kind: 'deduction', segmentNo: 0, amount: extra, explanation: `The year's tax with this payment ${rupees(withItems.tax.total)} less without it ${rupees(without.tax.total)} (${withItems.regime} regime), deducted in full now.`, rule: tdsRs ? cite(tdsRs) : undefined });
      addGrossUp(p);
    } else {
      const plus = (x: string, y?: string) => D(x).add(y ?? 0).toFixed(2);
      // Answer 2451: this month's loan perquisite also counts for each month left in the year (spread evenly).
      // Review M7: the employer's PF and pension this year (past payslips, this month for each month left) and the NPS declared.
      const employerNow = sumOf((l) => l.kind === 'employer' && [statCode('pf_employer'), 'eps_employer'].includes(l.code));
      const nps = s.tax.deductions.filter((x) => x.key === 'sec80ccd2').reduce((t, x) => t.add(x.amount), ZERO);
      const withRetire = s.tax.employerRetirementPast === undefined ? s.tax : { ...s.tax, employerRetirement: D(s.tax.employerRetirementPast).add(D(employerNow).mul(1 + s.tax.futureMonths)).add(nps).toFixed(2) };
      const taxIn = perqMonth.gt(0) ? { ...withRetire, perquisites: plus(withRetire.perquisites, perqMonth.mul(1 + withRetire.futureMonths).toFixed(2)) } : withRetire;
      const at = (g: Prisma.Decimal) => projectTax(taxIn, rules, { month: on.slice(0, 7), gross: plus(g.toFixed(2), mtd?.taxable), basic: plus(sumOf((l) => l.code === 'basic'), mtd?.basic), hra: plus(sumOf((l) => l.code === 'hra'), mtd?.hra), pt: sumOf((l) => l.code === statCode('pt')) });
      // The month's TDS is on the pay without the grossed-up items (spread as usual); their tax is deducted in full now.
      const rest = D(taxable).sub(upAmount);
      tax = at(rest);
      const p = upAmount.gt(0) ? grossUp((x) => Prisma.Decimal.max(ZERO, D(at(rest.add(upAmount).add(x)).tax.total).sub(tax!.tax.total))) : ZERO;
      add({ code: statCode('tds'), name: nameOf(statCode('tds'), 'Income tax (TDS)'), kind: 'deduction', segmentNo: 0, amount: D(tax.monthTds), explanation: `Tax for the year ${rupees(tax.tax.total)} (${tax.regime} regime) less ${rupees(tax.alreadyDeducted)} already deducted, over ${tax.remainingPeriods} pay ${tax.remainingPeriods === 1 ? 'period' : 'periods'}.`, rule: tdsRs ? cite(tdsRs) : undefined });
      if (upAmount.gt(0)) {
        tax = { ...at(rest.add(upAmount).add(p)), monthTds: D(tax.monthTds).add(p).toFixed(2) };
        addGrossUp(p);
      }
    }
  }

  // 6. Recoveries in legal order within the protected net and the deduction cap (§8.4); a negative net is carried forward.
  const gross = lines.filter((l) => l.kind === 'earning').reduce((t, l) => t.add(l.amount), ZERO);
  const statutoryDed = lines.filter((l) => l.kind === 'deduction').reduce((t, l) => t.add(l.amount), ZERO);
  const capRs = rule('IN.WAGES');
  const cap = capRs && capRs.values.kind === 'deduction_cap' ? D(deductionCap(capRs, { wages: gross, coop: false }).cap) : gross;
  const protectedNet = gross.mul(s.options.protectedNetPercent).div(100);
  let room = Prisma.Decimal.max(ZERO, Prisma.Decimal.min(cap.sub(statutoryDed), gross.sub(statutoryDed).sub(protectedNet)));
  const out: CalcResult['recoveries'] = { courtOrders: [], loans: [], carryForwards: [], overpayments: [] };
  const deferred: CalcResult['deferred'] = [];
  const take = (want: Prisma.Decimal, kind: string, ref: string) => {
    const got = Prisma.Decimal.min(want, room);
    room = room.sub(got);
    if (got.lt(want)) deferred.push({ kind, ref, amount: want.sub(got).toFixed(2) });
    return got;
  };
  for (const o of [...s.recoveries.courtOrders].sort((a, b) => a.priorityDate.localeCompare(b.priorityDate))) {
    let want = o.amount !== null ? D(o.amount) : r2(gross.sub(statutoryDed).mul(o.percent ?? 0).div(100));
    if (o.remaining !== null) want = Prisma.Decimal.min(want, o.remaining);
    const got = take(want, 'court_order', o.ref);
    out.courtOrders.push({ id: o.id, amount: got.toFixed(2) });
    add({ code: 'court_attachment', name: nameOf('court_attachment', 'Court attachment'), kind: 'deduction', segmentNo: 0, amount: got, explanation: `Court order ${o.ref} (dated ${o.priorityDate}), recovered in order of date${got.lt(want) ? `; ${rupees(want.sub(got))} deferred (cap or protected net)` : ''}.`, sourceRef: o.id });
  }
  for (const l of s.recoveries.loans) {
    const got = take(Prisma.Decimal.min(D(l.emi), D(l.outstanding)), 'loan', l.id);
    out.loans.push({ id: l.id, amount: got.toFixed(2) });
    add({ code: 'loan_emi', name: nameOf('loan_emi', 'Loan instalment'), kind: 'deduction', segmentNo: 0, amount: got, explanation: `Instalment of ${rupees(l.emi)} on a balance of ${rupees(l.outstanding)}.`, sourceRef: l.id });
  }
  for (const c of s.recoveries.carryForwards) {
    const got = take(D(c.balance), 'carry_forward', c.id);
    out.carryForwards.push({ id: c.id, amount: got.toFixed(2) });
    add({ code: 'carry_forward_recovery', name: 'Recovery of earlier negative pay', kind: 'deduction', segmentNo: 0, amount: got, explanation: `Recovers ${rupees(got)} of ${rupees(c.balance)} carried from an earlier month.`, sourceRef: c.id });
  }
  // Overpayments the employee agreed to repay (batch 5g), after the legal recoveries and within the same limits.
  for (const o of s.recoveries.overpayments ?? []) {
    const got = take(Prisma.Decimal.min(D(o.instalment), D(o.balance)), 'overpayment', o.id);
    out.overpayments.push({ id: o.id, amount: got.toFixed(2) });
    add({ code: 'overpayment_recovery', name: 'Recovery of an overpayment', kind: 'deduction', segmentNo: 0, amount: got, explanation: `Recovers ${rupees(got)} of ${rupees(o.balance)} overpaid earlier, as agreed.`, sourceRef: o.id });
  }

  // 7. Net, rounding, employer cost.
  const deductions = lines.filter((l) => l.kind === 'deduction').reduce((t, l) => t.add(l.amount), ZERO);
  let net = gross.sub(deductions);
  let carryForward = ZERO;
  if (net.isNegative()) {
    carryForward = net.neg();
    add({ code: 'negative_net', name: 'Carried to next month', kind: 'info', segmentNo: 0, amount: carryForward, explanation: `Deductions exceed pay by ${rupees(carryForward)}; net is zero and the rest is recovered later.` });
    net = ZERO;
  }
  // D3 (M05 §22.1 change 2): reimbursements are paid with the salary, after recoveries, never taken by them.
  net = net.add(lines.filter((l) => l.kind === 'reimbursement').reduce((t, l) => t.add(l.amount), ZERO));
  if (s.options.netRounding === 'rupee') {
    const rounded = net.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    if (!rounded.eq(net)) add({ code: 'net_rounding', name: 'Net pay rounding', kind: 'info', segmentNo: 0, amount: rounded.sub(net), explanation: 'Net pay rounded to the rupee (company rule).' });
    net = rounded;
  }
  const employerCost = gross.add(lines.filter((l) => l.kind === 'employer').reduce((t, l) => t.add(l.amount), ZERO));
  if (s.held) add({ code: 'held', name: 'Net pay held', kind: 'info', segmentNo: 0, amount: net, explanation: 'Net pay is held; statutory deductions are made as usual and the pay is released later.' });
  const minW = mw ? { monthly: mw.monthly.toFixed(2), below: gross0.lt(mw.monthly) && unpaid.isZero(), floorApplied: mw.floorApplied, skillFallback: !!mw.state?.skillFallback } : null;
  const ruleVersions = Object.fromEntries([...used.entries()].map(([k, v]) => [k, v.version]));
  const result = { lines, gross: gross.toFixed(2), deductions: deductions.toFixed(2), net: net.toFixed(2), employerCost: employerCost.toFixed(2), verify: lines.some((l) => l.verify), ruleVersions, recoveries: out, deferred, cap: { wages: gross.toFixed(2), limit: r2(cap).toFixed(2), protectedNet: r2(protectedNet).toFixed(2), statutory: statutoryDed.toFixed(2) }, carryForward: carryForward.toFixed(2), minWage: minW, tax };
  return { ...result, resultHash: hashOf({ lines, gross: result.gross, deductions: result.deductions, net: result.net, employerCost: result.employerCost }) };
}
