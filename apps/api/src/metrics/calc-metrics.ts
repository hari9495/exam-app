// Report builder part 4 (ANL-07; report-builder-design.md §2.2): calculated metrics. A company adds a metric from the
// standard ones with a formula of metric keys, numbers and + − × ÷ (and brackets). This small parser is the only thing
// that reads a formula: never eval, never SQL, no functions, no names outside the standard metric list. A calculated
// metric is a MetricDef like any other, so the same scoped rows, field gates and suppression apply to it unchanged.
import { STANDARD_METRICS, metricOf, type EventRow, type HeadRow, type MetricDef, type Source, type Unit } from './metric-rules';

export class FormulaError extends Error {}

export const CALC_LIMITS = { chars: 300, inputs: 5, tokens: 60, depth: 10, perCompany: 100 } as const;
export const CALC_UNITS: readonly Unit[] = ['number', 'percent', 'days', 'people', 'count'];
/** Headcount is counted over the same people as any source (its month-end heads), so it may join any of them. */
const HEADCOUNT = 'workforce.headcount';

export type Node = { n: number } | { key: string } | { neg: Node } | { op: '+' | '-' | '*' | '/'; a: Node; b: Node };
type Tok = { t: 'num'; v: number } | { t: 'key'; v: string } | { t: 'op'; v: '+' | '-' | '*' | '/' } | { t: '(' } | { t: ')' };

const OPS: Record<string, '+' | '-' | '*' | '/'> = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', '/': '/', '÷': '/' };

function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (/\s/.test(ch)) i++;
    else if (ch in OPS) (out.push({ t: 'op', v: OPS[ch]! }), i++);
    else if (ch === '(' || ch === ')') (out.push({ t: ch }), i++);
    else {
      const num = /^\d+(\.\d+)?/.exec(text.slice(i));
      const key = /^[a-z]+\.[a-z_]+/.exec(text.slice(i));
      if (num) (out.push({ t: 'num', v: Number(num[0]) }), (i += num[0].length));
      else if (key) (out.push({ t: 'key', v: key[0] }), (i += key[0].length));
      else throw new FormulaError(`The formula has something we don't know at "${text.slice(i, i + 12)}". Use metric keys, numbers and + − × ÷.`);
    }
    if (out.length > CALC_LIMITS.tokens) throw new FormulaError(`The formula is too long (at most ${CALC_LIMITS.tokens} parts).`);
  }
  return out;
}

/** Parses a formula against the standard metrics; refuses anything else with the reason. */
export function parseFormula(text: string): { ast: Node; inputs: string[] } {
  if (typeof text !== 'string' || !text.trim()) throw new FormulaError('Enter a formula.');
  if (text.length > CALC_LIMITS.chars) throw new FormulaError(`The formula is too long (at most ${CALC_LIMITS.chars} characters).`);
  const ts = tokens(text);
  let p = 0;
  const inputs = new Set<string>();
  const expr = (depth: number): Node => {
    if (depth > CALC_LIMITS.depth) throw new FormulaError(`The formula nests too deep (at most ${CALC_LIMITS.depth} brackets).`);
    let a = term(depth);
    for (let t = ts[p]; t?.t === 'op' && (t.v === '+' || t.v === '-'); t = ts[p]) (p++, (a = { op: t.v, a, b: term(depth) }));
    return a;
  };
  const term = (depth: number): Node => {
    let a = unary(depth);
    for (let t = ts[p]; t?.t === 'op' && (t.v === '*' || t.v === '/'); t = ts[p]) (p++, (a = { op: t.v, a, b: unary(depth) }));
    return a;
  };
  const unary = (depth: number): Node => {
    const t = ts[p];
    if (t?.t === 'op' && t.v === '-') return (p++, { neg: unary(depth + 1) });
    return atom(depth);
  };
  const atom = (depth: number): Node => {
    const t = ts[p++];
    if (!t) throw new FormulaError('The formula ends too soon.');
    if (t.t === 'num') return { n: t.v };
    if (t.t === 'key') {
      // Only standard metrics: a calculated metric is never an input (no chains, no loops).
      if (!metricOf(t.v)) throw new FormulaError(`${t.v} is not a standard metric.`);
      inputs.add(t.v);
      return { key: t.v };
    }
    if (t.t === '(') {
      const inner = expr(depth + 1);
      if (ts[p++]?.t !== ')') throw new FormulaError('A bracket is not closed.');
      return inner;
    }
    throw new FormulaError(t.t === ')' ? 'A bracket closes that was never opened.' : 'Two signs in a row.');
  };
  const ast = expr(0);
  if (p < ts.length) throw new FormulaError(ts[p]!.t === ')' ? 'A bracket closes that was never opened.' : 'Put a sign between two parts.');
  if (!inputs.size) throw new FormulaError('Use at least one metric.');
  if (inputs.size > CALC_LIMITS.inputs) throw new FormulaError(`Use at most ${CALC_LIMITS.inputs} metrics.`);
  return { ast, inputs: [...inputs] };
}

/** The value, or null when an input has none, a division is by zero or the result is not a number. */
export function evaluate(ast: Node, values: Record<string, number | null>): number | null {
  const go = (x: Node): number | null => {
    if ('n' in x) return x.n;
    if ('key' in x) return values[x.key] ?? null;
    if ('neg' in x) {
      const v = go(x.neg);
      return v === null ? null : -v;
    }
    const a = go(x.a);
    const b = go(x.b);
    if (a === null || b === null) return null;
    if (x.op === '/' && b === 0) return null;
    return x.op === '+' ? a + b : x.op === '-' ? a - b : x.op === '*' ? a * b : a / b;
  };
  const v = go(ast);
  return v === null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100;
}

/**
 * The one source a calculated metric's rows come from: every input's, with Headcount allowed beside any of them
 * (counted over the same month-end people). Metrics from two different sources would count different people.
 */
export function sourceOfInputs(inputs: readonly string[]): Source {
  const sources = [...new Set(inputs.filter((k) => k !== HEADCOUNT).map((k) => metricOf(k)!.source))];
  if (sources.length > 1) throw new FormulaError('Use metrics of one area (with Headcount if you need it): they must count the same people.');
  return sources[0] ?? 'workforce';
}

/** Answer 2.2: inherited from the most restrictive input; may be raised, never lowered. */
export function inheritedSensitivity(inputs: readonly string[]): 'Internal' | 'Confidential' {
  return inputs.some((k) => metricOf(k)?.sensitivity === 'Confidential') ? 'Confidential' : 'Internal';
}

/** The keys a calculated metric needs: every input's (a person sees it only when they hold all of them). */
export const keysOfInputs = (inputs: readonly string[]) => [...new Set(inputs.map((k) => metricOf(k)!.scopeKey))];

export interface CalcVersion {
  key: string;
  name: string;
  description: string;
  formula: string;
  unit: Unit;
  version: number;
  sensitivity: 'Internal' | 'Confidential';
  owner: string;
  /** The standard metric versions this version was built on (metric_versions.inputs). */
  inputs?: Record<string, number>;
}

/** A published version as a MetricDef: its value is the formula over the inputs' values on the very same rows. */
export function calcMetric(v: CalcVersion): MetricDef & { keys: string[]; calculated: true; newerInputs: boolean } {
  const { ast, inputs } = parseFormula(v.formula);
  const source = sourceOfInputs(inputs);
  const defs = inputs.map((k) => metricOf(k)!);
  const lead = defs.find((d) => d.key !== HEADCOUNT) ?? defs[0]!;
  return {
    key: v.key,
    name: v.name,
    domain: 'Calculated',
    definition: v.description,
    formula: v.formula,
    unit: v.unit,
    version: v.version,
    sensitivity: v.sensitivity,
    owner: v.owner,
    scopeKey: lead.scopeKey,
    source,
    // Part 5 verify MUST 2: a figure from events needs its people behind it, through every input.
    minPeopleFromEvents: defs.some((d) => d.minPeopleFromEvents) || undefined,
    thinInputs: defs,
    keys: keysOfInputs(inputs),
    calculated: true,
    // A standard input changed since this version was built: its figures follow the input's new definition, so they
    // are flagged "newer definition" (never changed silently).
    newerInputs: Object.entries(v.inputs ?? {}).some(([k, ver]) => metricOf(k) !== undefined && metricOf(k)!.version !== ver),
    value: (days: readonly string[], heads: readonly HeadRow[], events: readonly EventRow[]) =>
      evaluate(ast, Object.fromEntries(defs.map((d) => [d.key, d.key === HEADCOUNT && source !== 'workforce' ? d.value(days, heads, []) : d.value(days, heads, events)]))),
  };
}

/** `custom.<slug>` from a name: lower case words joined by _, never a standard key. */
export function calcKeyOf(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  if (slug.length < 2) throw new FormulaError('Give the metric a name with at least two letters.');
  const key = `custom.${slug}`;
  if (STANDARD_METRICS.some((m) => m.key === key)) throw new FormulaError('That name is taken by a standard metric.');
  return key;
}
