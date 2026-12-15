// Performance batch PM6 (M06-BUILD-DESIGN §11, §13; Q5, YX-PERF-08): the pure rules of calibration and reports.
// The guide is a guide only: it never blocks sign-off and never moves anyone. Unit-tested in calibration-rules.spec.ts.

export type GuideBand = { label: string; share: number };
export type Guide = { bands: GuideBand[]; tolerance: number };
export type BoardRow = { band: string | null; protectedLeave: boolean };
export type Distribution = {
  /** Null when the group is too small to show a chart without pointing at people. */
  bands: { label: string; count: number; share: number; target: number | null; outside: boolean }[] | null;
  counted: number;
  notes: string[];
};

/** Shares add up to 100 and each is between 0 and 100; the tolerance is 0–50 points. */
export function guideProblem(g: Guide, labels: readonly string[]): string | null {
  if (g.tolerance < 0 || g.tolerance > 50) return 'The tolerance is between 0 and 50 points.';
  for (const b of g.bands) {
    if (!labels.includes(b.label)) return `${b.label} is not a band of this scale.`;
    if (b.share < 0 || b.share > 100) return `The share for ${b.label} is between 0 and 100.`;
  }
  const total = g.bands.reduce((t, b) => t + Math.round(b.share * 100), 0);
  if (g.bands.length && total !== 10_000) return `The shares add up to ${total / 100}, not 100.`;
  return null;
}

/**
 * Answer 2845: the company guide is kept as 'Rating:share' pairs ('Outstanding:10,Meets:70,...'). Returns the bands, or the
 * reason the text is refused (a rating twice, a share outside 0–100, or shares not adding up to 100).
 */
export function parseGuideShares(text: string): { bands: GuideBand[] } | { problem: string } {
  const bands: GuideBand[] = [];
  for (const part of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    const at = part.lastIndexOf(':');
    const label = at > 0 ? part.slice(0, at).trim() : '';
    const share = at > 0 ? Number(part.slice(at + 1).trim()) : NaN;
    if (!label || !Number.isFinite(share)) return { problem: `Write each rating with its share, like "Meets:55" (not "${part}").` };
    if (share < 0 || share > 100) return { problem: `The share for ${label} is between 0 and 100.` };
    if (bands.some((b) => b.label.toLowerCase() === label.toLowerCase())) return { problem: `${label} is in the guide twice.` };
    bands.push({ label, share });
  }
  if (!bands.length) return { problem: 'Give at least one rating with its share.' };
  const total = bands.reduce((t, b) => t + Math.round(b.share * 100), 0);
  if (total !== 10_000) return { problem: `The shares add up to ${total / 100}, not 100.` };
  return { bands };
}

/** Answer 2845: the company guide for a cycle's scale, only when it names exactly the scale's bands (else none is filled). */
export function guideForScale(bands: readonly GuideBand[], labels: readonly string[], tolerance: number): Guide | null {
  const byLabel = new Map(bands.map((b) => [b.label.toLowerCase(), b.share]));
  if (byLabel.size !== labels.length || !labels.every((l) => byLabel.has(l.toLowerCase()))) return null;
  return { bands: labels.map((label) => ({ label, share: byLabel.get(label.toLowerCase())! })), tolerance };
}

/**
 * §11.2: the actual distribution next to the guide. People on protected leave are not counted (J11); a group smaller
 * than `minGroup` shows no chart, only the list; a band outside the tolerance gets a soft note, never a block.
 */
export function distribution(rows: readonly BoardRow[], labels: readonly string[], guide: Guide | null, minGroup: number): Distribution {
  const counted = rows.filter((r) => !r.protectedLeave && r.band);
  if (counted.length < minGroup) return { bands: null, counted: counted.length, notes: [] };
  const notes: string[] = [];
  const bands = labels.map((label) => {
    const count = counted.filter((r) => r.band === label).length;
    const share = Math.round((count / counted.length) * 1000) / 10;
    const target = guide?.bands.find((b) => b.label === label)?.share ?? null;
    const outside = target !== null && Math.abs(share - target) > (guide?.tolerance ?? 0);
    if (outside) notes.push(`${label}: ${share}% against a guide of ${target}%.`);
    return { label, count, share, target, outside };
  });
  return { bands, counted: counted.length, notes };
}

/** YX-PERF-08: a change needs a reason, and a new score inside the scale. */
export function changeProblem(p: { from: number | null; to: number; min: number; max: number; reason: string }): string | null {
  if (p.to < p.min || p.to > p.max) return `The score is between ${p.min} and ${p.max}.`;
  if (p.from !== null && Math.round(p.from * 100) === Math.round(p.to * 100)) return 'That is the score it already has.';
  if (p.reason.trim().length < 3) return 'Give the reason for the change.';
  return null;
}

/** Reports: a cell with fewer than `min` people is suppressed (shown as null), so no one is singled out. */
export function suppress<T extends { count: number }>(cells: readonly T[], min: number): (T | (Omit<T, 'count'> & { count: null; suppressed: true }))[] {
  return cells.map((c) => (c.count > 0 && c.count < min ? { ...c, count: null, suppressed: true as const } : c));
}

/** A CSV cell: quoted when it has a comma, quote or line break; formula-looking text is defused (CSV injection). */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const toCsv = (header: readonly string[], rows: readonly unknown[][]) => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** 3306 (10): the 9 boxes in the order the company names them (performance-potential, 3 high … 1 low). */
export const NINE_BOX_KEYS = ['3-3', '3-2', '3-1', '2-3', '2-2', '2-1', '1-3', '1-2', '1-1'] as const;
export const NINE_BOX_DEFAULT = 'Future leader,High performer,Trusted professional,Growth talent,Core player,Effective,Rough diamond,Inconsistent,Under-performer';

/** The company's 9-box names (a comma list of nine, in NINE_BOX_KEYS order), or the problem in plain words. */
export function parseNineBoxLabels(value: string): { labels: Record<string, string> } | { problem: string } {
  const names = value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  if (names.length !== 9) return { problem: `Give a name for each of the 9 boxes (you gave ${names.length}).` };
  if (names.some((n) => n.length < 2 || n.length > 40)) return { problem: 'Each box name is 2 to 40 characters.' };
  if (new Set(names.map((n) => n.toLowerCase())).size !== 9) return { problem: 'Give each box a different name.' };
  return { labels: Object.fromEntries(NINE_BOX_KEYS.map((k, i) => [k, names[i]!])) };
}
