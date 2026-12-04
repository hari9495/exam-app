import { TenantPrismaService } from '@exam-platform/shared';
import { todayIst } from '../org-structure/org-validation';

// Answer 3048: the older single company API key (organizations.api_key_hash) is switched off 90 days after named keys
// (PLT-15) ship. The day is a platform setting; the default is 90 days from this release (3 Dec 2026).
export const LEGACY_OFF_KEY = 'api.legacy_key.off_on';
export const LEGACY_OFF_DEFAULT = '2027-03-03';
export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day as YYYY-MM-DD, or null. */
export function isoDay(raw: string): string | null {
  const v = raw.trim();
  if (!ISO_DAY.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

/** The day the older key stops working (the stored setting, else the default). */
export async function legacyOffOn(tenantPrisma: TenantPrismaService): Promise<string> {
  const row = await tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.platformSetting.findUnique({ where: { key: LEGACY_OFF_KEY } }));
  return (row && isoDay(row.value)) || LEGACY_OFF_DEFAULT;
}

/** Off on the day itself and after it (India time). */
export const legacyIsOff = (offOn: string, today = todayIst()) => today >= offOn;

export const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const legacyOffMessage = (offOn: string) =>
  `The older company API key was switched off on ${longDay(offOn)}. Create a named key in Settings › Integrations & Developers › Developers › API keys and use it instead.`;
