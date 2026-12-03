import { ConflictException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { PayrollIntakeService } from '../payroll/intake.service';
import { summarise, type FormDef } from '../rules-engine/forms';
import { JourneysService } from '../service-desk/journeys.service';
import { answersFor } from './answer-access';
import { EFFECT_LABEL, REPEAT_SAFE, parseEffects, type Effect, type EffectKind } from './effects';

// Platform tools group 1 part 3: running the effects of an approved company request. Inside the decision's transaction
// one row is queued per effect of the request's version (unique per request and effect, so a second decision or a retry
// never queues it twice); once the decision is saved each queued row is claimed (queued -> running, a conditional
// update, so two runners never both run it) and run in the company's own transaction. A failure keeps its reason on the
// row (the request record and the run log show it; the request stays approved). Retry is offered only for a kind that
// is safe to run again (effects.ts REPEAT_SAFE) and is audited. Payloads carry no Sensitive answer: none of the allowed
// kinds needs one, so the answers are read through answersFor(..., 'not_sensitive') only.

/** Answer types whose value is an id (shown to the desk only through the request itself). */
const ID_TYPES = new Set(['person', 'location', 'cost_centre', 'file']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const system = (org: string): CompanyContext => ({ organizationId: org, isSuperAdmin: false, userId: null, role: null, supportSessionId: null });
const audit = (tx: Tx, c: CompanyContext, action: string, requestId: string, metadata: Record<string, unknown>) =>
  AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action, entityType: 'custom_request', entityId: requestId, metadata });

/** Words for a failure: a refusal's own message, never a stack or a database detail. */
function reasonOf(e: unknown): string {
  if (e instanceof HttpException) {
    const r = e.getResponse();
    const m = typeof r === 'string' ? r : (r as { message?: unknown }).message;
    return (Array.isArray(m) ? m.join(' ') : String(m ?? e.message)).slice(0, 500);
  }
  return 'It could not be done (an unexpected error). The details are in the server log.';
}

/** What a run left: its words, the record it made, and a notice to send once saved. */
type Outcome = { result: string; linkType: string; linkId: string; notify?: () => Promise<void> };

export interface EffectView {
  id: string;
  kind: EffectKind;
  label: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  result: string | null;
  error: string | null;
  attempts: number;
  /** A failed effect of a kind that is safe to run again. */
  retry: boolean;
}

@Injectable()
export class RequestEffectsService {
  private readonly logger = new Logger(RequestEffectsService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly journeys: JourneysService,
    private readonly intake: PayrollIntakeService,
    private readonly notifications: NotificationsService,
  ) {}

  /** In the decision's transaction: one row per effect of the request's version. Returns whether any was queued. */
  async queue(tx: Tx, org: string, requestId: string): Promise<boolean> {
    const row = await tx.customRequest.findFirst({ where: { organizationId: org, id: requestId } });
    if (!row) return false;
    const ver = await tx.requestTypeVersion.findFirst({ where: { organizationId: org, typeId: row.typeId, version: row.version } });
    const effects = parseEffects((ver?.settings as { effects?: unknown } | null)?.effects);
    if (!effects.length) return false;
    await tx.customRequestEffect.createMany({ data: effects.map((e, i) => ({ organizationId: org, requestId, version: row.version, effectIndex: i, kind: e.kind })), skipDuplicates: true });
    return true;
  }

  /** After the decision is saved: runs the request's queued effects, one at a time. */
  async runQueued(org: string, requestId: string) {
    const c = system(org);
    const queued = await inCompany(this.tenantPrisma, c, (tx) => tx.customRequestEffect.findMany({ where: { organizationId: org, requestId, status: 'queued' }, orderBy: { effectIndex: 'asc' }, select: { id: true } }));
    for (const e of queued) await this.runOne(c, e.id, 'queued');
  }

  /** Runs a failed effect again (System admins, company-wide), only for a kind that is safe to repeat. */
  async retry(ctx: TenantContext, effectId: string) {
    const c = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const e = await tx.customRequestEffect.findFirst({ where: { organizationId: c.organizationId, id: effectId } });
      if (!e) throw new NotFoundException('Not found.');
      if (e.status !== 'failed') throw new ConflictException('Only a failed effect can be retried. Reload the request.');
      if (!REPEAT_SAFE[e.kind as EffectKind]) throw new ConflictException(`${EFFECT_LABEL[e.kind as EffectKind]} is not safe to run twice, so it is not retried. Raise it by hand.`);
      await audit(tx, c, 'custom_request.effect.retried', e.requestId, { effectId: e.id, kind: e.kind, index: e.effectIndex });
      return c;
    });
    await this.runOne(c, effectId, 'failed');
    return this.one(ctx, effectId);
  }

  private async one(ctx: TenantContext, effectId: string): Promise<EffectView> {
    const e = await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.customRequestEffect.findFirstOrThrow({ where: { organizationId: c.organizationId, id: effectId } }));
    return viewOf(e);
  }

  /** Claims the row (from queued, or from failed on a retry), runs it, keeps the outcome. Never throws. */
  private async runOne(c: CompanyContext, effectId: string, from: 'queued' | 'failed') {
    const org = c.organizationId;
    const claimed = await inCompany(this.tenantPrisma, c, (tx) => tx.customRequestEffect.updateMany({ where: { organizationId: org, id: effectId, status: from }, data: { status: 'running', attempts: { increment: 1 }, error: null, updatedAt: new Date() } }));
    if (!claimed.count) return;
    let notify: (() => Promise<void>) | null = null;
    try {
      const run = await this.prepare(c, effectId);
      if (run.effect.kind === 'desk_request') {
        // The desk raises the task in its own transaction (so this kind is never retried).
        const t = await this.journeys.raiseFor(c, { personId: run.row.personId, itemId: run.effect.itemId, dueOn: todayIst(), subject: run.typeName, note: run.note, by: null, tag: 'request' });
        await this.finish(c, effectId, run.row.id, { result: `Desk request ${t.number} raised`, linkType: 'sd_ticket', linkId: t.ticketId });
      } else {
        notify = await inCompany(this.tenantPrisma, c, async (tx) => {
          const out: Outcome = run.effect.kind === 'document_request' ? await this.askDocument(tx, c, run, run.effect) : await this.payInput(tx, c, run, run.effect as Extract<Effect, { kind: 'pay_input' }>);
          await this.done(tx, c, effectId, run.row.id, out);
          return out.notify ?? null;
        });
      }
    } catch (e) {
      if (!(e instanceof HttpException)) this.logger.warn(`request effect ${effectId}: ${(e as Error).message}`);
      await inCompany(this.tenantPrisma, c, async (tx) => {
        const r = await tx.customRequestEffect.update({ where: { id: effectId }, data: { status: 'failed', error: reasonOf(e), updatedAt: new Date() } });
        await audit(tx, c, 'custom_request.effect.failed', r.requestId, { effectId, kind: r.kind, index: r.effectIndex, attempts: r.attempts });
      }).catch((x: Error) => this.logger.warn(`request effect ${effectId}: could not keep the failure: ${x.message}`));
    }
    if (notify) await notify().catch((x: Error) => this.logger.warn(`request effect ${effectId} notice: ${x.message}`));
  }

  /** What one effect needs: the request, its version's effect, and the answers it may carry (never a Sensitive one). */
  private prepare(c: CompanyContext, effectId: string) {
    return inCompany(this.tenantPrisma, c, async (tx) => {
      const org = c.organizationId;
      const e = await tx.customRequestEffect.findFirstOrThrow({ where: { organizationId: org, id: effectId } });
      const row = await tx.customRequest.findFirstOrThrow({ where: { organizationId: org, id: e.requestId } });
      const ver = await tx.requestTypeVersion.findFirstOrThrow({ where: { organizationId: org, typeId: row.typeId, version: row.version } });
      const effect = parseEffects((ver.settings as { effects?: unknown }).effects)[e.effectIndex];
      if (!effect || effect.kind !== e.kind) throw new ConflictException('This effect is not on the version the request was made with.');
      const typeName = ((ver.settings as { name?: string }).name ?? 'Company request').slice(0, 150);
      const form = ver.form as unknown as FormDef;
      const answers = answersFor(row, 'not_sensitive');
      const lines = summarise(form, answers).filter((l) => !form.sections.flatMap((s) => s.fields).some((f) => f.label === l.label && ID_TYPES.has(f.type)));
      const note = [`From the approved request "${typeName}".`, ...lines.slice(0, 12).map((l) => `${l.label}: ${l.value}`)].join('\n');
      const emp = await tx.employee.findFirst({ where: { organizationId: org, personId: row.personId }, select: { id: true, userId: true } });
      return { e, row, effect, typeName, answers, note, emp };
    });
  }

  private async finish(c: CompanyContext, effectId: string, requestId: string, out: { result: string; linkType: string; linkId: string }) {
    await inCompany(this.tenantPrisma, c, (tx) => this.done(tx, c, effectId, requestId, out));
  }

  private async done(tx: Tx, c: CompanyContext, effectId: string, requestId: string, out: { result: string; linkType: string; linkId: string }) {
    const r = await tx.customRequestEffect.update({ where: { id: effectId }, data: { status: 'done', result: out.result.slice(0, 300), linkType: out.linkType, linkId: out.linkId, error: null, updatedAt: new Date() } });
    await audit(tx, c, 'custom_request.effect.done', requestId, { effectId, kind: r.kind, index: r.effectIndex, linkType: out.linkType, linkId: out.linkId });
  }

  /** The person is asked for the document (a line in Me > Documents), unless it is already asked for or on file. */
  private async askDocument(tx: Tx, c: CompanyContext, run: Awaited<ReturnType<RequestEffectsService['prepare']>>, effect: Extract<Effect, { kind: 'document_request' }>) {
    const org = c.organizationId;
    const types = await tx.documentType.findMany({ where: { key: effect.typeKey, active: true, OR: [{ organizationId: null }, { organizationId: org }] }, orderBy: { organizationId: { sort: 'asc', nulls: 'first' } } });
    const t = types[types.length - 1]; // the company's own row for a starter key replaces YukthiX's
    if (!t) throw new ConflictException('That document type is switched off or gone.');
    const personId = run.row.personId;
    const exists = await tx.document.findFirst({ where: { organizationId: org, personId, typeKey: t.key } });
    if (exists && exists.status !== 'rejected' && exists.status !== 'expired') return { result: `${t.name}: already asked for or on file`, linkType: 'document', linkId: exists.id };
    const doc = exists
      ? await tx.document.update({ where: { id: exists.id }, data: { status: 'requested', requestedBy: null, version: { increment: 1 } } })
      : await tx.document.create({ data: { organizationId: org, personId, typeKey: t.key, status: 'requested', requestedBy: null } });
    await AuditService.recordIn(tx, c, { actorUserId: null, action: 'document.requested', entityType: 'person', entityId: personId, metadata: { typeKey: t.key, from: 'custom_request', requestId: run.row.id } });
    const userId = run.emp?.userId;
    return {
      result: `${t.name} asked of the person`,
      linkType: 'document',
      linkId: doc.id,
      notify: userId ? () => this.notifications.notifySystem(c, [userId], 'document.requested', { entityType: 'document', entityId: doc.id, contextText: `Please upload: ${t.name}`, linkPath: '/yx/me/documents' }, null) : undefined,
    };
  }

  /** A draft one-time pay in Payroll's list, for the request's month, linked to the request (never paid from a draft). */
  private async payInput(tx: Tx, c: CompanyContext, run: Awaited<ReturnType<RequestEffectsService['prepare']>>, effect: Extract<Effect, { kind: 'pay_input' }>) {
    if (!run.emp) throw new ConflictException('This person has no employee record for Payroll.');
    const raw = run.answers[effect.amountField];
    const amount = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
    if (!Number.isFinite(amount) || amount <= 0) throw new ConflictException('The request has no amount above zero for Payroll.');
    const day = effect.monthField ? run.answers[effect.monthField] : null;
    const month = typeof day === 'string' && DATE.test(day) ? day.slice(0, 7) : todayIst().slice(0, 7);
    const out = await this.intake.forReview(tx, c, { sourceRef: `cr:${run.row.id}:${run.e.effectIndex}`, employeeId: run.emp.id, componentCode: effect.componentCode, amount: amount.toFixed(2), month, reason: `${run.typeName} (approved request)`, by: run.row.raisedByUserId });
    return { result: `Pay input for ${out.month}, waiting for Payroll to check`, linkType: 'one_time_pay', linkId: out.id };
  }

  /** The effects of a request, for its record. */
  async forRequest(tx: Tx, org: string, requestId: string): Promise<EffectView[]> {
    const rows = await tx.customRequestEffect.findMany({ where: { organizationId: org, requestId }, orderBy: { effectIndex: 'asc' } });
    return rows.map(viewOf);
  }
}

export function viewOf(e: Prisma.CustomRequestEffectGetPayload<object>): EffectView {
  const kind = e.kind as EffectKind;
  return { id: e.id, kind, label: EFFECT_LABEL[kind] ?? kind, status: e.status as EffectView['status'], result: e.result, error: e.error, attempts: e.attempts, retry: e.status === 'failed' && REPEAT_SAFE[kind] === true };
}
