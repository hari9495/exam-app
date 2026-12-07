import { createHmac } from 'crypto';
import { apartAtLeast, sketchOf, tooClose } from './shown-sets';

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
