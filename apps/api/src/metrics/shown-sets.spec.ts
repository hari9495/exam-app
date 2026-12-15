import { createHmac } from 'crypto';
import { apartAtLeast, comparable, monthSets, sketchOf, spanOf, tooClose } from './shown-sets';

// Report builder part 3: the differencing sketch. Hashes keyed as the service keys them (per company).
const h = (id: string) => createHmac('sha256', 'company-key').update(id).digest('hex');
const people = (n: number, prefix = 'e') => Array.from({ length: n }, (_, i) => h(`${prefix}${i}`));

describe('shown sets (differencing)', () => {
  const all = people(5000);

  it('the same people, in any order, are 0 apart', () => {
    expect(apartAtLeast(sketchOf(all), sketchOf([...all].reverse()))).toBe(0);
    expect(tooClose(sketchOf(all), sketchOf(all), 5)).toBe(false);
  });

  it('"all minus one person" is 1 apart and refused; minus 3 at a minimum of 5 too', () => {
    expect(apartAtLeast(sketchOf(all), sketchOf(all.slice(1)))).toBe(1);
    expect(tooClose(sketchOf(all), sketchOf(all.slice(1)), 5)).toBe(true);
    expect(tooClose(sketchOf(all), sketchOf(all.slice(3)), 5)).toBe(true);
  });

  it('one person swapped for another counts as 2 apart', () => {
    expect(apartAtLeast(sketchOf(all), sketchOf([...all.slice(1), h('new')]))).toBe(2);
  });

  it('a change of at least the minimum is allowed (a normal second filter)', () => {
    expect(tooClose(sketchOf(all), sketchOf(all.slice(5)), 5)).toBe(false);
    expect(tooClose(sketchOf(all), sketchOf(all.slice(0, 2500)), 10)).toBe(false);
    expect(apartAtLeast(sketchOf(all), sketchOf(people(5000, 'x')))).toBeGreaterThan(1000);
  });

  it('small sets: 6 people against the same 6 minus one is refused at 5', () => {
    const six = people(6, 's');
    expect(tooClose(sketchOf(six), sketchOf(six.slice(0, 5)), 5)).toBe(true);
  });
});

describe('shown sets: which are compared, and the months of a chart', () => {
  it('a single month only with the same month; periods of several months with each other, as before; old rows (no span) with everything', () => {
    expect(comparable(spanOf('2026-12', '2026-12'), spanOf('2026-12', '2026-12'))).toBe(true);
    expect(comparable(spanOf('2026-11', '2026-11'), spanOf('2026-12', '2026-12'))).toBe(false);
    expect(comparable(spanOf('2026-01', '2026-12'), spanOf('2026-02', '2026-12'))).toBe(true);
    expect(comparable(spanOf('2026-01', '2026-12'), spanOf('2026-12', '2026-12'))).toBe(false);
    expect(comparable(spanOf('2026-12', '2026-12'), null)).toBe(true);
  });

  it('each shown month is its own set (its heads and events); a hidden month is not a figure', () => {
    const rows = [
      { emp: 'a', day: '2026-11-30' },
      { emp: 'b', day: '2026-11-30' },
      { emp: 'a', day: '2026-12-31' },
      { emp: 'x', day: '2026-12-04' },
    ];
    const sets = monthSets(
      [
        { month: '2026-11', hidden: true },
        { month: '2026-12', hidden: false },
      ],
      rows,
    );
    expect(sets).toEqual([{ people: ['a', 'x'], span: '2026-12..2026-12' }]);
  });
});
