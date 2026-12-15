// Report builder part 1 (item 105, answer 2694; report-builder-design.md §2, §5): the metric layer's pure rules. A metric
// is a named, governed number on a source at a grain, with an owner, a definition, a version and a sensitivity; the
// person picks a metric, a split and a period, never a query. Every figure is built only from rows in the viewer's
// scope; a group (or the whole result, or a month) of fewer people than the company's minimum shows no number
// (answer 3074: 5, a company may raise it, never lower it), with secondary suppression so a hidden group cannot be
// worked out by subtraction. Headcount and attrition reuse `figures` from people/attrition.ts: the same numbers.
import { figures, monthEnds } from '../people/attrition';

export { monthEnds };

/** Answer 3074: never below 5; a company may raise it (Settings › Directory & privacy). */
export const MIN_GROUP_FLOOR = 5;
// YX-SEC-14: groups under the company minimum (never below 5) are hidden in analytics and exports.
export const minGroupOf = (setting: string | null | undefined) => Math.max(MIN_GROUP_FLOOR, Number(setting) || MIN_GROUP_FLOOR);

/** Answer check 3103 review: a company-wide unfiltered result shows every month (it is the company's own figure, at any
 *  range); a scoped or filtered result hides months under the minimum. */
export const monthMinFor = (companyWide: boolean, filtered: boolean, min: number) => (companyWide && !filtered ? 0 : min);

/** Splits from the assignment in force that day (never governed fields). */
export const PLACE_DIMS = ['entity', 'department', 'location', 'grade', 'employment_type'] as const;
export type PlaceDim = (typeof PLACE_DIMS)[number];
/** Splits from the employee record: each is a governed field of field access (item 106) and passes its gate. */
export const RECORD_DIMS = { gender: 'gender', age_band: 'dateOfBirth' } as const;
export type RecordDim = keyof typeof RECORD_DIMS;
/** A company's own employee choice field, `custom:<definition id>` (governed as `custom:<id>`). */
export type CustomDim = `custom:${string}`;
export type Dim = PlaceDim | RecordDim | CustomDim;
export const CUSTOM_DIM = /^custom:[0-9a-f-]{36}$/;
export const isDim = (d: string): d is Dim => (PLACE_DIMS as readonly string[]).includes(d) || d in RECORD_DIMS || CUSTOM_DIM.test(d);
/** The governed field a split reads, or null for a place split. */
export const governedFieldOf = (d: Dim): string | null => (d in RECORD_DIMS ? RECORD_DIMS[d as RecordDim] : d.startsWith('custom:') ? d : null);
/**
 * Whether a governed field is offered as a split or filter choice: never Special, and only when the viewer holds one of
 * the keys that open it (otherwise it is hidden to them everywhere). The run still checks every person through the gate.
 */
export const offeredField = (f: { cls: string; baseKeys: readonly string[] }, holds: (key: string) => boolean): boolean => f.cls !== 'special' && f.baseKeys.some(holds);

export const DIM_WORDS: Record<PlaceDim | RecordDim, string> = { entity: 'Legal entity', department: 'Department', location: 'Location', grade: 'Grade', employment_type: 'Employment type', gender: 'Gender', age_band: 'Age band' };

/** One person counted on a month-end day (the population every metric is measured against). */
export interface HeadRow {
  emp: string;
  day: string;
  dims: Record<string, string | null>;
}
/** One event in the period (an exit, a leave day, an attendance day), with its weight and kind. */
export interface EventRow {
  emp: string;
  day: string;
  weight: number;
  kind: string | null;
  dims: Record<string, string | null>;
}

// Part 5: more sources (report-builder-design.md §8): expense claims, learning enrolments, performance reviews, payslips.
export type Source = 'workforce' | 'leave' | 'attendance' | 'expense' | 'learning' | 'performance' | 'pay' | 'desk' | `object:${string}`;
export type Unit = 'people' | 'count' | 'percent' | 'days' | 'number';

export interface MetricDef {
  key: string;
  name: string;
  domain: string;
  definition: string;
  /** Shown to people; the code below is what computes it. */
  formula: string;
  unit: Unit;
  version: number;
  sensitivity: 'Internal' | 'Confidential';
  owner: string;
  /** The key that opens it, and whose scope cuts the rows (heads and events alike). */
  scopeKey: string;
  source: Source;
  /**
   * Part 5 security review MUST: a figure of events (a sum, an average, a count of what people did) shows only when at
   * least the minimum of distinct people are behind its events, whatever the headcount of the group (one released review
   * in a department of 12 is that person's score). The company-wide month exception never skips this.
   */
  minPeopleFromEvents?: true;
  /** The event kinds the figure reads: only their people count for the minimum (all events when absent). */
  eventKinds?: readonly string[];
  /** A calculated metric: too thin when any of its inputs is. */
  thinInputs?: readonly MetricDef[];
  /** The figure over the period from its month-end heads and events. */
  value(days: readonly string[], heads: readonly HeadRow[], events: readonly EventRow[]): number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const sum = (rows: readonly EventRow[]) => round1(rows.reduce((t, r) => t + r.weight, 0));
const avgHeads = (days: readonly string[], heads: readonly HeadRow[]) => (days.length ? heads.length / days.length : 0);
const of = (rows: readonly EventRow[], ...kinds: string[]) => rows.filter((r) => r.kind !== null && kinds.includes(r.kind));
const perHead = (n: number, days: readonly string[], heads: readonly HeadRow[]) => {
  const avg = avgHeads(days, heads);
  return avg > 0 ? round1(n / avg) : null;
};
const share = (part: number, whole: number) => (whole > 0 ? round1((part / whole) * 100) : null);
const asAttrition = (heads: readonly HeadRow[], events: readonly EventRow[], days: readonly string[]) =>
  figures(
    days,
    heads.map((h) => ({ day: h.day, entity: null, department: null, location: null, grade: null })),
    events.map((e) => ({ entity: null, department: null, location: null, grade: null, initiatedBy: e.kind === 'employee' || e.kind === 'company' ? e.kind : null })),
  );

/** The standard metrics (owner YukthiX; a definition changes only with a release and a new version). */
export const STANDARD_METRICS: readonly MetricDef[] = [
  {
    key: 'workforce.headcount',
    name: 'Headcount',
    domain: 'Workforce',
    definition: 'People employed on the last day of each month; over a period, the average of those month-end counts.',
    formula: 'average(people employed on each month-end day)',
    unit: 'people',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'people.analytics.view',
    source: 'workforce',
    value: (days, heads, events) => asAttrition(heads, events, days).avgHeadcount,
  },
  {
    key: 'workforce.exits',
    name: 'Exits',
    domain: 'Workforce',
    definition: 'People whose last working day fell in the period.',
    formula: 'count(exits in the period)',
    unit: 'count',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'people.analytics.view',
    source: 'workforce',
    value: (_days, _heads, events) => events.length,
  },
  {
    key: 'workforce.attrition_rate',
    name: 'Attrition rate',
    domain: 'Workforce',
    definition: 'Exits in the period as a share of the average month-end headcount.',
    formula: 'exits ÷ average month-end headcount × 100',
    unit: 'percent',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'people.analytics.view',
    source: 'workforce',
    value: (days, heads, events) => asAttrition(heads, events, days).rate,
  },
  {
    key: 'workforce.voluntary_attrition_rate',
    name: 'Voluntary attrition rate',
    domain: 'Workforce',
    definition: 'Exits the person started (resigned or took VRS) as a share of the average month-end headcount.',
    formula: 'voluntary exits ÷ average month-end headcount × 100',
    unit: 'percent',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'people.analytics.view',
    source: 'workforce',
    value: (days, heads, events) => asAttrition(heads, events, days).voluntaryRate,
  },
  {
    key: 'leave.days_taken',
    name: 'Leave days taken',
    domain: 'Leave',
    definition: 'Approved leave days in the period (half days count as half); holidays and weekly offs inside a leave are not counted.',
    formula: 'sum(approved leave days counted as leave)',
    unit: 'days',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'leave.view',
    source: 'leave',
    minPeopleFromEvents: true,
    value: (_days, _heads, events) => sum(events),
  },
  {
    key: 'leave.days_per_head',
    name: 'Leave days per person',
    domain: 'Leave',
    definition: 'Approved leave days in the period divided by the average month-end headcount.',
    formula: 'leave days taken ÷ average month-end headcount',
    unit: 'days',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'leave.view',
    source: 'leave',
    minPeopleFromEvents: true,
    value: (days, heads, events) => {
      const avg = avgHeads(days, heads);
      return avg > 0 ? round1(sum(events) / avg) : null;
    },
  },
  {
    key: 'time.absent_days',
    name: 'Absent days',
    domain: 'Time',
    definition: 'Working days marked absent in the period.',
    formula: 'count(attendance days marked absent)',
    unit: 'days',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'attendance.view',
    source: 'attendance',
    minPeopleFromEvents: true,
    eventKinds: ['absent'],
    value: (_days, _heads, events) => events.filter((e) => e.kind === 'absent').length,
  },
  {
    key: 'time.late_days',
    name: 'Late days',
    domain: 'Time',
    definition: 'Working days on which the person came in after the shift’s late mark.',
    formula: 'count(attendance days with late minutes)',
    unit: 'days',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'attendance.view',
    source: 'attendance',
    minPeopleFromEvents: true,
    eventKinds: ['late'],
    value: (_days, _heads, events) => events.filter((e) => e.kind === 'late').length,
  },
  // Part 5: expense claims (one row per claim submitted in the period; the amount only for claims in rupees).
  {
    key: 'expense.claims',
    name: 'Expense claims',
    domain: 'Expenses',
    definition: 'Expense claims submitted in the period (drafts not counted).',
    formula: 'count(claims submitted in the period)',
    unit: 'count',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'expense.report.view',
    source: 'expense',
    minPeopleFromEvents: true,
    value: (_days, _heads, events) => events.length,
  },
  {
    key: 'expense.approved_amount',
    name: 'Approved expense amount (₹)',
    domain: 'Expenses',
    definition: 'The approved amount of claims submitted in the period that were approved in full or in part, for claims in rupees.',
    formula: 'sum(approved amount of approved or partly approved claims in INR)',
    unit: 'number',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'expense.report.view',
    source: 'expense',
    minPeopleFromEvents: true,
    eventKinds: ['approved', 'partly_approved'],
    value: (_days, _heads, events) => Math.round(of(events, 'approved', 'partly_approved').reduce((t, r) => t + r.weight, 0) * 100) / 100,
  },
  {
    key: 'expense.claims_per_head',
    name: 'Expense claims per person',
    domain: 'Expenses',
    definition: 'Expense claims submitted in the period divided by the average month-end headcount.',
    formula: 'expense claims ÷ average month-end headcount',
    unit: 'number',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'expense.report.view',
    source: 'expense',
    minPeopleFromEvents: true,
    value: (days, heads, events) => perHead(events.length, days, heads),
  },
  // Learning: a row when a course is assigned in the period (marked if that enrolment is completed) and a row when one
  // is completed in the period.
  {
    key: 'learning.enrolments',
    name: 'Course enrolments',
    domain: 'Learning',
    definition: 'Courses assigned to people in the period (by rule, renewal, nomination or their own choice).',
    formula: 'count(enrolments assigned in the period)',
    unit: 'count',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'learning.report.view',
    source: 'learning',
    minPeopleFromEvents: true,
    eventKinds: ['assigned', 'assigned_completed'],
    value: (_days, _heads, events) => of(events, 'assigned', 'assigned_completed').length,
  },
  {
    key: 'learning.completions',
    name: 'Course completions',
    domain: 'Learning',
    definition: 'Courses completed in the period, whenever they were assigned.',
    formula: 'count(enrolments completed in the period)',
    unit: 'count',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'learning.report.view',
    source: 'learning',
    minPeopleFromEvents: true,
    eventKinds: ['completed'],
    value: (_days, _heads, events) => of(events, 'completed').length,
  },
  {
    key: 'learning.completion_rate',
    name: 'Course completion rate',
    domain: 'Learning',
    definition: 'Of the courses assigned in the period, the share completed so far.',
    formula: 'completed enrolments assigned in the period ÷ enrolments assigned in the period × 100',
    unit: 'percent',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'learning.report.view',
    source: 'learning',
    minPeopleFromEvents: true,
    eventKinds: ['assigned', 'assigned_completed'],
    value: (_days, _heads, events) => share(of(events, 'assigned_completed').length, of(events, 'assigned', 'assigned_completed').length),
  },
  // Performance: one row per review released to the person in the period.
  {
    key: 'perf.reviews_released',
    name: 'Reviews released',
    domain: 'Performance',
    definition: 'Performance reviews released to people in the period.',
    formula: 'count(reviews released in the period)',
    unit: 'count',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'perf.report.view',
    source: 'performance',
    minPeopleFromEvents: true,
    value: (_days, _heads, events) => events.length,
  },
  {
    key: 'perf.average_score',
    name: 'Average review score',
    domain: 'Performance',
    definition: 'The average final score (the calibrated score where there is one) of reviews released in the period that have a score.',
    formula: 'average(calibrated or final score of released reviews)',
    unit: 'number',
    version: 1,
    sensitivity: 'Confidential',
    owner: 'YukthiX',
    scopeKey: 'perf.report.view',
    source: 'performance',
    minPeopleFromEvents: true,
    eventKinds: ['scored'],
    value: (_days, _heads, events) => {
      const scored = of(events, 'scored');
      return scored.length ? Math.round((scored.reduce((t, r) => t + r.weight, 0) / scored.length) * 100) / 100 : null;
    },
  },
  // Pay: approved payslips whose pay period starts in the period (the latest approved version of each), three rows
  // each: gross, net and employer cost. Confidential, with the payroll reports key.
  {
    key: 'pay.gross',
    name: 'Gross pay (₹)',
    domain: 'Pay',
    definition: 'Gross pay on approved payslips for pay periods in the period.',
    formula: 'sum(gross of approved payslips)',
    unit: 'number',
    version: 1,
    sensitivity: 'Confidential',
    owner: 'YukthiX',
    scopeKey: 'payroll.reports.view',
    source: 'pay',
    minPeopleFromEvents: true,
    eventKinds: ['gross'],
    value: (_days, _heads, events) => Math.round(of(events, 'gross').reduce((t, r) => t + r.weight, 0) * 100) / 100,
  },
  {
    key: 'pay.employer_cost',
    name: 'Employer cost (₹)',
    domain: 'Pay',
    definition: 'The employer’s cost on approved payslips for pay periods in the period (gross plus employer contributions).',
    formula: 'sum(employer cost of approved payslips)',
    unit: 'number',
    version: 1,
    sensitivity: 'Confidential',
    owner: 'YukthiX',
    scopeKey: 'payroll.reports.view',
    source: 'pay',
    minPeopleFromEvents: true,
    eventKinds: ['cost'],
    value: (_days, _heads, events) => Math.round(of(events, 'cost').reduce((t, r) => t + r.weight, 0) * 100) / 100,
  },
  {
    key: 'pay.average_gross',
    name: 'Average gross per payslip (₹)',
    domain: 'Pay',
    definition: 'Gross pay on approved payslips for pay periods in the period, divided by the number of those payslips.',
    formula: 'sum(gross) ÷ count(approved payslips)',
    unit: 'number',
    version: 1,
    sensitivity: 'Confidential',
    owner: 'YukthiX',
    scopeKey: 'payroll.reports.view',
    source: 'pay',
    minPeopleFromEvents: true,
    eventKinds: ['gross'],
    value: (_days, _heads, events) => {
      const g = of(events, 'gross');
      return g.length ? Math.round((g.reduce((t, r) => t + r.weight, 0) / g.length) * 100) / 100 : null;
    },
  },
  // Desk: three rows per ticket created in the period on the desks the viewer reports on: created, solved (when it is),
  // and responded (weight = hours to the first response, when there was one). Figures only.
  {
    key: 'desk.tickets_created',
    name: 'Tickets raised',
    domain: 'Helpdesk',
    definition: 'Tickets raised in the period on the desks you report on (merged tickets not counted).',
    formula: 'count(tickets created in the period)',
    unit: 'count',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'desk.report.view',
    source: 'desk',
    minPeopleFromEvents: true,
    eventKinds: ['created'],
    value: (_days, _heads, events) => of(events, 'created').length,
  },
  {
    key: 'desk.solved_rate',
    name: 'Tickets solved',
    domain: 'Helpdesk',
    definition: 'Of the tickets raised in the period, the share solved so far.',
    formula: 'tickets raised in the period and solved ÷ tickets raised in the period × 100',
    unit: 'percent',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'desk.report.view',
    source: 'desk',
    minPeopleFromEvents: true,
    eventKinds: ['created'],
    value: (_days, _heads, events) => share(of(events, 'solved').length, of(events, 'created').length),
  },
  {
    key: 'desk.first_response_hours',
    name: 'First response (hours)',
    domain: 'Helpdesk',
    definition: 'The average time from raising a ticket to the first reply, for tickets raised in the period that have one (clock hours).',
    formula: 'average(first response − created) in hours',
    unit: 'number',
    version: 1,
    sensitivity: 'Internal',
    owner: 'YukthiX',
    scopeKey: 'desk.report.view',
    source: 'desk',
    minPeopleFromEvents: true,
    eventKinds: ['responded'],
    value: (_days, _heads, events) => {
      const r = of(events, 'responded');
      return r.length ? round1(r.reduce((t, x) => t + x.weight, 0) / r.length) : null;
    },
  },
];

export const metricOf = (key: string) => STANDARD_METRICS.find((m) => m.key === key);
export const METRIC_KEYS = [...new Set(STANDARD_METRICS.map((m) => m.scopeKey))];

/** The month (YYYY-MM) a day falls in. */
const monthOf = (day: string) => day.slice(0, 7);

export interface Cell {
  /** Average month-end headcount of the group: its size for suppression. */
  size: number;
  value: number | null;
}
export type GroupCell = { id: string | null; hidden: false } & Cell;
export type HiddenCell = { id: string | null; hidden: true };

/** The distinct people behind a set of events. */
export const eventPeople = (events: readonly EventRow[]) => new Set(events.map((e) => e.emp)).size;
/** Part 5 security review MUST: a figure of events with fewer than `min` distinct people behind it shows no number. */
export const thinEvents = (m: Pick<MetricDef, 'minPeopleFromEvents' | 'eventKinds' | 'thinInputs'>, events: readonly EventRow[], min: number): boolean =>
  m.thinInputs
    ? m.thinInputs.some((d) => thinEvents(d, events, min))
    : Boolean(m.minPeopleFromEvents) && eventPeople(m.eventKinds ? events.filter((e) => m.eventKinds!.includes(e.kind ?? '')) : events) < min;

/** One figure over the period, or hidden when its people are fewer than the minimum. */
export function cell(m: MetricDef, days: readonly string[], heads: readonly HeadRow[], events: readonly EventRow[]): Cell {
  return { size: round1(avgHeads(days, heads)), value: m.value(days, heads, events) };
}

/**
 * The split: each group's figure, or hidden when its size is under `min` (and secondary suppression: while exactly one
 * group is hidden, the smallest shown group is hidden too, so the hidden one cannot be found from the total).
 */
export function splitCells(m: MetricDef, dim: string, days: readonly string[], heads: readonly HeadRow[], events: readonly EventRow[], min: number): (GroupCell | HiddenCell)[] {
  const ids = [...new Set([...heads.map((h) => h.dims[dim] ?? null), ...events.map((e) => e.dims[dim] ?? null)])];
  const all = ids.map((id) => ({ id, c: cell(m, days, heads.filter((h) => (h.dims[dim] ?? null) === id), events.filter((e) => (e.dims[dim] ?? null) === id)) }));
  const hide = new Set(all.filter((g) => g.c.size < min || thinEvents(m, events.filter((e) => (e.dims[dim] ?? null) === g.id), min)).map((g) => g.id));
  while (hide.size === 1) {
    const next = all.filter((g) => !hide.has(g.id)).sort((a, b) => a.c.size - b.c.size || (a.c.value ?? 0) - (b.c.value ?? 0))[0];
    if (!next) break;
    hide.add(next.id);
  }
  return all.map(({ id, c }) => (hide.has(id) ? { id, hidden: true as const } : { id, hidden: false as const, ...c }));
}

/**
 * Each month's figure over that month alone; a month whose people are under `min` shows none, nor one whose events have
 * fewer than `eventMin` people behind them (the company's minimum even when `min` is 0 for company-wide months).
 */
export function monthCells(m: MetricDef, days: readonly string[], heads: readonly HeadRow[], events: readonly EventRow[], min: number, eventMin: number = min): { month: string; value: number | null; hidden: boolean }[] {
  return days.map((day) => {
    const h = heads.filter((x) => x.day === day);
    const e = events.filter((x) => monthOf(x.day) === monthOf(day));
    if (h.length < min || thinEvents(m, e, eventMin)) return { month: monthOf(day), value: null, hidden: true };
    return { month: monthOf(day), value: m.value([day], h, e), hidden: false };
  });
}

/** Age bands from the date of birth on the period's last day (only after the field passes its gate). */
export function ageBand(dob: string | null, on: string): string | null {
  if (!dob) return null;
  const [y, mo, d] = on.split('-').map(Number) as [number, number, number];
  const [by, bm, bd] = dob.split('-').map(Number) as [number, number, number];
  const age = y - by - (mo < bm || (mo === bm && d < bd) ? 1 : 0);
  return age < 25 ? 'Under 25' : age < 35 ? '25–34' : age < 45 ? '35–44' : age < 55 ? '45–54' : '55 and over';
}
