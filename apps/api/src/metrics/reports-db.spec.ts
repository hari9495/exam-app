import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { plannerDb, refusedSize, runSize, tooSlow, QUEUE_ROWS, REFUSE_ROWS } from './reports-db';
import { pastDays } from './snapshots';
import { ReportRunsWorkerService } from './report-runs.worker.service';

jest.mock('bullmq', () => ({ Worker: jest.fn(() => ({ on: jest.fn(), close: jest.fn() })), DelayedError: class extends Error {} }));

// Report builder part 6: the planner limits, the timeout's message and the queued run's outcome.
describe('report run size', () => {
  it('runs small runs now, queues large ones on screen, refuses huge ones everywhere', () => {
    expect(runSize(QUEUE_ROWS, false)).toBe('now');
    expect(runSize(QUEUE_ROWS + 1, false)).toBe('queue');
    expect(runSize(QUEUE_ROWS + 1, true)).toBe('now');
    expect(runSize(REFUSE_ROWS, true)).toBe('now');
    expect(runSize(REFUSE_ROWS + 1, false)).toBe('refuse');
    expect(runSize(REFUSE_ROWS + 1, true)).toBe('refuse');
    expect(refusedSize(24_400_000)).toBe('This report is too large (about 24 million rows): narrow the period or the filters.');
  });

  it('knows a statement timeout or an expired run from other errors', () => {
    expect(tooSlow(new Error('ERROR: canceling statement due to statement timeout (57014)'))).toBe(true);
    expect(tooSlow(new Error('Transaction already closed: the timeout for this transaction was 30000 ms'))).toBe(true);
    expect(tooSlow(new Error('relation "x" does not exist'))).toBe(false);
    expect(tooSlow(undefined)).toBe(false);
  });

  it('the planner explains each query, adds up its rows and runs nothing', async () => {
    const seen: string[] = [];
    const tx = {
      $queryRaw: jest.fn(async (q: Prisma.Sql) => {
        seen.push(q.sql);
        return [{ 'QUERY PLAN': [{ Plan: { 'Plan Rows': seen.length === 1 ? 1500 : 2500 } }] }];
      }),
    };
    const db = plannerDb(tx as never);
    expect(db.planning).toBe(true);
    expect(await db.rows(Prisma.sql`SELECT 1`)).toEqual([]);
    await db.rows(Prisma.sql`SELECT 2`);
    expect(db.estimate()).toBe(4000);
    expect(seen.every((s) => s.startsWith('EXPLAIN (FORMAT JSON) SELECT'))).toBe(true);
  });

  it('snapshots hold only month-ends before today', () => {
    expect(pastDays(['2026-09-30', '2026-10-31', '2026-11-30'], '2026-11-12')).toEqual(['2026-09-30', '2026-10-31']);
    expect(pastDays(['2026-10-31'], '2026-10-31')).toEqual([]);
  });
});

describe('queued report runs', () => {
  const ctx = { organizationId: 'org-a', isSuperAdmin: false, userId: 'u1' };
  const user = { userId: 'u1', role: 'hr' };
  const make = (reports: object) => new ReportRunsWorkerService({} as never, reports as never);

  it('runs the plan again with the person’s own rights, in queued mode', async () => {
    const run = jest.fn().mockResolvedValue({ kind: 'grouped' });
    const w = make({ run, runSaved: jest.fn() });
    await expect(w.run({ ctx, user, kind: 'plan', plan: { x: 1 } } as never)).resolves.toEqual({ kind: 'ready', result: { kind: 'grouped' } });
    expect(run).toHaveBeenCalledWith(ctx, user, { x: 1 }, true);
  });

  it('a refusal (too large, no longer shared) is the outcome, with its reason', async () => {
    const w = make({ run: jest.fn(), runSaved: jest.fn().mockRejectedValueOnce(new BadRequestException('This report is too large: narrow the period or the filters.')).mockRejectedValueOnce(new ForbiddenException('No key.')) });
    await expect(w.run({ ctx, user, kind: 'saved', id: 'r1' } as never)).resolves.toEqual({ kind: 'refused', message: 'This report is too large: narrow the period or the filters.' });
    await expect(w.run({ ctx, user, kind: 'saved', id: 'r1' } as never)).resolves.toEqual({ kind: 'refused', message: 'No key.' });
  });

  it('a fault fails the job (not shown as a result)', async () => {
    const w = make({ run: jest.fn().mockRejectedValue(new Error('db down')), runSaved: jest.fn() });
    await expect(w.run({ ctx, user, kind: 'plan', plan: {} } as never)).rejects.toThrow('db down');
  });

  it('holds a third run of one company until one of its two finishes', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const w = make({ run: jest.fn(() => gate.then(() => ({}))), runSaved: jest.fn() });
    const job = () => ({ data: { ctx, user, kind: 'plan', plan: {} }, moveToDelayed: jest.fn().mockResolvedValue(undefined) });
    const a = w.handle(job() as never, 't');
    const b = w.handle(job() as never, 't');
    const third = job();
    await expect(w.handle(third as never, 't')).rejects.toBeInstanceOf(Error);
    expect(third.moveToDelayed).toHaveBeenCalled();
    const other = { data: { ctx: { ...ctx, organizationId: 'org-b' }, user, kind: 'plan', plan: {} }, moveToDelayed: jest.fn() };
    const c = w.handle(other as never, 't');
    expect(other.moveToDelayed).not.toHaveBeenCalled();
    release();
    await Promise.all([a, b, c]);
  });
});
