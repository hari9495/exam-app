import { Prisma } from '@prisma/client';
import { rootProblems } from '../documents/cca-roots';
import { bankFormatSample, bankLayoutProblems } from './bank-format';

// P07 statutory evaluator and calculators (M03-BUILD-DESIGN §8.2, PAY-2.02). Pure functions over a rule set's typed
// payload: no database, no clock, no country figures (they are all in the pack, statutory/packs/*.json). Money is
// Decimal; every result carries its citation {statute, jurisdiction, version, verify} (YX-STAT-05).

const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x);
const ZERO = D(0);

export interface RuleSet {
  statute: string;
  jurisdiction: string;
  version: string;
  validFrom: string;
  validTo?: string | null;
  verify: boolean;
  values: Record<string, unknown> & { kind: string };
}
export interface Citation {
  statute: string;
  jurisdiction: string;
  version: string;
  verify: boolean;
}
export const cite = (rs: RuleSet): Citation => ({ statute: rs.statute, jurisdiction: rs.jurisdiction, version: rs.version, verify: rs.verify });

export class StatutoryError extends Error {}
/** Answer 3304: YukthiX holds no PT or LWF rule for the person's state (unlike a state that charges none by law, which has an explicit rule). */
export class MissingRuleError extends StatutoryError {}

const round = (x: Prisma.Decimal, how: string, step = '1') => {
  const s = D(step);
  const q = x.div(s);
  const r = how === 'up' ? q.ceil() : how === 'down' ? q.floor() : q.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  return r.mul(s);
};
const money = (x: Prisma.Decimal) => x.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
const out = (x: Prisma.Decimal) => (x.isInteger() ? x.toFixed(0) : x.toFixed(2));

/** The rule set in force on a date (latest valid_from on or before it, not ended). */
export function inForce(sets: readonly RuleSet[], statute: string, jurisdictions: readonly string[], on: string): RuleSet | null {
  for (const j of jurisdictions) {
    // A correction published from the same date (IN.PF 2026-v3 over 2026-v2) wins over the version it corrects.
    const hit = sets.filter((s) => s.statute === statute && s.jurisdiction === j && s.validFrom <= on && (!s.validTo || s.validTo >= on)).sort((a, b) => b.validFrom.localeCompare(a.validFrom) || b.version.localeCompare(a.version, 'en', { numeric: true }))[0];
    if (hit) return hit;
  }
  return null;
}

/** The state's PT rule in force says it charges no PT (an explicit "none" set, like Delhi): no registration is asked for. */
export function noPt(sets: readonly RuleSet[], state: string, on: string): boolean {
  const rs = inForce(sets, 'IN.PT', [state], on);
  return !!rs && rs.values.kind === 'pt' && !((rs.values.slabs as unknown[] | undefined) ?? []).length;
}

/** The state's LWF rule in force charges none: an explicit rule for a state with no labour welfare fund law (answer 3304). */
export function noLwf(sets: readonly RuleSet[], state: string, on: string): boolean {
  const rs = inForce(sets, 'IN.LWF', [state], on);
  return !!rs && rs.values.kind === 'lwf' && !((rs.values.months as unknown[] | undefined) ?? []).length;
}

/** The state's PT rule in force charges PT (it has slabs): an entity with people there must be registered (A2). */
export function ptCharged(sets: readonly RuleSet[], state: string, on: string): boolean {
  const rs = inForce(sets, 'IN.PT', [state], on);
  return !!rs && rs.values.kind === 'pt' && !!((rs.values.slabs as unknown[] | undefined) ?? []).length;
}

type V = Record<string, unknown>;
const need = (rs: RuleSet, kind: string) => {
  if (rs.values.kind !== kind) throw new StatutoryError(`${rs.statute} ${rs.jurisdiction} ${rs.version} is not a ${kind} rule set`);
  return rs.values as V;
};

// ------------------------------------------------------------------------------------------ calculators

/** PF: employee share; employer share split into EPS (capped, none from the stop age) and EPF; EDLI. */
export function pf(rs: RuleSet, i: { pfWage: Prisma.Decimal.Value; onActualWage: boolean; age: number }) {
  const v = need(rs, 'pf');
  const wage = D(i.pfWage);
  const base = i.onActualWage ? wage : Prisma.Decimal.min(wage, D(v.wageCeiling as string));
  const how = String(v.rounding);
  const employee = round(base.mul(D(v.employeeRate as string)), how);
  const employer = round(base.mul(D(v.employerRate as string)), how);
  const eps = i.age >= Number(v.epsStopAge) ? ZERO : Prisma.Decimal.min(round(Prisma.Decimal.min(wage, D(v.epsCeiling as string)).mul(D(v.epsRate as string)), how), employer);
  const edli = round(Prisma.Decimal.min(wage, D(v.edliCeiling as string)).mul(D(v.edliRate as string)), how);
  // `base`: the wage contributions are paid on (the admin charges follow it, review R1).
  return { employee, eps, epf: employer.sub(eps), edli, base, citation: cite(rs) };
}

/** Review M7: the employer's yearly PF, NPS and superannuation above the cap (a taxable perquisite). */
export function retireExcess(rs: RuleSet, i: { employer: Prisma.Decimal.Value }) {
  const v = need(rs, 'retire_cap');
  return { excess: money(Prisma.Decimal.max(ZERO, D(i.employer).sub(D(v.cap as string)))), citation: cite(rs) };
}

/** Review F1: the PF admin charges an establishment pays for a month: the payslips' charges, at least the rule's minimum. */
export function pfAdminDue(rs: RuleSet, i: { charges: Prisma.Decimal.Value }) {
  const v = need(rs, 'pf');
  const total = D(i.charges);
  const minimum = v.adminMinimum === undefined ? ZERO : D(v.adminMinimum as string);
  return { due: total.isZero() ? ZERO : Prisma.Decimal.max(total, minimum), minimumApplied: !total.isZero() && total.lt(minimum), citation: cite(rs) };
}

/** ESI: covered for the whole contribution period once covered at its start; amounts rounded up to the rupee. */
export function esi(rs: RuleSet, i: { esiWage: Prisma.Decimal.Value; covered: boolean; days?: number }) {
  const v = need(rs, 'esi');
  if (!i.covered) return { employee: ZERO, employer: ZERO, citation: cite(rs) };
  const wage = D(i.esiWage);
  const employer = round(wage.mul(D(v.employerRate as string)), 'up');
  // Review R3: no employee share when the average daily wage is at or below the exempt amount; the employer still pays.
  const lowWage = v.dailyWageExempt !== undefined && !!i.days && i.days > 0 && wage.div(i.days).lte(D(v.dailyWageExempt as string));
  return { employee: lowWage ? ZERO : round(wage.mul(D(v.employeeRate as string)), 'up'), employer, lowWage, citation: cite(rs) };
}

/** Is a wage within the ESI ceiling (the PwD ceiling with consent)? Decided at the start of a contribution period. */
export function esiCovered(rs: RuleSet, wage: Prisma.Decimal.Value, pwd = false) {
  const v = need(rs, 'esi');
  return D(wage).lte(D((pwd ? v.pwdWageCeiling : v.wageCeiling) as string));
}

interface Slab {
  from: string;
  to: string | null;
  amount: string;
  gender?: string;
  months?: Record<string, string>;
}
/**
 * PT for a month (monthly basis), a deduction month of a half-year (half-yearly basis, on the half-year's income), or a
 * month's instalment of a yearly amount (annual basis, on the year's salary): the whole rupees of a twelfth each month and
 * the rest in the rule's last month (Madhya Pradesh: 2,500 = 208 x 11 + 212 in March).
 */
export function pt(rs: RuleSet, i: { ptWage: Prisma.Decimal.Value; month: number; gender?: string | null; paidSoFar?: Prisma.Decimal.Value; monthsLeft?: number }) {
  const v = need(rs, 'pt');
  const months = v.deductMonths as number[] | undefined;
  if (months && !months.includes(i.month)) return { amount: ZERO, citation: cite(rs) };
  const wage = D(i.ptWage);
  const slabs = (v.slabs as Slab[]).filter((s) => !s.gender || !i.gender || s.gender === i.gender).filter((s) => !s.gender || i.gender || s.gender === 'male');
  const s = slabs.find((x) => wage.gte(D(x.from)) && (x.to === null || wage.lte(D(x.to))));
  const amount = s ? D(s.months?.[String(i.month)] ?? s.amount) : ZERO;
  if (v.basis === 'annual' && i.paidSoFar !== undefined && i.monthsLeft !== undefined) {
    // Review M6: the usual twelfth, plus any shortfall from earlier months (a raise into a higher band, joining late) spread
    // over this month and the months left; the last month takes the rest (2,500 = 208 x 11 + 212 when nothing changes).
    const due = Prisma.Decimal.max(ZERO, amount.sub(D(i.paidSoFar)));
    if (i.month === Number(v.lastMonth) || i.monthsLeft === 0) return { amount: due, citation: cite(rs) };
    const part = amount.div(12).floor();
    const behind = Prisma.Decimal.max(ZERO, due.sub(part.mul(i.monthsLeft + 1)).sub(amount.sub(part.mul(12))));
    return { amount: Prisma.Decimal.min(due, part.add(behind.div(i.monthsLeft + 1).floor())), citation: cite(rs) };
  }
  if (v.basis === 'annual') {
    const part = amount.div(12).floor();
    return { amount: i.month === Number(v.lastMonth) ? amount.sub(part.mul(11)) : part, citation: cite(rs) };
  }
  return { amount, citation: cite(rs) };
}

/**
 * LWF in its deduction months: fixed amounts, or (H10, Haryana) a rate of the month's wage up to a cap, rounded as the
 * rule says (to the rupee by default), with the employer paying a multiple of the employee share.
 */
export function lwf(rs: RuleSet, i: { month: number; wage?: Prisma.Decimal.Value; daysEmployed?: number; supervisory?: boolean }) {
  const v = need(rs, 'lwf');
  // Review M3: a state may cover only people employed for some days (Tamil Nadu: 30 days).
  const tooNew = v.minDaysEmployed !== undefined && i.daysEmployed !== undefined && i.daysEmployed < Number(v.minDaysEmployed);
  // Answer 2762 (review M3): managers and supervisors earning above the state's level are not covered (Tamil Nadu 15,000, Delhi 2,500 a month).
  const excluded = v.supervisorAbove !== undefined && i.supervisory === true && D(i.wage ?? 0).gt(D(v.supervisorAbove as string));
  const due = (v.months as number[]).includes(i.month) && !tooNew && !excluded;
  if (!due) return { employee: ZERO, employer: ZERO, citation: cite(rs) };
  if (v.rate === undefined) return { employee: D(v.employee as string), employer: D(v.employer as string), citation: cite(rs) };
  const employee = Prisma.Decimal.min(round(D(i.wage ?? 0).mul(D(v.rate as string)), String(v.rounding ?? 'nearest')), D(v.cap as string));
  return { employee, employer: employee.mul(D(v.employerMultiple as string)), citation: cite(rs) };
}

/** One row of a state minimum-wage table (amounts per month, as the notification prints them). */
export interface MinWageRate {
  zone: string;
  skill: string;
  description: string;
  basicMonthly: string;
  /** The VDA / DA for the period, or null when the notification leaves it to a separate order not loaded yet. */
  vdaMonthly: string | null;
  totalMonthly?: string;
}

/**
 * A state's table for one scheduled employment (founder decision 5b-D1, 9 Oct 2026): rates by zone and skill, its
 * notification, in force between the rule set's dates. Without a known skill the lowest class of the zone applies (every
 * worker gets at least that); without a zone, the lowest in the state.
 */
export function minWageTable(rs: RuleSet, i: { zone?: string | null; skill?: string | null }) {
  const v = need(rs, 'min_wage_table');
  const inZone = (v.rates as MinWageRate[]).filter((r) => !i.zone || r.zone === i.zone);
  const exact = inZone.filter((r) => !i.skill || r.skill === i.skill);
  // 5c-D2: a skill class the table does not list (or none on record) falls back to the zone's lowest class, and says so.
  const skillFallback = !i.skill || !exact.length;
  const rates = exact.length ? exact : inZone;
  if (!rates.length) throw new StatutoryError(`No ${rs.jurisdiction} rate for zone ${i.zone ?? 'any'}`);
  const total = (r: MinWageRate) => D(r.basicMonthly).add(r.vdaMonthly ?? 0);
  const low = rates.reduce((a, b) => (total(b).lt(total(a)) ? b : a));
  return { monthly: total(low), basic: D(low.basicMonthly), vda: low.vdaMonthly === null ? null : D(low.vdaMonthly), daMissing: low.vdaMonthly === null, zone: low.zone, skill: low.skill, skillFallback, citation: cite(rs) };
}

/**
 * Minimum wage (YX-STAT-22): the state table's rate when one is in force for the place, never below the national floor.
 * A table whose DA is not loaded is compared on its basic and says so (daMissing).
 */
export function minWage(rs: RuleSet, i: { table?: RuleSet | null; zone?: string | null; skill?: string | null } = {}) {
  const v = need(rs, 'min_wage');
  const floorMonthly = D(v.floorDaily as string).mul(Number(v.monthDays));
  const st = i.table ? minWageTable(i.table, i) : null;
  const useState = !!st && st.monthly.gt(floorMonthly);
  const daily = useState ? st!.monthly.div(Number(i.table!.values.dailyDivisor ?? v.monthDays)).toDecimalPlaces(2) : D(v.floorDaily as string);
  return { daily, monthly: useState ? st!.monthly : floorMonthly, floorApplied: !useState, daMissing: !!st?.daMissing, state: st, citation: useState ? st!.citation : cite(rs) };
}

/** Subsistence allowance for days of suspension (PAY-3.13): a lower rate for the first days of the suspension, then higher. */
export function subsistence(rs: RuleSet, i: { dailyWage: Prisma.Decimal.Value; days: number; daysBefore: number }) {
  const v = need(rs, 'subsistence');
  const first = Math.max(0, Math.min(i.days, Number(v.firstDays) - i.daysBefore));
  const amount = money(D(i.dailyWage).mul(D(first).mul(D(v.firstRate as string)).add(D(i.days - first).mul(D(v.laterRate as string)))));
  return { amount, firstDays: first, laterDays: i.days - first, citation: cite(rs) };
}

/** Maternity benefit paid by the employer (PAY-3.14): the average daily wage for each day, when ESI does not cover her. */
export function maternity(rs: RuleSet, i: { averageDailyWage: Prisma.Decimal.Value; days: number; esiCovered: boolean }) {
  const v = need(rs, 'maternity');
  if (i.esiCovered) return { amount: ZERO, payer: 'esi', citation: cite(rs) };
  return { amount: money(D(i.averageDailyWage).mul(i.days).mul(D(v.rate as string))), payer: 'employer', citation: cite(rs) };
}

/** Injury pay for temporary disablement (PAY-3.14): half-monthly payments of a share of monthly wages, unless ESI covers it. */
export function injury(rs: RuleSet, i: { monthlyWage: Prisma.Decimal.Value; days: number; monthDays: number; esiCovered: boolean }) {
  const v = need(rs, 'injury');
  if (i.esiCovered) return { amount: ZERO, payer: 'esi', citation: cite(rs) };
  const perDay = D(i.monthlyWage).mul(D(v.halfMonthlyRate as string)).mul(2).div(i.monthDays);
  return { amount: money(perDay.mul(i.days)), payer: 'employer', citation: cite(rs) };
}

/** Is a root (by its SHA-256 fingerprint) in a trusted-roots rule set (5b-D3)? */
export function trustedRoot(rs: RuleSet, i: { sha256: string }) {
  const v = need(rs, 'trusted_roots');
  return { trusted: (v.roots as { sha256: string }[]).some((r) => r.sha256 === i.sha256), citation: cite(rs) };
}

/** The state table in force for a place and date (the employment's, when the company says which). */
export function minWageTableFor(sets: readonly RuleSet[], state: string, on: string, employment?: string | null): RuleSet | null {
  return sets.filter((s) => s.statute === 'IN.MW' && s.jurisdiction === state && s.values.kind === 'min_wage_table' && (!employment || s.values.employment === employment) && s.validFrom <= on && (!s.validTo || s.validTo >= on)).sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null;
}

/** Code wage (YX-PAY-47): exclusions above the limit of total pay are added back. */
export function codeWage(rs: RuleSet, i: { wageParts: Prisma.Decimal.Value; exclusions: Prisma.Decimal.Value }) {
  const v = need(rs, 'code_wage');
  const parts = D(i.wageParts);
  const excl = D(i.exclusions);
  const allowed = parts.add(excl).mul(D(v.exclusionLimit as string));
  const addBack = Prisma.Decimal.max(ZERO, excl.sub(allowed));
  return { codeWage: money(parts.add(addBack)), addBack: money(addBack), citation: cite(rs) };
}

export function deductionCap(rs: RuleSet, i: { wages: Prisma.Decimal.Value; coop: boolean }) {
  const v = need(rs, 'deduction_cap');
  return { cap: money(D(i.wages).mul(D((i.coop ? v.withCoopCap : v.cap) as string))), citation: cite(rs) };
}

/** Statutory bonus provision a month (eligibility and calculation ceilings; the rate the entity chose within the range). */
/** eligibilityWage (answer 3304): the full-month salary rate the 21,000 test uses; absent, the month's bonus wage is tested. */
export function bonus(rs: RuleSet, i: { bonusWage: Prisma.Decimal.Value; rate: Prisma.Decimal.Value; minWageMonthly: Prisma.Decimal.Value; eligibilityWage?: Prisma.Decimal.Value | null }) {
  const v = need(rs, 'bonus');
  const rate = D(i.rate);
  if (rate.lt(D(v.minRate as string)) || rate.gt(D(v.maxRate as string))) throw new StatutoryError('The bonus rate is outside the range the law allows.');
  const wage = D(i.bonusWage);
  if (D(i.eligibilityWage ?? wage).gt(D(v.eligibilityWage as string))) return { eligible: false, monthly: ZERO, citation: cite(rs) };
  const ceiling = Prisma.Decimal.max(D(v.calculationCeiling as string), D(i.minWageMonthly));
  return { eligible: true, monthly: money(Prisma.Decimal.min(wage, ceiling).mul(rate)), citation: cite(rs) };
}

/** Gratuity provision a month: daysPerYear / monthDays of the monthly wage, spread over 12 months. */
export function gratuity(rs: RuleSet, i: { gratuityWage: Prisma.Decimal.Value }) {
  const v = need(rs, 'gratuity');
  return { monthly: money(D(i.gratuityWage).mul(Number(v.daysPerYear)).div(Number(v.monthDays)).div(12)), citation: cite(rs) };
}

/** Years of service as the gratuity and retrenchment laws count them: whole years, and a part year over six months counts. */
export function serviceYears(from: string, to: string): { completed: number; counted: number; months: number } {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 + 1 < d1 ? 1 : 0);
  const completed = Math.floor(months / 12);
  return { completed, counted: completed + (months % 12 >= 6 ? 1 : 0), months };
}

/**
 * Gratuity due on exit (batch 5g): daysPerYear / monthDays of the last monthly wage per counted year, up to the cap; only
 * after minYears of service (fixedTermMinYears for a fixed-term employee, YX-LC-28), and with no minimum on death or disablement.
 */
export function gratuityDue(rs: RuleSet, i: { lastWage: Prisma.Decimal.Value; joined: string; lastDay: string; fixedTerm?: boolean; death?: boolean }) {
  const v = need(rs, 'gratuity');
  const y = serviceYears(i.joined, i.lastDay);
  const min = i.fixedTerm && v.fixedTermMinYears !== null && v.fixedTermMinYears !== undefined ? Number(v.fixedTermMinYears) : Number(v.minYears);
  const eligible = !!i.death || y.completed >= min;
  const amount = eligible ? Prisma.Decimal.min(D(v.cap as string), money(D(i.lastWage).mul(Number(v.daysPerYear)).div(Number(v.monthDays)).mul(y.counted))) : ZERO;
  return { eligible, years: y.counted, minYears: min, amount: money(amount), citation: cite(rs) };
}

/** Founder decision 5g-D3: the part of an exit payment exempt from tax (up to the rule's limit); 0 for other components. */
export function exitExempt(rs: RuleSet, i: { code: string; amount: Prisma.Decimal.Value }) {
  const v = need(rs, 'exit_exempt');
  const item = (v.items as { code: string; cap: string; section: string }[]).find((x) => x.code === i.code);
  return { exempt: item ? money(Prisma.Decimal.min(D(i.amount), D(item.cap))) : ZERO, section: item?.section ?? null, citation: cite(rs) };
}

/**
 * Retrenchment (IR Code, batch 5g): compensation of compensationDays of average pay per counted year, notice pay of
 * noticeMonths when notice is paid in lieu, the employer's re-skilling fund of reskillingDays of the last wage, and
 * whether the establishment needs the government's permission first (at permissionThreshold workers or more).
 */
/** End-of-service gratuity (UAE pack, YX-PAY-44): days of basic per year of service (fewer in the first years), capped. */
export function eosg(rs: RuleSet, i: { basicMonthly: Prisma.Decimal.Value; years: Prisma.Decimal.Value }) {
  const v = need(rs, 'eosg') as { firstYears: number; daysFirst: number; daysAfter: number; monthDays: number; capMonths: number; minYears: number };
  const years = D(i.years);
  if (years.lt(v.minYears)) return { amount: ZERO, citation: cite(rs) };
  const daily = D(i.basicMonthly).div(v.monthDays);
  const first = Prisma.Decimal.min(years, v.firstYears);
  const after = Prisma.Decimal.max(ZERO, years.sub(v.firstYears));
  const due = daily.mul(first.mul(v.daysFirst).add(after.mul(v.daysAfter)));
  return { amount: money(Prisma.Decimal.min(due, D(i.basicMonthly).mul(v.capMonths))), citation: cite(rs) };
}

/** US 1099-NEC (YX-PAY-45): a contractor paid at least the threshold in the calendar year gets a form. */
export function f1099Due(rs: RuleSet, i: { paid: Prisma.Decimal.Value }) {
  const v = need(rs, 'f1099') as { threshold: string };
  return { due: D(i.paid).gte(v.threshold), threshold: v.threshold, citation: cite(rs) };
}

/** Lay-off compensation (IR Code s.67, YX-PAY-63): the rule's share of the basic and DA for the lay-off days. */
export function layoff(rs: RuleSet, i: { basicDaMonthly: Prisma.Decimal.Value; days: number; monthDays: number }) {
  const v = need(rs, 'layoff');
  return { amount: money(D(i.basicDaMonthly).div(i.monthDays).mul(i.days).mul(D(v.share as string))), share: String(v.share), citation: cite(rs) };
}

export function retrenchment(rs: RuleSet, i: { averagePay: Prisma.Decimal.Value; lastWage: Prisma.Decimal.Value; joined: string; lastDay: string; noticePaid: boolean; workers: number }) {
  const v = need(rs, 'retrenchment');
  const y = serviceYears(i.joined, i.lastDay);
  const daily = (m: Prisma.Decimal.Value) => D(m).div(Number(v.monthDays));
  return {
    years: y.counted,
    compensation: money(daily(i.averagePay).mul(Number(v.compensationDays)).mul(y.completed >= 1 ? y.counted : 0)),
    noticePay: i.noticePaid ? money(D(i.lastWage).mul(Number(v.noticeMonths))) : ZERO,
    reskillingFund: money(daily(i.lastWage).mul(Number(v.reskillingDays))),
    permissionNeeded: i.workers >= Number(v.permissionThreshold),
    citation: cite(rs),
  };
}

interface TdsRegime {
  standardDeduction: string;
  rebate: { incomeUpTo: string; max: string };
  slabs: { upTo: string | null; rate: string }[];
  surcharge: { above: string; rate: string }[];
  seniorExemption?: string;
  superSeniorExemption?: string;
}
/** Annual tax on taxable income for a regime and age: slabs, rebate with marginal relief, surcharge, cess. */
export function tds(rs: RuleSet, i: { taxable: Prisma.Decimal.Value; regime: 'new' | 'old'; age: number; resident?: boolean }): { slabTax: Prisma.Decimal; rebate: Prisma.Decimal; surcharge: Prisma.Decimal; tax: Prisma.Decimal; citation: Citation } {
  const v = need(rs, 'tds');
  const r = (v.regimes as Record<string, TdsRegime>)[i.regime];
  if (!r) throw new StatutoryError(`No ${i.regime} regime in ${rs.version}`);
  const income = D(i.taxable);
  const slabs = r.slabs.map((s) => ({ ...s }));
  // Older people's higher exemption (old regime): the first slab widens.
  if (i.regime === 'old' && i.age >= 60) slabs[0].upTo = i.age >= 80 ? (r.superSeniorExemption ?? slabs[0].upTo) : (r.seniorExemption ?? slabs[0].upTo);
  let slabTax = ZERO;
  let lower = ZERO;
  for (const s of slabs) {
    const upper = s.upTo === null ? income : Prisma.Decimal.min(income, D(s.upTo));
    if (upper.gt(lower)) slabTax = slabTax.add(upper.sub(lower).mul(D(s.rate)));
    if (s.upTo !== null) lower = Prisma.Decimal.max(lower, D(s.upTo));
    if (s.upTo !== null && income.lte(D(s.upTo))) break;
  }
  slabTax = round(slabTax, 'nearest');
  let rebate = ZERO;
  const limit = D(r.rebate.incomeUpTo);
  // The rebate (s.87A, and its successor) is for residents only (PAY-5.05).
  if (i.resident === false) rebate = ZERO;
  else if (income.lte(limit)) rebate = Prisma.Decimal.min(slabTax, D(r.rebate.max));
  else if (i.regime === 'new' && slabTax.gt(income.sub(limit))) rebate = slabTax.sub(income.sub(limit)); // marginal relief
  const afterRebate = slabTax.sub(rebate);
  const sc = [...r.surcharge].reverse().find((x) => income.gt(D(x.above)));
  let surcharge = sc ? round(afterRebate.mul(D(sc.rate)), 'nearest') : ZERO;
  // Review R7, marginal relief: tax and surcharge never exceed the tax and surcharge at the threshold plus the income above it.
  if (sc) {
    const at = tds(rs, { ...i, taxable: sc.above });
    const atThreshold = D(at.slabTax).sub(at.rebate).add(at.surcharge);
    const room = atThreshold.add(income.sub(D(sc.above))).sub(afterRebate);
    if (room.lt(surcharge)) surcharge = Prisma.Decimal.max(ZERO, room);
  }
  const tax = round(afterRebate.add(surcharge).mul(D(1).add(D(v.cess as string))), 'nearest');
  return { slabTax, rebate, surcharge, tax, citation: cite(rs) };
}

// Batch 5e (PAY-5.04, 5.06): salary exemptions and deductions from the reviewed rule set IN.TAXDED (kind tax_deductions).
interface TaxDeductions {
  caps: Record<string, string | null>;
  newRegimeKeys: string[];
  /** metroCities (IT Rules 2026): the rented house's city decides the 50% share; without a list (or a city) the tick does. */
  hra: { metroPercent: string; otherPercent: string; rentOverBasic: string; metroCities?: string[] };
  /** A cap as a share of salary (basic + DA) by regime and employer (employer NPS, s.124 / s.202 of the Act 2025). */
  pctCaps?: Record<string, Record<'old' | 'new', Record<'govt' | 'other', string>>>;
  landlordPanAbove: string;
  leaveEncashmentMax: string;
  vrsMax: string;
}

// Old and other spellings of the metro cities (a spelling, not a rule value).
const CITY_ALIASES: Record<string, string> = { 'new delhi': 'delhi', bangalore: 'bengaluru', bombay: 'mumbai', calcutta: 'kolkata', madras: 'chennai' };
const cityKey = (c: string) => {
  const k = c.trim().toLowerCase().replace(/\s+/g, ' ');
  return CITY_ALIASES[k] ?? k;
};

/** The metro share applies: from the rented house's city when the rules list the cities, else the employee's tick. */
export function hraMetro(rs: RuleSet, i: { city?: string | null; metro: boolean }) {
  const v = need(rs, 'tax_deductions') as unknown as TaxDeductions;
  const list = v.hra.metroCities;
  return list && i.city?.trim() ? list.map(cityKey).includes(cityKey(i.city)) : i.metro;
}

/** One month's HRA exemption (old regime): the least of HRA received, rent above the set share of basic, and the metro / other share of basic. */
export function hraExempt(rs: RuleSet, i: { hra: Prisma.Decimal.Value; basic: Prisma.Decimal.Value; rent: Prisma.Decimal.Value; metro: boolean; city?: string | null }) {
  const v = need(rs, 'tax_deductions') as unknown as TaxDeductions;
  const basic = D(i.basic);
  const metro = hraMetro(rs, i);
  const least = Prisma.Decimal.min(D(i.hra), Prisma.Decimal.max(ZERO, D(i.rent).sub(basic.mul(D(v.hra.rentOverBasic)))), basic.mul(D(metro ? v.hra.metroPercent : v.hra.otherPercent)));
  return { exempt: money(Prisma.Decimal.max(ZERO, least)), metro, citation: cite(rs) };
}

/** A deduction claimed under one subject key, within its cap (no cap = the amount); unknown keys allow nothing. */
export function taxDeduction(rs: RuleSet, i: { key: string; amount: Prisma.Decimal.Value; regime: 'new' | 'old'; salary?: Prisma.Decimal.Value; employer?: 'govt' | 'other' }) {
  const v = need(rs, 'tax_deductions') as unknown as TaxDeductions;
  const known = i.key in v.caps;
  const allowedInRegime = i.regime === 'old' || v.newRegimeKeys.includes(i.key);
  const cap = v.caps[i.key];
  let allowed = !known || !allowedInRegime ? ZERO : cap === null || cap === undefined ? D(i.amount) : Prisma.Decimal.min(D(i.amount), D(cap));
  // A percent-of-salary cap (employer NPS): the year's basic + DA x the regime's and employer's share.
  const pct = v.pctCaps?.[i.key]?.[i.regime]?.[i.employer ?? 'other'];
  const pctCap = pct !== undefined ? D(i.salary ?? 0).mul(D(pct)) : null;
  if (pctCap) allowed = Prisma.Decimal.min(allowed, pctCap);
  return { allowed: money(allowed), known, allowedInRegime, ...(pctCap ? { cap: money(pctCap) } : {}), citation: cite(rs) };
}

/** Leave encashment at exit (s.10(10AA)(ii)): the least of the cap, what was paid, 10 months' average pay and the leave credit (at most 30 days a year of service). */
export function leaveEncashmentExempt(rs: RuleSet, i: { received: Prisma.Decimal.Value; averageMonthly: Prisma.Decimal.Value; leaveDays: Prisma.Decimal.Value; serviceYears: number }) {
  const v = need(rs, 'tax_deductions') as unknown as TaxDeductions;
  const credit = Prisma.Decimal.min(D(i.leaveDays), D(30 * Math.max(0, Math.floor(i.serviceYears))));
  const exempt = Prisma.Decimal.min(D(v.leaveEncashmentMax), D(i.received), D(i.averageMonthly).mul(10), D(i.averageMonthly).mul(credit).div(30));
  return { exempt: money(Prisma.Decimal.max(ZERO, exempt)), citation: cite(rs) };
}

/** Voluntary retirement pay (s.10(10C)): exempt up to the cap. */
export function vrsExempt(rs: RuleSet, i: { received: Prisma.Decimal.Value }) {
  const v = need(rs, 'tax_deductions') as unknown as TaxDeductions;
  return { exempt: money(Prisma.Decimal.min(D(v.vrsMax), D(i.received))), citation: cite(rs) };
}

/** Damages on a late PF or ESI payment (batch 5f, PAY-6.08): a yearly rate by how many months late, for the days late. */
export function damages(rs: RuleSet, i: { statute: 'pf' | 'esi'; amount: Prisma.Decimal.Value; daysLate: number }) {
  const v = need(rs, 'damages');
  const bands = (v.bands as Record<string, { upToMonths: number | null; rate: string }[]>)[i.statute];
  if (!bands) throw new StatutoryError(`No damages bands for ${i.statute}`);
  const months = i.daysLate / 30;
  const band = bands.find((b) => b.upToMonths === null || months <= b.upToMonths)!;
  const amount = i.daysLate > 0 ? money(D(i.amount).mul(D(band.rate)).mul(i.daysLate).div(365)) : ZERO;
  return { rate: band.rate, amount, citation: cite(rs) };
}

/** A register's title and columns (the golden case of a register format). */
export function registerColumns(rs: RuleSet, i: { key: string }) {
  const v = need(rs, 'registers');
  const t = (v.types as { key: string; title: string; columns: string[] }[]).find((x) => x.key === i.key);
  if (!t) throw new StatutoryError(`No register ${i.key} in ${rs.version}`);
  return { title: t.title, columns: t.columns.join('|'), citation: cite(rs) };
}

export function penalty(rs: RuleSet, i: { item: string; amount: Prisma.Decimal.Value; days?: number; months?: number }) {
  const v = need(rs, 'penalty');
  const rate = (v.items as Record<string, string>)[i.item];
  if (!rate) throw new StatutoryError(`Unknown penalty ${i.item}`);
  const base = D(i.amount).mul(D(rate));
  const amount = i.item.endsWith('_yearly') ? base.mul(i.days ?? 0).div(365) : i.item.endsWith('_monthly') ? base.mul(i.months ?? 0) : D(rate).mul(i.days ?? 0);
  return { amount: money(amount), citation: cite(rs) };
}

/** When a monthly return or deposit is due (YYYY-MM-DD) for a wage month. */
export function due(rs: RuleSet, i: { key: string; month: string }) {
  const v = need(rs, 'calendar');
  type Due = { dueDay: number; monthOffset: number };
  const item = (v.items as (Due & { key: string; march?: Due; byMonth?: Record<string, Due>; dated?: Record<string, string> })[]).find((x) => x.key === i.key);
  if (!item) throw new StatutoryError(`No due date for ${i.key}`);
  // dated: a one-off date for one wage month set by a notice (EPFO 13 Oct 2026: September 2026 ECR by 31 Oct).
  const fixed = item.dated?.[i.month];
  if (fixed) return { due: fixed, citation: cite(rs) };
  // byMonth (H9): a wage month's own date, for amounts paid once a half-year (Punjab LWF: April-September by 15 October).
  const rule = item.byMonth?.[String(Number(i.month.slice(5)))] ?? (item.march && i.month.endsWith('-03') ? item.march : item);
  return { due: dueDayAfter(i.month, rule), citation: cite(rs) };
}

/** The one place for a statutory due day: day `dueDay` of the month `monthOffset` after `month`; past its end, its last day. */
export function dueDayAfter(month: string, r: { dueDay: number; monthOffset: number }): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + r.monthOffset);
  // A due day past the month's end (31 for "the last day") is that month's last day.
  d.setUTCDate(Math.min(r.dueDay, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
}

/**
 * Answer 3314: the day a month's wages must be paid by (kind wage_due): the band for the establishment's workers (the
 * largest `fromWorkers` not above them) gives a day of a month after the wage month. A day past that month's end is its
 * last day. The warning that uses it never blocks a run.
 */
export function wageDue(rs: RuleSet, i: { month: string; workers: number }) {
  const v = need(rs, 'wage_due');
  const bands = (v.bands as { fromWorkers: number; dueDay: number; monthOffset: number }[]).filter((b) => b.fromWorkers <= i.workers).sort((a, b) => b.fromWorkers - a.fromWorkers);
  const band = bands[0];
  if (!band) throw new StatutoryError(`No wage due date for ${i.workers} workers in ${rs.statute} ${rs.version}`);
  return { due: dueDayAfter(i.month, band), dueDay: band.dueDay, citation: cite(rs) };
}

/** Coverage: not covered, approaching, covered (sticky once covered where the law says so). */
export function coverage(rs: RuleSet, i: { statute: string; headcount: number; wasCovered: boolean }) {
  const v = need(rs, 'coverage');
  const item = (v.items as { statute: string; threshold: number; approachAt: number; sticky: boolean }[]).find((x) => x.statute === i.statute);
  if (!item) throw new StatutoryError(`No coverage rule for ${i.statute}`);
  const status = i.headcount >= item.threshold || (item.sticky && i.wasCovered) ? 'covered' : i.headcount >= item.approachAt ? 'approaching' : 'not_covered';
  return { status, threshold: item.threshold, sticky: item.sticky, citation: cite(rs) };
}

/** The constitutional ceiling on a state's professional tax (art. 276(2)). */
export function ptLimit(rs: RuleSet) {
  const v = need(rs, 'pt_limit');
  return { annualMax: D(v.annualMax as string), citation: cite(rs) };
}

/** Default applicability of a statute for an employment category (YX-ORG-20). */
export function empDefaults(rs: RuleSet, i: { category: string; statute: string }) {
  const v = need(rs, 'emp_defaults');
  const a = (v.categories as Record<string, Record<string, string>>)[i.category]?.[i.statute];
  if (!a) throw new StatutoryError(`No default for ${i.category} and ${i.statute}`);
  return { applicability: a as 'mandatory' | 'optional' | 'excluded' | 'by_wage', citation: cite(rs) };
}

// ------------------------------------------------------------------------------------------ publish checks and golden cases

/** Shape checks before a rule set is published (§8.1): slabs contiguous and not overlapping, PT cap, rates in range. */
export function checkShape(rs: RuleSet, limits: { ptAnnualMax?: string } = {}): string[] {
  const v = rs.values as V;
  const problems: string[] = [];
  const rate = (x: unknown, name: string) => {
    if (typeof x !== 'string' || !/^\d+(\.\d+)?$/.test(x) || D(x).gt(1)) problems.push(`${name} must be a rate between 0 and 1`);
  };
  if (rs.values.kind === 'pt') {
    const slabs = (v.slabs as Slab[]) ?? [];
    for (const g of [...new Set(slabs.map((s) => s.gender ?? ''))]) {
      const list = slabs.filter((s) => (s.gender ?? '') === g);
      list.forEach((s, i) => {
        if (i === 0 && !D(s.from).eq(0)) problems.push('The first slab must start at 0');
        if (i > 0) {
          const prev = list[i - 1];
          if (prev.to === null || D(s.from).lte(D(prev.to)) || D(s.from).sub(D(prev.to)).gt(1)) problems.push(`Slab ${i + 1} must start just after slab ${i}`);
        }
        if (s.to !== null && D(s.to).lt(D(s.from))) problems.push(`Slab ${i + 1} ends before it starts`);
      });
      if (list.length && list[list.length - 1].to !== null) problems.push('The last slab must be open-ended');
    }
    if (limits.ptAnnualMax && D(v.annualCap as string).gt(D(limits.ptAnnualMax))) problems.push(`Professional tax can never be more than ₹${limits.ptAnnualMax} a year`);
  }
  if (rs.values.kind === 'pt' && v.basis === 'annual' && !(Number(v.lastMonth) >= 1 && Number(v.lastMonth) <= 12)) problems.push('A yearly PT names the month that takes the rest (lastMonth)');
  if (rs.values.kind === 'lwf' && v.rate !== undefined) {
    rate(v.rate, 'rate');
    if (typeof v.cap !== 'string' || !/^\d+(\.\d{1,2})?$/.test(v.cap)) problems.push('A rate-based LWF has a cap in rupees');
    if (typeof v.employerMultiple !== 'string' || !/^\d+(\.\d+)?$/.test(v.employerMultiple)) problems.push('A rate-based LWF says the employer multiple');
  }
  if (rs.values.kind === 'pf') ['employeeRate', 'employerRate', 'epsRate', 'edliRate', 'adminRate'].forEach((k) => rate(v[k], k));
  if (rs.values.kind === 'esi') ['employeeRate', 'employerRate'].forEach((k) => rate(v[k], k));
  if (rs.values.kind === 'tds') for (const r of Object.values(v.regimes as Record<string, TdsRegime>)) r.slabs.forEach((s, i) => rate(s.rate, `slab ${i + 1} rate`));
  if (rs.values.kind === 'min_wage_table') {
    const n = v.notification as Record<string, string> | undefined;
    if (!n?.number || !n?.date || !n?.url) problems.push('A minimum-wage table names its notification (number, date, official link)');
    if (typeof v.employment !== 'string' || !v.employment) problems.push('A minimum-wage table names its scheduled employment');
    const zones = new Set(((v.zones as { code: string }[]) ?? []).map((z) => z.code));
    const rates = (v.rates as MinWageRate[]) ?? [];
    if (!rates.length) problems.push('A minimum-wage table has at least one rate');
    const seen = new Set<string>();
    const money = (x: unknown) => typeof x === 'string' && /^\d{1,9}(\.\d{1,2})?$/.test(x);
    rates.forEach((r, i) => {
      const at = `Rate ${i + 1} (zone ${r.zone}, ${r.skill})`;
      if (!zones.has(r.zone)) problems.push(`${at}: zone not in the table's zone list`);
      if (seen.has(`${r.zone}|${r.skill}`)) problems.push(`${at}: listed twice`);
      seen.add(`${r.zone}|${r.skill}`);
      if (!money(r.basicMonthly) || (r.vdaMonthly !== null && !money(r.vdaMonthly))) problems.push(`${at}: amounts are rupees with up to 2 decimals`);
      else if (r.totalMonthly !== undefined && !D(r.basicMonthly).add(r.vdaMonthly ?? 0).eq(D(r.totalMonthly))) problems.push(`${at}: basic and VDA do not add up to the printed total`);
    });
  }
  if (rs.values.kind === 'trusted_roots') problems.push(...rootProblems(rs));
  if (rs.values.kind === 'bank_format') problems.push(...bankLayoutProblems(rs.values));
  if (rs.values.kind === 'damages') {
    for (const [k, bands] of Object.entries((v.bands as Record<string, { upToMonths: number | null; rate: string }[]>) ?? {})) {
      bands.forEach((b) => rate(b.rate, `${k} band rate`));
      if (!bands.length || bands[bands.length - 1].upToMonths !== null) problems.push(`The last ${k} band is open-ended`);
    }
  }
  if (rs.values.kind === 'registers') {
    const types = (v.types as { key: string; title: string; columns: string[] }[]) ?? [];
    if (!types.length) problems.push('A register rule set lists its registers');
    for (const t of types) if (!t.key || !t.title || !Array.isArray(t.columns) || !t.columns.length) problems.push(`Register ${t.key ?? '?'} has a key, a title and columns`);
  }
  if (rs.values.kind === 'advisory') {
    for (const k of ['code', 'title', 'summary', 'action']) if (typeof v[k] !== 'string' || !(v[k] as string).trim()) problems.push(`An advisory has its ${k}`);
  }
  if (rs.values.kind === 'tax_deductions') {
    const t = rs.values as unknown as TaxDeductions;
    const amount = (x: unknown) => typeof x === 'string' && /^\d{1,10}$/.test(x);
    for (const [k, cap] of Object.entries(t.caps ?? {})) if (cap !== null && !amount(cap)) problems.push(`The cap for ${k} is whole rupees or null`);
    rate(t.hra?.metroPercent, 'hra.metroPercent');
    rate(t.hra?.otherPercent, 'hra.otherPercent');
    rate(t.hra?.rentOverBasic, 'hra.rentOverBasic');
    if (t.hra?.metroCities !== undefined && (!Array.isArray(t.hra.metroCities) || t.hra.metroCities.some((c) => typeof c !== 'string' || !c.trim()))) problems.push('hra.metroCities lists city names');
    for (const [k, byRegime] of Object.entries(t.pctCaps ?? {})) {
      if (!(k in (t.caps ?? {}))) problems.push(`pctCaps.${k} is a key of caps`);
      for (const r of ['old', 'new'] as const) for (const e of ['govt', 'other'] as const) rate(byRegime?.[r]?.[e], `pctCaps.${k}.${r}.${e}`);
    }
    for (const k of ['landlordPanAbove', 'leaveEncashmentMax', 'vrsMax'] as const) if (!amount(t[k])) problems.push(`${k} is whole rupees`);
    if (!Array.isArray(t.newRegimeKeys) || t.newRegimeKeys.some((k) => !(k in (t.caps ?? {})))) problems.push('newRegimeKeys lists keys of caps');
  }
  if (rs.values.kind === 'layoff') rate((rs.values as V).share, 'share');
  if (rs.values.kind === 'wage_due') {
    const bands = (v.bands as { fromWorkers: number; dueDay: number; monthOffset: number }[] | undefined) ?? [];
    if (!bands.some((b) => b.fromWorkers === 0)) problems.push('One wage due band must start at 0 workers');
    for (const b of bands) if (!(Number.isInteger(b.dueDay) && b.dueDay >= 1 && b.dueDay <= 31 && Number.isInteger(b.monthOffset) && b.monthOffset >= 0)) problems.push('A wage due band needs a day 1-31 and a month offset of 0 or more');
  }
  if (rs.values.kind === 'tds_nonsalary') {
    const t = rs.values as unknown as TdsNonSalary;
    const amount = (x: unknown) => x === null || (typeof x === 'string' && /^\d{1,10}$/.test(x));
    rate(t.noPanRate, 'noPanRate');
    if (!t.sections || !Object.keys(t.sections).length) problems.push('A non-salary TDS rule set lists its sections');
    for (const [k, sec] of Object.entries(t.sections ?? {})) {
      if (!sec.label || !sec.returnCode) problems.push(`Section ${k} has a label and a return code`);
      if (sec.rate !== undefined) rate(sec.rate, `${k}.rate`);
      else {
        rate(sec.rateIndividual, `${k}.rateIndividual`);
        rate(sec.rateOther, `${k}.rateOther`);
      }
      if (!amount(sec.single) || !amount(sec.aggregate)) problems.push(`Section ${k}: thresholds are whole rupees or null`);
    }
  }
  if (rs.values.kind === 'loan_perquisite') {
    const rates = (v.rates ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(rates)) if (!(PERQ_PURPOSES as readonly string[]).includes(k)) problems.push(`Loan type ${k} is not one of ${PERQ_PURPOSES.join(', ')}`);
    for (const k of PERQ_PURPOSES) if (rates[k] !== null && !(typeof rates[k] === 'string' && /^\d{1,2}(\.\d{1,2})?$/.test(rates[k] as string))) problems.push(`The SBI rate for ${k} is a percent a year (like 9.15) or null until loaded`);
    if (typeof v.exemptAggregate !== 'string' || !/^\d{1,10}$/.test(v.exemptAggregate)) problems.push('exemptAggregate is whole rupees');
  }
  if (rs.validTo && rs.validTo < rs.validFrom) problems.push('The rule set ends before it starts');
  return problems;
}

export interface GoldenCase {
  name: string;
  fn: string;
  input: Record<string, unknown>;
  expected: Record<string, unknown>;
}
const CALCULATORS: Record<string, (rs: RuleSet, input: never) => Record<string, unknown>> = { pf, esi, pt, lwf, min_wage: minWage, min_wage_table: minWageTable, trusted_roots: trustedRoot, bank_format: (rs: RuleSet, i: Parameters<typeof bankFormatSample>[1]) => bankFormatSample(rs.values, i), subsistence, maternity, injury, hra_exempt: hraExempt, tax_deduction: taxDeduction, leave_encashment_exempt: leaveEncashmentExempt, vrs_exempt: vrsExempt, damages, register_columns: registerColumns, advisory: (rs: RuleSet) => ({ code: String(rs.values.code), title: String(rs.values.title) }), code_wage: codeWage, deduction_cap: deductionCap, bonus, gratuity, gratuity_due: gratuityDue, retrenchment, layoff, eosg, f1099_due: f1099Due, pack_manifest: (rs: RuleSet) => ({ requires: (rs.values.requires as string[]).join(' ') }), wps_sif: (rs: RuleSet) => ({ currency: String(rs.values.currency) }), exit_exempt: exitExempt, tds, tds_nonsalary: tdsNonSalary, penalty, calendar: due, wage_due: wageDue, coverage, emp_defaults: empDefaults, pt_limit: ptLimit, loan_perquisite: loanPerquisite, retire_cap: retireExcess };

// Batch 5h (PAY-8.03, YX-TAX-16): TDS on consultant invoices from the reviewed rule set IN.TDS-NONSAL (kind tds_nonsalary).
interface NonSalarySection {
  label: string;
  returnCode: string;
  rate?: string;
  rateIndividual?: string;
  rateOther?: string;
  single: string | null;
  aggregate: string | null;
}
interface TdsNonSalary {
  sections: Record<string, NonSalarySection>;
  noPanRate: string;
}

/**
 * TDS on one invoice: on the taxable value excluding GST. A section's thresholds (one payment, and the tax year's total
 * per payee) decide whether tax is due; the invoice that takes the year's total over the limit also carries the tax on
 * the earlier invoices of the year (none was deducted on them). No or inoperative PAN: the higher of the section rate and
 * the no-PAN rate (s.206AA). A s.197 certificate applies its rate only to what is left of its limit; the rest at the
 * normal rate. Rounded to the rupee.
 */
export function tdsNonSalary(
  rs: RuleSet,
  i: { section: string; amount: Prisma.Decimal.Value; priorInYear: Prisma.Decimal.Value; pan: 'ok' | 'missing' | 'inoperative'; payee: 'individual' | 'other'; certificate?: { rate: string; remaining: Prisma.Decimal.Value } | null },
) {
  const v = need(rs, 'tds_nonsalary') as unknown as TdsNonSalary;
  const sec = v.sections[i.section];
  if (!sec) throw new StatutoryError(`No section ${i.section} in ${rs.statute} ${rs.version}`);
  const amount = D(i.amount);
  const prior = D(i.priorInYear);
  const after = prior.add(amount);
  const overSingle = sec.single !== null && amount.gt(D(sec.single));
  const wasOver = sec.aggregate !== null && prior.gt(D(sec.aggregate));
  const nowOver = sec.aggregate === null || after.gt(D(sec.aggregate));
  // Below both limits: nothing. Crossing the year's limit now: this invoice and the earlier ones of the year.
  const base = overSingle || wasOver ? amount : nowOver ? after : ZERO;
  const normal = D(sec.rate ?? (i.payee === 'individual' ? sec.rateIndividual! : sec.rateOther!));
  let rate = normal;
  let reason = base.isZero() ? 'below_threshold' : 'normal';
  let tax = ZERO;
  let certificateUsed = ZERO;
  if (base.gt(0) && i.pan !== 'ok') {
    rate = Prisma.Decimal.max(normal, D(v.noPanRate));
    reason = 'no_pan';
    tax = base.mul(rate);
  } else if (base.gt(0) && i.certificate) {
    certificateUsed = Prisma.Decimal.max(ZERO, Prisma.Decimal.min(base, D(i.certificate.remaining)));
    tax = certificateUsed.mul(D(i.certificate.rate)).add(base.sub(certificateUsed).mul(normal));
    reason = certificateUsed.isZero() ? 'normal' : certificateUsed.lt(base) ? 'certificate_partly' : 'certificate';
    rate = certificateUsed.lt(base) || certificateUsed.isZero() ? normal : D(i.certificate.rate);
  } else tax = base.mul(normal);
  return { tds: round(tax, 'nearest'), base: money(base), rate: rate.toString(), reason, certificateUsed: money(certificateUsed), returnCode: sec.returnCode, citation: cite(rs) };
}

// D14 (founder answers 2404, 2405): the perquisite on a concessional loan, Income-tax Rules, Rule 3(7)(i), from the rule set
// IN.PERQ-LOAN (kind loan_perquisite). Rates are the SBI rates per loan type on the first day of the tax year, entered by a
// CA; a null rate means "not loaded" and nothing is worked out for that loan (never a guessed rate).
export const PERQ_PURPOSES = ['housing', 'vehicle', 'education', 'personal', 'other'] as const;
export interface PerqLoanIn {
  id?: string;
  purpose: string;
  /** The loan's own yearly rate, percent. */
  ratePct: Prisma.Decimal.Value;
  /** The most owed on the loan in the month (before the month's instalment). */
  maxOutstanding: Prisma.Decimal.Value;
  /** The company marked it exempt (medical treatment, Rule 3A). */
  exempt: boolean;
}

/**
 * One month for one person: no perquisite when the loans add up to the exempt limit or less; else, per loan not marked
 * exempt, maxOutstanding × (SBI rate − loan rate) / 12 / 100, never below zero, rounded half up to the paisa.
 */
export function loanPerquisite(rs: RuleSet, i: { loans: PerqLoanIn[] }) {
  const v = need(rs, 'loan_perquisite');
  const rates = (v.rates ?? {}) as Record<string, string | null>;
  const aggregate = i.loans.reduce((t, l) => t.add(D(l.maxOutstanding)), ZERO);
  const smallTotal = i.loans.length > 0 && aggregate.lte(D(v.exemptAggregate as string));
  let ratesMissing = false;
  const lines = i.loans.map((l) => {
    const base = { id: l.id ?? null, purpose: l.purpose, maxOutstanding: money(D(l.maxOutstanding)), refRate: null as string | null, value: ZERO };
    if (smallTotal) return { ...base, reason: 'small_total' as const };
    if (l.exempt && v.medicalExempt !== false) return { ...base, reason: 'exempt' as const };
    const ref = rates[l.purpose] ?? null;
    if (ref === null) {
      ratesMissing = true;
      return { ...base, reason: 'rate_not_loaded' as const };
    }
    const gap = Prisma.Decimal.max(ZERO, D(ref).sub(D(l.ratePct)));
    return { ...base, refRate: ref, value: money(D(l.maxOutstanding).mul(gap).div(1200)), reason: gap.isZero() ? ('not_below' as const) : ('charged' as const) };
  });
  const total = lines.reduce((t, l) => t.add(l.value), ZERO);
  return { total, ratesMissing, smallTotal, aggregate: money(aggregate), lines, citation: cite(rs) };
}

/** Runs one golden case; returns the fields that differ (empty when it passes). */
export function runGolden(rs: RuleSet, g: GoldenCase): string[] {
  return goldenResult(rs, g).problems;
}

/** Console answer 1043: one golden case with what the rule set gives for each expected field, and what differs. */
export function goldenResult(rs: RuleSet, g: GoldenCase): { actual: Record<string, unknown>; problems: string[] } {
  const calc = CALCULATORS[g.fn];
  if (!calc) return { actual: {}, problems: [`unknown calculator ${g.fn}`] };
  let got: Record<string, unknown>;
  try {
    got = calc(rs, g.input as never);
  } catch (e) {
    return { actual: {}, problems: [`${g.name}: the calculation failed (${e instanceof Error ? e.message : String(e)})`] };
  }
  const actual: Record<string, unknown> = {};
  const problems = Object.entries(g.expected).flatMap(([k, want]) => {
    const v = got[k];
    const have = v instanceof Prisma.Decimal ? out(v) : v;
    actual[k] = have ?? null;
    const ok = v instanceof Prisma.Decimal ? D(String(want)).eq(v) : have === want;
    return ok ? [] : [`${g.name}: ${k} is ${String(have)}, expected ${String(want)}`];
  });
  return { actual, problems };
}
