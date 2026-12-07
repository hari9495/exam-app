import { NO_CAP, capFor, ceilingOf, customField, effective, floorName, fieldOf, isOpening, maskFor, maskValue, type Cap, type Relation, SPECIAL_FIELDS_KEY } from './field-access-rules';

// Item 106: the pure field access rules (caps only narrow; the floor; who is matched; opening vs closing).
const rel = (o: Partial<Relation> = {}): Relation => ({ self: false, manager: false, sameEntity: false, roles: [], acting: false, admin: false, ...o });
const ID = ['employee.identity.view'];
const PER = ['employee.personal.view'];
const roles = (...ids: string[]) => ids.map((id) => ({ id, keys: [...ID, ...PER] }));
const rules = (o: Record<string, Cap>) => new Map(Object.entries(o));

describe('field access rules', () => {
  it('no rows: nothing changes (no cap for anyone)', () => {
    for (const r of [rel({ self: true }), rel({ manager: true }), rel({ roles: roles('p1') }), rel(), rel({ acting: true })]) expect(capFor('personalPhone', r, rules({}), PER)).toBe('edit');
    expect(effective('view', 'edit')).toBe('view');
  });

  it('a cap only narrows: the lower of the keys and the cap', () => {
    expect(effective('view', 'masked')).toBe('masked');
    expect(effective('hidden', 'edit')).toBe('hidden'); // a cap never opens what the keys do not
    expect(effective('edit', 'view')).toBe('view');
  });

  it('the person: only the "self" row; outside its reach nothing', () => {
    const r = rules({ 'personalPhone|self': { level: 'view', reach: 'own' }, 'personalPhone|manager': { level: 'hidden', reach: 'own' } });
    expect(capFor('personalPhone', rel({ self: true, manager: true }), r)).toBe('view');
  });

  it('roles add up: any matched audience without a row means no cap; otherwise the most open cap', () => {
    const r = rules({ 'pan|role:p1': { level: 'masked', reach: 'company' }, 'pan|role:p2': { level: 'view', reach: 'company' } });
    expect(capFor('pan', rel({ roles: roles('p1') }), r, ID)).toBe('masked');
    expect(capFor('pan', rel({ roles: roles('p1', 'p2') }), r, ID)).toBe('view');
    expect(capFor('pan', rel({ roles: roles('p1', 'p3') }), r, ID)).toBe('edit');
  });

  it('reach: team needs the viewer above the person; entity the same legal entity; outside it Hidden', () => {
    const r = rules({ 'personalPhone|role:p1': { level: 'view', reach: 'entity' }, 'personalPhone|manager': { level: 'view', reach: 'team' } });
    expect(capFor('personalPhone', rel({ roles: roles('p1'), sameEntity: true }), r, PER)).toBe('view');
    expect(capFor('personalPhone', rel({ roles: roles('p1'), sameEntity: false }), r, PER)).toBe('hidden');
    expect(capFor('personalPhone', rel({ manager: true }), r)).toBe('view');
  });

  it('the floor: Special and statutory caps stop at Masked without the field key; Aadhaar masked even for the person', () => {
    expect(ceilingOf(fieldOf('aadhaar')!, 'role:p1', ['employee.identity.view'])).toBe('masked');
    expect(ceilingOf(fieldOf('aadhaar')!, 'role:p1', ['employee.aadhaar.view'])).toBe('edit');
    expect(ceilingOf(fieldOf('aadhaar')!, 'self', [])).toBe('masked');
    expect(ceilingOf(fieldOf('pan')!, 'manager', ['employee.identity.view'])).toBe('masked');
    expect(ceilingOf(fieldOf('pan')!, 'self', [])).toBe('edit');
    expect(ceilingOf(fieldOf('personalPhone')!, 'manager', [])).toBe('edit');
  });

  it('opening: a higher level, or the same visible level for more records; anything else closes', () => {
    expect(isOpening({ level: 'hidden', reach: 'own' }, { level: 'view', reach: 'team' })).toBe(true);
    expect(isOpening({ level: 'view', reach: 'team' }, { level: 'view', reach: 'company' })).toBe(true);
    expect(isOpening({ level: 'view', reach: 'company' }, { level: 'masked', reach: 'company' })).toBe(false);
    expect(isOpening({ level: 'hidden', reach: 'own' }, { level: 'hidden', reach: 'company' })).toBe(false);
    expect(isOpening(NO_CAP, { level: 'view', reach: 'company' })).toBe(false);
  });

  it('masked values keep only the last four characters; dates, choices and addresses a fixed mark', () => {
    expect(maskValue('9845012345')).toBe('•••• 2345');
    expect(maskValue(null)).toBeNull();
    expect(maskFor('gender', 'male')).toBe('••••');
    expect(maskFor('dateOfBirth', '1994-05-15')).toBe('••••');
    expect(maskFor('address', '560001')).toBe('••••');
    expect(maskFor('personalEmail', 'a@b.test')).toBe('•••• test');
  });

  it('review 1: a lower level for more records is an opening (View own to Masked company), not a closing', () => {
    expect(isOpening({ level: 'view', reach: 'own' }, { level: 'masked', reach: 'company' })).toBe(true);
    expect(isOpening({ level: 'edit', reach: 'team' }, { level: 'view', reach: 'entity' })).toBe(true);
    expect(isOpening({ level: 'view', reach: 'company' }, { level: 'hidden', reach: 'company' })).toBe(false);
    expect(isOpening({ level: 'view', reach: 'own' }, { level: 'hidden', reach: 'company' })).toBe(false);
  });

  it('review 6 and N1: no matched audience gets the strictest row that counts; acting the strictest of all that count', () => {
    const r = rules({ 'personalPhone|role:p1': { level: 'masked', reach: 'company' }, 'personalPhone|role:p2': { level: 'view', reach: 'company' }, 'personalPhone|role:nokey': { level: 'hidden', reach: 'company' }, 'personalPhone|manager': { level: 'hidden', reach: 'team' }, 'personalPhone|self': { level: 'hidden', reach: 'own' } });
    const keys = new Map([['p1', PER], ['p2', PER], ['nokey', ['employee.profile.view']]]);
    expect(capFor('personalPhone', rel(), r, PER, keys)).toBe('masked'); // not the no-key role, not the managers' row
    expect(capFor('personalPhone', rel({ roles: roles('p2'), acting: true }), r, PER, keys)).toBe('hidden');
    expect(capFor('personalPhone', rel({ self: true, acting: true }), r, PER, keys)).toBe('hidden');
    expect(capFor('gender', rel({ acting: true }), r, PER, keys)).toBe('edit'); // no rows for the field: nothing to apply
  });

  it('N1: a role without the key capped Hidden changes nothing for a System Admin; the "admin" row does', () => {
    const r = rules({ 'personalPhone|role:nokey': { level: 'hidden', reach: 'company' } });
    const keys = new Map([['nokey', ['employee.profile.view']]]);
    expect(capFor('personalPhone', rel({ admin: true }), r, PER, keys)).toBe('edit');
    expect(capFor('personalPhone', rel(), r, PER, keys)).toBe('edit');
    const withAdmin = rules({ 'personalPhone|admin': { level: 'masked', reach: 'company' } });
    expect(capFor('personalPhone', rel({ admin: true }), withAdmin, PER, keys)).toBe('masked');
    expect(capFor('personalPhone', rel({ admin: true, roles: roles('p1') }), withAdmin, PER, keys)).toBe('edit'); // a role that counts: their role decides
    expect(capFor('personalPhone', rel(), withAdmin, PER, keys)).toBe('edit'); // the System Admin row is for System Admins only
  });

  it('review 7: a role without a key for the field does not uncap a manager', () => {
    const r = rules({ 'personalPhone|manager': { level: 'hidden', reach: 'own' } });
    const noKey = [{ id: 'p9', keys: ['employee.profile.view'] }];
    expect(capFor('personalPhone', rel({ manager: true, roles: noKey }), r, PER)).toBe('hidden');
    expect(capFor('personalPhone', rel({ manager: true, roles: roles('p1') }), r, PER)).toBe('edit'); // a role with the key and no row: roles add up
  });

  it('custom fields (3061): keyed by definition id, opened by their class key, capped like built-in ones; Confidential takes the floor', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const conf = customField({ id, label: 'Blood group', dataClass: 'confidential', fieldType: 'text' });
    const pers = customField({ id: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', label: 'T-shirt size', dataClass: 'personal', fieldType: 'select' });
    expect(conf.key).toBe(`custom:${id}`);
    expect(floorName(conf)).toBe('a Confidential company field');
    expect(ceilingOf(conf, 'role:p1', [])).toBe('masked');
    expect(ceilingOf(conf, 'role:p1', ID)).toBe('edit');
    expect(ceilingOf(conf, 'manager', ID)).toBe('masked');
    expect(ceilingOf(pers, 'role:p1', [])).toBe('edit');
    expect(pers).toMatchObject({ baseKeys: PER, fixedMask: true, group: 'Additional details' });
    expect(conf.baseKeys).toEqual(ID);
    const r = rules({ [`${conf.key}|role:p1`]: { level: 'hidden', reach: 'company' } });
    expect(capFor(conf.key, rel({ roles: roles('p1') }), r, conf.baseKeys)).toBe('hidden');
    expect(capFor(pers.key, rel({ roles: roles('p1') }), r, pers.baseKeys)).toBe('edit');
  });

  it('question 3080: a Special company field is opened by its own key and floored like Aadhaar (the person: masked)', () => {
    const sp = customField({ id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', label: 'Blood group', dataClass: 'special', fieldType: 'text' });
    expect(sp).toMatchObject({ cls: 'special', baseKeys: [SPECIAL_FIELDS_KEY], floorKey: SPECIAL_FIELDS_KEY });
    expect(floorName(sp)).toBe('Special data');
    expect(ceilingOf(sp, 'role:p1', ['employee.aadhaar.view', 'employee.identity.view'])).toBe('masked'); // Aadhaar's key does not open it
    expect(ceilingOf(sp, 'role:p1', [SPECIAL_FIELDS_KEY])).toBe('edit');
    expect(ceilingOf(sp, 'self', [])).toBe('masked');
  });
});


describe('part 3 security review: an API key cap is for that key only', () => {
  const key = 'apikey:11111111-1111-1111-1111-111111111111';
  it('a key cap never hides the field from a person (matched or not, acting or not)', () => {
    const r = rules({ [`obj:van.colour|${key}`]: { level: 'hidden', reach: 'company' } });
    for (const who of [rel(), rel({ roles: roles('p1') }), rel({ admin: true }), rel({ acting: true }), rel({ manager: true })]) expect(capFor('obj:van.colour', who, r, ID)).toBe('edit');
  });
});
