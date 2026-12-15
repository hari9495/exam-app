import { DateTime } from 'luxon';

/** Answer 3320 (2): one row of a person's unavailability, as stored. */
export interface Unavailable {
  id: string;
  weekday: number | null;
  onDate: string | null;
  validFrom: string;
  validTo: string | null;
  note: string | null;
}

/** The row that makes the person unavailable on a date (every week on its ISO weekday, or that one date), or null. */
export function unavailableOn(rows: readonly Unavailable[], on: string): Unavailable | null {
  const wd = DateTime.fromISO(on, { zone: 'utc' }).weekday;
  return rows.find((r) => r.validFrom <= on && (!r.validTo || r.validTo >= on) && (r.onDate ? r.onDate === on : r.weekday === wd)) ?? null;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** The words the roster and the person see. */
export const unavailableText = (r: Unavailable) => `Not available${r.weekday ? ` (every ${WEEKDAYS[r.weekday - 1]})` : ''}${r.note ? `: ${r.note}` : ''}`;
