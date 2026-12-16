import { Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { randomUUID } from 'crypto';
import Redis from 'ioredis';
import { AuditService, TenantPrismaService } from '@exam-platform/shared';
import { REDIS_CONNECTION, bullOpts, logBullErrors } from '../jobs/redis-connection';
import { NotificationsService } from '../notifications/notifications.service';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { AutomationService, COMPANY_RUNS_PER_MINUTE, MAX_DEPTH, withChain, type Chain, type RecordTypeHandler, type Trigger } from '../rules-engine/automation.service';
import { evaluate } from '../rules-engine/conditions';
import { ApprovalsEngine, type Notice, type Outcome } from '../workflow/approvals-engine.service';
import { workflowPolicyKey } from '../workflow/approval-policies';
import type { Prisma } from '@prisma/client';
import type { Definition, Step } from './definition';
import { OPEN_RUN, WorkflowLedger, type StartedBy } from './ledger';

// Workflow runner part 2 (3062, 3071; workflow-runner-design.md §3-§6): runs move one step at a time.
//  - Starting: the business events of the outbox (the runner's own marker, workflow_at) and the time triggers (every 5
//    minutes) start a run of each switched-on workflow whose trigger matches, at most one open run per workflow and
//    record, within the company's starts per minute and the chain depth shared with the automations.
//  - Moving: each move is a workflow_moves row written in the transaction of the step before it; a relay claims due
//    moves (SKIP LOCKED) and adds one queue job per move. The job runs the step through the ledger (the step's row and
//    its idempotency key, the moves and deadline limits) in the company's own transaction, with the next move written
//    in the same transaction: a move delivered twice, or taken by two workers at once, runs once.
//  - Conditions are evaluated on the record's allow-listed fields (the trace keeps no values of a private record);
//    actions are the module's own (as automations), audited, in the same chain as automations; a wait parks the run
//    until its time (a sweep every minute resumes it).
//  - A failure rolls the step back and stops the run with the reason (no Retry yet); the workflow's owners are told.
//  - Part 3: an approval step submits a request through the approvals engine ('workflow.<id>', routed by that workflow's
//    approval policy; nobody to approve refuses the step); the decision resumes the run in the decision's own
//    transaction (approved: next, not approved: the rejected step), once. A wait for an event resumes on the first
//    matching event of the record, once; its time-out (and an approval's expiry) takes the time-out / rejected step.
// Webhook steps are not run yet: a workflow with them cannot be switched on.

export const RUNNER_QUEUE = 'workflow-runner';
const RUNNER_JOBS = 'workflow-runner-jobs';
const RETENTION_DAYS = 30;
const HOUR = 3_600_000;
const sysCtx = (org: string): CompanyContext => ({ organizationId: org, isSuperAdmin: false, userId: null, role: null, supportSessionId: null });
/** What a wait for an event listens for: the record type, the record and the trigger. */
const eventKey = (recordType: string, recordId: string, trigger: string) => `${recordType}:${recordId}:${trigger}`.slice(0, 120);
/** Postgres deadlock (40P01) or serialization failure (40001), through Prisma or raw. */
const transient = (e: unknown) => /40P01|40001|deadlock detected|could not serialize/i.test(`${(e as { code?: string })?.code ?? ''} ${(e as Error)?.message ?? ''} ${JSON.stringify((e as { meta?: unknown })?.meta ?? '')}`);
/** Part 4: retries per run (the retry budget) and the waits before each; a step has at most 4 attempts (0 to 3). */
const RETRIES = 3;
const BACKOFF_MS = [60_000, 10 * 60_000, 60 * 60_000];
export const MAX_ATTEMPT = 3;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The step a move leads to next (null: the run is done). */
type Next = { next: string | null } | { wait: true } | { end: 'done' | 'stopped' };

@Injectable()
export class WorkflowRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowRunner.name);
  private readonly queue: Queue;
  private readonly jobs: Queue;
  private workers: Worker[] = [];

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: AutomationService,
    private readonly ledger: WorkflowLedger,
    private readonly notifications: NotificationsService,
    private readonly approvals: ApprovalsEngine,
    @Inject(REDIS_CONNECTION) private readonly connection: Redis,
  ) {
    this.queue = logBullErrors(new Queue(RUNNER_QUEUE, bullOpts(connection)), RUNNER_QUEUE);
    this.jobs = logBullErrors(new Queue(RUNNER_JOBS, bullOpts(connection)), RUNNER_JOBS);
  }

  async onModuleInit() {
    // Part 3: every workflow's approval steps route as 'workflow.<id>' through one handler.
    this.approvals.register({
      key: 'workflow.*',
      label: 'Workflow approval',
      risk: 'normal',
      autoActions: false,
      distinctSteps: true,
      // Never out of the app: the title may name a record the approver's chat or phone should not show.
      cardPreview: async () => 'neutral',
      requesterLink: () => '/yx/me/requests',
      onDecided: (tx, req, outcome) => this.decided(tx, req, outcome),
    });
    this.workers = [
      logBullErrors(new Worker(RUNNER_QUEUE, (job) => this.runMove(job.data.org as string, job.data.moveId as string), { ...bullOpts(this.connection), concurrency: 4 }), RUNNER_QUEUE),
      logBullErrors(
        new Worker(
          RUNNER_JOBS,
          async (job) => {
            const n = job.name === 'relay' ? await this.relay() : job.name === 'dispatch' ? await this.dispatch() : job.name === 'timers' ? await this.timers() : job.name === 'time' ? await this.timeTriggers() : await this.retention();
            if (n) this.logger.log(`${job.name}: ${n}`);
          },
          bullOpts(this.connection),
        ),
        RUNNER_JOBS,
      ),
    ];
    await this.jobs.upsertJobScheduler('workflow-relay', { every: 2_000 }, { name: 'relay', data: {} });
    await this.jobs.upsertJobScheduler('workflow-dispatch', { every: 5_000 }, { name: 'dispatch', data: {} });
    await this.jobs.upsertJobScheduler('workflow-timers', { every: 60_000 }, { name: 'timers', data: {} });
    await this.jobs.upsertJobScheduler('workflow-time', { every: 5 * 60_000 }, { name: 'time', data: {} });
    await this.jobs.upsertJobScheduler('workflow-retention', { pattern: '30 2 * * *', tz: 'Asia/Kolkata' }, { name: 'retention', data: {} });
  }

  async onModuleDestroy() {
    for (const w of this.workers) await w.close();
    await this.queue.close();
    await this.jobs.close();
  }

  private inCompany<T>(org: string, fn: (tx: Tx) => Promise<T>) {
    return this.tenantPrisma.forTenant(sysCtx(org), fn);
  }

  private handler(key: string): RecordTypeHandler | null {
    try {
      return this.engine.handler(key);
    } catch {
      return null;
    }
  }

  // ------------------------------------------------------------------------------------------ starting

  /**
   * Starts a run of one workflow on one record, in the caller's company transaction, and writes its first move. Not
   * started: no start step, an open run of the same workflow on the record, the chain already ran it or is too deep,
   * or the company started its runs-per-minute (shared with the automations' limit).
   */
  async startIn(tx: Tx, org: string, wf: { id: string; currentVersion: number | null }, recordId: string, trigger: string, chain: Chain, eventId: string | null, startedBy?: StartedBy): Promise<string | null> {
    if (!wf.currentVersion) return null;
    if (chain.fired.includes(`wf:${wf.id}`) || chain.depth >= MAX_DEPTH) return null;
    const v = await tx.workflowVersion.findFirst({ where: { organizationId: org, workflowId: wf.id, version: wf.currentVersion } });
    const def = v?.definition as unknown as Definition | undefined;
    if (!def?.start) return null;
    if (await tx.workflowRun.findFirst({ where: { organizationId: org, workflowId: wf.id, recordId, status: { in: [...OPEN_RUN] } }, select: { id: true } })) return null;
    if ((await tx.workflowRun.count({ where: { organizationId: org, startedAt: { gte: new Date(Date.now() - 60_000) } } })) >= COMPANY_RUNS_PER_MINUTE) {
      this.logger.warn(`workflow ${wf.id}: the company started ${COMPANY_RUNS_PER_MINUTE} runs in the last minute; not started on ${recordId}`);
      return null;
    }
    const run = await this.ledger.start(tx, org, { workflowId: wf.id, recordId, trigger, eventId, chainId: chain.id, depth: chain.depth, startedBy });
    await tx.workflowMove.create({ data: { organizationId: org, runId: run.id, stepId: def.start } });
    return run.id;
  }

  /** The switched-on workflows of a record type and scope whose trigger is this one (with its fields filter). */
  private async matching(tx: Tx, org: string, h: RecordTypeHandler, scopeId: string | null, trigger: string, changed: string[]) {
    const wfs = await tx.workflow.findMany({ where: { organizationId: org, recordType: h.key, status: 'active', scopeId } });
    if (!wfs.length) return [];
    const vs = await tx.workflowVersion.findMany({ where: { organizationId: org, OR: wfs.map((w) => ({ workflowId: w.id, version: w.currentVersion ?? 0 })) } });
    return wfs.filter((w) => {
      const t = (vs.find((v) => v.workflowId === w.id)?.definition as unknown as Definition | undefined)?.trigger as Trigger | null | undefined;
      return t?.type === trigger && (!t.fields?.length || t.fields.some((f) => changed.includes(f)));
    });
  }

  /** Job every 5 seconds: business events from the outbox, each once for the runner (its own marker). */
  async dispatch(): Promise<number> {
    const events = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ id: string; organization_id: string; event_type: string; payload: Record<string, unknown> }[]>`
        UPDATE event_outbox SET workflow_at = now()
        WHERE id IN (SELECT id FROM event_outbox WHERE workflow_at IS NULL ORDER BY occurred_at LIMIT 200 FOR UPDATE SKIP LOCKED)
        RETURNING id, organization_id, event_type, payload`,
    );
    let n = 0;
    for (const ev of events) {
      for (const h of this.engine.recordTypes()) {
        const hit = h.fromEvent(ev.event_type, ev.payload ?? {});
        if (!hit) continue;
        const raw = isObj(ev.payload?._chain) ? (ev.payload._chain as Partial<Chain>) : null;
        const chain: Chain = raw && typeof raw.id === 'string' && Number.isInteger(raw.depth) && Array.isArray(raw.fired) ? { id: raw.id, depth: raw.depth as number, fired: raw.fired.filter((x): x is string => typeof x === 'string') } : { id: randomUUID(), depth: 0, fired: [] };
        n += await this.eventArrived(ev.organization_id, eventKey(h.key, hit.recordId, hit.trigger));
        n += await this.startFor(ev.organization_id, h, hit.recordId, hit.trigger, hit.changed ?? [], chain, ev.id);
      }
    }
    return n;
  }

  /** Starts every matching workflow on one record (each in its own transaction: one refusal never stops the others). */
  async startFor(org: string, h: RecordTypeHandler, recordId: string, trigger: string, changed: string[], chain: Chain, eventId: string | null): Promise<number> {
    let n = 0;
    try {
      const wfs = await this.inCompany(org, async (tx) => {
        await h.system(tx);
        const loaded = await h.load(tx, org, recordId);
        return loaded ? this.matching(tx, org, h, loaded.scopeId, trigger, changed) : [];
      });
      for (const wf of wfs) {
        try {
          const started = await this.inCompany(org, async (tx) => {
            await h.system(tx);
            return this.startIn(tx, org, wf, recordId, trigger, chain, eventId);
          });
          if (started) n++;
        } catch (e) {
          this.logger.warn(`workflow ${wf.id} on ${recordId}: ${(e as Error).message}`);
          await this.tellOwners(org, wf.id, null, `It could not start: ${(e as Error).message}`);
        }
      }
    } catch (e) {
      this.logger.warn(`workflows for ${h.key} ${recordId}: ${(e as Error).message}`);
    }
    return n;
  }

  /** Job every 5 minutes: time triggers ("no change for 24 hours"), once per record per change. */
  async timeTriggers(now = new Date()): Promise<number> {
    const wfs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.workflow.findMany({ where: { status: 'active' }, select: { id: true, organizationId: true, recordType: true, scopeId: true, currentVersion: true } }));
    let n = 0;
    for (const w of wfs) {
      const h = this.handler(w.recordType);
      if (!h) continue;
      try {
        n += await this.inCompany(w.organizationId, async (tx) => {
          await h.system(tx);
          const v = await tx.workflowVersion.findFirst({ where: { organizationId: w.organizationId, workflowId: w.id, version: w.currentVersion ?? 0 } });
          const t = (v?.definition as unknown as Definition | undefined)?.trigger;
          if (!t || !h.triggers.find((d) => d.key === t.type)?.time) return 0;
          let started = 0;
          for (const c of (await h.timeCandidates(tx, w.organizationId, w.scopeId, t, now)).slice(0, 100)) {
            if (await tx.workflowRun.findFirst({ where: { organizationId: w.organizationId, workflowId: w.id, recordId: c.id, startedAt: { gte: c.since } }, select: { id: true } })) continue;
            if (await this.startIn(tx, w.organizationId, w, c.id, t.type, { id: randomUUID(), depth: 0, fired: [] }, null)) started++;
          }
          return started;
        });
      } catch (e) {
        this.logger.warn(`time workflow ${w.id}: ${(e as Error).message}`);
      }
    }
    return n;
  }

  // ------------------------------------------------------------------------------------------ moving

  /** Job every 2 seconds: hands due moves to the queue (one job per move); a claim left for 5 minutes is handed again. */
  async relay(): Promise<number> {
    const moves = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ id: string; organization_id: string }[]>`
        UPDATE workflow_moves SET status = 'claimed', claimed_at = now()
        WHERE id IN (SELECT id FROM workflow_moves WHERE (status = 'pending' AND due_at <= now()) OR (status = 'claimed' AND claimed_at < now() - interval '5 minutes') ORDER BY due_at LIMIT 200 FOR UPDATE SKIP LOCKED)
        RETURNING id, organization_id`,
    );
    for (const m of moves) await this.queue.add('move', { org: m.organization_id, moveId: m.id }, { jobId: m.id, attempts: 3, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: true, removeOnFail: 100 });
    return moves.length;
  }

  /**
   * One move: under the ledger's rules (the step's key, 50 moves, the deadline), runs the step and writes the next move
   * in the same company transaction. A second delivery of the same move finds its step done and only closes the move.
   */
  async runMove(org: string, moveId: string): Promise<void> {
    let failed: { runId: string; workflowId: string; stepId: string; attempt: number; why: string } | null = null;
    let stopped: { runId: string; workflowId: string } | null = null;
    let ctxRun: { runId: string; workflowId: string; stepId: string; attempt: number } | null = null;
    const notices: Notice[] = [];
    try {
      await this.inCompany(org, async (tx) => {
        const move = await tx.workflowMove.findFirst({ where: { organizationId: org, id: moveId } });
        if (!move || move.status === 'done') return;
        const done = () => tx.workflowMove.update({ where: { id: move.id }, data: { status: 'done', doneAt: new Date() } });
        const run = await tx.workflowRun.findFirst({ where: { organizationId: org, id: move.runId } });
        const wf = run ? await tx.workflow.findFirst({ where: { organizationId: org, id: run.workflowId } }) : null;
        if (!run || !wf) return void (await done());
        ctxRun = { runId: run.id, workflowId: wf.id, stepId: move.stepId, attempt: move.attempt };
        // Paused: the move waits (parked) until the workflow is switched on again.
        if (wf.status === 'paused' || run.status === 'paused') {
          await tx.workflowRun.updateMany({ where: { id: run.id, status: { in: ['queued', 'running', 'retry_wait'] } }, data: { status: 'paused' } });
          await tx.workflowMove.update({ where: { id: move.id }, data: { status: 'parked' } });
          return;
        }
        const h = this.handler(run.recordType);
        if (!h) throw new Error('The module of this workflow is not available.');
        await h.system(tx);
        const begin = await this.ledger.beginStep(tx, org, run.id, move.stepId, move.attempt);
        if (!begin.ok) {
          if (begin.why === 'stopped') stopped = { runId: run.id, workflowId: wf.id };
          return void (await done());
        }
        const v = await tx.workflowVersion.findFirstOrThrow({ where: { organizationId: org, workflowId: wf.id, version: run.version } });
        const def = v.definition as unknown as Definition;
        const step = def.steps.find((s) => s.id === move.stepId);
        if (!step) throw new Error(`The step "${move.stepId}" is not in version ${run.version}.`);
        const loaded = await h.load(tx, org, run.recordId);
        if (!loaded) {
          await this.ledger.finishStep(tx, org, begin.stepRowId, { status: 'skipped', result: 'The record is gone' });
          await this.ledger.finishRun(tx, org, run.id, 'cancelled', 'The record was deleted or closed.');
          return void (await done());
        }
        const out = await this.runStep(tx, org, h, wf, run, step, loaded, begin.stepRowId, notices);
        if ('wait' in out) return void (await done());
        if ('end' in out) {
          if (out.end === 'done') await this.ledger.finishRun(tx, org, run.id, 'done');
          else await this.ledger.stop(tx, org, run.id, 'The workflow ended here (stopped).');
          return void (await done());
        }
        if (out.next) await tx.workflowMove.createMany({ data: [{ organizationId: org, runId: run.id, stepId: out.next }], skipDuplicates: true });
        else await this.ledger.finishRun(tx, org, run.id, 'done');
        await done();
      });
    } catch (e) {
      const why = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      const at = ctxRun as { runId: string; workflowId: string; stepId: string; attempt: number } | null;
      if (!at) throw e; // nothing known yet (the database away): the queue retries the same move
      // Two transactions crossed (a deadlock, a serialization failure): nothing was kept; the queue retries the same
      // move (its key makes that safe). Never a failed run for it.
      if (transient(e)) throw e;
      // The step rolled back; keep its failure under the same key (so a redelivery does nothing). Part 4 (3063): a step
      // safe to repeat is retried with backoff while the run has retries left (a new attempt, a new key); else the run stops.
      const retried = await this.inCompany(org, async (tx) => {
        // Two workers failed the same move together: only the one that closes the move counts it (the budget is spent once).
        const closed = await tx.workflowMove.updateMany({ where: { organizationId: org, id: moveId, status: { not: 'done' } }, data: { status: 'done', doneAt: new Date() } });
        if (closed.count === 0) return null;
        await tx.$executeRaw`INSERT INTO workflow_run_steps (organization_id, run_id, step_id, attempt, status, idempotency_key, error, finished_at) VALUES (${org}::uuid, ${at.runId}::uuid, ${at.stepId}, ${at.attempt}, 'failed', ${`${at.runId}:${at.stepId}:${at.attempt}`}, ${why}, now()) ON CONFLICT (organization_id, idempotency_key) DO UPDATE SET status = 'failed', error = EXCLUDED.error, finished_at = now()`;
        const run = await tx.workflowRun.findFirst({ where: { organizationId: org, id: at.runId } });
        const safe = run ? await this.repeatSafe(tx, org, run, at.stepId) : false;
        if (run && safe && run.retriesLeft > 0 && at.attempt < MAX_ATTEMPT) {
          const wait = BACKOFF_MS[RETRIES - run.retriesLeft] ?? BACKOFF_MS[BACKOFF_MS.length - 1];
          const at2 = new Date(Date.now() + wait);
          await tx.workflowRun.update({ where: { id: run.id }, data: { status: 'retry_wait', retriesLeft: { decrement: 1 }, nextRetryAt: at2, error: why } });
          await tx.workflowMove.createMany({ data: [{ organizationId: org, runId: run.id, stepId: at.stepId, attempt: at.attempt + 1, dueAt: at2 }], skipDuplicates: true });
          await AuditService.recordIn(tx, sysCtx(org), { actorUserId: null, action: 'workflow.step_retry_scheduled', entityType: 'workflow', entityId: at.workflowId, metadata: { runId: at.runId, stepId: at.stepId, attempt: at.attempt + 1, at: at2.toISOString() } });
          return true;
        }
        await this.ledger.finishRun(tx, org, at.runId, 'failed', why);
        await AuditService.recordIn(tx, sysCtx(org), { actorUserId: null, action: 'workflow.run_failed', entityType: 'workflow', entityId: at.workflowId, metadata: { runId: at.runId, stepId: at.stepId, attempt: at.attempt } });
        return false;
      });
      if (retried === false) failed = { ...at, why };
    }
    if (!failed && notices.length) await this.approvals.send(sysCtx(org), notices);
    const f = failed as { runId: string; workflowId: string; why: string } | null;
    if (f) await this.tellOwners(org, f.workflowId, f.runId, `A run failed: ${f.why.slice(0, 200)}`);
    const s = stopped as { runId: string; workflowId: string } | null;
    if (s) await this.tellOwners(org, s.workflowId, s.runId, 'A run reached a limit and was stopped.');
  }

  /**
   * Part 4 (3063): whether a step is safe to run again. Conditions, waits, waits for events and ends change nothing; an
   * approval step's request is written in the step's own transaction (a failure leaves none); an action only when its
   * module lists it as repeat-safe (opt-in). A webhook step is never.
   */
  async repeatSafe(tx: Tx, org: string, run: { workflowId: string; version: number; recordType: string }, stepId: string): Promise<boolean> {
    const step = await this.stepOf(tx, org, run, stepId);
    if (!step) return false;
    if (step.kind !== 'action') return true;
    if (step.action.type === 'webhook') return false;
    return Boolean(this.handler(run.recordType)?.repeatSafe?.includes(step.action.type));
  }

  /** Runs one step and says where the run goes next. Throws to fail the step (the caller rolls it back). */
  private async runStep(tx: Tx, org: string, h: RecordTypeHandler, wf: { id: string; name: string; scopeId: string | null }, run: { id: string; recordId: string; chainId: string; depth: number; trigger: string; context?: unknown }, step: Step, loaded: { values: Record<string, unknown>; hide?: boolean; label?: string }, stepRowId: string, notices: Notice[]): Promise<Next> {
    switch (step.kind) {
      case 'condition': {
        const fields = await h.fields(tx, org, wf.scopeId);
        const e = evaluate(step.when, loaded.values as never, fields, { hideActual: loaded.hide });
        await this.ledger.finishStep(tx, org, stepRowId, { status: 'done', result: e.pass ? 'Yes' : 'No', trace: e.trace });
        return { next: e.pass ? step.then : step.else };
      }
      case 'action': {
        if (step.action.type === 'webhook') {
          // Answer 3332: the engine's signed delivery. A run a person started with a custom button sends only the fields
          // they could see when they pressed it (kept on the run); the record type's own body is ids and plain fields.
          // shortcut: queued inside the move's transaction (a rollback after this line still sends), move it after the
          // commit with the notices if a step after a webhook ever fails in the same move.
          const fields = (run.context as { fields?: Record<string, unknown> } | null | undefined)?.fields;
          const body = { event: `${h.key}.${run.trigger}`, workflow: { id: wf.id, name: wf.name }, ...h.webhookBody(loaded as never, run.recordId), ...(fields ? { fields } : {}) };
          await this.engine.queueWorkflowHook(org, { stepRowId, webhookId: step.action.webhookId as string, body });
          await this.ledger.finishStep(tx, org, stepRowId, { status: 'done', result: 'Queued' });
          await AuditService.recordIn(tx, sysCtx(org), { actorUserId: null, action: 'workflow.step_done', entityType: 'workflow', entityId: wf.id, metadata: { runId: run.id, stepId: step.id, action: 'webhook', recordType: h.key } });
          return { next: step.next };
        }
        // The module's events from this action carry the chain on (loop protection with the automations).
        withChain(tx, { id: run.chainId, depth: run.depth + 1, fired: [`wf:${wf.id}`] });
        const result = await h.execute(tx, org, run.recordId, step.action, { id: wf.id, name: wf.name });
        await this.ledger.finishStep(tx, org, stepRowId, { status: 'done', result });
        await AuditService.recordIn(tx, sysCtx(org), { actorUserId: null, action: 'workflow.step_done', entityType: 'workflow', entityId: wf.id, metadata: { runId: run.id, stepId: step.id, action: step.action.type, recordType: h.key, recordId: run.recordId } });
        return { next: step.next };
      }
      case 'wait': {
        let hours: number;
        if ('hours' in step.for) hours = step.for.hours;
        else {
          const raw = loaded.values[step.for.until];
          const at = typeof raw === 'string' || raw instanceof Date ? new Date(raw as string) : null;
          if (!at || Number.isNaN(at.getTime())) throw new Error(`The record has no date in "${step.for.until}" to wait for.`);
          hours = Math.max(1, Math.ceil((at.getTime() - Date.now()) / HOUR));
        }
        await this.ledger.openWait(tx, org, run.id, step.id, { kind: 'timer', hours });
        await this.ledger.finishStep(tx, org, stepRowId, { status: 'waiting', result: `Waiting ${hours} ${hours === 1 ? 'hour' : 'hours'}` });
        return { wait: true };
      }
      case 'end':
        await this.ledger.finishStep(tx, org, stepRowId, { status: 'done', result: step.outcome === 'done' ? 'Done' : 'Stopped here' });
        return { end: step.outcome };
      case 'wait_for': {
        await this.ledger.openWait(tx, org, run.id, step.id, { kind: 'event', eventKey: eventKey(h.key, run.recordId, step.event), hours: step.within });
        const what = h.triggers.find((t) => t.key === step.event)?.label ?? step.event;
        await this.ledger.finishStep(tx, org, stepRowId, { status: 'waiting', result: `Waiting for: ${what} (up to ${step.within} hours)` });
        return { wait: true };
      }
      case 'approval': {
        // The approver sees the step, the workflow and the record's name, never a private record's (P02).
        const label = loaded.hide ? 'A private record' : (loaded.label ?? 'A record');
        const person = h.personOf ? await h.personOf(tx, org, run.recordId) : null;
        const requester = person ? ((await tx.employee.findFirst({ where: { organizationId: org, personId: person }, select: { userId: true } }))?.userId ?? null) : null;
        // No fallback approvers: a step nobody can approve is refused (NO_APPROVER) and the run fails with the reason.
        const sub = await this.approvals.submit(tx, sysCtx(org), {
          type: workflowPolicyKey(wf.id),
          subjectType: 'workflow_run',
          subjectId: run.id,
          title: `${step.title}: ${label}`.slice(0, 200),
          summary: [
            { label: 'Workflow', value: wf.name },
            { label: 'Record', value: label },
          ],
          subjectPersonId: person,
          requesterUserId: requester,
          raisedByUserId: null,
          steps: [],
          payload: {},
          payloadFields: [],
          fallbackUserIds: [],
          alwaysRoute: true,
        });
        notices.push(...sub.notices);
        if (sub.status !== 'pending') {
          // Decided at once (every step skipped): no wait.
          const ok = sub.status === 'approved';
          await this.ledger.finishStep(tx, org, stepRowId, { status: 'done', result: ok ? 'Approved' : 'Not approved' });
          return ok ? { next: step.next } : step.rejected ? { next: step.rejected } : { end: 'stopped' };
        }
        await this.ledger.openWait(tx, org, run.id, step.id, { kind: 'approval', wfRequestId: sub.id, hours: step.expiresDays ? step.expiresDays * 24 : null });
        await this.ledger.finishStep(tx, org, stepRowId, { status: 'waiting', result: 'Waiting for approval' });
        return { wait: true };
      }
    }
  }

  /**
   * After a wait (a timer, an event, a decision, a time-out): the waiting step is done with its result and the run goes
   * on at `next` (parked while the workflow is paused), or ends: done, or stopped with the reason.
   */
  private async continueAfter(tx: Tx, org: string, run: { id: string; workflowId: string }, stepId: string, result: string, next: string | null, endWhy: string | null) {
    await tx.workflowRunStep.updateMany({ where: { organizationId: org, runId: run.id, stepId, status: 'waiting' }, data: { status: 'done', result: result.slice(0, 300), finishedAt: new Date() } });
    if (!next) {
      if (endWhy) await this.ledger.stop(tx, org, run.id, endWhy);
      else await this.ledger.finishRun(tx, org, run.id, 'done');
      return;
    }
    const wf = await tx.workflow.findFirstOrThrow({ where: { organizationId: org, id: run.workflowId }, select: { status: true } });
    const paused = wf.status === 'paused';
    await tx.workflowRun.update({ where: { id: run.id }, data: { status: paused ? 'paused' : 'running' } });
    await tx.workflowMove.createMany({ data: [{ organizationId: org, runId: run.id, stepId: next, status: paused ? 'parked' : 'pending' }], skipDuplicates: true });
  }

  /** The waiting step of a run, from the version the run started with. */
  private async stepOf(tx: Tx, org: string, run: { workflowId: string; version: number }, stepId: string): Promise<Step | undefined> {
    const v = await tx.workflowVersion.findFirstOrThrow({ where: { organizationId: org, workflowId: run.workflowId, version: run.version } });
    return (v.definition as unknown as Definition).steps.find((s) => s.id === stepId);
  }

  /** Takes an open wait once (a conditional update); returns it with its run while the run is still waiting. */
  private async take(tx: Tx, org: string, waitId: string, to: 'resumed' | 'timed_out') {
    const took = await tx.workflowWait.updateMany({ where: { organizationId: org, id: waitId, status: 'open' }, data: { status: to } });
    if (!took.count) return null;
    const wait = await tx.workflowWait.findFirstOrThrow({ where: { organizationId: org, id: waitId } });
    const run = await tx.workflowRun.findFirst({ where: { organizationId: org, id: wait.runId } });
    return run && (run.status === 'waiting' || run.status === 'paused') ? { wait, run } : null;
  }

  /**
   * Part 3: the approvals engine's decision on a workflow approval, in the decision's own transaction (the engine calls
   * this once per decision). Approved: the step's next; not approved: its rejected step, or the run stops.
   */
  async decided(tx: Tx, req: Prisma.WfRequestGetPayload<object>, outcome: Outcome) {
    if (req.subjectType !== 'workflow_run') return;
    const org = req.organizationId;
    const wait = await tx.workflowWait.findFirst({ where: { organizationId: org, wfRequestId: req.id, status: 'open' }, select: { id: true } });
    if (!wait) return; // decided at once inside the step itself, or the run was cancelled
    const got = await this.take(tx, org, wait.id, 'resumed');
    if (!got) return;
    const step = await this.stepOf(tx, org, got.run, got.wait.stepId);
    if (!step || step.kind !== 'approval') return;
    const ok = outcome === 'approved';
    await this.continueAfter(tx, org, got.run, step.id, ok ? 'Approved' : 'Not approved', ok ? step.next : step.rejected, ok ? null : 'Not approved.');
    await AuditService.recordIn(tx, sysCtx(org), { actorUserId: null, action: 'workflow.approval_decided', entityType: 'workflow', entityId: got.run.workflowId, metadata: { runId: got.run.id, stepId: step.id, wfRequestId: req.id, outcome } });
  }

  /** Part 3: an event of a record resumes the runs waiting for it (each once). */
  async eventArrived(org: string, key: string): Promise<number> {
    let n = 0;
    const waits = await this.inCompany(org, (tx) => tx.workflowWait.findMany({ where: { organizationId: org, kind: 'event', status: 'open', eventKey: key }, select: { id: true }, take: 100 }));
    for (const w of waits) {
      const ok = await this.inCompany(org, async (tx) => {
        const got = await this.take(tx, org, w.id, 'resumed');
        if (!got) return false;
        const step = await this.stepOf(tx, org, got.run, got.wait.stepId);
        await this.continueAfter(tx, org, got.run, got.wait.stepId, 'The event came', step && step.kind === 'wait_for' ? step.next : null, null);
        return true;
      });
      if (ok) n++;
    }
    return n;
  }

  /**
   * Job every minute: due waits. A timer resumes at the step after it; a wait for an event that did not come takes its
   * time-out step (or the run stops); an approval not decided in time is withdrawn and takes the rejected step (or the
   * run stops). Waiting runs past their deadline stop (an approval they started is withdrawn).
   */
  async timers(now = new Date()): Promise<number> {
    const due = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.workflowWait.findMany({ where: { status: 'open', resumeAt: { lte: now } }, orderBy: { resumeAt: 'asc' }, take: 200, select: { id: true, organizationId: true } }));
    let n = 0;
    for (const w of due) {
      const notices: Notice[] = [];
      try {
        if (await this.inCompany(w.organizationId, (tx) => this.resume(tx, w.organizationId, w.id, notices))) n++;
        if (notices.length) await this.approvals.send(sysCtx(w.organizationId), notices);
      } catch (e) {
        this.logger.warn(`workflow wait ${w.id}: ${(e as Error).message}`);
      }
    }
    const late = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.workflowRun.findMany({ where: { status: { in: ['waiting', 'paused'] }, deadlineAt: { lte: now } }, take: 200, select: { id: true, organizationId: true, workflowId: true } }));
    for (const r of late) {
      await this.inCompany(r.organizationId, async (tx) => {
        await this.withdrawOpen(tx, r.organizationId, [r.id], 'The workflow run passed its time limit.');
        await this.ledger.stop(tx, r.organizationId, r.id, 'The run passed its time limit of 90 days.', now);
      });
      await this.tellOwners(r.organizationId, r.workflowId, r.id, 'A run reached a limit and was stopped.');
      n++;
    }
    return n;
  }

  /** Resumes one due wait (once). */
  async resume(tx: Tx, org: string, waitId: string, notices: Notice[] = []): Promise<boolean> {
    const open = await tx.workflowWait.findFirst({ where: { organizationId: org, id: waitId, status: 'open' }, select: { kind: true } });
    if (!open) return false;
    const got = await this.take(tx, org, waitId, open.kind === 'timer' ? 'resumed' : 'timed_out');
    if (!got) return false;
    const step = await this.stepOf(tx, org, got.run, got.wait.stepId);
    if (open.kind === 'timer') await this.continueAfter(tx, org, got.run, got.wait.stepId, 'Waited', step && step.kind === 'wait' ? step.next : null, null);
    else if (open.kind === 'event') {
      const s = step && step.kind === 'wait_for' ? step : null;
      await this.continueAfter(tx, org, got.run, got.wait.stepId, 'Timed out', s?.timeout ?? null, s?.timeout ? null : `The event did not come within ${s?.within ?? '?'} hours.`);
    } else {
      const s = step && step.kind === 'approval' ? step : null;
      if (got.wait.wfRequestId) await this.approvals.withdraw(tx, sysCtx(org), got.wait.wfRequestId, null, 'The workflow approval expired.');
      await this.continueAfter(tx, org, got.run, got.wait.stepId, 'Expired', s?.rejected ?? null, s?.rejected ? null : `Not decided within ${s?.expiresDays ?? '?'} days.`);
      await AuditService.recordIn(tx, sysCtx(org), { actorUserId: null, action: 'workflow.approval_expired', entityType: 'workflow', entityId: got.run.workflowId, metadata: { runId: got.run.id, stepId: got.wait.stepId, wfRequestId: got.wait.wfRequestId } });
    }
    return true;
  }

  /** Withdraws the open approval requests of runs being stopped or cancelled (nobody keeps a task for a dead run). */
  async withdrawOpen(tx: Tx, org: string, runIds: string[], why: string) {
    const waits = await tx.workflowWait.findMany({ where: { organizationId: org, runId: { in: runIds }, status: 'open', kind: 'approval' }, select: { wfRequestId: true } });
    for (const w of waits) if (w.wfRequestId) await this.approvals.withdraw(tx, sysCtx(org), w.wfRequestId, null, why);
  }

  /** Part 4: the company's moves the queue gave up on (after its attempts), for Jobs & errors. */
  async failedMoves(org: string) {
    const jobs = await this.queue.getFailed(0, 500);
    const mine = jobs.filter((j) => j?.data?.org === org);
    const moves = mine.length ? await this.inCompany(org, (tx) => tx.workflowMove.findMany({ where: { organizationId: org, id: { in: mine.map((j) => j.data.moveId as string) } }, select: { id: true, runId: true } })) : [];
    const runOf = new Map(moves.map((m) => [m.id, m.runId]));
    return mine.map((j) => ({ id: String(j.id), runId: runOf.get(j.data.moveId as string) ?? null, attempts: j.attemptsMade, at: j.finishedOn ?? j.timestamp }));
  }

  /** Part 4: hands a move the queue gave up on to the queue again (its step's key keeps it once). Another company's: not found. */
  async retryMoveJob(org: string, jobId: string): Promise<string | null> {
    const j = await this.queue.getJob(jobId);
    if (!j || j.data?.org !== org) throw new NotFoundException('No such job.');
    await j.retry();
    const m = await this.inCompany(org, (tx) => tx.workflowMove.findFirst({ where: { organizationId: org, id: j.data.moveId as string }, select: { runId: true } }));
    return m?.runId ?? null;
  }

  /** Nightly: finished runs are kept 30 days (as automation runs); done moves a day. */
  async retention(now = new Date()): Promise<number> {
    return this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, async (tx) => {
      const runs = await tx.workflowRun.deleteMany({ where: { finishedAt: { lt: new Date(now.getTime() - RETENTION_DAYS * 24 * HOUR) } } });
      const moves = await tx.workflowMove.deleteMany({ where: { status: 'done', doneAt: { lt: new Date(now.getTime() - 24 * HOUR) } } });
      return runs.count + moves.count;
    });
  }

  /** The workflow's owners (who made and last changed it) hear about a failure or a stop, with a link to the run. */
  private async tellOwners(org: string, workflowId: string, runId: string | null, why: string) {
    try {
      const wf = await this.inCompany(org, (tx) => tx.workflow.findFirst({ where: { organizationId: org, id: workflowId }, select: { name: true, createdBy: true, updatedBy: true } }));
      const to = [...new Set([wf?.createdBy, wf?.updatedBy].filter((x): x is string => Boolean(x)))];
      if (!wf || !to.length) return;
      await this.notifications.notifySystem(sysCtx(org), to, 'workflow.run_failed', { entityType: 'workflow', entityId: workflowId, contextText: `${wf.name}: ${why}`.slice(0, 300), linkPath: runId ? `/yx/settings/automations/runs/${runId}` : `/yx/settings/workflows/${workflowId}` }, null);
    } catch (e) {
      this.logger.warn(`workflow notice not sent: ${(e as Error).message}`);
    }
  }
}

