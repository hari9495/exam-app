import { dayPlace, placeMinutes, placeOf } from './time-rules';

// Batch A A9 (answer 2312): office, remote or unknown per punch, and a day's place by the company's rule.
describe('the place of a punch', () => {
  it('office network, inside a geofence, a kiosk or a biometric reader is office', () => {
    expect(placeOf({ source: 'web', verdict: 'inside', accepted: true })).toBe('office');
    expect(placeOf({ source: 'web', verdict: 'network', accepted: true })).toBe('office');
    expect(placeOf({ source: 'kiosk', verdict: 'inside', accepted: true })).toBe('office');
    expect(placeOf({ source: 'biometric', verdict: 'no_fence', accepted: true })).toBe('office');
  });
  it('a location recorded outside every office (work from home, field) is remote', () => {
    expect(placeOf({ source: 'web', verdict: 'field', accepted: true })).toBe('remote');
    expect(placeOf({ source: 'mobile', verdict: 'field', accepted: true })).toBe('remote');
  });
  it('nothing restricting the place, or a refused punch, is unknown', () => {
    expect(placeOf({ source: 'web', verdict: 'no_fence', accepted: true })).toBe('unknown');
    expect(placeOf({ source: 'web', verdict: 'inside', accepted: false })).toBe('unknown');
    expect(placeOf({ source: 'web', verdict: 'outside', accepted: false })).toBe('unknown');
  });
});

describe('the place of a day', () => {
  it('a day of one kind is that kind whatever the rule; no known punch is unknown', () => {
    for (const rule of ['office_wins', 'remote_wins', 'first_punch'] as const) {
      expect(dayPlace(['office', 'office'], rule)).toBe('office');
      expect(dayPlace(['remote', 'unknown'], rule)).toBe('remote');
      expect(dayPlace([], rule)).toBe('unknown');
      expect(dayPlace(['unknown'], rule)).toBe('unknown');
    }
  });
  it('a day with both follows the rule: office wins (default), remote wins, or the first known punch', () => {
    expect(dayPlace(['remote', 'office'], 'office_wins')).toBe('office');
    expect(dayPlace(['office', 'remote'], 'remote_wins')).toBe('remote');
    expect(dayPlace(['unknown', 'remote', 'office'], 'first_punch')).toBe('remote');
    expect(dayPlace(['office', 'remote'], 'first_punch')).toBe('office');
  });
});

// Answer 3299 (e): the last punch, the most hours, and office when its hours reach N.
describe('the place of a mixed day by hours (answer 3299 (e))', () => {
  const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 15, h, m));
  // Office 09:00-11:00 (2 h), remote 12:00-17:00 (5 h).
  const day = [
    { place: 'office' as const, at: at(9), kind: 'in' },
    { place: 'office' as const, at: at(11), kind: 'out' },
    { place: 'remote' as const, at: at(12), kind: 'in' },
    { place: 'remote' as const, at: at(17), kind: 'out' },
  ];
  const places = day.map((p) => p.place);
  it('counts minutes from each check-in to the next check-out by the check-in place', () => {
    expect(placeMinutes(day)).toEqual({ office: 120, remote: 300 });
    expect(placeMinutes([{ place: 'office', at: at(9), kind: 'in' }])).toEqual({ office: 0, remote: 0 });
  });
  it('last punch, most hours and office hours follow the rule', () => {
    expect(dayPlace(places, 'last_punch')).toBe('remote');
    expect(dayPlace(places, 'most_hours', { punches: day })).toBe('remote');
    expect(dayPlace(places, 'office_hours', { punches: day, officeHours: 2 })).toBe('office');
  });
  it('office hours short of N is remote; a tie in hours is office; no punch times falls back to office wins (negative)', () => {
    expect(dayPlace(places, 'office_hours', { punches: day, officeHours: 3 })).toBe('remote');
    const even = [{ place: 'office' as const, at: at(9), kind: 'in' }, { place: 'office' as const, at: at(12), kind: 'out' }, { place: 'remote' as const, at: at(13), kind: 'in' }, { place: 'remote' as const, at: at(16), kind: 'out' }];
    expect(dayPlace(even.map((p) => p.place), 'most_hours', { punches: even })).toBe('office');
    expect(dayPlace(places, 'most_hours')).toBe('office');
    expect(dayPlace(['remote', 'remote'], 'office_hours', { punches: day })).toBe('remote');
  });
});
