import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import type { Tx } from '../org-structure/org-structure.service';
import { WF_LIMITS } from './definition';

// Workflow runner part 1 (workflow-runner-design.md §2, §4, §5): the run ledger. Every change to a run goes through
// here, inside the caller's company transaction, so the runner (part 2) has one place that keeps the limits and the
// exactly-once rule:
//  - a run starts only on an active workflow's published version, within the chain depth and the open-runs limit, with
//    its deadline (90 days);
//  - a step attempt is a row whose idempotency key (run:step:attempt) is unique per company: a second delivery of the
//    same move finds it and does nothing; a move that rolled back left no row, so its redelivery runs it once;
//  - a run makes at most 50 moves and never runs past its deadline: past either it is stopped, with the reason;
//  - a wait is 1 hour to 30 days, ends before the run's deadline, and a run has one open wait at a time.

export const OPEN_RUN = ['queued', 'running', 'waiting', 'retry_wait', 'paused'] as const;
const MOVABLE = ['queued', 'running', 'retry_wait'];
const HOUR = 3_600_000;

export const stepKey = (runId: string, stepId: string, attempt: number) => `${runId}:${stepId}:${attempt}`;

export type BeginStep =
  | { ok: true; stepRowId: string; key: string; move: number }
  | { ok: false; why: 'already_done' | 'not_running' | 'stopped' };

/** Answer 3332: a run a person started with a custom button: who, and the record's fields they could see then. */
export interface StartedBy {
  userId: string;
  fields: Record<string, unknown>;
}

@Injectable()
export class WorkflowLedger {
  /** A new run on a record, with the workflow's current published version. */
  async start(tx: Tx, org: string, x: { workflowId: string; recordId: string; trigger: string; eventId?: string | null; chainId?: string; depth?: number; now?: Date; startedBy?: StartedBy }) {
    const now = x.now ?? new Date();
    const depth = x.depth ?? 0;
    if (depth > WF_LIMITS.chainDepth) throw new ConflictException(`A workflow chain stops at depth ${WF_LIMITS.chainDepth}.`);
    // Locks the workflow row: two starts at once count each other's runs.
    const [wf] = await tx.$queryRaw<{ status: string; current_version: number | null; record_type: string }[]>`SELECT status, current_version, record_type FROM workflows WHERE organization_id = ${org}::uuid AND id = ${x.workflowId}::uuid FOR UPDATE`;
    if (!wf || wf.status !== 'active' || !wf.current_version) throw new ConflictException('This workflow is not switched on.');
    const open = await tx.workflowRun.count({ where: { organizationId: org, workflowId: x.workflowId, status: { in: [...OPEN_RUN] } } });
    if (open >= WF_LIMITS.openRuns) throw new ConflictException(`This workflow already has ${WF_LIMITS.openRuns} runs open; no new run starts until some finish.`);
    return tx.workflowRun.create({
      data: { organizationId: org, workflowId: x.workflowId, version: wf.current_version, recordType: wf.record_type, recordId: x.recordId, trigger: x.trigger, eventId: x.eventId ?? null, ...(x.startedBy ? { startedByUserId: x.startedBy.userId, context: { fields: x.startedBy.fields } as Prisma.InputJsonValue } : {}), chainId: x.chainId ?? randomUUID(), depth, status: 'queued', startedAt: now, deadlineAt: new Date(now.getTime() + WF_LIMITS.runDays * 24 * HOUR) },
    });
  }

  /** Stops a run with its reason (and cancels its open wait). */
  async stop(tx: Tx, org: string, runId: string, why: string, now = new Date()) {
    await tx.workflowWait.updateMany({ where: { organizationId: org, runId, status: 'open' }, data: { status: 'cancelled' } });
    await tx.workflowRun.updateMany({ where: { organizationId: org, id: runId, status: { in: [...OPEN_RUN] } }, data: { status: 'stopped', error: why.slice(0, 500), finishedAt: now } });
  }

  /**
   * Begins one attempt of one step: under the run's lock, checks the run may move (still running, under 50 moves,
   * before its deadline), then writes the step row with its idempotency key. If that key exists, the move already
   * happened and nothing is done.
   */
  async beginStep(tx: Tx, org: string, runId: string, stepId: string, attempt = 0, now = new Date()): Promise<BeginStep> {
    const [run] = await tx.$queryRaw<{ status: string; moves: number; deadline_at: Date }[]>`SELECT status, moves, deadline_at FROM workflow_runs WHERE organization_id = ${org}::uuid AND id = ${runId}::uuid FOR UPDATE`;
    if (!run) return { ok: false, why: 'not_running' };
    const key = stepKey(runId, stepId, attempt);
    if (await tx.workflowRunStep.findFirst({ where: { organizationId: org, idempotencyKey: key }, select: { id: true } })) return { ok: false, why: 'already_done' };
    if (!MOVABLE.includes(run.status)) return { ok: false, why: 'not_running' };
    if (run.deadline_at.getTime() <= now.getTime()) {
      await this.stop(tx, org, runId, `The run passed its time limit of ${WF_LIMITS.runDays} days.`, now);
      return { ok: false, why: 'stopped' };
    }
    if (run.moves >= WF_LIMITS.moves) {
      await this.stop(tx, org, runId, `The run made ${WF_LIMITS.moves} moves, the limit for one run.`, now);
      return { ok: false, why: 'stopped' };
    }
    // ON CONFLICT DO NOTHING: two deliveries racing past the check above still write one row.
    const made = await tx.$queryRaw<{ id: string }[]>`INSERT INTO workflow_run_steps (organization_id, run_id, step_id, attempt, status, idempotency_key, started_at) VALUES (${org}::uuid, ${runId}::uuid, ${stepId}, ${attempt}, 'running', ${key}, ${now}) ON CONFLICT (organization_id, idempotency_key) DO NOTHING RETURNING id`;
    if (!made.length) return { ok: false, why: 'already_done' };
    const r = await tx.workflowRun.update({ where: { id: runId }, data: { status: 'running', currentStep: stepId, moves: { increment: 1 } } });
    return { ok: true, stepRowId: made[0].id, key, move: r.moves };
  }

  /** Keeps a step's outcome (in words; the trace without private values is the caller's job, as automation runs). */
  async finishStep(tx: Tx, org: string, stepRowId: string, x: { status: 'done' | 'failed' | 'skipped' | 'waiting'; result?: string | null; error?: string | null; trace?: unknown[] }, now = new Date()) {
    await tx.workflowRunStep.updateMany({
      where: { organizationId: org, id: stepRowId, status: 'running' },
      data: { status: x.status, result: x.result?.slice(0, 300) ?? null, error: x.error?.slice(0, 500) ?? null, trace: (x.trace ?? []) as Prisma.InputJsonValue, finishedAt: x.status === 'waiting' ? null : now },
    });
  }

  /** Ends a run (done, failed or cancelled). */
  async finishRun(tx: Tx, org: string, runId: string, status: 'done' | 'failed' | 'cancelled', error: string | null = null, now = new Date()) {
    await tx.workflowWait.updateMany({ where: { organizationId: org, runId, status: 'open' }, data: { status: 'cancelled' } });
    await tx.workflowRun.updateMany({ where: { organizationId: org, id: runId, status: { in: [...OPEN_RUN] } }, data: { status, error: error?.slice(0, 500) ?? null, finishedAt: now } });
  }

  /**
   * Parks a run on a wait: a timer (hours), an event (with its time-out in hours) or an approval. A timer or time-out
   * is 1 hour to 30 days and must end before the run's deadline; a run has one open wait.
   */
  async openWait(tx: Tx, org: string, runId: string, stepId: string, w: { kind: 'timer'; hours: number } | { kind: 'event'; eventKey: string; hours: number } | { kind: 'approval'; wfRequestId: string; hours?: number | null }, now = new Date()) {
    const run = await tx.workflowRun.findFirst({ where: { organizationId: org, id: runId } });
    if (!run || run.status !== 'running') throw new ConflictException('Only a running run can wait.');
    let resumeAt: Date | null = null;
    // An approval may expire (part 3): its expiry follows the same limits as a wait.
    if (w.kind !== 'approval' || w.hours) {
      const h = w.hours as number;
      if (!Number.isInteger(h) || h < WF_LIMITS.waitHoursMin || h > WF_LIMITS.waitHoursMax) throw new ConflictException(`A wait is ${WF_LIMITS.waitHoursMin} hour to ${WF_LIMITS.waitHoursMax / 24} days.`);
      resumeAt = new Date(now.getTime() + h * HOUR);
      if (resumeAt.getTime() > run.deadlineAt.getTime()) throw new ConflictException('The wait would end after the run\'s time limit.');
    }
    if (await tx.workflowWait.findFirst({ where: { organizationId: org, runId, status: 'open' }, select: { id: true } })) throw new ConflictException('This run is already waiting.');
    const wait = await tx.workflowWait.create({ data: { organizationId: org, runId, stepId, kind: w.kind, resumeAt, eventKey: w.kind === 'event' ? w.eventKey.slice(0, 120) : null, wfRequestId: w.kind === 'approval' ? w.wfRequestId : null } });
    await tx.workflowRun.update({ where: { id: runId }, data: { status: 'waiting' } });
    return wait;
  }
}
