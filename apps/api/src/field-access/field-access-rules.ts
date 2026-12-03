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
export type FieldClass = 'personal' | 'confidential' | 'special';

export interface GovernedField {
  key: string;
  label: string;
  group: 'Contact' | 'Identity' | 'Statutory' | 'Special';
  cls: FieldClass;
  /** PAN, UAN, ESIC, bank account: statutory identity, floored like Special data. */
  statutory?: boolean;
  /** The key that lets an audience past the floor. */
  floorKey?: string;
}

/** The built-in fields a company may cap (custom fields come next, answer 3061). Salary and disability keep their own modules. */
export const GOVERNED_FIELDS: readonly GovernedField[] = [
  { key: 'personalEmail', label: 'Personal email', group: 'Contact', cls: 'personal' },
  { key: 'personalPhone', label: 'Personal phone', group: 'Contact', cls: 'personal' },
  { key: 'address', label: 'Home address', group: 'Contact', cls: 'personal' },
  { key: 'dateOfBirth', label: 'Date of birth', group: 'Identity', cls: 'personal' },
  { key: 'gender', label: 'Gender', group: 'Identity', cls: 'personal' },
  { key: 'legalName', label: 'Legal name', group: 'Identity', cls: 'confidential' },
  { key: 'passport', label: 'Passport', group: 'Identity', cls: 'confidential' },
  { key: 'pan', label: 'PAN', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'uan', label: 'UAN', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'esic', label: 'ESIC number', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'bankAccount', label: 'Bank account', group: 'Statutory', cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' },
  { key: 'aadhaar', label: 'Aadhaar', group: 'Special', cls: 'special', floorKey: 'employee.aadhaar.view' },
];
export const fieldOf = (key: string) => GOVERNED_FIELDS.find((f) => f.key === key);

const RANK: Record<Level, number> = { hidden: 0, masked: 1, view: 2, edit: 3 };
const REACH_RANK: Record<Reach, number> = { own: 0, team: 1, entity: 2, company: 3 };
export const lower = (a: Level, b: Level): Level => (RANK[a] <= RANK[b] ? a : b);
export const higher = (a: Level, b: Level): Level => (RANK[a] >= RANK[b] ? a : b);
export const above = (a: Level, b: Level) => RANK[a] > RANK[b];

export type Audience = 'self' | 'manager' | `role:${string}`;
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

/** A change that opens more (a higher level, or the same visible level for more records) waits for a second person. */
export function isOpening(from: Cap, to: Cap): boolean {
  if (RANK[to.level] !== RANK[from.level]) return RANK[to.level] > RANK[from.level];
  return to.level !== 'hidden' && REACH_RANK[to.reach] > REACH_RANK[from.reach];
}

/** Who the viewer is to the record, for the caps. */
export interface Relation {
  self: boolean;
  /** The viewer sits above the person in the reporting chain today. */
  manager: boolean;
  /** The viewer's and the person's current legal entity are the same. */
  sameEntity: boolean;
  /** The roles the viewer holds (their permission profile and active role grants). */
  roleIds: readonly string[];
}

const reaches = (reach: Reach, r: Relation) => (reach === 'company' ? true : reach === 'entity' ? r.sameEntity : reach === 'team' ? r.manager : r.self);

/**
 * The cap that applies to this viewer on this field: the person themselves only by the "self" row; anyone else by
 * every audience they match (their managers' row, their roles' rows). If any matched audience has no row, nothing caps
 * them (roles add up); otherwise the most open matched cap, and a record outside a cap's reach gets Hidden from it.
 * Someone who matches no audience (a System Admin with no role) is not capped.
 */
export function capFor(field: string, r: Relation, rules: ReadonlyMap<string, Cap>): Level {
  const at = (aud: string) => rules.get(`${field}|${aud}`);
  if (r.self) {
    const c = at('self');
    return c ? (reaches(c.reach, r) ? c.level : 'hidden') : 'edit';
  }
  const audiences = [...(r.manager ? ['manager'] : []), ...r.roleIds.map((id) => `role:${id}`)];
  if (!audiences.length) return 'edit';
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

/** The masked form of a value: the last four characters only, never sent whole. */
export function maskValue(value: string | null | undefined): string | null {
  if (!value) return null;
  const s = String(value);
  return `•••• ${s.slice(-4)}`;
}
