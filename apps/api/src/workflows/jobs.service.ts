import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { AutomationService } from '../rules-engine/automation.service';
import { MAX_ATTEMPT, WorkflowRunner } from './runner.service';

// Workflow runner part 4 (3062, 3063, 3071; PLT-38 Jobs & errors): everything of the company that failed in the
// background, in one list, for System admins: failed and stopped workflow runs and runs waiting for an automatic retry
// (30 days), failed single-step automation runs (7 days; never retried here: their actions are not known to be safe
// twice) and workflow moves the queue gave up on. Each row says why in plain words and never shows a private record.
// Retry only for a failed step that is safe to repeat (3063), as a new attempt with its own key (an effect is never
// doubled), within the step's 4 attempts; Skip takes a row off the list with a reason. Both audited.

const DAY = 86_400_000;
const audit = (tx: Tx, c: CompanyContext, action: string, id: string, metadata: Record<string, unknown>) =>
  AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action, entityType: 'workflow', entityId: id, metadata });

export interface JobRow {
  id: string;
  kind: 'Automation' | 'Scheduled job';
  source: string;
  /** Null for a record the module keeps private (it failed; the record is not shown). */
  record: string | null;
  error: string;
  attempts: number;
  nextRetry: string | null;
  owner: string | null;
  ageHours: number;
  /** Retry offered (a failed step safe to repeat with attempts left; or a move the queue gave up on). */
  retry: boolean;
  /** Why there is no Retry, in words (shown on the row). */
  noRetry: string | null;
  skip: boolean;
  /** Where to read more (the run). */
  runId: string | null;
}

@Injectable()
export class WorkflowJobsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: AutomationService,
    private readonly runner: WorkflowRunner,
  ) {}

  private label(tx: Tx, org: string, recordType: string, recordId: string) {
    let h;
    try {
      h = this.engine.handler(recordType);
    } catch {
      return Promise.resolve(null);
    }
    return h.system(tx).then(() => h.load(tx, org, recordId)).then((l) => (l && !l.hide ? l.label : null));
  }

  /** The failed step of a failed run (its latest failed attempt), and whether a Retry may run it again. */
  private async failedStep(tx: Tx, org: string, run: { id: string; workflowId: string; version: number; recordType: string; status: string }) {
    const step = await tx.workflowRunStep.findFirst({ where: { organizationId: org, runId: run.id, status: 'failed' }, orderBy: [{ startedAt: 'desc' }, { attempt: 'desc' }] });
    if (!step || run.status !== 'failed') return { step, retry: false, noRetry: run.status === 'stopped' ? 'It reached a limit: a retry would stop again.' : null };
    if (!(await this.runner.repeatSafe(tx, org, run, step.stepId))) return { step, retry: false, noRetry: 'This step is not safe to run twice (for example, it sends a message), so it is not retried.' };
    if (step.attempt >= MAX_ATTEMPT) return { step, retry: false, noRetry: `It was tried ${MAX_ATTEMPT + 1} times, the most for one step.` };
    return { step, retry: true, noRetry: null };
  }

  list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const now = Date.now();
      const runs = await tx.workflowRun.findMany({ where: { organizationId: org, dismissedAt: null, status: { in: ['failed', 'stopped', 'retry_wait'] }, startedAt: { gte: new Date(now - 30 * DAY) } }, orderBy: { startedAt: 'desc' }, take: 300 });
      const wfs = new Map((await tx.workflow.findMany({ where: { organizationId: org, id: { in: [...new Set(runs.map((r) => r.workflowId))] } }, select: { id: true, name: true, createdBy: true } })).map((w) => [w.id, w]));
      const owners = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: [...wfs.values()].flatMap((w) => (w.createdBy ? [w.createdBy] : [])) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const rows: JobRow[] = [];
      for (const r of runs) {
        const wf = wfs.get(r.workflowId);
        const f = await this.failedStep(tx, org, r);
        rows.push({
          id: r.id,
          kind: 'Automation',
          source: `Workflow: ${wf?.name ?? 'a deleted workflow'}`,
          record: await this.label(tx, org, r.recordType, r.recordId),
          error: r.status === 'retry_wait' ? `${r.error ?? 'A step failed'} It is tried again by itself.` : (r.error ?? 'It stopped.'),
          attempts: (f.step?.attempt ?? 0) + 1,
          nextRetry: r.status === 'retry_wait' && r.nextRetryAt ? r.nextRetryAt.toISOString() : null,
          owner: (wf?.createdBy && owners.get(wf.createdBy)) || null,
          ageHours: Math.floor((now - r.startedAt.getTime()) / 3_600_000),
          retry: f.retry,
          noRetry: r.status === 'retry_wait' ? null : f.noRetry,
          skip: r.status !== 'retry_wait',
          runId: r.id,
        });
      }
      // Single-step automations: shown, never retried here (their actions are not known to be safe twice).
      const autos = await tx.automationRun.findMany({ where: { organizationId: org, outcome: 'failed', at: { gte: new Date(now - 7 * DAY) } }, orderBy: { at: 'desc' }, take: 200 });
      const rules = new Map((await tx.rule.findMany({ where: { organizationId: org, id: { in: [...new Set(autos.map((a) => a.ruleId))] } }, select: { id: true, name: true } })).map((x) => [x.id, x.name]));
      for (const a of autos)
        rows.push({ id: a.id, kind: 'Automation', source: `Automation: ${rules.get(a.ruleId) ?? 'a retired automation'}`, record: await this.label(tx, org, a.recordType, a.recordId), error: a.error ?? 'It failed.', attempts: 1, nextRetry: null, owner: null, ageHours: Math.floor((now - a.at.getTime()) / 3_600_000), retry: false, noRetry: 'An automation step is not known to be safe twice, so it is not retried here.', skip: false, runId: a.id });
      // Moves the queue gave up on (the database or queue away): the relay hands them out again within 5 minutes.
      for (const m of await this.runner.failedMoves(org))
        rows.push({ id: `job:${m.id}`, kind: 'Scheduled job', source: 'Workflow runner', record: null, error: 'A workflow step could not be handed over (the service was busy). It is handed over again by itself within 5 minutes.', attempts: m.attempts, nextRetry: null, owner: null, ageHours: Math.floor((now - m.at) / 3_600_000), retry: true, noRetry: null, skip: false, runId: m.runId });
      return { rows: rows.slice(0, 500) };
    });
  }

  /** Runs a failed step again (safe to repeat, attempts left): a new attempt with its own key. */
  async retry(ctx: TenantContext, id: string) {
    if (id.startsWith('job:')) {
      const runId = await this.runner.retryMoveJob(ctx.organizationId as string, id.slice(4));
      await inCompany(this.tenantPrisma, ctx, (tx, c) => AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action: 'workflow.move_job_retried', entityType: 'workflow_run', entityId: runId ?? undefined, metadata: { jobId: id.slice(4) } }));
      return { retried: true };
    }
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      await tx.$queryRaw`SELECT id FROM workflow_runs WHERE organization_id = ${org}::uuid AND id = ${id}::uuid FOR UPDATE`;
      const run = await tx.workflowRun.findFirst({ where: { organizationId: org, id } });
      if (!run) throw new NotFoundException('No such run.');
      if (run.status !== 'failed') throw new ConflictException('Only a failed run is retried. Reload the list.');
      const f = await this.failedStep(tx, org, run);
      if (!f.retry || !f.step) throw new ConflictException(f.noRetry ?? 'This run cannot be retried.');
      const wf = await tx.workflow.findFirst({ where: { organizationId: org, id: run.workflowId }, select: { status: true } });
      if (wf?.status !== 'active' && wf?.status !== 'paused') throw new ConflictException('Switch the workflow on to retry its runs.');
      await tx.workflowRun.update({ where: { id: run.id }, data: { status: wf.status === 'paused' ? 'paused' : 'running', error: null, finishedAt: null, dismissedAt: null, dismissedBy: null, dismissReason: null } });
      await tx.workflowMove.createMany({ data: [{ organizationId: org, runId: run.id, stepId: f.step.stepId, attempt: f.step.attempt + 1, status: wf.status === 'paused' ? 'parked' : 'pending' }], skipDuplicates: true });
      await audit(tx, c, 'workflow.step_retried', run.workflowId, { runId: run.id, stepId: f.step.stepId, attempt: f.step.attempt + 1 });
      return { retried: true, attempt: f.step.attempt + 1 };
    });
  }

  /** Takes a failed or stopped run off the list with a reason (it stays in the run log). */
  skip(ctx: TenantContext, id: string, reason: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const run = await tx.workflowRun.findFirst({ where: { organizationId: org, id } });
      if (!run) throw new NotFoundException('No such run.');
      if (run.status !== 'failed' && run.status !== 'stopped') throw new ConflictException('Only a failed or stopped run is skipped.');
      if (run.dismissedAt) throw new ConflictException('It was already skipped.');
      await tx.workflowRun.update({ where: { id: run.id }, data: { dismissedAt: new Date(), dismissedBy: c.userId ?? null, dismissReason: reason.slice(0, 300) } });
      await audit(tx, c, 'workflow.run_skipped', run.workflowId, { runId: run.id, reason: reason.slice(0, 300) });
      return { skipped: true };
    });
  }
}
