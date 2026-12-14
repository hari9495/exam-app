import { bondDue } from './fnf-recoveries';

// W-021: YX-LC-06 / YX-LC-07 training-bond recovery in the F&F (M07 Q5), positive and negative.
describe('bondDue (YX-LC-06, YX-LC-07)', () => {
  const accepted = new Date('2026-01-01T09:30:00Z');
  it('recovers the share of the 12-month bond not served', () => {
    expect(bondDue(36500, accepted, '2026-07-02').toFixed(2)).toBe('18300.00'); // 183 of 365 days left
    expect(bondDue(30000, accepted, '2026-01-01').toFixed(2)).toBe('30000.00');
  });
  it('negative: nothing once the bond has run, or for a last day before it began', () => {
    expect(bondDue(30000, accepted, '2027-01-01').toFixed(2)).toBe('0.00');
    expect(bondDue(30000, accepted, '2025-12-31').toFixed(2)).toBe('0.00');
  });
});
