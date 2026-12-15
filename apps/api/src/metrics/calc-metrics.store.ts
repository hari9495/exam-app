import type { Tx } from '../org-structure/org-structure.service';
import { calcMetric, type CalcVersion } from './calc-metrics';
import type { MetricDef, Unit } from './metric-rules';

// Report builder part 4: reading a company's calculated metrics as MetricDefs (shared by the explorer, the builder and
// the catalogue; a file of its own so the services do not import each other).
type Sens = 'Internal' | 'Confidential';
export type Calc = MetricDef & { keys: string[]; calculated: true; newerInputs: boolean };

/** The keys a metric needs: a calculated metric's inputs', or the standard metric's own. */
export const keysOf = (m: MetricDef): string[] => (m as Partial<Calc>).keys ?? [m.scopeKey];

/** A company's calculated metrics, read once per request: one at a version, the published ones, or a report's pins. */
export interface CalcLookup {
  /** At `version`, or (none) its current published version. */
  get(key: string, version?: number): Calc | undefined;
  published: Calc[];
  /** Exactly the versions a saved report pinned (published or retired since: the report keeps its numbers). */
  pinned(pins: Record<string, number>): Calc[];
}
export async function calcLookup(tx: Tx, org: string): Promise<CalcLookup> {
  const defs = await tx.metricDefinition.findMany({ where: { organizationId: org } });
  const vers = defs.length ? await tx.metricVersion.findMany({ where: { organizationId: org } }) : [];
  const owners = await names(tx, org, defs.map((d) => d.ownerUserId));
  const get = (key: string, version?: number) => {
    const d = defs.find((x) => x.key === key);
    if (!d) return undefined;
    const want = version ?? (d.status === 'published' ? d.currentVersion : 0);
    const ver = vers.find((x) => x.metricId === d.id && x.version === want);
    return ver ? calcMetric(versionOf(d, ver, owners)) : undefined;
  };
  const some = (xs: (Calc | undefined)[]) => xs.filter((x): x is Calc => Boolean(x));
  return {
    get,
    published: some(defs.filter((d) => d.status === 'published').map((d) => get(d.key))),
    pinned: (pins) => some(Object.entries(pins).filter(([k]) => k.startsWith('custom.')).map(([k, ver]) => get(k, ver))),
  };
}

/** The company's published calculated metrics as MetricDefs. */
export async function calcDefs(tx: Tx, org: string): Promise<Calc[]> {
  return (await calcLookup(tx, org)).published;
}

const versionOf = (d: { key: string; name: string; ownerUserId: string }, ver: { formula: string; unit: string; description: string; sensitivity: string; version: number; inputs: unknown }, owners: Map<string, string>): CalcVersion => ({
  key: d.key,
  name: d.name,
  description: ver.description,
  formula: ver.formula,
  unit: ver.unit as Unit,
  version: ver.version,
  sensitivity: ver.sensitivity as Sens,
  owner: owners.get(d.ownerUserId) ?? 'Someone who left',
  inputs: (ver.inputs ?? {}) as Record<string, number>,
});

export async function names(tx: Tx, org: string, ids: (string | null)[]): Promise<Map<string, string>> {
  const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!want.length) return new Map();
  const users = await tx.user.findMany({ where: { organizationId: org, id: { in: want } }, select: { id: true, name: true, email: true } });
  return new Map(users.map((u) => [u.id, u.name?.trim() || u.email]));
}

