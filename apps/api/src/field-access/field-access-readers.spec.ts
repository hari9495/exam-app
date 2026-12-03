import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

// Item 106 guard: every place that reads a governed field of the employee record (personal details, identifiers, bank
// accounts) is either gated by the ONE field access step, or is listed here with why it is not a view of the record.
// A new reader fails this test until it is gated or listed (with its reason).
const SRC = join(__dirname, '..');
const READS = /employeePersonalDetails\.(find|aggregate|groupBy)|employeeIdentifiers\.(find|aggregate|groupBy)|employeeBankAccount\.(find|aggregate|groupBy)|employeeIntlBankAccount\.(find|aggregate|groupBy)|employee_personal_details|employee_identifiers|employee_bank_accounts|employee_intl_bank_accounts/;

/** Readers that show values to a viewer: each must go through FieldAccessService.gate. */
const GATED = ['people/profile.service.ts', 'people/same-person.service.ts', 'people/work-auth.service.ts'];

/** Readers that never show a person's value to a viewer, and why. */
const NOT_A_VIEW: Record<string, string> = {
  'documents/letters/fields.ts': "letters to the person (their address and email on their own letter); issuing needs the letter keys (question 3064)",
  'engage/celebrations.service.ts': 'birthdays as day and month only, unless the person hides it (Internal birthday, not the date of birth)',
  'workspace/workspace.service.ts': 'birthdays as day and month only, unless the person hides it',
  'expenses/payments.service.ts': 'the bank file that pays expense claims (payment processing)',
  'lifecycle/alumni.service.ts': 'matches an alumni sign-in email to a record; returns no value',
  'lifecycle/exits.service.ts': 'retirement age from the date of birth; returns no value',
  'lifecycle/exit-extras.service.ts': 'retirement and age checks from the date of birth; returns no value',
  'payroll/actuarial.service.ts': 'gratuity valuation (statutory processing)',
  'payroll/bonus.service.ts': 'bonus processing',
  'payroll/documents.service.ts': 'pay documents (statutory processing, payroll keys)',
  'payroll/golive.service.ts': 'payroll readiness counts; returns no value',
  'payroll/payout.service.ts': 'salary bank files (payment processing)',
  'payroll/payslips.service.ts': 'payslips (statutory documents, payroll keys and the person)',
  'payroll/reports.service.ts': 'the bank advice report (payment processing, payroll keys)',
  'payroll/runs.service.ts': 'the payroll run (processing)',
  'payroll/statutory-filings.service.ts': 'PF, ESI and TDS filings (statutory processing)',
  'payroll/statutory-registers.service.ts': 'statutory registers (statutory processing)',
  'payroll/structures.service.ts': 'pay structure checks; returns no value',
  'payroll/tax.service.ts': 'tax computation (processing)',
  'people/employee-import.service.ts': 'duplicate check on import by hash; returns no value',
  'people/erasure.service.ts': 'erasure clears the values; returns none',
  'people/restructure.service.ts': 'UAN on file (a hash) for a transfer check; returns no value',
  'performance/comp.service.ts': 'pay equity grouped by gender (perf.comp keys; groups, not the record)',
  'time/attendance-ops.service.ts': 'night work rules for women (a gender check); returns no value',
  'time/leave.service.ts': 'leave eligibility by gender (maternity); returns no value',
  'time/night-work.service.ts': 'night work consent (a gender check); returns no value',
  'time/schedule.ts': 'shift rules by gender; returns no value',
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
  });

describe('item 106: every reader of a governed employee field is gated or explained', () => {
  const readers = files(SRC)
    .filter((f) => READS.test(readFileSync(f, 'utf8')))
    .map((f) => relative(SRC, f).replace(/\\/g, '/'))
    .filter((f) => !f.startsWith('field-access/'));

  it('no new reader: each is gated or listed with its reason', () => {
    expect(readers.filter((f) => !GATED.includes(f) && !(f in NOT_A_VIEW))).toEqual([]);
  });

  it('the gated readers really call the gate', () => {
    for (const f of GATED) expect(readFileSync(join(SRC, f), 'utf8')).toMatch(/(fieldAccess|fieldGate)\.gate\(/);
  });

  it('the lists are not stale', () => {
    for (const f of [...GATED, ...Object.keys(NOT_A_VIEW)]) expect(readers).toContain(f);
  });
});
