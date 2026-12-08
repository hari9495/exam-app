// Item 103 part 6 (PLT-25; design note custom-objects-design.md section 5 "Packages"): a versioned JSON bundle of
// object definitions, never records. A bundle exported from one company (the sandbox) is added to another as a
// package; its diff against that company's objects is shown; one System Admin asks for promotion and a second one
// promotes it. Promotion writes the objects' drafts (through the same checks as a person's draft); each object is
// then published as any other (a loosening there still needs the second person).
import { RuleError } from '../rules-engine/conditions';
import { OBJECT_KEY, OBJECT_LIMITS, SCOPE_MODELS, checkObjectSettings, classifyChange, parseObjectDefinition, type ArchivedField, type ObjectDefinition, type ScopeModel } from './object-rules';

export const PACKAGE_FORMAT = 'yukthix.objects';
export const PACKAGE_FORMAT_VERSION = 1;
const NAME = /^[^<>]{2,80}$/;
const VERSION = /^[0-9A-Za-z][0-9A-Za-z._-]{0,29}$/;

export interface BundleObject {
  key: string;
  label: string;
  pluralLabel: string;
  description: string | null;
  scopeModel: ScopeModel;
  personField: string | null;
  titleField: string | null;
  selfService: boolean;
  /** The definition as the builder's draft keeps it (sections and rules). */
  definition: Record<string, unknown>;
}
export interface Bundle {
  format: typeof PACKAGE_FORMAT;
  formatVersion: number;
  name: string;
  version: string;
  exportedAt: string;
  objects: BundleObject[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, what: string, re: RegExp) => {
  if (typeof v !== 'string' || !re.test(v.trim())) throw new RuleError(`The package's ${what} is missing or not valid.`);
  return v.trim();
};
const keyOrNull = (v: unknown, what: string) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !OBJECT_KEY.test(v)) throw new RuleError(`The package's ${what} is not a field's API name.`);
  return v;
};

/** Checks an uploaded bundle as a whole (untrusted: every object goes through the draft's own parser). */
export function parseBundle(input: unknown): { bundle: Bundle; defs: Map<string, ObjectDefinition> } {
  if (!isObj(input) || input.format !== PACKAGE_FORMAT) throw new RuleError('This is not a YukthiX objects package.');
  if (input.formatVersion !== PACKAGE_FORMAT_VERSION) throw new RuleError(`This package is format ${String(input.formatVersion)}; this company reads format ${PACKAGE_FORMAT_VERSION}.`);
  const name = text(input.name, 'name', NAME);
  const version = text(input.version, 'version', VERSION);
  if (!Array.isArray(input.objects) || !input.objects.length) throw new RuleError('The package holds no objects.');
  if (input.objects.length > OBJECT_LIMITS.activeObjects) throw new RuleError(`A package holds up to ${OBJECT_LIMITS.activeObjects} objects.`);
  const defs = new Map<string, ObjectDefinition>();
  const objects = input.objects.map((raw): BundleObject => {
    if (!isObj(raw)) throw new RuleError('An object in the package is not in the expected shape.');
    if (typeof raw.key !== 'string' || !OBJECT_KEY.test(raw.key)) throw new RuleError("An object's API name in the package is not valid.");
    const key = raw.key;
    if (defs.has(key)) throw new RuleError(`"${key}" is in the package twice.`);
    if (!(SCOPE_MODELS as readonly string[]).includes(raw.scopeModel as string)) throw new RuleError(`"${key}": who sees the records is not valid.`);
    if (!isObj(raw.definition)) throw new RuleError(`"${key}": the definition is missing.`);
    const o: BundleObject = {
      key,
      label: text(raw.label, `label of "${key}"`, NAME),
      pluralLabel: text(raw.pluralLabel, `plural label of "${key}"`, NAME),
      description: typeof raw.description === 'string' && raw.description.trim() ? raw.description.trim().slice(0, 500) : null,
      scopeModel: raw.scopeModel as ScopeModel,
      personField: keyOrNull(raw.personField, `person field of "${key}"`),
      titleField: keyOrNull(raw.titleField, `title field of "${key}"`),
      selfService: raw.selfService === true,
      definition: { sections: raw.definition.sections ?? [], rules: raw.definition.rules ?? [] },
    };
    try {
      const def = parseObjectDefinition(o.definition);
      if (!def.fields.length) throw new RuleError('it has no fields');
      checkObjectSettings(def, o);
      defs.set(key, def);
    } catch (e) {
      throw new RuleError(`"${o.label}": ${(e as Error).message}`);
    }
    return o;
  });
  // A link goes to another object of the package (or one the company has: checked in the diff and on publish).
  return { bundle: { format: PACKAGE_FORMAT, formatVersion: PACKAGE_FORMAT_VERSION, name, version, exportedAt: typeof input.exportedAt === 'string' ? input.exportedAt.slice(0, 40) : '', objects }, defs };
}

/** What the company has of one object (its published version, if any). */
export interface TargetObject {
  status: string;
  label: string;
  published: ObjectDefinition | null;
  archived: ArchivedField[];
  settings: { scopeModel: string; personField: string | null; titleField: string | null };
  /** Review B: shown in the diff (promotion writes them at once). */
  pluralLabel: string;
  description: string | null;
  selfService: boolean;
  /** Review E: the draft holds edits not yet published (promotion would overwrite them: refused). */
  draftEdited: boolean;
}
export interface DiffRow { field: string; before: string | null; after: string | null }
export interface ObjectDiff {
  key: string;
  label: string;
  change: 'new' | 'changed' | 'same' | 'retired';
  rows: DiffRow[];
  /** Publishing this needs a second person (class loosened, scope model or person changed). */
  secondPerson: string[];
  /** Publishing this will be refused as it stands (a type change that is not a widening, a link to nothing). */
  refused: string[];
}

/**
 * Review G: form-rule conditions on a person, location, cost-centre or linked-record field (or the requester's place)
 * compare with record ids of the company the package came from: they mean nothing in another company.
 */
export function companyValues(def: ObjectDefinition): string[] {
  const byKey = new Map(def.fields.map((f) => [f.key, f]));
  const out: string[] = [];
  const walk = (g: { items?: unknown[] } | undefined) => {
    for (const it of g?.items ?? []) {
      const x = it as { field?: string; value?: unknown; items?: unknown[] };
      if (Array.isArray(x.items)) walk(x);
      else if (x.field && x.value !== null && x.value !== undefined && x.value !== '') {
        const f = byKey.get(x.field);
        if (x.field.startsWith('requester.') || (f && ['person', 'location', 'cost_centre', 'record'].includes(f.type))) out.push(f?.label ?? x.field);
      }
    }
  };
  for (const r of def.form.rules ?? []) walk(r.when as never);
  return [...new Set(out)];
}

const describe = (f: ObjectDefinition['fields'][number]) => [f.type, f.dataClass, f.statutory && 'statutory', f.unique && 'unique', f.indexed && 'indexed', f.relation && `links to ${f.relation.to}`].filter(Boolean).join(' · ');

/** The package against the company's objects, object by object and field by field. */
export function diffBundle(bundle: Bundle, defs: Map<string, ObjectDefinition>, target: Map<string, TargetObject>, published: Set<string>): ObjectDiff[] {
  const inPackage = new Set(bundle.objects.map((o) => o.key));
  return bundle.objects.map((o): ObjectDiff => {
    const def = defs.get(o.key)!;
    const t = target.get(o.key);
    const refused = def.fields.filter((f) => f.relation && !inPackage.has(f.relation.to) && !published.has(f.relation.to)).map((f) => `"${f.label}" links to "${f.relation!.to}", which this company does not have`);
    const values = companyValues(def);
    if (values.length) refused.push(`A form rule compares ${values.map((v) => `"${v}"`).join(', ')} with a value from the company the package came from: set it again here`);
    if (!t) return { key: o.key, label: o.label, change: 'new', rows: [{ field: `Object · ${o.label}`, before: null, after: `New · ${def.fields.length} fields · ${o.scopeModel.replace('_', ' ')}` }], secondPerson: [], refused };
    if (t.status === 'retired') return { key: o.key, label: o.label, change: 'retired', rows: [], secondPerson: [], refused: [`"${t.label}" is retired here: it is left as it is`] };
    const before = new Map((t.published?.fields ?? []).map((f) => [f.key, f]));
    const rows: DiffRow[] = t.label !== o.label ? [{ field: 'Object · name', before: t.label, after: o.label }] : [];
    if (t.pluralLabel !== o.pluralLabel) rows.push({ field: 'Object · plural name', before: t.pluralLabel, after: o.pluralLabel });
    if ((t.description ?? null) !== (o.description ?? null)) rows.push({ field: 'Object · description', before: t.description, after: o.description });
    // Review B: self-service is written at promotion, not at publish: always its own row.
    if (t.selfService !== o.selfService) rows.push({ field: 'Setting · people add their own records', before: t.selfService ? 'On' : 'Off', after: o.selfService ? 'On' : 'Off' });
    if (t.draftEdited) refused.push(`"${t.label}" has draft changes not yet published: publish or undo them before promoting`);
    for (const f of def.fields) {
      const b = before.get(f.key);
      if (!b) rows.push({ field: `Field · ${f.label}`, before: null, after: describe(f) });
      else if (describe(b) !== describe(f) || b.label !== f.label) rows.push({ field: `Field · ${f.label}`, before: `${b.label} · ${describe(b)}`, after: `${f.label} · ${describe(f)}` });
    }
    for (const b of before.values()) if (!def.fields.some((f) => f.key === b.key)) rows.push({ field: `Field · ${b.label}`, before: describe(b), after: null });
    const s = { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField };
    for (const k of ['scopeModel', 'personField', 'titleField'] as const) if ((t.settings[k] ?? null) !== (s[k] ?? null)) rows.push({ field: `Setting · ${k === 'scopeModel' ? 'who sees the records' : k === 'personField' ? 'the person' : 'the title'}`, before: t.settings[k], after: s[k] });
    let secondPerson: string[] = [];
    if (t.published) {
      try {
        secondPerson = classifyChange(t.published, def, t.archived, { before: t.settings, after: s }).secondPerson;
      } catch (e) {
        refused.push((e as Error).message);
      }
    }
    return { key: o.key, label: o.label, change: rows.length ? 'changed' : 'same', rows, secondPerson, refused };
  });
}
