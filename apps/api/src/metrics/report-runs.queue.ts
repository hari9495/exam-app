import { logBullErrors, bullOpts } from '../jobs/redis-connection';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import type { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';

// Report builder part 6 (design §7): a run the planner estimates above QUEUE_ROWS rows runs in the background. The job
// holds who asked, from which session, and what (never the result's rights: the worker runs it again with the person's
// own rights, and only while that session is live).
export const REPORT_RUNS_QUEUE = 'REPORT_RUNS_QUEUE';
export const REPORT_RUNS_QUEUE_NAME = 'report-runs';
/** A queued run's result is kept 15 minutes for the person who asked, then removed. */
export const KEEP_RUN_S = 900;
/** At most this many queued runs of one company at a time (all API processes together). */
export const RUNS_PER_COMPANY = 2;
/** At most this many of one person's runs waiting or running at a time. */
export const RUNS_PER_PERSON = 2;

/** The person and the session that queued the run (signing out or a change of rights revokes the session). */
export type RunUser = ScopeUser & { sessionId?: string };

export type ReportRunJob =
  | { ctx: TenantContext; user: RunUser; kind: 'plan'; plan: unknown }
  | { ctx: TenantContext; user: RunUser; kind: 'saved'; id: string };

/** What a finished job returns: the result sealed (OrgSecretsCryptoService), or the reason it was refused. */
export type ReportRunOutcome = { kind: 'ready'; sealed: string } | { kind: 'refused'; message: string };

/** A lease lasts this long unless the run holding it refreshes it (longer than any refresh interval). */
export const LEASE_S = 300;
/** A person's lease covers the wait as well as the run (as long as a result is kept). */
export const PERSON_LEASE_S = KEEP_RUN_S;
const prefix = () => process.env.BULLMQ_PREFIX ?? 'bull';
/** The running runs of a company (all processes together). */
export const companyLeases = (org: string) => `${prefix()}:report-runs:org:${org}`;
/** The waiting or running runs of one person. */
export const personLeases = (org: string, user: string) => `${prefix()}:report-runs:person:${org}:${user}`;

// One sorted set per company / person: member = run id, score = when its lease ends. Expired leases are dropped before
// counting, so a run whose process died stops counting after LEASE_S on its own (nothing to DECR). Atomic in Redis.
const TAKE = `redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
if redis.call('ZSCORE', KEYS[1], ARGV[3]) or redis.call('ZCARD', KEYS[1]) < tonumber(ARGV[4]) then
  redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
  redis.call('PEXPIRE', KEYS[1], ARGV[5])
  return 1
end
return 0`;

/** Takes (or keeps) `run`'s lease in `key` when fewer than `limit` live leases are held. True when it holds one. */
export async function takeLease(redis: Redis, key: string, run: string, limit: number, ttlS = LEASE_S, now = Date.now()): Promise<boolean> {
  return (await redis.eval(TAKE, 1, key, String(now), String(now + ttlS * 1000), run, String(limit), String(ttlS * 1000))) === 1;
}

/** Extends a lease the run still holds (never takes a new one). */
export async function refreshLease(redis: Redis, key: string, run: string, ttlS = LEASE_S): Promise<void> {
  await redis.zadd(key, 'XX', Date.now() + ttlS * 1000, run);
  await redis.pexpire(key, ttlS * 1000);
}

export async function dropLease(redis: Redis, key: string, run: string): Promise<void> {
  await redis.zrem(key, run);
}

export function createReportRunsQueue(connection: Redis): Queue {
  return logBullErrors(new Queue(REPORT_RUNS_QUEUE_NAME, bullOpts(connection)), REPORT_RUNS_QUEUE_NAME);
}
