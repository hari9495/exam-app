import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { plannerDb, refusedSize, runSize, tooSlow, QUEUE_ROWS, REFUSE_ROWS } from './reports-db';
import { pastDays } from './snapshots';
import { ReportRunsWorkerService, SIGNED_OUT } from './report-runs.worker.service';
import { Worker } from 'bullmq';

jest.mock('bullmq', () => ({ Worker: jest.fn(() => ({ on: jest.fn(), close: jest.fn() })), DelayedError: class extends Error {} }));

// Report builder part 6: the planner limits, the timeout's message and the queued run's outcome.
describe('report run size', () => {
  it('runs small runs now, queues large ones on screen, refuses huge ones everywhere', () => {
    expect(runSize(QUEUE_ROWS, 'screen')).toBe('now');
    expect(runSize(QUEUE_ROWS + 1, 'screen')).toBe('queue');
    expect(runSize(QUEUE_ROWS + 1, 'worker')).toBe('now');
    expect(runSize(REFUSE_ROWS, 'worker')).toBe('now');
    expect(runSize(REFUSE_ROWS + 1, 'screen')).toBe('refuse');
    expect(runSize(REFUSE_ROWS + 1, 'worker')).toBe('refuse');
    // Verify SHOULD 2: a run held in the request (export, scheduled copy, explorer, preview) never holds more than
    // QUEUE_ROWS: refused above it.
    expect(runSize(QUEUE_ROWS, 'inline')).toBe('now');
    expect(runSize(QUEUE_ROWS + 1, 'inline')).toBe('refuse');
    expect(refusedSize(2_440_000)).toBe('This report is too large (about 2,440 thousand rows): narrow the period or the filters.');
    // Measured (about 4.5 KB a row held in memory): a queued run holds at most about 1.8 GB.
    expect(REFUSE_ROWS * 4_500).toBeLessThanOrEqual(1_800_000_000);
  });

  it('knows a statement timeout or an expired run from other errors', () => {
    expect(tooSlow(new Error('ERROR: canceling statement due to statement timeout (57014)'))).toBe(true);
    expect(tooSlow(new Error('Transaction already closed: the timeout for this transaction was 30000 ms'))).toBe(true);
    expect(tooSlow(new Error('relation "x" does not exist'))).toBe(false);
    // Any other error mentioning "expired" (a token, a link) is not a slow report.
    expect(tooSlow(new Error('The session has expired'))).toBe(false);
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
  const SID = '11111111-1111-4111-8111-111111111111';
  const UID = '22222222-2222-4222-8222-222222222222';
  const user = { userId: UID, role: 'hr', sessionId: SID };
  const crypto = { encrypt: (t: string) => `sealed:${t}` };
  // live: the sessions the database holds as live.
  const make = (reports: object, live = [SID]) => {
    // A sorted set per key (member -> lease end), with the lease script's own rules (report-runs.queue.ts TAKE).
    const counts = new Map<string, Map<string, number>>();
    const set = (k: string) => counts.get(k) ?? counts.set(k, new Map()).get(k)!;
    const redis = {
      eval: jest.fn(async (_script: string, _n: number, k: string, now: string, ends: string, member: string, limit: string) => {
        const z = set(k);
        for (const [m, e] of z) if (e <= Number(now)) z.delete(m);
        if (!z.has(member) && z.size >= Number(limit)) return 0;
        z.set(member, Number(ends));
        return 1;
      }),
      zadd: jest.fn(async (k: string, _xx: string, ends: number, member: string) => (set(k).has(member) ? (set(k).set(member, ends), 0) : 0)),
      pexpire: jest.fn(async () => 1),
      zrem: jest.fn(async (k: string, member: string) => Number(set(k).delete(member))),
    };
    const tenantPrisma = { forTenant: jest.fn(async (_c: unknown, fn: (tx: unknown) => unknown) => fn({ $queryRaw: jest.fn(async (_s: unknown, sid: string) => (live.includes(sid) ? [{ id: sid }] : [])) })) };
    return Object.assign(new ReportRunsWorkerService(redis as never, reports as never, tenantPrisma as never, crypto as never), { redis, counts });
  };

  it('one run at a time per process, and a run whose process died is never run again', () => {
    make({});
    expect(jest.mocked(Worker).mock.calls.at(-1)![2]).toMatchObject({ concurrency: 1, maxStalledCount: 0 });
  });

  it('runs the plan again with the person’s own rights, in queued mode, and seals the result', async () => {
    const run = jest.fn().mockResolvedValue({ kind: 'grouped' });
    const w = make({ run, runSaved: jest.fn() });
    await expect(w.run({ ctx, user, kind: 'plan', plan: { x: 1 } } as never)).resolves.toEqual({ kind: 'ready', sealed: 'sealed:{"kind":"grouped"}' });
    expect(run).toHaveBeenCalledWith(ctx, user, { x: 1 }, true);
  });

  it('refuses a run whose session was revoked (signed out, rights changed) or never had one', async () => {
    const run = jest.fn();
    await expect(make({ run, runSaved: jest.fn() }, []).run({ ctx, user, kind: 'plan', plan: {} } as never)).resolves.toEqual({ kind: 'refused', message: SIGNED_OUT });
    await expect(make({ run, runSaved: jest.fn() }).run({ ctx, user: { ...user, sessionId: undefined }, kind: 'plan', plan: {} } as never)).resolves.toEqual({ kind: 'refused', message: SIGNED_OUT });
    expect(run).not.toHaveBeenCalled();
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

  it('holds a third run of one company (leases in Redis, across processes) until one of its two finishes', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const w = make({ run: jest.fn(() => gate.then(() => ({}))), runSaved: jest.fn() });
    let n = 0;
    const job = (organizationId = 'org-a') => ({ id: `job-${++n}`, data: { ctx: { ...ctx, organizationId }, user, kind: 'plan', plan: {} }, moveToDelayed: jest.fn().mockResolvedValue(undefined) });
    const a = w.handle(job() as never, 't');
    const b = w.handle(job() as never, 't');
    await new Promise((r) => setImmediate(r));
    const third = job();
    await expect(w.handle(third as never, 't')).rejects.toBeInstanceOf(Error);
    expect(third.moveToDelayed).toHaveBeenCalled();
    // The waiting run took no lease (nothing to give back).
    expect(w.counts.get('bull:report-runs:org:org-a')!.size).toBe(2);
    const other = job('org-b');
    const c = w.handle(other as never, 't');
    expect(other.moveToDelayed).not.toHaveBeenCalled();
    release();
    await Promise.all([a, b, c]);
    // Every lease given back: nothing left held when the runs finish.
    expect([...w.counts.values()].every((z) => z.size === 0)).toBe(true);
  });

  it('verify MUST 1: a lease left by a run whose process died ends on its own; the next run goes through', async () => {
    const w = make({ run: jest.fn(async () => ({})), runSaved: jest.fn() });
    const past = Date.now() - 1000;
    // Two crashed runs: their finally never ran, their leases ended a second ago.
    w.counts.set('bull:report-runs:org:org-a', new Map([['dead-1', past], ['dead-2', past]]));
    const next = { id: 'job-next', data: { ctx, user, kind: 'plan', plan: {} }, moveToDelayed: jest.fn() };
    await expect(w.handle(next as never, 't')).resolves.toEqual({ kind: 'ready', sealed: 'sealed:{}' });
    expect(next.moveToDelayed).not.toHaveBeenCalled();
    expect(w.counts.get('bull:report-runs:org:org-a')!.size).toBe(0);
    // Live leases still hold the place (negative).
    w.counts.set('bull:report-runs:org:org-a', new Map([['live-1', Date.now() + 60_000], ['live-2', Date.now() + 60_000]]));
    const held = { id: 'job-held', data: { ctx, user, kind: 'plan', plan: {} }, moveToDelayed: jest.fn().mockResolvedValue(undefined) };
    await expect(w.handle(held as never, 't')).rejects.toBeInstanceOf(Error);
    expect(held.moveToDelayed).toHaveBeenCalled();
  });
});
