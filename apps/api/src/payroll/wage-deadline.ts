import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { inForce, wageDue, type Citation, type RuleSet } from '../statutory/evaluator';

// Answer 3314: the wage-payment deadline of a regular run, from the reviewed rule set IN.WAGEDUE (Code on Wages), or a
// stricter day the company sets (payroll.wage_deadline_day). A warning on the run and the payroll home; never a block.

export interface WageDeadline {
  due: string;
  /** 'law': the rule set's day; 'company': the company's stricter day. */
  basis: 'law' | 'company';
  citation: Citation;
  /** The pay date or today is past the deadline (and the run is not paid). */
  late: boolean;
  reason: 'pay_date' | 'today' | null;
}

/** Whether to warn (pure): an unpaid run whose pay date, or today, is past the deadline. */
export function wageLate(i: { due: string; payOn: string; today: string; paid: boolean }): WageDeadline['reason'] {
  if (i.paid) return null; // shortcut: a paid run never warns, even when it was paid late; record the payment day when a report needs it
  if (i.payOn > i.due) return 'pay_date';
  return i.today > i.due ? 'today' : null;
}

/** The company's stricter day replaces the law's only when it is earlier (pure). */
export function stricterDue(lawDue: string, companyDay: string): { due: string; basis: 'law' | 'company' } {
  if (companyDay === 'law') return { due: lawDue, basis: 'law' };
  const own = `${lawDue.slice(0, 8)}${companyDay.padStart(2, '0')}`;
  return own < lawDue ? { due: own, basis: 'company' } : { due: lawDue, basis: 'law' };
}

/** A regular run's deadline (null: not a regular run, or no rule set in force for the month). */
export async function wageDeadline(
  tx: Tx,
  c: CompanyContext,
  run: { legalEntityId: string; periodStart: Date; periodEnd: Date; runType: string; status: string },
  rules: readonly RuleSet[],
  payOn: string,
  today: string,
): Promise<WageDeadline | null> {
  if (run.runType !== 'regular') return null;
  const month = run.periodStart.toISOString().slice(0, 7);
  const rs = inForce(rules, 'IN.WAGEDUE', ['IN'], run.periodEnd.toISOString().slice(0, 10));
  if (!rs) return null;
  // The establishment's size: people employed by the entity on the period's last day.
  const workers = await tx.employment.count({ where: { organizationId: c.organizationId, legalEntityId: run.legalEntityId, joinedOn: { lte: run.periodEnd }, OR: [{ exitedOn: null }, { exitedOn: { gte: run.periodEnd } }] } });
  const law = wageDue(rs, { month, workers });
  const { due, basis } = stricterDue(law.due, await settingFor(tx, c, 'payroll.wage_deadline_day', { legalEntityId: run.legalEntityId }));
  const reason = wageLate({ due, payOn, today, paid: run.status === 'paid' });
  return { due, basis, citation: law.citation, late: reason !== null, reason };
}
