import type { StageCategory } from '@exam-platform/shared';

// Funnel steps only -- rejected/archived are terminal outcomes, not funnel progress.
export const CATEGORY_ORDER = ['active', 'offer', 'hired'] as const;

export interface EntryRow { category: StageCategory; rejected: boolean; enteredVia: string; createdAt: Date; updatedAt: Date; jobId: string; }
export interface JobMeta { title: string; status: string; createdAt?: Date; }
export interface HiringFunnelRow { stage: string; reached: number; conversionFromPrev: number | null; }
export interface HiringTimeToHire { avgDays: number | null; medianDays: number | null; hiredCount: number; }
export interface HiringSourceRow { source: string; entered: number; hired: number; hireRate: number; }
/** `daysToFill` (answer 3317 (2)): days from the job's creation to its first hire; null while unfilled. */
export interface HiringJobRow { jobId: string; title: string; status: string; entered: number; hired: number; conversionPct: number; avgTimeToHireDays: number | null; daysToFill?: number | null; }
/** Answer 3317 (2): an open job with no candidate activity for the company's idle days. */
export interface IdleOpening { jobId: string; title: string; idleDays: number; candidates: number; }
export interface HiringAnalytics { funnel: HiringFunnelRow[]; timeToHire: HiringTimeToHire; sources: HiringSourceRow[]; jobs: HiringJobRow[]; }
/** Answer 2432 (ANL-02 hiring dashboard): open jobs now, and offers answered in the window. */
export interface HiringDashboard extends HiringAnalytics { openJobs: number; offers: { accepted: number; declined: number }; idle?: { afterDays: number; jobs: IdleOpening[] } }

const DAY_MS = 86_400_000;
const isHired = (e: EntryRow) => e.category === 'hired' && !e.rejected;
const categoryRank = (c: StageCategory) => CATEGORY_ORDER.indexOf(c as (typeof CATEGORY_ORDER)[number]);
const durationDays = (e: EntryRow) => (e.updatedAt.getTime() - e.createdAt.getTime()) / DAY_MS;

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
function avg(xs: number[]): number | null {
  return xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function computeHiringAnalytics(entries: EntryRow[], jobMeta: Map<string, JobMeta>): HiringAnalytics {
  // Funnel: reached[k] = count(categoryRank >= k) for active/offer; reached[hired] = count(isHired)
  const reached = CATEGORY_ORDER.map((_, k) =>
    k === CATEGORY_ORDER.length - 1
      ? entries.filter(isHired).length
      : entries.filter((e) => categoryRank(e.category) >= k).length,
  );
  const funnel: HiringFunnelRow[] = CATEGORY_ORDER.map((stage, k) => ({
    stage,
    reached: reached[k],
    conversionFromPrev: k === 0 ? null : reached[k - 1] === 0 ? null : reached[k] / reached[k - 1],
  }));

  const hiredDurations = entries.filter(isHired).map(durationDays);
  const timeToHire: HiringTimeToHire = { avgDays: avg(hiredDurations), medianDays: median(hiredDurations), hiredCount: hiredDurations.length };

  const bySource = new Map<string, EntryRow[]>();
  for (const e of entries) { (bySource.get(e.enteredVia) ?? bySource.set(e.enteredVia, []).get(e.enteredVia)!).push(e); }
  const sources: HiringSourceRow[] = [...bySource.entries()]
    .map(([source, rows]) => {
      const hired = rows.filter(isHired).length;
      return { source, entered: rows.length, hired, hireRate: rows.length === 0 ? 0 : hired / rows.length };
    })
    .sort((a, b) => b.hireRate - a.hireRate);

  const byJob = new Map<string, EntryRow[]>();
  for (const e of entries) { (byJob.get(e.jobId) ?? byJob.set(e.jobId, []).get(e.jobId)!).push(e); }
  const jobs: HiringJobRow[] = [...byJob.entries()].map(([jobId, rows]) => {
    const hiredRows = rows.filter(isHired);
    const meta = jobMeta.get(jobId);
    return {
      jobId,
      title: meta?.title ?? '(unknown)',
      status: meta?.status ?? 'unknown',
      entered: rows.length,
      hired: hiredRows.length,
      conversionPct: rows.length === 0 ? 0 : (hiredRows.length / rows.length) * 100,
      avgTimeToHireDays: avg(hiredRows.map(durationDays)),
      daysToFill: daysToFill(meta?.createdAt, hiredRows),
    };
  });

  return { funnel, timeToHire, sources, jobs };
}

const DAY = 86_400_000;
/** Answer 3317 (2): days from the job's creation to its first hire (the hired entry's last move), null while unfilled. */
export function daysToFill(created: Date | undefined, hired: EntryRow[]): number | null {
  if (!created || !hired.length) return null;
  const first = Math.min(...hired.map((e) => e.updatedAt.getTime()));
  return Math.max(0, Math.round((first - created.getTime()) / DAY));
}

/**
 * Answer 3317 (2): open jobs with no candidate activity (no entry added or moved) for `afterDays` days, the longest idle
 * first. `last` is each job's latest entry activity (absent: none ever, so idle since the job was created).
 */
export function idleOpenings(jobs: { id: string; title: string; status: string; createdAt: Date }[], last: Map<string, { at: Date; candidates: number }>, now: Date, afterDays: number): IdleOpening[] {
  return jobs
    .filter((j) => j.status === 'open')
    .map((j) => {
      const l = last.get(j.id);
      return { jobId: j.id, title: j.title, idleDays: Math.floor((now.getTime() - (l?.at ?? j.createdAt).getTime()) / DAY), candidates: l?.candidates ?? 0 };
    })
    .filter((j) => j.idleDays >= afterDays)
    .sort((a, b) => b.idleDays - a.idleDays || a.title.localeCompare(b.title));
}
