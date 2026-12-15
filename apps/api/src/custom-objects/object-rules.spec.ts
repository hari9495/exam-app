import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { Prisma } from '@prisma/client';
import { OBJECT_LIMITS, checkObjectSettings, classifyChange, convertValue, layoutFor, objectGovernedField, parseLayout, parseLayoutRules, parseObjectDefinition, redactRecord } from './object-rules';
import { objectScopeSql } from './object-scope';

// Item 103 part 1: the pure rules of custom objects (design note §9, unit).
const field = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
const def = (fields: Record<string, unknown>[]) => ({ sections: [{ id: 's1', columns: 1, fields }], rules: [] });

describe('custom object definitions', () => {
  it('parses fields with their class, statutory, unique and indexed flags; indexed fields fill typed slots', () => {
    const d = parseObjectDefinition(def([field('serial', { unique: true, indexed: true }), field('issued_on', { type: 'date', indexed: true }), field('pan', { dataClass: 'confidential', statutory: true }), field('notes', { type: 'textarea', dataClass: 'personal' })]));
    expect(d.fields.map((f) => [f.key, f.dataClass, f.slot])).toEqual([['serial', 'internal', 'idx_text1'], ['issued_on', 'internal', 'idx_date1'], ['pan', 'confidential', null], ['notes', 'personal', null]]);
  });

  it('refuses at every limit plus one, saying the number', () => {
    expect(() => parseObjectDefinition(def(Array.from({ length: OBJECT_LIMITS.fields + 1 }, (_, i) => field(`f${i}`))))).toThrow(/up to 200 fields/);
    expect(() => parseObjectDefinition(def(['a', 'b', 'c', 'd'].map((k) => field(k, { unique: true }))))).toThrow(/up to 3 unique/);
    expect(() => parseObjectDefinition(def([...['a', 'b', 'c'].map((k) => field(k, { indexed: true })), field('n', { type: 'number', indexed: true }), field('d', { type: 'date', indexed: true })]))).toThrow(/up to 4 fields to filter on/);
    expect(() => parseObjectDefinition(def(Array.from({ length: 11 }, (_, i) => field(`s${i}`, { dataClass: 'special' }))))).toThrow(/up to 10 Special or statutory/);
  });

  it('a Special or statutory field is never filterable or unique; a formula never reads one; sensitive labels must be Special', () => {
    expect(() => parseObjectDefinition(def([field('blood', { dataClass: 'special', indexed: true })]))).toThrow(/below Confidential can be filtered/);
    expect(() => parseObjectDefinition(def([field('tag', { dataClass: 'personal', unique: true })]))).toThrow(/Public or Internal/);
    expect(() => parseObjectDefinition(def([field('medical_note', { label: 'Medical note' })]))).toThrow(/health or disability data: set its class to Special/);
    expect(() => parseObjectDefinition(def([field('x', { type: 'number', dataClass: 'special' }), { key: 'y', type: 'formula', label: 'Y', formula: { op: 'add', args: [{ field: 'x' }, { value: 1 }] } }]))).toThrow(/formula cannot read a Special/);
  });

  it('refuses unknown keys, files and unknown classes', () => {
    expect(() => parseObjectDefinition(def([field('a', { colour: 'red' })]))).toThrow();
    expect(() => parseObjectDefinition(def([field('a', { type: 'asset' })]))).toThrow(/not offered/);
    expect(() => parseObjectDefinition(def([field('a', { dataClass: 'secret' })]))).toThrow(/data class/);
  });

  it('settings: the person field is a Person field; the title is Public or Internal; follows_person needs a person', () => {
    const d = parseObjectDefinition(def([field('who', { type: 'person' }), field('item'), field('note', { dataClass: 'personal' })]));
    expect(() => checkObjectSettings(d, { scopeModel: 'follows_person', personField: null, titleField: null })).toThrow(/needs the Person field/);
    expect(() => checkObjectSettings(d, { scopeModel: 'follows_person', personField: 'item', titleField: null })).toThrow(/Person field/);
    expect(() => checkObjectSettings(d, { scopeModel: 'entity', personField: null, titleField: 'note' })).toThrow(/Public or Internal/);
    expect(() => checkObjectSettings(d, { scopeModel: 'follows_person', personField: 'who', titleField: 'item' })).not.toThrow();
  });

  it('every field is a governed field of field access, floored by obj.<key>.special and opened by obj.<key>.view', () => {
    const d = parseObjectDefinition(def([field('aadhaar_no', { label: 'Aadhaar number', dataClass: 'special' })]));
    expect(objectGovernedField({ key: 'kit', label: 'Safety kit' }, d.fields[0])).toMatchObject({ key: 'obj:kit.aadhaar_no', group: 'Safety kit', cls: 'special', floorKey: 'obj.kit.special', baseKeys: ['obj.kit.view'] });
  });

  it('the one redaction step: hidden left out, masked cut to the last four (a fixed mark for dates), the channel ceiling on top', () => {
    const d = parseObjectDefinition(def([field('item'), field('serial', { dataClass: 'confidential' }), field('born', { type: 'date', dataClass: 'personal' }), field('blood', { label: 'Blood group', dataClass: 'special' })]));
    const values = { item: 'Helmet', serial: 'KF-PPE-00412', born: '1990-01-02', blood: 'B+' };
    const levels: Record<string, 'hidden' | 'masked' | 'view'> = { item: 'view', serial: 'masked', born: 'masked', blood: 'hidden' };
    expect(redactRecord(d, values, (f) => levels[f.key]).values).toEqual({ item: 'Helmet', serial: '•••• 0412', born: '••••' });
    expect(redactRecord(d, values, () => 'view', 'internal').values).toEqual({ item: 'Helmet' });
  });
});

describe('part 2: link and file fields, page layouts', () => {
  it('a link names the object it points at; a file needs nothing more; both stay at most Confidential', () => {
    const d = parseObjectDefinition(def([field('vehicle', { type: 'record', relation: { to: 'vehicle' } }), field('scan', { type: 'file', dataClass: 'confidential' })]));
    expect(d.fields.find((f) => f.key === 'vehicle')?.relation).toEqual({ to: 'vehicle' });
    expect(d.fields.find((f) => f.key === 'scan')?.type).toBe('file');
    expect(() => parseObjectDefinition(def([field('v', { type: 'record' })]))).toThrow(/choose the object it links to/);
    expect(() => parseObjectDefinition(def([field('v', { type: 'record', relation: { to: 'Bad Key' } })]))).toThrow(/choose the object/);
    expect(() => parseObjectDefinition(def([field('v', { relation: { to: 'vehicle' } })]))).toThrow(/only a link field/);
    expect(() => parseObjectDefinition(def([field('v', { type: 'record', relation: { to: 'vehicle' }, dataClass: 'special' })]))).toThrow(/at most Confidential/);
    expect(() => parseObjectDefinition(def([field('f', { type: 'file', statutory: true })]))).toThrow(/at most Confidential/);
  });

  it('refuses one link or file field over the limit', () => {
    expect(() => parseObjectDefinition(def(Array.from({ length: OBJECT_LIMITS.relations + 1 }, (_, i) => field(`l${i}`, { type: 'record', relation: { to: 'other' } }))))).toThrow(/up to 10 links/);
    expect(() => parseObjectDefinition(def(Array.from({ length: OBJECT_LIMITS.files + 1 }, (_, i) => field(`f${i}`, { type: 'file' }))))).toThrow(/up to 10 file fields/);
  });

  const d = () => parseObjectDefinition(def([field('item', { required: true }), field('size'), field('note')]));
  it('a layout places known fields once, in titled sections; a required field is never hidden or locked', () => {
    const out = parseLayout(d(), [{ id: 'a', title: ' Main ', columns: 2, fields: [{ key: 'item' }, { key: 'size', hidden: true }] }, { id: 'b', title: 'Notes', fields: [{ key: 'note', locked: true }] }]);
    expect(out).toEqual([{ id: 'a', title: 'Main', columns: 2, fields: [{ key: 'item' }, { key: 'size', hidden: true }] }, { id: 'b', title: 'Notes', columns: 1, fields: [{ key: 'note', locked: true }] }]);
    expect(() => parseLayout(d(), [])).toThrow(/1 to 12 sections/);
    expect(() => parseLayout(d(), Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, title: 'S', fields: [] })))).toThrow(/1 to 12 sections/);
    expect(() => parseLayout(d(), [{ id: 'a', title: 'A', fields: [{ key: 'ghost' }] }])).toThrow(/does not have/);
    expect(() => parseLayout(d(), [{ id: 'a', title: 'A', fields: [{ key: 'size' }] }, { id: 'b', title: 'B', fields: [{ key: 'size' }] }])).toThrow(/twice/);
    expect(() => parseLayout(d(), [{ id: 'a', title: 'A', fields: [] }, { id: 'a', title: 'B', fields: [] }])).toThrow(/share an id/);
    expect(() => parseLayout(d(), [{ id: 'a', title: '<b>', fields: [] }])).toThrow(/title/);
    expect(() => parseLayout(d(), [{ id: 'a', title: 'A', fields: [{ key: 'item', hidden: true }] }])).toThrow(/required/);
    expect(() => parseLayout(d(), [{ id: 'a', title: 'A', fields: [{ key: 'item', locked: true }] }])).toThrow(/required/);
  });

  it('the layout shown: the form order when none is saved; fields not placed (or added since) go to More, dropped ones leave', () => {
    expect(layoutFor(d(), null).flatMap((s) => s.fields.map((f) => f.key))).toEqual(['item', 'size', 'note']);
    const saved = layoutFor(d(), [{ id: 'a', title: 'A', columns: 1, fields: [{ key: 'size' }, { key: 'gone' }] }]);
    expect(saved).toEqual([{ id: 'a', title: 'A', columns: 1, fields: [{ key: 'size' }] }, { id: '__rest', title: 'More', columns: 1, fields: [{ key: 'item' }, { key: 'note' }] }]);
  });
});

describe('the scope predicate', () => {
  const c = { organizationId: '11111111-1111-4111-8111-111111111111', userId: null } as never;
  const v = (scopes: Record<string, { type: string; id: string | null }[]>) => ({ userId: 'u', grants: new Set(Object.keys(scopes)), scopes: new Map(Object.entries(scopes)), actingForOther: false }) as never;
  const who = { own: null, userId: '22222222-2222-4222-8222-222222222222', systemAdmin: false, acting: false };
  const o = (scopeModel: string) => ({ id: 'o', key: 'kit', scopeModel, selfService: false }) as never;
  const sql = (s: Prisma.Sql) => s.sql;
  it('a System admin reaches every record; acting never writes', () => {
    expect(sql(objectScopeSql(c, v({}), { ...who, systemAdmin: true }, o('entity'), 'view'))).toBe('TRUE');
    expect(sql(objectScopeSql(c, v({}), { ...who, systemAdmin: true, acting: true }, o('entity'), 'edit'))).toBe('FALSE');
  });
  it('entity: the key over the record legal entity, location or department; no key, nothing', () => {
    expect(sql(objectScopeSql(c, v({}), who, o('entity'), 'view'))).toBe('FALSE');
    expect(sql(objectScopeSql(c, v({ 'obj.kit.view': [{ type: 'location', id: 'l' }] }), who, o('entity'), 'view'))).toContain('location_id =');
    expect(sql(objectScopeSql(c, v({ 'obj.kit.view': [{ type: 'tenant', id: null }] }), who, o('entity'), 'view'))).toBe('TRUE');
  });
  it('follows_person, owner and restricted each build their own condition', () => {
    expect(sql(objectScopeSql(c, v({}), { ...who, own: '33333333-3333-4333-8333-333333333333' }, o('follows_person'), 'view'))).toContain('person_id =');
    expect(sql(objectScopeSql(c, v({}), who, o('owner'), 'view'))).toContain('owner_user_id =');
    expect(sql(objectScopeSql(c, v({}), who, o('restricted'), 'view'))).toContain('custom_object_members');
  });
});

describe('item 103: custom_records is read and written only through the repository (with the scope predicate)', () => {
  const SRC = join(__dirname, '..');
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
  });
  // A query names the table after FROM / JOIN / INTO / UPDATE / TABLE, or goes through the Prisma delegate. The bare name in
  // a list (the report index check in metrics/reports-db.ts) reads nothing.
  const QUERY = /\b(from|join|into|update|table)\s+"?custom_records\b|\.customRecord\./i;
  it('the query pattern catches each way of reading or writing the table, and not a bare name', () => {
    for (const q of ['SELECT * FROM custom_records cr', 'LEFT JOIN custom_records r ON', 'INSERT INTO custom_records (id)', 'UPDATE "custom_records" SET', 'DELETE FROM custom_records', 'TRUNCATE TABLE custom_records', 'tx.customRecord.findMany(']) expect(q).toMatch(QUERY);
    expect("{ table: 'custom_records', index: 'x' }").not.toMatch(QUERY);
  });
  it('no other file queries the table', () => {
    const readers = files(SRC).filter((f) => QUERY.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f).split(sep).join('/'));
    expect(readers.sort()).toEqual(['custom-objects/records.repository.ts']);
  });
});

describe('part 3 security review: layout rules never hang on sensitive answers', () => {
  const d = parseObjectDefinition(def([field('plate', { required: true }), field('colour'), field('note', { dataClass: 'personal' }), field('secret', { dataClass: 'confidential' }), field('pan', { dataClass: 'confidential', statutory: true })]));
  const rule = (on: string) => [{ id: 'r1', when: { id: 'g', join: 'and', items: [{ id: 'c', field: on, operator: 'is', value: 'x' }] }, then: [{ action: 'require', field: 'colour' }] }];
  it('accepts a rule on an Internal answer', () => {
    expect(parseLayoutRules(d, rule('plate'))).toHaveLength(1);
  });
  it.each(['note', 'secret', 'pan'])('refuses a rule that depends on %s', (k) => {
    expect(() => parseLayoutRules(d, rule(k))).toThrow(/cannot depend on/);
  });
  it('looks inside nested groups too', () => {
    const nested = [{ id: 'r1', when: { id: 'g', join: 'or', items: [{ id: 'c', field: 'plate', operator: 'is', value: 'x' }, { id: 'g2', join: 'and', items: [{ id: 'c2', field: 'secret', operator: 'empty' }] }] }, then: [{ action: 'lock', field: 'colour' }] }];
    expect(() => parseLayoutRules(d, nested)).toThrow(/cannot depend on/);
  });
});

describe('part 5: what a new version does to the records already there', () => {
  const settings = (o: Partial<{ scopeModel: string; personField: string | null; titleField: string | null }> = {}) => ({ scopeModel: 'entity', personField: null, titleField: 'item', ...o });
  const v1 = parseObjectDefinition(def([field('item'), field('count', { type: 'number' }), field('when', { type: 'date' }), field('note', { dataClass: 'confidential' }), field('code', { dataClass: 'internal', statutory: true })]));
  const same = { before: settings(), after: settings() };

  it('a field removed is archived; brought back as the same type it is restored; as another type it is refused', () => {
    const v2 = parseObjectDefinition(def([field('item'), field('when', { type: 'date' }), field('note', { dataClass: 'confidential' }), field('code', { statutory: true })]));
    const c = classifyChange(v1, v2, [], same);
    expect(c.archived.map((f) => f.key)).toEqual(['count']);
    expect(c.secondPerson).toEqual([]);
    const archived = [{ key: 'count', type: 'number' as const, label: 'count', dataClass: 'internal' as const, statutory: false, at: '2026-01-01T00:00:00Z' }];
    expect(classifyChange(v2, v1, archived, same)).toMatchObject({ restored: ['count'], secondPerson: [] });
    // Kept values come back no lower than they were stored without a second person.
    const wasSecret = [{ ...archived[0], dataClass: 'confidential' as const }];
    expect(classifyChange(v2, v1, wasSecret, same).secondPerson).toEqual(['"count" comes back as internal, below confidential']);
    const asText = parseObjectDefinition(def([field('item'), field('count'), field('when', { type: 'date' }), field('note', { dataClass: 'confidential' }), field('code', { statutory: true })]));
    expect(() => classifyChange(v2, asText, archived, same)).toThrow(/bring it back as number/);
  });

  it('the title or person field is never removed; only safe widenings change a type in place', () => {
    expect(() => classifyChange(v1, parseObjectDefinition(def([field('count', { type: 'number' })])), [], same)).toThrow(/title: choose another/);
    const widened = parseObjectDefinition(def([field('item', { type: 'textarea' }), field('count'), field('when'), field('note', { dataClass: 'confidential' }), field('code', { statutory: true })]));
    expect(classifyChange(v1, widened, [], same)).toMatchObject({ rewrite: true, secondPerson: [] });
    const narrowed = parseObjectDefinition(def([field('item'), field('count', { type: 'date' }), field('when', { type: 'date' }), field('note', { dataClass: 'confidential' }), field('code', { statutory: true })]));
    expect(() => classifyChange(v1, narrowed, [], same)).toThrow(/cannot change from number to date in place. Add a new date field, copy the values/);
  });

  it('tightening is free; loosening a class, dropping statutory or changing who sees records needs a second person', () => {
    const tight = parseObjectDefinition(def([field('item'), field('count', { type: 'number', dataClass: 'personal' }), field('when', { type: 'date' }), field('note', { dataClass: 'special' }), field('code', { statutory: true })]));
    expect(classifyChange(v1, tight, [], same)).toMatchObject({ secondPerson: [], rewrite: true });
    const loose = parseObjectDefinition(def([field('item'), field('count', { type: 'number' }), field('when', { type: 'date' }), field('note', { dataClass: 'internal' }), field('code')]));
    expect(classifyChange(v1, loose, [], same).secondPerson).toEqual(['"note" goes from confidential to internal', '"code" is no longer statutory']);
    expect(classifyChange(v1, v1, [], { before: settings(), after: settings({ scopeModel: 'owner' }) }).secondPerson).toEqual(['who sees the records changes from entity to owner']);
    expect(classifyChange(v1, v1, [], same)).toMatchObject({ rewrite: false, secondPerson: [], madeUnique: [] });
  });

  it('making a field unique or filterable writes the records again; unique is listed for the duplicate check', () => {
    const u = parseObjectDefinition(def([field('item', { unique: true, indexed: true }), field('count', { type: 'number' }), field('when', { type: 'date' }), field('note', { dataClass: 'confidential' }), field('code', { statutory: true })]));
    expect(classifyChange(v1, u, [], same)).toMatchObject({ rewrite: true, madeUnique: [expect.objectContaining({ key: 'item' })] });
  });

  it('convertValue: numbers, Indian dates, yes / no and choices by value or label; ids never', () => {
    expect(convertValue('1,200', { type: 'number' })).toBe(1200);
    expect(convertValue('12 apples', { type: 'number' })).toBeUndefined();
    expect(convertValue('5/3/2026', { type: 'date' })).toBe('2026-03-05');
    expect(convertValue('2026-03-05', { type: 'date' })).toBe('2026-03-05');
    expect(convertValue('March', { type: 'date' })).toBeUndefined();
    expect(convertValue('Yes', { type: 'checkbox' })).toBe(true);
    expect(convertValue(42, { type: 'text' })).toBe('42');
    const options = [{ value: 'b', label: 'Blue' }, { value: 'r', label: 'Red' }];
    expect(convertValue('blue', { type: 'choice', options })).toBe('b');
    expect(convertValue('Red, Blue', { type: 'multi_choice', options })).toEqual(['r', 'b']);
    expect(convertValue('Green', { type: 'choice', options })).toBeUndefined();
    expect(convertValue('a-person', { type: 'person' })).toBeUndefined();
    expect(convertValue('', { type: 'text' })).toBeUndefined();
  });
});
