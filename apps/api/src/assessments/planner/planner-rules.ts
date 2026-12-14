// Proctoring part 6 (PRC-14, PRC-09; answers 3231, 3232): the rules of the proctor planner and the drive capacity plan,
// kept pure so they are tested on their own.

/** Platform settings (Console › Platform settings; answer 3231): shown read-only to companies. */
export const PLAN_THRESHOLD_KEY = 'asmt.drive_plan_threshold';
export const PLAN_THRESHOLD_DEFAULT = 1000;
export const WAVE_CAPACITY_KEY = 'asmt.wave_capacity';
export const WAVE_CAPACITY_DEFAULT = 1500;
export const PLAN_SETTINGS = {
  [PLAN_THRESHOLD_KEY]: { label: 'Drives: support is alerted when a drive plan expects more candidates than', default: PLAN_THRESHOLD_DEFAULT, min: 100, max: 100000 },
  [WAVE_CAPACITY_KEY]: { label: 'Drives: capacity reserved per wave (candidates at once)', default: WAVE_CAPACITY_DEFAULT, min: 50, max: 20000 },
} as const;

export const RATIO_KEY = 'asmt.proctor_ratio';
/** Q4: a proctor who has not opened the live console this long after the slot starts is a missed start. */
export const MISSED_START_MINUTES = 10;
export const GAPS = [60, 90, 120] as const;
export const MAX_EXPECTED = 100000;

/** Proctors a slot needs: one per `ratio` booked candidates (none when nobody booked). */
export const needFor = (booked: number, ratio: number) => (booked > 0 ? Math.ceil(booked / Math.max(1, ratio)) : 0);

/** Q1: a slot needs online proctors when it is online (no centre) and its test is watched (not Open). */
export const needsProctors = (s: { centreId: string | null; proctored: boolean }) => !s.centreId && s.proctored;

/**
 * Q4: a missed start: the slot has proctors on shift, started more than MISSED_START_MINUTES ago, and none of them
 * opened the test's live console from 15 minutes before the start until MISSED_START_MINUTES after it.
 */
export function missedStart(startsAt: Date, rostered: string[], opened: { userId: string | null; at: Date }[], now: Date): boolean {
  const cut = startsAt.getTime() + MISSED_START_MINUTES * 60_000;
  if (!rostered.length || now.getTime() < cut) return false;
  const from = startsAt.getTime() - 15 * 60_000;
  return !opened.some((o) => o.userId && rostered.includes(o.userId) && o.at.getTime() >= from && o.at.getTime() <= cut);
}

/** The same as the kit's planWaves: full waves of `perWave`, the rest in the last. */
export function planWaves(expected: number, perWave: number): number[] {
  const out: number[] = [];
  for (let left = expected; left > 0; left -= perWave) out.push(Math.min(perWave, left));
  return out;
}

export interface Wave {
  n: number;
  size: number;
  startsAt: Date;
  endsAt: Date;
}

/** Each wave starts `gap` minutes after the last and runs until the next one starts. */
export function wavesOf(p: { expected: number; perWave: number; gapMinutes: number; firstWaveAt: Date }): Wave[] {
  return planWaves(p.expected, p.perWave).map((size, i) => {
    const startsAt = new Date(p.firstWaveAt.getTime() + i * p.gapMinutes * 60_000);
    return { n: i + 1, size, startsAt, endsAt: new Date(startsAt.getTime() + p.gapMinutes * 60_000) };
  });
}

export interface PlanInput {
  expected: number;
  perWave: number;
  gapMinutes: number;
  firstWaveAt: string;
}

/** Field messages for a plan; empty when it may be saved. Over capacity is shown, never refused (answer 3231). */
export function planProblems(p: PlanInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!Number.isInteger(p.expected) || p.expected < 1 || p.expected > MAX_EXPECTED) e.expected = `Give a whole number from 1 to ${MAX_EXPECTED.toLocaleString('en-IN')}.`;
  if (!Number.isInteger(p.perWave) || p.perWave < 1 || p.perWave > MAX_EXPECTED) e.perWave = 'Give the candidates per wave as a whole number.';
  else if (Number.isInteger(p.expected) && p.perWave > p.expected) e.perWave = 'A wave cannot be bigger than the expected candidates.';
  if (!(GAPS as readonly number[]).includes(p.gapMinutes)) e.gapMinutes = 'Choose 60, 90 or 120 minutes.';
  if (!p.firstWaveAt || Number.isNaN(Date.parse(p.firstWaveAt))) e.firstWaveAt = 'Give the date and time the first wave starts.';
  return e;
}
