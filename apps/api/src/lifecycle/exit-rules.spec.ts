import { checkAnswers } from '../rules-engine/forms';
import { capSegments } from '../employee-history/history-rules';
import { todayIst } from '../org-structure/org-validation';
import { SETTINGS } from '../org-structure/settings-registry';
import { EXIT_INTERVIEW_FORM, EXIT_REASONS_DEFAULT, CLEARANCE_ITEMS_DEFAULT, parseClearanceItems, parseExitReasons, alumniUntil, lwdOnWorkingDay, lwdStage, noticeLabel, parseNotice, standardLwd, vrsBenefit, ageOn, wagesDueBy, workingDaysUntil } from './exit-rules';

describe('exit rules (lifecycle 6c)', () => {
  it('notice in calendar days runs from the day after the resignation', () => {
    expect(standardLwd('2027-01-01', '30d')).toBe('2027-01-31');
    expect(standardLwd('2026-12-20', '15d')).toBe('2027-01-04');
    expect(standardLwd('2026-10-09', '0d')).toBe('2026-10-09');
  });

  it('notice in months keeps the day of the month, clamped to the month end (31 Jan + 1 month)', () => {
    expect(standardLwd('2027-01-31', '1m')).toBe('2027-02-28');
    expect(standardLwd('2028-01-31', '1m')).toBe('2028-02-29');
    expect(standardLwd('2026-11-30', '3m')).toBe('2027-02-28');
    expect(standardLwd('2026-10-15', '2m')).toBe('2026-12-15');
  });

  it('labels and refuses bad periods', () => {
    expect(noticeLabel('30d')).toBe('30 days');
    expect(noticeLabel('1m')).toBe('1 month');
    expect(noticeLabel('0d')).toBe('No notice');
    expect(() => parseNotice('30')).toThrow();
  });

  it('the starter exit interview form checks its answers', () => {
    expect(checkAnswers(EXIT_INTERVIEW_FORM, { main_reason: 'manager', would_return: 'no', rating: 2 }).errors).toEqual({});
    expect(Object.keys(checkAnswers(EXIT_INTERVIEW_FORM, { main_reason: 'manager' }).errors)).toEqual(expect.arrayContaining(['would_return', 'rating']));
  });

  it('final dues within two working days after the last day (YX-LC-08)', () => {
    expect(wagesDueBy('2026-10-30', new Set())).toBe('2026-11-03');
    expect(wagesDueBy('2026-10-30', new Set(['2026-11-02']))).toBe('2026-11-04');
    expect(wagesDueBy('2026-11-03', new Set())).toBe('2026-11-05');
  });

  it('working days left to the F&F deadline skip weekends and holidays; negative once overdue', () => {
    expect(workingDaysUntil('2026-10-30', '2026-11-04', new Set(['2026-11-02']))).toBe(2);
    expect(workingDaysUntil('2026-11-04', '2026-11-04', new Set())).toBe(0);
    expect(workingDaysUntil('2026-11-09', '2026-11-04', new Set())).toBe(-3);
  });

  it('the last day ends at the end of the IST day', () => {
    // 18:29 UTC on 30 Oct is 23:59 IST: still the last day; 18:31 UTC is 31 Oct in India.
    expect(lwdStage('2026-10-30', todayIst(new Date('2026-10-30T18:29:00Z')))).toBe('today');
    expect(lwdStage('2026-10-30', todayIst(new Date('2026-10-30T18:31:00Z')))).toBe('over');
    expect(lwdStage('2026-10-30', '2026-10-29')).toBe('ahead');
  });

  it('alumni access and the exit cut of dated facts', () => {
    expect(alumniUntil('2026-10-30', 7)).toBe('2033-10-30');
    const segs = [{ from: '2026-04-01', to: '2026-09-30', changeId: 'a', values: 1 }, { from: '2026-10-01', to: null, changeId: 'b', values: 2 }, { from: '2026-12-01', to: null, changeId: 'c', values: 3 }];
    expect(capSegments(segs, '2026-10-30')).toEqual([segs[0], { ...segs[1], to: '2026-10-30' }]);
  });

  it('PPL-40 VRS benefit: 45 days a completed year, or the months left to retirement, whichever is lower', () => {
    // 24 years at ₹36,000: 45/30 × 36,000 × 24 = 12,96,000; retiring at 60 from 57 leaves 36 months = 12,96,000 too (equal: per year).
    expect(vrsBenefit({ monthlyWage: 36000, daysPerYear: 45, completedYears: 24, dob: '1969-11-15', today: '2026-11-02', retireAge: 60 })).toEqual({ amount: 1296000, basis: '45 days × 24 years' });
    // Close to retirement: 10 months left is lower than 45 days × 24 years.
    expect(vrsBenefit({ monthlyWage: 36000, daysPerYear: 45, completedYears: 24, dob: '1967-09-01', today: '2026-11-02', retireAge: 60 })).toEqual({ amount: 360000, basis: '10 months left to retirement' });
    // Past the retirement age: nothing left; no completed year: nothing per year.
    expect(vrsBenefit({ monthlyWage: 36000, daysPerYear: 45, completedYears: 30, dob: '1960-01-01', today: '2026-11-02', retireAge: 60 }).amount).toBe(0);
    expect(vrsBenefit({ monthlyWage: 36000, daysPerYear: 45, completedYears: 0, dob: '1980-01-01', today: '2026-11-02', retireAge: 60 })).toEqual({ amount: 0, basis: '45 days × 0 years' });
  });

  it('PPL-40 age: the new age counts on the birthday, not a day before or after', () => {
    expect(ageOn('1981-11-02', '2026-11-02')).toBe(45);
    expect(ageOn('1981-11-02', '2026-11-01')).toBe(44);
    expect(ageOn('1980-02-29', '2026-02-28')).toBe(45);
    expect(ageOn('1980-02-29', '2026-03-01')).toBe(46);
  });
});

describe('answer 3323 (2): a last working day on a weekend or holiday', () => {
  // 2027-01-02 is a Saturday, 2027-01-26 a Tuesday holiday.
  const hol = new Set(['2027-01-26', '2027-01-01']);
  it('moves to the previous working day by default, skipping holidays', () => {
    expect(lwdOnWorkingDay('2027-01-02', 'previous', hol)).toBe('2026-12-31');
    expect(lwdOnWorkingDay('2027-01-26', 'previous', hol)).toBe('2027-01-25');
  });
  it('moves to the next working day, or stays, as the company says', () => {
    expect(lwdOnWorkingDay('2027-01-02', 'next', hol)).toBe('2027-01-04');
    expect(lwdOnWorkingDay('2027-01-02', 'keep', hol)).toBe('2027-01-02');
  });
  it('leaves a working day alone', () => {
    expect(lwdOnWorkingDay('2027-01-05', 'previous', hol)).toBe('2027-01-05');
    expect(lwdOnWorkingDay('2027-01-05', 'next', hol)).toBe('2027-01-05');
  });
});

describe('answer 3308 (2): company exit reasons', () => {
  it('the default is today\'s 10 reasons, all voluntary, and matches the registry', () => {
    const r = parseExitReasons(EXIT_REASONS_DEFAULT);
    expect('reasons' in r && r.reasons).toHaveLength(10);
    expect('reasons' in r && r.reasons.every((x) => x.kind === 'voluntary')).toBe(true);
    expect(SETTINGS['exit.reasons']!.default).toBe(EXIT_REASONS_DEFAULT);
  });
  it('reads reasons in order with their mark, any case', () => {
    expect(parseExitReasons('Own business:Voluntary, Misconduct:involuntary')).toEqual({ reasons: [{ label: 'Own business', kind: 'voluntary' }, { label: 'Misconduct', kind: 'involuntary' }] });
  });
  it('refuses a missing or unknown mark, a duplicate, a too-long name and an empty list', () => {
    expect(parseExitReasons('Own business')).toEqual({ problem: 'Mark "Own business" as voluntary or involuntary.' });
    expect(parseExitReasons('Own business:sometimes')).toHaveProperty('problem');
    expect(parseExitReasons('A:voluntary')).toHaveProperty('problem');
    expect(parseExitReasons('Own business:voluntary,own business:involuntary')).toHaveProperty('problem');
    expect(parseExitReasons(`${'x'.repeat(41)}:voluntary`)).toHaveProperty('problem');
    expect(parseExitReasons(' , ')).toEqual({ problem: 'Keep at least one exit reason.' });
  });
});

describe('answer 3308 (4): company clearance list', () => {
  it('the default is the 5 starter items due on the last working day, and matches the registry', () => {
    const r = parseClearanceItems(CLEARANCE_ITEMS_DEFAULT);
    expect('items' in r && r.items.map((i) => [i.department, i.dueDays])).toEqual([['manager_handover', 0], ['it', 0], ['admin', 0], ['finance', 0], ['hr', 0]]);
    expect(SETTINGS['exit.clearance.items']!.default).toBe(CLEARANCE_ITEMS_DEFAULT);
  });
  it('reads item, team (any case) and days before or after the last day', () => {
    expect(parseClearanceItems('Laptop back:it:-2, Advance settled:Finance:5')).toEqual({ items: [{ title: 'Laptop back', department: 'it', dueDays: -2 }, { title: 'Advance settled', department: 'finance', dueDays: 5 }] });
  });
  it('refuses an unknown team, a day that is not a whole number in range, a missing part and an empty list', () => {
    expect(parseClearanceItems('Keys:Security:0')).toHaveProperty('problem');
    expect(parseClearanceItems('Keys:Admin:1.5')).toHaveProperty('problem');
    expect(parseClearanceItems('Keys:Admin:181')).toHaveProperty('problem');
    expect(parseClearanceItems('Keys:Admin')).toHaveProperty('problem');
    expect(parseClearanceItems(' ')).toEqual({ problem: 'Keep at least one clearance item.' });
  });
});
