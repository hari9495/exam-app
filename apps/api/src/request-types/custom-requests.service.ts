import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, inScopeSql, tenantWide, type ScopeUser, type Viewer } from '../access/scope';
import { FilesService } from '../documents/files.service';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { checkAnswers, formSchema, summarise, type Answers, type FormDef } from '../rules-engine/forms';
import { ApprovalsEngine } from '../workflow/approvals-engine.service';
import { customPolicyKey } from '../workflow/approval-policies';
import { hrApprovers } from '../time/time-core';
import { ANSWER_KEYS, answerAccessFor, answersFor, fieldsFor, splitAnswers } from './answer-access';
import { RequestEffectsService } from './request-effects.service';

// Platform tools group 1 part 2: raising a company request type. Anyone with an employee record in the company raises a
// published type for themselves; a type open to "HR on their behalf" may be raised for someone else by a holder of
// request.raise_on_behalf for that person. The answers are checked by the forms engine on the published version the
// person saw (a changed form is refused, so a request keeps the version it was made with); people, locations and cost
// centres must be the company's; files are the person's own uploads through the upload pipeline (scanned before anyone
// opens them). Sensitive answers follow P02 (answer-access.ts, one place). The route is the approval policy of the type
// ('custom.<id>', the starter route until one is saved); My requests and Approvals show it like a built-in request.

export const FILE_AREA = 'custom-request';
export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] as const;
const PROXY_KEY = 'request.raise_on_behalf';
const SETTINGS_KEY = 'org.settings.manage';
const KEYS = [PROXY_KEY, SETTINGS_KEY, ...ANSWER_KEYS];
const nameOf = (e: { preferredName: string | null; givenName: string; familyName: string | null }) => [e.preferredName || e.givenName, e.familyName].filter(Boolean).join(' ');
const audit = (tx: Tx, c: CompanyContext, action: string, id: string, metadata: Record<string, unknown>) =>
  AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action, entityType: 'custom_request', entityId: id, metadata });

@Injectable()
export class CustomRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: ApprovalsEngine,
    private readonly files: FilesService,
    private readonly effects: RequestEffectsService,
  ) {}

  viewer(user: ScopeUser): Promise<Viewer> {
    return buildViewer(this.prisma, this.tenantPrisma, user, KEYS);
  }

  private async me(tx: Tx, c: CompanyContext, v: Viewer) {
    return v.userId ? tx.employee.findFirst({ where: { organizationId: c.organizationId, userId: v.userId }, select: { id: true, personId: true } }) : null;
  }

  private async proxyCovers(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string, own: string | null) {
    const [r] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT (${inScopeSql(c, v, PROXY_KEY, Prisma.sql`${employeeId}::uuid`, Prisma.sql`${todayIst()}::date`, own)}) AS ok`;
    return Boolean(r?.ok);
  }

  private async published(tx: Tx, org: string, id: string) {
    const t = await tx.requestType.findFirst({ where: { organizationId: org, id, status: 'published' } });
    if (!t || !t.publishedVersion) throw new NotFoundException('This request type is not open for requests.');
    const v = await tx.requestTypeVersion.findFirstOrThrow({ where: { organizationId: org, typeId: id, version: t.publishedVersion } });
    return { t, v, form: v.form as unknown as FormDef };
  }

  /** The published types this person may raise, for the "+ New" picker. */
  types(ctx: TenantContext, v: Viewer) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const me = await this.me(tx, c, v);
      const rows = await tx.requestType.findMany({ where: { organizationId: c.organizationId, status: 'published' }, orderBy: { name: 'asc' }, take: 50 });
      const proxy = (v.scopes.get(PROXY_KEY) ?? []).length > 0;
      return {
        types: rows
          .filter((r) => me || (r.raisedBy === 'self_proxy' && proxy))
          .map((r) => ({ id: r.id, name: r.name, description: r.description, version: r.publishedVersion!, mobile: r.mobile, forOthers: r.raisedBy === 'self_proxy' && proxy, forSelf: Boolean(me) })),
      };
    });
  }

  /** One published type's form (the version a request made now is made with). */
  type(ctx: TenantContext, v: Viewer, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { t, v: ver, form } = await this.published(tx, c.organizationId, id);
      const me = await this.me(tx, c, v);
      const forOthers = t.raisedBy === 'self_proxy' && (v.scopes.get(PROXY_KEY) ?? []).length > 0;
      if (!me && !forOthers) throw new NotFoundException('This request type is not open for requests.');
      return { id: t.id, name: t.name, description: t.description, version: ver.version, form, attachments: t.attachments, forSelf: Boolean(me), forOthers };
    });
  }

  /** People this person may raise a request for (HR on their behalf), by name. */
  onBehalf(ctx: TenantContext, v: Viewer, q: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(v.scopes.get(PROXY_KEY) ?? []).length) return [];
      const own = (await this.me(tx, c, v))?.id ?? null;
      const like = `%${q.trim().slice(0, 60)}%`;
      const rows = await tx.$queryRaw<{ personId: string; name: string }[]>`
        SELECT e.person_id::text AS "personId", concat_ws(' ', coalesce(e.preferred_name, e.given_name), e.family_name) AS name
        FROM employees e
        WHERE e.organization_id = ${c.organizationId}::uuid
          AND concat_ws(' ', e.given_name, e.preferred_name, e.family_name) ILIKE ${like}
          AND (${inScopeSql(c, v, PROXY_KEY, Prisma.sql`e.id`, Prisma.sql`${todayIst()}::date`, own)})
        ORDER BY 2 LIMIT 20`;
      return rows.map((r) => ({ id: r.personId, label: r.name, detail: null }));
    });
  }

  /** Live lists for the form's pickers: colleagues (name only), the company's locations and cost centres. */
  pick(ctx: TenantContext, kind: string, q: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const query = q.trim().slice(0, 60);
      const has = query ? { contains: query, mode: 'insensitive' as const } : undefined;
      if (kind === 'people') {
        const rows = await tx.employee.findMany({ where: { organizationId: org, ...(has ? { OR: [{ givenName: has }, { familyName: has }, { preferredName: has }] } : {}) }, select: { personId: true, givenName: true, familyName: true, preferredName: true }, orderBy: { givenName: 'asc' }, take: 20 });
        return rows.map((r) => ({ id: r.personId, label: nameOf(r), detail: null }));
      }
      if (kind === 'locations') return (await tx.location.findMany({ where: { organizationId: org, archivedAt: null, ...(has ? { name: has } : {}) }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 20 })).map((r) => ({ id: r.id, label: r.name, detail: null }));
      if (kind === 'cost-centres') return (await tx.costCentre.findMany({ where: { organizationId: org, archivedAt: null, ...(has ? { OR: [{ name: has }, { code: has }] } : {}) }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' }, take: 20 })).map((r) => ({ id: r.id, label: `${r.code} · ${r.name}`, detail: null }));
      throw new BadRequestException('Choose people, locations or cost centres.');
    });
  }

  /** A file for a form answer: stored and scanned by the upload pipeline; the answer is its id. */
  async upload(ctx: TenantContext, file: { name: string; data: Buffer } | null) {
    if (!file?.data?.length) throw new BadRequestException('Choose a file to attach.');
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!c.userId) throw new ForbiddenException('Sign in to attach a file.');
      const f = await this.files.storeIn(tx, c, { area: FILE_AREA, name: file.name, data: file.data, allowedMime: FILE_TYPES, maxMb: 10, via: 'self' });
      return { id: f.id, name: f.fileName };
    });
    void this.files.scan(ctx.organizationId!, out.id).catch(() => undefined);
    return out;
  }

  /** The ids on the form are the company's own: people (persons), locations and cost centres; files the person's own. */
  private async checkIds(tx: Tx, c: CompanyContext, form: FormDef, values: Answers) {
    const org = c.organizationId;
    const errors: Record<string, string> = {};
    for (const f of form.sections.flatMap((s) => s.fields)) {
      const id = values[f.key];
      if (typeof id !== 'string') continue;
      let ok = true;
      if (f.type === 'person') ok = Boolean(await tx.employee.findFirst({ where: { organizationId: org, personId: id }, select: { id: true } }));
      else if (f.type === 'location') ok = Boolean(await tx.location.findFirst({ where: { organizationId: org, id, archivedAt: null }, select: { id: true } }));
      else if (f.type === 'cost_centre') ok = Boolean(await tx.costCentre.findFirst({ where: { organizationId: org, id, archivedAt: null }, select: { id: true } }));
      else if (f.type === 'file') {
        const file = await tx.file.findFirst({ where: { organizationId: org, id, area: FILE_AREA, uploadedBy: c.userId ?? undefined }, select: { scanStatus: true } });
        if (!file) ok = false;
        else if (file.scanStatus === 'infected') errors[f.key] = 'This file failed the virus check. Attach another one.';
      } else continue;
      if (!ok) errors[f.key] = f.type === 'file' ? 'Attach a file you uploaded for this request.' : 'Choose from the list.';
    }
    return errors;
  }

  /** Names for the ids answered (people, locations, cost centres, files), so the summary never shows a raw id. */
  private async namesOf(tx: Tx, org: string, form: FormDef, values: Answers) {
    const by = (type: string) => form.sections.flatMap((s) => s.fields).filter((f) => f.type === type).map((f) => values[f.key]).filter((x): x is string => typeof x === 'string');
    const names = new Map<string, string>();
    for (const e of await tx.employee.findMany({ where: { organizationId: org, personId: { in: by('person') } }, select: { personId: true, givenName: true, familyName: true, preferredName: true } })) names.set(e.personId, nameOf(e));
    for (const l of await tx.location.findMany({ where: { organizationId: org, id: { in: by('location') } }, select: { id: true, name: true } })) names.set(l.id, l.name);
    for (const cc of await tx.costCentre.findMany({ where: { organizationId: org, id: { in: by('cost_centre') } }, select: { id: true, name: true, code: true } })) names.set(cc.id, `${cc.code} · ${cc.name}`);
    for (const f of await tx.file.findMany({ where: { organizationId: org, id: { in: by('file') } }, select: { id: true, fileName: true } })) names.set(f.id, f.fileName);
    return names;
  }

  /** Raises a request with the published version the person saw; its route is the type's approval policy. */
  async submit(ctx: TenantContext, v: Viewer, input: { typeId: string; version: number; answers: unknown; personId?: string | null }) {
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (!c.userId || v.actingForOther) throw new ForbiddenException('Raise requests as yourself.');
      const { t, v: ver, form } = await this.published(tx, org, input.typeId);
      if (ver.version !== input.version) throw new ConflictException({ statusCode: 409, code: 'FORM_CHANGED', message: 'This form changed since you opened it. Open it again: your answers are checked against the new one.', version: ver.version });
      const me = await this.me(tx, c, v);
      let person = me;
      if (input.personId && input.personId !== me?.personId) {
        if (t.raisedBy !== 'self_proxy') throw new ForbiddenException('People raise this request only for themselves.');
        const emp = await tx.employee.findFirst({ where: { organizationId: org, personId: input.personId }, select: { id: true, personId: true, userId: true } });
        if (!emp || !(await this.proxyCovers(tx, c, v, emp.id, me?.id ?? null))) throw new ForbiddenException('You cannot raise requests for this person.');
        person = emp;
      }
      if (!person) throw new ForbiddenException('Only people with an employee record raise requests.');
      const subject = await tx.employee.findFirstOrThrow({ where: { organizationId: org, id: person.id }, select: { userId: true, givenName: true, familyName: true, preferredName: true } });
      const { values, errors } = checkAnswers(form, input.answers);
      Object.assign(errors, await this.checkIds(tx, c, form, values));
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, code: 'ANSWERS', message: 'Some answers need a fix.', errors });
      const { open, sensitive } = splitAnswers(form, values);
      const row = await tx.customRequest.create({ data: { organizationId: org, typeId: t.id, version: ver.version, personId: person.personId, requesterUserId: subject.userId, raisedByUserId: c.userId, answers: open as Prisma.InputJsonValue, sensitiveAnswers: sensitive as Prisma.InputJsonValue } });
      // What approvers see: the answers, never a Sensitive one (summarise leaves them out), with names for ids.
      const names = await this.namesOf(tx, org, form, open);
      const fields = formSchema(form).filter((f) => !f.key.startsWith('requester.') && !splitAnswersKeys(form).has(f.key));
      const sub = await this.engine.submit(tx, c, {
        type: customPolicyKey(t.id),
        subjectType: 'custom_request',
        subjectId: row.id,
        title: subject.userId === c.userId ? t.name : `${t.name} for ${nameOf(subject)}`,
        summary: summarise(form, open, names).slice(0, 12),
        subjectPersonId: person.personId,
        requesterUserId: subject.userId,
        raisedByUserId: c.userId,
        steps: [],
        payload: Object.fromEntries(Object.entries(open).filter(([, x]) => typeof x === 'string' || typeof x === 'number')) as Record<string, string | number>,
        payloadFields: fields,
        fallbackUserIds: await hrApprovers(tx, org, person.id, todayIst(), c.userId),
        alwaysRoute: true,
        ...(t.risk === 'high' ? { risk: 'high' as const } : {}),
      });
      await tx.customRequest.update({ where: { id: row.id }, data: { wfRequestId: sub.id } });
      // Audited with the field keys and version, never the answers.
      await audit(tx, c, 'custom_request.submitted', row.id, { typeId: t.id, version: ver.version, fields: Object.keys(values), forOther: subject.userId !== c.userId });
      return { id: row.id, requestId: sub.id, notices: sub.notices };
    });
    await this.engine.send(ctx, out.notices);
    return { id: out.id, requestId: out.requestId };
  }

  /** One request with the answers this viewer may read (P02); 404 for anyone without a part in it. */
  get(ctx: TenantContext, v: Viewer, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const row = await tx.customRequest.findFirst({ where: { organizationId: org, id } });
      if (!row) throw new NotFoundException('Not found.');
      const access = await answerAccessFor(tx, c, v, row);
      if (access === 'none') throw new NotFoundException('Not found.');
      const t = await tx.requestType.findFirstOrThrow({ where: { organizationId: org, id: row.typeId }, select: { name: true } });
      const ver = await tx.requestTypeVersion.findFirstOrThrow({ where: { organizationId: org, typeId: row.typeId, version: row.version } });
      const form = fieldsFor(ver.form as unknown as FormDef, access);
      const answers = answersFor(row, access);
      const wf = row.wfRequestId ? await tx.wfRequest.findFirst({ where: { organizationId: org, id: row.wfRequestId }, select: { status: true } }) : null;
      // Only the answers of file fields are file ids (other answers are words, numbers or other ids).
      const files = form.sections.flatMap((x) => x.fields).filter((f) => f.type === 'file').map((f) => answers[f.key]).filter((x): x is string => typeof x === 'string');
      const fileNames = Object.fromEntries((await tx.file.findMany({ where: { organizationId: org, id: { in: files }, area: FILE_AREA }, select: { id: true, fileName: true, scanStatus: true } })).map((f) => [f.id, { name: f.fileName, scan: f.scanStatus }]));
      const emp = await tx.employee.findFirst({ where: { organizationId: org, personId: row.personId }, select: { givenName: true, familyName: true, preferredName: true } });
      // Part 3: what the approval did. Retry is for a System admin (company-wide), on a kind that is safe to repeat.
      const admin = tenantWide(v, SETTINGS_KEY) && !v.actingForOther;
      const effects = (await this.effects.forRequest(tx, org, row.id)).map((e) => ({ ...e, retry: e.retry && admin }));
      return { id: row.id, type: t.name, version: row.version, person: emp ? nameOf(emp) : '', status: wf?.status ?? 'pending', effectFailed: effects.some((e) => e.status === 'failed'), effects, submittedAt: row.createdAt, form, answers, names: Object.fromEntries(await this.namesOf(tx, org, form, answers)), files: fileNames, sensitiveHidden: access !== 'all' };
    });
  }

  /** A file answered on a request: only for a viewer who may read that answer, and only once it is clean. */
  async file(ctx: TenantContext, v: Viewer, id: string, fileId: string) {
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await tx.customRequest.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!r) throw new NotFoundException('Not found.');
      const access = await answerAccessFor(tx, c, v, r);
      const ver = await tx.requestTypeVersion.findFirstOrThrow({ where: { organizationId: c.organizationId, typeId: r.typeId, version: r.version } });
      const answers = answersFor(r, access);
      const fileKeys = (ver.form as unknown as FormDef).sections.flatMap((s) => s.fields).filter((f) => f.type === 'file').map((f) => f.key);
      if (!fileKeys.some((k) => answers[k] === fileId)) throw new NotFoundException('Not found.');
      const f = await tx.file.findFirst({ where: { organizationId: c.organizationId, id: fileId, area: FILE_AREA } });
      if (!f) throw new NotFoundException('Not found.');
      await audit(tx, c, 'custom_request.file_opened', r.id, { fileId, sha256: f.sha256 });
      return f;
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }
}

/** The keys of the Sensitive fields: never a value the route may test (they are not sent to the engine). */
function splitAnswersKeys(def: FormDef): Set<string> {
  return new Set(def.sections.flatMap((s) => s.fields).filter((f) => f.sensitive).map((f) => f.key));
}
