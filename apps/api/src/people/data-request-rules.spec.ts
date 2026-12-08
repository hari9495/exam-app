import { answerOpen, dueOn, extendedTo, itemsFor, refFor } from './data-request-rules';

describe('data request rules (DSAR part 1)', () => {
  it('numbers requests per year: DSR-26-0031', () => {
    expect(refFor('2026-11-03', 31)).toBe('DSR-26-0031');
    expect(refFor('2027-01-01', 1)).toBe('DSR-27-0001');
  });

  it('counts the due date from the day identity is verified; a grievance uses its own days', () => {
    expect(dueOn('2026-11-03', 'access', 30, 60)).toBe('2026-12-03');
    expect(dueOn('2026-11-03', 'grievance', 30, 60)).toBe('2027-01-02');
  });

  it('negative: never past the 90-day outer limit, even with a longer setting', () => {
    expect(dueOn('2026-11-03', 'grievance', 30, 120)).toBe('2027-02-01');
  });

  it('extends once by the same days, capped at the outer limit; nothing left to add gives null', () => {
    expect(extendedTo('2026-11-03', '2026-12-03', 30)).toBe('2027-01-02');
    expect(extendedTo('2026-11-03', '2027-01-20', 30)).toBe('2027-02-01');
    expect(extendedTo('2026-11-03', '2027-02-01', 30)).toBeNull();
  });

  it('one checklist row for the record, with the action of the kind', () => {
    expect(itemsFor('access')).toEqual([{ module: 'people', action: 'include' }]);
    expect(itemsFor('erasure')).toEqual([{ module: 'people', action: 'erase' }]);
    expect(itemsFor('correction')).toEqual([{ module: 'people', action: 'correct' }]);
  });

  it('an answer downloads for 30 days after it is ready, not before and not after', () => {
    const ready = new Date('2026-11-03T10:00:00Z');
    expect(answerOpen(ready, new Date('2026-12-03T09:59:00Z'))).toBe(true);
    expect(answerOpen(ready, new Date('2026-12-03T10:01:00Z'))).toBe(false);
    expect(answerOpen(null, new Date('2026-11-04T00:00:00Z'))).toBe(false);
  });
});
