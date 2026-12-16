import { PipelineAnalyticsService } from './pipeline-analytics.service';
import { TenantContext } from '@exam-platform/shared';

const context = { organizationId: 'org-1', isSuperAdmin: false } as TenantContext;

function serviceWith(tx: { pipelineEntry: { findMany: jest.Mock; groupBy?: jest.Mock }; job: { findMany: jest.Mock }; offer?: { groupBy: jest.Mock }; setting?: { findMany: jest.Mock } }) {
  tx.offer ??= { groupBy: jest.fn().mockResolvedValue([]) };
  // Answer 3317 (2): candidate activity per job and the idle-days setting (default 14); jobs carry their creation day.
  tx.pipelineEntry.groupBy ??= jest.fn().mockResolvedValue([]);
  tx.setting ??= { findMany: jest.fn().mockResolvedValue([]) };
  const jobs = tx.job.findMany;
  const run = { ...tx, job: { findMany: jest.fn(async (...a: unknown[]) => ((await jobs(...a)) as object[]).map((j) => ({ createdAt: new Date(), ...j }))) } };
  const tenantPrisma = { forTenant: jest.fn((_c: unknown, fn: (tx: unknown) => unknown) => fn(run)) };
  return { service: new PipelineAnalyticsService(tenantPrisma as never), tenantPrisma };
}

describe('PipelineAnalyticsService.getHiring', () => {
  it('fetches the org-scoped createdAt-window cohort and returns computed analytics', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { status: { stage: { category: 'hired' } }, rejected: false, enteredVia: 'manual', createdAt: new Date('2026-08-01'), updatedAt: new Date('2026-08-04'), jobId: 'job-1' },
    ]);
    const jobFindMany = jest.fn().mockResolvedValue([{ id: 'job-1', title: 'Backend', status: 'open' }]);
    const { service } = serviceWith({ pipelineEntry: { findMany }, job: { findMany: jobFindMany } });
    const from = new Date('2026-08-01');
    const to = new Date('2026-08-31');
    const out = await service.getHiring(context, { from, to });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org-1', archivedAt: null, createdAt: { gte: from, lte: to } },
      select: {
        rejected: true,
        enteredVia: true,
        createdAt: true,
        updatedAt: true,
        jobId: true,
        status: { select: { stage: { select: { category: true } } } },
      },
    }));
    expect(jobFindMany).toHaveBeenCalledWith({
      where: { organizationId: 'org-1' },
      select: { id: true, title: true, status: true, createdAt: true },
    });
    expect(out.timeToHire.hiredCount).toBe(1);
    expect(out.jobs[0].title).toBe('Backend');
  });

  it('applies jobId to the filtered cohort while the jobs table stays org-wide for the window', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { status: { stage: { category: 'hired' } }, rejected: false, enteredVia: 'manual', createdAt: new Date('2026-08-01'), updatedAt: new Date('2026-08-04'), jobId: 'job-1' },
      { status: { stage: { category: 'active' } }, rejected: false, enteredVia: 'referral', createdAt: new Date('2026-08-02'), updatedAt: new Date('2026-08-02'), jobId: 'job-2' },
    ]);
    const jobFindMany = jest.fn().mockResolvedValue([
      { id: 'job-1', title: 'Backend', status: 'open' },
      { id: 'job-2', title: 'Frontend', status: 'open' },
    ]);
    const { service } = serviceWith({ pipelineEntry: { findMany }, job: { findMany: jobFindMany } });
    const from = new Date('2026-08-01');
    const to = new Date('2026-08-31');
    const out = await service.getHiring(context, { from, to, jobId: 'job-1' });

    // Two cohort fetches: filtered-by-job for funnel/timeToHire/sources, org-wide window for jobs table.
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org-1', archivedAt: null, createdAt: { gte: from, lte: to }, jobId: 'job-1' },
    }));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: 'org-1', archivedAt: null, createdAt: { gte: from, lte: to } },
    }));

    // funnel reflects only job-1's single hired entry.
    expect(out.timeToHire.hiredCount).toBe(1);
    // jobs table still lists both jobs seen in the window.
    expect(out.jobs.map((j) => j.jobId).sort()).toEqual(['job-1', 'job-2']);
  });

  it('returns a zeroed shape for an empty cohort', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const jobFindMany = jest.fn().mockResolvedValue([]);
    const { service } = serviceWith({ pipelineEntry: { findMany }, job: { findMany: jobFindMany } });
    const out = await service.getHiring(context, { from: new Date('2026-08-01'), to: new Date('2026-08-31') });

    expect(out.timeToHire).toEqual({ avgDays: null, medianDays: null, hiredCount: 0 });
    expect(out.sources).toEqual([]);
    expect(out.jobs).toEqual([]);
    expect(out.funnel.every((f) => f.reached === 0)).toBe(true);
  });

  it('an entry on a custom-named stage with a known category is still counted (falls back to active for a null status)', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { status: { stage: { category: 'offer' } }, rejected: false, enteredVia: 'manual', createdAt: new Date('2026-08-01'), updatedAt: new Date('2026-08-04'), jobId: 'job-1' },
      { status: null, rejected: false, enteredVia: 'manual', createdAt: new Date('2026-08-01'), updatedAt: new Date('2026-08-04'), jobId: 'job-1' },
    ]);
    const jobFindMany = jest.fn().mockResolvedValue([{ id: 'job-1', title: 'Backend', status: 'open' }]);
    const { service } = serviceWith({ pipelineEntry: { findMany }, job: { findMany: jobFindMany } });
    const out = await service.getHiring(context, { from: new Date('2026-08-01'), to: new Date('2026-08-31') });

    expect(out.funnel.find((f) => f.stage === 'offer')!.reached).toBe(1);
    // null status falls back to 'active' category, so it's still counted at the active step.
    expect(out.funnel.find((f) => f.stage === 'active')!.reached).toBe(2);
  });
});

describe('PipelineAnalyticsService.getHiring: ANL-02 dashboard figures (answer 2432)', () => {
  it('counts open jobs now and the offers answered in the window, for one job when asked', async () => {
    const groupBy = jest.fn().mockResolvedValue([{ status: 'accepted', _count: { _all: 9 } }, { status: 'declined', _count: { _all: 3 } }]);
    const { service } = serviceWith({
      pipelineEntry: { findMany: jest.fn().mockResolvedValue([]) },
      job: { findMany: jest.fn().mockResolvedValue([{ id: 'j1', title: 'A', status: 'open' }, { id: 'j2', title: 'B', status: 'closed' }, { id: 'j3', title: 'C', status: 'open' }]) },
      offer: { groupBy },
    });
    const from = new Date('2026-08-01');
    const to = new Date('2026-08-31');
    const out = await service.getHiring(context, { from, to, jobId: 'j1' });
    expect(out).toMatchObject({ openJobs: 2, offers: { accepted: 9, declined: 3 } });
    expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org-1', status: { in: ['accepted', 'declined'] }, respondedAt: { gte: from, lte: to }, pipelineEntry: { jobId: 'j1' } } }));
  });

  it('answer 3317 (2): lists open jobs idle for the company\'s days, longest first, and never a closed job', async () => {
    const day = 86_400_000;
    const now = Date.now();
    const jobFindMany = jest.fn().mockResolvedValue([
      { id: 'a', title: 'Accountant', status: 'open', createdAt: new Date(now - 60 * day) },
      { id: 'b', title: 'Busy', status: 'open', createdAt: new Date(now - 60 * day) },
      { id: 'c', title: 'Closed', status: 'closed', createdAt: new Date(now - 90 * day) },
      { id: 'n', title: 'New', status: 'open', createdAt: new Date(now - 3 * day) },
      { id: 'z', title: 'Zero candidates', status: 'open', createdAt: new Date(now - 40 * day) },
    ]);
    const groupBy = jest.fn().mockResolvedValue([
      { jobId: 'a', _max: { updatedAt: new Date(now - 20 * day) }, _count: { _all: 3 } },
      { jobId: 'b', _max: { updatedAt: new Date(now - 2 * day) }, _count: { _all: 9 } },
    ]);
    const { service } = serviceWith({ pipelineEntry: { findMany: jest.fn().mockResolvedValue([]), groupBy }, job: { findMany: jobFindMany } });
    const out = await service.getHiring(context, { from: new Date(now - 90 * day), to: new Date(now) });
    expect(out.idle).toEqual({ afterDays: 14, jobs: [{ jobId: 'z', title: 'Zero candidates', idleDays: 40, candidates: 0 }, { jobId: 'a', title: 'Accountant', idleDays: 20, candidates: 3 }] });
    // The company's setting moves the line: 30 days leaves only the job with no candidates.
    const later = serviceWith({ pipelineEntry: { findMany: jest.fn().mockResolvedValue([]), groupBy }, job: { findMany: jobFindMany }, setting: { findMany: jest.fn().mockResolvedValue([{ id: 's', scopeType: 'tenant', scopeId: 'org-1', value: '30', validFrom: null }]) } });
    expect((await later.service.getHiring(context, { from: new Date(now - 90 * day), to: new Date(now) })).idle!.jobs.map((j) => j.jobId)).toEqual(['z']);
  });
});
