import { DayRule } from './time-maths';

/**
 * Answers 3301 (1) / 3320 (1) and 3320 (4): what is due for one person's shift day, from the minutes since that day's
 * midnight (a night shift's end is past 1440). Reminders: N minutes after the start with no check-in (until the shift
 * ends), or after the end with no check-out; the manager a further M minutes later. Auto clock-out: H hours after the
 * end with no check-out. The caller sends each action once a shift.
 */
export type WatchAction = 'remind_in' | 'manager_in' | 'remind_out' | 'manager_out' | 'auto_out';

export interface WatchInput {
  nowMin: number;
  shift: Pick<DayRule, 'shiftStart' | 'shiftEnd'>;
  hasIn: boolean;
  hasOut: boolean;
  /** attendance.punch_reminder_minutes; null when off. */
  remindAfter: number | null;
  managerAfter: number;
  /** attendance.auto_clock_out_hours; null when off. */
  autoOutHours: number | null;
}

export function punchWatch(i: WatchInput): WatchAction[] {
  const start = i.shift.shiftStart;
  const end = i.shift.shiftEnd > start ? i.shift.shiftEnd : i.shift.shiftEnd + 1440;
  const out: WatchAction[] = [];
  if (!i.hasIn) {
    if (i.remindAfter !== null && i.nowMin < end) {
      if (i.nowMin >= start + i.remindAfter) out.push('remind_in');
      if (i.nowMin >= start + i.remindAfter + i.managerAfter) out.push('manager_in');
    }
    return out;
  }
  if (i.hasOut) return out;
  if (i.autoOutHours !== null && i.nowMin >= end + i.autoOutHours * 60) return ['auto_out'];
  if (i.remindAfter !== null) {
    if (i.nowMin >= end + i.remindAfter) out.push('remind_out');
    if (i.nowMin >= end + i.remindAfter + i.managerAfter) out.push('manager_out');
  }
  return out;
}

/** The shift's end as minutes since the day's midnight (past 1440 for a night shift). */
export const shiftEndMinute = (s: Pick<DayRule, 'shiftStart' | 'shiftEnd'>) => (s.shiftEnd > s.shiftStart ? s.shiftEnd : s.shiftEnd + 1440);

/**
 * Answer 3311 (1): the run of absent days that ends on the latest worked-out day, from the days in date order. Weekly
 * offs, holidays and days not started neither count nor break it; a day on leave, present, a fix, or an absent day with
 * leave or a fix waiting (`covered`) ends it. `lastPresentOn` is the day that ended it (null: none in the days given).
 */
export function absenceRun(days: readonly { on: string; status: string }[], covered: ReadonlySet<string>): { from: string; to: string; days: number; lastPresentOn: string | null } | null {
  let n = 0;
  let from = '';
  let to = '';
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i]!;
    if (['weekly_off', 'holiday', 'not_started'].includes(d.status)) continue;
    if (d.status === 'absent' && !covered.has(d.on)) {
      n++;
      from = d.on;
      to ||= d.on;
      continue;
    }
    return n ? { from, to, days: n, lastPresentOn: d.on } : null;
  }
  return n ? { from, to, days: n, lastPresentOn: null } : null;
}
