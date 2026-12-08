import { addDays } from '../org-structure/org-validation';

// DSAR part 1 rules (dsar-design.md sections 2, 3.3 and 3.5; answers 3164-3173). Pure, so the dates are tested with
// fixed days, never today's.

export const DSAR_KINDS = ['access', 'correction', 'erasure', 'consent_withdrawal', 'nomination', 'grievance'] as const;
export type DsarKind = (typeof DSAR_KINDS)[number];
/** Nomination needs the nominee checks of part 4; everything else can be asked or logged now. */
export const ASKABLE_KINDS = ['access', 'correction', 'erasure', 'consent_withdrawal', 'grievance'] as const;
export const EXTENSION_REASONS = ['large_volume', 'records_abroad', 'legal_hold_decision'] as const;
export const REFUSAL_REASONS = ['identity_not_verified', 'legal_hold', 'kept_by_law', 'someone_elses_data', 'repeat_request', 'not_a_principal'] as const;
/** The DPDP Rules' outer limit as we read them (90 days, lawyer to confirm): no due date or extension goes past it. */
export const OUTER_LIMIT_DAYS = 90;
/** Answer 3167: an answer can be downloaded for this many days after it is ready. */
export const ANSWER_KEPT_DAYS = 30;

/** DSR-26-0031: the year the request came in and its number in the company. */
export function refFor(receivedOn: string, number: number): string {
  return `DSR-${receivedOn.slice(2, 4)}-${String(number).padStart(4, '0')}`;
}

/** The clock starts on the day identity is verified (3.3); a grievance has its own setting. */
export function dueOn(verifiedOn: string, kind: string, dueDays: number, grievanceDays: number): string {
  return addDays(verifiedOn, Math.min(kind === 'grievance' ? grievanceDays : dueDays, OUTER_LIMIT_DAYS));
}

/** One extension by the same number of days, never past the outer limit; null when it would add nothing. */
export function extendedTo(verifiedOn: string, due: string, days: number): string | null {
  const limit = addDays(verifiedOn, OUTER_LIMIT_DAYS);
  const to = addDays(due, days) < limit ? addDays(due, days) : limit;
  return to > due ? to : null;
}

/**
 * DSAR part 2: the modules that can hold a person's data, in the order the checklist shows them. A pre-boarding hire
 * has the pre-boarding and People rows only; a candidate has Hire only (carried out by Hire's own data-rights actions).
 */
export const DSAR_MODULES = ['people', 'preboarding', 'hiring', 'leave', 'attendance', 'timesheets', 'payroll', 'expenses', 'performance', 'learning', 'assets', 'helpdesk', 'assistant'] as const;
export type DsarModule = (typeof DSAR_MODULES)[number];

/**
 * One checklist row per module that holds the person's data (records found), plus the modules the tracker cannot read
 * (null: collected by hand). A module with nothing in it gets no row; People (or Hire for a candidate) always has one.
 */
export function itemsFor(kind: string, found: Partial<Record<DsarModule, number | null>>): { module: DsarModule; action: 'include' | 'correct' | 'erase'; records: number | null }[] {
  const action = kind === 'correction' ? 'correct' : kind === 'erasure' ? 'erase' : 'include';
  const rows = DSAR_MODULES.filter((m) => m in found && found[m] !== 0).map((m) => ({ module: m, action, records: found[m] ?? null }) as const);
  return rows.length ? [...rows] : [{ module: 'hiring' in found ? 'hiring' : 'people', action, records: null }];
}

/** The person downloads an answer to these kinds: their data (access) or what was corrected (correction). */
export const ANSWERED_KINDS = ['access', 'correction'] as const;

/** The answer can be downloaded only in its 30 days (answer 3167). */
export function answerOpen(readyAt: Date | null, now: Date): boolean {
  return Boolean(readyAt) && now.getTime() - readyAt!.getTime() <= ANSWER_KEPT_DAYS * 86_400_000;
}
