import { HttpException, Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { DelayedError, Job, Worker } from 'bullmq';
import Redis from 'ioredis';
import { OrgSecretsCryptoService, TenantPrismaService, isUuid } from '@exam-platform/shared';
import { REDIS_CONNECTION, logBullErrors, bullOpts } from '../jobs/redis-connection';
import { LEASE_S, PERSON_LEASE_S, REPORT_RUNS_QUEUE_NAME, RUNS_PER_COMPANY, companyLeases, dropLease, personLeases, refreshLease, takeLease, type ReportRunJob, type ReportRunOutcome } from './report-runs.queue';
import { ReportsService } from './reports.service';

export const SIGNED_OUT = 'You signed out or your access changed: run the report again.';

/**
 * Runs queued reports with the person's own rights: one at a time per process (every row is held in memory), at most
 * RUNS_PER_COMPANY of one company at a time across all processes (Redis leases that end on their own), and only while the session that
 * queued it is still live (a sign-out or a change of rights revokes it).
 */
@Injectable()
export class ReportRunsWorkerService implements OnModuleDestroy {
  private readonly logger = new Logger(ReportRunsWorkerService.name);
  private readonly worker: Worker;

  constructor(
    @Inject(REDIS_CONNECTION) private readonly connection: Redis,
    private readonly reports: ReportsService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly crypto: OrgSecretsCryptoService,
  ) {
    // maxStalledCount 0: a run whose process died is failed, never run again (it may be what killed the process).
    this.worker = logBullErrors(
      new Worker(REPORT_RUNS_QUEUE_NAME, (job, token) => this.handle(job, token), { ...bullOpts(this.connection), concurrency: 1, maxStalledCount: 0 }),
      REPORT_RUNS_QUEUE_NAME,
    );
  }

  async handle(job: Job<ReportRunJob>, token?: string): Promise<ReportRunOutcome> {
    const org = job.data.ctx.organizationId ?? '';
    const run = job.id ?? '';
    const company = companyLeases(org);
    if (!(await takeLease(this.connection, company, run, RUNS_PER_COMPANY))) {
      // The company already has its share running: try again shortly (taking no lease, so nothing to give back).
      await job.moveToDelayed(Date.now() + 2_000, token);
      throw new DelayedError();
    }
    const person = personLeases(org, job.data.user.userId ?? '');
    // Refreshed while the run lasts; a process that dies leaves leases that end on their own (LEASE_S, PERSON_LEASE_S).
    const beat = setInterval(() => {
      void refreshLease(this.connection, company, run).catch(() => undefined);
      void refreshLease(this.connection, person, run, PERSON_LEASE_S).catch(() => undefined);
    }, (LEASE_S * 1000) / 3);
    try {
      return await this.run(job.data);
    } finally {
      clearInterval(beat);
      await dropLease(this.connection, company, run);
      await dropLease(this.connection, person, run);
    }
  }

  /** Extracted for tests (no Redis needed). A refusal (any 4xx: too large, no longer shared, the hourly cap) is the outcome, not a failure. */
  async run(d: ReportRunJob): Promise<ReportRunOutcome> {
    if (!(await this.sessionLive(d.user.sessionId, d.user.impersonatorUserId ?? d.user.userId))) return { kind: 'refused', message: SIGNED_OUT };
    try {
      const result = d.kind === 'plan' ? await this.reports.run(d.ctx, d.user, d.plan, true) : await this.reports.runSaved(d.ctx, d.user, d.id, true);
      // Kept in Redis until fetched or expired: sealed, never in plain text.
      return { kind: 'ready', sealed: this.crypto.encrypt(JSON.stringify(result)) };
    } catch (e) {
      if (e instanceof HttpException) return { kind: 'refused', message: e.message };
      this.logger.error(`Queued report run failed: ${(e as Error).message}`);
      throw e;
    }
  }

  /** The session that queued the run is still live (read only: a background run does not keep anyone signed in). */
  private async sessionLive(sessionId: unknown, userId: unknown): Promise<boolean> {
    if (!isUuid(sessionId) || !isUuid(userId)) return false;
    const rows = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM sessions WHERE id = ${sessionId}::uuid AND user_id = ${userId}::uuid
        AND revoked_at IS NULL AND absolute_expires_at > now() AND idle_expires_at > now()`,
    );
    return rows.length > 0;
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
  }
}
