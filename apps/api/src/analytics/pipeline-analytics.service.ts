import { Injectable } from '@nestjs/common';
import { TenantPrismaService, TenantContext, StageCategory } from '@exam-platform/shared';
import { computeHiringAnalytics, idleOpenings, HiringDashboard, EntryRow, JobMeta } from './pipeline-analytics';
import { settingFor } from '../people/probation';

const ZERO = '00000000-0000-0000-0000-000000000000';

// category is read via the status FK (the flat pipeline_entries.stage column is gone) -- the
// funnel pivots on the stage's category so custom/renamed stages still count (Task 10).
const ENTRY_SELECT = {
  rejected: true,
  enteredVia: true,
  createdAt: true,
  updatedAt: true,
  jobId: true,
  status: { select: { stage: { select: { category: true } } } },
} as const;

function toEntryRow(r: {
  status: { stage: { category: string } } | null;
  rejected: boolean;
  enteredVia: string;
  createdAt: Date;
  updatedAt: Date;
  jobId: string;
}): EntryRow {
  return {
    category: (r.status?.stage.category ?? 'active') as StageCategory,
    rejected: r.rejected,
    enteredVia: r.enteredVia,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    jobId: r.jobId,
  };
}

@Injectable()
export class PipelineAnalyticsService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async getHiring(context: TenantContext, filter: { from: Date; to: Date; jobId?: string }): Promise<HiringDashboard> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const orgId = context.organizationId as string;
      // archivedAt: null matches the board/counts filters (Task 6) -- an archived entry (e.g. a
      // job-close sibling, or a stale duplicate) must not inflate the funnel/sources/jobs counts.
      const orgWindowWhere = { organizationId: orgId, archivedAt: null, createdAt: { gte: filter.from, lte: filter.to } };
      const filteredWhere = filter.jobId ? { ...orgWindowWhere, jobId: filter.jobId } : orgWindowWhere;

      const jobRows = await tx.job.findMany({ where: { organizationId: orgId }, select: { id: true, title: true, status: true, createdAt: true } });
      const jobMeta = new Map<string, JobMeta>(jobRows.map((j) => [j.id, { title: j.title, status: j.status, createdAt: j.createdAt }]));

      // jobs table is always org-wide for the window: fetch a second cohort without the jobId
      // filter only when jobId narrows the first one, and use it solely for the jobs rollup.
      const [filtered, orgWide] = await Promise.all([
        tx.pipelineEntry.findMany({ where: filteredWhere, select: ENTRY_SELECT }),
        filter.jobId ? tx.pipelineEntry.findMany({ where: orgWindowWhere, select: ENTRY_SELECT }) : Promise.resolve(null),
      ]);

      const full = computeHiringAnalytics(filtered.map(toEntryRow), jobMeta);
      const jobsSource = orgWide ? computeHiringAnalytics(orgWide.map(toEntryRow), jobMeta) : full;
      // Answer 2432 (ANL-02): open jobs now, and offers the candidates answered in the window (offer acceptance).
      const answered = await tx.offer.groupBy({ by: ['status'], where: { organizationId: orgId, status: { in: ['accepted', 'declined'] }, respondedAt: { gte: filter.from, lte: filter.to }, ...(filter.jobId ? { pipelineEntry: { jobId: filter.jobId } } : {}) }, _count: { _all: true } });
      const count = (s: string) => answered.find((a) => a.status === s)?._count._all ?? 0;
      // Answer 3317 (2): open jobs with no candidate activity for the company's idle days (any time, not only the window).
      const afterDays = Number(await settingFor(tx, { ...context, organizationId: orgId }, 'hiring.idle_job_days', { legalEntityId: ZERO }));
      const activity = await tx.pipelineEntry.groupBy({ by: ['jobId'], where: { organizationId: orgId, archivedAt: null }, _max: { updatedAt: true }, _count: { _all: true } });
      const last = new Map(activity.map((a) => [a.jobId, { at: a._max.updatedAt!, candidates: a._count._all }]));
      return {
        funnel: full.funnel,
        timeToHire: full.timeToHire,
        sources: full.sources,
        jobs: jobsSource.jobs,
        openJobs: jobRows.filter((j: { status: string }) => j.status === 'open').length,
        offers: { accepted: count('accepted'), declined: count('declined') },
        idle: { afterDays, jobs: idleOpenings(jobRows, last, new Date(), afterDays) },
      };
    });
  }
}
