import { figures, monthEnds, splitBy, type ExitRow, type HeadRow } from './attrition';
import { period } from './attrition.service';

jest.mock('../org-structure/org-validation', () => ({ ...jest.requireActual('../org-structure/org-validation'), todayIst: () => '2026-11-27' }));

const head = (day: string, department: string, n: number): HeadRow[] => Array.from({ length: n }, () => ({ day, entity: 'e', department, location: 'l', grade: null }));
const exit = (department: string, initiatedBy: ExitRow['initiatedBy']): ExitRow => ({ entity: 'e', department, location: 'l', grade: null, initiatedBy });

describe('headcount and attrition (T2-G 47)', () => {
  it('month ends: the last day of each month, leap years and year ends included', () => {
    expect(monthEnds('2027-12', '2028-03')).toEqual(['2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31']);
    expect(monthEnds('2026-05', '2026-04')).toEqual([]);
  });

  it('attrition = exits ÷ average month-end headcount; voluntary, involuntary and not recorded', () => {
    const days = ['2026-01-31', '2026-02-28'];
    const heads = [...head(days[0]!, 'ops', 20), ...head(days[1]!, 'ops', 30)];
    const f = figures(days, heads, [exit('ops', 'employee'), exit('ops', 'employee'), exit('ops', 'company'), exit('ops', null)]);
    expect(f).toEqual({ avgHeadcount: 25, exits: 4, voluntary: 2, involuntary: 1, notRecorded: 1, rate: 16, voluntaryRate: 8 });
    expect(figures(days, [], []).rate).toBeNull();
  });

  it('a group with an average under the minimum (5) shows no numbers', () => {
    const days = ['2026-01-31'];
    const heads = [...head(days[0]!, 'ops', 12), ...head(days[0]!, 'hr', 4), ...head(days[0]!, 'fin', 3)];
    const out = splitBy('department', days, heads, [exit('hr', 'employee'), exit('ops', 'company')], 5);
    expect(out.find((g) => g.id === 'hr')).toEqual({ id: 'hr', hidden: true });
    expect(out.find((g) => g.id === 'ops')).toEqual(expect.objectContaining({ hidden: false, avgHeadcount: 12, exits: 1, involuntary: 1 }));
    expect(JSON.stringify(out.find((g) => g.id === 'hr'))).not.toMatch(/exits|avg/);
  });

  // Secondary suppression: never exactly one hidden group, so no group follows from the total minus the shown ones.
  it('one small group also hides the next smallest; two or more small groups hide only themselves', () => {
    const days = ['2026-01-31'];
    const one = [...head(days[0]!, 'ops', 40), ...head(days[0]!, 'qa', 9), ...head(days[0]!, 'it', 12), ...head(days[0]!, 'hr', 3)];
    const out = splitBy('department', days, one, [exit('hr', 'employee'), exit('qa', 'company'), exit('ops', null)], 5);
    expect(out.filter((g) => g.hidden).map((g) => g.id).sort()).toEqual(['hr', 'qa']);
    const two = [...head(days[0]!, 'ops', 40), ...head(days[0]!, 'hr', 3), ...head(days[0]!, 'fin', 2)];
    expect(splitBy('department', days, two, [], 5).filter((g) => g.hidden).map((g) => g.id).sort()).toEqual(['fin', 'hr']);
  });

  it('no split can be derived from the total minus the shown groups (any number hidden is 0 or 2+)', () => {
    const days = ['2026-01-31', '2026-02-28'];
    for (const sizes of [[40, 4], [40, 9, 4], [30, 20, 6, 1], [8, 7, 6], [5, 4, 4], [50, 6, 4, 3]]) {
      const heads = sizes.flatMap((n, i) => days.flatMap((d) => head(d, `d${i}`, n)));
      const exits = sizes.map((_, i) => exit(`d${i}`, i % 2 ? 'employee' : 'company'));
      const out = splitBy('department', days, heads, exits, 5);
      const hidden = out.filter((g) => g.hidden);
      expect([sizes, hidden.length === 1]).toEqual([sizes, false]);
      if (hidden.length) expect(hidden.length).toBeGreaterThanOrEqual(2);
    }
  });

  // Answer check 3103: the company's own minimum (analytics.min_group); a company under it gets no split.
  it('a raised minimum hides more groups; a company under the minimum gets no split, positive and negative', () => {
    const days = ['2026-01-31'];
    const heads = [...head(days[0]!, 'ops', 20), ...head(days[0]!, 'qa', 7), ...head(days[0]!, 'it', 6)];
    expect(splitBy('department', days, heads, [], 5).filter((g) => g.hidden)).toEqual([]);
    expect(splitBy('department', days, heads, [], 8).filter((g) => g.hidden).map((g) => g.id).sort()).toEqual(['it', 'qa']);
    const small = [...head(days[0]!, 'ops', 4), ...head(days[0]!, 'qa', 3)];
    expect(splitBy('department', days, small, [exit('ops', 'employee')], 8)).toEqual([]);
    expect(figures(days, small, [exit('ops', 'employee')])).toMatchObject({ avgHeadcount: 7, exits: 1 });
    expect(splitBy('department', days, small, [], 5).length).toBe(2);
  });

  it('the period: the last 12 complete months by default; never ahead, backwards or longer than 24 months', () => {
    expect(period()).toEqual({ from: '2025-11', to: '2026-10' });
    expect(period('2026-01', '2026-11')).toEqual({ from: '2026-01', to: '2026-11' });
    expect(() => period('2026-05', '2026-04')).toThrow(/starts after/);
    expect(() => period('2026-01', '2026-12')).toThrow(/up to this month/);
    expect(() => period('2024-01', '2026-01')).toThrow(/24 months/);
  });
});
