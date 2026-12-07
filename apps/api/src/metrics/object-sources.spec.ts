import type { ObjectDefinition } from '../custom-objects/object-rules';
import { thinEvents } from './metric-rules';
import { objectSource, reportable } from './object-sources';

describe('part 5 custom object sources', () => {
  const kinds = [{ value: 'a', label: 'A' }];
  const fields = [
    { key: 'kind', type: 'choice', label: 'Kind', dataClass: 'internal', statutory: false, options: kinds },
    { key: 'cost', type: 'number', label: 'Cost', dataClass: 'public', statutory: false },
    { key: 'pay', type: 'number', label: 'Pay', dataClass: 'personal', statutory: false },
    { key: 'pan', type: 'choice', label: 'PAN', dataClass: 'internal', statutory: true, options: kinds },
  ];
  const def = { fields, form: { sections: [{ fields }] } } as unknown as ObjectDefinition;
  const o = { key: 'asset', pluralLabel: 'Assets', scopeModel: 'entity' };

  it('only Public and Internal, non-statutory fields are figures or groupings', () => {
    expect(reportable({ dataClass: 'internal', statutory: false })).toBe(true);
    expect(reportable({ dataClass: 'personal', statutory: false })).toBe(false);
    expect(reportable({ dataClass: 'public', statutory: true })).toBe(false);
    const ms = objectSource(o, def);
    expect(ms.map((m) => m.key)).toEqual(['object.asset.records', 'object.asset.sum.cost']);
    expect(ms[0]!.reportSource.columns!.map((c) => c.key)).toEqual(['entity', 'department', 'location', 'objf:asset.kind']);
    expect(ms[0]!.scopeKey).toBe('obj.asset.view');
  });

  it('a restricted object is never a source; every figure needs people behind it', () => {
    expect(objectSource({ ...o, scopeModel: 'restricted' }, def)).toEqual([]);
    const m = objectSource(o, def)[0]!;
    const one = [{ emp: 'r1', day: '2026-05-10', kind: 'record', weight: 1, dims: {} }];
    expect(thinEvents(m, one, 5)).toBe(true);
  });
});
