import { Injectable, Logger } from '@nestjs/common';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';

/** The YukthiX floor and default: ended sessions and the sign-in log are kept at least a year (W-013 F-2). */
export const SIGN_IN_HISTORY_MIN_DAYS = 365;
const BATCH = 5000;
const PLATFORM: TenantContext = { organizationId: null, isSuperAdmin: true };
type Purged = { sessions: number; events: number };

// W-013 F-2: nightly, ended sessions and login_events past the company's auth.sign_in_history.keep_days go. The app may
// not delete login_events itself (append-only): the database function purge_sign_in_history deletes only inside the
// current company's context (or the platform's own no-company rows), never newer than 365 days, a batch per call. Each
// company is purged in its own context, batch by batch, and the totals are audited once per company.
@Injectable()
export class SignInHistoryRetentionService {
  private readonly logger = new Logger(SignInHistoryRetentionService.name);

  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** `only` limits the run to these companies (tests; no platform rows then). Returns the rows deleted. */
  async prune(only?: string[], batch = BATCH): Promise<number> {
    const orgs = await this.tenantPrisma.forTenant(PLATFORM, (tx) =>
      tx.organization.findMany({ where: only ? { id: { in: only } } : {}, select: { id: true } }),
    );
    let deleted = 0;
    for (const { id } of orgs) {
      try {
        const days = await inCompany(this.tenantPrisma, { organizationId: id, isSuperAdmin: false }, async (tx, c) =>
          Math.max(SIGN_IN_HISTORY_MIN_DAYS, Number(await settingFor(tx, c, 'auth.sign_in_history.keep_days', { legalEntityId: '' })) || SIGN_IN_HISTORY_MIN_DAYS),
        );
        deleted += await this.purge({ organizationId: id, isSuperAdmin: false }, days, batch);
      } catch (e) {
        this.logger.error(`Sign-in history: purge failed for ${id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (!only) {
      try {
        deleted += await this.purge(PLATFORM, SIGN_IN_HISTORY_MIN_DAYS, batch);
      } catch (e) {
        this.logger.error(`Sign-in history: platform purge failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return deleted;
  }

  private async purge(ctx: TenantContext, days: number, batch: number): Promise<number> {
    const total: Purged = { sessions: 0, events: 0 };
    // Each batch is its own short transaction; stop when a batch comes back short on both tables.
    for (let more = true; more; ) {
      const got = await this.tenantPrisma.forTenant(ctx, async (tx) => {
        const [r] = await tx.$queryRaw<{ sessions_deleted: bigint; events_deleted: bigint }[]>`SELECT * FROM purge_sign_in_history(${days}::int, ${batch}::int)`;
        return { sessions: Number(r.sessions_deleted), events: Number(r.events_deleted) };
      });
      total.sessions += got.sessions;
      total.events += got.events;
      more = got.sessions === batch || got.events === batch;
    }
    const count = total.sessions + total.events;
    if (count) {
      await this.tenantPrisma.forTenant(ctx, (tx) =>
        AuditService.recordIn(tx, ctx, { actorUserId: null, action: 'auth.sign_in_history.purged', entityType: 'organization', entityId: ctx.organizationId ?? 'platform', metadata: { ...total, days } }),
      );
    }
    return count;
  }
}
