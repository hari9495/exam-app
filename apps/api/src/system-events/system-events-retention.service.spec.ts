import { SystemEventsRetentionService, RETENTION_DAYS, BATCH, MAX_BATCHES } from './system-events-retention.service';
import { TenantPrismaService } from '@exam-platform/shared';

// YX-SECOPS-07 (answer 3228): system events are kept one year, then deleted in batches.
describe('SystemEventsRetentionService (YX-SECOPS-07)', () => {
  let exec: jest.Mock;
  let tenantPrisma: { forTenant: jest.Mock };
  let service: SystemEventsRetentionService;

  beforeEach(() => {
    exec = jest.fn().mockResolvedValue(3);
    tenantPrisma = { forTenant: jest.fn().mockImplementation((_ctx, fn) => fn({ $executeRaw: exec })) };
    service = new SystemEventsRetentionService(tenantPrisma as unknown as TenantPrismaService);
  });

  it('keeps one year: deletes only events older than 365 days, under a super-admin context', async () => {
    expect(RETENTION_DAYS).toBe(365);
    const now = new Date('2026-08-03T12:00:00.000Z');
    expect(await service.prune(now)).toBe(3);
    expect(tenantPrisma.forTenant).toHaveBeenCalledWith({ organizationId: null, isSuperAdmin: true }, expect.any(Function));
    const [sql, cutoff, limit] = exec.mock.calls[0];
    expect(sql.join('?')).toContain('occurred_at < ? ORDER BY occurred_at LIMIT ?');
    expect((cutoff as Date).toISOString()).toBe('2025-08-03T12:00:00.000Z');
    expect(limit).toBe(BATCH);
  });

  it('goes on in batches until a short batch, then stops', async () => {
    exec.mockResolvedValueOnce(BATCH).mockResolvedValueOnce(BATCH).mockResolvedValueOnce(7);
    expect(await service.prune()).toBe(2 * BATCH + 7);
    expect(exec).toHaveBeenCalledTimes(3);
  });

  it('negative: stops at the nightly cap instead of running on', async () => {
    exec.mockResolvedValue(BATCH);
    expect(await service.prune()).toBe(MAX_BATCHES * BATCH);
    expect(exec).toHaveBeenCalledTimes(MAX_BATCHES);
  });

  it('returns what it deleted and never throws when a delete fails', async () => {
    exec.mockResolvedValueOnce(BATCH).mockRejectedValueOnce(new Error('db down'));
    await expect(service.prune()).resolves.toBe(BATCH);
    tenantPrisma.forTenant.mockRejectedValue(new Error('db down'));
    await expect(service.prune()).resolves.toBe(0);
  });
});
