import { NO_CAP, capFor, ceilingOf, effective, fieldOf, isOpening, maskValue, type Cap, type Relation } from './field-access-rules';

// Item 106: the pure field access rules (caps only narrow; the floor; who is matched; opening vs closing).
const rel = (o: Partial<Relation> = {}): Relation => ({ self: false, manager: false, sameEntity: false, roleIds: [], ...o });
const rules = (o: Record<string, Cap>) => new Map(Object.entries(o));

describe('field access rules', () => {
  it('no rows: nothing changes (no cap for anyone)', () => {
    for (const r of [rel({ self: true }), rel({ manager: true }), rel({ roleIds: ['p1'] }), rel()]) expect(capFor('personalPhone', r, rules({}))).toBe('edit');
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
    expect(capFor('pan', rel({ roleIds: ['p1'] }), r)).toBe('masked');
    expect(capFor('pan', rel({ roleIds: ['p1', 'p2'] }), r)).toBe('view');
    expect(capFor('pan', rel({ roleIds: ['p1', 'p3'] }), r)).toBe('edit');
  });

  it('reach: team needs the viewer above the person; entity the same legal entity; outside it Hidden', () => {
    const r = rules({ 'personalPhone|role:p1': { level: 'view', reach: 'entity' }, 'personalPhone|manager': { level: 'view', reach: 'team' } });
    expect(capFor('personalPhone', rel({ roleIds: ['p1'], sameEntity: true }), r)).toBe('view');
    expect(capFor('personalPhone', rel({ roleIds: ['p1'], sameEntity: false }), r)).toBe('hidden');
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

  it('masked values keep only the last four characters', () => {
    expect(maskValue('9845012345')).toBe('•••• 2345');
    expect(maskValue(null)).toBeNull();
  });
});
