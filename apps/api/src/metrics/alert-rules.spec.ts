import { alertMonths, fires, nextCheckAt } from './alert-rules';

// Answers 3316 (1) and 3317 (4).
describe('alert rules', () => {
  it('checks next at the hour India time, daily or on the chosen weekday', () => {
    // Wednesday 16 Dec 2026, 10:00 India time.
    const now = new Date('2026-12-16T10:00:00+05:30');
    expect(nextCheckAt('daily', 8, now).toISOString()).toBe(new Date('2026-12-17T08:00:00+05:30').toISOString());
    expect(nextCheckAt('daily', 11, now).toISOString()).toBe(new Date('2026-12-16T11:00:00+05:30').toISOString());
    expect(nextCheckAt('mon', 9, now).toISOString()).toBe(new Date('2026-12-21T09:00:00+05:30').toISOString());
    expect(nextCheckAt('wed', 9, now).toISOString()).toBe(new Date('2026-12-23T09:00:00+05:30').toISOString());
    expect(nextCheckAt('wed', 11, now).toISOString()).toBe(new Date('2026-12-16T11:00:00+05:30').toISOString());
  });

  it('reads last month or the last three full months, across a year end', () => {
    expect(alertMonths('last_1', new Date('2026-12-16T10:00:00+05:30'))).toEqual({ from: '2026-11', to: '2026-11' });
    expect(alertMonths('last_3', new Date('2027-01-02T10:00:00+05:30'))).toEqual({ from: '2026-10', to: '2026-12' });
  });

  it('fires above or below the level; never on a hidden figure; once per change when asked', () => {
    const above = { operator: 'above' as const, threshold: 10, onlyIfChanged: false };
    expect(fires(above, 12, null)).toBe(true);
    expect(fires(above, 10, null)).toBe(false);
    expect(fires(above, null, 5)).toBe(false);
    expect(fires({ ...above, operator: 'below' }, 9, null)).toBe(true);
    expect(fires(above, 12, 12)).toBe(true);
    expect(fires({ ...above, onlyIfChanged: true }, 12, 12)).toBe(false);
    expect(fires({ ...above, onlyIfChanged: true }, 12.5, 12)).toBe(true);
  });
});
