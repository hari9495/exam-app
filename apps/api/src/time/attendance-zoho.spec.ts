import { namedCodes } from './time-core';
import { absenceRun, punchWatch, shiftEndMinute } from './punch-watch';
import { unavailableOn, unavailableText, type Unavailable } from './availability-rules';

// Attendance and roster (Zoho comparison answers): the pure rules of the build.
describe('answer 3301 (2): named people by employee code', () => {
  it('reads a comma or line list, ignores case and spaces', () => {
    expect(namedCodes(' kf-0177, KF-0182\nkf-0190 ')).toEqual(new Set(['KF-0177', 'KF-0182', 'KF-0190']));
  });
  it('an empty list names nobody (negative)', () => {
    expect(namedCodes('').size).toBe(0);
    expect(namedCodes(' , \n ').size).toBe(0);
  });
});

describe('answers 3301 (1), 3320 (1) and (4): punch reminders and auto clock-out', () => {
  const day = { shiftStart: 540, shiftEnd: 1080 }; // 09:00-18:00
  const base = { shift: day, hasIn: false, hasOut: false, remindAfter: 15, managerAfter: 30, autoOutHours: null };
  it('no check-in: the person at start + 15, the manager at + 45, nothing once the shift is over', () => {
    expect(punchWatch({ ...base, nowMin: 554 })).toEqual([]);
    expect(punchWatch({ ...base, nowMin: 555 })).toEqual(['remind_in']);
    expect(punchWatch({ ...base, nowMin: 585 })).toEqual(['remind_in', 'manager_in']);
    expect(punchWatch({ ...base, nowMin: 1080 })).toEqual([]);
  });
  it('checked in, not out: after the end, then the manager; auto clock-out replaces both once due', () => {
    const inside = { ...base, hasIn: true };
    expect(punchWatch({ ...inside, nowMin: 1094 })).toEqual([]);
    expect(punchWatch({ ...inside, nowMin: 1095 })).toEqual(['remind_out']);
    expect(punchWatch({ ...inside, nowMin: 1125 })).toEqual(['remind_out', 'manager_out']);
    expect(punchWatch({ ...inside, nowMin: 1320, autoOutHours: 4 })).toEqual(['auto_out']);
    expect(punchWatch({ ...inside, nowMin: 1319, autoOutHours: 4 })).toEqual(['remind_out', 'manager_out']);
  });
  it('a night shift ends the next morning', () => {
    const night = { ...base, shift: { shiftStart: 1320, shiftEnd: 360 }, hasIn: true };
    expect(shiftEndMinute(night.shift)).toBe(1800);
    expect(punchWatch({ ...night, nowMin: 1500 })).toEqual([]);
    expect(punchWatch({ ...night, nowMin: 1815 })).toEqual(['remind_out']);
  });
  it('negative: reminders off and auto clock-out off do nothing; a day with both punches does nothing', () => {
    expect(punchWatch({ ...base, remindAfter: null, nowMin: 700 })).toEqual([]);
    expect(punchWatch({ ...base, hasIn: true, remindAfter: null, nowMin: 1400 })).toEqual([]);
    expect(punchWatch({ ...base, hasIn: true, hasOut: true, autoOutHours: 1, nowMin: 1400 })).toEqual([]);
  });
});

describe('answer 3320 (2): staff availability', () => {
  const rows: Unavailable[] = [
    { id: 'tue', weekday: 2, onDate: null, validFrom: '2026-12-22', validTo: null, note: 'College' },
    { id: 'once', weekday: null, onDate: '2026-12-31', validFrom: '2026-12-15', validTo: null, note: null },
    { id: 'ended', weekday: 4, onDate: null, validFrom: '2026-12-01', validTo: '2026-12-20', note: null },
  ];
  it('every week from its first day, and one date', () => {
    expect(unavailableOn(rows, '2026-12-29')?.id).toBe('tue');
    expect(unavailableOn(rows, '2026-12-31')?.id).toBe('once');
    expect(unavailableOn(rows, '2026-12-17')?.id).toBe('ended');
    expect(unavailableText(rows[0]!)).toBe('Not available (every Tuesday): College');
  });
  it('negative: before it starts, after it ends, and other days are available', () => {
    expect(unavailableOn(rows, '2026-12-15')).toBeNull(); // a Tuesday before the weekly row starts
    expect(unavailableOn(rows, '2026-12-24')).toBeNull(); // a Thursday after the row ended
    expect(unavailableOn(rows, '2026-12-30')).toBeNull();
  });
});

describe('answer 3311 (1): absent days in a row', () => {
  const day = (on: string, status: string) => ({ on, status });
  it('counts the absent days back from the latest, skipping weekly offs and holidays', () => {
    const days = [day('2026-12-07', 'present'), day('2026-12-08', 'absent'), day('2026-12-09', 'absent'), day('2026-12-12', 'weekly_off'), day('2026-12-13', 'holiday'), day('2026-12-14', 'absent')];
    expect(absenceRun(days, new Set())).toEqual({ from: '2026-12-08', to: '2026-12-14', days: 3, lastPresentOn: '2026-12-07' });
  });
  it('negative: leave, a waiting leave or fix, or a present latest day break the run', () => {
    expect(absenceRun([day('2026-12-08', 'absent'), day('2026-12-09', 'leave'), day('2026-12-10', 'absent')], new Set())).toEqual({ from: '2026-12-10', to: '2026-12-10', days: 1, lastPresentOn: '2026-12-09' });
    expect(absenceRun([day('2026-12-08', 'absent'), day('2026-12-09', 'absent'), day('2026-12-10', 'absent')], new Set(['2026-12-09']))).toMatchObject({ days: 1, lastPresentOn: '2026-12-09' });
    expect(absenceRun([day('2026-12-08', 'absent'), day('2026-12-09', 'present')], new Set())).toBeNull();
    expect(absenceRun([], new Set())).toBeNull();
  });
});
