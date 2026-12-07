// T2-G 47 (answer 2747): headcount and attrition. Headcount is counted on the last day of each month (people employed
// that day, not those whose last day it was); attrition = exits in the period ÷ average month-end headcount. Voluntary
// = the person resigned or took VRS (the exit case was started by the employee); involuntary = the company ended it;
// an exit with no exit case (imported) is "not recorded". Split by legal entity, department, location or grade, a group
// whose average headcount is under the company minimum (analytics.min_group, at least 5) shows no numbers, so no one
// person can be singled out; a company under the minimum sees its whole-company total and no split.

export const SPLITS = ['entity', 'department', 'location', 'grade'] as const;
export type Split = (typeof SPLITS)[number];

/** One month-end headcount row: the month's last day and the person's place that day. */
export interface HeadRow {
  day: string;
  entity: string | null;
  department: string | null;
  location: string | null;
  grade: string | null;
}
/** One exit in the period: the place on the last day, and who started it (null: no exit case). */
export interface ExitRow extends Omit<HeadRow, 'day'> {
  initiatedBy: 'employee' | 'company' | null;
}

export interface Figures {
  avgHeadcount: number;
  exits: number;
  voluntary: number;
  involuntary: number;
  notRecorded: number;
  /** Per cent, one decimal; null when there was nobody to count. */
  rate: number | null;
  voluntaryRate: number | null;
}

/** The last day of each month from `from` to `to` (YYYY-MM, inclusive). */
export function monthEnds(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  while (y < ty || (y === ty && m <= tm)) {
    out.push(new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10));
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);

export function figures(days: readonly string[], heads: readonly HeadRow[], exits: readonly ExitRow[]): Figures {
  const avg = days.length ? heads.length / days.length : 0;
  const voluntary = exits.filter((e) => e.initiatedBy === 'employee').length;
  const involuntary = exits.filter((e) => e.initiatedBy === 'company').length;
  return {
    avgHeadcount: Math.round(avg * 10) / 10,
    exits: exits.length,
    voluntary,
    involuntary,
    notRecorded: exits.length - voluntary - involuntary,
    rate: pct(exits.length, avg),
    voluntaryRate: pct(voluntary, avg),
  };
}

export type GroupFigures = { id: string | null; hidden: false } & Figures;
export type HiddenGroup = { id: string | null; hidden: true };

/**
 * The split: each group's figures, or hidden when its average headcount is under `min` (the company's analytics.min_group,
 * answer check 3103), with secondary suppression. A company under the minimum gets no split at all.
 */
export function splitBy(split: Split, days: readonly string[], heads: readonly HeadRow[], exits: readonly ExitRow[], min: number): (GroupFigures | HiddenGroup)[] {
  if (figures(days, heads, exits).avgHeadcount < min) return [];
  const ids = [...new Set([...heads.map((h) => h[split]), ...exits.map((e) => e[split])])];
  const all = ids.map((id) => ({ id, f: figures(days, heads.filter((h) => h[split] === id), exits.filter((e) => e[split] === id)) }));
  const hide = new Set(all.filter((g) => g.f.avgHeadcount < min).map((g) => g.id));
  // Secondary suppression: one hidden group could be worked out as the total minus the shown ones, so while exactly one
  // is hidden the smallest shown group is hidden too (hidden groups are always none or two and more).
  while (hide.size === 1) {
    const next = all.filter((g) => !hide.has(g.id)).sort((a, b) => a.f.avgHeadcount - b.f.avgHeadcount || a.f.exits - b.f.exits)[0];
    if (!next) break;
    hide.add(next.id);
  }
  return all.map(({ id, f }) => (hide.has(id) ? { id, hidden: true as const } : { id, hidden: false as const, ...f }));
}
