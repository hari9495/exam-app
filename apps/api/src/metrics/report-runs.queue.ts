import { logBullErrors, bullOpts } from '../jobs/redis-connection';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import type { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';

// Report builder part 6 (design §7): a run the planner estimates above 2 million rows runs in the background. The job
// holds who asked and what (never the result's rights: the worker runs it again with the person's own rights).
export const REPORT_RUNS_QUEUE = 'REPORT_RUNS_QUEUE';
export const REPORT_RUNS_QUEUE_NAME = 'report-runs';
/** A queued run's result is kept 15 minutes for the person who asked, then removed. */
export const KEEP_RUN_S = 900;
/** At most this many queued runs of one company at a time (per API process). */
export const RUNS_PER_COMPANY = 2;

export type ReportRunJob =
  | { ctx: TenantContext; user: ScopeUser; kind: 'plan'; plan: unknown }
  | { ctx: TenantContext; user: ScopeUser; kind: 'saved'; id: string };

/** What a finished job returns: the result, or the reason it was refused. */
export type ReportRunOutcome = { kind: 'ready'; result: unknown } | { kind: 'refused'; message: string };

export function createReportRunsQueue(connection: Redis): Queue {
  return logBullErrors(new Queue(REPORT_RUNS_QUEUE_NAME, bullOpts(connection)), REPORT_RUNS_QUEUE_NAME);
}
