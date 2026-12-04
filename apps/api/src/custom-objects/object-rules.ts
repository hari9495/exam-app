import { RuleError } from '../rules-engine/conditions';
import { parseForm, type FormDef, type FormField, type FormFieldType } from '../rules-engine/forms';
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
} as const;

export const SCOPE_MODELS = ['follows_person', 'owner', 'entity', 'restricted'] as const;
export type ScopeModel = (typeof SCOPE_MODELS)[number];
export const DATA_CLASSES = ['public', 'internal', 'personal', 'confidential', 'special'] as const;
export type DataClass = (typeof DATA_CLASSES)[number];
/** Part 1 field types: the forms engine's, without files and the desk's own pickers (files and object links: part 2). */
export const OBJECT_FIELD_TYPES = ['text', 'textarea', 'number', 'email', 'phone', 'url', 'date', 'choice', 'multi_choice', 'checkbox', 'person', 'location', 'cost_centre', 'formula'] as const;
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
  const extras = new Map<string, { dataClass: unknown; statutory: unknown; unique: unknown; indexed: unknown }>();
  const sections = Array.isArray(input.sections) ? input.sections : [];
  const stripped = {
    sections: sections.map((s) => {
      if (!isObj(s) || !Array.isArray(s.fields)) return s;
      return {
        ...s,
        fields: s.fields.map((f) => {
          if (!isObj(f)) return f;
          const { dataClass, statutory, unique, indexed, ...rest } = f;
          if (typeof f.key === 'string') extras.set(f.key, { dataClass, statutory, unique, indexed });
          return rest;
        }),
      };
    }),
    rules: input.rules ?? [],
  };
  const form = parseForm(stripped, { limits: { fields: OBJECT_LIMITS.fields, options: OBJECT_LIMITS.options } });
  const all = form.sections.flatMap((s) => s.fields);
  const fields: ObjectField[] = all
    .filter((f) => f.type !== 'separator')
    .map((f) => {
      if (!(OBJECT_FIELD_TYPES as readonly string[]).includes(f.type)) throw new RuleError(`"${f.label}": this type is not offered on objects yet.`);
      const x = extras.get(f.key) ?? { dataClass: undefined, statutory: undefined, unique: undefined, indexed: undefined };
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
      return { key: f.key, label: f.label, type: f.type, dataClass, statutory, unique, indexed, slot: null };
    });
  const count = (p: (f: ObjectField) => boolean) => fields.filter(p).length;
  if (count((f) => f.indexed) > OBJECT_LIMITS.indexed) throw new RuleError(`An object has up to ${OBJECT_LIMITS.indexed} fields to filter on.`);
  if (count((f) => f.unique) > OBJECT_LIMITS.unique) throw new RuleError(`An object has up to ${OBJECT_LIMITS.unique} unique fields.`);
  if (count((f) => f.dataClass === 'special' || f.statutory) > OBJECT_LIMITS.floored) throw new RuleError(`An object has up to ${OBJECT_LIMITS.floored} Special or statutory fields.`);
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
    fixedMask: ['date', 'choice', 'multi_choice', 'checkbox', 'number', 'person', 'location', 'cost_centre'].includes(f.type),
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
      const fixed = ['date', 'choice', 'multi_choice', 'checkbox', 'number', 'person', 'location', 'cost_centre'].includes(f.type);
      out[f.key] = maskValue(Array.isArray(v) ? v.join(', ') : String(v), fixed);
    } else out[f.key] = v;
  }
  return { values: out, levels };
}

/** The value kept in the unique index: trimmed and lower case. */
export const uniqueNorm = (v: unknown) => String(v).trim().toLowerCase().slice(0, 300);
