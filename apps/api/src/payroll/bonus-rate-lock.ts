import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { todayIst } from '../org-structure/org-validation';
import { yearOf } from './bonus';

// Answer 3305 (13): the bonus rate is locked for the bonus year. With payroll.bonus.rate_lock = 'year' (default 'now',
// today's behaviour), the first change of a rate during a bonus year records the value in force before it for that
// year (bonus_rate_locks); the bonus for that year uses it, and the change applies from the next bonus year.

export const RATE_KEYS = ['payroll.bonus.min_rate', 'payroll.bonus.max_rate'] as const;
type RateKey = (typeof RATE_KEYS)[number];
const isRate = (k: string): k is RateKey => (RATE_KEYS as readonly string[]).includes(k);

/** The bonus year a scope is in today (its own start month). */
async function yearStartFor(tx: Tx, c: CompanyContext, legalEntityId: string, day: string): Promise<string> {
  const month = Number(await settingFor(tx, c, 'payroll.bonus.year_start_month', { legalEntityId }));
  return yearOf(day, { yearStartMonth: month, dueMonths: 0 }).start;
}

/** Before a rate setting changes (or is removed): keep this year's value when the company locks rates for the year. */
export async function lockBonusRate(tx: Tx, c: CompanyContext, key: string, scopeType: string, scopeId: string): Promise<void> {
  if (!isRate(key) || (scopeType !== 'tenant' && scopeType !== 'legal_entity')) return;
  const legalEntityId = scopeType === 'legal_entity' ? scopeId : '';
  if ((await settingFor(tx, c, 'payroll.bonus.rate_lock', { legalEntityId })) !== 'year') return;
  const yearStart = await yearStartFor(tx, c, legalEntityId, todayIst());
  const value = await settingFor(tx, c, key, { legalEntityId });
  await tx.bonusRateLock.createMany({ data: [{ organizationId: c.organizationId, scopeType, scopeId, key, yearStart: new Date(`${yearStart}T00:00:00Z`), value, createdBy: c.userId ?? null }], skipDuplicates: true });
}

/**
 * A rate for a legal entity's bonus year: the value kept for that year at the scope that decides it (the entity's own
 * setting, else the company's), else the setting today.
 */
export async function bonusRateFor(tx: Tx, c: CompanyContext, key: RateKey, legalEntityId: string, yearStart: string): Promise<string> {
  const own = await tx.setting.findFirst({ where: { organizationId: c.organizationId, key, scopeType: 'legal_entity', scopeId: legalEntityId } });
  const [scopeType, scopeId] = own ? ['legal_entity', legalEntityId] : ['tenant', c.organizationId];
  const kept = await tx.bonusRateLock.findFirst({ where: { organizationId: c.organizationId, key, scopeType, scopeId, yearStart: new Date(`${yearStart}T00:00:00Z`) } });
  return kept?.value ?? settingFor(tx, c, key, { legalEntityId });
}
