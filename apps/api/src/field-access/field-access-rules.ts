// Item 106 (answers 3038, 3060, 3061): field access on the employee record, the pure rules. A company's row is a cap:
// the level an audience may reach on a field, and for which records. The level anyone actually gets is the lower of
// what their keys open today (the baseline) and the cap, so a cap only ever narrows. With no rows nothing changes.
// Opening a cap again needs a second person; closing applies at once. Special and statutory fields have a floor: a
// cap above Masked is refused unless the audience holds the field's own key (the person themselves: their own
// identifiers, never Aadhaar in full).

export const LEVELS = ['hidden', 'masked', 'view', 'edit'] as const;
export type Level = (typeof LEVELS)[number];
export const REACHES = ['own', 'team', 'entity', 'company'] as const;
export type Reach = (typeof REACHES)[number];
export type FieldClass = 'public' | 'internal' | 'personal' | 'confidential' | 'special';

export interface GovernedField {
  key: string;
  label: string;
  /** Contact, Identity, Statutory, Special, Additional details, or an object's label (item 103). */
  group: string;
  cls: FieldClass;
  /** PAN, UAN, ESIC, bank account: statutory identity, floored like Special data. */
  statutory?: boolean;
  /** The key that lets an audience past the floor. */
  floorKey?: string;
  /** Keys that open this field at all: a role holding none of them is left out of its caps (they see nothing anyway). */
  baseKeys: readonly string[];
  /** Masked shows a fixed "••••" (dates, choices, addresses): the last four would give the value away. */
  fixedMask?: boolean;
  /** A company's own employee field (PPL-03 Additional details, answer 3061); key `custom:<definition id>`. */
  custom?: boolean;
}

/** The built-in fields a company may cap (custom fields come next, answer 3061). Salary and disability keep their own modules. */
export const GOVERNED_FIELDS: readonly GovernedField[] = [
  { key: 'personalEmail', label: 'Personal email', group: 'Contact', cls: 'personal', baseKeys: ['employee.personal.view'] },
  { key: 'personalPhone', label: 'Personal phone', group: 'Contact', cls: 'personal', baseKeys: ['employee.personal.view'] },
  { key: 'address', label: 'Home address', group: 'Contact', cls: 'personal', baseKeys: ['employee.personal.view'], fixedMask: true },
  { key: 'dateOfBirth', label: 'Date of birth', group: 'Identity', cls: 'personal', baseKeys: ['employee.personal.view'], fixedMask: true },
  { key: 'gender', label: 'Gender', group: 'Identity', cls: 'personal', baseKeys: ['employee.personal.view'], fixedMask: true },
  { key: 'legalName', label: 'Legal name', group: 'Identity', cls: 'confidential', baseKeys: ['employee.identity.view'] },
  { key: 'passport', label: 'Passport', group: 'Identity', cls: 'confidential', baseKeys: ['employee.identity.view'] },
  { key: 'pan', label: 'PAN', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view', baseKeys: ['employee.identity.view'] },
  { key: 'uan', label: 'UAN', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view', baseKeys: ['employee.identity.view'] },
  { key: 'esic', label: 'ESIC number', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view', baseKeys: ['employee.identity.view'] },
  { key: 'bankAccount', label: 'Bank account', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view', baseKeys: ['employee.identity.view'] },
  { key: 'aadhaar', label: 'Aadhaar', group: 'Special', cls: 'special', floorKey: 'employee.aadhaar.view', baseKeys: ['employee.aadhaar.view', 'employee.identity.view'] },
];
export const fieldOf = (key: string) => GOVERNED_FIELDS.find((f) => f.key === key);

/** Custom fields are named `custom:<definition id>` in caps, changes and the gate. */
export const CUSTOM = 'custom:';
export const isCustomKey = (key: string) => key.startsWith(CUSTOM);
/** Question 3080: the key that opens the company's own Special employee fields (Aadhaar keeps its own). */
export const SPECIAL_FIELDS_KEY = 'employee.special_fields.view';
const CUSTOM_KEYS: Record<string, string[]> = { public: ['employee.profile.view'], internal: ['employee.profile.view'], personal: ['employee.personal.view'], confidential: ['employee.identity.view'], special: [SPECIAL_FIELDS_KEY] };

/**
 * A company's own employee field (answer 3061) as a governed field. Its data class gives the keys that open it and the
 * floor: a Confidential field (read only with the identity key, and then masked) is floored like statutory identity;
 * a Special field (question 3080) by its own key, like Aadhaar. Dates and choices mask to a fixed mark.
 */
export function customField(def: { id: string; label: string; dataClass: string; fieldType: string }): GovernedField {
  const cls = def.dataClass as FieldClass;
  return {
    key: `${CUSTOM}${def.id}`,
    label: def.label,
    group: 'Additional details',
    cls,
    custom: true,
    baseKeys: CUSTOM_KEYS[cls] ?? ['employee.profile.view'],
    fixedMask: def.fieldType === 'date' || def.fieldType === 'select',
    ...(cls === 'confidential' ? { statutory: true, floorKey: 'employee.identity.view' } : cls === 'special' ? { floorKey: SPECIAL_FIELDS_KEY } : {}),
  };
}

/** What the floor is called in a refusal. */
export const floorName = (f: GovernedField) => (f.cls === 'special' ? 'Special data' : f.custom ? 'a Confidential company field' : 'statutory identity');

const RANK: Record<Level, number> = { hidden: 0, masked: 1, view: 2, edit: 3 };
const REACH_RANK: Record<Reach, number> = { own: 0, team: 1, entity: 2, company: 3 };
export const lower = (a: Level, b: Level): Level => (RANK[a] <= RANK[b] ? a : b);
export const higher = (a: Level, b: Level): Level => (RANK[a] >= RANK[b] ? a : b);
export const above = (a: Level, b: Level) => RANK[a] > RANK[b];

/** 'admin': System Admins with no role (their keys come from the base role only; answer 3070 suggested). */
export type Audience = 'self' | 'manager' | 'admin' | `role:${string}` | `apikey:${string}`;
export interface Cap {
  level: Level;
  reach: Reach;
}
/** No row: the audience is not capped. */
export const NO_CAP: Cap = { level: 'edit', reach: 'company' };

/** The highest cap an audience may be given on a field (the floor). `keys` are the keys the audience's role holds. */
export function ceilingOf(field: GovernedField, audience: Audience, keys: readonly string[]): Level {
  const floored = field.cls === 'special' || field.statutory;
  if (!floored) return 'edit';
  if (audience === 'self') return field.cls === 'special' ? 'masked' : 'edit';
  if (audience === 'manager') return 'masked';
  return field.floorKey && keys.includes(field.floorKey) ? 'edit' : 'masked';
}

/**
 * A change that opens more waits for a second person: a higher level, OR more records while the new level still shows
 * something (View on own records to Masked on the whole company opens: more people's values are shown).
 */
export function isOpening(from: Cap, to: Cap): boolean {
  return RANK[to.level] > RANK[from.level] || (to.level !== 'hidden' && REACH_RANK[to.reach] > REACH_RANK[from.reach]);
}

/** Who the viewer is to the record, for the caps. */
export interface Relation {
  self: boolean;
  /** The viewer sits above the person in the reporting chain today. */
  manager: boolean;
  /** The viewer's and the person's current legal entity are the same. */
  sameEntity: boolean;
  /** The roles the viewer holds (their permission profile and active role grants), with the keys each holds. */
  roles: readonly { id: string; keys: readonly string[] }[];
  /** Impersonation or a support session: never more than the most limited audience (support never widens). */
  acting: boolean;
  /** A System Admin (base role) with no role that counts for the field: the "admin" row applies. */
  admin: boolean;
}

/** The keys each role in the company holds (to tell which roles' rows count for a field). */
export type RoleKeys = ReadonlyMap<string, readonly string[]>;

const reaches = (reach: Reach, r: Relation) => (reach === 'company' ? true : reach === 'entity' ? r.sameEntity : reach === 'team' ? r.manager : r.self);

/** Whether a role's cap counts for a field: only a role holding a key that opens the field (answer to review 7). */
export const roleCounts = (baseKeys: readonly string[], keys: readonly string[]) => baseKeys.some((k) => keys.includes(k));

/**
 * The cap that applies to this viewer on this field. The person themselves: only the "self" row. Anyone else: every
 * audience they match (the managers' row when they manage the person; the rows of their roles that hold a key for the
 * field; System Admins with no such role the "admin" row). If a matched audience has no row, nothing caps them (roles
 * add up); otherwise the most open matched cap, and a record outside a cap's reach gets Hidden from it. Someone who
 * matches no audience at all gets the strictest row that counts for them (roles with the field's key; never the
 * managers' row unless they manage the person). An acting session (impersonation, support) gets the strictest row
 * that counts of all, the person's own included, so acting never sees more than the most limited audience.
 */
export function capFor(field: string, r: Relation, rules: ReadonlyMap<string, Cap>, baseKeys: readonly string[] = [], roleKeys: RoleKeys = new Map()): Level {
  const at = (aud: string) => rules.get(`${field}|${aud}`);
  // An API key's caps are for that integration only (security review, part 3): never a person's.
  const counts = (aud: string) => !aud.startsWith('apikey:') && (!aud.startsWith('role:') || roleCounts(baseKeys, roleKeys.get(aud.slice(5)) ?? []));
  const strictest = (acting: boolean): Level => {
    let lo: Level | null = null;
    for (const [k, c] of rules) {
      const [f, aud] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
      if (f !== field || !counts(aud)) continue;
      // Not acting: the person's own row, the managers' row (unless they manage the person) and the System Admin row
      // (unless they are one) are not theirs.
      if (!acting && (aud === 'self' || (aud === 'manager' && !r.manager) || (aud === 'admin' && !r.admin))) continue;
      const l = acting || reaches(c.reach, r) ? c.level : 'hidden';
      lo = lo === null ? l : lower(lo, l);
    }
    return lo ?? 'edit';
  };
  if (r.acting) return strictest(true);
  if (r.self) {
    const c = at('self');
    return c ? (reaches(c.reach, r) ? c.level : 'hidden') : 'edit';
  }
  const roles = r.roles.filter((x) => roleCounts(baseKeys, x.keys)).map((x) => `role:${x.id}`);
  const audiences = [...(r.manager ? ['manager'] : []), ...roles, ...(r.admin && !roles.length ? ['admin'] : [])];
  if (!audiences.length) return strictest(false);
  let best: Level = 'hidden';
  for (const a of audiences) {
    const c = at(a);
    if (!c) return 'edit';
    best = higher(best, reaches(c.reach, r) ? c.level : 'hidden');
  }
  return best;
}

/** What the viewer gets: never more than their keys open today, never more than the company's cap. */
export const effective = (baseline: Level, cap: Level): Level => lower(baseline, cap);

/** The masked form of a value: the last four characters only, never sent whole; dates, choices and addresses a fixed mark. */
export function maskValue(value: string | null | undefined, fixed = false): string | null {
  if (!value) return null;
  if (fixed) return '••••';
  const s = String(value);
  return `•••• ${s.slice(-4)}`;
}
export const maskFor = (field: string, value: string | null | undefined) => maskValue(value, Boolean(fieldOf(field)?.fixedMask));
