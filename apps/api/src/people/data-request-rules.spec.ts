import { BOARD_LINE, nomineeMatches, ANSWERED_KINDS, answerOpen, dueOn, erasureStep, extendedTo, itemsFor, keptByLaw, refFor } from './data-request-rules';

describe('data request rules (DSAR parts 1 and 2)', () => {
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

  it('one checklist row per module holding data, in module order, with the action of the kind', () => {
    expect(itemsFor('access', { leave: 3, people: 1, payroll: 0, assistant: null })).toEqual([
      { module: 'people', action: 'include', records: 1 },
      { module: 'leave', action: 'include', records: 3 },
      { module: 'assistant', action: 'include', records: null },
    ]);
    expect(itemsFor('correction', { people: 2 })).toEqual([{ module: 'people', action: 'correct', records: 2 }]);
  });

  it('negative: an empty module gets no row; nothing found still leaves the People (or Hire) row', () => {
    expect(itemsFor('erasure', { people: 0, leave: 0 })).toEqual([{ module: 'people', action: 'erase', records: null }]);
    expect(itemsFor('access', { hiring: 0 })).toEqual([{ module: 'hiring', action: 'include', records: null }]);
  });

  it('an answer downloads for 30 days after it is ready, not before and not after', () => {
    const ready = new Date('2026-11-03T10:00:00Z');
    expect(answerOpen(ready, new Date('2026-12-03T09:59:00Z'))).toBe(true);
    expect(answerOpen(ready, new Date('2026-12-03T10:01:00Z'))).toBe(false);
    expect(answerOpen(null, new Date('2026-11-04T00:00:00Z'))).toBe(false);
  });

  it('part 3: a former employee: People and the help desk are erased, statutory modules kept, the rest by hand', () => {
    expect(erasureStep('former_employee', 'people')).toEqual({ step: 'erase' });
    expect(erasureStep('offer', 'helpdesk')).toEqual({ step: 'erase' });
    expect(erasureStep('former_employee', 'payroll')).toEqual({ step: 'keep', law: { table: 'payslips', years: 'payroll.document_retention_years' } });
    expect(erasureStep('former_employee', 'leave').law?.table).toBe('statutory_registers');
    expect(erasureStep('former_employee', 'learning')).toEqual({ step: 'by_hand' });
    expect(erasureStep('candidate', 'hiring')).toEqual({ step: 'by_hand' });
  });

  it('part 3 negative: someone still working here keeps everything but their help desk words (answers 3169, 3172)', () => {
    expect(erasureStep('employee', 'people')).toEqual({ step: 'keep' });
    expect(erasureStep('employee', 'learning')).toEqual({ step: 'keep' });
    expect(erasureStep('employee', 'helpdesk')).toEqual({ step: 'erase' });
  });

  it('part 3: the kept reason names until when, fits the column, and the erasure log is an answer', () => {
    expect(keptByLaw('Payslips: wage records.', '2032-03-31')).toBe('Kept by law until 2032-03-31: Payslips: wage records.');
    expect(keptByLaw('x'.repeat(300), null)).toHaveLength(200);
    expect(ANSWERED_KINDS).toContain('erasure');
  });
});

describe('data request rules (DSAR part 4)', () => {
  const row = { name: 'Meera Rao', relation: 'Spouse', email: 'meera@home.test', phone: '+91 98450 12345' };
  it('a nominee matches on name and relation, and email or phone (case, spacing and country code do not matter)', () => {
    expect(nomineeMatches(row, { name: '  meera  rao ', relation: 'spouse', email: 'MEERA@home.test' })).toBe(true);
    expect(nomineeMatches(row, { name: 'Meera Rao', relation: 'Spouse', phone: '9845012345' })).toBe(true);
  });
  it('negative: another name, another relation, or neither contact matching is refused', () => {
    expect(nomineeMatches(row, { name: 'Meera R', relation: 'Spouse', email: 'meera@home.test' })).toBe(false);
    expect(nomineeMatches(row, { name: 'Meera Rao', relation: 'Sister', email: 'meera@home.test' })).toBe(false);
    expect(nomineeMatches(row, { name: 'Meera Rao', relation: 'Spouse', email: 'other@home.test', phone: '9000000000' })).toBe(false);
    expect(nomineeMatches(row, { name: 'Meera Rao', relation: 'Spouse' })).toBe(false);
    // A nominee row with no phone never matches on an empty phone.
    expect(nomineeMatches({ ...row, phone: null }, { name: 'Meera Rao', relation: 'Spouse', phone: '' })).toBe(false);
  });
  it('the grievance answer names the Data Protection Board of India', () => {
    expect(BOARD_LINE).toMatch(/Data Protection Board of India/);
  });
});
