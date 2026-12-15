import { Prisma } from '@prisma/client';
import type { Tx } from '../org-structure/org-structure.service';

// Report builder part 6 (report-builder-design.md §7; answer 3079): performance at large companies. Every source query
// goes through ONE handle (ReportsDb), so the planner can estimate a run before it runs, and a read replica can be put
// behind it later (REPORTS_DATABASE_URL, the same app role so RLS still applies) without changing a source. None is
// configured in the first release (answer 3079).

/** On screen a statement may take 15 s; a queued run, an export or a scheduled copy 60 s. */
export const SCREEN_STATEMENT_MS = 15_000;
export const QUEUED_STATEMENT_MS = 60_000;
/** The run's transaction outlives its statements by a margin (Prisma's own default is 5 s). */
export const SCREEN_TX_MS = 30_000;
export const QUEUED_TX_MS = 120_000;
/**
 * The planner's estimate (EXPLAIN, no ANALYZE): above 200 thousand rows a run is queued, above 400 thousand refused.
 * Every row is held in the API's memory while the figures are worked out: measured at about 4.5 KB a row (a person,
 * a day, five place ids, the split values), so 200 thousand is about 0.9 GB and 400 thousand about 1.8 GB, the most one
 * process holds for one queued run (the worker runs one at a time).
 */
export const QUEUE_ROWS = 200_000;
export const REFUSE_ROWS = 400_000;
export const TOO_LARGE = 'This report is too large: narrow the period or the filters.';

export interface ReportsDb {
  /** Estimating only: queries are explained, never run (they return no rows). */
  readonly planning: boolean;
  rows<T>(sql: Prisma.Sql): Promise<T[]>;
}

/** The live handle: the run's own transaction (RLS and the run's settings apply). */
export const liveDb = (tx: Tx): ReportsDb => ({ planning: false, rows: <T>(sql: Prisma.Sql) => tx.$queryRaw<T[]>(sql) });

/** The planner: each query is explained and its estimated rows added up. */
export function plannerDb(tx: Tx): ReportsDb & { estimate: () => number } {
  let total = 0;
  return {
    planning: true,
    estimate: () => total,
    rows: async <T>(sql: Prisma.Sql) => {
      const [r] = await tx.$queryRaw<{ 'QUERY PLAN': [{ Plan: { 'Plan Rows': number } }] }[]>(Prisma.sql`EXPLAIN (FORMAT JSON) ${sql}`);
      total += Math.max(0, Number(r?.['QUERY PLAN']?.[0]?.Plan?.['Plan Rows'] ?? 0));
      return [] as T[];
    },
  };
}

export type RunSize = 'now' | 'queue' | 'refuse';
/**
 * Where a run happens: on screen (queued when large), in the report-runs worker (one at a time per process, so it may
 * hold up to REFUSE_ROWS), or inline in a request that cannot be queued (exports, scheduled copies, the explorer and
 * the calculated-metric preview): those are refused above QUEUE_ROWS, so no API request ever holds more.
 */
export type RunMode = 'screen' | 'worker' | 'inline';
/** What the planner's estimate means for a run: run it now, queue it, or refuse it. */
export const runSize = (rows: number, mode: RunMode): RunSize =>
  rows > REFUSE_ROWS || (mode === 'inline' && rows > QUEUE_ROWS) ? 'refuse' : rows > QUEUE_ROWS && mode === 'screen' ? 'queue' : 'now';
export const refusedSize = (rows: number) => `This report is too large (about ${Math.round(rows / 1_000).toLocaleString('en-IN')} thousand rows): narrow the period or the filters.`;

/** Every statement of this run stops after `ms` (SET LOCAL: this transaction only). */
export const limitStatements = (tx: Tx, ms: number) => tx.$executeRawUnsafe(`SET LOCAL statement_timeout = ${Math.trunc(ms)}`);

/** A statement stopped by the timeout (57014), or the run's transaction closed by its timeout: the report was too large. */
export const tooSlow = (e: unknown) => /57014|statement timeout|Transaction already closed/i.test(String((e as Error)?.message ?? e));

/** Thrown by a run on screen that the planner says to queue; the caller queues it. */
export class QueueRun extends Error {
  constructor(readonly rows: number) {
    super('queue');
  }
}

/**
 * The indexes each source's common filters need (company, date, person): report-performance e2e checks they exist.
 * Heads are read from report_snapshots for past month-ends (its unique key leads with company, source and day).
 */
export const SOURCE_INDEXES: readonly { source: string; table: string; index: string }[] = [
  { source: 'workforce', table: 'report_snapshots', index: 'report_snapshots_day_key' },
  { source: 'workforce', table: 'employee_assignments', index: 'employee_assignments_employment_idx' },
  { source: 'workforce', table: 'employments', index: 'report_employments_exited_idx' },
  { source: 'leave', table: 'leave_request_days', index: 'report_leave_days_day_idx' },
  { source: 'attendance', table: 'attendance_days', index: 'report_attendance_days_day_idx' },
  { source: 'expense', table: 'expense_claims', index: 'report_expense_claims_day_idx' },
  { source: 'learning', table: 'learning_enrolments', index: 'report_learning_assigned_idx' },
  { source: 'learning', table: 'learning_enrolments', index: 'report_learning_completed_idx' },
  { source: 'performance', table: 'reviews', index: 'report_reviews_released_idx' },
  { source: 'pay', table: 'payslips', index: 'payslips_report_idx' },
  { source: 'desk', table: 'sd_tickets', index: 'report_sd_tickets_day_idx' },
  { source: 'object', table: 'custom_records', index: 'report_custom_records_day_idx' },
];
