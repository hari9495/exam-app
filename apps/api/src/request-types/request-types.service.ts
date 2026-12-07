import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, tenantWide, type ScopeUser } from '../access/scope';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { RuleError } from '../rules-engine/conditions';
import { FIELD_TYPES, parseForm, type FormDef, type FormFieldType } from '../rules-engine/forms';
import { ApprovalsEngine } from '../workflow/approvals-engine.service';
import { CUSTOM_BUILT_IN, CUSTOM_STARTER, customPolicyKey, type PolicyStep } from '../workflow/approval-policies';
import { EFFECT_KINDS, EFFECT_LABEL, MAX_EFFECTS, REPEAT_SAFE, checkEffects, parseEffects, type Effect } from './effects';
import { RequestEffectsService } from './request-effects.service';

// Platform tools group 1 part 1 (PLT-24): a company's own request types for System admins (org.settings.manage). The
// form is the shared P18 forms engine (sections, typed fields, form rules on the P19 rule language: data checked by
// parseForm with its limits, never code). The draft is edited freely; Publish freezes it as the next version (a request
// keeps the version it was made with). The approval route is the approval policy 'custom.<id>' (PLT-12 editor); until a
// policy is saved, the starter route applies. Every request is kept as a record; part 3 adds up to three effects from an
// allow-list (effects.ts: a desk task, a document asked for, a pay input Payroll checks; pay never directly), frozen with
// each version and run once when a request is approved (request-effects.service.ts). Every write is audited.

export const MAX_TYPES = 50;
/** The desk's own pickers (a device from the asset register, a business application) stay with the desk. */
export const ALLOWED_FIELD_TYPES = FIELD_TYPES.filter((t) => t !== 'asset' && t !== 'app' && t !== 'record');
const TYPE_LABEL: Record<string, string> = {
  text: 'Short text', textarea: 'Long text', number: 'Number', email: 'Email', phone: 'Phone', url: 'Web address', date: 'Date', choice: 'Pick one',
  multi_choice: 'Pick several', checkbox: 'Tick box', person: 'Person', location: 'Location', cost_centre: 'Cost centre', formula: 'Formula', separator: 'Divider', file: 'A file (checked for viruses)',
};
const APPROVER_WORDS: Record<string, string> = { manager: 'Reporting manager', manager_2: "Manager's manager", hr: 'HR', users: 'Named people', group: 'A group', key_holders: 'Key holders', chain_grade: 'Up the chain to a grade', chain_limit: 'Up the chain to an approval limit', hiring_manager: 'Hiring manager' };

export interface TypeInput {
  name: string;
  description?: string | null;
  risk: 'low' | 'normal' | 'high';
  raisedBy: 'self' | 'self_proxy';
  mobile: boolean;
  attachments: boolean;
  form: unknown;
  effects?: unknown;
}

const audit = (tx: Tx, c: CompanyContext, action: string, id: string, metadata: Record<string, unknown>) =>
  AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action, entityType: 'request_type', entityId: id, metadata });
const fieldCount = (f: FormDef) => f.sections.flatMap((s) => s.fields).filter((x) => x.type !== 'separator').length;
const formOf = (j: Prisma.JsonValue) => j as unknown as FormDef;
/** JSON with keys in order (jsonb stores keys in its own order), to compare a draft with a version. */
const canonical = (x: unknown): string => (Array.isArray(x) ? `[${x.map(canonical).join(',')}]` : x && typeof x === 'object' ? `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canonical((x as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(x));
const settingsOf = (r: { name: string; description: string | null; risk: string; raisedBy: string; mobile: boolean; attachments: boolean; effect: string; effects: Prisma.JsonValue }) => ({ name: r.name, description: r.description, risk: r.risk, raisedBy: r.raisedBy, mobile: r.mobile, attachments: r.attachments, effect: r.effect, effects: (r.effects ?? []) as unknown as Effect[] });

/** The admin's form, checked by the forms engine and limited to the field types a request type may use. */
export function checkTypeForm(input: unknown): FormDef {
  let form: FormDef;
  try {
    form = parseForm(input, { allowFiles: true });
  } catch (e) {
    if (e instanceof RuleError) throw new BadRequestException(e.message);
    throw e;
  }
  for (const f of form.sections.flatMap((s) => s.fields)) {
    if (!(ALLOWED_FIELD_TYPES as readonly FormFieldType[]).includes(f.type)) throw new BadRequestException(`"${f.label}": a request type cannot use this kind of field.`);
  }
  return form;
}

@Injectable()
export class RequestTypesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: ApprovalsEngine,
    private readonly effects: RequestEffectsService,
  ) {}

  /** A request type is company-wide: only a holder of the settings key for the whole company may change one. */
  async companyWide(user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, ['org.settings.manage']);
    if (!tenantWide(v, 'org.settings.manage')) throw new ForbiddenException('Request types are company-wide. Ask a System admin who holds the settings key for the whole company.');
  }

  /**
   * Every company type routes as 'custom.<id>' through one handler. The decision is kept with the request; when it is
   * approved, the effects of the request's version are queued in the same transaction (once per request and effect)
   * and run once it is saved. A rejected request runs nothing.
   */
  onModuleInit() {
    this.engine.register({
      key: 'custom.*',
      label: 'Company request',
      risk: 'normal',
      autoActions: false,
      cardPreview: async () => 'neutral',
      requesterLink: (r) => `/yx/me/requests/custom/${r.subjectId}`,
      onDecided: async (tx, req, outcome, afterCommit) => {
        if (outcome !== 'approved' || req.subjectType !== 'custom_request') return;
        if (await this.effects.queue(tx, req.organizationId, req.subjectId)) afterCommit?.(() => this.effects.runQueued(req.organizationId, req.subjectId));
      },
    });
  }

  /** What the effect step offers: the company's published desk items, document types and pay components. */
  private async effectOptions(tx: Tx, org: string) {
    const items = await tx.sdCatalogItem.findMany({ where: { organizationId: org, state: 'published' }, orderBy: { name: 'asc' }, take: 200, select: { id: true, name: true } });
    const docs = new Map<string, string>();
    for (const d of await tx.documentType.findMany({ where: { active: true, OR: [{ organizationId: null }, { organizationId: org }] }, orderBy: [{ organizationId: { sort: 'asc', nulls: 'first' } }], take: 300, select: { key: true, name: true } })) docs.set(d.key, d.name);
    const comps = await tx.payComponent.findMany({ where: { organizationId: org, status: 'active', statutory: null, kind: { in: ['earning', 'deduction', 'reimbursement'] } }, orderBy: { name: 'asc' }, take: 300, select: { code: true, name: true } });
    return {
      max: MAX_EFFECTS,
      kinds: EFFECT_KINDS.map((k) => ({ value: k, label: EFFECT_LABEL[k], repeatSafe: REPEAT_SAFE[k] })),
      deskItems: items.map((i) => ({ value: i.id, label: i.name })),
      documentTypes: [...docs].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
      payComponents: comps.map((p) => ({ value: p.code, label: `${p.name} (${p.code})` })),
    };
  }

  private async type(tx: Tx, org: string, id: string) {
    const t = await tx.requestType.findFirst({ where: { organizationId: org, id } });
    if (!t) throw new NotFoundException('No such request type.');
    return t;
  }

  /** The route in words: the saved policy's steps, or the starter route. */
  private async route(tx: Tx, org: string, id: string) {
    const p = await tx.approvalPolicy.findFirst({ where: { organizationId: org, requestType: customPolicyKey(id) } });
    const steps = (p ? (p.steps as unknown as PolicyStep[]) : CUSTOM_STARTER).map((s) => ({ name: s.name, approver: APPROVER_WORDS[s.approver] ?? s.approver }));
    const rules = p && Array.isArray(p.rules) ? (p.rules as unknown[]).length : 0;
    return { policyKey: customPolicyKey(id), starter: !p, words: p ? steps.map((s) => s.name).join(' → ') : CUSTOM_BUILT_IN, steps, rules, policyVersion: p?.version ?? 0 };
  }

  list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const rows = await tx.requestType.findMany({ where: { organizationId: org }, orderBy: [{ status: 'asc' }, { name: 'asc' }], take: MAX_TYPES * 2 });
      const users = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: rows.flatMap((r) => (r.updatedBy ? [r.updatedBy] : [])) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const policies = new Map((await tx.approvalPolicy.findMany({ where: { organizationId: org, requestType: { in: rows.map((r) => customPolicyKey(r.id)) } } })).map((p) => [p.requestType, p]));
      return {
        limit: MAX_TYPES,
        used: rows.filter((r) => r.status !== 'retired').length,
        types: rows.map((r) => {
          const p = policies.get(customPolicyKey(r.id));
          return {
            id: r.id,
            name: r.name,
            status: r.status,
            publishedVersion: r.publishedVersion,
            fields: fieldCount(formOf(r.draft)),
            risk: r.risk,
            route: p ? (p.steps as unknown as PolicyStep[]).map((s) => s.name).join(' → ') : 'Reporting manager → HR',
            updatedBy: (r.updatedBy && users.get(r.updatedBy)) || '',
            updatedAt: r.updatedAt,
            version: r.version,
          };
        }),
      };
    });
  }

  create(ctx: TenantContext, input: { name: string; description?: string | null }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const name = input.name.trim();
      if ((await tx.requestType.count({ where: { organizationId: org, status: { not: 'retired' } } })) >= MAX_TYPES) throw new ConflictException(`A company keeps up to ${MAX_TYPES} request types. Retire one first.`);
      if (await tx.requestType.findFirst({ where: { organizationId: org, name: { equals: name, mode: 'insensitive' } }, select: { id: true } })) throw new ConflictException('A request type with this name exists. Pick another name.');
      const t = await tx.requestType.create({ data: { organizationId: org, name, description: input.description?.trim() || null, createdBy: c.userId ?? null, updatedBy: c.userId ?? null } });
      await audit(tx, c, 'request_type.created', t.id, { name });
      return { id: t.id };
    });
  }

  get(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const t = await this.type(tx, org, id);
      const versions = await tx.requestTypeVersion.findMany({ where: { organizationId: org, typeId: id }, orderBy: { version: 'desc' }, take: 50 });
      const ids = [...new Set([...versions.flatMap((v) => (v.publishedBy ? [v.publishedBy] : [])), ...(t.updatedBy ? [t.updatedBy] : [])])];
      const names = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const live = versions.find((v) => v.version === t.publishedVersion);
      return {
        id: t.id,
        ...settingsOf(t),
        status: t.status,
        publishedVersion: t.publishedVersion,
        version: t.version,
        form: formOf(t.draft),
        /** The draft differs from the published version (Publish makes the next version). */
        changed: !live || canonical({ form: live.form, settings: live.settings }) !== canonical({ form: t.draft, settings: settingsOf(t) }),
        versions: versions.map((v) => ({ version: v.version, publishedAt: v.publishedAt, publishedBy: (v.publishedBy && names.get(v.publishedBy)) || '', fields: fieldCount(formOf(v.form)) })),
        route: await this.route(tx, org, id),
        fieldTypes: ALLOWED_FIELD_TYPES.map((x) => ({ value: x, label: TYPE_LABEL[x] ?? x })),
        effectOptions: await this.effectOptions(tx, org),
        updatedBy: (t.updatedBy && names.get(t.updatedBy)) || '',
        updatedAt: t.updatedAt,
      };
    });
  }

  /** Saves the draft (the version guards against two people editing at once). A retired type cannot change. */
  save(ctx: TenantContext, id: string, version: number, input: TypeInput) {
    const form = checkTypeForm(input.form);
    const effects = parseEffects(input.effects);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      await checkEffects(tx, org, effects, form);
      const t = await this.type(tx, org, id);
      if (t.status === 'retired') throw new ConflictException('This request type is retired. It cannot change.');
      const name = input.name.trim();
      if (await tx.requestType.findFirst({ where: { organizationId: org, name: { equals: name, mode: 'insensitive' }, NOT: { id } }, select: { id: true } })) throw new ConflictException('A request type with this name exists. Pick another name.');
      const data = { name, description: input.description?.trim() || null, risk: input.risk, raisedBy: input.raisedBy, mobile: input.mobile, attachments: input.attachments, draft: form as unknown as Prisma.InputJsonValue, effects: effects as unknown as Prisma.InputJsonValue };
      const n = await tx.requestType.updateMany({ where: { organizationId: org, id, version }, data: { ...data, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this request type since you opened it. Open it again.');
      await audit(tx, c, 'request_type.draft_saved', id, { name, fields: fieldCount(form), risk: input.risk, raisedBy: input.raisedBy, effects: effects.map((e) => e.kind) });
      return { id, version: version + 1 };
    });
  }

  /** Freezes the draft as the next version and makes it the one people raise. */
  publish(ctx: TenantContext, id: string, version: number) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const t = await this.type(tx, org, id);
      if (t.status === 'retired') throw new ConflictException('This request type is retired. It cannot be published.');
      if (t.version !== version) throw new ConflictException('Someone changed this request type since you opened it. Open it again.');
      const form = checkTypeForm(t.draft); // checked again: what is frozen must be valid today
      if (!fieldCount(form)) throw new BadRequestException('Add at least one field before you publish.');
      const effects = parseEffects(t.effects);
      await checkEffects(tx, org, effects, form); // the items, types and components must still be there today
      const next = (t.publishedVersion ?? 0) + 1;
      await tx.requestTypeVersion.create({ data: { organizationId: org, typeId: id, version: next, form: form as unknown as Prisma.InputJsonValue, settings: settingsOf(t) as unknown as Prisma.InputJsonValue, publishedBy: c.userId ?? null } });
      const n = await tx.requestType.updateMany({ where: { organizationId: org, id, version }, data: { status: 'published', publishedVersion: next, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this request type since you opened it. Open it again.');
      await audit(tx, c, 'request_type.published', id, { version: next, fields: fieldCount(form), effects: effects.map((e) => e.kind) });
      return { id, publishedVersion: next, version: version + 1 };
    });
  }

  /** People can no longer raise it; its versions (and requests made with them) stay. */
  retire(ctx: TenantContext, id: string, version: number) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const t = await this.type(tx, org, id);
      if (t.status === 'retired') throw new ConflictException('This request type is already retired.');
      if (t.status === 'draft') throw new ConflictException('A draft that was never published has nothing to retire.');
      const n = await tx.requestType.updateMany({ where: { organizationId: org, id, version }, data: { status: 'retired', version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone changed this request type since you opened it. Open it again.');
      await audit(tx, c, 'request_type.retired', id, { publishedVersion: t.publishedVersion });
      return { id, version: version + 1 };
    });
  }
}
