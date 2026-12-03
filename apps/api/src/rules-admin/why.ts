import type { FieldDef, TraceRow, Value } from '../rules-engine/conditions';

// Platform tools group 3 part 3 (PLT-37 "why"): a rule trace in words, one step per condition, for the Why panel.
// Choice values show their names, never ids. With hideActual the step leaves out what the record held (a record the
// reader may not open, or a private one).
export interface WhyStep {
  text: string;
  kind: 'rule' | 'lookup';
}

const OP: Record<string, string> = { is: 'is', is_not: 'is not', one_of: 'is one of', gt: 'is more than', lt: 'is less than', between: 'is between', contains: 'contains', empty: 'is empty' };

export function explain(trace: readonly TraceRow[], fields: readonly FieldDef[], o: { hideActual?: boolean } = {}): WhyStep[] {
  const names = new Map(fields.flatMap((f) => (f.options ?? []).map((x) => [`${f.key}|${x.value}`, x.label] as const)));
  const show = (key: string, v: Value): string => (v === null || v === '' ? 'none' : Array.isArray(v) ? v.map((x) => show(key, x)).join(', ') : (names.get(`${key}|${v}`) ?? String(v)));
  return trace.slice(0, 40).map((t) => {
    const want = t.operator === 'empty' ? '' : ` ${show(t.field, t.expected)}`;
    const saw = o.hideActual ? '' : ` (here: ${show(t.field, t.actual)})`;
    return { kind: t.field.startsWith('lk_') ? 'lookup' : 'rule', text: `${t.label} ${OP[t.operator] ?? t.operator}${want}: ${t.pass ? 'yes' : 'no'}${saw}.` };
  });
}
