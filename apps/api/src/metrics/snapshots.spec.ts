import { ServiceUnavailableException } from '@nestjs/common';
import type { TenantPrismaService } from '@exam-platform/shared';
import { SNAP_BUSY, SnapshotsMissing, ensureSnapshots, withSnapshots } from './snapshots';

// Verify SHOULD 3/4: missing month-ends are built with no run transaction open (one connection at a time), the run is
// tried again once, and a busy company lock reads as "try again" instead of queueing behind it.
describe('withSnapshots', () => {
  const tx = { $queryRaw: jest.fn(async () => []), $executeRaw: jest.fn(async () => 0) };
  const prismaLogging = (log: string[], fail?: Error) =>
    ({
      forTenant: jest.fn(async (_c: unknown, fn: (t: typeof tx) => Promise<unknown>) => {
        log.push('build');
        if (fail) throw fail;
        return fn(tx);
      }),
    }) as unknown as TenantPrismaService;
  const runThat = (log: string[], missingTimes: number) => {
    let n = 0;
    return async () => {
      log.push('run open');
      try {
        if (n++ < missingTimes) throw new SnapshotsMissing('org', ['2026-01-31'], '15000');
        return 'done';
      } finally {
        log.push('run closed');
      }
    };
  };

  it('builds the missing days after the run closed, then runs it again once', async () => {
    const log: string[] = [];
    await expect(withSnapshots(prismaLogging(log), runThat(log, 1))).resolves.toBe('done');
    expect(log).toEqual(['run open', 'run closed', 'build', 'run open', 'run closed']);
  });

  it('nothing missing: no build at all', async () => {
    const log: string[] = [];
    await expect(withSnapshots(prismaLogging(log), runThat(log, 0))).resolves.toBe('done');
    expect(log).toEqual(['run open', 'run closed']);
  });

  it('missing again after the build: try again (never a loop)', async () => {
    const log: string[] = [];
    await expect(withSnapshots(prismaLogging(log), runThat(log, 5))).rejects.toThrow(new ServiceUnavailableException(SNAP_BUSY));
    expect(log.filter((l) => l === 'build')).toHaveLength(1);
  });

  it('answer 3315 (2): last year days asked for after this year are built once too; a third ask is refused', async () => {
    const asks = (lists: string[][]) => {
      let n = 0;
      return async () => {
        const days = lists[n++];
        if (days) throw new SnapshotsMissing('org', days, '15000');
        return 'done';
      };
    };
    const log: string[] = [];
    await expect(withSnapshots(prismaLogging(log), asks([['2026-06-30'], ['2025-06-30']]))).resolves.toBe('done');
    expect(log.filter((l) => l === 'build')).toHaveLength(2);
    await expect(withSnapshots(prismaLogging([]), asks([['2026-06-30'], ['2025-06-30'], ['2024-06-30']]))).rejects.toThrow(SNAP_BUSY);
  });

  it('a lock busy past lock_timeout (55P03) reads as try again; any other error is passed on', async () => {
    await expect(withSnapshots(prismaLogging([], new Error('55P03: canceling statement due to lock timeout')), runThat([], 1))).rejects.toThrow(SNAP_BUSY);
    await expect(withSnapshots(prismaLogging([], new Error('boom')), runThat([], 1))).rejects.toThrow('boom');
  });

  it('a day just built that still holds no row (nobody on it, or cleared again) is read live, never as zero', async () => {
    const run = { $queryRaw: jest.fn(async (q: TemplateStringsArray) => (q.join('').includes('statement_timeout') ? [{ limit: '15000' }] : [])) };
    const log: string[] = [];
    const days = ['2026-01-31', '2026-02-28'];
    // Outside withSnapshots the run never builds: it asks for the build.
    await expect(ensureSnapshots(run as never, 'org', days)).rejects.toBeInstanceOf(SnapshotsMissing);
    // Inside: built once, then the same days come back as "read live".
    await expect(withSnapshots(prismaLogging(log), () => ensureSnapshots(run as never, 'org', days))).resolves.toEqual(days);
    expect(log).toEqual(['build']);
  });
});
