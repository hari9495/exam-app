import { HttpException, Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { DelayedError, Job, Worker } from 'bullmq';
import Redis from 'ioredis';
import { OrgSecretsCryptoService, TenantPrismaService, isUuid } from '@exam-platform/shared';
import { REDIS_CONNECTION, logBullErrors, bullOpts } from '../jobs/redis-connection';
import { REPORT_RUNS_QUEUE_NAME, RUNS_PER_COMPANY, type ReportRunJob, type ReportRunOutcome } from './report-runs.queue';
import { ReportsService } from './reports.service';

/** A company's running count expires on its own if a process dies mid-run (longer than any run's transaction). */
const COUNT_TTL_S = 300;
export const SIGNED_OUT = 'You signed out or your access changed: run the report again.';

/**
 * Runs queued reports with the person's own rights: one at a time per process (every row is held in memory), at most
 * RUNS_PER_COMPANY of one company at a time across all processes (a Redis counter), and only while the session that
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
    const key = `${process.env.BULLMQ_PREFIX ?? 'bull'}:report-runs:org:${job.data.ctx.organizationId ?? ''}`;
    const n = await this.connection.incr(key);
    await this.connection.expire(key, COUNT_TTL_S);
    if (n > RUNS_PER_COMPANY) {
      await this.connection.decr(key);
      // The company already has its share running: try again shortly.
      await job.moveToDelayed(Date.now() + 2_000, token);
      throw new DelayedError();
    }
    try {
      return await this.run(job.data);
    } finally {
      await this.connection.decr(key);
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
