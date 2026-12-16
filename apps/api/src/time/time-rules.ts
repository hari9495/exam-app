import { DateTime } from 'luxon';
import { DayRule, addDays, daysBetween, minutesInto, partsOf } from './time-maths';

// M02 batch 2 maths, pure and unit-tested: shift patterns (weekly and N-day cycles) and what a date resolves to
// (roster > pattern > location, Q1), the working day of a punch around a night shift, roster conflicts (overlap,
// minimum rest, YX-AT-07) and the women's night window (YX-AT-25), overtime (Q7, YX-AT-04) and comp-off, maternity
// eligibility (YX-LV-10) and what a day pays (§B6).

// ------------------------------------------------------------------------------------------ shifts and patterns

export interface ShiftTimes extends DayRule {
  shiftId: string | null;
  name: string;
  night: boolean;
}

/** Minutes a shift runs (an end before the start crosses midnight). */
export const shiftLength = (s: Pick<DayRule, 'shiftStart' | 'shiftEnd'>) => (s.shiftEnd > s.shiftStart ? s.shiftEnd - s.shiftStart : s.shiftEnd + 1440 - s.shiftStart);
export const crossesMidnight = (s: Pick<DayRule, 'shiftStart' | 'shiftEnd'>) => s.shiftEnd < s.shiftStart;

/**
 * The minutes a day on this shift is expected to work: its length less the fixed break when the break rule applies (Q3).
 * Flexi: its hours (overtime after, else the full day); split: both parts, the gap is not work (founder 2 Nov 2026).
 */
export function scheduledMinutes(s: DayRule): number {
  if (s.kind === 'flexi') return s.otAfterMinutes ?? s.fullDayMinutes;
  if (s.kind === 'split') return partsOf(s).reduce((n, [a, b]) => n + b - a, 0);
  const len = shiftLength(s);
  return len > s.breakAboveMinutes ? len - s.breakMinutes : len;
}

export interface PatternDef {
  kind: 'weekly' | 'cycle';
  /** Shift ids, null for a weekly off. Weekly: Monday … Sunday. Cycle: day 1 … N from the assignment's date. */
  cycle: (string | null)[];
}

/** The pattern's cell for a date: a weekly pattern by weekday, a cycle by days since `from` plus the crew offset. */
export function patternCell(p: PatternDef, from: string, offsetDays: number, on: string): string | null {
  if (p.kind === 'weekly') return p.cycle[DateTime.fromISO(on, { zone: 'utc' }).weekday - 1] ?? null;
  const n = p.cycle.length;
  const i = (((daysBetween(from, on) + offsetDays) % n) + n) % n;
  return p.cycle[i] ?? null;
}

export type DaySource = 'roster' | 'pattern' | 'location';
export interface Scheduled {
  /** The shift worked that day, or null on a weekly off. */
  shift: ShiftTimes | null;
  weeklyOff: boolean;
  source: DaySource;
}

/**
 * Q1 precedence for one date: a published roster entry (a shift or "off"), else the pattern in force, else the
 * location's default shift and weekly offs. A pattern cell or roster entry naming a shift with no version in force on
 * the date falls back to the location's shift.
 */
export function resolveDay(i: {
  roster: { shiftId: string | null; isOff: boolean } | null;
  pattern: string | null | undefined;
  location: { rule: ShiftTimes; weeklyOff: boolean };
  shiftOn: (shiftId: string) => ShiftTimes | null;
}): Scheduled {
  if (i.roster) return i.roster.isOff || !i.roster.shiftId ? { shift: null, weeklyOff: true, source: 'roster' } : { shift: i.shiftOn(i.roster.shiftId) ?? i.location.rule, weeklyOff: false, source: 'roster' };
  if (i.pattern !== undefined) return i.pattern === null ? { shift: null, weeklyOff: true, source: 'pattern' } : { shift: i.shiftOn(i.pattern) ?? i.location.rule, weeklyOff: false, source: 'pattern' };
  return i.location.weeklyOff ? { shift: null, weeklyOff: true, source: 'location' } : { shift: i.location.rule, weeklyOff: false, source: 'location' };
}

// ------------------------------------------------------------------------------------------ the night-shift day boundary

/**
 * The working day a punch belongs to (§B3 step 2, YX-AT-13: a night shift belongs to the day it started). A punch in
 * the morning goes to yesterday when yesterday's shift crossed midnight and the punch is within 6 hours of its end,
 * unless it is a check-in close to the start of today's own shift (from 3 hours before it).
 */
export function workOnForPunch(at: Date, zone: string, kind: 'in' | 'out', shiftOf: (on: string) => Pick<DayRule, 'shiftStart' | 'shiftEnd'> | null): string {
  const today = DateTime.fromJSDate(at, { zone }).toISODate()!;
  const minute = minutesInto(today, zone, at);
  const prev = shiftOf(addDays(today, -1));
  if (!prev || !crossesMidnight(prev) || minute >= prev.shiftEnd + 360) return today;
  const own = shiftOf(today);
  if (kind === 'in' && own && minute >= own.shiftStart - 180) return today;
  return addDays(today, -1);
}

// ------------------------------------------------------------------------------------------ roster conflicts

/** A shift on a date as an absolute minute range from the epoch day of `base` (for rest and overlap checks). */
function spanOf(base: string, on: string, s: Pick<DayRule, 'shiftStart' | 'shiftEnd'>): [number, number] {
  const start = daysBetween(base, on) * 1440 + s.shiftStart;
  return [start, start + shiftLength(s)];
}

export interface Conflict {
  on: string;
  kind: 'rest' | 'overlap' | 'leave' | 'holiday' | 'night' | 'unavailable';
  message: string;
}

const hoursText = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} m` : ''}`;

/**
 * YX-AT-07: overlap and minimum rest between consecutive shifts of one person, over a run of dates in order. Each
 * entry is the shift worked that date (null: off). Reported on the later date.
 */
export function restConflicts(days: { on: string; shift: Pick<DayRule, 'shiftStart' | 'shiftEnd'> | null }[], minRestMinutes: number): Conflict[] {
  const out: Conflict[] = [];
  if (!days.length) return out;
  const base = days[0].on;
  let last: { on: string; end: number } | null = null;
  for (const d of days) {
    if (!d.shift) continue;
    const [start, end] = spanOf(base, d.on, d.shift);
    if (last) {
      const gap = start - last.end;
      if (gap < 0) out.push({ on: d.on, kind: 'overlap', message: `Overlaps the shift of ${last.on}` });
      else if (gap < minRestMinutes) out.push({ on: d.on, kind: 'rest', message: `Only ${hoursText(gap)} rest after the shift before (at least ${hoursText(minRestMinutes)})` });
    }
    last = { on: d.on, end };
  }
  return out;
}

/** Does a shift overlap the legal night window (P07 IN.OSH, e.g. 19:00 to 06:00)? A split shift's gap is not work. */
export function overlapsNight(s: Pick<DayRule, 'shiftStart' | 'shiftEnd' | 'kind' | 'firstEnd' | 'secondStart'>, window: { start: number; end: number }): boolean {
  // The window as ranges over two days: [start, end + 1440) when it wraps midnight, shifted back a day too.
  const wins: [number, number][] = window.end <= window.start ? [[window.start - 1440, window.end], [window.start, window.end + 1440], [window.start + 1440, window.end + 2880]] : [[window.start, window.end], [window.start + 1440, window.end + 1440]];
  return partsOf(s).some(([a, b]) => wins.some(([x, y]) => a < y && x < b));
}

// ------------------------------------------------------------------------------------------ overtime (Q7)

export interface OtRule {
  minMinutes: number;
  roundMinutes: number;
  dailyCapMinutes: number | null;
}
export interface OtStatutory {
  dailyMaxWorkMinutes: number;
  quarterlyOtMinutes: number;
}
export type OtCategory = 'normal' | 'weekly_off' | 'holiday';

export interface OtResult {
  /** Minutes past the scheduled day (all minutes on a weekly off or holiday). */
  raw: number;
  /** After the minimum and rounding down (YX-AT-04: none below the minimum, never a few minutes past the end). */
  eligible: number;
  /** Within the company's daily cap and the P07 daily and quarterly limits. */
  payable: number;
  /** Over a cap: flagged, paid only with an HR override and a reason (Q7). */
  overCap: number;
}

export function overtimeFor(i: { category: OtCategory; workedMinutes: number; scheduledMinutes: number; rule: OtRule; statutory: OtStatutory; quarterUsedMinutes: number }): OtResult {
  const raw = Math.max(0, i.category === 'normal' ? i.workedMinutes - i.scheduledMinutes : i.workedMinutes);
  const unit = Math.max(1, i.rule.roundMinutes);
  const eligible = raw < i.rule.minMinutes || raw === 0 ? 0 : Math.floor(raw / unit) * unit;
  const lawDay = i.category === 'normal' ? Math.max(0, i.statutory.dailyMaxWorkMinutes - i.scheduledMinutes) : i.statutory.dailyMaxWorkMinutes;
  const quarterLeft = Math.max(0, i.statutory.quarterlyOtMinutes - i.quarterUsedMinutes);
  const payable = Math.min(eligible, lawDay, quarterLeft, i.rule.dailyCapMinutes ?? Infinity);
  return { raw, eligible, payable, overCap: eligible - payable };
}

/** Comp-off for approved OT settled as time off: a full day from `full` minutes, a half day from `half`. */
export const compOffDays = (minutes: number, half: number, full: number) => (minutes >= full ? 1 : minutes >= half ? 0.5 : 0);

/**
 * How approved OT is settled (founder decision 9 Oct 2026): where the Factories Act covers the person (the dated setting
 * attendance.factories_act says "covered" and P07 IN.FACTORIES counts their employment category as workers), OT is
 * always paid through the payroll feed, at least at the legal rate (P07, 2× ordinary wages, on the verify list); comp-off
 * is offered only where the Act does not apply. Elsewhere the company's rule decides.
 */
export function otSettlement(rule: { settle: 'pay' | 'comp_off'; rate: number }, factoriesAct: { covered: boolean; legalRate: number }): { settle: 'pay' | 'comp_off'; rate: number } {
  return factoriesAct.covered ? { settle: 'pay', rate: Math.max(rule.rate, factoriesAct.legalRate) } : { settle: rule.settle, rate: rule.rate };
}

/** The calendar quarter (Jan–Mar …) holding a date, for the P07 quarterly OT cap. */
export function quarterOf(on: string): { from: string; to: string } {
  const d = DateTime.fromISO(on, { zone: 'utc' });
  const start = DateTime.utc(d.year, Math.floor((d.month - 1) / 3) * 3 + 1, 1);
  return { from: start.toISODate()!, to: start.plus({ months: 3 }).minus({ days: 1 }).toISODate()! };
}

// ------------------------------------------------------------------------------------------ maternity (YX-LV-10)

export type MaternityCase = 'birth' | 'third_child' | 'adoption' | 'miscarriage' | 'tubectomy';
export interface MaternityValues {
  maternityWeeks: number;
  maternityWeeksThirdChild: number;
  beforeDeliveryWeeks: number;
  eligibilityDaysWorked: number;
  miscarriageWeeks?: number;
  tubectomyWeeks?: number;
}

/** The most days the case allows (P07 IN.LEAVE, never typed in). */
export function maternityLimit(v: MaternityValues, c: MaternityCase): number {
  const weeks = c === 'birth' ? v.maternityWeeks : c === 'third_child' || c === 'adoption' ? v.maternityWeeksThirdChild : c === 'miscarriage' ? (v.miscarriageWeeks ?? 6) : (v.tubectomyWeeks ?? 2);
  return weeks * 7;
}

/** The 12 months before the expected date, in which the days worked are counted (the Act's s.5(2)). */
export const eligibilityWindow = (expectedOn: string) => ({ from: DateTime.fromISO(expectedOn, { zone: 'utc' }).minus({ months: 12 }).toISODate()!, to: addDays(expectedOn, -1) });

/**
 * Days worked for maternity eligibility from the evaluated days: a day present or a half day counts as a day worked,
 * and so does a paid holiday (the Act counts holidays with wages and lay-off days as worked).
 */
export function daysWorked(statuses: readonly string[]): number {
  return statuses.filter((s) => s === 'present' || s === 'half_day' || s === 'holiday').length;
}

/** Plain reasons a maternity request is refused (empty when it may go ahead). */
export function maternityChecks(i: { values: MaternityValues; maternityCase: MaternityCase; expectedOn: string; from: string; to: string; worked: number }): string[] {
  const out: string[] = [];
  const total = daysBetween(i.from, i.to) + 1;
  const limit = maternityLimit(i.values, i.maternityCase);
  if (total > limit) out.push(`Maternity leave for this case is at most ${limit / 7} weeks (${limit} days) under the Maternity Benefit Act.`);
  if (i.maternityCase === 'birth' || i.maternityCase === 'third_child') {
    const before = daysBetween(i.from, i.expectedOn);
    if (before > i.values.beforeDeliveryWeeks * 7) out.push(`Maternity leave can start at most ${i.values.beforeDeliveryWeeks} weeks before the expected date of delivery.`);
  }
  if (i.worked < i.values.eligibilityDaysWorked) out.push(`Maternity leave needs at least ${i.values.eligibilityDaysWorked} days worked in the 12 months before the expected date. Our records show ${i.worked}. Ask HR if days are missing.`);
  return out;
}

// ------------------------------------------------------------------------------------------ what a day pays (§B6)

/**
 * One evaluated day as paid and loss-of-pay days. A half on leave counts by the leave type (paid or not); a worked
 * half pays half; holidays and weekly offs pay; an absent or unresolved day is loss of pay.
 */
export function payOfDay(d: { status: string; leavePart: 'full' | 'first' | 'second' | null; leavePaid: boolean | null }): { paid: number; lop: number } {
  const leaveHalf = d.leavePart && d.leavePart !== 'full' ? (d.leavePaid ? { paid: 0.5, lop: 0 } : { paid: 0, lop: 0.5 }) : null;
  switch (d.status) {
    case 'leave':
      return d.leavePaid === false ? { paid: 0, lop: 1 } : { paid: 1, lop: 0 };
    case 'holiday':
    case 'weekly_off':
      return { paid: 1, lop: 0 };
    case 'present':
      return leaveHalf ? { paid: 0.5 + leaveHalf.paid, lop: leaveHalf.lop } : { paid: 1, lop: 0 };
    case 'half_day':
      return { paid: 0.5, lop: 0.5 };
    case 'not_started':
      return { paid: 0, lop: 0 };
    default:
      return leaveHalf ? { paid: leaveHalf.paid, lop: 0.5 + leaveHalf.lop } : { paid: 0, lop: 1 };
  }
}

/** The Monday of a date's week. */
export const mondayOf = (on: string) => addDays(on, 1 - DateTime.fromISO(on, { zone: 'utc' }).weekday);

// ------------------------------------------------------------------------------------------ time ops (29 Oct 2026)

/**
 * Late marks over the company's free number cost unpaid days (settings attendance.late_marks_free and
 * attendance.late_mark_penalty, default 3 free and 0 days: no deduction unless the company turns it on).
 */
export const lateMarkDays = (marks: number, free: number, perMark: number) => Math.max(0, marks - free) * perMark;

/**
 * Answers 3251 / 3252: days of a late penalty or of absence taken from leave before pay, casual or earned leave first
 * (leave.deduct_order), in half days, never below zero; what is left stays loss of pay.
 */
export function takeFromLeave(need: number, balances: readonly { id: string; kind: string; balance: number }[], order: 'casual_first' | 'earned_first'): { id: string; days: number }[] {
  const kinds = order === 'earned_first' ? ['earned', 'casual'] : ['casual', 'earned'];
  const out: { id: string; days: number }[] = [];
  let left = Math.floor(need * 2) / 2;
  for (const k of kinds)
    for (const b of balances.filter((x) => x.kind === k)) {
      const days = Math.min(left, Math.floor(Math.max(0, b.balance) * 2) / 2);
      if (days > 0) out.push({ id: b.id, days });
      left -= days;
    }
  return out;
}

export type IndustrialKind = 'strike' | 'lockout' | 'layoff';
export type Legality = 'legal' | 'illegal' | 'undetermined';

/**
 * How a day of industrial action is paid (TIM-37; Industrial Disputes Act 1947 and Payment of Wages Act 1936, P07 verify
 * list). A strike is unpaid whether legal or not (no work, no pay; a tribunal may later award wages, which is a
 * correction). A legal lockout is unpaid; an illegal one pays full wages. A legal lay-off is unpaid in attendance and paid
 * as lay-off compensation (s.25C: 50 % of basic pay and dearness allowance) by payroll; an illegal one pays full wages.
 * Undetermined: neither paid nor unpaid yet, the day is held until HR sets the legality.
 */
export function industrialPay(kind: IndustrialKind, legality: Legality): { paid: number; lop: number; layoff: number; held: number } {
  if (legality === 'undetermined') return { paid: 0, lop: 0, layoff: 0, held: 1 };
  if (kind === 'strike') return { paid: 0, lop: 1, layoff: 0, held: 0 };
  if (legality === 'illegal') return { paid: 1, lop: 0, layoff: 0, held: 0 };
  return kind === 'layoff' ? { paid: 0, lop: 1, layoff: 1, held: 0 } : { paid: 0, lop: 1, layoff: 0, held: 0 };
}

/**
 * A day of presence signals (TIM-36): the first and last time the person was active, and the active minutes (from each
 * "active" signal to the next signal of any state). Null when there was no activity.
 */
export function presenceDay(signals: readonly { at: Date; state: 'active' | 'idle' | 'offline' }[]): { first: Date; last: Date; activeMinutes: number } | null {
  const s = [...signals].sort((a, b) => a.at.getTime() - b.at.getTime());
  let first: Date | null = null;
  let last: Date | null = null;
  let active = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i].state !== 'active') continue;
    first ??= s[i].at;
    const end = s[i + 1]?.at ?? s[i].at;
    last = end;
    active += end.getTime() - s[i].at.getTime();
  }
  return first && last ? { first, last, activeMinutes: Math.floor(active / 60_000) } : null;
}

/**
 * Batch A A9 (answer 2312): where a punch was made, worked out once at punch time from the existing checks. On an office
 * network or inside an office geofence, or at a kiosk or biometric device: office. Location recorded outside every office
 * (a work-from-home day, or field staff): remote. Nothing restricts the place, or the punch was refused: unknown.
 */
export type WorkPlace = 'office' | 'remote' | 'unknown';
export type DayPlaceRule = 'office_wins' | 'remote_wins' | 'first_punch' | 'last_punch' | 'most_hours' | 'office_hours';
/** A punch with its place and time, for the rules that weigh hours (answer 3299 (e)). */
export interface PlacedPunch { place: WorkPlace; at: Date; kind: string }

export function placeOf(p: { source: string; verdict: string; accepted: boolean }): WorkPlace {
  if (!p.accepted) return 'unknown';
  if (p.verdict === 'inside' || p.verdict === 'network' || p.source === 'biometric' || p.source === 'kiosk') return 'office';
  if (p.verdict === 'field') return 'remote';
  return 'unknown';
}

/** Answer 3299 (e): minutes worked in the office and remotely, each check-in paired with the next check-out. */
export function placeMinutes(punches: readonly PlacedPunch[]): { office: number; remote: number } {
  const out = { office: 0, remote: 0 };
  let open: PlacedPunch | null = null;
  for (const p of punches) {
    if (p.kind === 'in') open = p;
    else if (p.kind === 'out' && open) {
      if (open.place !== 'unknown') out[open.place] += Math.max(0, Math.round((p.at.getTime() - open.at.getTime()) / 60_000));
      open = null;
    }
  }
  return out;
}

/**
 * A day's place from its accepted punches in time order, by the company's rule (attendance.day_place_rule). Answer
 * 3299 (e) adds the last punch, the most hours, and office when its hours reach `officeHours`; those two need the punch
 * times (`punches`), else they fall back to office wins.
 */
export function dayPlace(places: readonly WorkPlace[], rule: DayPlaceRule, opts: { punches?: readonly PlacedPunch[]; officeHours?: number } = {}): WorkPlace {
  const known = places.filter((x) => x !== 'unknown');
  if (!known.length) return 'unknown';
  if (rule === 'first_punch') return known[0]!;
  if (rule === 'last_punch') return known[known.length - 1]!;
  if ((rule === 'most_hours' || rule === 'office_hours') && opts.punches && known.includes('office') && known.includes('remote')) {
    const m = placeMinutes(opts.punches);
    if (rule === 'most_hours') return m.office >= m.remote ? 'office' : 'remote';
    return m.office >= (opts.officeHours ?? 4) * 60 ? 'office' : 'remote';
  }
  if (rule === 'most_hours' || rule === 'office_hours') return known.includes('office') ? 'office' : known[0]!;
  const wins = rule === 'office_wins' ? 'office' : 'remote';
  return known.includes(wins) ? wins : known[0]!;
}

/** Batch C item 15: a team calendar dot. Leave, holidays and weekly offs already show as chips and shading; no dot. */
export type TeamDot = 'present' | 'late' | 'remote' | 'half_day' | 'absent' | 'missing';
export function teamDot(status: string, lateMinutes: number | null, place: WorkPlace): TeamDot | null {
  if (status === 'absent') return 'absent';
  if (status === 'missing_in' || status === 'missing_out') return 'missing';
  if (status === 'half_day') return 'half_day';
  if (status !== 'present') return null;
  if ((lateMinutes ?? 0) > 0) return 'late';
  return place === 'remote' ? 'remote' : 'present';
}

/**
 * Batch C item 16 (answer 2507): which short-hours band a worked day falls in. Only a day short of the shift's full day
 * counts; bands are hours (default 4, 6, 8): 'b1' under the first, 'b2' up to the second, 'b3' up to the third.
 */
export function shortBand(worked: number, fullDay: number, bands: readonly [number, number, number]): 'b1' | 'b2' | 'b3' | null {
  if (worked >= fullDay) return null;
  if (worked < bands[0] * 60) return 'b1';
  if (worked < bands[1] * 60) return 'b2';
  if (worked < bands[2] * 60) return 'b3';
  return null;
}

/**
 * Batch C item 16 (answer 2508): a day's breaks from its accepted punches, in time order: each break start to its end,
 * and each clock-out followed by clocking in again (clock-in-again). The last clock-out of the day is not a break.
 */
export function dayBreaks(punches: readonly { at: Date; kind: string }[]): { count: number; minutes: number } {
  let count = 0;
  let minutes = 0;
  let from: Date | null = null;
  for (const p of punches) {
    if (p.kind === 'break_start' || p.kind === 'out') from = p.at;
    else if ((p.kind === 'break_end' || p.kind === 'in') && from) {
      count++;
      minutes += Math.max(0, Math.round((p.at.getTime() - from.getTime()) / 60_000));
      from = null;
    }
  }
  return { count, minutes };
}

/** Answer 2508: frequent breaks is more breaks than the company's number, or breaks adding up to its minutes or more. */
export const frequentBreaks = (b: { count: number; minutes: number }, limit: { count: number; minutes: number }) => b.count > limit.count || b.minutes >= limit.minutes;

/**
 * Answer 3299 (b) / (c): a one-day request as a quarter day or in hours. null: a whole or half day as usual; a string:
 * why it is refused; else the share of the day. Paid types only (checked at save), so pay does not change.
 */
export function partDay(rules: { quarterDays?: boolean; inHours?: boolean; hoursPerDay?: number }, name: string, dto: { dayPortion?: number; hours?: number }, days: readonly { portion: number }[], fromHalf: string, toHalf: string): string | { portion: number } | null {
  if (dto.dayPortion === undefined && dto.hours === undefined) return null;
  if (dto.dayPortion !== undefined && dto.hours !== undefined) return 'Give hours or a part of the day, not both.';
  if (dto.hours !== undefined && !rules.inHours) return `${name} is taken in days, not hours.`;
  if (dto.dayPortion !== undefined && !rules.quarterDays) return `${name} is not taken in quarter days.`;
  if (days.length !== 1 || days[0].portion !== 1 || fromHalf !== 'full' || toHalf !== 'full') return 'A part of a day is for one full working day.';
  if (dto.hours === undefined) return { portion: dto.dayPortion! };
  const per = rules.hoursPerDay ?? 8;
  if ((dto.hours * 2) % 1 !== 0 || dto.hours < 0.5 || dto.hours >= per) return `Give 0.5 to ${per - 0.5} hours, in half hours. A whole day is ${per} hours.`;
  return { portion: Math.round((dto.hours / per) * 100) / 100 };
}

/**
 * Answer 3299 (a): the Bradford absence score, spells x spells x days, from the absence dates (ISO, any order).
 * shortcut: a spell is a run of calendar-consecutive dates, so Friday and the next Monday are two spells; join runs over
 * weekly offs and holidays if HR finds the score too harsh.
 */
export function bradfordScore(dates: readonly string[]): { spells: number; days: number; score: number } {
  const all = [...new Set(dates)].sort();
  let spells = 0;
  all.forEach((d, i) => {
    if (i === 0 || new Date(`${all[i - 1]}T00:00:00Z`).getTime() + 86_400_000 !== new Date(`${d}T00:00:00Z`).getTime()) spells++;
  });
  return { spells, days: all.length, score: spells * spells * all.length };
}

/**
 * Answer 3233 / A3: under the OSH Code 2020 s.32(1)(vii) a worker covered by it may cash in earned leave at the end of the
 * calendar year, even when the company does not open a window: December, for earned leave only.
 */
export const encashByLaw = (law: string, covered: boolean, month: number): boolean => law === 'osh' && covered && month === 12;

/**
 * Answer 3299 (f): minutes of worked spans (check-in to check-out) inside the location's late-night window, e.g.
 * '22-06' = 22:00 to 06:00 India time. A span may cross midnight; windows ending and starting around `on` both count.
 */
export function nightMinutes(spans: readonly { from: Date; to: Date }[], window: string, on: string): number {
  const m = /^(\d{2})-(\d{2})$/.exec(window);
  if (!m) return 0;
  const [startH, endH] = [Number(m[1]), Number(m[2])];
  const ist = (day: string, h: number) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00+05:30`).getTime();
  const shift = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const windows = [-1, 0].map((k) => [ist(shift(on, k), startH), ist(shift(on, k + 1), endH)] as const);
  let total = 0;
  for (const s of spans) for (const [a, b] of windows) total += Math.max(0, Math.min(s.to.getTime(), b) - Math.max(s.from.getTime(), a));
  return Math.round(total / 60_000);
}

/** Check-in / check-out pairs from a day's punches in time order (a check-in with no check-out makes no span). */
export function workSpans(punches: readonly { kind: string; at: Date }[]): { from: Date; to: Date }[] {
  const out: { from: Date; to: Date }[] = [];
  let open: Date | null = null;
  for (const p of punches) {
    if (p.kind === 'in') open = p.at;
    else if (p.kind === 'out' && open) {
      out.push({ from: open, to: p.at });
      open = null;
    }
  }
  return out;
}
