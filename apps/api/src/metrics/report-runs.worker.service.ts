import { HttpException, Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { DelayedError, Job, Worker } from 'bullmq';
import Redis from 'ioredis';
import { REDIS_CONNECTION, logBullErrors, bullOpts } from '../jobs/redis-connection';
import { REPORT_RUNS_QUEUE_NAME, RUNS_PER_COMPANY, type ReportRunJob, type ReportRunOutcome } from './report-runs.queue';
import { ReportsService } from './reports.service';

/** Runs queued reports with the person's own rights, at most RUNS_PER_COMPANY of one company at a time. */
@Injectable()
export class ReportRunsWorkerService implements OnModuleDestroy {
  private readonly logger = new Logger(ReportRunsWorkerService.name);
  private readonly worker: Worker;
  // shortcut: counted per API process, so N processes allow N x 2 per company; move to a Redis counter when scaled out.
  private readonly active = new Map<string, number>();

  constructor(
    @Inject(REDIS_CONNECTION) private readonly connection: Redis,
    private readonly reports: ReportsService,
  ) {
    this.worker = logBullErrors(
      new Worker(REPORT_RUNS_QUEUE_NAME, (job, token) => this.handle(job, token), { ...bullOpts(this.connection), concurrency: 4 }),
      REPORT_RUNS_QUEUE_NAME,
    );
  }

  async handle(job: Job<ReportRunJob>, token?: string): Promise<ReportRunOutcome> {
    const org = job.data.ctx.organizationId ?? '';
    if ((this.active.get(org) ?? 0) >= RUNS_PER_COMPANY) {
      // The company already has its share running: try again shortly.
      await job.moveToDelayed(Date.now() + 2_000, token);
      throw new DelayedError();
    }
    this.active.set(org, (this.active.get(org) ?? 0) + 1);
    try {
      return await this.run(job.data);
    } finally {
      this.active.set(org, (this.active.get(org) ?? 1) - 1);
    }
  }

  /** Extracted for tests (no Redis needed). A refusal (any 4xx: too large, no longer shared, the hourly cap) is the outcome, not a failure. */
  async run(d: ReportRunJob): Promise<ReportRunOutcome> {
    try {
      const result = d.kind === 'plan' ? await this.reports.run(d.ctx, d.user, d.plan, true) : await this.reports.runSaved(d.ctx, d.user, d.id, true);
      return { kind: 'ready', result };
    } catch (e) {
      if (e instanceof HttpException) return { kind: 'refused', message: e.message };
      this.logger.error(`Queued report run failed: ${(e as Error).message}`);
      throw e;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
  }
}
