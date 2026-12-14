import { Injectable, Logger } from '@nestjs/common';
import { TenantPrismaService } from '@exam-platform/shared';

/** YX-SECOPS-07 (answer 3228): security, processing and traffic logs are kept at least 1 year, then deleted. */
export const RETENTION_DAYS = 365;
/** Rows per delete: small transactions so the nightly sweep never holds a long lock (index on occurred_at). */
export const BATCH = 5000;
/** At most this many batches a night (1 million rows); more than that is logged as a warning, never left to run on. */
export const MAX_BATCHES = 200;

// Deletes system_events older than RETENTION_DAYS in batches. Scheduled as a nightly BullMQ job scheduler by
// ScheduledSweepsModule so it fires once per cluster (the DELETE is idempotent anyway).
@Injectable()
export class SystemEventsRetentionService {
  private readonly logger = new Logger(SystemEventsRetentionService.name);

  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async prune(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
    let total = 0;
    try {
      for (let i = 0; i < MAX_BATCHES; i++) {
        const n = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
          tx.$executeRaw`DELETE FROM system_events WHERE id IN (SELECT id FROM system_events WHERE occurred_at < ${cutoff} ORDER BY occurred_at LIMIT ${BATCH})`,
        );
        total += n;
        if (n < BATCH) {
          if (total > 0) this.logger.log(`Pruned ${total} system events older than ${RETENTION_DAYS} days`);
          return total;
        }
      }
      // shortcut: a fixed nightly cap, not partitioning; if this shows up night after night the table needs a plan.
      this.logger.warn(`System-event retention stopped at its nightly cap (${MAX_BATCHES * BATCH} rows); older rows remain for tomorrow. The table is growing faster than it is pruned.`);
      return total;
    } catch (error) {
      // Retention is housekeeping -- never let it crash the app or spam on a DB blip.
      this.logger.warn(`System-event prune failed after ${total} rows: ${error instanceof Error ? error.message : String(error)}`);
      return total;
    }
  }
}
