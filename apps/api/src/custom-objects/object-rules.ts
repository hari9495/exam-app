import { RuleError } from '../rules-engine/conditions';
import { parseForm, resolveForm, type Answers, type FormDef, type FormField, type FormFieldType, type FormRule } from '../rules-engine/forms';
import { maskValue, type FieldClass, type GovernedField, type Level } from '../field-access/field-access-rules';

// Item 103 part 1 (custom objects; design note custom-objects-design.md, founder answers 3037, 3072, 3073): the pure
// rules. A definition is the P18 forms engine's form (one parser, parseForm) plus, per field, its data class, whether it
// is statutory, unique or indexed. Values are checked by the forms engine's checkAnswers on every write. Every object
// field is a governed field of field access (item 106): the same caps, second person and floors.

export const OBJECT_LIMITS = {
  activeObjects: 30,
  fields: 200,
  options: 200,
  indexed: 4,
  unique: 3,
  floored: 10, // Special and statutory fields
  records: 100_000,
  recordBytes: 64 * 1024,
  relations: 10, // links to other objects' records
  files: 10, // file fields (one file each)
} as const;

export const SCOPE_MODELS = ['follows_person', 'owner', 'entity', 'restricted'] as const;
export type ScopeModel = (typeof SCOPE_MODELS)[number];
export const DATA_CLASSES = ['public', 'internal', 'personal', 'confidential', 'special'] as const;
export type DataClass = (typeof DATA_CLASSES)[number];
/** The forms engine's types, without the desk's own pickers; part 2 adds a link to another object's record and a file. */
export const OBJECT_FIELD_TYPES = ['text', 'textarea', 'number', 'email', 'phone', 'url', 'date', 'choice', 'multi_choice', 'checkbox', 'person', 'location', 'cost_centre', 'formula', 'record', 'file'] as const;
/** Types whose masked value is a fixed mark (the last four of an id, a date or a choice would be the value itself). */
const FIXED_MASK: FormFieldType[] = ['date', 'choice', 'multi_choice', 'checkbox', 'number', 'person', 'location', 'cost_centre', 'record', 'file'];
export const OBJECT_KEY = /^[a-z][a-z0-9_]{1,39}$/;
const UNIQUE_TYPES: FormFieldType[] = ['text', 'number', 'email', 'phone'];
const INDEX_SLOT: Partial<Record<FormFieldType, 'text' | 'num' | 'date'>> = { text: 'text', email: 'text', phone: 'text', choice: 'text', number: 'num', date: 'date' };
export type Slot = 'idx_text1' | 'idx_text2' | 'idx_num1' | 'idx_date1';

/** Labels that are Special data whatever the class says (P18 §4.1; the designed builder's sensitive label check). */
const SENSITIVE: [RegExp, string][] = [
  [/health|medical|disab/i, 'health or disability'],
  [/aadhaar|aadhar/i, 'Aadhaar'],
  [/caste|religio/i, 'caste or religion'],
  [/biometric|finger/i, 'biometric'],
];
export const sensitiveCategory = (label: string) => SENSITIVE.find(([re]) => re.test(label))?.[1] ?? null;

export interface ObjectField {
  key: string;
  label: string;
  type: FormFieldType;
  dataClass: DataClass;
  statutory: boolean;
  unique: boolean;
  indexed: boolean;
  slot: Slot | null;
  /** A 'record' field: the object whose records it links to (a lookup; part 2). */
  relation?: { to: string };
}
export interface ObjectDefinition {
  form: FormDef;
  fields: ObjectField[];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Checks a definition: the forms engine checks the form (sections, types, choices, formulas, rules) with the object
 * limits; this adds the class, statutory, unique and indexed rules. Refused with the limit in the message.
 */
export function parseObjectDefinition(input: unknown): ObjectDefinition {
  if (!isObj(input)) throw new RuleError('The definition is not in the expected shape.');
  const extras = new Map<string, { dataClass: unknown; statutory: unknown; unique: unknown; indexed: unknown; relation: unknown }>();
  const sections = Array.isArray(input.sections) ? input.sections : [];
  const stripped = {
    sections: sections.map((s) => {
      if (!isObj(s) || !Array.isArray(s.fields)) return s;
      return {
        ...s,
        fields: s.fields.map((f) => {
          if (!isObj(f)) return f;
          const { dataClass, statutory, unique, indexed, relation, ...rest } = f;
          if (typeof f.key === 'string') extras.set(f.key, { dataClass, statutory, unique, indexed, relation });
          return rest;
        }),
      };
    }),
    rules: input.rules ?? [],
  };
  const form = parseForm(stripped, { allowFiles: true, allowRecords: true, limits: { fields: OBJECT_LIMITS.fields, options: OBJECT_LIMITS.options } });
  const all = form.sections.flatMap((s) => s.fields);
  const fields: ObjectField[] = all
    .filter((f) => f.type !== 'separator')
    .map((f) => {
      if (!(OBJECT_FIELD_TYPES as readonly string[]).includes(f.type)) throw new RuleError(`"${f.label}": this type is not offered on objects yet.`);
      const x = extras.get(f.key) ?? { dataClass: undefined, statutory: undefined, unique: undefined, indexed: undefined, relation: undefined };
      const dataClass = (x.dataClass ?? 'internal') as DataClass;
      if (!(DATA_CLASSES as readonly string[]).includes(dataClass)) throw new RuleError(`"${f.label}": choose a data class.`);
      const cat = sensitiveCategory(f.label);
      if (cat && dataClass !== 'special') throw new RuleError(`"${f.label}" looks like ${cat} data: set its class to Special.`);
      const statutory = x.statutory === true;
      const unique = x.unique === true;
      const indexed = x.indexed === true;
      const level = DATA_CLASSES.indexOf(dataClass);
      if (unique && (!UNIQUE_TYPES.includes(f.type) || level >= DATA_CLASSES.indexOf('personal'))) throw new RuleError(`"${f.label}": only a Public or Internal text, number, email or phone field can be unique.`);
      if (indexed && (!INDEX_SLOT[f.type] || dataClass === 'confidential' || dataClass === 'special' || statutory)) throw new RuleError(`"${f.label}": only a text, choice, number or date field below Confidential can be filtered on.`);
      if ((dataClass === 'special' || statutory) && f.type === 'formula') throw new RuleError(`"${f.label}": a formula cannot be Special or statutory.`);
      // A link or a file is an id: encrypting it hides nothing, so such a field is at most Confidential (its file's own
      // access follows the field: a viewer below View on the field never opens the file).
      if ((dataClass === 'special' || statutory) && (f.type === 'record' || f.type === 'file')) throw new RuleError(`"${f.label}": a link or a file is at most Confidential.`);
      let relation: ObjectField['relation'];
      if (f.type === 'record') {
        const to = isObj(x.relation) ? x.relation.to : undefined;
        if (typeof to !== 'string' || !OBJECT_KEY.test(to)) throw new RuleError(`"${f.label}": choose the object it links to.`);
        relation = { to };
      } else if (x.relation !== undefined) throw new RuleError(`"${f.label}": only a link field links to another object.`);
      return { key: f.key, label: f.label, type: f.type, dataClass, statutory, unique, indexed, slot: null, ...(relation ? { relation } : {}) };
    });
  const count = (p: (f: ObjectField) => boolean) => fields.filter(p).length;
  if (count((f) => f.indexed) > OBJECT_LIMITS.indexed) throw new RuleError(`An object has up to ${OBJECT_LIMITS.indexed} fields to filter on.`);
  if (count((f) => f.unique) > OBJECT_LIMITS.unique) throw new RuleError(`An object has up to ${OBJECT_LIMITS.unique} unique fields.`);
  if (count((f) => f.dataClass === 'special' || f.statutory) > OBJECT_LIMITS.floored) throw new RuleError(`An object has up to ${OBJECT_LIMITS.floored} Special or statutory fields.`);
  if (count((f) => f.type === 'record') > OBJECT_LIMITS.relations) throw new RuleError(`An object has up to ${OBJECT_LIMITS.relations} links to other objects.`);
  if (count((f) => f.type === 'file') > OBJECT_LIMITS.files) throw new RuleError(`An object has up to ${OBJECT_LIMITS.files} file fields.`);
  // A formula that reads a Special or statutory field would give it away (3072: never searchable or reported either).
  const floored = new Set(fields.filter((f) => f.dataClass === 'special' || f.statutory).map((f) => f.key));
  const refs = (x: NonNullable<FormField['formula']>): string[] => x.args.flatMap((a) => ('op' in a ? refs(a) : 'field' in a ? [a.field] : []));
  for (const f of all) if (f.formula && refs(f.formula).some((k) => floored.has(k))) throw new RuleError(`"${f.label}": a formula cannot read a Special or statutory field.`);
  // Indexed fields fill the typed slots: two text, one number, one date.
  const free: Record<'text' | 'num' | 'date', Slot[]> = { text: ['idx_text1', 'idx_text2'], num: ['idx_num1'], date: ['idx_date1'] };
  for (const f of fields.filter((x) => x.indexed)) {
    const slot = free[INDEX_SLOT[f.type]!].shift();
    if (!slot) throw new RuleError(`"${f.label}": up to two text, one number and one date field can be filtered on.`);
    f.slot = slot;
  }
  return { form, fields };
}

/** The object settings checked against its definition: the person field and the title field. */
export function checkObjectSettings(def: ObjectDefinition, o: { scopeModel: ScopeModel; personField: string | null; titleField: string | null }) {
  const byKey = new Map(def.fields.map((f) => [f.key, f]));
  if (o.personField) {
    const f = byKey.get(o.personField);
    if (!f || f.type !== 'person') throw new RuleError('The person a record is about must be a Person field of the object.');
  }
  if (o.scopeModel === 'follows_person' && !o.personField) throw new RuleError('"Follows the person" needs the Person field the record is about.');
  if (o.titleField) {
    const f = byKey.get(o.titleField);
    if (!f || !['text', 'choice', 'number', 'date', 'email'].includes(f.type) || (f.dataClass !== 'public' && f.dataClass !== 'internal') || f.statutory)
      throw new RuleError('The title must be a Public or Internal text, choice, number or date field (lists and search show it).');
  }
}

/** The keys generated for an object (Roles & access offers them under the object's name). */
export const OBJECT_ACTIONS = ['view', 'create', 'edit', 'delete', 'special'] as const;
export type ObjectAction = (typeof OBJECT_ACTIONS)[number];
export const objectKey = (objectKey: string, action: ObjectAction) => `obj.${objectKey}.${action}`;
export const OBJECT_PERMISSION = /^obj\.([a-z][a-z0-9_]{1,39})\.(view|create|edit|delete|special)$/;

/** An object field as a governed field of field access (item 106): its key, class, floor and the key that opens it. */
export function objectGovernedField(object: { key: string; label: string }, f: ObjectField): GovernedField {
  return {
    key: `obj:${object.key}.${f.key}`,
    label: f.label,
    group: object.label,
    cls: f.dataClass as FieldClass,
    statutory: f.statutory || undefined,
    floorKey: objectKey(object.key, 'special'),
    baseKeys: [objectKey(object.key, 'view')],
    fixedMask: FIXED_MASK.includes(f.type),
  };
}

/** Where a field's value is kept: Confidential and Special apart, in `protected` (Special encrypted). */
export const isProtected = (f: Pick<ObjectField, 'dataClass'>) => f.dataClass === 'confidential' || f.dataClass === 'special';

/**
 * The ONE redaction step every channel calls (design note §4): a field the gate hides is left out; a masked one is
 * cut on the server (the last four, or a fixed mark for dates, choices and numbers); the channel's own ceiling applies
 * on top. `levelOf` is the viewer's level on each field after the gate.
 */
export function redactRecord(def: ObjectDefinition, values: Record<string, unknown>, levelOf: (f: ObjectField) => Level, ceiling: DataClass = 'special'): { values: Record<string, unknown>; levels: Record<string, Level> } {
  const out: Record<string, unknown> = {};
  const levels: Record<string, Level> = {};
  const top = DATA_CLASSES.indexOf(ceiling);
  for (const f of def.fields) {
    const level: Level = DATA_CLASSES.indexOf(f.dataClass) > top ? 'hidden' : levelOf(f);
    levels[f.key] = level;
    if (level === 'hidden') continue;
    const v = values[f.key];
    if (v === undefined || v === null) {
      out[f.key] = null;
      continue;
    }
    // A Special value comes in already masked (its stored mark): kept as it is, never masked twice.
    if (level === 'masked' && f.dataClass === 'special' && typeof v === 'string' && v.startsWith('••••')) out[f.key] = v;
    else if (level === 'masked') {
      const fixed = FIXED_MASK.includes(f.type);
      out[f.key] = maskValue(Array.isArray(v) ? v.join(', ') : String(v), fixed);
    } else out[f.key] = v;
  }
  return { values: out, levels };
}

/** The value kept in the unique index: trimmed and lower case. */
export const uniqueNorm = (v: unknown) => String(v).trim().toLowerCase().slice(0, 300);

// ------------------------------------------------------------------------------------------ layouts (PLT-23)

export const LAYOUT_DEVICES = ['desk', 'phone'] as const;
export type LayoutDevice = (typeof LAYOUT_DEVICES)[number];
export const LAYOUT_LIMITS = { sections: 12, title: 120 } as const;
export interface LayoutSection {
  id: string;
  title: string;
  columns: 1 | 2;
  fields: { key: string; hidden?: boolean; locked?: boolean }[];
}

/**
 * Checks a page layout against the published definition (design note §5): sections in order, each field at most once,
 * hidden or locked. A layout only hides or locks; it never shows a field field access hides (the gate runs after it).
 * A required field is never hidden or locked (the form could not be filled in). Fields left out show in a last section.
 */
export function parseLayout(def: ObjectDefinition, input: unknown): LayoutSection[] {
  if (!Array.isArray(input) || input.length > LAYOUT_LIMITS.sections) throw new RuleError(`A layout has 1 to ${LAYOUT_LIMITS.sections} sections.`);
  if (!input.length) throw new RuleError(`A layout has 1 to ${LAYOUT_LIMITS.sections} sections.`);
  const byKey = new Map(def.fields.map((f) => [f.key, f]));
  const required = new Set(def.form.sections.flatMap((s) => s.fields).filter((f) => f.required).map((f) => f.key));
  const seen = new Set<string>();
  const ids = new Set<string>();
  return input.map((s, i) => {
    if (!isObj(s) || !Array.isArray(s.fields)) throw new RuleError('A section is not in the expected shape.');
    const id = typeof s.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s.id) ? s.id : `s${i + 1}`;
    if (ids.has(id)) throw new RuleError('Two sections share an id.');
    ids.add(id);
    const title = typeof s.title === 'string' ? s.title.trim() : '';
    if (!title || title.length > LAYOUT_LIMITS.title || /[<>]/.test(title)) throw new RuleError(`Give each section a title of up to ${LAYOUT_LIMITS.title} characters (no < or >).`);
    const fields = s.fields.map((x) => {
      if (!isObj(x) || typeof x.key !== 'string' || !byKey.has(x.key)) throw new RuleError('A layout lists a field the object does not have.');
      if (seen.has(x.key)) throw new RuleError(`"${byKey.get(x.key)!.label}" is on the layout twice.`);
      seen.add(x.key);
      const hidden = x.hidden === true;
      const locked = x.locked === true;
      if ((hidden || locked) && required.has(x.key)) throw new RuleError(`"${byKey.get(x.key)!.label}" is required, so it cannot be hidden or locked.`);
      return { key: x.key, ...(hidden ? { hidden } : {}), ...(locked ? { locked } : {}) };
    });
    return { id, title, columns: s.columns === 2 ? 2 : 1, fields } as LayoutSection;
  });
}

/** Part 3: what a layout rule may do (the forms engine's show / hide / require / lock; never set or limit values). */
export const LAYOUT_RULE_ACTIONS = ['show', 'hide', 'require', 'lock'] as const;
export const LAYOUT_RULES_MAX = 40;

/**
 * Part 3 (PLT-23): a layout's rules, checked by the forms engine against the published form (fields and conditions
 * must exist). Only show, hide, require and lock; a required field is never hidden or locked by a rule (as by the layout).
 */
export function parseLayoutRules(def: ObjectDefinition, input: unknown): FormRule[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.length > LAYOUT_RULES_MAX) throw new RuleError(`A layout has up to ${LAYOUT_RULES_MAX} rules.`);
  for (const r of input) {
    if (!isObj(r) || !Array.isArray(r.then)) throw new RuleError('A rule is not in the expected shape.');
    for (const e of r.then) if (!isObj(e) || !(LAYOUT_RULE_ACTIONS as readonly string[]).includes(e.action as string)) throw new RuleError('A layout rule shows, hides, requires or locks a field.');
  }
  const form = parseForm({ sections: def.form.sections, rules: input }, { allowFiles: true, allowRecords: true, limits: { fields: OBJECT_LIMITS.fields, options: OBJECT_LIMITS.options, rules: LAYOUT_RULES_MAX } });
  const required = new Set(def.form.sections.flatMap((s) => s.fields).filter((f) => f.required).map((f) => f.key));
  const label = (k: string) => def.fields.find((f) => f.key === k)?.label ?? k;
  for (const e of form.rules.flatMap((r) => r.then)) if ((e.action === 'hide' || e.action === 'lock') && required.has(e.field)) throw new RuleError(`"${label(e.field)}" is required, so a rule cannot hide or lock it.`);
  // Security review (part 3): a rule may not hang on a Personal, Confidential, Special or statutory answer: what the
  // form shows or locks would tell a viewer about a value they cannot read.
  const fieldsOf = (g: unknown): string[] => (isObj(g) && Array.isArray(g.items) ? g.items.flatMap((x) => (isObj(x) && typeof x.field === 'string' ? [x.field] : fieldsOf(x))) : []);
  for (const r of form.rules)
    for (const k of fieldsOf(r.when)) {
      const f = def.fields.find((x) => x.key === k);
      if (f && (f.dataClass === 'personal' || f.dataClass === 'confidential' || f.dataClass === 'special' || f.statutory)) throw new RuleError(`A rule cannot depend on "${f.label}": it holds Personal or more sensitive data.`);
    }
  return form.rules;
}

/**
 * The fields a layout's rules require and lock for these values (the forms engine decides). Display only otherwise:
 * a rule's hide never removes a value (the record keeps it), and field access still runs after the layout.
 */
export function layoutRuleState(def: ObjectDefinition, rules: readonly FormRule[], values: Answers): { required: Set<string>; locked: Set<string>; hidden: Set<string> } {
  const out = { required: new Set<string>(), locked: new Set<string>(), hidden: new Set<string>() };
  if (!rules.length) return out;
  const { state } = resolveForm({ sections: def.form.sections, rules: [...rules] }, values);
  const formRequired = new Set(def.form.sections.flatMap((s) => s.fields).filter((f) => f.required).map((f) => f.key));
  for (const [k, st] of Object.entries(state)) {
    if (st.required && !formRequired.has(k)) out.required.add(k);
    if (st.locked) out.locked.add(k);
    if (!st.visible) out.hidden.add(k);
  }
  return out;
}

/** The layout to show: the saved one with fields since added (or dropped) brought in line; none saved: the form's sections. */
export function layoutFor(def: ObjectDefinition, saved: LayoutSection[] | null): LayoutSection[] {
  const keys = new Set(def.fields.map((f) => f.key));
  const base: LayoutSection[] = saved?.length
    ? saved.map((s) => ({ ...s, fields: s.fields.filter((f) => keys.has(f.key)) }))
    : def.form.sections.map((s, i) => ({ id: s.id || `s${i + 1}`, title: s.title ?? `Section ${i + 1}`, columns: s.columns, fields: s.fields.filter((f) => keys.has(f.key)).map((f) => ({ key: f.key })) }));
  const placed = new Set(base.flatMap((s) => s.fields.map((f) => f.key)));
  const rest = def.fields.filter((f) => !placed.has(f.key)).map((f) => ({ key: f.key }));
  return rest.length ? [...base, { id: '__rest', title: 'More', columns: 1, fields: rest }] : base;
}

// Part 5 (design note section 7): what a new version does to the records already there.

/** A field removed from a published version: hidden at once, its values kept this long, then stripped. */
export const ARCHIVE_DAYS = 30;
export interface ArchivedField { key: string; type: FormFieldType; label: string; dataClass: DataClass; statutory: boolean; at: string }
/** Types a field widens to in place (its values stay valid as they are, written again as text). */
const WIDENS: Partial<Record<FormFieldType, FormFieldType[]>> = { text: ['textarea'], number: ['text', 'textarea'], date: ['text', 'textarea'] };
export const widens = (from: FormFieldType, to: FormFieldType) => from === to || Boolean(WIDENS[from]?.includes(to));
const RANK = DATA_CLASSES as readonly string[];

export interface VersionChange {
  /** Published fields this version removes (archived). */
  archived: ObjectField[];
  /** Archived fields this version brings back (their values are still there). */
  restored: string[];
  /** Why the version needs a second person (empty: the publisher alone publishes it). */
  secondPerson: string[];
  /** The records must be written again (storage, slots, uniques, title or scope columns change). */
  rewrite: boolean;
  /** Fields made unique: refused while duplicates exist. */
  madeUnique: ObjectField[];
}

/**
 * Compares a new version with the published one. Refused (RuleError): a type change other than a safe widening, a
 * link pointing elsewhere, an archived field brought back as another type, removing the title or person field.
 */
export function classifyChange(
  before: ObjectDefinition,
  after: ObjectDefinition,
  archived: ArchivedField[],
  settings: { before: { scopeModel: string; personField: string | null; titleField: string | null }; after: { scopeModel: string; personField: string | null; titleField: string | null } },
): VersionChange {
  const now = new Map(after.fields.map((f) => [f.key, f]));
  const was = new Map(before.fields.map((f) => [f.key, f]));
  const out: VersionChange = { archived: [], restored: [], secondPerson: [], rewrite: false, madeUnique: [] };
  for (const f of before.fields) {
    const n = now.get(f.key);
    if (!n) {
      if (f.key === settings.after.titleField || f.key === settings.after.personField) throw new RuleError(`"${f.label}" is the record's ${f.key === settings.after.titleField ? 'title' : 'person'}: choose another one before removing it.`);
      out.archived.push(f);
      out.rewrite = true; // its slot and unique rows go
      continue;
    }
    if (!widens(f.type, n.type)) throw new RuleError(`"${f.label}" cannot change from ${f.type} to ${n.type} in place. Add a new ${n.type} field, copy the values into it, then remove "${f.label}".`);
    if (n.relation?.to !== f.relation?.to) throw new RuleError(`"${f.label}" keeps the object it links to once published.`);
    if (RANK.indexOf(n.dataClass) < RANK.indexOf(f.dataClass)) out.secondPerson.push(`"${n.label}" goes from ${f.dataClass} to ${n.dataClass}`);
    if (f.statutory && !n.statutory) out.secondPerson.push(`"${n.label}" is no longer statutory`);
    if (n.unique && !f.unique) out.madeUnique.push(n);
    if (n.type !== f.type || n.slot !== f.slot || n.unique !== f.unique || n.dataClass !== f.dataClass) out.rewrite = true;
  }
  for (const n of after.fields) {
    if (was.has(n.key)) continue;
    const a = archived.find((x) => x.key === n.key);
    if (a) {
      if (a.type !== n.type) throw new RuleError(`"${n.label}" was removed with its ${a.type} values; bring it back as ${a.type}, or give the new field another key.`);
      out.restored.push(n.key);
      out.rewrite = true;
      // Its kept values were stored at the old class: bringing them back lower is a loosening (records written before).
      if (RANK.indexOf(n.dataClass) < RANK.indexOf(a.dataClass ?? 'special')) out.secondPerson.push(`"${n.label}" comes back as ${n.dataClass}, below ${a.dataClass ?? 'its old class'}`);
      if ((a.statutory ?? true) && !n.statutory) out.secondPerson.push(`"${n.label}" comes back no longer statutory`);
      if (n.unique) out.madeUnique.push(n);
    }
  }
  const s = settings;
  if (s.before.scopeModel !== s.after.scopeModel) out.secondPerson.push(`who sees the records changes from ${s.before.scopeModel.replace('_', ' ')} to ${s.after.scopeModel.replace('_', ' ')}`);
  if (s.before.personField !== s.after.personField) out.secondPerson.push('the person a record is about changes');
  if (s.before.scopeModel !== s.after.scopeModel || s.before.personField !== s.after.personField || s.before.titleField !== s.after.titleField) out.rewrite = true;
  return out;
}

/** A value copied from one field into another of a different type: the candidate, or undefined when it does not convert. */
export function convertValue(v: unknown, to: Pick<FormField, 'type' | 'options'>): unknown {
  if (v === undefined || v === null || v === '') return undefined;
  const text = Array.isArray(v) ? v.map(String).join(', ') : String(v).trim();
  switch (to.type) {
    case 'text':
    case 'textarea':
    case 'email':
    case 'phone':
    case 'url':
      return text;
    case 'number': {
      const n = Number(text.replace(/,/g, ''));
      return text !== '' && Number.isFinite(n) ? n : undefined;
    }
    case 'date': {
      if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
      const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text); // day first, as in India
      return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : undefined;
    }
    case 'checkbox':
      return /^(true|yes|y|1)$/i.test(text) ? true : /^(false|no|n|0)$/i.test(text) ? false : undefined;
    case 'choice': {
      const o = (to.options ?? []).find((x) => x.value.toLowerCase() === text.toLowerCase() || x.label.toLowerCase() === text.toLowerCase());
      return o?.value;
    }
    case 'multi_choice': {
      const parts = (Array.isArray(v) ? v.map(String) : text.split(',')).map((x) => x.trim()).filter(Boolean);
      const vals = parts.map((p) => (to.options ?? []).find((x) => x.value.toLowerCase() === p.toLowerCase() || x.label.toLowerCase() === p.toLowerCase())?.value);
      return vals.length && vals.every(Boolean) ? vals : undefined;
    }
    default:
      return undefined; // people, places, links and files are ids: never converted from another type
  }
}
