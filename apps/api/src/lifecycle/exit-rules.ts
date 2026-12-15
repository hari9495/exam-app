import type { FormDef } from '../rules-engine/forms';

// Lifecycle batch 6c, the pure parts of the exit flow (design §10): exit types, the notice period and the standard
// last working day (D7: calendar days or months, as the company policy says), the starter exit-interview form and
// the starter clearance list. The service does the database work.

export const EXIT_TYPES = ['resignation', 'termination', 'probation_termination', 'end_of_contract', 'retirement', 'death', 'absconding', 'retrenchment', 'vrs'] as const;
export type ExitType = (typeof EXIT_TYPES)[number];
export const COMPANY_EXIT_TYPES = EXIT_TYPES.filter((t) => t !== 'resignation' && t !== 'vrs');
/** Starter company setting: these company exits need approval (P03 exit.company); the rest are recorded at once. */
export const NEEDS_APPROVAL: readonly ExitType[] = ['termination', 'probation_termination', 'retrenchment'];
/** YX-LV-10: never while the person is on maternity leave. */
export const MATERNITY_BLOCKED: readonly ExitType[] = ['termination', 'probation_termination', 'retrenchment'];
/**
 * YX-LC-27 (IR Code, P07 IN.IR; from 21 Nov 2025): retrenchment, lay-off and closure need the appropriate government's
 * permission at this many workers or more. ponytail: a constant until P07 publishes IN.IR as dated rule data; then read it.
 */
export const IR_PERMISSION_THRESHOLD = 300;
/** YX-LC-16 claim forms the company supports the family with (its attestations are tasks on the exit case). */
export const DEATH_CLAIMS = ['EDLI claim (Form 5 IF): attest', 'Family or widow pension (Form 10D): attest', 'PF final settlement (Form 20): attest', 'ESI dependants benefit, where ESI applies', 'Gratuity: receive Form J from the nominee, reply with Form L'];

export const RESIGNATION_REASONS = ['better_opportunity', 'higher_studies', 'relocation', 'family', 'health', 'career_change', 'manager', 'work_environment', 'compensation', 'other'] as const;

/** Answer 3308 (2): the company's exit reasons (setting exit.reasons), "Reason:voluntary" pairs in order. Default: today's 10. */
export const EXIT_REASONS_DEFAULT = 'A better opportunity:voluntary,Higher studies:voluntary,Moving to another city:voluntary,Family reasons:voluntary,Health:voluntary,A change of career:voluntary,My manager:voluntary,The work or the team:voluntary,Pay and benefits:voluntary,Something else:voluntary';
export type ExitReason = { label: string; kind: 'voluntary' | 'involuntary' };
/** The earlier fixed codes, read as the default reason they stood for (older clients and records). */
export const REASON_OF_CODE: Record<string, string> = Object.fromEntries(RESIGNATION_REASONS.map((code, i) => [code, EXIT_REASONS_DEFAULT.split(',')[i]!.split(':')[0]!]));
export function parseExitReasons(value: string): { reasons: ExitReason[] } | { problem: string } {
  const reasons: ExitReason[] = [];
  for (const part of value.split(',').map((p) => p.trim()).filter(Boolean)) {
    const at = part.lastIndexOf(':');
    const label = (at < 0 ? part : part.slice(0, at)).trim();
    const kind = (at < 0 ? '' : part.slice(at + 1)).trim().toLowerCase();
    if (label.length < 2 || label.length > 40) return { problem: `Each exit reason is 2 to 40 characters ("${label}").` };
    if (kind !== 'voluntary' && kind !== 'involuntary') return { problem: `Mark "${label}" as voluntary or involuntary.` };
    if (reasons.some((r) => r.label.toLowerCase() === label.toLowerCase())) return { problem: `"${label}" is in the list twice.` };
    reasons.push({ label, kind });
  }
  if (!reasons.length) return { problem: 'Keep at least one exit reason.' };
  if (reasons.length > 30) return { problem: 'Keep to 30 exit reasons or fewer.' };
  return { reasons };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** A notice period as stored: "30d" (calendar days) or "2m" (months). */
export function parseNotice(p: string): { n: number; unit: 'd' | 'm' } {
  const m = /^(\d{1,3})([dm])$/.exec(p);
  if (!m) throw new Error(`Bad notice period ${p}`);
  return { n: Number(m[1]), unit: m[2] as 'd' | 'm' };
}

export function noticeLabel(p: string): string {
  const { n, unit } = parseNotice(p);
  if (n === 0) return 'No notice';
  return unit === 'd' ? `${n} day${n === 1 ? '' : 's'}` : `${n} month${n === 1 ? '' : 's'}`;
}

/**
 * The standard last working day: the notice runs from the day after the resignation is given, so 30 days from 1 Jan
 * ends on 31 Jan; a month from 31 Jan ends on the last day of February (the same day of the month, clamped).
 */
export function standardLwd(submittedOn: string, notice: string): string {
  if (!ISO.test(submittedOn)) throw new Error('Bad date');
  const { n, unit } = parseNotice(notice);
  const d = day(submittedOn);
  if (unit === 'd') return iso(new Date(d.getTime() + n * 86_400_000));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last))));
}

/**
 * Answer 3323 (2), 3308 (5): a standard last working day on a weekend or a holiday of the person's calendar stays, moves
 * to the previous working day (the default: nobody serves longer), or to the next. HR can still edit the date.
 */
export const LWD_RULES = ['keep', 'previous', 'next'] as const;
export function lwdOnWorkingDay(lwd: string, rule: string, holidays: ReadonlySet<string>): string {
  if (rule !== 'previous' && rule !== 'next') return lwd;
  let d = lwd;
  for (let i = 0; i < 60 && !workday(d, holidays); i++) d = new Date(day(d).getTime() + (rule === 'previous' ? -1 : 1) * 86_400_000).toISOString().slice(0, 10);
  return d;
}

/** Days from one ISO day to another (b − a). */
export const daysFrom = (a: string, b: string) => Math.round((day(b).getTime() - day(a).getTime()) / 86_400_000);

/** The starter clearance list (setting exit.clearance_departments, starter values): who signs off what. */
export const CLEARANCE_STARTER: { department: 'manager_handover' | 'it' | 'admin' | 'finance' | 'hr'; title: string }[] = [
  { department: 'manager_handover', title: 'Work and files handed over' },
  { department: 'it', title: 'Accounts closed, devices and data handed back' },
  { department: 'admin', title: 'Access card, keys and seat handed back' },
  { department: 'finance', title: 'Advances, loans and expense claims settled' },
  { department: 'hr', title: 'Documents and exit formalities done' },
];

/** Answer 3308 (4): the company clearance list (setting exit.clearance.items), "Item:Team:Days" in order; Days from the last working day. */
export const CLEARANCE_TEAMS: Record<string, (typeof CLEARANCE_STARTER)[number]['department']> = { manager: 'manager_handover', it: 'it', admin: 'admin', finance: 'finance', hr: 'hr' };
export const CLEARANCE_ITEMS_DEFAULT = 'Work and files handed over:Manager:0,Accounts closed; devices and data handed back:IT:0,Access card; keys and seat handed back:Admin:0,Advances; loans and expense claims settled:Finance:0,Documents and exit formalities done:HR:0';
export type ClearanceListItem = { title: string; department: (typeof CLEARANCE_STARTER)[number]['department']; dueDays: number };
export function parseClearanceItems(value: string): { items: ClearanceListItem[] } | { problem: string } {
  const items: ClearanceListItem[] = [];
  for (const part of value.split(',').map((p) => p.trim()).filter(Boolean)) {
    const bits = part.split(':').map((b) => b.trim());
    if (bits.length < 3) return { problem: `Give "${bits[0]}" its owner team and due day.` };
    const days = bits.pop()!;
    const team = bits.pop()!;
    const title = bits.join(' ').trim();
    if (title.length < 2 || title.length > 150) return { problem: `Each clearance item is 2 to 150 characters ("${title}").` };
    const department = CLEARANCE_TEAMS[team.toLowerCase()];
    if (!department) return { problem: `The owner team of "${title}" is Manager, IT, Admin, Finance or HR.` };
    if (!/^-?\d{1,3}$/.test(days) || Number(days) < -90 || Number(days) > 180) return { problem: `The due day of "${title}" is a whole number of days from the last working day, -90 to 180.` };
    items.push({ title, department, dueDays: Number(days) });
  }
  if (!items.length) return { problem: 'Keep at least one clearance item.' };
  if (items.length > 20) return { problem: 'Keep to 20 clearance items or fewer.' };
  return { items };
}

/** The starter exit-interview form (version 1; a company publishes its own as versions 2 on, answer 3308 (3)). Answers are HR-only (YX-LC-09). */
export const EXIT_INTERVIEW_FORM_VERSION = 1;
export const EXIT_INTERVIEW_INTRO = 'Thank you for your time with us. This short form helps us get better. Only HR reads your answers; your manager never sees them.';
export const EXIT_INTERVIEW_THANKS = 'Thank you. Your answers are with HR only.';
export const EXIT_INTERVIEW_FORM: FormDef = {
  sections: [
    {
      id: 'why',
      columns: 1,
      fields: [
        {
          key: 'main_reason',
          type: 'choice',
          label: 'The main reason you are leaving',
          required: true,
          options: [
            { value: 'better_opportunity', label: 'A better opportunity' },
            { value: 'compensation', label: 'Pay and benefits' },
            { value: 'manager', label: 'My manager' },
            { value: 'work_environment', label: 'The work or the team' },
            { value: 'growth', label: 'Growth and learning' },
            { value: 'personal', label: 'Personal or family reasons' },
            { value: 'other', label: 'Something else' },
          ],
        },
        { key: 'would_return', type: 'choice', label: 'Would you work here again?', required: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'maybe', label: 'Maybe' }, { value: 'no', label: 'No' }] },
        { key: 'rating', type: 'number', label: 'How was working here, from 1 (poor) to 5 (great)?', required: true, min: 1, max: 5 },
        { key: 'keep', type: 'textarea', label: 'What should we keep doing?', max: 2000 },
        { key: 'change', type: 'textarea', label: 'What should we change?', max: 2000 },
      ],
    },
  ],
  rules: [],
};

/**
 * YX-LC-08 (Code on Wages s.17(2)): the final dues are paid within two working days after the last working day.
 * Working days skip Saturdays, Sundays and the holidays of the person's calendar. Open clearance never moves it.
 */
export function wagesDueBy(lwd: string, holidays: ReadonlySet<string>): string {
  return workingDaysAfter(lwd, 2, holidays);
}

/** The day `n` working days after `from` (Monday to Friday less `holidays`; answers 973, 2836). */
export function workingDaysAfter(from: string, n: number, holidays: ReadonlySet<string>): string {
  let d = from;
  let left = n;
  while (left > 0) {
    d = nextDay(d, 1);
    if (workday(d, holidays)) left--;
  }
  return d;
}

const nextDay = (d: string, n: number) => new Date(day(d).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const workday = (d: string, holidays: ReadonlySet<string>) => day(d).getUTCDay() !== 0 && day(d).getUTCDay() !== 6 && !holidays.has(d);

/** Working days (the same days as wagesDueBy) from `today` to `due`: 0 on the day, negative once it has passed. */
export function workingDaysUntil(today: string, due: string, holidays: ReadonlySet<string>): number {
  const step = due > today ? 1 : -1;
  let n = 0;
  for (let d = today; d !== due; ) {
    d = nextDay(d, step);
    if (workday(d, holidays)) n += step;
  }
  return n;
}

/** Where a last working day stands on `today` (both IST days): still ahead, the day itself, or over (exit at T+0). */
export function lwdStage(lwd: string, today: string): 'ahead' | 'today' | 'over' {
  return today < lwd ? 'ahead' : today === lwd ? 'today' : 'over';
}

/** Alumni read their own documents for this many years after the last day (P05 Q6; setting alumni.access_years). */
export function alumniUntil(lastDay: string, years: number): string {
  const d = day(lastDay);
  return new Date(Date.UTC(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);
}

/** An ISO day plus n days. */
export const addDaysIso = (iso: string, n: number) => new Date(day(iso).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/**
 * PPL-40 VRS scheme benefit (Income Tax Rule 2BA): `daysPerYear` days of the monthly basic + DA (a month counted as 30
 * days) for each completed year, or basic + DA for each month left to retirement, whichever is lower. Whole months left
 * from this month to the month the person reaches `retireAge` (none once past it). Rupees, not rounded.
 */
export function vrsBenefit(i: { monthlyWage: number; daysPerYear: number; completedYears: number; dob: string; today: string; retireAge: number }) {
  const [by, bm] = i.dob.split('-').map(Number);
  const [ty, tm] = i.today.split('-').map(Number);
  const monthsLeft = Math.max(0, (by + i.retireAge - ty) * 12 + (bm - tm));
  const perYear = (i.monthlyWage * i.daysPerYear * i.completedYears) / 30;
  const byMonths = i.monthlyWage * monthsLeft;
  return perYear <= byMonths ? { amount: perYear, basis: `${i.daysPerYear} days × ${i.completedYears} years` } : { amount: byMonths, basis: `${monthsLeft} months left to retirement` };
}

/** Age in whole years on a date: the new age counts from the birthday itself. */
export function ageOn(dob: string, on: string) {
  const [by, bm, bd] = dob.split('-').map(Number);
  const [y, m, d] = on.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
