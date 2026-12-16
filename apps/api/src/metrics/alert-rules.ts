// Answers 3316 (1) and 3317 (4): the pure parts of metric alerts (when a rule is next checked, which months it reads,
// and whether a figure fires it). The figure itself always comes from the metric layer, per subscriber.

export const ALERT_DAYS = ['daily', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type AlertDay = (typeof ALERT_DAYS)[number];
export const ALERT_PERIODS = ['last_1', 'last_3'] as const;
export type AlertPeriod = (typeof ALERT_PERIODS)[number];
export const ALERT_OPERATORS = ['above', 'below'] as const;
export type AlertOperator = (typeof ALERT_OPERATORS)[number];
/** At most this many rules per company, and subscribers per rule. */
export const ALERT_LIMITS = { rules: 50, subscribers: 200 } as const;

const IST = 5.5 * 3_600_000;
const DOW: Record<Exclude<AlertDay, 'daily'>, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const istDay = (t: Date) => new Date(t.getTime() + IST).toISOString().slice(0, 10);
const step = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The next check strictly after `from`: `hour`:00 India time, every day or on the chosen weekday. */
export function nextCheckAt(day: AlertDay, hour: number, from: Date): Date {
  const at = (d: string) => new Date(Date.parse(`${d}T${String(hour).padStart(2, '0')}:00:00+05:30`));
  let d = istDay(from);
  if (at(d) <= from) d = step(d, 1);
  if (day !== 'daily') while (new Date(`${d}T00:00:00Z`).getUTCDay() !== DOW[day]) d = step(d, 1);
  return at(d);
}

/** The months a rule reads on a check day (India time): last month, or the last three full months. */
export function alertMonths(period: AlertPeriod, on: Date): { from: string; to: string } {
  const [y, m] = istDay(on).split('-').map(Number) as [number, number];
  const back = (n: number) => {
    const t = y * 12 + (m - 1) - n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  };
  return { from: back(period === 'last_3' ? 3 : 1), to: back(1) };
}

/**
 * Whether a shown figure fires the rule. A hidden figure (null: fewer than the minimum, or not visible to this person)
 * never fires. With "only if it changed", a figure equal to the last one checked does not fire again.
 */
export function fires(rule: { operator: AlertOperator; threshold: number; onlyIfChanged: boolean }, value: number | null, last: number | null): boolean {
  if (value == null) return false;
  if (rule.onlyIfChanged && last != null && value === last) return false;
  return rule.operator === 'above' ? value > rule.threshold : value < rule.threshold;
}
