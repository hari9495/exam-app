import { MIN_OTHERS, compareOf, leaveYearOf, leaveYearSpan } from './insights.service';

// Tier 3 item 88: the team average never gives away one person's numbers.
describe('compareOf', () => {
  it('my number and the average of the others, to one decimal', () => {
    expect(compareOf(8.44, [7, 8, 9.2])).toEqual({ me: 8.4, team: 8.1, teamSize: 3 });
  });
  it(`negative: fewer than ${MIN_OTHERS} others: no average`, () => {
    expect(compareOf(3, [1, 2])).toEqual({ me: 3, team: null, teamSize: 2 });
    expect(compareOf(0, [])).toEqual({ me: 0, team: null, teamSize: 0 });
  });
});

// 3014: the company's leave year.
describe('leaveYearSpan / leaveYearOf', () => {
  it('a January start is the calendar year, labelled "2026"', () => {
    expect(leaveYearSpan(1, 2026)).toEqual({ year: 2026, startMonth: 1, from: '2026-01-01', to: '2026-12-31', months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], label: '2026' });
    expect(leaveYearOf(1, '2026-12-31')).toBe(2026);
    expect(leaveYearOf(1, '2027-01-01')).toBe(2027);
  });
  it('an April start runs April to March, labelled "2026-27"; January to March belong to the year before', () => {
    expect(leaveYearSpan(4, 2026)).toEqual({ year: 2026, startMonth: 4, from: '2026-04-01', to: '2027-03-31', months: [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3], label: '2026-27' });
    expect(leaveYearOf(4, '2027-03-31')).toBe(2026);
    expect(leaveYearOf(4, '2027-04-01')).toBe(2027);
    // A leap February ends the year before a March start.
    expect(leaveYearSpan(3, 2027).to).toBe('2028-02-29');
    expect(leaveYearSpan(4, 2099).label).toBe('2099-00');
  });
});
