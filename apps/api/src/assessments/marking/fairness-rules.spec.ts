import { placeGroups } from './fairness.service';
import { impactRows, surveySummary } from './fairness-rules';

describe('AS-6 fairness rules (answers 2019, 2165)', () => {
  it('pass rates per group with the four-fifths rule against the best-shown group', () => {
    const { rows, finding } = impactRows([{ group: 'Men', attempts: 100, passed: 60 }, { group: 'Women', attempts: 80, passed: 36 }], 30);
    expect(rows.map((r) => [r.group, r.rate, Number(r.ratio?.toFixed(2)), r.status])).toEqual([['Men', 0.6, 1, 'ok'], ['Women', 0.45, 0.75, 'flagged']]);
    expect(finding).toEqual({ group: 'Women', ratio: 0.75 });
  });

  it('negative: a small group is hidden and never compared; one group alone has no finding', () => {
    const { rows, finding } = impactRows([{ group: 'Men', attempts: 100, passed: 60 }, { group: 'Another way', attempts: 7, passed: 1 }], 30);
    expect(rows[1]).toEqual({ group: 'Another way', attempts: null, rate: null, ratio: null, status: 'hidden' });
    expect(finding).toBeNull();
  });

  it('the survey shows only from 5 answers, and the instructions share only from 5 answers to it', () => {
    expect(surveySummary([{ rating: 4, clearInstructions: true }])).toBeNull();
    const five = [5, 4, 4, 3, 5].map((rating, i) => ({ rating, clearInstructions: i < 4 ? true : null }));
    expect(surveySummary(five)).toEqual({ responses: 5, averageRating: 4.2, clearPercent: null });
    expect(surveySummary(five.map((r) => ({ ...r, clearInstructions: true })))!.clearPercent).toBe(100);
  });
});

describe('fairness by centre and slot (answer 3200)', () => {
  const at = (iso: string) => new Date(iso);
  it('sums per centre (online when none), keeps slots in time order, and hides small groups', () => {
    const r = placeGroups(
      [
        { startsAt: at('2026-12-11T05:00:00Z'), centre: 'Pune Hall', attempts: 30, passed: 12 },
        { startsAt: at('2026-12-11T04:00:00Z'), centre: 'Pune Hall', attempts: 10, passed: 8 },
        { startsAt: at('2026-12-10T04:00:00Z'), centre: null, attempts: 40, passed: 30 },
        { startsAt: at('2026-12-12T04:00:00Z'), centre: 'Hosur', attempts: 4, passed: 4 },
      ],
      30,
    );
    expect(r.centres.map((g) => [g.group, g.attempts, g.status])).toEqual([
      ['Online', 40, 'ok'],
      ['Pune Hall', 40, 'flagged'],
      ['Hosur', null, 'hidden'],
    ]);
    expect(r.slots.map((g) => g.group)).toEqual([expect.stringMatching(/^Thu.*10 Dec/), expect.stringMatching(/11 Dec.*Pune Hall$/), expect.stringMatching(/11 Dec.*Pune Hall$/), expect.stringMatching(/12 Dec.*Hosur$/)]);
    expect(r.slots.map((g) => g.attempts)).toEqual([40, null, 30, null]);
  });
});
