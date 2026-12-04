import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { Tx, inCompany } from '../org-structure/org-structure.service';
import { AutomationService, type RecordTypeHandler } from '../rules-engine/automation.service';
import type { TraceRow } from '../rules-engine/conditions';
import { EFFECT_LABEL, REPEAT_SAFE, type EffectKind } from '../request-types/effects';
import { explain } from './why';

// Platform tools group 4 part "runs" (PLT-59 run log, PLT-60 run detail): every automation run of the company on the
// shared P19 engine, read only, for System admins (org.settings.manage). Runs are already bounded by the engine (one
// record at a time per rule, a chain stops at depth 3, per-rule and per-company limits) and leave a trace; here an admin
// sees them across modules, opens one (its steps and why each condition passed or not) and can pause every automation
// at once (each pause audited by the engine). A run on a record the module keeps private shows that it ran, never the
// record or its values. Nothing here re-runs a record: retrying a module action is not known to be safe twice.
const DAY = 86_400_000;
/** Runs shown: the last 30 days, at most this many (the engine keeps 30 days). */
export const RUN_LOG_LIMIT = 500;
export type RunStatus = 'Done' | 'Failed' | 'Stopped' | 'Running' | 'Waiting';
export const runStatus = (outcome: string): RunStatus => (outcome === 'matched' ? 'Done' : outcome === 'failed' ? 'Failed' : 'Stopped');
const STATUS_OUTCOMES: Record<RunStatus, string[]> = { Done: ['matched'], Failed: ['failed'], Stopped: ['loop_stopped', 'limit_stopped'], Running: [], Waiting: [] };
/** Workflow runner part 2: multi-step workflow runs are runs too, with the in-between states. */
const WF_STATUS: Record<RunStatus, string[]> = { Done: ['done'], Failed: ['failed'], Stopped: ['stopped', 'cancelled'], Running: ['queued', 'running', 'retry_wait'], Waiting: ['waiting', 'paused'] };
export const wfRunStatus = (s: string): RunStatus => (Object.entries(WF_STATUS).find(([, v]) => v.includes(s))?.[0] as RunStatus) ?? 'Stopped';
/** A check whose condition did not match did nothing: it is not a run (the automation's own record lists it). */
const RUN_OUTCOMES = [...STATUS_OUTCOMES.Done, ...STATUS_OUTCOMES.Failed, ...STATUS_OUTCOMES.Stopped];
/** Platform tools group 1 part 3: the effects of approved company requests are runs too (done or failed). */
const EFFECT_STATUS: Partial<Record<RunStatus, string[]>> = { Done: ['done'], Failed: ['failed'] };
type WfRunRow = { id: string; workflowId: string; version: number; recordType: string; recordId: string; trigger: string; status: string; startedAt: Date; finishedAt: Date | null; depth: number; error: string | null };
type EffectRow = { id: string; requestId: string; version: number; kind: string; status: string; error: string | null; result: string | null; updatedAt: Date };

@Injectable()
export class RunsAdminService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: AutomationService,
  ) {}

  private handlerOf(recordType: string): RecordTypeHandler | null {
    try {
      return this.engine.handler(recordType);
    } catch {
      return null;
    }
  }

  private async labels(tx: Tx, org: string, runs: { recordType: string; recordId: string }[]) {
    const out = new Map<string, string | null>();
    const systemDone = new Set<string>();
    for (const r of runs) {
      const key = `${r.recordType}|${r.recordId}`;
      if (out.has(key) || out.size >= 200) continue;
      const h = this.handlerOf(r.recordType);
      if (!h) {
        out.set(key, null);
        continue;
      }
      if (!systemDone.has(h.key)) {
        await h.system(tx);
        systemDone.add(h.key);
      }
      const l = await h.load(tx, org, r.recordId);
      out.set(key, l && !l.hide ? l.label : null);
    }
    return out;
  }

  /** The company's runs (last 30 days), newest first, and every automation with whether it is on. */
  list(ctx: TenantContext, q: { status?: RunStatus; ruleId?: string }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const rules = await tx.rule.findMany({ where: { organizationId: org, kind: 'automation', status: { not: 'retired' } }, orderBy: { name: 'asc' }, take: 500, select: { id: true, name: true, status: true, version: true } });
      const runs = await tx.automationRun.findMany({
        where: { organizationId: org, at: { gte: new Date(Date.now() - 30 * DAY) }, ...(q.ruleId ? { ruleId: q.ruleId } : {}), outcome: { in: q.status ? STATUS_OUTCOMES[q.status] : RUN_OUTCOMES } },
        orderBy: { at: 'desc' },
        take: RUN_LOG_LIMIT,
      });
      const names = new Map(rules.map((r) => [r.id, r.name]));
      const labels = await this.labels(tx, org, runs);
      const effects = q.ruleId || (q.status && !EFFECT_STATUS[q.status]) ? [] : await tx.customRequestEffect.findMany({ where: { organizationId: org, updatedAt: { gte: new Date(Date.now() - 30 * DAY) }, status: { in: q.status ? EFFECT_STATUS[q.status]! : ['done', 'failed'] } }, orderBy: { updatedAt: 'desc' }, take: RUN_LOG_LIMIT });
      const typeNames = await this.effectTypes(tx, org, effects);
      const effectRuns = effects.map((e) => this.effectRun(e, typeNames));
      const wfRuns: WfRunRow[] = q.ruleId ? [] : await tx.workflowRun.findMany({ where: { organizationId: org, startedAt: { gte: new Date(Date.now() - 30 * DAY) }, ...(q.status ? { status: { in: WF_STATUS[q.status] } } : {}) }, orderBy: { startedAt: 'desc' }, take: RUN_LOG_LIMIT });
      const wfNames = new Map((await tx.workflow.findMany({ where: { organizationId: org, id: { in: [...new Set(wfRuns.map((r) => r.workflowId))] } }, select: { id: true, name: true } })).map((w) => [w.id, w.name]));
      const wfLabels = await this.labels(tx, org, wfRuns);
      const workflowRuns = wfRuns.map((r) => this.workflowRun(r, wfNames, wfLabels));
      return {
        runs: [...effectRuns, ...workflowRuns, ...runs.map((r) => ({
          id: r.id,
          ruleId: r.ruleId,
          workflow: names.get(r.ruleId) ?? 'A retired automation',
          version: `v${r.ruleVersion}`,
          status: runStatus(r.outcome),
          started: r.at.toISOString(),
          trigger: r.trigger,
          record: labels.get(`${r.recordType}|${r.recordId}`) ?? null,
          error: r.error,
        }))]
          .sort((a, b) => b.started.localeCompare(a.started))
          .slice(0, RUN_LOG_LIMIT),
        workflows: rules.map((r) => ({ id: r.id, name: r.name, on: r.status === 'active', status: r.status, version: r.version })),
        limit: RUN_LOG_LIMIT,
      };
    });
  }

  /** One run: what it did, and why each condition passed or not (without values on a private record). */
  detail(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const r = await tx.automationRun.findFirst({ where: { organizationId: org, id, outcome: { in: RUN_OUTCOMES } } });
      if (!r) {
        const wr = await tx.workflowRun.findFirst({ where: { organizationId: org, id } });
        if (wr) return this.workflowDetail(tx, org, wr);
        const e = await tx.customRequestEffect.findFirst({ where: { organizationId: org, id, status: { in: ['done', 'failed'] } } });
        if (!e) throw new NotFoundException('No such run.');
        const run = this.effectRun(e, await this.effectTypes(tx, org, [e]));
        // The request itself stays private here (its record shows it to those who may read it).
        return { ...run, depth: 0, durationMs: null, steps: e.status === 'done' ? [{ type: e.kind, result: e.result ?? '' }] : [], why: [{ text: 'The request it belongs to was approved.' }], retry: e.status === 'failed' && REPEAT_SAFE[e.kind as EffectKind] === true };
      }
      const rule = await tx.rule.findFirst({ where: { organizationId: org, id: r.ruleId }, select: { name: true, recordType: true, scopeId: true } });
      const h = this.handlerOf(r.recordType);
      const label = (await this.labels(tx, org, [r])).get(`${r.recordType}|${r.recordId}`) ?? null;
      const fields = h ? await h.fields(tx, org, rule?.scopeId ?? null) : [];
      return {
        id: r.id,
        ruleId: r.ruleId,
        workflow: rule?.name ?? 'A retired automation',
        version: `v${r.ruleVersion}`,
        status: runStatus(r.outcome),
        started: r.at.toISOString(),
        trigger: r.trigger,
        depth: r.depth,
        durationMs: r.durationMs,
        record: label,
        error: r.error,
        steps: (Array.isArray(r.actions) ? (r.actions as unknown as { type: string; result: string }[]) : []).map((a) => ({ type: a.type, result: a.result })),
        why: explain(Array.isArray(r.trace) ? (r.trace as unknown as TraceRow[]) : [], fields, { hideActual: label == null }),
      };
    });
  }

  /** A multi-step workflow run as a run-log row; a private record is not shown (it ran, the record stays private). */
  private workflowRun(r: WfRunRow, names: Map<string, string>, labels: Map<string, string | null>) {
    return {
      id: r.id,
      ruleId: null,
      workflow: names.get(r.workflowId) ?? 'A deleted workflow',
      version: `v${r.version}`,
      status: wfRunStatus(r.status),
      started: r.startedAt.toISOString(),
      trigger: r.trigger,
      record: labels.get(`${r.recordType}|${r.recordId}`) ?? null,
      error: r.error,
    };
  }

  /** One workflow run: each step in order with what it did, and why each condition went the way it did. */
  private async workflowDetail(tx: Tx, org: string, r: WfRunRow) {
    const wf = await tx.workflow.findFirst({ where: { organizationId: org, id: r.workflowId }, select: { name: true, scopeId: true } });
    const label = (await this.labels(tx, org, [r])).get(`${r.recordType}|${r.recordId}`) ?? null;
    const h = this.handlerOf(r.recordType);
    const fields = h ? await h.fields(tx, org, wf?.scopeId ?? null) : [];
    const steps = await tx.workflowRunStep.findMany({ where: { organizationId: org, runId: r.id }, orderBy: [{ startedAt: 'asc' }, { attempt: 'asc' }] });
    const v = await tx.workflowVersion.findFirst({ where: { organizationId: org, workflowId: r.workflowId, version: r.version }, select: { definition: true } });
    const defSteps = ((v?.definition as { steps?: { id: string; kind: string; title?: string; action?: { type: string } }[] } | null)?.steps ?? []);
    // Part 4 (3063): Retry for a failed run whose failed step is safe to repeat and has attempts left (Jobs & errors).
    const lastFailed = [...steps].reverse().find((s) => s.status === 'failed');
    const def = lastFailed ? defSteps.find((d) => d.id === lastFailed.stepId) : undefined;
    const safe = def ? def.kind !== 'action' || (def.action?.type !== 'webhook' && Boolean(h?.repeatSafe?.includes(def.action?.type ?? ''))) : false;
    const retry = r.status === 'failed' && Boolean(lastFailed) && safe && (lastFailed?.attempt ?? 3) < 3;
    const nameOf = (id: string) => {
      const d = defSteps.find((s) => s.id === id);
      return d ? (d.title || (d.kind === 'action' ? d.action?.type ?? 'action' : d.kind)) : id;
    };
    return {
      ...this.workflowRun(r, new Map(wf ? [[r.workflowId, wf.name]] : []), new Map([[`${r.recordType}|${r.recordId}`, label]])),
      depth: r.depth,
      durationMs: r.finishedAt ? r.finishedAt.getTime() - r.startedAt.getTime() : null,
      steps: steps.map((s) => ({ type: nameOf(s.stepId), status: (['failed', 'waiting', 'skipped'].includes(s.status) ? s.status : 'done') as 'done' | 'failed' | 'waiting' | 'skipped', result: s.status === 'failed' ? (s.error ?? 'It failed.') : s.status === 'waiting' ? (s.result ?? 'Waiting') : (s.result ?? s.status) })),
      why: explain(steps.flatMap((s) => (Array.isArray(s.trace) ? (s.trace as unknown as TraceRow[]) : [])), fields, { hideActual: label == null }),
      retry,
      retryKind: 'workflow' as const,
    };
  }

  /** The request type names of effect runs (the version the request was made with). */
  private async effectTypes(tx: Tx, org: string, effects: EffectRow[]) {
    const reqs = await tx.customRequest.findMany({ where: { organizationId: org, id: { in: [...new Set(effects.map((e) => e.requestId))] } }, select: { id: true, typeId: true } });
    const types = new Map((await tx.requestType.findMany({ where: { organizationId: org, id: { in: [...new Set(reqs.map((r) => r.typeId))] } }, select: { id: true, name: true } })).map((t) => [t.id, t.name]));
    return new Map(reqs.map((r) => [r.id, types.get(r.typeId) ?? 'A company request']));
  }

  private effectRun(e: EffectRow, typeNames: Map<string, string>) {
    return {
      id: e.id,
      ruleId: null,
      workflow: `${typeNames.get(e.requestId) ?? 'A company request'}: ${EFFECT_LABEL[e.kind as EffectKind] ?? e.kind}`,
      version: `v${e.version}`,
      status: (e.status === 'done' ? 'Done' : 'Failed') as RunStatus,
      started: e.updatedAt.toISOString(),
      trigger: 'request_approved',
      record: null,
      error: e.error,
    };
  }

  /** Pauses every active automation of the company (each pause audited, as one by one). Returns how many. */
  pauseAll(ctx: TenantContext, userId: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const active = await tx.rule.findMany({ where: { organizationId: c.organizationId, kind: 'automation', status: 'active' }, take: 500 });
      let paused = 0;
      for (const r of active) {
        const h = this.handlerOf(r.recordType);
        if (!h) continue;
        await this.engine.setStatus(tx, c, userId, h, r.id, r.version, 'paused');
        paused++;
      }
      return { paused };
    });
  }
}
