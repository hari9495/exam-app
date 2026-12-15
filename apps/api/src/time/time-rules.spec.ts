import { DayRule, evaluateDay, instantAt } from './time-maths';
import { bradfordScore, compOffDays, encashByLaw, nightMinutes, workSpans, partDay, takeFromLeave, daysWorked, eligibilityWindow, maternityChecks, mondayOf, overlapsNight, otSettlement, overtimeFor, patternCell, payOfDay, quarterOf, resolveDay, restConflicts, scheduledMinutes, teamDot, shortBand, dayBreaks, frequentBreaks, workOnForPunch, type ShiftTimes } from './time-rules';

const Z = 'Asia/Kolkata';
const rule = (start: number, end: number): DayRule => ({ shiftStart: start, shiftEnd: end, graceMinutes: 10, halfDayMinutes: 240, fullDayMinutes: 480, breakMinutes: 30, breakAboveMinutes: 300 });
const shift = (id: string, start: number, end: number): ShiftTimes => ({ ...rule(start, end), shiftId: id, name: id, night: end < start });
const M = shift('M', 360, 840); // 6 am – 2 pm
const A = shift('A', 840, 1320); // 2 pm – 10 pm
const N = shift('N', 1320, 360); // 10 pm – 6 am, across midnight

describe('shift patterns (Q2)', () => {
  it('a 4-on / 2-off cycle from 1 Oct places offs correctly for 60 days (acceptance, YX-AT-02)', () => {
    const p = { kind: 'cycle' as const, cycle: ['G', 'G', 'G', 'G', null, null] };
    const offs: string[] = [];
    for (let k = 0; k < 60; k++) {
      const on = new Date(Date.UTC(2026, 9, 1 + k)).toISOString().slice(0, 10);
      if (patternCell(p, '2026-10-01', 0, on) === null) offs.push(on);
    }
    expect(offs.slice(0, 4)).toEqual(['2026-10-05', '2026-10-06', '2026-10-11', '2026-10-12']);
    expect(offs).toHaveLength(20);
    // Before the start date the cycle runs backwards consistently (never a negative index).
    expect(patternCell(p, '2026-10-01', 0, '2026-09-30')).toBeNull();
    expect(patternCell(p, '2026-10-01', 0, '2026-09-26')).toBe('G');
  });

  it('a 3-shift rotation with crew offsets puts each crew on a different shift the same day', () => {
    const week = (s: string) => [s, s, s, s, s, s, null];
    const p = { kind: 'cycle' as const, cycle: [...week('M'), ...week('A'), ...week('N')] };
    const on = '2026-10-05';
    expect([0, 7, 14].map((o) => patternCell(p, on, o, on))).toEqual(['M', 'A', 'N']);
    expect(patternCell(p, on, 0, '2026-10-12')).toBe('A');
    expect(patternCell(p, on, 0, '2026-10-11')).toBeNull();
  });

  it('a weekly pattern follows the weekday', () => {
    const p = { kind: 'weekly' as const, cycle: ['G', 'G', 'G', 'G', 'G', 'H', null] };
    expect(patternCell(p, '2026-01-01', 3, '2026-10-10')).toBe('H'); // Saturday; the offset never moves a weekly pattern
    expect(patternCell(p, '2026-01-01', 0, '2026-10-11')).toBeNull();
  });

  it('resolves roster over pattern over location (Q1)', () => {
    const loc = { rule: shift('LOC', 570, 1110), weeklyOff: false };
    const by = (id: string) => ({ M, A, N })[id as 'M'] ?? null;
    expect(resolveDay({ roster: { shiftId: null, isOff: true }, pattern: 'M', location: loc, shiftOn: by })).toMatchObject({ shift: null, weeklyOff: true, source: 'roster' });
    expect(resolveDay({ roster: { shiftId: 'N', isOff: false }, pattern: null, location: loc, shiftOn: by }).shift?.shiftId).toBe('N');
    expect(resolveDay({ roster: null, pattern: null, location: loc, shiftOn: by })).toMatchObject({ weeklyOff: true, source: 'pattern' });
    expect(resolveDay({ roster: null, pattern: undefined, location: { ...loc, weeklyOff: true }, shiftOn: by })).toMatchObject({ weeklyOff: true, source: 'location' });
    // A shift with no version in force falls back to the location's shift.
    expect(resolveDay({ roster: null, pattern: 'X', location: loc, shiftOn: by }).shift?.shiftId).toBe('LOC');
  });

  it('expects a shift less its fixed break', () => {
    expect(scheduledMinutes(M)).toBe(450);
    expect(scheduledMinutes(rule(600, 840))).toBe(240);
  });
});

describe('the night-shift day boundary (YX-AT-13)', () => {
  const at = (on: string, minute: number) => instantAt(on, Z, minute);
  const nightThenOff = (on: string) => (on === '2026-10-05' ? N : null);

  it('a check-out at 6:05 am after a night shift belongs to the night it started', () => {
    expect(workOnForPunch(at('2026-10-06', 365), Z, 'out', nightThenOff)).toBe('2026-10-05');
  });

  it('a check-in at 9:55 pm starts tonight’s night shift', () => {
    expect(workOnForPunch(at('2026-10-05', 1315), Z, 'in', nightThenOff)).toBe('2026-10-05');
  });

  it('long after the night shift ended, a punch is today', () => {
    expect(workOnForPunch(at('2026-10-06', 13 * 60), Z, 'in', nightThenOff)).toBe('2026-10-06');
  });

  it('a check-in for today’s morning shift is today even right after a night shift', () => {
    const nightThenMorning = (on: string) => (on === '2026-10-05' ? N : M);
    expect(workOnForPunch(at('2026-10-06', 350), Z, 'in', nightThenMorning)).toBe('2026-10-06');
    expect(workOnForPunch(at('2026-10-06', 350), Z, 'out', nightThenMorning)).toBe('2026-10-05');
  });

  it('day shifts never move', () => {
    expect(workOnForPunch(at('2026-10-06', 30), Z, 'out', () => M)).toBe('2026-10-06');
  });
});

describe('roster conflicts (YX-AT-07) and the night window (YX-AT-25)', () => {
  it('flags too little rest and overlaps', () => {
    const c = restConflicts(
      [
        { on: '2026-10-05', shift: N },
        { on: '2026-10-06', shift: M },
        { on: '2026-10-07', shift: A },
      ],
      11 * 60,
    );
    expect(c).toEqual([{ on: '2026-10-06', kind: 'rest', message: 'Only 0 h rest after the shift before (at least 11 h)' }]);
    expect(restConflicts([{ on: '2026-10-05', shift: N }, { on: '2026-10-06', shift: shift('E', 300, 600) }], 0)[0].kind).toBe('overlap');
    expect(restConflicts([{ on: '2026-10-05', shift: A }, { on: '2026-10-06', shift: null }, { on: '2026-10-07', shift: M }], 11 * 60)).toEqual([]);
  });

  it('knows which shifts touch 7 pm – 6 am', () => {
    const w = { start: 1140, end: 360 };
    expect(overlapsNight(N, w)).toBe(true);
    expect(overlapsNight(A, w)).toBe(true); // 2 pm – 10 pm runs past 7 pm
    expect(overlapsNight(M, w)).toBe(false); // 6 am – 2 pm
    expect(overlapsNight(shift('E', 300, 600), w)).toBe(true); // 5 am start
    expect(overlapsNight(shift('G', 570, 1110), w)).toBe(false); // 9:30 – 6:30 pm
  });
});

describe('overtime maths (Q7, YX-AT-04)', () => {
  const r = { minMinutes: 30, roundMinutes: 15, dailyCapMinutes: null };
  const law = { dailyMaxWorkMinutes: 600, quarterlyOtMinutes: 7500 };
  it('7 minutes past the end is no overtime (acceptance)', () => {
    expect(overtimeFor({ category: 'normal', workedMinutes: 457, scheduledMinutes: 450, rule: r, statutory: law, quarterUsedMinutes: 0 })).toEqual({ raw: 7, eligible: 0, payable: 0, overCap: 0 });
  });
  it('rounds down to the unit above the minimum', () => {
    expect(overtimeFor({ category: 'normal', workedMinutes: 450 + 104, scheduledMinutes: 450, rule: r, statutory: law, quarterUsedMinutes: 0 }).eligible).toBe(90);
  });
  it('caps at the law’s day (10 hours of work) and the quarter; the rest is flagged', () => {
    const day = overtimeFor({ category: 'normal', workedMinutes: 450 + 240, scheduledMinutes: 450, rule: r, statutory: law, quarterUsedMinutes: 0 });
    expect(day).toEqual({ raw: 240, eligible: 240, payable: 150, overCap: 90 });
    const quarter = overtimeFor({ category: 'normal', workedMinutes: 450 + 120, scheduledMinutes: 450, rule: r, statutory: law, quarterUsedMinutes: 7440 });
    expect(quarter).toMatchObject({ payable: 60, overCap: 60 });
    expect(overtimeFor({ category: 'normal', workedMinutes: 600, scheduledMinutes: 450, rule: { ...r, dailyCapMinutes: 60 }, statutory: law, quarterUsedMinutes: 0 })).toMatchObject({ eligible: 150, payable: 60, overCap: 90 });
  });
  it('counts every minute worked on a weekly off or holiday', () => {
    expect(overtimeFor({ category: 'holiday', workedMinutes: 480, scheduledMinutes: 450, rule: r, statutory: law, quarterUsedMinutes: 0 })).toMatchObject({ raw: 480, eligible: 480, payable: 480 });
  });
  it('turns approved minutes into comp-off days', () => {
    expect([compOffDays(200, 240, 480), compOffDays(240, 240, 480), compOffDays(500, 240, 480)]).toEqual([0, 0.5, 1]);
  });
  it('knows the quarter', () => {
    expect(quarterOf('2026-11-15')).toEqual({ from: '2026-10-01', to: '2026-12-31' });
  });
});

describe('factory overtime is paid (founder decision 9 Oct 2026)', () => {
  it('covered by the Factories Act: always paid, never below the legal rate; otherwise the rule decides', () => {
    expect(otSettlement({ settle: 'comp_off', rate: 1.5 }, { covered: true, legalRate: 2 })).toEqual({ settle: 'pay', rate: 2 });
    expect(otSettlement({ settle: 'pay', rate: 2.5 }, { covered: true, legalRate: 2 })).toEqual({ settle: 'pay', rate: 2.5 });
    expect(otSettlement({ settle: 'comp_off', rate: 1.5 }, { covered: false, legalRate: 2 })).toEqual({ settle: 'comp_off', rate: 1.5 });
  });
});

describe('maternity eligibility (YX-LV-10)', () => {
  const v = { maternityWeeks: 26, maternityWeeksThirdChild: 12, beforeDeliveryWeeks: 8, eligibilityDaysWorked: 80 };
  it('needs 80 days worked in the 12 months before the expected date', () => {
    const base = { values: v, maternityCase: 'birth' as const, expectedOn: '2027-01-20', from: '2027-01-01', to: '2027-06-30' };
    expect(maternityChecks({ ...base, worked: 80 })).toEqual([]);
    expect(maternityChecks({ ...base, worked: 79 })[0]).toBe('Maternity leave needs at least 80 days worked in the 12 months before the expected date. Our records show 79. Ask HR if days are missing.');
    expect(eligibilityWindow('2027-01-20')).toEqual({ from: '2026-01-20', to: '2027-01-19' });
  });
  it('limits the weeks by case and the start to 8 weeks before delivery', () => {
    const base = { values: v, expectedOn: '2027-03-01', worked: 200 };
    expect(maternityChecks({ ...base, maternityCase: 'birth', from: '2026-12-01', to: '2027-05-31' })).toEqual(['Maternity leave can start at most 8 weeks before the expected date of delivery.']);
    expect(maternityChecks({ ...base, maternityCase: 'adoption', from: '2027-03-01', to: '2027-06-30' })[0]).toMatch(/at most 12 weeks/);
    expect(maternityChecks({ ...base, maternityCase: 'miscarriage', from: '2027-03-01', to: '2027-04-11' })).toEqual([]);
  });
  it('counts present days, half days and paid holidays as days worked', () => {
    expect(daysWorked(['present', 'half_day', 'holiday', 'absent', 'leave', 'weekly_off'])).toBe(3);
  });
});

describe('what a day pays (§B6)', () => {
  it('pays worked days, paid leave, holidays and offs; LOP for unpaid leave and absence', () => {
    expect(payOfDay({ status: 'present', leavePart: null, leavePaid: null })).toEqual({ paid: 1, lop: 0 });
    expect(payOfDay({ status: 'leave', leavePart: 'full', leavePaid: false })).toEqual({ paid: 0, lop: 1 });
    expect(payOfDay({ status: 'present', leavePart: 'first', leavePaid: false })).toEqual({ paid: 0.5, lop: 0.5 });
    expect(payOfDay({ status: 'absent', leavePart: 'second', leavePaid: true })).toEqual({ paid: 0.5, lop: 0.5 });
    expect(payOfDay({ status: 'half_day', leavePart: null, leavePaid: null })).toEqual({ paid: 0.5, lop: 0.5 });
    expect(payOfDay({ status: 'missing_out', leavePart: null, leavePaid: null })).toEqual({ paid: 0, lop: 1 });
    expect(payOfDay({ status: 'weekly_off', leavePart: null, leavePaid: null })).toEqual({ paid: 1, lop: 0 });
  });
  it('finds the Monday', () => {
    expect(mondayOf('2026-10-11')).toBe('2026-10-05');
    expect(mondayOf('2026-10-05')).toBe('2026-10-05');
  });
});

describe('Timesheet mode (D1, YX-AT-09)', () => {
  const base = { on: '2026-10-06', zone: Z, weeklyOff: false, holiday: null, leave: null, punches: [], fix: null, rule: rule(570, 1110), now: new Date('2026-10-08T00:00:00Z') };
  it('the day follows the approved hours; no approved timesheet is the exception', () => {
    expect(evaluateDay({ ...base, mode: 'timesheet', timesheetMinutes: 480 }).status).toBe('present');
    expect(evaluateDay({ ...base, mode: 'timesheet', timesheetMinutes: 300 }).status).toBe('half_day');
    expect(evaluateDay({ ...base, mode: 'timesheet', timesheetMinutes: 0 }).status).toBe('absent');
    expect(evaluateDay({ ...base, mode: 'timesheet', timesheetMinutes: null }).status).toBe('no_timesheet');
    expect(evaluateDay({ ...base, mode: 'timesheet', timesheetMinutes: 480, weeklyOff: true }).status).toBe('weekly_off');
  });
});

// Batch C item 15: a team calendar dot from the day's status, late minutes and place.
describe('team calendar dots', () => {
  it('present, late, remote, half day, absent and missing; leave, holidays and weekly offs have none', () => {
    expect(teamDot('present', 0, 'office')).toBe('present');
    expect(teamDot('present', null, 'unknown')).toBe('present');
    expect(teamDot('present', 1, 'remote')).toBe('late');
    expect(teamDot('present', 0, 'remote')).toBe('remote');
    expect(teamDot('half_day', 20, 'office')).toBe('half_day');
    expect(teamDot('absent', null, 'unknown')).toBe('absent');
    expect(teamDot('missing_in', null, 'unknown')).toBe('missing');
    expect(teamDot('missing_out', null, 'office')).toBe('missing');
    for (const s of ['leave', 'holiday', 'weekly_off', 'not_started', 'strike']) expect(teamDot(s, null, 'unknown')).toBeNull();
  });
});

// Batch C item 16 (answers 2507, 2508): short-hours bands and frequent breaks.
describe('short hours and breaks', () => {
  const bands: [number, number, number] = [4, 6, 8];
  it('bands only days short of the full day: under 4 h, 4-6 h, 6-8 h (limits belong to the next band)', () => {
    expect(shortBand(239, 480, bands)).toBe('b1');
    expect(shortBand(240, 480, bands)).toBe('b2');
    expect(shortBand(359, 480, bands)).toBe('b2');
    expect(shortBand(360, 480, bands)).toBe('b3');
    expect(shortBand(479, 480, bands)).toBe('b3');
    expect(shortBand(480, 480, bands)).toBeNull();
    // A 9-hour shift worked 8.5 h is short but above the last band: not in any.
    expect(shortBand(510, 540, bands)).toBeNull();
    // Company bands 3, 5, 7.
    expect(shortBand(200, 480, [3, 5, 7])).toBe('b2');
  });
  const t = (hhmm: string) => new Date(`2026-11-10T${hhmm}:00+05:30`);
  it('breaks are break punches and clock-in-again gaps; the last clock-out is not a break', () => {
    expect(dayBreaks([{ at: t('09:00'), kind: 'in' }, { at: t('18:00'), kind: 'out' }])).toEqual({ count: 0, minutes: 0 });
    expect(dayBreaks([{ at: t('09:00'), kind: 'in' }, { at: t('11:00'), kind: 'break_start' }, { at: t('11:15'), kind: 'break_end' }, { at: t('13:00'), kind: 'out' }, { at: t('13:40'), kind: 'in' }, { at: t('18:00'), kind: 'out' }])).toEqual({ count: 2, minutes: 55 });
    // An unfinished break (no end) is not counted.
    expect(dayBreaks([{ at: t('09:00'), kind: 'in' }, { at: t('17:00'), kind: 'break_start' }])).toEqual({ count: 0, minutes: 0 });
  });
  it('frequent: more than the number, or at least the minutes', () => {
    const limit = { count: 3, minutes: 60 };
    expect(frequentBreaks({ count: 3, minutes: 59 }, limit)).toBe(false);
    expect(frequentBreaks({ count: 4, minutes: 20 }, limit)).toBe(true);
    expect(frequentBreaks({ count: 1, minutes: 60 }, limit)).toBe(true);
  });
});

// Answers 3251 / 3252: late penalty and absent days taken from leave first.
describe('takeFromLeave', () => {
  const bal = [{ id: 'el', kind: 'earned', balance: 4 }, { id: 'cl', kind: 'casual', balance: 1.75 }, { id: 'sl', kind: 'sick', balance: 9 }];
  it('casual first in half days, then earned; never sick, never below zero', () => {
    expect(takeFromLeave(3, bal, 'casual_first')).toEqual([{ id: 'cl', days: 1.5 }, { id: 'el', days: 1.5 }]);
    expect(takeFromLeave(2, bal, 'earned_first')).toEqual([{ id: 'el', days: 2 }]);
    expect(takeFromLeave(20, bal, 'casual_first')).toEqual([{ id: 'cl', days: 1.5 }, { id: 'el', days: 4 }]);
  });
  it('nothing to take: no balance, a negative balance, or nothing needed', () => {
    expect(takeFromLeave(2, [{ id: 'cl', kind: 'casual', balance: -1 }], 'casual_first')).toEqual([]);
    expect(takeFromLeave(0, bal, 'casual_first')).toEqual([]);
    expect(takeFromLeave(0.4, bal, 'casual_first')).toEqual([]);
  });
});

// Answer 3299 (b) / (c): quarter days and hours on one working day.
describe('partDay', () => {
  const one = [{ portion: 1 }];
  it('a quarter day or hours become the share of the day; nothing asked keeps the usual day', () => {
    expect(partDay({ quarterDays: true }, 'CL', { dayPortion: 0.25 }, one, 'full', 'full')).toEqual({ portion: 0.25 });
    expect(partDay({ inHours: true, hoursPerDay: 8 }, 'CL', { hours: 3 }, one, 'full', 'full')).toEqual({ portion: 0.38 });
    expect(partDay({}, 'CL', {}, one, 'full', 'full')).toBeNull();
  });
  it('refused: the type does not allow it, both given, more than a day, a half day, a whole day of hours, odd hours', () => {
    expect(partDay({}, 'CL', { dayPortion: 0.75 }, one, 'full', 'full')).toBe('CL is not taken in quarter days.');
    expect(partDay({ quarterDays: true }, 'CL', { hours: 2 }, one, 'full', 'full')).toBe('CL is taken in days, not hours.');
    expect(partDay({ quarterDays: true, inHours: true }, 'CL', { hours: 2, dayPortion: 0.25 }, one, 'full', 'full')).toBe('Give hours or a part of the day, not both.');
    expect(partDay({ quarterDays: true }, 'CL', { dayPortion: 0.25 }, [{ portion: 1 }, { portion: 1 }], 'full', 'full')).toMatch(/one full working day/);
    expect(partDay({ quarterDays: true }, 'CL', { dayPortion: 0.25 }, one, 'second', 'full')).toMatch(/one full working day/);
    expect(partDay({ inHours: true, hoursPerDay: 8 }, 'CL', { hours: 8 }, one, 'full', 'full')).toMatch(/0.5 to 7.5 hours/);
    expect(partDay({ inHours: true, hoursPerDay: 8 }, 'CL', { hours: 1.25 }, one, 'full', 'full')).toMatch(/in half hours/);
  });
});

// Answer 3299 (a): spells x spells x days.
describe('bradfordScore', () => {
  it('counts runs of days as spells: 3 one-day spells score 27, one 3-day spell scores 3', () => {
    expect(bradfordScore(['2026-03-02', '2026-05-11', '2026-08-20'])).toEqual({ spells: 3, days: 3, score: 27 });
    expect(bradfordScore(['2026-03-04', '2026-03-02', '2026-03-03'])).toEqual({ spells: 1, days: 3, score: 3 });
  });
  it('no absence scores 0; a repeated date counts once', () => {
    expect(bradfordScore([])).toEqual({ spells: 0, days: 0, score: 0 });
    expect(bradfordScore(['2026-03-02', '2026-03-02'])).toEqual({ spells: 1, days: 1, score: 1 });
  });
});

// Answer 3233 / A3: earned leave cashed in on request at the end of the calendar year under the OSH Code.
describe('encashByLaw', () => {
  it('open in December for a worker the OSH Code covers', () => expect(encashByLaw('osh', true, 12)).toBe(true));
  it('closed in other months, under the old Factories Act rule, or when not covered (negative)', () => {
    expect(encashByLaw('osh', true, 11)).toBe(false);
    expect(encashByLaw('factories', true, 12)).toBe(false);
    expect(encashByLaw('osh', false, 12)).toBe(false);
  });
});

// Answer 3299 (f): late-night minutes inside the location's window, India time.
describe('nightMinutes', () => {
  const t = (iso: string) => new Date(`${iso}+05:30`);
  it('a night shift 20:00-04:00 has 6 hours inside 22-06; an evening till 23:30 has 1.5 hours', () => {
    expect(nightMinutes([{ from: t('2026-12-15T20:00:00'), to: t('2026-12-16T04:00:00') }], '22-06', '2026-12-15')).toBe(360);
    expect(nightMinutes([{ from: t('2026-12-15T14:00:00'), to: t('2026-12-15T23:30:00') }], '22-06', '2026-12-15')).toBe(90);
  });
  it('an early start at 05:00 counts the hour before 06:00 of the same day', () => {
    expect(nightMinutes([{ from: t('2026-12-15T05:00:00'), to: t('2026-12-15T13:00:00') }], '22-06', '2026-12-15')).toBe(60);
  });
  it('a day shift, the window off, or a bad window count nothing (negative)', () => {
    const day = [{ from: t('2026-12-15T09:00:00'), to: t('2026-12-15T18:00:00') }];
    expect(nightMinutes(day, '22-06', '2026-12-15')).toBe(0);
    expect(nightMinutes([{ from: t('2026-12-15T20:00:00'), to: t('2026-12-16T04:00:00') }], 'off', '2026-12-15')).toBe(0);
    expect(nightMinutes(day, '2-6', '2026-12-15')).toBe(0);
  });
  it('workSpans pairs check-ins with the next check-out and drops an open check-in', () => {
    const a = t('2026-12-15T09:00:00');
    const b = t('2026-12-15T13:00:00');
    const c = t('2026-12-15T14:00:00');
    expect(workSpans([{ kind: 'in', at: a }, { kind: 'out', at: b }, { kind: 'in', at: c }])).toEqual([{ from: a, to: b }]);
  });
});
