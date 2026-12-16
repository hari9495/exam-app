import { BadRequestException, ConflictException, ForbiddenException, GoneException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'crypto';
import { AuditService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, tenantWide, type ScopeUser } from '../access/scope';
import { keyedHash } from '../common/keyed-hash';
import { CustomObjectsService, OBJECT_FILE_TYPES } from '../custom-objects/custom-objects.service';
import { isProtected, parseObjectDefinition } from '../custom-objects/object-rules';
import { FilesService } from '../documents/files.service';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { settingFor } from '../people/probation';
import { CustomRequestsService, FILE_AREA as REQUEST_FILE_AREA } from '../request-types/custom-requests.service';
import { checkAnswers, type FormDef, type FormField } from '../rules-engine/forms';

const SETTINGS = 'org.settings.manage';
export const WEBFORMS_SETTING = 'custom.webforms.enabled';
export const WEB_FORM_AREA = 'web-form';
const OBJECT_FILE_AREA = 'custom-object';
const ZERO = '00000000-0000-0000-0000-000000000000';
/** Answers a stranger may give: the form's own words and choices, never a lookup of company data (people, places, records). */
export const PUBLIC_TYPES = ['text', 'textarea', 'number', 'email', 'phone', 'url', 'date', 'choice', 'multi_choice', 'checkbox', 'file'] as const;
export const WEB_FORM_LIMITS = { fileMb: 2, files: 3, perFormPerHour: 100, minFillMs: 3_000, maxRenderAgeMs: 24 * 3_600_000 } as const;
const NO_FORM = 'No such form.';
const CLOSED = 'This form is no longer taking responses.';
const me = (u: { userId?: string }) => u.userId as string;

export interface WebFormInput {
  name: string;
  targetKind: 'object' | 'request_type';
  targetId: string;
  fieldKeys: string[];
  consentText: string;
  privacyText: string;
  endsOn?: string | null;
  responseLimit?: number | null;
}
export interface PublicEntry {
  answers?: unknown;
  consent?: boolean;
  renderToken: string;
  files?: { ref: string; name: string; data: string }[];
  website?: string;
}
type Target = { kind: 'object' | 'request_type'; id: string; label: string; key?: string; version: number; fields: FormField[]; required: string[] };

/** The signed time a form was shown: "<ms>.<hmac>" (a keyed hash of the form and the time; no state kept). */
export function renderToken(formId: string, at = Date.now()) {
  return `${at}.${keyedHash('web-form-render', `${formId}.${at}`)}`;
}
/** 'ok', 'fast' (sent sooner than a person can fill it: a bot) or 'bad' (tampered or too old). */
export function checkRender(formId: string, token: string, now = Date.now()): 'ok' | 'fast' | 'bad' {
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(token ?? '');
  if (!m) return 'bad';
  const want = Buffer.from(keyedHash('web-form-render', `${formId}.${m[1]}`));
  if (!timingSafeEqual(want, Buffer.from(m[2]))) return 'bad';
  const age = now - Number(m[1]);
  if (age < 0 || age > WEB_FORM_LIMITS.maxRenderAgeMs) return 'bad';
  return age < WEB_FORM_LIMITS.minFillMs ? 'fast' : 'ok';
}

/**
 * Answer 3332 (2): web forms. A System Admin publishes a public link (or a website embed) that sends entries for a custom
 * object or a request type: the fields they pick (never a lookup), consent and privacy text, an end date or a response
 * limit. The public side sees the form's own labels only and gets a plain "received". Every entry waits "to review";
 * accepting makes the real record through the records or requests service as the reviewer (their rights, never more).
 */
@Injectable()
export class WebFormsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
    private readonly objects: CustomObjectsService,
    private readonly requests: CustomRequestsService,
  ) {}

  private async admin(user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [SETTINGS]);
    if (!tenantWide(v, SETTINGS) || v.actingForOther) throw new ForbiddenException('Web forms are company-wide. Ask a System admin who holds the settings key for the whole company.');
  }

  private on(tx: Tx, c: CompanyContext) {
    return settingFor(tx, c, WEBFORMS_SETTING, { legalEntityId: ZERO }).then((v) => v === 'on');
  }

  /** The fields a stranger may fill: the form's own kinds of answer, never Sensitive, Confidential or Special ones. */
  private publicOf(fields: FormField[], hidden: Set<string>) {
    return fields.filter((f) => (PUBLIC_TYPES as readonly string[]).includes(f.type) && !f.sensitive && !hidden.has(f.key));
  }

  /** Custom objects (active) and request types HR may raise for someone (published), with their public fields. */
  private async targets(tx: Tx, org: string): Promise<Target[]> {
    const out: Target[] = [];
    for (const o of await tx.customObject.findMany({ where: { organizationId: org, status: 'active', publishedVersion: { not: null } }, orderBy: { label: 'asc' } })) {
      const v = await tx.customObjectVersion.findFirst({ where: { organizationId: org, objectId: o.id, version: o.publishedVersion! } });
      if (!v) continue;
      const def = parseObjectDefinition(v.definition);
      const all = def.form.sections.flatMap((s) => s.fields);
      const fields = this.publicOf(all, new Set(def.fields.filter((f) => isProtected(f)).map((f) => f.key)));
      out.push({ kind: 'object', id: o.id, key: o.key, label: o.pluralLabel, version: o.publishedVersion!, fields, required: all.filter((f) => f.required).map((f) => f.key) });
    }
    for (const t of await tx.requestType.findMany({ where: { organizationId: org, status: 'published', raisedBy: 'self_proxy', publishedVersion: { not: null } }, orderBy: { name: 'asc' } })) {
      const v = await tx.requestTypeVersion.findFirst({ where: { organizationId: org, typeId: t.id, version: t.publishedVersion! } });
      if (!v) continue;
      const all = (v.form as unknown as FormDef).sections.flatMap((s) => s.fields);
      out.push({ kind: 'request_type', id: t.id, label: t.name, version: t.publishedVersion!, fields: this.publicOf(all, new Set()), required: all.filter((f) => f.required).map((f) => f.key) });
    }
    return out;
  }

  private async target(tx: Tx, org: string, kind: string, id: string) {
    return (await this.targets(tx, org)).find((t) => t.kind === kind && t.id === id) ?? null;
  }

  private async checkInput(tx: Tx, org: string, x: WebFormInput) {
    const t = await this.target(tx, org, x.targetKind, x.targetId);
    if (!t) throw new BadRequestException('Choose a switched-on custom object, or a published request type that HR may raise for someone.');
    const keys = [...new Set(x.fieldKeys)];
    const offered = new Set(t.fields.map((f) => f.key));
    if (!keys.length || keys.some((k) => !offered.has(k))) throw new BadRequestException('Choose the fields from the list. Lookups of company data and sensitive fields cannot be on a public form.');
    const missing = t.required.filter((k) => !keys.includes(k));
    if (missing.length) throw new BadRequestException(`${t.label} needs these fields answered, so they must be on the form: ${missing.map((k) => t.fields.find((f) => f.key === k)?.label ?? k).join(', ')}. A required lookup cannot be on a public form.`);
    if (!x.endsOn && !x.responseLimit) throw new BadRequestException('Set an end date or a response limit.');
    if (x.endsOn && x.endsOn < todayIst()) throw new BadRequestException('Choose an end date from today on.');
    return keys;
  }

  private shape(f: { id: string; name: string; targetKind: string; targetId: string; fieldKeys: string[]; consentText: string; privacyText: string; endsOn: Date | null; responseLimit: number | null; token: string; active: boolean; version: number; organizationId: string }, targets: Target[], counts: Map<string, number>) {
    return { id: f.id, name: f.name, targetKind: f.targetKind, targetId: f.targetId, target: targets.find((t) => t.kind === f.targetKind && t.id === f.targetId)?.label ?? null, fieldKeys: f.fieldKeys, consentText: f.consentText, privacyText: f.privacyText, endsOn: f.endsOn?.toISOString().slice(0, 10) ?? null, responseLimit: f.responseLimit, responses: counts.get(f.id) ?? 0, path: `/yx/forms/${f.organizationId}/${f.token}`, active: f.active, version: f.version };
  }

  list(ctx: TenantContext, user: ScopeUser) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const org = c.organizationId;
      const [forms, targets, counts] = await Promise.all([
        tx.webForm.findMany({ where: { organizationId: org }, orderBy: { createdAt: 'asc' } }),
        this.targets(tx, org),
        tx.webFormEntry.groupBy({ by: ['formId'], where: { organizationId: org }, _count: { _all: true } }),
      ]);
      const n = new Map(counts.map((r) => [r.formId, r._count._all]));
      return {
        on: await this.on(tx, c),
        forms: forms.map((f) => this.shape(f, targets, n)),
        targets: targets.map((t) => ({ kind: t.kind, id: t.id, label: t.label, fields: t.fields.map((f) => ({ key: f.key, label: f.label, required: t.required.includes(f.key) })) })),
      };
    });
  }

  create(ctx: TenantContext, user: ScopeUser, x: WebFormInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const fieldKeys = await this.checkInput(tx, c.organizationId, x);
      const f = await tx.webForm.create({ data: { organizationId: c.organizationId, name: x.name, targetKind: x.targetKind, targetId: x.targetId, fieldKeys, consentText: x.consentText, privacyText: x.privacyText, endsOn: x.endsOn ? new Date(`${x.endsOn}T00:00:00Z`) : null, responseLimit: x.responseLimit ?? null, token: randomBytes(24).toString('base64url'), createdBy: me(user) } });
      await AuditService.recordIn(tx, c, { actorUserId: me(user), action: 'web_form.created', entityType: 'web_form', entityId: f.id, metadata: { name: f.name, targetKind: f.targetKind, targetId: f.targetId, fieldKeys } });
      return { id: f.id, version: f.version };
    });
  }

  update(ctx: TenantContext, user: ScopeUser, id: string, x: WebFormInput & { version: number; active: boolean }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const fieldKeys = await this.checkInput(tx, c.organizationId, x);
      const n = await tx.webForm.updateMany({ where: { organizationId: c.organizationId, id, version: x.version }, data: { name: x.name, targetKind: x.targetKind, targetId: x.targetId, fieldKeys, consentText: x.consentText, privacyText: x.privacyText, endsOn: x.endsOn ? new Date(`${x.endsOn}T00:00:00Z`) : null, responseLimit: x.responseLimit ?? null, active: x.active, version: { increment: 1 }, updatedAt: new Date() } });
      if (!n.count) {
        if (await tx.webForm.findFirst({ where: { organizationId: c.organizationId, id }, select: { id: true } })) throw new ConflictException('Someone changed this form meanwhile. Reload and try again.');
        throw new NotFoundException(NO_FORM);
      }
      await AuditService.recordIn(tx, c, { actorUserId: me(user), action: 'web_form.changed', entityType: 'web_form', entityId: id, metadata: { name: x.name, targetKind: x.targetKind, targetId: x.targetId, fieldKeys, active: x.active } });
      return { id, version: x.version + 1 };
    });
  }

  // ------------------------------------------------------------------------------------------ the public side

  /** The open form behind a link: its company's switch on, switched on itself, before its end date and under its limit. */
  private async openForm(tx: Tx, c: CompanyContext, token: string) {
    const f = typeof token === 'string' && /^[A-Za-z0-9_-]{32}$/.test(token) ? await tx.webForm.findFirst({ where: { organizationId: c.organizationId, token, active: true } }) : null;
    if (!f || !(await this.on(tx, c))) throw new NotFoundException(NO_FORM);
    const t = await this.target(tx, c.organizationId, f.targetKind, f.targetId);
    if (!t) throw new NotFoundException(NO_FORM);
    const closed = (f.endsOn && f.endsOn.toISOString().slice(0, 10) < todayIst()) || (f.responseLimit !== null && (await tx.webFormEntry.count({ where: { organizationId: c.organizationId, formId: f.id } })) >= f.responseLimit);
    if (closed) throw new GoneException(CLOSED);
    const fields = f.fieldKeys.map((k) => t.fields.find((x) => x.key === k)).filter((x): x is FormField => Boolean(x));
    return { f, t, def: { sections: [{ id: 'web', columns: 1 as const, fields }], rules: [] } as FormDef };
  }

  private publicCtx(org: string): CompanyContext {
    return { organizationId: org, isSuperAdmin: false, userId: null } as CompanyContext;
  }

  private async asPublic<T>(org: string, fn: (tx: Tx, c: CompanyContext) => Promise<T>): Promise<T> {
    const c = this.publicCtx(org);
    return this.tenantPrisma.forTenant(c, (tx) => fn(tx, c)).catch((e: unknown) => {
      if (e instanceof HttpException) throw e;
      if (/invalid input syntax for type uuid/i.test(String((e as Error).message))) throw new NotFoundException(NO_FORM);
      throw e;
    });
  }

  /** The form's own words only: name, fields (labels, help, choices), consent and privacy text. No company data. */
  show(org: string, token: string) {
    return this.asPublic(org, async (tx, c) => {
      const { f, def } = await this.openForm(tx, c, token);
      const fields = def.sections[0].fields.map((x) => ({ key: x.key, type: x.type, label: x.label, help: x.help ?? null, required: Boolean(x.required), min: x.min ?? null, max: x.max ?? null, options: (x.options ?? []).map((o) => ({ value: o.value, label: o.label })) }));
      return { name: f.name, fields, consentText: f.consentText, privacyText: f.privacyText, renderToken: renderToken(f.id), maxFileMb: WEB_FORM_LIMITS.fileMb };
    });
  }

  /** One entry from the public. Answered with a plain "received"; a bot (honeypot, too fast) is answered the same and nothing is kept. */
  async submit(org: string, token: string, x: PublicEntry, ip: string) {
    const received = { received: true };
    if (x.website) return received;
    const stored = await this.asPublic(org, async (tx, c) => {
      const { f, def } = await this.openForm(tx, c, token);
      const render = checkRender(f.id, x.renderToken);
      if (render === 'bad') throw new BadRequestException('This form page is too old. Reload it and send your answers again.');
      if (render === 'fast') return [];
      if (x.consent !== true) throw new BadRequestException('Tick the consent box to send this form.');
      const ipHash = keyedHash('web-form-ip', ip || 'unknown');
      const hour = new Date(Date.now() - 3_600_000);
      if ((await tx.webFormEntry.count({ where: { organizationId: org, formId: f.id, createdAt: { gte: hour } } })) >= WEB_FORM_LIMITS.perFormPerHour) throw new HttpException('This form is busy right now. Try again in an hour.', HttpStatus.TOO_MANY_REQUESTS);
      const { values, errors } = checkAnswers(def, x.answers);
      const fileFields = def.sections[0].fields.filter((ff) => ff.type === 'file').map((ff) => ff.key);
      const sent = x.files ?? [];
      if (sent.length > WEB_FORM_LIMITS.files) throw new BadRequestException(`Attach up to ${WEB_FORM_LIMITS.files} files.`);
      for (const k of fileFields) if (typeof values[k] === 'string' && !sent.some((s) => s.ref === values[k])) errors[k] = 'Attach the file again.';
      if (sent.some((s) => !fileFields.some((k) => values[k] === s.ref))) errors._files = 'Each file must belong to a question on the form.';
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, code: 'ANSWERS', message: 'Some answers need a fix.', errors });
      const ids: string[] = [];
      for (const s of sent) {
        const file = await this.files.storeIn(tx, c, { area: WEB_FORM_AREA, name: s.name, data: Buffer.from(s.data, 'base64'), allowedMime: OBJECT_FILE_TYPES, maxMb: WEB_FORM_LIMITS.fileMb, via: 'system' });
        for (const k of fileFields) if (values[k] === s.ref) values[k] = file.id;
        ids.push(file.id);
      }
      // One writer at a time per form, so two entries at once cannot both pass the response limit.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`web-form:${f.id}`}))`;
      if (f.responseLimit !== null && (await tx.webFormEntry.count({ where: { organizationId: org, formId: f.id } })) >= f.responseLimit) throw new GoneException(CLOSED);
      const e = await tx.webFormEntry.create({ data: { organizationId: org, formId: f.id, answers: values as Prisma.InputJsonValue, fileIds: ids, consentAt: new Date(), ipHash } });
      // Audited with the field keys, never the answers.
      await AuditService.recordIn(tx, c, { actorUserId: null, action: 'web_form.entry_received', entityType: 'web_form_entry', entityId: e.id, metadata: { formId: f.id, fields: Object.keys(values), files: ids.length } });
      return ids;
    });
    // Scanned once committed; nobody can open a file until the scanner calls it clean.
    for (const id of stored) void this.files.scan(org, id).catch(() => undefined);
    return received;
  }

  // ------------------------------------------------------------------------------------------ review

  private async entryOr404(tx: Tx, org: string, id: string) {
    const e = await tx.webFormEntry.findFirst({ where: { organizationId: org, id } });
    if (!e) throw new NotFoundException('No such entry.');
    const f = await tx.webForm.findFirstOrThrow({ where: { organizationId: org, id: e.formId } });
    return { e, f };
  }

  private async labelled(tx: Tx, org: string, f: { targetKind: string; targetId: string; fieldKeys: string[] }, answers: Record<string, unknown>) {
    const t = await this.target(tx, org, f.targetKind, f.targetId);
    const label = (k: string) => t?.fields.find((x) => x.key === k)?.label ?? k;
    const field = (k: string) => t?.fields.find((x) => x.key === k);
    return f.fieldKeys.filter((k) => answers[k] !== undefined && field(k)?.type !== 'file').map((k) => {
      const v = answers[k];
      const opt = (s: unknown) => field(k)?.options?.find((o) => o.value === s)?.label ?? String(s);
      return { key: k, label: label(k), value: Array.isArray(v) ? v.map(opt).join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : opt(v) };
    });
  }

  entries(ctx: TenantContext, status: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const rows = await tx.webFormEntry.findMany({ where: { organizationId: org, ...(status === 'all' ? {} : { status: status === 'to_review' ? { in: ['to_review', 'accepting'] } : status }) }, orderBy: { createdAt: 'desc' }, take: 200 });
      const forms = new Map((await tx.webForm.findMany({ where: { organizationId: org, id: { in: [...new Set(rows.map((r) => r.formId))] } } })).map((f) => [f.id, f]));
      const out = [];
      for (const r of rows) {
        const f = forms.get(r.formId)!;
        const answers = await this.labelled(tx, org, f, r.answers as Record<string, unknown>);
        out.push({ id: r.id, form: f.name, targetKind: f.targetKind, status: r.status, receivedAt: r.createdAt.toISOString(), summary: answers.slice(0, 2).map((a) => `${a.label}: ${a.value}`).join(' · ').slice(0, 160), files: r.fileIds.length });
      }
      return { entries: out };
    });
  }

  entry(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { e, f } = await this.entryOr404(tx, org, id);
      const files = await tx.file.findMany({ where: { organizationId: org, id: { in: e.fileIds } }, select: { id: true, fileName: true, scanStatus: true } });
      return { id: e.id, form: f.name, targetKind: f.targetKind, target: (await this.target(tx, org, f.targetKind, f.targetId))?.label ?? null, status: e.status, receivedAt: e.createdAt.toISOString(), consentAt: e.consentAt.toISOString(), answers: await this.labelled(tx, org, f, e.answers as Record<string, unknown>), files: files.map((x) => ({ id: x.id, name: x.fileName, scan: x.scanStatus })), rejectReason: e.rejectReason, resultId: e.resultId };
    });
  }

  /** A file sent with an entry: only once the virus scanner called it clean (bytes() refuses the rest). Audited. */
  async file(ctx: TenantContext, id: string, fileId: string) {
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { e } = await this.entryOr404(tx, c.organizationId, id);
      if (!e.fileIds.includes(fileId)) throw new NotFoundException('No such file.');
      const f = await tx.file.findFirst({ where: { organizationId: c.organizationId, id: fileId } });
      if (!f) throw new NotFoundException('No such file.');
      if (f.scanStatus === 'clean') await AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action: 'web_form.file_opened', entityType: 'web_form_entry', entityId: e.id, metadata: { fileId, sha256: f.sha256 } });
      return f;
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }

  /**
   * Accept: the real record is made by the records or requests service as the reviewer (every check of "New" or of
   * raising a request for someone, with their rights). The entry is claimed first so two reviewers cannot both accept;
   * a refusal hands it back. Files go to the target only when clean.
   */
  async accept(ctx: TenantContext, user: ScopeUser, id: string, personId: string | null) {
    const claimed = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (!c.userId) throw new ForbiddenException('Sign in to review entries.');
      const { e, f } = await this.entryOr404(tx, org, id);
      const t = await this.target(tx, org, f.targetKind, f.targetId);
      if (!t) throw new ConflictException('The custom object or request type of this form is no longer open. Reject the entry, or switch it on again first.');
      if (t.kind === 'request_type' && !personId) throw new BadRequestException('Choose the person this request is for.');
      const files = await tx.file.findMany({ where: { organizationId: org, id: { in: e.fileIds } }, select: { scanStatus: true } });
      if (files.some((x) => x.scanStatus === 'infected')) throw new ConflictException('A file of this entry failed the virus check. Reject the entry.');
      if (files.some((x) => x.scanStatus !== 'clean')) throw new ConflictException('A file of this entry is still being checked for viruses. Try again in a minute.');
      const stale = new Date(Date.now() - 10 * 60_000);
      const n = await tx.webFormEntry.updateMany({ where: { organizationId: org, id, OR: [{ status: 'to_review' }, { status: 'accepting', reviewedAt: { lt: stale } }] }, data: { status: 'accepting', reviewedBy: c.userId, reviewedAt: new Date() } });
      if (!n.count) throw new ConflictException('This entry was already reviewed.');
      // The files become the reviewer's uploads for the target (its own checks then accept them).
      await tx.file.updateMany({ where: { organizationId: org, id: { in: e.fileIds } }, data: { area: t.kind === 'object' ? OBJECT_FILE_AREA : REQUEST_FILE_AREA, uploadedBy: c.userId, createdAt: new Date() } });
      return { e, f, t };
    });
    const answers = claimed.e.answers as Record<string, unknown>;
    let resultId: string;
    try {
      if (claimed.t.kind === 'object') resultId = (await this.objects.createRecord(ctx, user, claimed.t.key!, answers)).id;
      else resultId = (await this.requests.submit(ctx, await this.requests.viewer(user), { typeId: claimed.t.id, version: claimed.t.version, answers, personId })).id;
    } catch (err) {
      // Refused by the records or requests service: the entry waits again, its files back with it.
      await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        await tx.file.updateMany({ where: { organizationId: c.organizationId, id: { in: claimed.e.fileIds } }, data: { area: WEB_FORM_AREA, uploadedBy: null } });
        await tx.webFormEntry.updateMany({ where: { organizationId: c.organizationId, id, status: 'accepting' }, data: { status: 'to_review', reviewedBy: null, reviewedAt: null } });
      });
      throw err;
    }
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await tx.webFormEntry.updateMany({ where: { organizationId: c.organizationId, id }, data: { status: 'accepted', resultId } });
      await AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action: 'web_form.entry_accepted', entityType: 'web_form_entry', entityId: id, metadata: { formId: claimed.f.id, targetKind: claimed.t.kind, targetId: claimed.t.id, resultId, ...(personId ? { personId } : {}) } });
      return { id, status: 'accepted', resultId };
    });
  }

  reject(ctx: TenantContext, id: string, reason: string | null) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      await this.entryOr404(tx, org, id);
      const n = await tx.webFormEntry.updateMany({ where: { organizationId: org, id, status: 'to_review' }, data: { status: 'rejected', reviewedBy: c.userId ?? null, reviewedAt: new Date(), rejectReason: reason || null } });
      if (!n.count) throw new ConflictException('This entry was already reviewed.');
      await AuditService.recordIn(tx, c, { actorUserId: c.userId ?? null, action: 'web_form.entry_rejected', entityType: 'web_form_entry', entityId: id, metadata: { reason: reason ? 'given' : 'none' } });
      return { id, status: 'rejected' };
    });
  }
}
