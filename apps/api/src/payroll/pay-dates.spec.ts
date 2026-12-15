import { payDateOf, releaseTooLate } from './pay-dates';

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
