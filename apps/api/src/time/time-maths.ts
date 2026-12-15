import { DateTime } from 'luxon';
import ipaddr from 'ipaddr.js';

// M02 time and leave maths, pure and unit-tested: day counting (holidays, weekly offs, sandwich, half days), accruals
// (pro-rata, rounding, the year-end true-up), year end, statutory floors, check-in verdicts (geofence, allowed
// networks) and the day engine. Dates are ISO calendar dates (yyyy-mm-dd); instants are Dates; local wall-clock maths
// goes through luxon in the location's time zone.

export type Half = 'full' | 'first' | 'second';
export type FromHalf = 'full' | 'second';
export type ToHalf = 'full' | 'first';

const day = (iso: string) => DateTime.fromISO(iso, { zone: 'utc' });
export const addDays = (iso: string, n: number) => day(iso).plus({ days: n }).toISODate()!;
export const daysBetween = (a: string, b: string) => Math.round(day(b).diff(day(a), 'days').days);
export function* eachDay(from: string, to: string): Generator<string> {
  for (let d = from; d <= to; d = addDays(d, 1)) yield d;
}

// ------------------------------------------------------------------------------------------ weekly offs and holidays

/** Q1 location default: an ISO weekday (1 = Monday), optionally only its nth occurrences in the month (2nd and 4th Saturday). */
export interface WeeklyOffRule {
  weekday: number;
  nth?: number[];
}

export function isWeeklyOff(iso: string, rules: readonly WeeklyOffRule[]): boolean {
  const d = day(iso);
  const nth = Math.ceil(d.day / 7);
  return rules.some((r) => r.weekday === d.weekday && (!r.nth?.length || r.nth.includes(nth)));
}

/** A holiday on a date; a half day keeps `openHalf` of the working day (the calendar's working half). */
export interface HolidayOn {
  name: string;
  halfDay: boolean;
  openHalf: 'first' | 'second';
}

// ------------------------------------------------------------------------------------------ counting leave days

/**
 * L3 sandwich per leave type: none, sandwich (a non-working day counts only between two leave days of the request)
 * or always (every non-working day inside the range counts); on weekly offs, holidays or both; with
 * `sandwichHalfDays` false a half-day leave next to the gap does not make it count.
 */
export interface CountRules {
  sandwich: 'none' | 'sandwich' | 'always';
  sandwichOn: 'weekly_offs' | 'holidays' | 'both';
  sandwichHalfDays: boolean;
  /** Answer 3253: the sandwich rule applies only to a request of more than this many leave days (null: always). */
  sandwichAboveDays?: number | null;
}

export interface CountedDay {
  on: string;
  part: Half;
  /** 0, 0.5 or 1; answer 3299: 0.25, 0.75 or a share of a day in hours for one-day requests. */
  portion: number;
  countedAs: 'leave' | 'sandwich' | 'holiday' | 'weekly_off';
}

export interface CountInput {
  from: string;
  to: string;
  fromHalf: FromHalf;
  toHalf: ToHalf;
  holidays: ReadonlyMap<string, HolidayOn>;
  weeklyOff: (iso: string) => boolean;
  rules: CountRules;
}

// ponytail: one request at a time; a sandwich across two requests (Fri, then Mon) is not joined up.
export function countLeaveDays(i: CountInput): { days: CountedDay[]; total: number } {
  if (i.to < i.from) return { days: [], total: 0 };
  const days: CountedDay[] = [];
  for (const on of eachDay(i.from, i.to)) {
    let part: Half = 'full';
    if (on === i.from && i.fromHalf === 'second') part = 'second';
    if (on === i.to && i.toHalf === 'first') part = part === 'second' ? 'full' : 'first';
    const hol = i.holidays.get(on);
    if (i.weeklyOff(on)) {
      days.push({ on, part, portion: 0, countedAs: 'weekly_off' });
    } else if (hol && !hol.halfDay) {
      days.push({ on, part, portion: 0, countedAs: 'holiday' });
    } else if (hol) {
      // A half-day holiday: only its working half can be leave.
      const working = part === 'full' || part === hol.openHalf;
      days.push({ on, part: working ? hol.openHalf : part, portion: working ? 0.5 : 0, countedAs: working ? 'leave' : 'holiday' });
    } else {
      days.push({ on, part, portion: part === 'full' ? 1 : 0.5, countedAs: 'leave' });
    }
  }
  const applies = (d: CountedDay) =>
    d.portion === 0 && ((d.countedAs === 'weekly_off' && i.rules.sandwichOn !== 'holidays') || (d.countedAs === 'holiday' && i.rules.sandwichOn !== 'weekly_offs'));
  const bound = (d: CountedDay | undefined) => Boolean(d && d.portion > 0 && (i.rules.sandwichHalfDays || d.portion === 1));
  const leaveDays = days.reduce((s, d) => s + d.portion, 0);
  if (i.rules.sandwich !== 'none' && !(i.rules.sandwichAboveDays && leaveDays <= i.rules.sandwichAboveDays)) {
    for (let k = 0; k < days.length; k++) {
      if (!applies(days[k])) continue;
      let ok = i.rules.sandwich === 'always';
      if (!ok) {
        let a = k - 1;
        while (a >= 0 && days[a].portion === 0) a--;
        let b = k + 1;
        while (b < days.length && days[b].portion === 0) b++;
        ok = bound(days[a]) && bound(days[b]);
      }
      if (ok) days[k] = { ...days[k], part: 'full', portion: 1, countedAs: 'sandwich' };
    }
  }
  return { days, total: days.reduce((s, d) => s + d.portion, 0) };
}

// ------------------------------------------------------------------------------------------ leave year, rounding, accruals

/** L1: the leave year that holds `iso`, starting in month `startMonth` (1 = calendar year, 4 = financial year). */
export function leaveYearOf(iso: string, startMonth: number): { start: string; end: string } {
  const d = day(iso);
  const y = d.month >= startMonth ? d.year : d.year - 1;
  const start = DateTime.utc(y, startMonth, 1);
  return { start: start.toISODate()!, end: start.plus({ years: 1 }).minus({ days: 1 }).toISODate()! };
}

/** L4: rounding to none (2 decimals) / 0.25 / 0.5 / 1, halfway rounds up. */
export function roundTo(x: number, unit: number): number {
  const u = unit > 0 ? unit : 0.01;
  return Math.round(Math.floor(x / u + 0.5 + 1e-9) * u * 100) / 100;
}

/** Answer 3255: quarterly and half-yearly credits (Maharashtra credits casual leave quarterly). */
export type Frequency = 'yearly' | 'monthly' | 'quarterly' | 'half_yearly';
const STEP_MONTHS: Record<Exclude<Frequency, 'yearly'>, number> = { monthly: 1, quarterly: 3, half_yearly: 6 };

export interface AccrualLine {
  annualDays: number;
  frequency: Frequency;
  proRata: boolean;
  rounding: number;
  /** Answer 2755: service bands (years from joining, ascending); a band changes the yearly days and the ceiling only. */
  bands?: readonly ServiceBand[];
}

export interface ServiceBand {
  fromYears: number;
  annualDays: number;
  /** The ceiling in this band (absent: the line's own). */
  maxBalance?: number | null;
}

/** Whole years of service on `on`, counted from the joining date. */
export function serviceYears(joinedOn: string, on: string): number {
  if (on < joinedOn) return 0;
  return Math.floor(day(on).diff(day(joinedOn), 'years').years + 1e-9);
}

/**
 * Answer 2755: the band in force for a credit dated `on` (null: the line's own days). A credit is in a band once the
 * anniversary has passed, so a new band applies from the next credit after it.
 */
export function bandOn(bands: readonly ServiceBand[] | undefined, joinedOn: string, on: string): ServiceBand | null {
  if (!bands?.length) return null;
  const years = serviceYears(joinedOn, on);
  return [...bands].reverse().find((b) => years >= b.fromYears) ?? null;
}

export interface AccrualDue {
  periodKey: string;
  on: string;
  days: number;
}

/**
 * The credits due for one leave year up to `upTo` (YX-LV-02). Monthly credits are the rounded steps of the exact
 * cumulative entitlement, and the last month of the year trues up to the exact entitlement (L4). A joiner gets the
 * employed share of the joining month (pro-rata); nothing before joining or after leaving.
 */
/** Answer 2342 (Oracle O11): credits dated before the person is N months in are dropped (forfeited, not paid later). */
export function afterWait<T extends { on: string }>(dues: T[], joinedOn: string, waitMonths: number): T[] {
  if (!waitMonths) return dues;
  const from = day(joinedOn).plus({ months: waitMonths }).toISODate()!;
  return dues.filter((d) => d.on >= from);
}

/**
 * Answer 2342 (Oracle O10): the lapse lines that keep a balance at its ceiling as new credits come in, in date order. A
 * credit lapses only its own days over the ceiling (a balance already above it, e.g. carried in, is never cut here).
 */
export function ceilingLapses(dues: readonly AccrualDue[], balance: number, ceiling: number | null | undefined | ((on: string) => number | null | undefined)): AccrualDue[] {
  const maxOn = typeof ceiling === 'function' ? ceiling : () => ceiling;
  const out: AccrualDue[] = [];
  let run = balance;
  for (const d of [...dues].sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))) {
    run = Math.round((run + d.days) * 100) / 100;
    // Answer 2755: the ceiling of the band the credit falls in.
    const max = maxOn(d.on);
    if (max === null || max === undefined) continue;
    const over = Math.min(d.days, Math.round((run - max) * 100) / 100);
    if (over > 0) {
      out.push({ periodKey: `ceiling:${d.periodKey}`, on: d.on, days: -over });
      run = Math.round((run - over) * 100) / 100;
    }
  }
  return out;
}

export function accrualsDue(line: AccrualLine, o: { yearStart: string; joinedOn: string; exitedOn?: string | null; upTo: string; /** TIM-25: long absences that earn no leave (monthly credits only). */ notEarning?: readonly { from: string; to: string }[]; /** TIM-29: a short year ends early (a leave-year change); its yearly credit is for its months only. */ yearEnd?: string; /** Answer 3256: a joiner after this day of the month gets no credit for that month (null: day by day). */ joinerCutoffDay?: number | null }): AccrualDue[] {
  if (line.annualDays <= 0 && !line.bands?.some((b) => b.annualDays > 0)) return [];
  const start = day(o.yearStart);
  const yearEnd = o.yearEnd ?? start.plus({ years: 1 }).minus({ days: 1 }).toISODate()!;
  let scale = 1;
  if (o.yearEnd) {
    const months = (day(yearEnd).year - start.year) * 12 + day(yearEnd).month - start.month + 1;
    if (months < 12 && line.frequency === 'yearly') scale = months / 12;
  }
  // Answer 2755: the yearly days of the band the credit dated `on` falls in.
  const annualOn = (on: string) => (bandOn(line.bands, o.joinedOn, on)?.annualDays ?? line.annualDays) * scale;
  const last = o.exitedOn && o.exitedOn < yearEnd ? o.exitedOn : yearEnd;
  if (o.joinedOn > last) return [];
  const share = (from: string, to: string) => {
    const a = from < o.joinedOn ? o.joinedOn : from;
    const b = to > last ? last : to;
    if (b < a) return 0;
    // Days of a long absence that earns no leave come off the month's share.
    const away = (o.notEarning ?? []).reduce((n, x) => { const p = x.from < a ? a : x.from; const q = x.to > b ? b : x.to; return q < p ? n : n + daysBetween(p, q) + 1; }, 0);
    const kept = daysBetween(a, b) + 1 - away;
    // Answer 3256: whole months from the joining month (or the next one, after the cut-off day) instead of days.
    if (o.joinerCutoffDay && line.proRata && !away && line.frequency !== 'yearly' && o.joinedOn > from && o.joinedOn <= to) {
      const j = day(o.joinedOn);
      const first = j.day > o.joinerCutoffDay ? j.plus({ months: 1 }).startOf('month') : j.startOf('month');
      const months = (day(to).year - first.year) * 12 + day(to).month - first.month + 1;
      const all = (day(to).year - day(from).year) * 12 + day(to).month - day(from).month + 1;
      return Math.max(0, months) / all;
    }
    return line.proRata || away ? kept / (daysBetween(from, to) + 1) : 1;
  };
  if (line.frequency === 'yearly') {
    const on = o.yearStart < o.joinedOn ? o.joinedOn : o.yearStart;
    if (on > o.upTo) return [];
    const days = roundTo(annualOn(on) * share(o.yearStart, yearEnd), line.rounding);
    return days > 0 ? [{ periodKey: `accrual:${o.yearStart}`, on, days }] : [];
  }
  const out: AccrualDue[] = [];
  let exact = 0;
  let given = 0;
  const step = STEP_MONTHS[line.frequency];
  const periods = 12 / step;
  for (let m = 0; m < periods; m++) {
    const from = start.plus({ months: m * step });
    const to = from.plus({ months: step }).minus({ days: 1 }).toISODate()!;
    const f = from.toISODate()!;
    const s = share(f, to);
    if (s === 0) continue;
    const on = f < o.joinedOn ? o.joinedOn : f;
    exact += (annualOn(on) / periods) * s;
    const final = m === periods - 1 || to >= last;
    const target = final ? Math.round(exact * 100) / 100 : roundTo(exact, line.rounding);
    if (on > o.upTo) break;
    const days = Math.round((target - given) * 100) / 100;
    given = target;
    if (days !== 0) out.push({ periodKey: `accrual:${f.slice(0, 7)}`, on, days });
    if (final) break;
  }
  return out;
}

/** Year end for one balance (YX-LV-07): carry up to the cap, the rest lapses. A negative balance carries as it is. */
export function yearEndSplit(balance: number, carryCap: number | null): { carry: number; lapse: number } {
  if (balance <= 0 || carryCap === null || balance <= carryCap) return { carry: balance, lapse: 0 };
  return { carry: carryCap, lapse: Math.round((balance - carryCap) * 100) / 100 };
}

/** A P07 floor: the least days a year for a group of leave kinds (TN: casual and sick together, 12). */
export interface Floor {
  kinds: string[];
  days: number;
}

/**
 * The statutory floor applied to a policy's lines (P07, YX-STAT-01): a company may give more, never less. A group's
 * shortfall is added to its first kind the policy has. Returns the annual days per line and what was raised.
 */
export function applyFloors<T extends { kind: string; annualDays: number }>(lines: readonly T[], floors: readonly Floor[]): { annual: number[]; raised: { kinds: string[]; from: number; to: number }[] } {
  const annual = lines.map((l) => l.annualDays);
  const raised: { kinds: string[]; from: number; to: number }[] = [];
  for (const f of floors) {
    const idx = lines.map((l, i) => (f.kinds.includes(l.kind) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) continue;
    const sum = idx.reduce((s, i) => s + annual[i], 0);
    if (sum < f.days) {
      annual[idx[0]] += f.days - sum;
      raised.push({ kinds: f.kinds, from: sum, to: f.days });
    }
  }
  return { annual, raised };
}

// ------------------------------------------------------------------------------------------ check-in

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function ipInRanges(ip: string | null | undefined, ranges: readonly string[]): boolean {
  if (!ip || !ranges.length) return false;
  try {
    const addr = ipaddr.process(ip);
    return ranges.some((r) => {
      const [net, bits] = ipaddr.parseCIDR(r);
      return addr.kind() === net.kind() && (addr as ipaddr.IPv4).match(net as ipaddr.IPv4, bits);
    });
  } catch {
    return false;
  }
}

export interface Fence {
  locationId: string;
  name: string;
  /** TIM-31 Multi: the point's own name when the location has more than one point. */
  point?: string;
  lat: number | null;
  lng: number | null;
  radiusM: number | null;
  ipRanges: readonly string[];
  /** Answer 2477: the office Wi-Fi names (SSIDs) of the location. */
  wifiNames?: readonly string[];
}

export interface GeoPoint {
  name: string;
  lat: number;
  lng: number;
  radiusM: number;
}

/**
 * TIM-31 Multi: a location's check-in points. `geo_points` when set; else the single point in geo_lat / geo_lng /
 * geo_radius_m (locations saved before the points, or written straight to those columns).
 */
export function geoPointsOf(l: { name: string; geoPoints?: unknown; geoLat: unknown; geoLng: unknown; geoRadiusM: number | null }): GeoPoint[] {
  const list = Array.isArray(l.geoPoints) ? (l.geoPoints as Partial<GeoPoint>[]) : [];
  const points = list.filter((p) => typeof p?.lat === 'number' && typeof p.lng === 'number' && typeof p.radiusM === 'number' && p.radiusM > 0).map((p) => ({ name: String(p.name ?? l.name), lat: p.lat!, lng: p.lng!, radiusM: p.radiusM! }));
  if (points.length) return points;
  return l.geoLat !== null && l.geoLng !== null && l.geoRadiusM ? [{ name: l.name, lat: Number(l.geoLat), lng: Number(l.geoLng), radiusM: l.geoRadiusM }] : [];
}

/** One fence per point (a punch inside any of them is inside); a location with no point still carries its networks. */
export function fencesOf(l: { id: string; name: string; geoPoints?: unknown; geoLat: unknown; geoLng: unknown; geoRadiusM: number | null; ipRanges: string[]; wifiNames?: string[] }): Fence[] {
  const points = geoPointsOf(l);
  const wifi = l.wifiNames?.length ? { wifiNames: l.wifiNames } : {};
  if (!points.length) return [{ locationId: l.id, name: l.name, lat: null, lng: null, radiusM: null, ipRanges: l.ipRanges, ...wifi }];
  return points.map((p) => ({ locationId: l.id, name: l.name, ...(points.length > 1 ? { point: p.name } : {}), lat: p.lat, lng: p.lng, radiusM: p.radiusM, ipRanges: l.ipRanges, ...wifi }));
}

export interface CheckInVerdict {
  accepted: boolean;
  verdict: 'inside' | 'outside' | 'network' | 'no_fence' | 'field' | 'coarse' | 'no_location';
  distanceM: number | null;
  locationId: string | null;
  /** Plain words, shown to the employee (YX-AT-23). */
  message: string;
}

/**
 * Q6 / YX-AT-01 / 23: restricted locations accept a punch inside any allowed geofence or from an allowed network;
 * field locations record where it was and accept it. A location with neither a fence nor a network accepts it.
 */
export function checkInVerdict(i: { fences: readonly Fence[]; pin: { lat: number; lng: number; accuracyM: number } | null; ip: string | null; mode: 'restricted' | 'field'; maxAccuracyM?: number; /** Answer 2477: the Wi-Fi name the phone app is on. */ wifi?: string | null }): CheckInVerdict {
  const maxAcc = i.maxAccuracyM ?? 150;
  // shortcut: a Wi-Fi name is as easy to copy as an office network address; it is office evidence like the IP check, never stronger.
  const ssid = i.wifi?.trim().toLowerCase() ?? '';
  const net = i.fences.find((f) => ipInRanges(i.ip, f.ipRanges)) ?? (ssid ? i.fences.find((f) => (f.wifiNames ?? []).some((w) => w.toLowerCase() === ssid)) : undefined);
  const geo = i.fences.filter((f) => f.lat !== null && f.lng !== null && f.radiusM);
  // TIM-31 Multi: inside any point counts (the closest one that contains the pin); otherwise the point whose edge is nearest.
  const measured = i.pin ? geo.map((f) => ({ f, d: distanceM(i.pin!, { lat: f.lat!, lng: f.lng! }) })) : [];
  const inside = measured.filter((x) => x.d <= x.f.radiusM!).sort((a, b) => a.d - b.d)[0];
  const nearest = inside ?? [...measured].sort((a, b) => a.d - a.f.radiusM! - (b.d - b.f.radiusM!))[0];
  const place = (f: Fence) => (f.point ? `${f.name} · ${f.point}` : f.name);
  if (inside && i.pin!.accuracyM <= maxAcc) return { accepted: true, verdict: 'inside', distanceM: inside.d, locationId: inside.f.locationId, message: `Inside ${place(inside.f)}` };
  if (net) return { accepted: true, verdict: 'network', distanceM: nearest?.d ?? null, locationId: net.locationId, message: `On the ${net.name} network` };
  if (!geo.length && !i.fences.some((f) => f.ipRanges.length || f.wifiNames?.length)) return { accepted: true, verdict: 'no_fence', distanceM: null, locationId: null, message: 'Checked in' };
  if (i.mode === 'field') return { accepted: true, verdict: 'field', distanceM: nearest?.d ?? null, locationId: nearest?.f.locationId ?? null, message: 'Checked in, location recorded' };
  if (!i.pin) return { accepted: false, verdict: 'no_location', distanceM: null, locationId: null, message: 'Turn on location for this site, or connect to the office network.' };
  if (i.pin.accuracyM > maxAcc) return { accepted: false, verdict: 'coarse', distanceM: nearest?.d ?? null, locationId: nearest?.f.locationId ?? null, message: `Location accuracy ${Math.round(i.pin.accuracyM)} m. Move outdoors or near a window and try again` };
  if (!nearest) return { accepted: false, verdict: 'outside', distanceM: null, locationId: null, message: 'Connect to the office network to check in' };
  return { accepted: false, verdict: 'outside', distanceM: nearest.d, locationId: nearest.f.locationId, message: `Outside ${nearest.f.name}, ${formatDistance(nearest.d)} away` };
}

export const formatDistance = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

// ------------------------------------------------------------------------------------------ the day engine

export interface DayRule {
  /** Answer 2477: clocking in again after clocking out is allowed; worked time is the sum of the in→out sessions. */
  reclockIn?: boolean;
  shiftStart: number;
  shiftEnd: number;
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  breakMinutes: number;
  breakAboveMinutes: number;
  /** TIM-06 (founder 2 Nov 2026): fixed when absent. */
  kind?: 'fixed' | 'flexi' | 'split';
  /** Flexi: core hours, wall-clock minutes inside the shift. */
  coreStart?: number | null;
  coreEnd?: number | null;
  /** Split: the first part ends and the second starts (wall clock); the gap between is unpaid and not worked. */
  firstEnd?: number | null;
  secondStart?: number | null;
  /** Flexi: overtime after this many minutes worked (null: the full day). */
  otAfterMinutes?: number | null;
}

/** A wall-clock minute as minutes of the shift's start day, at or after the start (the next morning is past 1440). */
export const fromStart = (r: Pick<DayRule, 'shiftStart'>, m: number) => r.shiftStart + ((((m - r.shiftStart) % 1440) + 1440) % 1440);

/** The worked parts of a shift as [from, to) minutes of its start day: the whole shift, or a split's two parts. */
export function partsOf(r: Pick<DayRule, 'shiftStart' | 'shiftEnd' | 'kind' | 'firstEnd' | 'secondStart'>): [number, number][] {
  const end = r.shiftStart + (r.shiftEnd > r.shiftStart ? r.shiftEnd - r.shiftStart : r.shiftEnd + 1440 - r.shiftStart);
  if (r.kind === 'split' && r.firstEnd != null && r.secondStart != null) return [[r.shiftStart, fromStart(r, r.firstEnd)], [fromStart(r, r.secondStart), end]];
  return [[r.shiftStart, end]];
}

/** Flexi company settings: late from core start or never; short below the shift's hours, or only when core hours are missed. */
export interface FlexiRules {
  late: 'core_start' | 'never';
  short: 'shift_hours' | 'core_hours';
}

/**
 * The minute lateness counts from for a check-in at `inMinute` of the day (null: never late). Fixed: the start. Flexi:
 * the start of core hours, or never (company setting attendance.flexi.late_from). Split: the start of the part the
 * check-in is closer to.
 */
export function lateFrom(r: DayRule, inMinute: number, flexiLate: FlexiRules['late'] = 'core_start'): number | null {
  if (r.kind === 'flexi' && r.coreStart != null) return flexiLate === 'never' ? null : fromStart(r, r.coreStart);
  const p = partsOf(r);
  return p.length === 2 && inMinute >= (p[0][1] + p[1][0]) / 2 ? p[1][0] : r.shiftStart;
}

/** Wall-clock minutes of `at` on the local day `on` in `zone` (past 1440 for the next morning). Durations stay real. */
export function minutesInto(on: string, zone: string, at: Date): number {
  const local = DateTime.fromJSDate(at, { zone });
  return daysBetween(on, local.toISODate()!) * 1440 + local.hour * 60 + local.minute;
}

/** The instant of a wall-clock minute of the local day `on` (a minute a DST jump skips moves forward with it). */
export function instantAt(on: string, zone: string, minute: number): Date {
  const m = ((minute % 1440) + 1440) % 1440;
  return DateTime.fromISO(on, { zone })
    .plus({ days: Math.floor(minute / 1440) })
    .set({ hour: Math.floor(m / 60), minute: m % 60, second: 0, millisecond: 0 })
    .toJSDate();
}

/** The local date of an instant. */
export const localDate = (at: Date, zone: string) => DateTime.fromJSDate(at, { zone }).toISODate()!;

/** The working day a punch belongs to: its local date, or the day before for the morning end of a night shift. */
export function workOnFor(at: Date, zone: string, rule: Pick<DayRule, 'shiftStart' | 'shiftEnd'>): string {
  const on = localDate(at, zone);
  if (rule.shiftEnd < rule.shiftStart && minutesInto(on, zone, at) < rule.shiftEnd + 360) return addDays(on, -1);
  return on;
}

export type DayStatus = 'present' | 'half_day' | 'absent' | 'leave' | 'holiday' | 'weekly_off' | 'missing_in' | 'missing_out' | 'no_timesheet' | 'not_started' | 'strike' | 'lockout' | 'layoff';

export interface DayInput {
  on: string;
  zone: string;
  mode: 'punch' | 'assumed_present' | 'timesheet';
  weeklyOff: boolean;
  holiday: HolidayOn | null;
  /** Approved leave on the day: the whole day or one half. */
  leave: Half | null;
  punches: readonly { at: Date; kind: PunchKind }[];
  /** The latest approved regularisation of the day. */
  fix: { kind: 'missed_in' | 'missed_out' | 'wrong_time' | 'full_day'; inMinute: number | null; outMinute: number | null } | null;
  rule: DayRule;
  now: Date;
  /** Timesheet mode (D1): the day's approved timesheet minutes, or null when no approved timesheet covers it. */
  timesheetMinutes?: number | null;
  /** An approved work-from-home day (TIM-07): present, with or without punches. */
  wfh?: boolean;
  /** HR's latest resolution of the day (TIM-04): present (times optional) or absent. It outranks the employee's fix. */
  resolution?: { how: 'present' | 'absent'; inMinute: number | null; outMinute: number | null } | null;
  /** An industrial-action event covering the person on the day (TIM-37); ignored when they checked in (they worked). */
  action?: 'strike' | 'lockout' | 'layoff' | null;
  /** Presence on a work-from-home day with consent in force (TIM-36): it decides the day when there are no punches. */
  presence?: { first: Date; last: Date; activeMinutes: number } | null;
  /**
   * An approved on-duty request (TIM-03 / TIM-07 OnDuty): from and to, in minutes of the day. The time counts as worked,
   * joined with any punches, so a whole day is present and a part of one adds to the office hours (half day by the shift).
   */
  onDuty?: { inMinute: number; outMinute: number } | null;
  /** A flexi shift's company settings (defaults: late from core start, short below the shift's hours). */
  flexi?: FlexiRules;
}

export type PunchKind = 'in' | 'out' | 'break_start' | 'break_end';

/**
 * Minutes on punched breaks between `from` and `to` (first-in and last-out). A break ends at "End break", or at the next
 * check-in or check-out: a break still open at check-out ends there. Instants, so a break across midnight counts whole.
 */
export function breakMinutes(punches: readonly { at: Date; kind: PunchKind }[], from: Date, to: Date): number {
  let total = 0;
  let open: number | null = null;
  const close = (t: number) => {
    if (open === null) return;
    const a = Math.max(open, from.getTime());
    const b = Math.min(t, to.getTime());
    if (b > a) total += b - a;
    open = null;
  };
  for (const p of [...punches].sort((x, y) => x.at.getTime() - y.at.getTime())) {
    if (p.kind === 'break_start') open ??= p.at.getTime();
    else close(p.at.getTime());
  }
  close(to.getTime());
  return Math.floor(total / 60_000);
}

/**
 * Worked minutes between first-in and last-out (founder rule 19 Oct 2026): breaks are never worked time. The time taken
 * off is the larger of the breaks punched and the shift's break rule (Q3: `breakMinutes` above `breakAboveMinutes`), so
 * a short punched break never lowers the rule's break, and a long one is never counted twice.
 */
export function netWorked(punches: readonly { at: Date; kind: PunchKind }[], firstIn: Date, lastOut: Date, r: Pick<DayRule, 'breakMinutes' | 'breakAboveMinutes' | 'reclockIn'>): number {
  // Answer 2477: with clocking in again on, the time between an out and the next in is not worked.
  const gross = r.reclockIn ? Math.floor(sessionMs(punches.filter((p) => p.at >= firstIn && p.at <= lastOut)) / 60_000) : Math.floor((lastOut.getTime() - firstIn.getTime()) / 60_000);
  return Math.max(0, gross - Math.max(breakMinutes(punches, firstIn, lastOut), gross > r.breakAboveMinutes ? r.breakMinutes : 0));
}

/** Milliseconds inside the day's in→out sessions (an in while already in, or an out with none open, is ignored). */
export function sessionMs(punches: readonly { at: Date; kind: PunchKind }[]): number {
  let total = 0;
  let open: number | null = null;
  for (const p of [...punches].filter((x) => x.kind === 'in' || x.kind === 'out').sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (p.kind === 'in' && open === null) open = p.at.getTime();
    else if (p.kind === 'out' && open !== null) {
      total += p.at.getTime() - open;
      open = null;
    }
  }
  return total;
}

export interface DayResult {
  status: DayStatus;
  leavePart: Half | null;
  firstIn: Date | null;
  lastOut: Date | null;
  workedMinutes: number | null;
  lateMinutes: number | null;
  regularised: boolean;
}

/**
 * YX-AT-03 / §B3: expected status first (weekly off, holiday, leave), then the mode: assumed present needs no punches,
 * timesheet waits for its timesheet, punch reads first-in / last-out minus the break rule (Q3) against the shift's
 * thresholds. A missing punch is "missing check-in / check-out", never a threshold status. On a half-day leave or
 * half-day holiday the grace starts at the working half and the thresholds are halved (YX-AT-12).
 */
export function evaluateDay(i: DayInput): DayResult {
  const none: DayResult = { status: 'absent', leavePart: null, firstIn: null, lastOut: null, workedMinutes: null, lateMinutes: null, regularised: false };
  if (i.leave === 'full') return { ...none, status: 'leave', leavePart: 'full' };
  if (i.weeklyOff) return { ...none, status: 'weekly_off' };
  if (i.holiday && !i.holiday.halfDay) return { ...none, status: 'holiday' };
  const leavePart = i.leave;
  const offHalf: 'first' | 'second' | null = leavePart ?? (i.holiday ? (i.holiday.openHalf === 'first' ? 'second' : 'first') : null);

  const r = i.rule;
  const end = r.shiftEnd > r.shiftStart ? r.shiftEnd : r.shiftEnd + 1440;
  const mid = Math.round((r.shiftStart + end) / 2);
  const workStart = offHalf === 'first' ? mid : r.shiftStart;
  const workEnd = offHalf === 'second' ? mid : end;
  const halfFactor = offHalf ? 0.5 : 1;
  // TIM-37: weekly offs, holidays and approved leave inside an event stay as they are; a worker who checked in worked.
  if (i.action && !i.punches.some((p) => p.kind === 'in')) return { ...none, status: i.action, leavePart };
  const res = i.resolution ?? null;
  if (res?.how === 'absent') return { ...none, status: 'absent', leavePart, regularised: true };
  if (res?.how === 'present' && (res.inMinute === null || res.outMinute === null)) return { ...none, status: 'present', leavePart, regularised: true };
  // HR's resolution with times reads like a "wrong time" fix.
  const fix = res ? { kind: 'wrong_time' as const, inMinute: res.inMinute, outMinute: res.outMinute } : i.fix;
  if (fix?.kind === 'full_day') return { ...none, status: 'present', leavePart, regularised: true };

  const ins = i.punches.filter((p) => p.kind === 'in').map((p) => p.at.getTime());
  const outs = i.punches.filter((p) => p.kind === 'out').map((p) => p.at.getTime());
  let firstIn = ins.length ? new Date(Math.min(...ins)) : null;
  let lastOut = outs.length ? new Date(Math.max(...outs)) : null;
  if (fix && fix.inMinute !== null && (fix.kind === 'missed_in' || fix.kind === 'wrong_time')) firstIn = instantAt(i.on, i.zone, fix.inMinute);
  if (fix && fix.outMinute !== null && (fix.kind === 'missed_out' || fix.kind === 'wrong_time')) lastOut = instantAt(i.on, i.zone, fix.outMinute < r.shiftStart && r.shiftEnd < r.shiftStart ? fix.outMinute + 1440 : fix.outMinute);
  if (firstIn && lastOut && lastOut <= firstIn) lastOut = null;
  const regularised = Boolean(fix);
  const fixedTimes = Boolean(fix && (fix.inMinute !== null || fix.outMinute !== null));
  // On duty: its from and to stretch the day's first in and last out (worked time between them counts).
  const od = i.onDuty && i.mode === 'punch' ? ([instantAt(i.on, i.zone, i.onDuty.inMinute), instantAt(i.on, i.zone, i.onDuty.outMinute)] as [Date, Date]) : null;
  if (od) {
    if (!firstIn || od[0] < firstIn) firstIn = od[0];
    if (!lastOut || od[1] > lastOut) lastOut = od[1];
  }
  // Punches are still recorded in the other modes (D1) and shown on the day, but they never set its status.
  if (i.mode !== 'punch') {
    const both = firstIn && lastOut;
    const shown = { firstIn, lastOut, workedMinutes: both ? netWorked(i.punches, firstIn!, lastOut!, r) : null };
    if (i.mode === 'assumed_present' || res) return { ...none, ...shown, status: 'present', leavePart, regularised: Boolean(res) };
    // Timesheet mode: the approved hours set the day against the shift's thresholds (§B3, YX-AT-09).
    const t = i.timesheetMinutes;
    if (t === null || t === undefined) return { ...none, ...shown, status: 'no_timesheet', leavePart };
    const status: DayStatus = t >= r.fullDayMinutes * halfFactor ? 'present' : t >= r.halfDayMinutes * halfFactor && !offHalf ? 'half_day' : 'absent';
    return { ...none, ...shown, workedMinutes: t, status, leavePart };
  }
  const nowMin = minutesInto(i.on, i.zone, i.now);
  const dayOver = nowMin >= workEnd + 240;

  // Flexi: late from core start (or never), and not on a day whose first half is off; fixed and split: the working start.
  const lateOf = (at: Date) => {
    const m = minutesInto(i.on, i.zone, at);
    const ref = r.kind === 'flexi' ? (offHalf === 'first' ? null : lateFrom(r, m, i.flexi?.late)) : workStart;
    return ref === null ? 0 : Math.max(0, m - ref - r.graceMinutes);
  };
  const late = firstIn ? lateOf(firstIn) : null;
  // Work from home (19 Oct 2026): approved, the day counts as present; punches still give the hours and lateness.
  // Presence (TIM-36): with consent and no punches, the active time decides the day against the shift's thresholds.
  if (i.wfh && i.presence && !firstIn && !lastOut) {
    const p = i.presence;
    const status: DayStatus = p.activeMinutes >= r.fullDayMinutes * halfFactor ? 'present' : p.activeMinutes >= r.halfDayMinutes * halfFactor && !offHalf ? 'half_day' : 'absent';
    return { status, leavePart, firstIn: p.first, lastOut: p.last, workedMinutes: p.activeMinutes, lateMinutes: lateOf(p.first), regularised };
  }
  if (i.wfh) return { status: 'present', leavePart, firstIn, lastOut, workedMinutes: firstIn && lastOut ? netWorked(i.punches, firstIn, lastOut, r) : null, lateMinutes: late, regularised };
  if (r.kind === 'split' && partsOf(r).length === 2) {
    const spans = fixedTimes ? (firstIn && lastOut ? [[firstIn, lastOut] as [Date, Date]] : []) : pairsOf(i.punches);
    return splitDay(i, r, { offHalf, halfFactor, firstIn, lastOut, spans: od ? [...spans, od] : spans, open: !fixedTimes && openIn(i.punches), leavePart, regularised });
  }
  if (!firstIn && !lastOut) return { ...none, status: dayOver ? 'absent' : 'not_started', leavePart, regularised };
  if (!firstIn) return { ...none, status: 'missing_in', leavePart, lastOut, regularised };
  if (!lastOut) return { ...none, status: dayOver ? 'missing_out' : 'not_started', leavePart, firstIn, lateMinutes: late, regularised };
  const worked = netWorked(i.punches, firstIn, lastOut, fixedTimes || od ? { ...r, reclockIn: false } : r);
  let status: DayStatus = worked >= r.fullDayMinutes * halfFactor ? 'present' : worked >= r.halfDayMinutes * halfFactor && !offHalf ? 'half_day' : 'absent';
  // Flexi, company setting "short only when core hours are missed": in by core start (with grace) and out after core end is present.
  if (r.kind === 'flexi' && i.flexi?.short === 'core_hours' && !offHalf && r.coreStart != null && r.coreEnd != null && minutesInto(i.on, i.zone, firstIn) <= fromStart(r, r.coreStart) + r.graceMinutes && minutesInto(i.on, i.zone, lastOut) >= fromStart(r, r.coreEnd)) status = 'present';
  return { status, leavePart, firstIn, lastOut, workedMinutes: worked, lateMinutes: late, regularised };
}

/** Check-in to check-out pairs in time order (break punches are not pairs; a check-out with no check-in is skipped). */
function pairsOf(punches: DayInput['punches']): [Date, Date][] {
  const out: [Date, Date][] = [];
  let open: Date | null = null;
  for (const p of [...punches].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (p.kind === 'in') open ??= p.at;
    else if (p.kind === 'out' && open) {
      out.push([open, p.at]);
      open = null;
    }
  }
  return out;
}
/** A check-in still open after the day's last punch. */
const openIn = (punches: DayInput['punches']) => [...punches].sort((a, b) => a.at.getTime() - b.at.getTime()).filter((p) => p.kind === 'in' || p.kind === 'out').at(-1)?.kind === 'in';
const overlapMs = (a: Date, b: Date, x: Date, y: Date) => Math.max(0, Math.min(b.getTime(), y.getTime()) - Math.max(a.getTime(), x.getTime()));

/**
 * A split shift's day (founder 2 Nov 2026): each part is judged on its own (late from that part's start), time in the gap
 * is never worked time, and missing one part is a half day. Both parts attended: the shift's thresholds decide. On a
 * half-day leave only the other part is expected. A check-in left open once the day is over is a missing check-out.
 */
function splitDay(i: DayInput, r: DayRule, o: { offHalf: 'first' | 'second' | null; halfFactor: number; firstIn: Date | null; lastOut: Date | null; spans: [Date, Date][]; open: boolean; leavePart: Half | null; regularised: boolean }): DayResult {
  const [p1, p2] = partsOf(r).map(([a, b]) => [instantAt(i.on, i.zone, a), instantAt(i.on, i.zone, b)] as [Date, Date]);
  const expected = o.offHalf === 'first' ? [p2] : o.offHalf === 'second' ? [p1] : [p1, p2];
  const dayOver = i.now.getTime() >= expected[expected.length - 1][1].getTime() + 240 * 60_000;
  const base = { leavePart: o.leavePart, firstIn: o.firstIn, lastOut: o.lastOut, workedMinutes: null, lateMinutes: null, regularised: o.regularised };
  if (!o.firstIn && !o.lastOut) return { ...base, status: dayOver ? 'absent' : 'not_started' };
  if (!o.firstIn) return { ...base, status: 'missing_in' };
  // Overlapping spans (on duty over punches) are merged so no minute counts twice.
  const spans: [Date, Date][] = [];
  for (const [x, y] of [...o.spans].sort((a, b) => a[0].getTime() - b[0].getTime())) {
    const last = spans[spans.length - 1];
    if (last && x <= last[1]) last[1] = y > last[1] ? y : last[1];
    else spans.push([x, y]);
  }
  const touching = (a: Date, b: Date) => spans.filter(([x, y]) => overlapMs(a, b, x, y) > 0);
  const attended = expected.filter(([a, b]) => touching(a, b).length > 0);
  const late = attended.reduce((n, [a, b]) => n + Math.max(0, Math.floor((touching(a, b)[0][0].getTime() - a.getTime()) / 60_000) - r.graceMinutes), 0);
  if (o.open || !spans.length) return { ...base, status: dayOver ? 'missing_out' : 'not_started', lateMinutes: late };
  // ponytail: a break punched inside the gap is taken off too; split shifts have no break rule (the gap is the break).
  const gapMs = spans.reduce((n, [x, y]) => n + overlapMs(p1[1], p2[0], x, y), 0);
  const worked = Math.max(0, Math.floor((spans.reduce((n, [x, y]) => n + y.getTime() - x.getTime(), 0) - gapMs) / 60_000) - breakMinutes(i.punches, o.firstIn, spans[spans.length - 1][1]));
  const byHours: DayStatus = worked >= r.fullDayMinutes * o.halfFactor ? 'present' : worked >= r.halfDayMinutes * o.halfFactor && !o.offHalf ? 'half_day' : 'absent';
  const status: DayStatus = attended.length === expected.length ? byHours : !dayOver ? 'not_started' : attended.length ? 'half_day' : 'absent';
  return { ...base, status, workedMinutes: worked, lateMinutes: late };
}

/**
 * Answer 3300 (4): the shift whose start is nearest a check-in (around the clock), when within `window` minutes; the
 * earlier start wins a tie. Null when none is near.
 */
export function nearestShift(inMinute: number, shifts: { id: string; start: number }[], window: number): string | null {
  const gap = (s: number) => {
    const d = Math.abs((((inMinute - s) % 1440) + 1440) % 1440);
    return Math.min(d, 1440 - d);
  };
  const near = shifts.filter((s) => gap(s.start) <= window).sort((a, b) => gap(a.start) - gap(b.start) || a.start - b.start);
  return near[0]?.id ?? null;
}
