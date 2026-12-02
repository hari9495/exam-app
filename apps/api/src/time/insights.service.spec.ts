import { MIN_OTHERS, compareOf } from './insights.service';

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
