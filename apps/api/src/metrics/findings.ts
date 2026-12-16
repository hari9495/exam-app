// Answer 3316 (2): short written findings under a chart, worked out from the figures already shown (no model, no new
// figure). A hidden group is never named, counted or compared: only shown groups and the shown total are read.

type Unit = 'people' | 'count' | 'percent' | 'days' | 'number';
/** Shown when last year's figures were left out so the view itself could be shown. */
export const LAST_YEAR_DROPPED = 'Last year not shown: groups too small to compare safely.';

export interface FindingInput {
  unit: Unit;
  /** Lower case words for the split, e.g. "department". */
  dimWord: string;
  total: { hidden: true } | { hidden: false; value: number | null };
  lastYear?: { hidden: true } | { hidden: false; value: number | null } | null;
  groups: ({ name: string; hidden: true } | { name: string; hidden: false; value: number | null })[];
}

const num = (v: number) => String(Math.round(v * 10) / 10);
const show = (u: Unit, v: number) => (u === 'percent' ? `${num(v)} %` : u === 'days' ? `${num(v)} days` : num(v));
/** Figures that add up across groups, so a share of the total means something. */
const additive = (u: Unit) => u === 'people' || u === 'count';

export function findingsOf(f: FindingInput): string[] {
  const out: string[] = [];
  const shown = f.groups.filter((g): g is { name: string; hidden: false; value: number } => !g.hidden && g.value != null);
  if (shown.length >= 2) {
    const sorted = [...shown].sort((a, b) => b.value - a.value);
    const top = sorted[0]!;
    const low = sorted[sorted.length - 1]!;
    if (additive(f.unit) && !f.total.hidden && f.total.value && top.value > 0)
      out.push(`${top.name} is the largest ${f.dimWord}: ${show(f.unit, top.value)} of ${show(f.unit, f.total.value)} (${Math.round((top.value / f.total.value) * 100)} %).`);
    else if (top.value !== low.value) out.push(`${top.name} is highest at ${show(f.unit, top.value)}; ${low.name} is lowest at ${show(f.unit, low.value)}.`);
    if (top.value === low.value) out.push(`Every ${f.dimWord} shown has the same figure, ${show(f.unit, top.value)}.`);
  }
  if (f.lastYear && !f.lastYear.hidden && f.lastYear.value != null && !f.total.hidden && f.total.value != null) {
    const d = f.total.value - f.lastYear.value;
    const by = f.unit === 'percent' ? `${num(Math.abs(d))} points` : show(f.unit, Math.abs(d));
    out.push(d === 0 ? 'The same as the same period last year.' : `${d > 0 ? 'Up' : 'Down'} ${by} on the same period last year (${show(f.unit, f.lastYear.value)}).`);
  }
  return out;
}
