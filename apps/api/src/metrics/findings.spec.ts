import { findingsOf } from './findings';

// Answer 3316 (2): written findings from shown figures only.
describe('findingsOf', () => {
  const groups = [
    { name: 'Operations', hidden: false as const, value: 160 },
    { name: 'Sales', hidden: false as const, value: 60 },
    { name: 'Legal', hidden: true as const },
  ];

  it('names the largest share of a count and the change on last year', () => {
    expect(findingsOf({ unit: 'people', dimWord: 'department', total: { hidden: false, value: 230 }, lastYear: { hidden: false, value: 210 }, groups })).toEqual([
      'Operations is the largest department: 160 of 230 (70 %).',
      'Up 20 on the same period last year (210).',
    ]);
  });

  it('compares highest and lowest for a rate, in points against last year', () => {
    const rates = [
      { name: 'Sales', hidden: false as const, value: 15.7 },
      { name: 'Operations', hidden: false as const, value: 4.1 },
    ];
    expect(findingsOf({ unit: 'percent', dimWord: 'department', total: { hidden: false, value: 8 }, lastYear: { hidden: false, value: 9.5 }, groups: rates })).toEqual([
      'Sales is highest at 15.7 %; Operations is lowest at 4.1 %.',
      'Down 1.5 points on the same period last year (9.5 %).',
    ]);
  });

  it('never names, counts or compares a hidden group, and says nothing of a hidden last year or total', () => {
    const only = findingsOf({ unit: 'people', dimWord: 'department', total: { hidden: false, value: 230 }, lastYear: { hidden: true }, groups: [groups[0]!, groups[2]!] });
    expect(only).toEqual([]);
    expect(JSON.stringify(findingsOf({ unit: 'people', dimWord: 'department', total: { hidden: false, value: 230 }, groups }))).not.toMatch(/Legal/);
    expect(findingsOf({ unit: 'people', dimWord: 'department', total: { hidden: true }, lastYear: { hidden: false, value: 5 }, groups: [] })).toEqual([]);
  });

  it('says when every shown group has the same figure', () => {
    expect(findingsOf({ unit: 'percent', dimWord: 'location', total: { hidden: false, value: 2 }, groups: [{ name: 'Pune', hidden: false, value: 2 }, { name: 'Chennai', hidden: false, value: 2 }] })).toEqual([
      'Every location shown has the same figure, 2 %.',
    ]);
  });
});
