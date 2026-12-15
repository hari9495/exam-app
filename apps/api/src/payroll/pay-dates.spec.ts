import { payDateOf, releaseTooLate, shiftPayDay } from './pay-dates';

describe('payslip release and pay day (answer 3101)', () => {
  it('a release is allowed up to the day before pay day; "when published" always', () => {
    expect(releaseTooLate(0, 0)).toBe(false);
    expect(releaseTooLate(0, 5)).toBe(false);
    expect(releaseTooLate(4, 5)).toBe(false);
    expect(releaseTooLate(5, 5)).toBe(true);
    expect(releaseTooLate(6, 5)).toBe(true);
    // Paid on the month's last day: a release after the month ends is always too late.
    expect(releaseTooLate(1, 0)).toBe(true);
  });

  it('pay day 0 is the last day of the month, otherwise that many days after it', () => {
    expect(payDateOf(0, '2026-02')).toBe('2026-02-28');
    expect(payDateOf(5, '2026-02')).toBe('2026-03-05');
    expect(payDateOf(1, '2026-12')).toBe('2027-01-01');
  });
});

describe('answer 3305 (1): pay day on a weekend or holiday', () => {
  const holidays = new Set(['2026-10-02']);
  it('moves to the working day before (default) or after, past weekends and holidays', () => {
    // Sat 3 Oct 2026 -> Thu 1 Oct before (Fri 2 Oct is a holiday); Mon 5 Oct after.
    expect(shiftPayDay('2026-10-03', 'previous', holidays)).toBe('2026-10-01');
    expect(shiftPayDay('2026-10-03', 'next', holidays)).toBe('2026-10-05');
    expect(shiftPayDay('2026-10-02', 'next', holidays)).toBe('2026-10-05');
  });
  it('negative: a working day, or the rule "no change", stays put', () => {
    expect(shiftPayDay('2026-10-01', 'previous', holidays)).toBe('2026-10-01');
    expect(shiftPayDay('2026-10-03', 'none', holidays)).toBe('2026-10-03');
  });
});
