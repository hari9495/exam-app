import { readFileSync } from 'fs';
import { join } from 'path';
import { checkShape, dueDayAfter, inForce, wageDue, type RuleSet } from '../statutory/evaluator';
import { stricterDue, wageLate } from './wage-deadline';

const sets = (JSON.parse(readFileSync(join(__dirname, '..', 'statutory', 'packs', 'in-run.json'), 'utf8')) as { ruleSets: RuleSet[] }).ruleSets;

describe('answer 3314: the wage-payment deadline', () => {
  const rs = inForce(sets, 'IN.WAGEDUE', ['IN'], '2026-10-31')!;

  it('comes from the rule set: the 7th of the next month, the 10th from 1,000 workers; none before the Code', () => {
    expect(rs.verify).toBe(true);
    expect(wageDue(rs, { month: '2026-10', workers: 40 }).due).toBe('2026-11-07');
    expect(wageDue(rs, { month: '2026-12', workers: 999 }).due).toBe('2027-01-07');
    expect(wageDue(rs, { month: '2026-12', workers: 1000 }).due).toBe('2027-01-10');
    expect(inForce(sets, 'IN.WAGEDUE', ['IN'], '2025-10-31')).toBeNull();
  });

  it('uses the statutory calendar\'s one due-day rule: a day past the month\'s end is its last day', () => {
    expect(dueDayAfter('2027-01', { dueDay: 31, monthOffset: 1 })).toBe('2027-02-28');
    expect(dueDayAfter('2026-12', { dueDay: 7, monthOffset: 1 })).toBe('2027-01-07');
  });

  it('a company day replaces the law only when it is earlier', () => {
    expect(stricterDue('2026-11-07', 'law')).toEqual({ due: '2026-11-07', basis: 'law' });
    expect(stricterDue('2026-11-07', '3')).toEqual({ due: '2026-11-03', basis: 'company' });
    expect(stricterDue('2026-11-03', '5')).toEqual({ due: '2026-11-03', basis: 'law' });
  });

  it('warns when the pay date or today is past it; never for a paid run', () => {
    expect(wageLate({ due: '2026-11-07', payOn: '2026-11-10', today: '2026-11-01', paid: false })).toBe('pay_date');
    expect(wageLate({ due: '2026-11-07', payOn: '2026-11-05', today: '2026-11-08', paid: false })).toBe('today');
    expect(wageLate({ due: '2026-11-07', payOn: '2026-11-07', today: '2026-11-07', paid: false })).toBeNull();
    expect(wageLate({ due: '2026-11-07', payOn: '2026-11-10', today: '2026-11-12', paid: true })).toBeNull();
  });

  it('negative: a band set with no band from 0 workers, or a bad day, fails the publish checks', () => {
    expect(checkShape({ ...rs, values: { kind: 'wage_due', bands: [{ fromWorkers: 10, dueDay: 7, monthOffset: 1 }] } })).toContain('One wage due band must start at 0 workers');
    expect(checkShape({ ...rs, values: { kind: 'wage_due', bands: [{ fromWorkers: 0, dueDay: 40, monthOffset: 1 }] } }).length).toBe(1);
    expect(() => wageDue({ ...rs, values: { kind: 'wage_due', bands: [] } }, { month: '2026-10', workers: 5 })).toThrow(/No wage due date/);
  });
});
