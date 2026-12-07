import { parseObjectDefinition, type ObjectDefinition, type ObjectField } from '../custom-objects/object-rules';
import type { Tx } from '../org-structure/org-structure.service';
import { DIM_WORDS, type EventRow, type MetricDef } from './metric-rules';
import type { ObjectMetric, ReportSource } from './report-rules';

// Report builder part 5 (report-builder-design.md §8; custom-objects-design.md §5 "Reports"): each published object
// that is not restricted is a source of its own, with its own view key (obj.<key>.view) whose scope cuts its records.
// Figures only (rows stay in the object's own list, through its redaction step). Only Public and Internal fields, never
// statutory, can be a figure (number fields, summed) or a grouping (choice and yes/no fields).

/** A field a report may use: Public or Internal, not statutory. */
export const reportable = (f: Pick<ObjectField, 'dataClass' | 'statutory'>) => (f.dataClass === 'public' || f.dataClass === 'internal') && !f.statutory;

const sum = (rows: readonly EventRow[], kind: string) => Math.round(rows.filter((r) => r.kind === kind).reduce((t, r) => t + r.weight, 0) * 100) / 100;

/** The object's report source and its figures (unversioned: they follow the published definition). */
export function objectSource(o: { key: string; pluralLabel: string; scopeModel: string }, def: ObjectDefinition): ObjectMetric[] {
  if (o.scopeModel === 'restricted') return [];
  const scopeKey = `obj.${o.key}.view`;
  const metricSource = `object:${o.key}` as const;
  const base = { version: 1, sensitivity: 'Internal' as const, owner: 'YukthiX', scopeKey, source: metricSource, domain: o.pluralLabel, minPeopleFromEvents: true as const };
  const metrics: MetricDef[] = [
    { ...base, key: `object.${o.key}.records`, name: `${o.pluralLabel} added`, definition: `${o.pluralLabel} added in the period.`, formula: 'count(records created in the period)', unit: 'count', eventKinds: ['record'], value: (_d, _h, e) => e.filter((r) => r.kind === 'record').length },
    ...def.fields
      .filter((f) => reportable(f) && f.type === 'number')
      .map((f): MetricDef => ({ ...base, key: `object.${o.key}.sum.${f.key}`, name: `${f.label} (total)`, definition: `The total of ${f.label} on ${o.pluralLabel.toLowerCase()} added in the period.`, formula: `sum(${f.key})`, unit: 'number', eventKinds: [f.key], value: (_d, _h, e) => sum(e, f.key) })),
  ];
  const options = new Map(def.form.sections.flatMap((x) => x.fields).map((f) => [f.key, f.options ?? []]));
  const groupable = def.fields.filter((f) => reportable(f) && (f.type === 'choice' || f.type === 'checkbox'));
  const source: ReportSource = {
    key: `object:${o.key}`,
    label: o.pluralLabel,
    metricSource,
    rows: 'events',
    scopeKey,
    recordKeys: [],
    measures: metrics.map((m) => m.key),
    own: [],
    columns: [
      ...(['entity', 'department', 'location'] as const).map((d) => ({ key: d, label: DIM_WORDS[d], governed: false, dim: true })),
      ...groupable.map((f) => ({ key: `objf:${o.key}.${f.key}`, label: f.label, governed: false, dim: true })),
    ],
    // The choices a filter offers (the options, never anyone's value).
    choices: Object.fromEntries(
      groupable.map((f) => [`objf:${o.key}.${f.key}`, f.type === 'checkbox' ? [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] : (options.get(f.key) ?? []).map((x) => ({ value: x.value, label: x.label }))]),
    ),
  };
  return metrics.map((m) => ({ ...m, reportSource: source }));
}

/** The company's object sources: published objects that are not restricted (definitions only, never a record). */
export async function objectMetrics(tx: Tx, org: string): Promise<ObjectMetric[]> {
  const objs = await tx.customObject.findMany({ where: { organizationId: org, status: 'active', publishedVersion: { not: null }, scopeModel: { not: 'restricted' } }, orderBy: { label: 'asc' } });
  if (!objs.length) return [];
  const vers = await tx.customObjectVersion.findMany({ where: { organizationId: org, OR: objs.map((o) => ({ objectId: o.id, version: o.publishedVersion! })) } });
  return objs.flatMap((o) => {
    const v = vers.find((x) => x.objectId === o.id);
    return v ? objectSource(o, parseObjectDefinition(v.definition)) : [];
  });
}
