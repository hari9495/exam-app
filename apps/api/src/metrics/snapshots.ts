import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Job, Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { TenantPrismaService } from '@exam-platform/shared';
import { REDIS_CONNECTION, bullOpts, logBullErrors } from '../jobs/redis-connection';
import { QUEUED_TX_MS } from './reports-db';
import type { Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { monthEnds } from './metric-rules';

// Report builder part 6 (report-builder-design.md §7): month-end facts per company for headcount-type figures, one row
// per person's employment and day (never pre-aggregated across people: an aggregate could not be cut by scope). The
// scope, the base keys and field access are applied when they are read, exactly as on the live rows.
// Kept in step by the database: a change to an employment or an assignment deletes the snapshot days on or after the
// date it touches (triggers report_snapshots_stale_*); a missing past day is built when a run needs it ("on demand"); and
// every night each company's days are built again. A build and those triggers share one lock per company.

/** Builds the month-end rows of `days` for the company, from the same rows the live query reads. */
const build = (org: string, days: readonly string[]) => Prisma.sql`
  INSERT INTO report_snapshots (organization_id, source, day, employment_id, employee_id, legal_entity_id, department_id, location_id, grade_id, employment_type_id)
  SELECT DISTINCT ON (m.day, em.id) em.organization_id, 'heads', m.day, em.id, em.employee_id, a.legal_entity_id, a.department_id, a.location_id, a.grade_id, a.employment_type_id
  FROM unnest(${days as string[]}::date[]) AS m(day)
  JOIN employments em ON em.organization_id = ${org}::uuid AND em.joined_on <= m.day AND (em.exited_on IS NULL OR em.exited_on > m.day)
  JOIN employee_assignments a ON a.organization_id = em.organization_id AND a.employment_id = em.id AND a.superseded_at IS NULL
    AND a.valid_from <= m.day AND (a.valid_to IS NULL OR a.valid_to >= m.day)
  ORDER BY m.day, em.id, a.valid_from DESC
  ON CONFLICT (organization_id, source, day, employment_id) DO NOTHING`;

/** The company's snapshot lock: a build holds it alone; the stale-snapshot triggers hold it shared while they delete. */
const lockSql = (org: string) => Prisma.sql`SELECT pg_advisory_xact_lock(hashtext('snap:' || ${org}::text))`;

/**
 * The past month-ends a run reads from snapshots: the missing ones are built now, in their own short transaction under
 * the company's snapshot lock (so an HR change cannot commit between the build's read and its write and leave a stale
 * day behind), with the run's own statement limit. The run then reads them (read committed: it sees the new rows).
 */
export async function ensureSnapshots(tenantPrisma: TenantPrismaService, tx: Tx, org: string, days: readonly string[]): Promise<void> {
  if (!days.length) return;
  const missingOf = async (t: Tx) => {
    const have = await t.$queryRaw<{ day: string }[]>`SELECT DISTINCT day::text AS day FROM report_snapshots
      WHERE organization_id = ${org}::uuid AND source = 'heads' AND day = ANY(${days as string[]}::date[])`;
    return days.filter((d) => !have.some((h) => h.day === d));
  };
  // shortcut: a company with nobody on a month-end has no row to mark it built, so that day is built again each time
  // (cheap: it finds nobody); add a per-day marker if that ever shows up in the timings.
  if (!(await missingOf(tx)).length) return;
  const [{ limit }] = await tx.$queryRaw<{ limit: string }[]>`SELECT current_setting('statement_timeout') AS limit`;
  await tenantPrisma.forTenant(
    { organizationId: org, isSuperAdmin: false },
    async (b) => {
      await b.$queryRaw`SELECT set_config('statement_timeout', ${limit}, true)`;
      await b.$executeRaw(lockSql(org));
      const missing = await missingOf(b);
      if (missing.length) await b.$executeRaw(build(org, missing));
    },
    { timeout: QUEUED_TX_MS },
  );
}

/** The month-end days before today (India) among `days`: the ones snapshots hold. */
export const pastDays = (days: readonly string[], today = todayIst()) => days.filter((d) => d < today);

export const REPORT_SNAPSHOTS_QUEUE_NAME = 'report-snapshots';

/**
 * Nightly: each company that runs reports (has saved reports, ran analytics in the last 30 days, or has snapshots) gets
 * one job on its own queue (never blocking the scheduled sweeps), run one at a time: its snapshot days built again from
 * scratch, plus the last 12 month-ends, so the first run of the morning reads them ready (and a first build at a large
 * company never has to fit in a run on screen).
 */
@Injectable()
export class ReportSnapshotsService implements OnModuleDestroy {
  private readonly logger = new Logger(ReportSnapshotsService.name);
  private readonly queue: Queue;
  private readonly worker: Worker;

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    @Inject(REDIS_CONNECTION) connection: Redis,
  ) {
    this.queue = logBullErrors(new Queue(REPORT_SNAPSHOTS_QUEUE_NAME, bullOpts(connection)), REPORT_SNAPSHOTS_QUEUE_NAME);
    this.worker = logBullErrors(
      new Worker(REPORT_SNAPSHOTS_QUEUE_NAME, (job: Job<{ org: string; today: string }>) => this.rebuild(job.data.org, job.data.today), { ...bullOpts(connection), concurrency: 1 }),
      REPORT_SNAPSHOTS_QUEUE_NAME,
    );
  }

  /** The companies to rebuild tonight. */
  async companies(): Promise<string[]> {
    const rows = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ org: string }[]>`
        SELECT organization_id::text AS org FROM report_snapshots
        UNION SELECT organization_id::text FROM report_definitions
        UNION SELECT organization_id::text FROM audit_logs
          WHERE organization_id IS NOT NULL AND action LIKE 'analytics.%' AND created_at > now() - interval '30 days'`,
    );
    return rows.map((r) => r.org).sort();
  }

  /** Queues one rebuild per company (the same night's job is never queued twice). */
  async nightly(today = todayIst()): Promise<{ companies: number }> {
    const orgs = await this.companies();
    await this.queue.addBulk(orgs.map((org) => ({ name: 'rebuild', data: { org, today }, opts: { jobId: `snap-${org}-${today}`, removeOnComplete: true, removeOnFail: { age: 86_400 } } })));
    return { companies: orgs.length };
  }

  /** One company's snapshot days, built again from scratch under its snapshot lock. Returns the rows built. */
  async rebuild(org: string, today = todayIst()): Promise<number> {
    const [y, m] = today.split('-').map(Number) as [number, number];
    const from = new Date(Date.UTC(y, m - 13, 1)).toISOString().slice(0, 7);
    const recent = pastDays(monthEnds(from, today.slice(0, 7)), today);
    try {
      return await this.tenantPrisma.forTenant(
        { organizationId: org, isSuperAdmin: false },
        async (tx) => {
          await tx.$executeRaw(lockSql(org));
          const had = await tx.$queryRaw<{ day: string }[]>`SELECT DISTINCT day::text AS day FROM report_snapshots WHERE organization_id = ${org}::uuid AND source = 'heads'`;
          const days = [...new Set([...had.map((d) => d.day), ...recent])].sort();
          await tx.$executeRaw`DELETE FROM report_snapshots WHERE organization_id = ${org}::uuid AND source = 'heads'`;
          return tx.$executeRaw(build(org, days));
        },
        { timeout: 600_000 },
      );
    } catch (e) {
      this.logger.error(`Report snapshots for ${org}: ${(e as Error).message}`);
      throw e;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
  }
}
