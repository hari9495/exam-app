import { RuleError } from '../rules-engine/conditions';
import { parseObjectDefinition } from './object-rules';
import { PACKAGE_FORMAT, companyValues, diffBundle, parseBundle, type TargetObject } from './object-packages';

// Item 103 part 6 (PLT-25): the bundle is untrusted input; the diff says what promotion and publish would do.
const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key, dataClass: 'internal', ...o });
const def = (fields: unknown[]) => ({ sections: [{ id: 's1', columns: 1, fields }], rules: [] });
const obj = (key: string, fields: unknown[], o: Record<string, unknown> = {}) => ({ key, label: `${key} label`, pluralLabel: `${key} labels`, scopeModel: 'entity', personField: null, titleField: null, selfService: false, definition: def(fields), ...o });
const bundle = (objects: unknown[], o: Record<string, unknown> = {}) => ({ format: PACKAGE_FORMAT, formatVersion: 1, name: 'Fleet', version: '2026.12.1', exportedAt: '2026-12-01T00:00:00.000Z', objects, ...o });

describe('parseBundle', () => {
  it('reads a valid bundle; keeps only sections and rules of a definition', () => {
    const { bundle: b, defs } = parseBundle(bundle([{ ...obj('van', [f('plate')]), definition: { ...def([f('plate')]), settings: { scopeModel: 'owner' }, extra: 1 } }]));
    expect(b.objects[0]!.definition).toEqual(def([f('plate')]));
    expect(defs.get('van')!.fields.map((x) => x.key)).toEqual(['plate']);
  });

  it.each([
    ['not a package', { format: 'other' }, /not a YukthiX objects package/],
    ['another format version', bundle([obj('van', [f('plate')])], { formatVersion: 2 }), /format 2/],
    ['a bad version', bundle([obj('van', [f('plate')])], { version: '<b>' }), /version is missing or not valid/],
    ['no objects', bundle([]), /holds no objects/],
    ['31 objects', bundle(Array.from({ length: 31 }, (_, i) => obj(`o${i}x`, [f('a')]))), /up to 30 objects/],
    ['a key twice', bundle([obj('van', [f('a')]), obj('van', [f('b')])]), /"van" is in the package twice/],
    ['a bad key', bundle([obj('Van!', [f('a')])]), /API name in the package is not valid/],
    ['a bad scope', bundle([obj('van', [f('a')], { scopeModel: 'all' })]), /who sees the records is not valid/],
    ['no fields', bundle([obj('van', [])]), /"van label": it has no fields/],
    ['a sensitive label not Special', bundle([obj('van', [f('aadhaar', { label: 'Aadhaar number' })])]), /"van label": /],
    ['a title on a missing field', bundle([obj('van', [f('a')], { titleField: 'zz' })]), /"van label": /],
    ['a label with markup', bundle([obj('van', [f('a')], { label: '<script>' })]), /label of "van"/],
  ])('refuses %s', (_name, input, msg) => {
    expect(() => parseBundle(input)).toThrow(RuleError);
    expect(() => parseBundle(input)).toThrow(msg);
  });
});

describe('diffBundle', () => {
  const target = (fields: unknown[], o: Partial<TargetObject> = {}): TargetObject => ({ status: 'active', label: 'Van', published: parseObjectDefinition(def(fields)), archived: [], settings: { scopeModel: 'entity', personField: null, titleField: null }, pluralLabel: 'van labels', description: null, selfService: false, draftEdited: false, ...o });

  it('new, same, changed field by field, removed fields, retired, and links to objects the company lacks', () => {
    const { bundle: b, defs } = parseBundle(bundle([
      obj('van', [f('plate'), f('colour', { dataClass: 'confidential' }), f('owner', { type: 'record', relation: { to: 'driver' } })]),
      obj('bike', [f('plate')]),
      obj('old', [f('a')]),
      obj('cab', [f('plate')]),
      obj('bus', [f('seats', { type: 'record', relation: { to: 'depot' } })]),
    ]));
    const t = new Map<string, TargetObject>([
      ['van', target([f('plate'), f('colour'), f('gone')], { label: 'van label' })],
      ['old', target([f('a')], { status: 'retired', label: 'old label' })],
      ['cab', target([f('plate')], { label: 'Cab', pluralLabel: 'cab labels' })],
    ]);
    const d = diffBundle(b, defs, t, new Set(['van', 'cab']));
    const by = (k: string) => d.find((x) => x.key === k)!;
    expect(by('bike')).toMatchObject({ change: 'new', rows: [{ field: 'Object · bike label', before: null, after: 'New · 1 fields · entity' }], refused: [] });
    expect(by('cab')).toMatchObject({ change: 'changed', rows: [{ field: 'Object · name', before: 'Cab', after: 'cab label' }] });
    expect(by('old')).toMatchObject({ change: 'retired', refused: ['"old label" is retired here: it is left as it is'] });
    expect(diffBundle(b, defs, new Map([['cab', target([f('plate')], { label: 'cab label', pluralLabel: 'cab labels' })]]), new Set()).find((x) => x.key === 'cab')).toMatchObject({ change: 'same', rows: [] });
    expect(by('van').change).toBe('changed');
    expect(by('van').rows).toEqual([
      { field: 'Field · colour', before: 'colour · text · internal', after: 'colour · text · confidential' },
      { field: 'Field · owner', before: null, after: 'record · internal · links to driver' },
      { field: 'Field · gone', before: 'text · internal', after: null },
    ]);
    expect(by('van').refused).toEqual(['"owner" links to "driver", which this company does not have']);
    expect(by('bus').refused).toEqual(['"seats" links to "depot", which this company does not have']);
  });

  it('a loosening or a new scope model needs the second person on publish; a retype that is no widening is refused', () => {
    const { bundle: b, defs } = parseBundle(bundle([obj('van', [f('plate', { type: 'number' }), f('note')], { scopeModel: 'owner' }), obj('cab', [f('pan')])]));
    const t = new Map<string, TargetObject>([
      ['van', target([f('plate'), f('note')], { label: 'van label' })],
      ['cab', target([f('pan', { dataClass: 'confidential' })], { label: 'cab label', pluralLabel: 'cab labels' })],
    ]);
    const d = diffBundle(b, defs, t, new Set());
    expect(d[0]!.refused).toEqual([expect.stringMatching(/"plate" cannot change from text to number in place/)]);
    expect(d[0]!.rows).toContainEqual({ field: 'Setting · who sees the records', before: 'entity', after: 'owner' });
    expect(d[1]!.secondPerson).toEqual(['"pan" goes from confidential to internal']);
  });
});

describe('part 6 review', () => {
  const target = (fields: unknown[], o: Partial<TargetObject> = {}): TargetObject => ({ status: 'active', label: 'van label', published: parseObjectDefinition(def(fields)), archived: [], settings: { scopeModel: 'entity', personField: null, titleField: null }, pluralLabel: 'van labels', description: null, selfService: false, draftEdited: false, ...o });
  const run = (o: Record<string, unknown>, t: Partial<TargetObject> = {}) => {
    const { bundle: b, defs } = parseBundle(bundle([obj('van', [f('plate')], o)]));
    return diffBundle(b, defs, new Map([['van', target([f('plate')], t)]]), new Set(['van']))[0]!;
  };

  it('B: self-service, plural name and description changes are rows of their own; the same values are no change', () => {
    expect(run({}).change).toBe('same');
    const d = run({ selfService: true, pluralLabel: 'Vans', description: 'Company vans' });
    expect(d.rows).toEqual(expect.arrayContaining([
      { field: 'Setting · people add their own records', before: 'Off', after: 'On' },
      { field: 'Object · plural name', before: 'van labels', after: 'Vans' },
      { field: 'Object · description', before: null, after: 'Company vans' },
    ]));
  });

  it('E: an object with unpublished draft edits is refused; none, not', () => {
    expect(run({}, { draftEdited: true }).refused).toEqual([expect.stringMatching(/draft changes not yet published/)]);
    expect(run({}).refused).toEqual([]);
  });

  it('G: a form rule on a person, location, record or requester value is a value of another company; on a text field it is not', () => {
    const rule = (field: string) => [{ id: 'r1', when: { id: 'g', join: 'and', items: [{ id: 'g2', join: 'or', items: [{ id: 'c', field, operator: 'is', value: '7d1f0c2e-0000-4000-8000-000000000001' }] }] }, then: [{ action: 'require', field: 'plate' }] }];
    const fields = [f('plate'), f('who', { type: 'person' }), f('site', { type: 'location' })];
    expect(companyValues(parseObjectDefinition({ ...def(fields), rules: rule('who') }))).toEqual(['who']);
    expect(companyValues(parseObjectDefinition({ ...def(fields), rules: rule('site') }))).toEqual(['site']);
    expect(companyValues(parseObjectDefinition({ ...def(fields), rules: rule('plate') }))).toEqual([]);
    const { bundle: b, defs } = parseBundle(bundle([obj('van', fields, { definition: { ...def(fields), rules: rule('who') } })]));
    expect(diffBundle(b, defs, new Map(), new Set())[0]!.refused).toEqual([expect.stringMatching(/compares "who" with a value from the company the package came from/)]);
  });
});
