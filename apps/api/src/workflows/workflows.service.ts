import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, tenantWide, type ScopeUser } from '../access/scope';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { AutomationService, type Action, type RecordTypeHandler, type Trigger } from '../rules-engine/automation.service';
import { RuleError, evaluate } from '../rules-engine/conditions';
import { WF_LIMITS, parseWorkflow, stepCount, type Definition, type Step } from './definition';
import { OPEN_RUN } from './ledger';
import { WorkflowRunner } from './runner.service';
import { WORKFLOW_TEMPLATES } from './templates';
import { CUSTOM_BUILT_IN, workflowPolicyKey, type PolicyStep } from '../workflow/approval-policies';
import { AiInvocationService } from '../ai/ai-invocation.service';
import { settingFor } from '../people/probation';
import { cleanText, looksPersonal } from '../policies/policy-writer-rules';
import { AI_DESCRIPTION_MAX, AI_DESCRIPTION_MIN, DRAFT_TOOL, aiSchemaFor, promptFor, readAnswer } from './ai-draft';

// Workflow runner part 1 (3062, 3071; workflow-runner-design.md §1, §2, §7, §9 part 1): Settings › Workflows for System
// admins (org.settings.manage for the whole company). A workflow is for one record type of the P19 engine (and one of
// its scopes, e.g. a desk); its draft is edited freely and checked by parseWorkflow (the shape and the limits always;
// unfinished parts come back as problems); Publish checks it strictly and freezes the next version; a rollback makes
// an earlier version the draft again. Part 2: a published workflow is switched on (runs start from its trigger),
// paused (open runs wait before their next step) or switched off (open runs are cancelled); a dry run walks the draft
// over recent records and changes nothing. Every write is audited. The single-step automations are not touched.

const SETTINGS = 'org.settings.manage';
const INTEGRATIONS = 'desk.integration.manage';
export const MAX_WORKFLOWS = 100;

const audit = (tx: Tx, c: CompanyContext, action: string, id: string, metadata: Record<string, unknown>) =>
  AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action, entityType: 'workflow', entityId: id, metadata });
/** JSON with keys in order (jsonb keeps its own order), to compare a draft with a version. */
const canonical = (x: unknown): string => (Array.isArray(x) ? `[${x.map(canonical).join(',')}]` : x && typeof x === 'object' ? `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canonical((x as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(x));
const EMPTY: Definition = { trigger: null, start: null, steps: [] };
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** The canvas positions and step names the studio keeps beside the definition (never read by the runner). */
function checkLayout(x: unknown): Prisma.InputJsonValue {
  if (x === undefined || x === null) return {};
  if (!isObj(x) || JSON.stringify(x).length > 32_000) throw new BadRequestException('The canvas layout is not in the expected shape.');
  return x as Prisma.InputJsonValue;
}

/** Desk tickets in the studio: who a message may go to and which fields a step may set (the desk's own action shapes). */
async function studioHints(tx: Tx, org: string, h: RecordTypeHandler, scopeId: string | null) {
  if (h.key !== 'desk.ticket' || !scopeId) return { recipients: [], updatable: [] };
  const where = { organizationId: org, deskId: scopeId, active: true };
  const [cats, types] = await Promise.all([tx.sdCategory.findMany({ where, select: { id: true, name: true }, orderBy: { name: 'asc' } }), tx.sdTicketType.findMany({ where, select: { id: true, name: true } })]);
  return {
    recipients: [
      { value: 'assignee', label: 'The ticket owner' },
      { value: 'group', label: 'The ticket team' },
      { value: 'leads', label: 'The desk leads' },
    ],
    updatable: [
      { key: 'priority', label: 'Priority', options: [1, 2, 3, 4].map((n) => ({ value: String(n), label: `Priority ${n}` })), numeric: true },
      { key: 'category', label: 'Category', options: cats.map((x) => ({ value: x.id, label: x.name })) },
      { key: 'type', label: 'Ticket type', options: types.map((x) => ({ value: x.id, label: x.name })) },
      // "Add a tag" is the desk's add_tag action, shown as one more thing an "Update record" step can do (free text).
      { key: 'tag', label: 'Add a tag' },
    ],
  };
}

@Injectable()
export class WorkflowsService {
  private readonly logger = new Logger(WorkflowsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: AutomationService,
    private readonly runner: WorkflowRunner,
    private readonly ai: AiInvocationService,
  ) {}

  /** Workflows are company-wide settings: the settings key for the whole company, never while acting for someone. */
  async viewer(user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [SETTINGS, INTEGRATIONS]);
    if (!tenantWide(v, SETTINGS) || v.actingForOther) throw new ForbiddenException('Workflows are company-wide. Ask a System admin who holds the settings key for the whole company.');
    return { integrations: tenantWide(v, INTEGRATIONS) };
  }

  private handler(key: string): RecordTypeHandler {
    try {
      return this.engine.handler(key);
    } catch {
      throw new BadRequestException('Choose what the workflow is about from the list.');
    }
  }

  private async scopeOk(tx: Tx, org: string, h: RecordTypeHandler, scopeId: string | null) {
    if (!h.scopes) return null;
    await h.system(tx);
    const scopes = await h.scopes(tx, org);
    const s = scopes.find((x) => x.id === scopeId);
    if (!s) throw new BadRequestException(`Choose which ${h.label ?? h.key} scope (e.g. a desk) the workflow is for.`);
    return s;
  }

  private async workflow(tx: Tx, org: string, id: string) {
    const w = await tx.workflow.findFirst({ where: { organizationId: org, id } });
    if (!w) throw new NotFoundException('No such workflow.');
    return w;
  }

  /** The one parser, with the record type's fields and the engine's own action check. */
  private async parse(tx: Tx, org: string, h: RecordTypeHandler, scopeId: string | null, input: unknown, strict: boolean, can: { integrations: boolean }) {
    await h.system(tx);
    const fields = await h.fields(tx, org, scopeId);
    const parseAction = async (a: Record<string, unknown>, trigger: Trigger): Promise<Action> => {
      try {
        return (await this.engine.parse(tx, org, h, scopeId, { trigger, condition: null, actions: [a] }, can)).actions[0];
      } catch (e) {
        if (e instanceof HttpException && e.getStatus() === 400) throw new RuleError(String((e.getResponse() as { message?: string }).message ?? e.message));
        throw e;
      }
    };
    try {
      return await parseWorkflow(input, { handler: h, fields, parseAction }, strict);
    } catch (e) {
      if (e instanceof RuleError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  /** What the studio offers for a record type and scope: triggers, fields, recipients, fields a step may set. */
  private async schema(tx: Tx, org: string, h: RecordTypeHandler, scopeId: string | null) {
    await h.system(tx);
    const fields = await h.fields(tx, org, scopeId);
    return { triggers: h.triggers.map((t) => ({ value: t.key, label: t.label, time: Boolean(t.time) })), fields: fields.map((f) => ({ key: f.key, label: f.label, type: f.type, ...(f.options ? { options: f.options } : {}) })), ...(await studioHints(tx, org, h, scopeId)) };
  }

  /** The record types a workflow can be about, with their scopes (the "new workflow" picker). */
  recordTypes(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const out = [];
      for (const h of this.engine.recordTypes()) {
        await h.system(tx);
        out.push({ key: h.key, label: h.label ?? h.key, module: h.module, scopes: h.scopes ? await h.scopes(tx, c.organizationId) : null });
      }
      return { recordTypes: out, limits: WF_LIMITS, templates: WORKFLOW_TEMPLATES.map((t) => ({ key: t.key, name: t.name, description: t.description, recordType: t.recordType, steps: t.definition.steps.length })) };
    });
  }

  list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const rows = await tx.workflow.findMany({ where: { organizationId: org }, orderBy: [{ status: 'asc' }, { name: 'asc' }], take: MAX_WORKFLOWS * 2 });
      const users = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: rows.flatMap((r) => (r.updatedBy ? [r.updatedBy] : [])) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const scopeNames = new Map<string, string>();
      for (const h of this.engine.recordTypes()) if (h.scopes) { await h.system(tx); for (const s of await h.scopes(tx, org)) scopeNames.set(s.id, s.name); }
      return {
        limit: MAX_WORKFLOWS,
        used: rows.filter((r) => r.status !== 'retired').length,
        workflows: rows.map((r) => {
          let label = r.recordType;
          try {
            label = this.engine.handler(r.recordType).label ?? r.recordType;
          } catch {
            /* a module no longer registered: its key */
          }
          return { id: r.id, name: r.name, recordType: label, scope: r.scopeId ? (scopeNames.get(r.scopeId) ?? null) : null, status: r.status, publishedVersion: r.currentVersion, steps: stepCount(r.draft), updatedBy: (r.updatedBy && users.get(r.updatedBy)) || '', updatedAt: r.updatedAt, version: r.version };
        }),
      };
    });
  }

  private async newRow(tx: Tx, c: CompanyContext, x: { name: string; description: string | null; recordType: string; scopeId: string | null; draft: Definition; templateKey?: string }) {
    const org = c.organizationId;
    if ((await tx.workflow.count({ where: { organizationId: org, status: { not: 'retired' } } })) >= MAX_WORKFLOWS) throw new ConflictException(`A company keeps up to ${MAX_WORKFLOWS} workflows. Retire one first.`);
    if (await tx.workflow.findFirst({ where: { organizationId: org, name: { equals: x.name, mode: 'insensitive' } }, select: { id: true } })) throw new ConflictException('A workflow with this name exists. Pick another name.');
    const h = this.handler(x.recordType);
    await this.scopeOk(tx, org, h, x.scopeId);
    const w = await tx.workflow.create({ data: { organizationId: org, name: x.name, description: x.description, recordType: h.key, scopeId: h.scopes ? x.scopeId : null, ownerModule: h.module, draft: x.draft as unknown as Prisma.InputJsonValue, templateKey: x.templateKey ?? null, createdBy: c.userId ?? null, updatedBy: c.userId ?? null } });
    await audit(tx, c, 'workflow.created', w.id, { name: x.name, recordType: h.key, scopeId: w.scopeId, template: x.templateKey ?? null, steps: x.draft.steps.length });
    return w;
  }

  create(ctx: TenantContext, input: { name: string; description?: string | null; recordType: string; scopeId?: string | null }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const w = await this.newRow(tx, c, { name: input.name.trim(), description: input.description?.trim() || null, recordType: input.recordType, scopeId: input.scopeId ?? null, draft: EMPTY });
      return { id: w.id };
    });
  }

  /** A template installs as a draft for one scope, checked like a person's draft. */
  install(ctx: TenantContext, key: string, input: { scopeId?: string | null; name?: string | null }, can: { integrations: boolean }) {
    const t = WORKFLOW_TEMPLATES.find((x) => x.key === key);
    if (!t) throw new NotFoundException('No such template.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const h = this.handler(t.recordType);
      const scopeId = input.scopeId ?? null;
      await this.scopeOk(tx, c.organizationId, h, scopeId);
      const { definition } = await this.parse(tx, c.organizationId, h, scopeId, t.definition, false, can);
      const w = await this.newRow(tx, c, { name: (input.name?.trim() || t.name).slice(0, 100), description: t.description, recordType: t.recordType, scopeId, draft: definition, templateKey: t.key });
      return { id: w.id };
    });
  }

  /**
   * Part 5 (PLT-62, §8): the assistant drafts a workflow from the admin's words. The words are checked first (no emails,
   * phone numbers or people's names: only the record type's schema and the words go to the AI); the company's AI and
   * credits are used through AiInvocationService (its provider, its credit limit, the spend recorded); the answer is
   * untrusted and parsed strictly by the same parser as Publish. A valid answer is saved as a new DRAFT workflow only:
   * a person reviews it on the canvas and publishes it. Every request is audited (who, when, credits, the outcome; never
   * the words).
   */
  async aiDraft(ctx: TenantContext, input: { recordType: string; scopeId?: string | null; description: string }, can: { integrations: boolean }) {
    const CREDITS = 1;
    const words = cleanText(input.description, AI_DESCRIPTION_MAX).trim();
    if (words.length < AI_DESCRIPTION_MIN) throw new BadRequestException(`Describe the workflow in at least ${AI_DESCRIPTION_MIN} characters.`);
    if (looksPersonal(words)) throw new BadRequestException('Leave emails and phone numbers out. Only your description and the record type\u2019s fields go to the AI.');
    const scopeId = input.scopeId ?? null;
    const pre = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if ((await settingFor(tx, c, 'workflow.ai_build', { legalEntityId: '00000000-0000-0000-0000-000000000000' })) !== 'on') throw new ConflictException('Your company has switched off drafting workflows with AI. Build it on the canvas, or start from a template.');
      if ((await tx.workflow.count({ where: { organizationId: org, status: { not: 'retired' } } })) >= MAX_WORKFLOWS) throw new ConflictException(`A company keeps up to ${MAX_WORKFLOWS} workflows. Retire one first.`);
      if (await this.namesIn(tx, org, words)) throw new BadRequestException('Leave people\u2019s names out. Only your description and the record type\u2019s fields go to the AI.');
      const h = this.handler(input.recordType);
      await this.scopeOk(tx, org, h, scopeId);
      await h.system(tx);
      return { key: h.key, prompt: promptFor(aiSchemaFor(h, await h.fields(tx, org, scopeId)), words) };
    });
    const outcome = (action: string, meta: Record<string, unknown>) =>
      inCompany(this.tenantPrisma, ctx, (tx, c) => audit(tx, c, action, c.organizationId, { recordType: pre.key, scopeId, ...meta })).catch(() => undefined);
    let raw: Record<string, unknown>;
    try {
      raw = await this.ai.run(ctx, { source: 'workflow_ai_build', credits: CREDITS }, (p) => p.generateStructured({ modelTier: 'standard', maxTokens: 4000, prompt: pre.prompt, tool: DRAFT_TOOL }));
    } catch (e) {
      // No AI set up (400), no credits left (402) and the like: refused, nothing spent. Otherwise the AI failed.
      await outcome('workflow.ai_draft_failed', { credits: 0, outcome: e instanceof HttpException ? `refused ${e.getStatus()}` : 'ai_error' });
      if (e instanceof HttpException) throw e;
      this.logger.warn(`workflow AI draft: ${(e as Error).message}`);
      throw new ServiceUnavailableException('The AI did not answer. Try again in a moment, or build it on the canvas.');
    }
    const answer = readAnswer(raw);
    if (!answer) {
      await outcome('workflow.ai_draft_refused', { credits: CREDITS, reason: 'The answer was not a workflow.' });
      throw new BadRequestException('The assistant did not send a workflow. Try again, or describe it differently.');
    }
    try {
      return await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const org = c.organizationId;
        const h = this.handler(pre.key);
        const { definition } = await this.parse(tx, org, h, scopeId, answer.definition, true, can);
        let name = answer.name;
        for (let i = 2; i < 50 && (await tx.workflow.findFirst({ where: { organizationId: org, name: { equals: name, mode: 'insensitive' } }, select: { id: true } })); i++) name = `${answer.name.slice(0, 90)} (${i})`;
        const w = await this.newRow(tx, c, { name, description: answer.explanation || null, recordType: h.key, scopeId, draft: definition });
        await audit(tx, c, 'workflow.ai_drafted', w.id, { recordType: h.key, scopeId: w.scopeId, credits: CREDITS, steps: definition.steps.length, published: false });
        return { id: w.id, name, explanation: answer.explanation, steps: definition.steps.length, credits: CREDITS };
      });
    } catch (e) {
      // The parser's reason, as for a person's draft: limits, loops, a script step, a trigger, field or action not of this record type.
      if (e instanceof BadRequestException) {
        const reason = String((e.getResponse() as { message?: string }).message ?? e.message).slice(0, 300);
        await outcome('workflow.ai_draft_refused', { credits: CREDITS, reason });
        throw new BadRequestException(`The assistant's draft was refused: ${reason} Describe it again, or build it on the canvas.`);
      }
      throw e;
    }
  }

  /** True when the text holds the full name of one of the company's people (any case). */
  private async namesIn(tx: Tx, org: string, text: string): Promise<boolean> {
    const rows = await tx.$queryRaw<{ hit: number }[]>`
      SELECT 1 AS hit FROM employees e
      WHERE e.organization_id = ${org}::uuid AND e.family_name IS NOT NULL AND length(e.given_name) >= 2
        AND position(lower(e.given_name || ' ' || e.family_name) in lower(${text})) > 0
      LIMIT 1`;
    return rows.length > 0;
  }

  get(ctx: TenantContext, id: string, can: { integrations: boolean }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      const h = this.handler(w.recordType);
      const versions = await tx.workflowVersion.findMany({ where: { organizationId: org, workflowId: id }, orderBy: { version: 'desc' }, take: 50 });
      const names = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: [...versions.flatMap((v) => (v.publishedBy ? [v.publishedBy] : [])), ...(w.updatedBy ? [w.updatedBy] : [])] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const live = versions.find((v) => v.version === w.currentVersion);
      // What would stop Publish today (the draft as saved, checked again against today's fields and actions).
      const { problems } = await this.parse(tx, org, h, w.scopeId, w.draft, false, can);
      const scope = h.scopes ? ((await h.scopes(tx, org)).find((s) => s.id === w.scopeId) ?? null) : null;
      return {
        id: w.id,
        name: w.name,
        description: w.description,
        recordType: { key: h.key, label: h.label ?? h.key },
        scope,
        status: w.status,
        publishedVersion: w.currentVersion,
        version: w.version,
        definition: w.draft,
        layout: w.layout,
        problems,
        changed: !live || canonical({ d: live.definition, l: live.layout }) !== canonical({ d: w.draft, l: w.layout }),
        versions: versions.map((v) => ({ version: v.version, publishedAt: v.publishedAt, publishedBy: (v.publishedBy && names.get(v.publishedBy)) || '', note: v.note, steps: stepCount(v.definition) })),
        schema: await this.schema(tx, org, h, w.scopeId),
        // Part 3: who approves its approval steps: the workflow's approval policy, or the starter route.
        approval: await this.approvalRoute(tx, org, w.id),
        limits: WF_LIMITS,
        updatedBy: (w.updatedBy && names.get(w.updatedBy)) || '',
        updatedAt: w.updatedAt,
      };
    });
  }

  private async approvalRoute(tx: Tx, org: string, id: string) {
    const p = await tx.approvalPolicy.findFirst({ where: { organizationId: org, requestType: workflowPolicyKey(id) } });
    return { policyKey: workflowPolicyKey(id), starter: !p, words: p ? (p.steps as unknown as PolicyStep[]).map((s) => s.name).join(' → ') : CUSTOM_BUILT_IN };
  }

  /** One published version (for the versions page's compare). */
  version(ctx: TenantContext, id: string, n: number) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.workflow(tx, c.organizationId, id);
      const v = await tx.workflowVersion.findFirst({ where: { organizationId: c.organizationId, workflowId: id, version: n } });
      if (!v) throw new NotFoundException('No such version.');
      return { version: v.version, definition: v.definition, layout: v.layout, note: v.note, publishedAt: v.publishedAt };
    });
  }

  /** Saves the draft (the shape and limits are enforced; unfinished parts come back as problems). */
  save(ctx: TenantContext, id: string, version: number, input: { name: string; description?: string | null; definition: unknown; layout?: unknown }, can: { integrations: boolean }) {
    const layout = checkLayout(input.layout);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      if (w.status === 'retired') throw new ConflictException('This workflow is retired. It cannot change.');
      const name = input.name.trim();
      if (await tx.workflow.findFirst({ where: { organizationId: org, name: { equals: name, mode: 'insensitive' }, NOT: { id } }, select: { id: true } })) throw new ConflictException('A workflow with this name exists. Pick another name.');
      const { definition, problems } = await this.parse(tx, org, this.handler(w.recordType), w.scopeId, input.definition, false, can);
      const n = await tx.workflow.updateMany({ where: { organizationId: org, id, version }, data: { name, description: input.description?.trim() || null, draft: definition as unknown as Prisma.InputJsonValue, layout, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      await audit(tx, c, 'workflow.draft_saved', id, { name, steps: definition.steps.length, kinds: [...new Set(definition.steps.map((s) => s.kind))], problems: problems.length });
      return { id, version: version + 1, problems };
    });
  }

  /** Checks the draft strictly and freezes it as the next version. */
  publish(ctx: TenantContext, id: string, version: number, note: string | null, can: { integrations: boolean }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      if (w.status === 'retired') throw new ConflictException('This workflow is retired. It cannot be published.');
      if (w.version !== version) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      const { definition } = await this.parse(tx, org, this.handler(w.recordType), w.scopeId, w.draft, true, can);
      const next = (w.currentVersion ?? 0) + 1;
      await tx.workflowVersion.create({ data: { organizationId: org, workflowId: id, version: next, definition: definition as unknown as Prisma.InputJsonValue, layout: w.layout as Prisma.InputJsonValue, note: note?.trim().slice(0, 300) || null, publishedBy: c.userId ?? null } });
      const n = await tx.workflow.updateMany({ where: { organizationId: org, id, version }, data: { currentVersion: next, draft: definition as unknown as Prisma.InputJsonValue, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      await audit(tx, c, 'workflow.version_published', id, { version: next, steps: definition.steps.length, kinds: [...new Set(definition.steps.map((s) => s.kind))] });
      return { id, publishedVersion: next, version: version + 1 };
    });
  }

  /** An earlier version becomes the draft again (published as the next version when the person publishes it). */
  rollback(ctx: TenantContext, id: string, version: number, from: number) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      if (w.status === 'retired') throw new ConflictException('This workflow is retired. It cannot change.');
      const v = await tx.workflowVersion.findFirst({ where: { organizationId: org, workflowId: id, version: from } });
      if (!v) throw new NotFoundException('No such version.');
      const n = await tx.workflow.updateMany({ where: { organizationId: org, id, version }, data: { draft: v.definition as Prisma.InputJsonValue, layout: v.layout as Prisma.InputJsonValue, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      await audit(tx, c, 'workflow.rolled_back', id, { from });
      return { id, version: version + 1 };
    });
  }

  /**
   * Part 2: switches a published workflow on (runs start from its trigger; parked runs go on), pauses it (no new runs;
   * open runs wait before their next step) or switches it off (no new runs; open runs are cancelled, their approvals
   * withdrawn). Webhook steps (not run yet) keep it from being switched on.
   */
  setStatus(ctx: TenantContext, id: string, version: number, to: 'active' | 'paused' | 'off') {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      if (w.status === 'retired') throw new ConflictException('This workflow is retired.');
      if (w.version !== version) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      const status = to === 'off' ? 'draft' : to;
      if (w.status === status) throw new ConflictException(to === 'active' ? 'It is already on.' : to === 'paused' ? 'It is already paused.' : 'It is already off.');
      if (to === 'paused' && w.status !== 'active') throw new ConflictException('Only a workflow that is on can be paused.');
      if (to === 'active') {
        if (!w.currentVersion) throw new ConflictException('Publish a version first.');
        const v = await tx.workflowVersion.findFirstOrThrow({ where: { organizationId: org, workflowId: id, version: w.currentVersion } });
        const steps = (v.definition as unknown as Definition).steps;
        if (steps.some((s) => s.kind === 'action' && s.action.type === 'webhook')) throw new ConflictException('Webhook steps run in a later release: this workflow cannot be switched on yet.');
      }
      // The runner's lock order (workflow, then run, then its moves): a move running now waits for this change instead of
      // deadlocking with it (a 500 on CI 7703d3860), and no run starts in between unseen.
      await tx.$queryRaw`SELECT id FROM workflows WHERE organization_id = ${org}::uuid AND id = ${id}::uuid FOR UPDATE`;
      const open = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM workflow_runs WHERE organization_id = ${org}::uuid AND workflow_id = ${id}::uuid AND status = ANY(${[...OPEN_RUN]}::text[]) ORDER BY id FOR UPDATE`;
      const runs = open.map((r) => r.id);
      if (to === 'active' && runs.length) {
        await tx.workflowRun.updateMany({ where: { organizationId: org, id: { in: runs }, status: 'paused' }, data: { status: 'running' } });
        await tx.workflowMove.updateMany({ where: { organizationId: org, runId: { in: runs }, status: 'parked' }, data: { status: 'pending', dueAt: new Date() } });
      } else if (to === 'paused' && runs.length) {
        await tx.workflowRun.updateMany({ where: { organizationId: org, id: { in: runs }, status: { in: ['queued', 'running', 'retry_wait'] } }, data: { status: 'paused' } });
        await tx.workflowMove.updateMany({ where: { organizationId: org, runId: { in: runs }, status: 'pending' }, data: { status: 'parked' } });
      } else if (to === 'off' && runs.length) await this.cancelRuns(tx, org, runs, 'The workflow was switched off.');
      const n = await tx.workflow.updateMany({ where: { organizationId: org, id, version }, data: { status, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      await audit(tx, c, 'workflow.status_changed', id, { from: w.status, to: status, openRuns: runs.length });
      return { id, status, version: version + 1 };
    });
  }

  private async cancelRuns(tx: Tx, org: string, runs: string[], why: string) {
    // Part 3: an approval a cancelled run was waiting for is withdrawn (nobody keeps a task for it).
    await this.runner.withdrawOpen(tx, org, runs, why);
    await tx.workflowWait.updateMany({ where: { organizationId: org, runId: { in: runs }, status: 'open' }, data: { status: 'cancelled' } });
    await tx.workflowMove.updateMany({ where: { organizationId: org, runId: { in: runs }, status: { in: ['pending', 'claimed', 'parked'] } }, data: { status: 'done', doneAt: new Date() } });
    await tx.workflowRun.updateMany({ where: { organizationId: org, id: { in: runs }, status: { in: [...OPEN_RUN] } }, data: { status: 'cancelled', error: why, finishedAt: new Date() } });
  }

  /**
   * Part 2: walks the draft over the scope's recent records (up to 10) and says what each step would do. Nothing is
   * changed, sent or started. A record the module keeps private shows that it was checked, never its path or values.
   */
  dryRun(ctx: TenantContext, id: string, can: { integrations: boolean }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      const h = this.handler(w.recordType);
      const { definition } = await this.parse(tx, org, h, w.scopeId, w.draft, true, can);
      const fields = await h.fields(tx, org, w.scopeId);
      const byId = new Map(definition.steps.map((s) => [s.id, s]));
      const words = (s: Step) => s.title || s.kind;
      const records = [];
      for (const recordId of await h.recent(tx, org, w.scopeId, 10)) {
        const l = await h.load(tx, org, recordId);
        if (!l) continue;
        if (l.hide) {
          records.push({ record: null, steps: [] });
          continue;
        }
        const steps: { id: string; title: string; kind: string; outcome: string }[] = [];
        let at = definition.start;
        while (at && steps.length < WF_LIMITS.steps) {
          const s = byId.get(at)!;
          if (s.kind === 'condition') {
            const e = evaluate(s.when, l.values, fields);
            steps.push({ id: s.id, title: words(s), kind: s.kind, outcome: e.pass ? 'Yes' : 'No' });
            at = e.pass ? s.then : s.else;
          } else if (s.kind === 'action') {
            steps.push({ id: s.id, title: words(s), kind: s.kind, outcome: `Would ${s.action.type.replace(/_/g, ' ')}` });
            at = s.next;
          } else if (s.kind === 'wait') {
            steps.push({ id: s.id, title: words(s), kind: s.kind, outcome: 'hours' in s.for ? `Would wait ${s.for.hours} hours (the rest is checked on today's values)` : `Would wait until ${s.for.until}` });
            at = s.next;
          } else if (s.kind === 'end') {
            steps.push({ id: s.id, title: words(s), kind: s.kind, outcome: s.outcome === 'done' ? 'Ends' : 'Stops' });
            at = null;
          } else if (s.kind === 'approval') {
            steps.push({ id: s.id, title: words(s), kind: s.kind, outcome: 'Would ask for approval (shown as if approved)' });
            at = s.next;
          } else {
            steps.push({ id: s.id, title: words(s), kind: s.kind, outcome: `Would wait for the event (up to ${s.within} hours; shown as if it came)` });
            at = s.next;
          }
        }
        records.push({ record: l.label, steps });
      }
      return { checked: records.length, records };
    });
  }

  /** No new runs from it again; open runs are cancelled; its versions and runs stay. */
  retire(ctx: TenantContext, id: string, version: number) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const w = await this.workflow(tx, org, id);
      if (w.status === 'retired') throw new ConflictException('This workflow is already retired.');
      const runs = (await tx.workflowRun.findMany({ where: { organizationId: org, workflowId: id, status: { in: [...OPEN_RUN] } }, select: { id: true } })).map((r) => r.id);
      if (runs.length) await this.cancelRuns(tx, org, runs, 'The workflow was retired.');
      const n = await tx.workflow.updateMany({ where: { organizationId: org, id, version }, data: { status: 'retired', version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this workflow since you opened it. Open it again.');
      await audit(tx, c, 'workflow.status_changed', id, { from: w.status, to: 'retired' });
      return { id, version: version + 1 };
    });
  }
}
