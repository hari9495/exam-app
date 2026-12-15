import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { parse as parseCsv } from 'csv-parse/sync';
import { OrgSecretsCryptoService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, tenantWide, type ScopeUser, type Viewer } from '../access/scope';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { EmployeeHistoryService } from '../employee-history/employee-history.service';
import { FieldAccessService, keysOf, type FieldGate } from '../field-access/field-access.service';
import { RuleError } from '../rules-engine/conditions';
import { checkAnswers, type Answers, type FormRule } from '../rules-engine/forms';
import { NO_CAP, isOpening, lower, type Level } from '../field-access/field-access-rules';
import {
  ARCHIVE_DAYS, LAYOUT_DEVICES, OBJECT_KEY, OBJECT_LIMITS, SCOPE_MODELS, checkObjectSettings, classifyChange, convertValue, isProtected, layoutFor, layoutRuleState, objectKey, parseLayout, parseLayoutRules, parseObjectDefinition, redactRecord, uniqueNorm,
  type ArchivedField, type LayoutDevice, type LayoutSection, type ObjectDefinition, type ObjectField, type ScopeModel, type Slot,
} from './object-rules';
import { mayCreateSql, objectScopeSql, type ScopeObject, type ScopeWho } from './object-scope';
import { reportable } from '../metrics/object-sources';
import {
  countAllRecords, countLinksTo, countRecords, countStale, deleteRetained, deletedRecords, duplicateValues, exportRecords, getRecord, holderOfFile, insertRecord, linkingRecords, listRecords, purgeDeleted, recordsAfter, recordsByIds, reportRecords, restoreRecord, rewriteRecord, searchTitles, softDeleteRecord, staleRecords, stripField, updateRecord, writeLinks,
  type RecordLink, type RecordRow, type RecordWrite,
} from './records.repository';
import { FilesService } from '../documents/files.service';
import { FileStore } from '../documents/file-store';
import { WebhooksService } from '../webhooks/webhooks.service';
import type { CallingApiKey } from '../public-api/current-api-key-org.decorator';
import { csvCell } from '../performance/calibration-rules';

/** Item 103 part 2: what a file field takes (as case files): PDF, pictures, Word and Excel, up to 10 MB each. */
export const OBJECT_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] as const;
export const OBJECT_FILE_MB = 10;
/** An upload no record holds is deleted this long after it was made (the purge function's fixed 24 hours, less an hour so an attach never races the purge). */
export const OBJECT_UPLOAD_ATTACH_HOURS = 23;
/** A list's CSV export holds up to this many records (the rest are named as left out). */
export const OBJECT_EXPORT_ROWS = 10_000;

// Item 103 part 1 (custom objects; design note custom-objects-design.md; founder answers 3037, 3072, 3073). System
// admins (org.settings.manage) define objects: a draft edited freely, Publish checks it and freezes the next version.
// Records live in one generic table; the scope predicate (object-scope.ts) is the only path to them. Every field is a
// governed field of field access (item 106): the record's values go through the gate and the ONE redaction step;
// Confidential and Special values are kept apart, Special encrypted (never indexed, searched or a title: 3072).
// Self-service (the person adding their own records) is per object and off by default (3073). Audited, never values.

type Obj = Prisma.CustomObjectGetPayload<object>;
const plain = (e: unknown) => (e instanceof RuleError ? new BadRequestException(e.message) : e);

export interface ObjectSettingsInput {
  label: string;
  pluralLabel: string;
  description?: string | null;
  scopeModel: ScopeModel;
  personField?: string | null;
  titleField?: string | null;
  selfService?: boolean;
  /** Part 5: delete records this many months after `retentionFrom` (0 keeps them, the default). */
  retentionMonths?: number;
  retentionFrom?: string | null;
}

/** Part 5: a deleted record can be brought back this long; the nightly sweep then purges it. */
export const RESTORE_DAYS = 30;
/** Part 5: records a job writes in one transaction. */
export const JOB_BATCH = 500;
type Pending = { by: string | null; at: string; version: number; reasons: string[] };
type Settings = { scopeModel: string; personField: string | null; titleField: string | null };
const archivedOf = (o: Obj) => (Array.isArray(o.archivedFields) ? (o.archivedFields as unknown as ArchivedField[]) : []);

@Injectable()
export class CustomObjectsService {
  private readonly logger = new Logger(CustomObjectsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly history: EmployeeHistoryService,
    private readonly fieldAccess: FieldAccessService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly files: FilesService,
    private readonly store: FileStore,
    private readonly webhooks: WebhooksService,
  ) {}

  /**
   * Nightly: custom-object files no record holds (replaced, cleared, never attached) go a day after upload. Rows go in
   * short transactions of at most `batch` (the function's cap is 200); the stored files are removed after each commit
   * (a stored file left behind is harmless and only logged). `rounds` bounds one run per company.
   */
  async purgeOrphanFiles(batch = 200, rounds = 50): Promise<number> {
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ id: string }[]>`SELECT DISTINCT organization_id::text AS id FROM files WHERE area = 'custom-object' AND created_at < now() - interval '24 hours'`);
    let n = 0;
    for (const { id } of orgs) {
      for (let round = 0; round < rounds; round++) {
        let refs: { ref: string }[];
        try {
          refs = await this.tenantPrisma.forTenant({ organizationId: id, isSuperAdmin: false }, (tx) => tx.$queryRaw<{ ref: string }[]>`SELECT ref FROM purge_custom_object_files(${id}::uuid, ${batch}::int)`);
        } catch (e) {
          this.logger.warn(`Custom-object files of ${id} not purged: ${(e as Error).message}`);
          break;
        }
        for (const r of refs) await this.store.drop(r.ref).catch((e: unknown) => this.logger.warn(`Stored custom-object file not removed (its row is gone): ${(e as Error).message}`));
        n += refs.length;
        if (refs.length < batch) break;
      }
    }
    if (n) this.logger.log(`Deleted ${n} custom-object files no record holds`);
    return n;
  }

  private async objectOr404(tx: Tx, org: string, key: string): Promise<Obj> {
    const o = await tx.customObject.findFirst({ where: { organizationId: org, key } });
    if (!o) throw new NotFoundException('No such object.');
    return o;
  }

  private async published(tx: Tx, o: Obj): Promise<ObjectDefinition> {
    if (o.status !== 'active' || !o.publishedVersion) throw new NotFoundException('No such object.');
    const v = await tx.customObjectVersion.findFirstOrThrow({ where: { organizationId: o.organizationId, objectId: o.id, version: o.publishedVersion } });
    return parseObjectDefinition(v.definition);
  }

  private view(o: Obj) {
    return { id: o.id, key: o.key, label: o.label, pluralLabel: o.pluralLabel, description: o.description, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, selfService: o.selfService, sendWebhooks: o.sendWebhooks, status: o.status, publishedVersion: o.publishedVersion, version: o.version, draft: o.draft, updatedAt: o.updatedAt.toISOString(),
      archivedFields: archivedOf(o), pendingPublish: (o.pendingPublish as Pending | null) ?? null, pendingSettings: (o.draft as { settings?: Settings }).settings ?? null, retentionMonths: o.retentionMonths, retentionFrom: o.retentionFrom };
  }

  list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.customObject.findMany({ where: { organizationId: c.organizationId }, orderBy: { label: 'asc' } });
      return rows.map((o) => ({ ...this.view(o), limits: OBJECT_LIMITS }));
    });
  }

  get(ctx: TenantContext, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const versions = await tx.customObjectVersion.findMany({ where: { organizationId: c.organizationId, objectId: o.id }, orderBy: { version: 'desc' }, select: { version: true, publishedAt: true, publishedBy: true } });
      const members = await tx.customObjectMember.findMany({ where: { organizationId: c.organizationId, objectId: o.id }, select: { userId: true } });
      // Part 3 (PLT-22 Relationships): published objects whose link fields point here.
      const incoming: { key: string; label: string; field: string }[] = [];
      for (const other of await tx.customObject.findMany({ where: { organizationId: c.organizationId, status: 'active', id: { not: o.id } }, orderBy: { label: 'asc' } })) {
        const d = await this.published(tx, other).catch(() => null);
        for (const f of d?.fields.filter((x) => x.type === 'record' && x.relation?.to === o.key) ?? []) incoming.push({ key: other.key, label: other.label, field: f.label });
      }
      // Part 5: the object's latest jobs (a publish applied to the records, values copied between fields) with progress.
      const jobs = await tx.customObjectJob.findMany({ where: { organizationId: c.organizationId, objectId: o.id }, orderBy: { createdAt: 'desc' }, take: 5 });
      return {
        ...this.view(o), versions: versions.map((v) => ({ version: v.version, publishedAt: v.publishedAt.toISOString() })), members: members.map((m) => m.userId), limits: OBJECT_LIMITS, incoming,
        jobs: jobs.map((j) => ({ id: j.id, kind: j.kind, version: j.targetVersion, from: j.fromField, to: j.toField, status: j.status, total: j.total, done: j.done, skipped: j.skipped, error: j.error, createdAt: j.createdAt.toISOString(), finishedAt: j.finishedAt?.toISOString() ?? null })),
      };
    });
  }

  private settings(dto: ObjectSettingsInput) {
    if (!(SCOPE_MODELS as readonly string[]).includes(dto.scopeModel)) throw new BadRequestException('Choose who can see the records.');
    return { label: dto.label.trim(), pluralLabel: dto.pluralLabel.trim(), description: dto.description?.trim() || null, scopeModel: dto.scopeModel, personField: dto.personField ?? null, titleField: dto.titleField ?? null, selfService: Boolean(dto.selfService) };
  }

  createObject(ctx: TenantContext, key: string, dto: ObjectSettingsInput) {
    if (!OBJECT_KEY.test(key)) throw new BadRequestException('The API name is lower case letters, digits and _ (2 to 40), starting with a letter.');
    const s = this.settings(dto);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if ((await tx.customObject.count({ where: { organizationId: org, status: { not: 'retired' } } })) >= OBJECT_LIMITS.activeObjects) throw new ConflictException(`A company has up to ${OBJECT_LIMITS.activeObjects} objects.`);
      try {
        const o = await tx.customObject.create({ data: { organizationId: org, key, ...s, createdBy: c.userId ?? null, updatedBy: c.userId ?? null } });
        await audit(tx, c, 'custom_object.created', 'custom_object', o.id, { key, scopeModel: s.scopeModel });
        return this.view(o);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('An object with this API name already exists.');
        throw e;
      }
    });
  }

  /** Answer 3137: "Send changes to your webhook" for one object; on by default; a System Admin switches it (audited). */
  setWebhook(ctx: TenantContext, user: ScopeUser, key: string, on: boolean) {
    if (user.role !== 'org_admin' || user.impersonatorUserId) throw new ForbiddenException("Only a System Admin switches an object's webhook.");
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      if (o.sendWebhooks !== on) {
        await tx.customObject.update({ where: { id: o.id }, data: { sendWebhooks: on, updatedBy: c.userId ?? null, updatedAt: new Date() } });
        await audit(tx, c, 'custom_object.webhook_switched', 'custom_object', o.id, { object: o.key, on });
      }
      return { sendWebhooks: on };
    });
  }

  /** The draft (definition and settings) is edited freely; nothing changes for records until it is published. */
  saveDraft(ctx: TenantContext, key: string, dto: ObjectSettingsInput & { definition: unknown; version: number }) {
    const s = this.settings(dto);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      if (o.status === 'retired') throw new ConflictException('This object is retired.');
      // A published object's scope model, person field and title field stay as published until the next Publish (part 5):
      // the new ones wait in the draft; Publish writes the records again (scope model and person field with a second person).
      const locked = o.publishedVersion ? { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField } : {};
      const asked: Settings = { scopeModel: s.scopeModel, personField: s.personField, titleField: s.titleField };
      const moved = o.publishedVersion && (asked.scopeModel !== o.scopeModel || asked.personField !== o.personField || asked.titleField !== o.titleField);
      const { settings: _ignored, ...definition } = (dto.definition ?? { sections: [], rules: [] }) as Record<string, unknown>;
      const retention = await this.retentionOf(tx, o, dto);
      const n = await tx.customObject.updateMany({
        where: { id: o.id, version: dto.version },
        data: { ...s, ...locked, ...retention, pendingPublish: Prisma.DbNull, draft: (moved ? { ...definition, settings: asked } : definition) as Prisma.InputJsonValue, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() },
      });
      if (!n.count) throw new ConflictException('Someone else changed this object. Reload and try again.');
      if (retention.retentionMonths !== o.retentionMonths || retention.retentionFrom !== o.retentionFrom) await audit(tx, c, 'custom_object.retention_set', 'custom_object', o.id, { object: o.key, months: retention.retentionMonths, from: retention.retentionFrom });
      return this.view(await tx.customObject.findFirstOrThrow({ where: { id: o.id } }));
    });
  }

  /** Checks the draft again and freezes it as the next version; the object is then live. Audited with the field diff. */
  async publish(ctx: TenantContext, key: string, user?: ScopeUser) {
    const done = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      if (o.status === 'retired') throw new ConflictException('This object is retired.');
      const was: Settings = { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField };
      const want: Settings = (o.draft as { settings?: Settings }).settings ?? was;
      let def: ObjectDefinition;
      try {
        def = parseObjectDefinition(o.draft);
        checkObjectSettings(def, { scopeModel: want.scopeModel as ScopeModel, personField: want.personField, titleField: want.titleField });
      } catch (e) {
        throw plain(e);
      }
      if (!def.fields.length) throw new BadRequestException('Add at least one field first.');
      // Part 2: a link field points at another published object of this company (another company's key is not found).
      for (const f of def.fields.filter((x) => x.type === 'record')) {
        if (f.relation!.to === o.key) throw new BadRequestException(`"${f.label}": a link goes to another object.`);
        const t = await tx.customObject.findFirst({ where: { organizationId: org, key: f.relation!.to }, select: { status: true } });
        if (!t || t.status !== 'active') throw new BadRequestException(`"${f.label}": link to a published object of your company.`);
      }
      // A field made required must not stay hidden or locked on a saved page layout (the form could not be filled in).
      const required = new Set(def.form.sections.flatMap((s) => s.fields).filter((f) => f.required).map((f) => f.key));
      const saved = await tx.customObjectLayout.findMany({ where: { organizationId: org, objectId: o.id } });
      const roleNames = new Map((await tx.permissionProfile.findMany({ where: { organizationId: org, id: { in: saved.flatMap((l) => (l.roleId ? [l.roleId] : [])) } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]));
      for (const l of saved) {
        const where = `the ${l.device} page layout${l.roleId ? ` for ${roleNames.get(l.roleId) ?? 'a role'}` : ''}`;
        const bad = (l.sections as unknown as LayoutSection[]).flatMap((s) => s.fields).find((x) => (x.hidden || x.locked) && required.has(x.key));
        if (bad) throw new BadRequestException(`"${def.fields.find((f) => f.key === bad.key)?.label ?? bad.key}" is now required but is hidden or locked on ${where}. Show it and unlock it there, then publish.`);
        try {
          parseLayoutRules(def, l.rules);
        } catch (e) {
          throw new BadRequestException(`A rule on ${where} no longer fits this version: ${(e as Error).message}`);
        }
      }
      const before = o.publishedVersion ? await this.published(tx, o).catch(() => null) : null;
      // Part 5 (design note section 7): what this version does to the records already there.
      let archived = archivedOf(o);
      let change: ReturnType<typeof classifyChange> | null = null;
      let requestedBy: string | null = null;
      if (before) {
        try {
          change = classifyChange(before, def, archived, { before: was, after: want });
        } catch (e) {
          throw plain(e);
        }
        if (o.retentionMonths && o.retentionFrom !== 'person_left') {
          const rf = def.fields.find((f) => f.key === o.retentionFrom);
          if (!rf || rf.type !== 'date' || isProtected(rf)) throw new BadRequestException(`Retention counts from "${before.fields.find((f) => f.key === o.retentionFrom)?.label ?? o.retentionFrom}": change retention before removing or changing that field.`);
        }
        // Review 4: a removed field past its 30 days is being stripped; it cannot come back with its values.
        const late = change.restored.map((k) => archived.find((a) => a.key === k)!).find((a) => new Date(a.at).getTime() < Date.now() - ARCHIVE_DAYS * 86_400_000);
        if (late) throw new BadRequestException(`"${late.label}" was removed over ${ARCHIVE_DAYS} days ago and its values are being deleted: give the new field another key.`);
        if (o.retentionMonths && o.retentionFrom === 'person_left' && !want.personField) throw new BadRequestException('Retention counts from when the person leaves: change retention before removing the person.');
        for (const f of change.madeUnique) {
          const dup = await duplicateValues(tx, c, o.id, f.key, 6);
          if (dup.length) throw new ConflictException(`"${f.label}" cannot be unique yet: ${dup.length > 5 ? 'more than 5' : dup.length} ${dup.length === 1 ? 'value is' : 'values are'} used by more than one record (${dup.slice(0, 5).join(', ')}). Change those records first.`);
        }
        if (change.secondPerson.length) {
          // Review 1: both the request and the second publish are a System Admin's, in their own session (org.settings.manage
          // alone, which an HR Admin holds, is not enough to be the second person).
          if (!user || user.role !== 'org_admin' || user.impersonatorUserId) throw new ForbiddenException(`Only a System Admin, in their own session, publishes this version: ${change.secondPerson.join('; ')}.`);
          const p = o.pendingPublish as Pending | null;
          if (!p || p.version !== o.version) {
            const pending: Pending = { by: c.userId ?? null, at: new Date().toISOString(), version: o.version, reasons: change.secondPerson };
            await tx.customObject.update({ where: { id: o.id }, data: { pendingPublish: pending as unknown as Prisma.InputJsonValue } });
            await audit(tx, c, 'custom_object.publish_requested', 'custom_object', o.id, { key, reasons: change.secondPerson });
            return { key, pending, job: null as string | null };
          }
          if (!c.userId || p.by === c.userId) throw new ForbiddenException(`Another System Admin publishes this version: ${change.secondPerson.join('; ')}.`);
          requestedBy = p.by;
        }
        const now = new Date().toISOString();
        archived = [...archived.filter((a) => !change!.restored.includes(a.key)), ...change.archived.map((f) => ({ key: f.key, type: f.type, label: f.label, dataClass: f.dataClass, statutory: f.statutory, at: now }))];
      }
      const version = (o.publishedVersion ?? 0) + 1;
      const { settings: _s, ...definition } = o.draft as Record<string, unknown>;
      await tx.customObjectVersion.create({ data: { organizationId: org, objectId: o.id, version, definition: definition as Prisma.InputJsonValue, publishedBy: c.userId ?? null, requestedBy } });
      await tx.customObject.update({
        where: { id: o.id },
        data: { status: 'active', publishedVersion: version, ...want, archivedFields: archived as unknown as Prisma.InputJsonValue, pendingPublish: Prisma.DbNull, draft: definition as Prisma.InputJsonValue, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() },
      });
      // Records written at an older version are written again by one job (the newest version's job covers the older ones).
      let job: string | null = null;
      const total = change?.rewrite ? await countAllRecords(tx, c, o.id) : 0;
      if (total) {
        await tx.customObjectJob.updateMany({ where: { organizationId: org, objectId: o.id, kind: 'apply', status: { in: ['queued', 'running'] } }, data: { status: 'done', error: `Included in version ${version}.`, finishedAt: new Date() } });
        job = (await tx.customObjectJob.create({ data: { organizationId: org, objectId: o.id, kind: 'apply', targetVersion: version, total, createdBy: c.userId ?? null } })).id;
      }
      const keys = (d: ObjectDefinition | null) => new Set(d?.fields.map((f) => f.key) ?? []);
      await audit(tx, c, 'custom_object.version_published', 'custom_object', o.id, {
        key, version, added: [...keys(def)].filter((k) => !keys(before).has(k)), classes: Object.fromEntries(def.fields.map((f) => [f.key, f.dataClass])),
        ...(change ? { archived: change.archived.map((f) => f.key), restored: change.restored, secondPerson: change.secondPerson, requestedBy } : {}), job,
      });
      return { key, version, job };
    });
    if (done.job) void this.runJobs(ctx.organizationId!).catch((e: unknown) => this.logger.warn(`Object jobs not run now (the sweep picks them up): ${(e as Error).message}`));
    return done;
  }

  retire(ctx: TenantContext, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      await tx.customObject.update({ where: { id: o.id }, data: { status: 'retired', version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      await audit(tx, c, 'custom_object.retired', 'custom_object', o.id, { key });
    });
  }

  /** Named members of a "restricted" object. */
  setMembers(ctx: TenantContext, key: string, userIds: string[]) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      const users = await tx.user.findMany({ where: { organizationId: org, id: { in: userIds } }, select: { id: true } });
      if (users.length !== new Set(userIds).size) throw new BadRequestException('Choose people of this company.');
      await tx.customObjectMember.deleteMany({ where: { organizationId: org, objectId: o.id, userId: { notIn: userIds } } });
      for (const u of users) await tx.customObjectMember.upsert({ where: { organizationId_objectId_userId: { organizationId: org, objectId: o.id, userId: u.id } }, create: { organizationId: org, objectId: o.id, userId: u.id, addedBy: c.userId ?? null }, update: {} });
      await audit(tx, c, 'custom_object.members_changed', 'custom_object', o.id, { key, members: users.length });
      return { members: users.map((u) => u.id) };
    });
  }

  // ------------------------------------------------------------------------------------------ records

  /**
   * Report builder part 5: an object's records as report rows (one 'record' row each, and one per Public or Internal
   * number field with its value), through the ONE scope predicate (view). `used` are the fields a report groups or
   * filters by: Public or Internal choice fields only, and each must be readable at View on EVERY record in the result
   * (field access), else refused with the reason; `sums` are the number fields the report totals, checked the same way.
   * Restricted objects are never a source. `v` is the report's viewer
   * (a System Admin holds the view key company-wide there; reports never run while acting for someone).
   */
  async reportRows(tx: Tx, c: CompanyContext, v: Viewer, key: string, first: string, last: string, used: readonly string[], sums: readonly string[] = []) {
    const o = await this.objectOr404(tx, c.organizationId, key);
    if (o.scopeModel === 'restricted') throw new NotFoundException('No such object.');
    const def = await this.published(tx, o);
    const me = { v, who: { own: await this.history.ownEmployeeId(tx, c, v), userId: v.userId, systemAdmin: false, acting: v.actingForOther } };
    const scope: ScopeObject = { id: o.id, key: o.key, scopeModel: o.scopeModel as ScopeModel, selfService: o.selfService };
    const rows = await reportRecords(tx, c, o.id, objectScopeSql(c, v, me.who, scope, 'view'), first, last);
    const fields = used.map((k) => {
      const f = def.fields.find((x) => x.key === k);
      if (!f || !reportable(f) || (f.type !== 'choice' && f.type !== 'checkbox')) throw new BadRequestException('Choose a field from the list.');
      return f;
    });
    const nums = sums.map((k) => {
      const f = def.fields.find((x) => x.key === k);
      if (!f || !reportable(f) || f.type !== 'number') throw new BadRequestException('Choose a figure from the list.');
      return f;
    });
    const checked = [...fields, ...nums];
    if (checked.length && rows.length) {
      const gates = await this.fieldAccess.recordGates(tx, c, v, rows.map((r) => ({ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id })));
      for (const r of rows) {
        const levelOf = await this.levels(tx, c, o, me, r, gates.get(r.id)!, false);
        const no = checked.find((f) => !['view', 'edit'].includes(levelOf(f)));
        if (no) throw new BadRequestException(`You can't use ${no.label} in a report: it is hidden or masked for some ${o.pluralLabel.toLowerCase()} in your scope.`);
      }
    }
    return rows.flatMap((r) => {
      const dims: Record<string, string | null> = { entity: r.legal_entity_id, department: r.department_id, location: r.location_id, grade: null, employment_type: null };
      for (const f of fields) dims[`objf:${o.key}.${f.key}`] = r.data?.[f.key] == null ? null : String(r.data[f.key]);
      // The person a figure is about: the record's person, else the record itself (groups count people or records).
      const emp = r.person_id ?? r.id;
      return [
        { emp, day: r.day, kind: 'record', weight: 1, dims },
        ...nums.filter((f) => typeof r.data?.[f.key] === 'number').map((f) => ({ emp, day: r.day, kind: f.key, weight: r.data[f.key] as number, dims })),
      ];
    });
  }

  /** Who the viewer is for this object: their object keys with scopes, their own record, System admin, acting. */
  private async who(tx: Tx, c: CompanyContext, user: ScopeUser, o: Obj): Promise<{ v: Viewer; who: ScopeWho; scope: ScopeObject }> {
    const keys = [...(['view', 'create', 'edit', 'delete', 'special'] as const).map((a) => objectKey(o.key, a)), 'employee.personal.view'];
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, keys);
    const own = await this.history.ownEmployeeId(tx, c, v);
    const acting = v.actingForOther;
    return { v, who: { own, userId: user.userId ?? null, systemAdmin: user.role === 'org_admin', acting }, scope: { id: o.id, key: o.key, scopeModel: o.scopeModel as ScopeModel, selfService: o.selfService } };
  }

  /**
   * Whether the viewer may open this object's records at all: a System admin, a holder of one of its keys, a member of
   * a restricted object, or the person of a "follows the person" object (their own records). Anyone else: 403.
   */
  private async mayOpen(tx: Tx, c: CompanyContext, o: Obj, me: { v: Viewer; who: ScopeWho }) {
    if (me.who.systemAdmin && !me.who.acting) return;
    if ((['view', 'create', 'edit', 'delete'] as const).some((a) => me.v.grants.has(objectKey(o.key, a)))) return;
    if (o.scopeModel === 'follows_person' && me.who.own) return;
    if (o.scopeModel === 'restricted' && me.who.userId && (await tx.customObjectMember.count({ where: { organizationId: c.organizationId, objectId: o.id, userId: me.who.userId } }))) return;
    throw new ForbiddenException(`You cannot see ${o.pluralLabel.toLowerCase()}.`);
  }

  /**
   * The level the viewer gets on each field of a record: their keys first (the baseline), then the company's field
   * access cap through the gate. The person: their own values (Special masked; statutory in full). Personal needs the
   * personal key over the person; Special and statutory need obj.<key>.special, else Masked at most (the floor).
   */
  private async levels(tx: Tx, c: CompanyContext, o: Obj, ctx: { v: Viewer; who: ScopeWho }, row: RecordRow, gate: FieldGate, canEdit: boolean): Promise<(f: ObjectField) => Level> {
    const self = Boolean(ctx.who.own && row.person_id === ctx.who.own && !ctx.who.acting);
    const special = ctx.v.grants.has(objectKey(o.key, 'special')) && !ctx.who.acting;
    const personal = self || !row.person_id || (ctx.who.systemAdmin && !ctx.who.acting) || (!ctx.who.acting && (await this.history.reaches(tx, c, ctx.v, 'employee.personal.view', row.person_id, todayIst())));
    const top: Level = canEdit ? 'edit' : 'view';
    return (f) => {
      let base: Level = top;
      // Confidential needs at least what Personal needs (the personal key over the person), as built-in fields (review 4).
      if ((f.dataClass === 'personal' || f.dataClass === 'confidential') && !personal) base = 'hidden';
      if (f.dataClass === 'special') base = special && !self ? top : 'masked';
      if (f.statutory && !special && !self) base = lower(base, 'masked');
      if (ctx.who.acting) base = lower(base, 'view');
      return gate(`obj:${o.key}.${f.key}`, base);
    };
  }

  /** The record's values: `data` as kept; `protected` opened only for fields the viewer reads in full (Special decrypted). */
  private values(o: Obj, def: ObjectDefinition, row: RecordRow, levelOf: (f: ObjectField) => Level): Record<string, unknown> {
    // Only the version's fields: a removed field's stored value (kept 30 days) is not an answer on the form.
    const known = new Set(def.fields.map((f) => f.key));
    const out: Record<string, unknown> = Object.fromEntries(Object.entries(row.data ?? {}).filter(([k]) => known.has(k)));
    for (const f of def.fields.filter(isProtected)) {
      const raw = (row.protected ?? {})[f.key];
      const level = levelOf(f);
      if (raw === undefined || level === 'hidden') continue;
      if (f.dataClass !== 'special') out[f.key] = raw;
      else if (level === 'masked' && typeof raw === 'object' && raw && 'tail' in raw) out[f.key] = (raw as { tail: string }).tail;
      else if (level !== 'masked' && typeof raw === 'object' && raw && 'enc' in raw) out[f.key] = this.open(o.organizationId, row.id, f.key, (raw as { enc: string }).enc);
    }
    return out;
  }

  /**
   * Review 7: what a writer edits on top of. A record a job has not yet rewritten at the published version still holds a
   * loosened field's value in the protected store: read both stores so the edit keeps it.
   */
  private currentOf(o: Obj, def: ObjectDefinition, row: RecordRow): Record<string, unknown> {
    if (row.schema_version >= (o.publishedVersion ?? 0)) return this.values(o, def, row, () => 'view');
    const raw = this.rawValues(o, row);
    return Object.fromEntries(def.fields.filter((f) => f.key in raw).map((f) => [f.key, raw[f.key]]));
  }

  private seal(org: string, recordId: string, field: string, value: unknown) {
    return this.crypto.encrypt(`${org}:${recordId}:${field}:${JSON.stringify(value)}`);
  }
  private open(org: string, recordId: string, field: string, blob: string): unknown {
    const plainText = this.crypto.decrypt(blob);
    const prefix = `${org}:${recordId}:${field}:`;
    if (!plainText.startsWith(prefix)) throw new ConflictException('A stored value does not belong to this record.');
    return JSON.parse(plainText.slice(prefix.length));
  }

  private async names(tx: Tx, org: string, rows: RecordRow[]) {
    const ids = [...new Set(rows.flatMap((r) => (r.person_id ? [r.person_id] : [])))];
    const people = ids.length ? await tx.employee.findMany({ where: { organizationId: org, id: { in: ids } }, select: { id: true, givenName: true, familyName: true, preferredName: true } }) : [];
    return new Map(people.map((p) => [p.id, [p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ')]));
  }

  private fieldList(def: ObjectDefinition) {
    const required = new Set(def.form.sections.flatMap((s) => s.fields).filter((f) => f.required).map((f) => f.key));
    return def.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, dataClass: f.dataClass, statutory: f.statutory, filterable: Boolean(f.slot), required: required.has(f.key), ...(f.relation ? { relation: f.relation } : {}) }));
  }

  private shape(o: Obj, def: ObjectDefinition, row: RecordRow, levelOf: (f: ObjectField) => Level, person: string | null, canEdit: boolean) {
    const { values, levels } = redactRecord(def, this.values(o, def, row, levelOf), levelOf);
    // The title is a copy of the title field's value: it shows only as that field does for this viewer (review 3).
    const tf = o.titleField ? def.fields.find((f) => f.key === o.titleField) : undefined;
    const title = tf && row.title !== null ? (levels[tf.key] === 'hidden' ? null : levels[tf.key] === 'masked' ? '••••' : row.title) : null;
    return { id: row.id, title, personId: row.person_id, person, values, levels, canEdit, version: row.version, updatedAt: new Date(row.updated_at).toISOString(), createdAt: new Date(row.created_at).toISOString() };
  }

  // ------------------------------------------------------------------------------------------ part 2 helpers

  /** Titles as this viewer sees them: the title field's level decides (hidden: none; masked: a mark). */
  private async titlesOf(tx: Tx, c: CompanyContext, o: Obj, def: ObjectDefinition, me: { v: Viewer; who: ScopeWho }, rows: RecordRow[]): Promise<Map<string, { title: string | null; readable: boolean }>> {
    const out = new Map<string, { title: string | null; readable: boolean }>();
    const tf = o.titleField ? def.fields.find((f) => f.key === o.titleField) : undefined;
    if (!rows.length) return out;
    const gates = await this.fieldAccess.recordGates(tx, c, me.v, rows.map((r) => ({ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id })));
    for (const r of rows) {
      const level = tf ? (await this.levels(tx, c, o, me, r, gates.get(r.id)!, false))(tf) : 'hidden';
      out.set(r.id, { title: !tf || r.title === null || level === 'hidden' ? null : level === 'masked' ? '••••' : r.title, readable: level === 'view' || level === 'edit' });
    }
    return out;
  }

  /** The published object a link field points at, and who the viewer is there (null: retired or gone). */
  private async target(tx: Tx, c: CompanyContext, user: ScopeUser, key: string) {
    const t = await tx.customObject.findFirst({ where: { organizationId: c.organizationId, key } });
    if (!t || t.status !== 'active' || !t.publishedVersion) return null;
    const me = await this.who(tx, c, user, t);
    // The one "may open this object" rule (as lists, search and related lists): no titles and no links without it.
    if (!(await this.mayOpen(tx, c, t, me).then(() => true, () => false))) return null;
    return { o: t, def: await this.published(tx, t), me };
  }

  /**
   * Link labels and file facts for shaped records: a linked record shows its title only when the viewer sees that record
   * (its own object's scope and title field access); a file shows its name only where the field is read in full.
   */
  private async decorate<T extends { values: Record<string, unknown>; levels: Record<string, Level> }>(tx: Tx, c: CompanyContext, user: ScopeUser, def: ObjectDefinition, rows: T[]) {
    const full = (r: T, f: ObjectField) => (r.levels[f.key] === 'view' || r.levels[f.key] === 'edit') && typeof r.values[f.key] === 'string';
    const labels = new Map<string, { object: string; title: string | null; visible: boolean }>();
    const byTarget = new Map<string, Set<string>>();
    for (const r of rows) for (const f of def.fields) if (f.type === 'record' && full(r, f)) (byTarget.get(f.relation!.to) ?? byTarget.set(f.relation!.to, new Set()).get(f.relation!.to)!).add(r.values[f.key] as string);
    for (const [key, ids] of byTarget) {
      const t = await this.target(tx, c, user, key);
      const seen = t ? await recordsByIds(tx, c, t.o.id, [...ids], objectScopeSql(c, t.me.v, t.me.who, t.me.scope, 'view')) : [];
      const titles = t ? await this.titlesOf(tx, c, t.o, t.def, t.me, seen) : new Map();
      for (const id of ids) labels.set(id, { object: key, title: titles.get(id)?.title ?? null, visible: seen.some((x) => x.id === id) });
    }
    const fileIds = [...new Set(rows.flatMap((r) => def.fields.filter((f) => f.type === 'file' && full(r, f)).map((f) => r.values[f.key] as string)))];
    const files = fileIds.length ? await tx.file.findMany({ where: { organizationId: c.organizationId, id: { in: fileIds } }, select: { id: true, fileName: true, size: true, scanStatus: true } }) : [];
    // People, places and cost centres by name (where the field is read in full), not their ids.
    const picked = (t: string) => [...new Set(rows.flatMap((r) => def.fields.filter((f) => f.type === t && full(r, f)).map((f) => r.values[f.key] as string)))];
    const [pIds, lIds, cIds] = [picked('person'), picked('location'), picked('cost_centre')];
    const org = c.organizationId;
    const names = new Map<string, string>([
      ...(pIds.length ? await tx.employee.findMany({ where: { organizationId: org, id: { in: pIds } }, select: { id: true, givenName: true, familyName: true, preferredName: true } }) : []).map((p) => [p.id, [p.preferredName || p.givenName, p.familyName].filter(Boolean).join(' ')] as [string, string]),
      ...(lIds.length ? await tx.location.findMany({ where: { organizationId: org, id: { in: lIds } }, select: { id: true, name: true } }) : []).map((x) => [x.id, x.name] as [string, string]),
      ...(cIds.length ? await tx.costCentre.findMany({ where: { organizationId: org, id: { in: cIds } }, select: { id: true, name: true, code: true } }) : []).map((x) => [x.id, `${x.code} · ${x.name}`] as [string, string]),
    ]);
    return rows.map((r) => ({
      ...r,
      names: Object.fromEntries(def.fields.filter((f) => ['person', 'location', 'cost_centre'].includes(f.type) && full(r, f) && names.has(r.values[f.key] as string)).map((f) => [f.key, names.get(r.values[f.key] as string)!])),
      links: Object.fromEntries(def.fields.filter((f) => f.type === 'record' && full(r, f)).map((f) => [f.key, { id: r.values[f.key] as string, ...labels.get(r.values[f.key] as string)! }])),
      files: Object.fromEntries(
        def.fields
          .filter((f) => f.type === 'file' && full(r, f))
          .flatMap((f) => {
            const x = files.find((y) => y.id === r.values[f.key]);
            return x ? [[f.key, { id: x.id, name: x.fileName, size: x.size, scan: x.scanStatus }]] : [];
          }),
      ),
    }));
  }

  /** The roles a signed-in person holds today (none for an API key): they pick the page layout. */
  private async roleIdsOf(tx: Tx, c: CompanyContext, userId: string | null | undefined): Promise<string[]> {
    return (await this.fieldAccess.roles(tx, c.organizationId, userId ?? null)).map((r) => r.id);
  }

  /**
   * The saved layouts that apply, per device (part 3): the layout of a role the person holds (of several, the first
   * role by name), else the company's default. None saved for a device: that device is left out (the form's sections).
   */
  private async appliedLayouts(tx: Tx, o: Obj, roleIds: readonly string[]) {
    const rows = await tx.customObjectLayout.findMany({ where: { organizationId: o.organizationId, objectId: o.id, OR: [{ roleId: null }, ...(roleIds.length ? [{ roleId: { in: [...roleIds] } }] : [])] } });
    const roleRows = rows.filter((x) => x.roleId);
    const names = roleRows.length ? new Map((await tx.permissionProfile.findMany({ where: { organizationId: o.organizationId, id: { in: roleRows.map((x) => x.roleId!) } }, select: { id: true, name: true } })).map((p) => [p.id, p.name])) : new Map<string, string>();
    return LAYOUT_DEVICES.flatMap((d) => {
      const mine = roleRows.filter((x) => x.device === d).sort((a, b) => (names.get(a.roleId!) ?? '').localeCompare(names.get(b.roleId!) ?? ''))[0];
      const row = mine ?? rows.find((x) => x.device === d && !x.roleId);
      return row ? [{ device: d as LayoutDevice, roleId: row.roleId, sections: row.sections as unknown as LayoutSection[], rules: row.rules as unknown as FormRule[], version: row.version }] : [];
    });
  }

  /** The layouts this person sees for both devices (saved, or the form's sections), with fields since added brought in. */
  private async layoutsOf(tx: Tx, o: Obj, def: ObjectDefinition, roleIds: readonly string[] = []) {
    const rows = await this.appliedLayouts(tx, o, roleIds);
    const of = (d: LayoutDevice) => {
      const row = rows.find((x) => x.device === d);
      return { sections: layoutFor(def, row ? row.sections : null), rules: row?.rules ?? [], version: row?.version ?? 0, saved: Boolean(row) };
    };
    return { desk: of('desk'), phone: of('phone') };
  }

  /**
   * The writer's page layouts on a write (PLT-23, part 3). A field locked there, or locked by a layout rule for these
   * values, is changed by a System Admin only (a layout locks; it never opens). A field a rule requires must be filled
   * where the writer may edit it (`levelOf`; a field the gate hides from them is never asked of them).
   */
  private async layoutChecks(tx: Tx, o: Obj, def: ObjectDefinition, roleIds: readonly string[], values: Answers, changed: string[], levelOf: (f: ObjectField) => Level, admin: boolean) {
    const locked = new Set<string>();
    const required = new Set<string>();
    // Security review (part 3): a lock on ANY saved layout the person falls under (the default and each of their
    // roles', both devices) holds, as before role layouts; a role layout never frees a field the default locks.
    const all = await tx.customObjectLayout.findMany({ where: { organizationId: o.organizationId, objectId: o.id, OR: [{ roleId: null }, ...(roleIds.length ? [{ roleId: { in: [...roleIds] } }] : [])] }, select: { sections: true, rules: true } });
    for (const l of all) {
      for (const s of l.sections as unknown as LayoutSection[]) for (const f of s.fields) if (f.locked) locked.add(f.key);
      layoutRuleState(def, l.rules as unknown as FormRule[], values).locked.forEach((k) => locked.add(k));
    }
    // Require rules come from the layouts the person actually fills in.
    for (const l of await this.appliedLayouts(tx, o, roleIds)) layoutRuleState(def, l.rules, values).required.forEach((k) => required.add(k));
    const hit = admin ? [] : def.fields.filter((f) => changed.includes(f.key) && locked.has(f.key));
    if (hit.length) throw new ForbiddenException(`Locked on this object's page layout: ${hit.map((f) => f.label).join(', ')}. Ask your System Admin to change it.`);
    const blank = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
    const missing = def.fields.filter((f) => required.has(f.key) && blank(values[f.key]) && levelOf(f) === 'edit');
    if (missing.length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors: Object.fromEntries(missing.map((f) => [f.key, 'This is required.'])) });
  }

  /**
   * Part 3: one history row per add or change. Old and new values are kept for Public, Internal and Personal fields that
   * hold a plain answer; Confidential, Special, statutory, picker, link and file fields say "changed" only (their values
   * stay in the record and its protected store).
   */
  private async logChange(tx: Tx, c: CompanyContext, o: Obj, def: ObjectDefinition, recordId: string, keys: string[], before: Record<string, unknown>, after: Record<string, unknown>, via: 'ui' | 'api' | 'import' | 'copy', userId: string | null) {
    if (!keys.length) return;
    const kept = (f: ObjectField) => ['public', 'internal', 'personal'].includes(f.dataClass) && !f.statutory && !['person', 'location', 'cost_centre', 'record', 'file'].includes(f.type);
    const changes = def.fields.filter((f) => keys.includes(f.key)).map((f) => (kept(f) ? { field: f.key, from: before[f.key] ?? null, to: after[f.key] ?? null } : { field: f.key }));
    await tx.customRecordChange.create({ data: { organizationId: c.organizationId, objectId: o.id, recordId, changedBy: userId, via, changes: changes as unknown as Prisma.InputJsonValue } });
  }

  /** A record's history as this viewer may see it: a field below View says "changed" with no values; Masked, a mark. */
  private async historyOf(tx: Tx, c: CompanyContext, def: ObjectDefinition, recordId: string, levelOf: (f: ObjectField) => Level) {
    const rows = await tx.customRecordChange.findMany({ where: { organizationId: c.organizationId, recordId }, orderBy: { changedAt: 'desc' }, take: 50 });
    const ids = [...new Set(rows.flatMap((r) => (r.changedBy ? [r.changedBy] : [])))];
    const who = new Map((ids.length ? await tx.user.findMany({ where: { organizationId: c.organizationId, id: { in: ids } }, select: { id: true, name: true, email: true } }) : []).map((u) => [u.id, u.name || u.email]));
    return rows.map((r) => ({
      id: r.id,
      at: r.changedAt.toISOString(),
      by: r.changedBy ? (who.get(r.changedBy) ?? 'Someone') : r.via === 'api' ? 'API key' : 'YukthiX',
      via: r.via,
      changes: (r.changes as unknown as { field: string; from?: unknown; to?: unknown }[]).flatMap((x): { field: string; label: string; changed?: true; from?: unknown; to?: unknown }[] => {
        const f = def.fields.find((y) => y.key === x.field);
        if (!f) return [];
        const level = levelOf(f);
        if (!('from' in x) || level === 'hidden') return [{ field: f.key, label: f.label, changed: true as const }];
        if (level === 'masked') return [{ field: f.key, label: f.label, from: x.from == null ? null : '••••', to: x.to == null ? null : '••••' }];
        return [{ field: f.key, label: f.label, from: x.from ?? null, to: x.to ?? null }];
      }),
    }));
  }

  /** Reverse lists (the designed "related" card): records of other objects whose link points here, as the viewer sees them. */
  private async related(tx: Tx, c: CompanyContext, user: ScopeUser, o: Obj, recordId: string) {
    const out: { object: { key: string; label: string; pluralLabel: string }; field: string; rows: { id: string; title: string | null }[]; more: boolean }[] = [];
    const others = await tx.customObject.findMany({ where: { organizationId: c.organizationId, status: 'active', id: { not: o.id } }, orderBy: { label: 'asc' } });
    for (const x of others) {
      const d = await this.published(tx, x).catch(() => null);
      const links = d?.fields.filter((f) => f.type === 'record' && f.relation?.to === o.key) ?? [];
      if (!d || !links.length) continue;
      const mx = await this.who(tx, c, user, x);
      if (!(await this.mayOpen(tx, c, x, mx).then(() => true, () => false))) continue;
      for (const f of links) {
        const rows = await linkingRecords(tx, c, x.id, f.key, recordId, objectScopeSql(c, mx.v, mx.who, mx.scope, 'view'), 6);
        // A row shows here only if the viewer reads its link field (else the link itself is hidden from them).
        const gates = await this.fieldAccess.recordGates(tx, c, mx.v, rows.map((r) => ({ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id })));
        const readable = [];
        for (const r of rows) if (['view', 'edit'].includes((await this.levels(tx, c, x, mx, r, gates.get(r.id)!, false))(f))) readable.push(r);
        if (!readable.length) continue;
        const titles = await this.titlesOf(tx, c, x, d, mx, readable);
        out.push({ object: { key: x.key, label: x.label, pluralLabel: x.pluralLabel }, field: f.label, rows: readable.slice(0, 5).map((r) => ({ id: r.id, title: titles.get(r.id)?.title ?? null })), more: readable.length > 5 });
      }
    }
    return out;
  }

  /** A page of records: the scope predicate, then each row's gate (one load for the page), then the redaction. */
  records(ctx: TenantContext, user: ScopeUser, key: string, q: { filterField?: string; filterValue?: string; sort?: string; dir?: 'asc' | 'desc'; page?: number; search?: string }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      await this.mayOpen(tx, c, o, me);
      const view = objectScopeSql(c, me.v, me.who, me.scope, 'view');
      // Filtering and sorting only on filterable fields the viewer reads (no inference through filters, design §4).
      const slotOf = async (fieldKey: string | undefined): Promise<Slot | null> => {
        if (!fieldKey) return null;
        const f = def.fields.find((x) => x.key === fieldKey);
        if (!f?.slot) throw new BadRequestException('You can filter and sort only on the fields marked for it.');
        if (f.dataClass === 'personal' && !(me.who.systemAdmin || tenantWide(me.v, 'employee.personal.view'))) throw new ForbiddenException(`You cannot filter or sort on ${f.label}.`);
        const probe = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id: 'probe', personId: null, legalEntityId: null }])).get('probe')!;
        if (!['view', 'edit'].includes(probe(`obj:${o.key}.${f.key}`, 'view'))) throw new ForbiddenException(`You cannot filter or sort on ${f.label}.`);
        return f.slot;
      };
      const filterSlot = await slotOf(q.filterField);
      // Sorting by or searching the title reads the title field's value: only for a viewer who reads that field.
      const search = q.search?.trim().slice(0, 100) || null;
      if (search && !o.titleField) throw new BadRequestException('This object has no title field to search.');
      if ((q.sort === 'title' || search) && o.titleField) {
        const probe = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id: 'probe', personId: null, legalEntityId: null }])).get('probe')!;
        if (!['view', 'edit'].includes(probe(`obj:${o.key}.${o.titleField}`, 'view'))) throw new ForbiddenException('You cannot search or sort by the title.');
      }
      const sortSlot = q.sort === 'title' || q.sort === 'updated_at' || !q.sort ? ((q.sort ?? 'updated_at') as 'title' | 'updated_at') : await slotOf(q.sort);
      const page = Math.max(1, Math.min(200, Number(q.page) || 1));
      const { rows, total } = await listRecords(tx, c, o.id, view, { search, filter: filterSlot ? { slot: filterSlot, value: q.filterValue ?? '' } : null, sort: { slot: sortSlot!, dir: q.dir === 'asc' ? 'asc' : 'desc' }, limit: 50, offset: (page - 1) * 50 });
      const gates = await this.fieldAccess.recordGates(tx, c, me.v, rows.map((r) => ({ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id })));
      const editable = new Set((await Promise.all(rows.map(async (r) => ((await getRecord(tx, c, o.id, r.id, objectScopeSql(c, me.v, me.who, me.scope, 'edit'))) ? r.id : null)))).filter((x): x is string => Boolean(x)));
      const names = await this.names(tx, c.organizationId, rows);
      const out = [];
      for (const r of rows) out.push(this.shape(o, def, r, await this.levels(tx, c, o, me, r, gates.get(r.id)!, editable.has(r.id)), r.person_id ? (names.get(r.person_id) ?? null) : null, editable.has(r.id)));
      const canCreate = !me.who.acting && (me.who.systemAdmin || me.v.grants.has(objectKey(o.key, 'create')) || (o.selfService && o.scopeModel === 'follows_person' && Boolean(me.who.own)));
      // Part 5: who may bring deleted records back (the list itself is cut to their delete scope).
      const canRestore = !me.who.acting && (me.who.systemAdmin || me.v.grants.has(objectKey(o.key, 'delete')));
      return { object: this.view(o), fields: this.fieldList(def), form: def.form, rows: await this.decorate(tx, c, user, def, out), total, totalCapped: total > 10_000, page, canCreate, canRestore, unlocked: me.who.systemAdmin && !me.who.acting, layouts: await this.layoutsOf(tx, o, def, await this.roleIdsOf(tx, c, user.userId)) };
    });
  }

  /** One record; another object's record (a tampered id) or one outside the scope is not found. */
  record(ctx: TenantContext, user: ScopeUser, key: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      await this.mayOpen(tx, c, o, me);
      const row = await getRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'view'));
      if (!row) throw new NotFoundException('No such record.');
      const canEdit = Boolean(await getRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'edit')));
      const gate = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id: row.id, personId: row.person_id, legalEntityId: row.legal_entity_id }])).get(row.id)!;
      const levelOf = await this.levels(tx, c, o, me, row, gate, canEdit);
      const shaped = this.shape(o, def, row, levelOf, row.person_id ? ((await this.names(tx, c.organizationId, [row])).get(row.person_id) ?? null) : null, canEdit);
      // A Confidential or Special value read in full by someone other than the person is recorded (as Aadhaar).
      const full = def.fields.filter((f) => isProtected(f) && ['view', 'edit'].includes(shaped.levels[f.key]) && shaped.values[f.key] != null).map((f) => f.key);
      if (full.length && row.person_id !== me.who.own) await audit(tx, c, 'custom_record.protected_viewed', 'custom_record', row.id, { object: o.key, fields: full });
      const canDelete = Boolean(await getRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'delete')));
      const [record] = await this.decorate(tx, c, user, def, [shaped]);
      // The designed Activity aside: who added and changed it, and when (never which fields: a hidden field stays unnamed).
      const trail = await tx.auditLog.findMany({ where: { organizationId: c.organizationId, entityType: 'custom_record', entityId: row.id, action: { in: ['custom_record.created', 'custom_record.updated'] } }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, action: true, actorName: true, createdAt: true } });
      const activity = trail.map((a) => ({ id: a.id, actor: a.actorName ?? 'YukthiX', action: a.action === 'custom_record.created' ? 'added this record' : 'changed this record', at: a.createdAt.toISOString() }));
      const history = await this.historyOf(tx, c, def, row.id, levelOf);
      return { object: this.view(o), fields: this.fieldList(def), form: def.form, record, canDelete, related: await this.related(tx, c, user, o, row.id), layouts: await this.layoutsOf(tx, o, def, await this.roleIdsOf(tx, c, user.userId)), activity, history };
    });
  }

  /** The place columns: from the person's current assignment, else a location field, else the writer's own place. */
  private async place(tx: Tx, c: CompanyContext, def: ObjectDefinition, values: Answers, personId: string | null, own: string | null) {
    const org = c.organizationId;
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const of = async (emp: string) => {
      const job = await tx.employment.findFirst({ where: { organizationId: org, employeeId: emp, joinedOn: { lte: today }, OR: [{ exitedOn: null }, { exitedOn: { gte: today } }] }, orderBy: { joinedOn: 'desc' } });
      const a = job ? await tx.employeeAssignment.findFirst({ where: { organizationId: org, employmentId: job.id, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, orderBy: { validFrom: 'desc' } }) : null;
      return { legalEntityId: job?.legalEntityId ?? null, locationId: a?.locationId ?? null, departmentId: a?.departmentId ?? null };
    };
    if (personId) return of(personId);
    const locField = def.fields.find((f) => f.type === 'location' && typeof values[f.key] === 'string');
    if (locField) {
      const loc = await tx.location.findFirst({ where: { organizationId: org, id: values[locField.key] as string }, select: { id: true, legalEntityId: true } });
      return { legalEntityId: loc?.legalEntityId ?? null, locationId: loc?.id ?? null, departmentId: null };
    }
    return own ? of(own) : { legalEntityId: null, locationId: null, departmentId: null };
  }

  /** Picked people, locations and cost centres must be the company's (another company's id is refused, not stored). */
  private async checkPicks(tx: Tx, org: string, def: ObjectDefinition, values: Answers) {
    for (const f of def.fields) {
      const id = values[f.key];
      if (typeof id !== 'string') continue;
      const ok =
        f.type === 'person' ? await tx.employee.count({ where: { organizationId: org, id } }) :
        f.type === 'location' ? await tx.location.count({ where: { organizationId: org, id } }) :
        f.type === 'cost_centre' ? await tx.costCentre.count({ where: { organizationId: org, id } }) : 1;
      if (!ok) throw new BadRequestException(`"${f.label}": choose from the list.`);
    }
  }

  /**
   * Part 2: a link must be to a record the writer sees (its own object's scope); a file must be the writer's own upload
   * for objects, held by no other record. Unchanged values are not checked again (another person's file stays).
   */
  private async checkLinks(tx: Tx, c: CompanyContext, user: ScopeUser, def: ObjectDefinition, values: Answers, current: Record<string, unknown>, recordId: string) {
    for (const f of def.fields) {
      const id = values[f.key];
      if (typeof id !== 'string' || current[f.key] === id) continue;
      if (f.type === 'record') {
        const t = await this.target(tx, c, user, f.relation!.to);
        const seen = t ? await recordsByIds(tx, c, t.o.id, [id], objectScopeSql(c, t.me.v, t.me.who, t.me.scope, 'view')) : [];
        if (!seen.length) throw new BadRequestException(`"${f.label}": choose a record you can see.`);
      } else if (f.type === 'file') {
        const file = await tx.file.findFirst({ where: { organizationId: c.organizationId, id, area: 'custom-object' }, select: { uploadedBy: true, createdAt: true } });
        const holder = file ? await holderOfFile(tx, c, id) : null;
        // An upload nobody attached is purged after a day: past OBJECT_UPLOAD_ATTACH_HOURS it must be uploaded again.
        const stale = file && !holder && file.createdAt.getTime() < Date.now() - OBJECT_UPLOAD_ATTACH_HOURS * 3_600_000;
        if (!file || stale || !c.userId || file.uploadedBy !== c.userId || (holder && holder.record_id !== recordId)) throw new BadRequestException(`"${f.label}": attach a file you uploaded for this record.`);
      }
    }
  }

  private linksOf(def: ObjectDefinition, values: Answers): RecordLink[] {
    return def.fields.flatMap((f): RecordLink[] => (f.type === 'record' || f.type === 'file') && typeof values[f.key] === 'string' ? [{ fieldKey: f.key, toType: f.type === 'record' ? 'record' : 'file', toId: values[f.key] as string }] : []);
  }

  /** Builds what is stored: `data` and `protected` (Special sealed, its last four kept for the mask), title, slots. */
  private write(o: Obj, def: ObjectDefinition, recordId: string, values: Answers, place: { legalEntityId: string | null; locationId: string | null; departmentId: string | null }, version: number, was?: RecordRow): RecordWrite {
    const data: Record<string, unknown> = {};
    const prot: Record<string, unknown> = {};
    // Part 5: a removed field's values stay as stored (sealed as they were) until the sweep strips them.
    for (const a of was ? archivedOf(o) : []) {
      if (was!.data?.[a.key] !== undefined) data[a.key] = was!.data[a.key];
      if (was!.protected?.[a.key] !== undefined) prot[a.key] = was!.protected[a.key];
    }
    const slots: RecordWrite['slots'] = {};
    for (const f of def.fields) {
      const v = values[f.key];
      if (v === undefined || v === null || v === '') continue;
      // The mask kept at rest: the last four only of a long text-like value; a fixed mark for anything short, a date, a
      // choice or a number (the last four of "O+" or a date would be the value itself).
      if (f.dataClass === 'special') {
        const text = String(Array.isArray(v) ? v.join(', ') : v);
        const tail = ['text', 'textarea', 'email', 'phone', 'url'].includes(f.type) && text.length >= 8 ? `•••• ${text.slice(-4)}` : '••••';
        prot[f.key] = { enc: this.seal(o.organizationId, recordId, f.key, v), tail };
      }
      else if (f.dataClass === 'confidential') prot[f.key] = v;
      else data[f.key] = v;
      if (f.slot) slots[f.slot] = f.slot === 'idx_num1' ? Number(v) : String(v).slice(0, 200);
    }
    const size = Buffer.byteLength(JSON.stringify(data)) + Buffer.byteLength(JSON.stringify(prot));
    if (size > OBJECT_LIMITS.recordBytes) throw new BadRequestException(`A record holds up to ${OBJECT_LIMITS.recordBytes / 1024} KB.`);
    // Only a Public or Internal, non-statutory field of the published version becomes the title (review MUST 2: a draft
    // pointing the title at a Special field must never copy its value into the plain, listed title column).
    const tf = def.fields.find((f) => f.key === o.titleField && (f.dataClass === 'public' || f.dataClass === 'internal') && !f.statutory);
    const t = tf ? values[tf.key] : null;
    return { schemaVersion: version, data, protected: prot, title: t === null || t === undefined ? null : String(t).slice(0, 200), personId: o.personField && typeof values[o.personField] === 'string' ? (values[o.personField] as string) : null, ...place, slots };
  }

  /** Unique fields: one row per value in the record's transaction, so of two writes at once one gets a 409. */
  private async uniques(tx: Tx, org: string, o: Obj, def: ObjectDefinition, recordId: string, values: Answers) {
    await tx.customRecordUnique.deleteMany({ where: { organizationId: org, recordId } });
    for (const f of def.fields.filter((x) => x.unique)) {
      const v = values[f.key];
      if (v === undefined || v === null || v === '') continue;
      try {
        await tx.$executeRaw`INSERT INTO custom_record_uniques (organization_id, object_id, field_key, value_norm, record_id) VALUES (${org}::uuid, ${o.id}::uuid, ${f.key}, ${uniqueNorm(v)}, ${recordId}::uuid)`;
      } catch (e) {
        if (String((e as Error).message).includes('custom_record_uniques_pkey') || (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === 'P2010' || e.code === 'P2002'))) throw new ConflictException(`This ${f.label.toLowerCase()} is already used. Use another.`);
        throw e;
      }
    }
  }

  /** Values the writer may not set (field access below Edit on that field for them) are refused, naming the fields. */
  private sentKeys(def: ObjectDefinition, sent: Record<string, unknown>) {
    return def.fields.filter((f) => Object.prototype.hasOwnProperty.call(sent, f.key)).map((f) => f.key);
  }

  private refuseLocked(def: ObjectDefinition, levelOf: (f: ObjectField) => Level, changed: string[]) {
    const locked = def.fields.filter((f) => changed.includes(f.key) && levelOf(f) !== 'edit');
    if (locked.length) throw new ForbiddenException(`You may not set: ${locked.map((f) => f.label).join(', ')}.`);
  }

  createRecord(ctx: TenantContext, user: ScopeUser, key: string, input: unknown) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      return this.addOne(tx, c, user, o, def, me, await this.roleIdsOf(tx, c, user.userId), input, 'ui');
    }));
  }

  /** One new record with every check of "New" (the screens and the import share it). */
  private async addOne(tx: Tx, c: CompanyContext, user: ScopeUser, o: Obj, def: ObjectDefinition, me: { v: Viewer; who: ScopeWho; scope: ScopeObject }, roleIds: string[], input: unknown, via: 'ui' | 'import') {
    const org = c.organizationId;
    const { values, errors } = checkAnswers(def.form, input);
    if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
    await this.checkPicks(tx, org, def, values);
    // One writer at a time counts against the limit, so two adds at once cannot both pass it.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`object-records:${o.id}`}))`;
    if ((await countRecords(tx, c, o.id)) >= OBJECT_LIMITS.records) throw new ConflictException(`An object holds up to ${OBJECT_LIMITS.records.toLocaleString('en-IN')} records.`);
    const id = randomUUID();
    const personId = o.personField && typeof values[o.personField] === 'string' ? (values[o.personField] as string) : null;
    const place = await this.place(tx, c, def, values, personId, me.who.own);
    const [ok] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT ${mayCreateSql(c, me.v, me.who, me.scope, { personId, ...place })} AS ok`;
    if (!ok?.ok) throw new ForbiddenException('You cannot add records here.');
    // Field access on what is written: the writer's level on each field it sets must be Edit.
    const pseudo = { id, person_id: personId, legal_entity_id: place.legalEntityId } as RecordRow;
    const gate = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id, personId, legalEntityId: place.legalEntityId }])).get(id)!;
    const levelOf = await this.levels(tx, c, o, me, pseudo, gate, true);
    this.refuseLocked(def, levelOf, Object.keys(values));
    // A lock governs changes to a saved record (the screens fill a locked field on a new one); rule requires apply.
    await this.layoutChecks(tx, o, def, roleIds, values, [], levelOf, me.who.systemAdmin);
    await this.checkLinks(tx, c, user, def, values, {}, id);
    await insertRecord(tx, c, o.id, id, this.write(o, def, id, values, place, o.publishedVersion!), user.userId ?? null);
    await this.uniques(tx, org, o, def, id, values);
    await writeLinks(tx, c, id, this.linksOf(def, values));
    await audit(tx, c, 'custom_record.created', 'custom_record', id, { object: o.key, fields: Object.keys(values), ...(via === 'import' ? { via } : {}) });
    await this.logChange(tx, c, o, def, id, Object.keys(values), {}, values, via, user.userId ?? null);
    return { id, hook: this.hookOf(o, id, 'created', Object.keys(values)) };
  }

  /**
   * PLT-26 import: a CSV (up to 500 rows, 1 MB), columns by field key or label. Every row goes through the very checks
   * of "New" (scope, field access, layout rules, picks, links, uniques). A dry run checks every row and saves nothing;
   * an import saves only when no row has an error (all or nothing). Audited with the counts, never values.
   */
  async importCsv(ctx: TenantContext, user: ScopeUser, key: string, file: { name: string; data: Buffer } | null, dryRun: boolean) {
    if (!file?.data?.length) throw new BadRequestException('Choose a CSV file.');
    if (file.data.length > IMPORT_LIMITS.bytes) throw new BadRequestException('A file holds up to 1 MB. Split it into smaller files.');
    let rows: Record<string, string>[];
    try {
      rows = parseCsv(file.data.toString('utf8').replace(/^\uFEFF/, ''), { columns: true, skip_empty_lines: true, trim: true, max_record_size: 64 * 1024 });
    } catch {
      throw new BadRequestException('The file is not a readable CSV. Save it from Excel as "CSV UTF-8" and try again.');
    }
    if (!rows.length) throw new BadRequestException('The file has no rows under its header.');
    if (rows.length > IMPORT_LIMITS.rows) throw new BadRequestException(`A file holds up to ${IMPORT_LIMITS.rows} rows. Split it into smaller files.`);
    class Done extends Error {
      constructor(readonly out: { ok: number; errors: { row: number; message: string }[] }) {
        super('rolled back');
      }
    }
    const hooks: Hook[] = [];
    let result: { ok: number; errors: { row: number; message: string }[]; objectId: string };
    try {
      result = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const o = await this.objectOr404(tx, c.organizationId, key);
        const def = await this.published(tx, o);
        const me = await this.who(tx, c, user, o);
        if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
        await this.mayOpen(tx, c, o, me);
        const columns = new Map<string, ObjectField>();
        const bad: string[] = [];
        for (const h of Object.keys(rows[0])) {
          const f = def.fields.find((x) => x.key === h.toLowerCase() || x.label.toLowerCase() === h.toLowerCase());
          if (!f || f.type === 'record' || f.type === 'file' || f.type === 'formula') bad.push(h);
          else columns.set(h, f);
        }
        if (bad.length) throw new BadRequestException(`These columns are not fields you can import: ${bad.slice(0, 10).join(', ')}. Use the template.`);
        const roleIds = await this.roleIdsOf(tx, c, user.userId);
        const errors: { row: number; message: string }[] = [];
        let ok = 0;
        for (const [i, r] of rows.entries()) {
          await tx.$executeRawUnsafe('SAVEPOINT yx_import_row');
          try {
            const res = await this.addOne(tx, c, user, o, def, me, roleIds, await this.fromCsv(tx, c.organizationId, def, columns, r), 'import');
            if (res.hook) hooks.push(res.hook);
            ok++;
            await tx.$executeRawUnsafe('RELEASE SAVEPOINT yx_import_row');
          } catch (e) {
            await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT yx_import_row');
            errors.push({ row: i + 2, message: rowMessage(def, e) });
          }
        }
        if (dryRun || errors.length) throw new Done({ ok, errors });
        return { ok, errors, objectId: o.id };
      }, { timeout: 120_000 });
    } catch (e) {
      if (!(e instanceof Done)) throw e;
      hooks.length = 0;
      result = { ...e.out, objectId: '' };
    }
    const saved = !dryRun && !result.errors.length;
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      await audit(tx, c, saved ? 'custom_record.imported' : 'custom_record.import_checked', 'custom_object', o.id, { key, file: file.name.slice(0, 120), rows: rows.length, ok: result.ok, errors: result.errors.length, dryRun });
    });
    for (const h of hooks) if (ctx.organizationId) await this.webhooks.enqueue(ctx.organizationId, h.event, h.data).catch((e: unknown) => this.logger.warn(`Webhook ${h.event} not queued: ${(e as Error).message}`));
    return { rows: rows.length, ok: result.ok, saved: saved ? result.ok : 0, errors: result.errors.slice(0, 200), dryRun };
  }

  /** One CSV row as answers: a choice by value or label, yes / no, a person by work email or code, a place by name. */
  private async fromCsv(tx: Tx, org: string, def: ObjectDefinition, columns: Map<string, ObjectField>, r: Record<string, string>): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    const formField = (k: string) => def.form.sections.flatMap((s) => s.fields).find((x) => x.key === k);
    const choice = (k: string, v: string) => formField(k)?.options?.find((o) => o.value === v || o.label.toLowerCase() === v.toLowerCase())?.value ?? v;
    for (const [h, f] of columns) {
      const v = (r[h] ?? '').trim();
      if (v === '') continue;
      if (f.type === 'number') out[f.key] = Number.isFinite(Number(v)) ? Number(v) : v;
      else if (f.type === 'checkbox') out[f.key] = ['yes', 'true', '1', 'y'].includes(v.toLowerCase()) ? true : ['no', 'false', '0', 'n'].includes(v.toLowerCase()) ? false : v;
      else if (f.type === 'choice') out[f.key] = choice(f.key, v);
      else if (f.type === 'multi_choice') out[f.key] = v.split(/[;|]/).map((x) => choice(f.key, x.trim())).filter(Boolean);
      else if (f.type === 'person') {
        const e = (await tx.employee.findFirst({ where: { organizationId: org, workEmail: v }, select: { id: true } })) ?? (await tx.employment.findFirst({ where: { organizationId: org, employeeCode: v }, select: { employeeId: true } }).then((x) => (x ? { id: x.employeeId } : null)));
        if (!e) throw new BadRequestException(`${f.label}: no one with the work email or employee code "${v.slice(0, 60)}".`);
        out[f.key] = e.id;
      } else if (f.type === 'location') {
        const l = await tx.location.findFirst({ where: { organizationId: org, OR: [{ code: v }, { name: { equals: v, mode: 'insensitive' } }] }, select: { id: true } });
        if (!l) throw new BadRequestException(`${f.label}: no place named "${v.slice(0, 60)}".`);
        out[f.key] = l.id;
      } else if (f.type === 'cost_centre') {
        const cc = await tx.costCentre.findFirst({ where: { organizationId: org, OR: [{ code: { equals: v, mode: 'insensitive' } }, { name: { equals: v, mode: 'insensitive' } }] }, select: { id: true } });
        if (!cc) throw new BadRequestException(`${f.label}: no cost centre "${v.slice(0, 60)}".`);
        out[f.key] = cc.id;
      } else out[f.key] = v;
    }
    return out;
  }

  updateRecord(ctx: TenantContext, user: ScopeUser, key: string, id: string, input: { values: unknown; version: number }) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      const edit = objectScopeSql(c, me.v, me.who, me.scope, 'edit');
      const row = await getRecord(tx, c, o.id, id, edit, true);
      if (!row) throw new NotFoundException('No such record.');
      const gate = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id, personId: row.person_id, legalEntityId: row.legal_entity_id }])).get(id)!;
      const levelOf = await this.levels(tx, c, o, me, row, gate, true);
      // What the writer cannot read stays as stored; only the fields they send and may edit change.
      const current = this.currentOf(o, def, row);
      const sent = (input.values && typeof input.values === 'object' ? input.values : {}) as Record<string, unknown>;
      // Security review (part 3): a field the writer cannot read is refused whenever it is sent, changed or not, and
      // before any check, so a guess at a hidden value gets the same answer right or wrong.
      this.refuseLocked(def, (f) => (levelOf(f) === 'hidden' || levelOf(f) === 'masked' ? 'hidden' : 'edit'), this.sentKeys(def, sent));
      const { values, errors } = checkAnswers(def.form, { ...current, ...sent });
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
      const changed = def.fields.filter((f) => f.key in sent && JSON.stringify(values[f.key] ?? null) !== JSON.stringify(current[f.key] ?? null)).map((f) => f.key);
      this.refuseLocked(def, levelOf, changed);
      // Part 2 (PLT-23): a field locked on the page layout (or by its rules) is changed by a System Admin only.
      await this.layoutChecks(tx, o, def, await this.roleIdsOf(tx, c, user.userId), values, changed, levelOf, me.who.systemAdmin && !me.who.acting);
      await this.checkPicks(tx, org, def, values);
      await this.checkLinks(tx, c, user, def, values, current, id);
      const { personId, place } = await this.placeFor(tx, c, o, def, values, row, me.who.own);
      // A record never moves out of the writer's reach by an edit.
      const [ok] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT ${mayCreateSql(c, me.v, me.who, { ...me.scope }, { personId, ...place })} OR ${me.who.systemAdmin && !me.who.acting} AS ok`;
      const moved = personId !== row.person_id || place.legalEntityId !== row.legal_entity_id || place.locationId !== row.location_id || place.departmentId !== row.department_id;
      if (!ok?.ok && moved) throw new ForbiddenException('You cannot move this record out of your reach.');
      if (!(await updateRecord(tx, c, o.id, id, input.version, edit, this.write(o, def, id, values, place, o.publishedVersion!, row), user.userId ?? null))) throw new ConflictException('Someone else changed this record. Reload and try again.');
      await this.uniques(tx, org, o, def, id, values);
      await writeLinks(tx, c, id, this.linksOf(def, values), archivedOf(o).map((a) => a.key));
      await audit(tx, c, 'custom_record.updated', 'custom_record', id, { object: o.key, fields: changed });
      await this.logChange(tx, c, o, def, id, changed, current, values, 'ui', user.userId ?? null);
      return { id, hook: changed.length ? this.hookOf(o, id, 'updated', changed) : null };
    }));
  }

  removeRecord(ctx: TenantContext, user: ScopeUser, key: string, id: string) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      // Part 2: "restrict": a record others link to stays until those links are removed (only the count is said).
      const del = objectScopeSql(c, me.v, me.who, me.scope, 'delete');
      if (!(await getRecord(tx, c, o.id, id, del, true))) throw new NotFoundException('No such record.');
      const n = await countLinksTo(tx, c, id);
      if (n) throw new ConflictException(`${n} ${n === 1 ? 'record links' : 'records link'} to this one. Remove ${n === 1 ? 'that link' : 'those links'} first.`);
      if (!(await softDeleteRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'delete'), user.userId ?? null))) throw new NotFoundException('No such record.');
      await tx.customRecordUnique.deleteMany({ where: { organizationId: c.organizationId, recordId: id } });
      await audit(tx, c, 'custom_record.deleted', 'custom_record', id, { object: o.key });
      return { hook: this.hookOf(o, id, 'deleted', []) };
    }));
  }

  // ------------------------------------------------------------------ part 5: restore, retention, jobs and the sweep

  /** Deleted records the viewer may bring back (holders of obj.<key>.delete, within 30 days), newest first. */
  deletedList(ctx: TenantContext, user: ScopeUser, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      const rows = await deletedRecords(tx, c, o.id, objectScopeSql(c, me.v, me.who, me.scope, 'delete'), RESTORE_DAYS, 200);
      // Review 6: the title shows only as the title field does for this viewer.
      const titles = await this.titlesOf(tx, c, o, def, me, rows);
      return rows.map((r) => ({ id: r.id, title: titles.get(r.id)?.title ?? null, deletedAt: r.deleted_at.toISOString(), purgeAfter: new Date(r.deleted_at.getTime() + RESTORE_DAYS * 86_400_000).toISOString() }));
    });
  }

  /** Brings a deleted record back (its unique values must still be free). Audited; the webhook says "restored". */
  restore(ctx: TenantContext, user: ScopeUser, key: string, id: string) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      const row = await restoreRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'delete'), RESTORE_DAYS, user.userId ?? null);
      if (!row) throw new NotFoundException(`No such deleted record (a record can be brought back for ${RESTORE_DAYS} days).`);
      await this.uniques(tx, c.organizationId, o, def, id, this.rawValues(o, row));
      await audit(tx, c, 'custom_record.restored', 'custom_record', id, { object: o.key });
      return { id, hook: this.hookOf(o, id, 'restored', []) };
    }));
  }

  /** The retention asked for, checked: a published date field below Confidential, or when the person leaves. */
  private async retentionOf(tx: Tx, o: Obj, dto: ObjectSettingsInput): Promise<{ retentionMonths: number; retentionFrom: string | null }> {
    if (dto.retentionMonths === undefined) return { retentionMonths: o.retentionMonths, retentionFrom: o.retentionFrom };
    const months = dto.retentionMonths;
    if (!months) return { retentionMonths: 0, retentionFrom: null };
    const from = dto.retentionFrom ?? null;
    if (!o.publishedVersion) throw new BadRequestException('Publish the object first: retention counts from one of its published fields.');
    if (from === 'person_left') {
      if (!o.personField) throw new BadRequestException('"After the person leaves" needs the Person field the record is about.');
    } else {
      const f = (await this.published(tx, o)).fields.find((x) => x.key === from);
      if (!f || f.type !== 'date' || isProtected(f)) throw new BadRequestException('Count retention from a date field below Confidential, or from when the person leaves.');
    }
    return { retentionMonths: months, retentionFrom: from };
  }

  /** Every stored value of a record (Special opened), without removed fields: what a job writes again. */
  private rawValues(o: Obj, row: RecordRow): Answers {
    const gone = new Set(archivedOf(o).map((a) => a.key));
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row.data ?? {})) if (!gone.has(k)) out[k] = v;
    for (const [k, v] of Object.entries(row.protected ?? {})) if (!gone.has(k)) out[k] = v && typeof v === 'object' && 'enc' in v ? this.open(o.organizationId, row.id, k, (v as { enc: string }).enc) : v;
    return out as Answers;
  }

  /**
   * A record written again at `def` (types widened to text keep their value as text). Review 11: it keeps its stored
   * place unless its person or a location value changed (a leaver's records stay where they were).
   */
  private async rebuild(tx: Tx, c: CompanyContext, o: Obj, def: ObjectDefinition, row: RecordRow, values: Answers, version: number) {
    for (const f of def.fields) if ((f.type === 'text' || f.type === 'textarea') && typeof values[f.key] === 'number') values[f.key] = String(values[f.key]);
    const { place } = await this.placeFor(tx, c, o, def, values, row, null);
    return this.write(o, def, row.id, values, place, version, row);
  }

  /**
   * Where a record written again goes (review A, item 11; edits and jobs alike). With a person field it moves only when
   * the person changed; without one, only when its location value changed. Otherwise it keeps its stored place (a
   * leaver's records stay where they were).
   */
  private async placeFor(tx: Tx, c: CompanyContext, o: Obj, def: ObjectDefinition, values: Answers, row: RecordRow, own: string | null) {
    const personId = o.personField && typeof values[o.personField] === 'string' ? (values[o.personField] as string) : null;
    const loc = def.fields.find((f) => f.type === 'location' && typeof values[f.key] === 'string');
    const moved = o.personField ? personId !== row.person_id : Boolean(loc) && values[loc!.key] !== row.location_id;
    const place = moved ? await this.place(tx, c, def, values, personId, own) : { legalEntityId: row.legal_entity_id, locationId: row.location_id, departmentId: row.department_id };
    return { personId, place };
  }

  /**
   * Copies one field's values into another (design note section 7: a type change is a new field filled by copying). A
   * dry run lists the values that would not convert; the copy is a job that fills only empty targets. The target is never
   * below the source's class (a copy never makes a value easier to read).
   */
  async copyValues(ctx: TenantContext, key: string, input: { from: string; to: string; dryRun: boolean }) {
    const done = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const from = def.fields.find((f) => f.key === input.from);
      const to = def.fields.find((f) => f.key === input.to);
      if (!from || !to || from.key === to.key) throw new BadRequestException('Choose two different fields of the published object.');
      if (['person', 'location', 'cost_centre', 'record', 'file', 'formula'].includes(to.type)) throw new BadRequestException(`"${to.label}" is not filled by copying: choose a text, number, date, choice or yes / no field.`);
      const rank = ['public', 'internal', 'personal', 'confidential', 'special'];
      if (rank.indexOf(to.dataClass) < rank.indexOf(from.dataClass) || (from.statutory && !to.statutory)) throw new BadRequestException(`"${to.label}" is ${to.dataClass}, below "${from.label}" (${from.dataClass}${from.statutory ? ', statutory' : ''}): copy into a field of the same class or higher.`);
      // Review 5: the target's field-access rules must be at least as strict as the source's, for every audience.
      const rules = await tx.fieldAccessRule.findMany({ where: { organizationId: c.organizationId, fieldSource: 'object', fieldKey: { in: [`${o.key}.${from.key}`, `${o.key}.${to.key}`] } } });
      const capOf = (k: string, audience: string) => {
        const r = rules.find((x) => x.fieldKey === `${o.key}.${k}` && x.audience === audience);
        return r ? { level: r.level as Level, reach: r.reach as never } : NO_CAP;
      };
      const looser = [...new Set(rules.map((r) => r.audience))].find((a) => isOpening(capOf(from.key, a), capOf(to.key, a)));
      if (looser) throw new BadRequestException(`"${to.label}" has looser field-access rules than "${from.label}" (${looser}): set the same rules on it first.`);
      if (await tx.customObjectJob.count({ where: { organizationId: c.organizationId, objectId: o.id, status: { in: ['queued', 'running'] } } })) throw new ConflictException('A job is still running on this object. Wait for it to finish.');
      const target = def.form.sections.flatMap((s) => s.fields).find((f) => f.key === to.key)!;
      if (!input.dryRun) {
        const total = await countRecords(tx, c, o.id);
        const job = await tx.customObjectJob.create({ data: { organizationId: c.organizationId, objectId: o.id, kind: 'convert', targetVersion: o.publishedVersion!, fromField: from.key, toField: to.key, total, createdBy: c.userId ?? null } });
        await audit(tx, c, 'custom_object.copy_started', 'custom_object', o.id, { object: o.key, from: from.key, to: to.key, job: job.id });
        return { job: job.id, total };
      }
      // Only a Public or Internal source's values are shown as examples (the rest by record title only).
      const showValue = rank.indexOf(from.dataClass) <= 1 && !from.statutory;
      let cursor: string | null = null, copy = 0, filled = 0, empty = 0, fail = 0;
      const examples: { recordId: string; title: string | null; value: string | null }[] = [];
      for (let round = 0; round * JOB_BATCH < OBJECT_LIMITS.records; round++) {
        // Review 10: a dry run only reads (no row locks).
        const rows: RecordRow[] = await recordsAfter(tx, c, o.id, cursor, JOB_BATCH, false);
        for (const row of rows) {
          const values = this.rawValues(o, row);
          const v = values[from.key];
          if (v === undefined || v === null || v === '') empty++;
          else if (values[to.key] !== undefined && values[to.key] !== null && values[to.key] !== '') filled++;
          else {
            const cand = convertValue(v, target);
            if (cand !== undefined && !checkAnswers(def.form, { ...values, [to.key]: cand as never }).errors[to.key]) copy++;
            else {
              fail++;
              if (examples.length < 20) examples.push({ recordId: row.id, title: row.title, value: showValue ? String(Array.isArray(v) ? v.join(', ') : v).slice(0, 80) : null });
            }
          }
        }
        cursor = rows.at(-1)?.id ?? cursor;
        if (rows.length < JOB_BATCH) break;
      }
      return { dryRun: true, copy, alreadyFilled: filled, empty, notConverted: fail, examples };
    });
    if ('job' in done) void this.runJobs(ctx.organizationId!).catch((e: unknown) => this.logger.warn(`Object jobs not run now (the sweep picks them up): ${(e as Error).message}`));
    return done;
  }

  /** A failed job is queued again by a System Admin (it resumes where it stopped). */
  retryJob(ctx: TenantContext, key: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const n = await tx.customObjectJob.updateMany({ where: { organizationId: c.organizationId, objectId: o.id, id, status: 'failed' }, data: { status: 'queued', error: null, finishedAt: null } });
      if (!n.count) throw new NotFoundException('No such stopped job.');
      await audit(tx, c, 'custom_object.job_retried', 'custom_object', o.id, { object: o.key, job: id });
      return { id, status: 'queued' };
    }).then((r) => {
      void this.runJobs(ctx.organizationId!).catch((e: unknown) => this.logger.warn(`Object jobs not run now (the sweep picks them up): ${(e as Error).message}`));
      return r;
    });
  }

  /** Runs open jobs (one company's, or all) a batch per transaction; every 5 minutes and right after a publish or copy. */
  async runJobs(org?: string, rounds = 400): Promise<number> {
    const open = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.customObjectJob.findMany({ where: { status: { in: ['queued', 'running'] }, ...(org ? { organizationId: org } : {}) }, orderBy: { createdAt: 'asc' }, take: 50, select: { id: true, organizationId: true } }));
    let n = 0;
    for (const j of open) {
      const c: CompanyContext = { organizationId: j.organizationId, isSuperAdmin: false, userId: null, role: null, supportSessionId: null };
      for (let round = 0; round < rounds; round++) {
        try {
          n++;
          if (!(await this.tenantPrisma.forTenant(c, (tx) => this.jobBatch(tx, c, j.id)))) break;
        } catch (e) {
          this.logger.error(`Custom-object job ${j.id} stopped: ${(e as Error).message}`);
          const error = (e instanceof HttpException ? e.message : 'Stopped on an unexpected error (logged). Run it again; it resumes where it stopped.').slice(0, 300);
          await this.tenantPrisma.forTenant(c, (tx) => tx.customObjectJob.update({ where: { id: j.id }, data: { status: 'failed', error, finishedAt: new Date() } })).catch(() => undefined);
          break;
        }
      }
    }
    return n;
  }

  /** One batch of a job, inside the job's row lock; true while more is left. */
  private async jobBatch(tx: Tx, c: CompanyContext, id: string): Promise<boolean> {
    await tx.$queryRaw`SELECT id FROM custom_object_jobs WHERE id = ${id}::uuid FOR UPDATE`;
    const j = await tx.customObjectJob.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!j || j.status === 'done' || j.status === 'failed') return false;
    const o = await tx.customObject.findFirstOrThrow({ where: { organizationId: c.organizationId, id: j.objectId } });
    const finish = async (error: string | null = null, audited = !error) => {
      await tx.customObjectJob.update({ where: { id }, data: { status: 'done', error, finishedAt: new Date() } });
      if (audited) await audit(tx, c, 'custom_object.job_done', 'custom_object', o.id, { object: o.key, job: id, kind: j.kind, version: j.targetVersion, done: j.done, skipped: j.skipped, ...(j.kind === 'convert' ? { from: j.fromField, to: j.toField } : {}) });
      return false;
    };
    if (!o.publishedVersion || (j.kind === 'apply' && o.publishedVersion !== j.targetVersion)) return finish(`Included in version ${o.publishedVersion}.`);
    const v = await tx.customObjectVersion.findFirstOrThrow({ where: { organizationId: c.organizationId, objectId: o.id, version: o.publishedVersion } });
    const def = parseObjectDefinition(v.definition);
    let done = 0, skipped = 0, cursor = j.cursor, rows: RecordRow[];
    const clashed: string[] = [];
    if (j.kind === 'apply') {
      rows = await staleRecords(tx, c, o.id, j.targetVersion, JOB_BATCH);
      for (const row of rows as (RecordRow & { deleted_at: Date | null })[]) {
        const values = this.rawValues(o, row);
        await rewriteRecord(tx, c, o.id, row.id, await this.rebuild(tx, c, o, def, row, values, j.targetVersion), false);
        if (!row.deleted_at) {
          // Review 9 / F: a value another record holds (even one saved a moment ago) is left out of the unique index; the
          // record counts as skipped and is named in the job.
          if ((await this.uniquesKeepingOthers(tx, c.organizationId, o, def, row.id, values)).length) {
            skipped++;
            clashed.push(row.id);
          }
        }
        done++;
      }
    } else {
      const from = def.fields.find((f) => f.key === j.fromField);
      const to = def.form.sections.flatMap((s) => s.fields).find((f) => f.key === j.toField);
      const toField = def.fields.find((f) => f.key === j.toField);
      if (!from || !to || !toField) throw new ConflictException('A field of this copy was removed. Start the copy again.');
      rows = await recordsAfter(tx, c, o.id, j.cursor, JOB_BATCH);
      for (const row of rows) {
        cursor = row.id;
        const values = this.rawValues(o, row);
        const val = values[from.key];
        const has = (x: unknown) => x !== undefined && x !== null && x !== '';
        if (!has(val) || has(values[to.key])) continue;
        const cand = convertValue(val, to);
        const checked = cand === undefined ? null : checkAnswers(def.form, { ...values, [to.key]: cand as never });
        const taken = checked && toField.unique ? await tx.customRecordUnique.count({ where: { organizationId: c.organizationId, objectId: o.id, fieldKey: to.key, valueNorm: uniqueNorm(checked.values[to.key]) } }) : 0;
        if (!checked || checked.errors[to.key] || taken) {
          skipped++;
          continue;
        }
        const next = { ...values, [to.key]: checked.values[to.key] } as Answers;
        await rewriteRecord(tx, c, o.id, row.id, await this.rebuild(tx, c, o, def, row, next, o.publishedVersion), true);
        await this.uniques(tx, c.organizationId, o, def, row.id, next);
        // Review 14: the copy shows in the record's history.
        await this.logChange(tx, c, o, def, row.id, [to.key], values, next, 'copy', j.createdBy);
        done++;
      }
    }
    const note = clashed.length ? `${[j.error, `${clashed.length} ${clashed.length === 1 ? 'record keeps a value' : 'records keep a value'} another record has: ${clashed.join(', ')}`].filter(Boolean).join('; ')}`.slice(0, 2000) : j.error;
    if (clashed.length) await audit(tx, c, 'custom_object.job_unique_clash', 'custom_object', o.id, { object: o.key, job: id, records: clashed });
    await tx.customObjectJob.update({ where: { id }, data: { status: 'running', done: { increment: done }, skipped: { increment: skipped }, cursor, error: note } });
    if (rows.length === JOB_BATCH) return true;
    // Review 8: an apply job ends only when no stale record is left (a record locked or written meanwhile is caught next round).
    if (j.kind === 'apply' && (await countStale(tx, c, o.id, j.targetVersion)) > 0) return true;
    j.done += done;
    j.skipped += skipped;
    return finish(note, true);
  }

  /**
   * A job's unique rows for one record (review 9 / F): a value another record holds is skipped, never an error (ON
   * CONFLICT DO NOTHING waits for a writer saving the same value at that moment and never aborts the batch). Returns
   * the fields left out.
   */
  private async uniquesKeepingOthers(tx: Tx, org: string, o: Obj, def: ObjectDefinition, recordId: string, values: Answers): Promise<string[]> {
    await tx.customRecordUnique.deleteMany({ where: { organizationId: org, recordId } });
    const out: string[] = [];
    for (const f of def.fields.filter((x) => x.unique)) {
      const v = values[f.key];
      if (v === undefined || v === null || v === '') continue;
      const n = await tx.$executeRaw`INSERT INTO custom_record_uniques (organization_id, object_id, field_key, value_norm, record_id) VALUES (${org}::uuid, ${o.id}::uuid, ${f.key}, ${uniqueNorm(v)}, ${recordId}::uuid) ON CONFLICT DO NOTHING`;
      if (!n) out.push(f.key);
    }
    return out;
  }

  /**
   * Nightly (design note section 6): records past each object's retention are deleted (restorable for 30 days; never under
   * a legal hold or while a live record links to them); removed fields' values are stripped 30 days after removal; deleted
   * records past 30 days are purged. A batch of 500 per transaction; `rounds` bounds one run per object.
   */
  async sweepRecords(rounds = 200): Promise<{ retained: number; stripped: number; purged: number }> {
    const objects = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.customObject.findMany({ orderBy: [{ organizationId: 'asc' }, { key: 'asc' }] }));
    const out = { retained: 0, stripped: 0, purged: 0 };
    const cutoff = Date.now() - ARCHIVE_DAYS * 86_400_000;
    for (const o of objects) {
      const c: CompanyContext = { organizationId: o.organizationId, isSuperAdmin: false, userId: null, role: null, supportSessionId: null };
      try {
        for (let round = 0; o.retentionMonths > 0 && o.retentionFrom && round < rounds; round++) {
          const ids = await this.tenantPrisma.forTenant(c, async (tx) => {
            // Review 4: the retention is read again for every batch (a change or switch-off stops the sweep at once).
            const [now] = await tx.$queryRaw<{ months: number; from: string | null }[]>`SELECT retention_months AS months, retention_from AS "from" FROM custom_objects WHERE id = ${o.id}::uuid FOR SHARE`;
            if (!now?.months || !now.from) return null;
            const got = await deleteRetained(tx, c, o.id, now.from, now.months, JOB_BATCH);
            if (got.length) {
              await tx.customRecordUnique.deleteMany({ where: { organizationId: o.organizationId, recordId: { in: got } } });
              await audit(tx, c, 'custom_record.retention_deleted', 'custom_object', o.id, { object: o.key, months: now.months, from: now.from, count: got.length, records: got });
            }
            return got;
          });
          if (!ids) break;
          out.retained += ids.length;
          if (ids.length < JOB_BATCH) break;
        }
        for (const a of archivedOf(o).filter((x) => new Date(x.at).getTime() < cutoff)) {
          for (let round = 0; round < rounds; round++) {
            const n = await this.tenantPrisma.forTenant(c, async (tx) => {
              // Review 4: the object row is locked and the field must still be removed (same removal) before any value
              // goes, so a restore (which writes this row) never races the strip.
              await tx.$queryRaw`SELECT id FROM custom_objects WHERE id = ${o.id}::uuid FOR UPDATE`;
              const now = await tx.customObject.findFirstOrThrow({ where: { id: o.id } });
              if (!archivedOf(now).some((x) => x.key === a.key && x.at === a.at)) return null;
              const got = await stripField(tx, c, o.id, a.key, JOB_BATCH);
              if (got < JOB_BATCH) {
                // Last batch: the field is gone for good (its key may be used again for a new field).
                await tx.customObject.update({ where: { id: o.id }, data: { archivedFields: archivedOf(now).filter((x) => x.key !== a.key) as unknown as Prisma.InputJsonValue } });
                await audit(tx, c, 'custom_object.field_stripped', 'custom_object', o.id, { object: o.key, field: a.key, removedAt: a.at });
              }
              return got;
            });
            if (n === null) break;
            out.stripped += n;
            if (n < JOB_BATCH) break;
          }
        }
      } catch (e) {
        this.logger.warn(`Custom object ${o.id}: retention or strip stopped: ${(e as Error).message}`);
      }
    }
    for (const org of [...new Set(objects.map((o) => o.organizationId))]) {
      const c: CompanyContext = { organizationId: org, isSuperAdmin: false, userId: null, role: null, supportSessionId: null };
      for (let round = 0; round < rounds; round++) {
        const n = await this.tenantPrisma.forTenant(c, async (tx) => {
          const ids = await purgeDeleted(tx, c, JOB_BATCH);
          // Review 12: every purge batch is audited with the records it removed for good.
          if (ids.length) await audit(tx, c, 'custom_record.purged', 'organization', org, { count: ids.length, records: ids });
          return ids.length;
        }).catch((e: unknown) => {
          this.logger.warn(`Deleted custom records of ${org} not purged: ${(e as Error).message}`);
          return 0;
        });
        out.purged += n;
        if (n < JOB_BATCH) break;
      }
    }
    if (out.retained || out.stripped || out.purged) this.logger.log(`Custom records: ${out.retained} past retention deleted, ${out.stripped} removed-field values stripped, ${out.purged} purged`);
    return out;
  }

  /**
   * The whole-company export's custom records (review 6): live rows only, `protected` and the slots left out, and every
   * value through the one redaction with the System Admin audience's caps (Confidential and Special never leave).
   */
  async exportRows(tx: Tx, c: CompanyContext, limit: number): Promise<Record<string, unknown>[]> {
    const rows = await exportRecords(tx, c, limit);
    if (!rows.length) return [];
    const gate = await this.fieldAccess.adminGate(tx, c);
    const objects = await tx.customObject.findMany({ where: { organizationId: c.organizationId, id: { in: [...new Set(rows.map((r) => r.object_id))] } } });
    const defs = new Map<string, { o: Obj; def: ObjectDefinition }>();
    // A retired object's records are exported too (its published version, read without the active check).
    for (const o of objects) {
      if (!o.publishedVersion) continue;
      const v = await tx.customObjectVersion.findFirst({ where: { organizationId: o.organizationId, objectId: o.id, version: o.publishedVersion } });
      if (v) defs.set(o.id, { o, def: parseObjectDefinition(v.definition) });
    }
    return rows.flatMap((r) => {
      const d = defs.get(r.object_id);
      if (!d) return [];
      const levelOf = (f: ObjectField) => gate(`obj:${d.o.key}.${f.key}`, 'view');
      const { values } = redactRecord(d.def, r.data ?? {}, levelOf, 'personal');
      const tf = d.def.fields.find((f) => f.key === d.o.titleField && (f.dataClass === 'public' || f.dataClass === 'internal') && !f.statutory);
      const title = tf && ['view', 'edit'].includes(levelOf(tf)) ? r.title : null;
      return [{ ...r, object_key: d.o.key, retired: d.o.status === 'retired', data: values, title }];
    });
  }

  // ------------------------------------------------------------------------------------------ part 2: layouts (PLT-23)

  /** A role of this company for a layout (404 otherwise: another company's role is not found). */
  private async layoutRole(tx: Tx, org: string, roleId: string) {
    const role = await tx.permissionProfile.findFirst({ where: { organizationId: org, id: roleId, archivedAt: null }, select: { id: true, name: true, permissionsJson: true } });
    if (!role) throw new NotFoundException('No such role.');
    return role;
  }

  /**
   * The layout builder (System admins): the object's fields, the company's roles (and which have their own layouts) and,
   * for the default or one role, both devices' layouts. A role without its own layout shows the default (inherited).
   */
  layouts(ctx: TenantContext, key: string, roleId: string | null = null) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      const def = await this.published(tx, o).catch(() => {
        throw new ConflictException('Publish the object first: a layout places its published fields.');
      });
      if (roleId) await this.layoutRole(tx, org, roleId);
      const rows = await tx.customObjectLayout.findMany({ where: { organizationId: org, objectId: o.id } });
      const roles = await tx.permissionProfile.findMany({ where: { organizationId: org, archivedAt: null }, orderBy: { name: 'asc' }, select: { id: true, name: true } });
      const of = (d: LayoutDevice) => {
        const own = rows.find((x) => x.device === d && x.roleId === roleId);
        const base = own ?? rows.find((x) => x.device === d && !x.roleId);
        return { sections: layoutFor(def, base ? (base.sections as unknown as LayoutSection[]) : null), rules: (base?.rules ?? []) as unknown as FormRule[], version: own?.version ?? 0, saved: Boolean(own), inherited: Boolean(roleId && !own) };
      };
      return {
        object: this.view(o),
        fields: this.fieldList(def),
        form: def.form,
        roleId,
        roles: roles.map((r) => ({ id: r.id, name: r.name, desk: rows.some((x) => x.roleId === r.id && x.device === 'desk'), phone: rows.some((x) => x.roleId === r.id && x.device === 'phone') })),
        desk: of('desk'),
        phone: of('phone'),
      };
    });
  }

  /** Saves one device's layout for the default or one role (row lock by version; 0 = none saved yet). Audited. */
  saveLayout(ctx: TenantContext, key: string, device: LayoutDevice, input: { sections: unknown; rules?: unknown; version: number; roleId?: string | null }) {
    if (!(LAYOUT_DEVICES as readonly string[]).includes(device)) throw new BadRequestException('Choose desk or phone.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      if (o.status === 'retired') throw new ConflictException('This object is retired.');
      const def = await this.published(tx, o).catch(() => {
        throw new ConflictException('Publish the object first: a layout places its published fields.');
      });
      const roleId = input.roleId ?? null;
      if (roleId) await this.layoutRole(tx, org, roleId);
      let sections: LayoutSection[];
      let rules: FormRule[];
      try {
        sections = parseLayout(def, input.sections);
        rules = parseLayoutRules(def, input.rules ?? []);
      } catch (e) {
        throw plain(e);
      }
      const data = { sections: sections as unknown as Prisma.InputJsonValue, rules: rules as unknown as Prisma.InputJsonValue, updatedBy: c.userId ?? null, updatedAt: new Date() };
      const clash = () => new ConflictException('Someone else changed this layout. Reload and try again.');
      if (input.version > 0) {
        const n = await tx.customObjectLayout.updateMany({ where: { organizationId: org, objectId: o.id, device, roleId, version: input.version }, data: { ...data, version: { increment: 1 } } });
        if (!n.count) throw clash();
      } else {
        // The partial unique indexes allow one row per object, role (or none) and device: the second of two saves fails.
        try {
          await tx.customObjectLayout.create({ data: { organizationId: org, objectId: o.id, device, roleId, ...data } });
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw clash();
          throw e;
        }
      }
      const keys = (p: 'hidden' | 'locked') => sections.flatMap((x) => x.fields.filter((f) => f[p]).map((f) => f.key));
      await audit(tx, c, 'custom_object.layout_saved', 'custom_object', o.id, { key, device, roleId, sections: sections.length, hidden: keys('hidden'), locked: keys('locked'), rules: rules.length });
      const own = await tx.customObjectLayout.findFirst({ where: { organizationId: org, objectId: o.id, device, roleId } });
      return { sections: layoutFor(def, sections), rules, version: own?.version ?? 0, saved: true, inherited: false };
    });
  }

  /** A role's own layout for one device removed: that role sees the default layout again. Audited. */
  resetLayout(ctx: TenantContext, key: string, device: LayoutDevice, roleId: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      await this.layoutRole(tx, org, roleId);
      const n = await tx.customObjectLayout.deleteMany({ where: { organizationId: org, objectId: o.id, device, roleId } });
      if (n.count) await audit(tx, c, 'custom_object.layout_reset', 'custom_object', o.id, { key, device, roleId });
      return { reset: n.count > 0 };
    });
  }

  /**
   * PLT-23 "Preview as role": each field as a holder of this role sees it on a record of someone else, with why a field
   * is not shown. Their keys give the baseline, the role's field access caps lower it (the strictest of its rows), then
   * the role's layout (its own, else the default) hides or locks. A layout never shows what field access hides.
   */
  previewAs(ctx: TenantContext, key: string, roleId: string, device: LayoutDevice) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      const def = await this.published(tx, o).catch(() => {
        throw new ConflictException('Publish the object first: a layout places its published fields.');
      });
      const role = await this.layoutRole(tx, org, roleId);
      const keys = new Set(keysOf(role.permissionsJson));
      const has = (a: 'view' | 'create' | 'edit' | 'special') => keys.has(objectKey(o.key, a));
      const top: Level = has('edit') ? 'edit' : has('view') ? 'view' : 'hidden';
      const caps = await tx.fieldAccessRule.findMany({ where: { organizationId: org, audience: `role:${roleId}`, fieldSource: 'object', fieldKey: { startsWith: `${o.key}.` } }, select: { fieldKey: true, level: true } });
      const capOf = (f: ObjectField) => caps.filter((r) => r.fieldKey === `${o.key}.${f.key}`).reduce<Level | null>((m, r) => (m ? lower(m, r.level as Level) : (r.level as Level)), null);
      const [layout] = (await this.appliedLayouts(tx, o, [roleId])).filter((l) => l.device === device);
      const sections = layoutFor(def, layout?.sections ?? null);
      const placed = new Map(sections.flatMap((s) => s.fields.map((f) => [f.key, f] as const)));
      const ruled = layout ? layoutRuleState(def, layout.rules, {}) : { hidden: new Set<string>(), locked: new Set<string>(), required: new Set<string>() };
      const fields = def.fields.map((f) => {
        let level: Level = top;
        // As levels(): the personal key matters only where a record belongs to a person.
        if (o.personField && (f.dataClass === 'personal' || f.dataClass === 'confidential') && !keys.has('employee.personal.view')) level = 'hidden';
        if (f.dataClass === 'special') level = has('special') ? top : lower(top, 'masked');
        if (f.statutory && !has('special')) level = lower(level, 'masked');
        const cap = capOf(f);
        if (cap) level = lower(level, cap);
        const onLayout = placed.get(f.key);
        const reason = level === 'hidden' ? 'access' : onLayout?.hidden || ruled.hidden.has(f.key) ? 'layout' : null;
        const locked = level === 'edit' && Boolean(onLayout?.locked || ruled.locked.has(f.key));
        return { key: f.key, label: f.label, type: f.type, level: reason ? 'hidden' : locked ? 'view' : level, reason, capped: Boolean(cap), locked, required: ruled.required.has(f.key) };
      });
      return { role: { id: role.id, name: role.name }, device, canOpen: top !== 'hidden' || has('create'), layoutOf: layout?.roleId ? 'role' : layout ? 'default' : 'form', sections, fields };
    });
  }

  // ------------------------------------------------------------------------------------------ part 2: files

  /** An upload for a file field of this object (pending until scanned); attached when a record is saved with its id. */
  async upload(ctx: TenantContext, user: ScopeUser, key: string, file: { name: string; data: Buffer } | null) {
    if (!file?.data?.length) throw new BadRequestException('Choose a file to attach.');
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      if (!def.fields.some((f) => f.type === 'file')) throw new BadRequestException('This object has no file fields.');
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      await this.mayOpen(tx, c, o, me);
      const writes = (me.who.systemAdmin && !me.who.acting) || (['create', 'edit'] as const).some((a) => me.v.grants.has(objectKey(o.key, a))) || (o.selfService && o.scopeModel === 'follows_person' && Boolean(me.who.own));
      if (!writes) throw new ForbiddenException(`You cannot add or change ${o.pluralLabel.toLowerCase()}.`);
      const f = await this.files.storeIn(tx, c, { area: 'custom-object', name: file.name, data: file.data, allowedMime: OBJECT_FILE_TYPES, maxMb: OBJECT_FILE_MB, via: 'staff' });
      return { id: f.id, name: f.fileName, size: f.size, scan: f.scanStatus, org: c.organizationId };
    });
    // Scanned once committed (inside the transaction the scan may not see it and waits for the sweep).
    void this.files.scan(out.org, out.id).catch(() => undefined);
    return { id: out.id, name: out.name, size: out.size, scan: out.scan };
  }

  /** A record's file: the record in scope, the field read in full by field access, and the file clean. Audited. */
  async openFile(ctx: TenantContext, user: ScopeUser, key: string, id: string, fieldKey: string) {
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      await this.mayOpen(tx, c, o, me);
      const r = await getRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'view'));
      const f = def.fields.find((x) => x.key === fieldKey && x.type === 'file');
      if (!r || !f) throw new NotFoundException('No such file.');
      const gate = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id }])).get(r.id)!;
      if (!['view', 'edit'].includes((await this.levels(tx, c, o, me, r, gate, false))(f))) throw new ForbiddenException(`Your company's field access does not show you ${f.label}, so its file stays closed.`);
      const fileId = this.values(o, def, r, () => 'view')[f.key];
      if (typeof fileId !== 'string') throw new NotFoundException('No such file.');
      const file = await tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: fileId } });
      // only a clean file opens (bytes() refuses the rest): a refused open is not an "opened" entry
      if (file.scanStatus === 'clean') await audit(tx, c, 'custom_record.file_opened', 'custom_record', r.id, { object: o.key, field: f.key, fileId, sha256: file.sha256 });
      return file;
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }

  // ------------------------------------------------------------------------------------------ part 2: search and export

  /** Top-bar search: titles only (never Personal and above), each object's scope, 5 per object, titles the viewer reads. */
  search(ctx: TenantContext, user: ScopeUser, raw: string) {
    const q = raw.trim().slice(0, 100);
    if (q.length < 2) return Promise.resolve([] as { id: string; label: string; secondary: string; href: string }[]);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const objects = await tx.customObject.findMany({ where: { organizationId: c.organizationId, status: 'active', titleField: { not: null } }, orderBy: { label: 'asc' } });
      const out: { id: string; label: string; secondary: string; href: string }[] = [];
      for (const o of objects) {
        const def = await this.published(tx, o).catch(() => null);
        if (!def) continue;
        const me = await this.who(tx, c, user, o);
        if (!(await this.mayOpen(tx, c, o, me).then(() => true, () => false))) continue;
        const rows = await searchTitles(tx, c, o.id, q, objectScopeSql(c, me.v, me.who, me.scope, 'view'), 5);
        const titles = await this.titlesOf(tx, c, o, def, me, rows);
        // A title the viewer does not read in full never answers a search (a match would give it away).
        for (const r of rows) if (titles.get(r.id)?.readable) out.push({ id: r.id, label: titles.get(r.id)!.title!, secondary: o.label, href: `/yx/objects/${o.key}?id=${r.id}` });
      }
      return out;
    });
  }

  // ------------------------------------------------------------------------------------------ part 3: saved views (PLT-26)

  /** The viewer's own views and the company's shared ones for this object (opening the list's checks run each time). */
  views(ctx: TenantContext, user: ScopeUser, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const me = await this.who(tx, c, user, o);
      await this.mayOpen(tx, c, o, me);
      const rows = await tx.customObjectView.findMany({ where: { organizationId: c.organizationId, objectId: o.id, OR: [{ shared: true }, { userId: user.userId ?? '' }] }, orderBy: [{ shared: 'desc' }, { name: 'asc' }] });
      return rows.map((r) => ({ id: r.id, name: r.name, shared: r.shared, mine: r.userId === user.userId, query: r.query }));
    });
  }

  /** A view saved (own; shared by a System Admin only). Its fields must be this object's; values are checked on use. */
  saveView(ctx: TenantContext, user: ScopeUser, key: string, input: { name: string; shared?: boolean; query: { search?: string; filterField?: string; filterValue?: string; sort?: string; dir?: 'asc' | 'desc'; columns?: string[] } }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      await this.mayOpen(tx, c, o, me);
      if (!user.userId || me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      if (input.shared && !me.who.systemAdmin) throw new ForbiddenException('Only a System Admin shares a view with everyone.');
      const q = input.query;
      const known = new Set(def.fields.map((f) => f.key));
      if (q.filterField && !def.fields.find((f) => f.key === q.filterField)?.slot) throw new BadRequestException('Filter on a field marked for filtering.');
      if (q.sort && !['title', 'updated_at'].includes(q.sort) && !def.fields.find((f) => f.key === q.sort)?.slot) throw new BadRequestException('Sort on a field marked for it.');
      if (q.columns?.some((k) => !known.has(k))) throw new BadRequestException('Show columns of this object only.');
      if ((await tx.customObjectView.count({ where: { organizationId: c.organizationId, objectId: o.id, userId: user.userId } })) >= 20) throw new ConflictException('You have 20 views here. Delete one first.');
      const query = { ...(q.search ? { search: q.search } : {}), ...(q.filterField ? { filterField: q.filterField, filterValue: q.filterValue ?? '' } : {}), ...(q.sort ? { sort: q.sort, dir: q.dir === 'asc' ? 'asc' : 'desc' } : {}), ...(q.columns ? { columns: q.columns } : {}) };
      try {
        const v = await tx.customObjectView.create({ data: { organizationId: c.organizationId, objectId: o.id, userId: user.userId, name: input.name, shared: Boolean(input.shared), query } });
        await audit(tx, c, 'custom_object.view_saved', 'custom_object', o.id, { key, view: v.id, shared: v.shared });
        return { id: v.id, name: v.name, shared: v.shared, mine: true, query };
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('You have a view with that name. Choose another name.');
        throw e;
      }
    });
  }

  /** A view removed: your own, or a shared one by a System Admin. */
  removeView(ctx: TenantContext, user: ScopeUser, key: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const me = await this.who(tx, c, user, o);
      const v = await tx.customObjectView.findFirst({ where: { organizationId: c.organizationId, objectId: o.id, id } });
      const may = v && !me.who.acting && (v.userId === user.userId || (v.shared && me.who.systemAdmin));
      if (!may) throw new NotFoundException('No such view.');
      await tx.customObjectView.delete({ where: { id: v.id } });
      await audit(tx, c, 'custom_object.view_removed', 'custom_object', o.id, { key, view: v.id });
      return {};
    });
  }

  /**
   * Part 3: the options of a link, place or cost centre field, searched and paged (20 a page; `more` when there are
   * further pages). A link offers only records of the other object the viewer sees, by titles they read in full.
   */
  pickOptions(ctx: TenantContext, user: ScopeUser, key: string, field: string, raw: string, page = 1) {
    const q = raw.trim().slice(0, 100);
    const size = 20;
    const at = Math.max(1, Math.min(500, page));
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      const def = await this.published(tx, o);
      await this.mayOpen(tx, c, o, await this.who(tx, c, user, o));
      const f = def.fields.find((x) => x.key === field && ['record', 'location', 'cost_centre'].includes(x.type));
      if (!f) throw new BadRequestException('Choose a link, place or cost centre field.');
      let options: { value: string; label: string }[] = [];
      let more = false;
      if (f.type === 'record') {
        const t = await this.target(tx, c, user, f.relation!.to);
        if (t) {
          const rows = await searchTitles(tx, c, t.o.id, q, objectScopeSql(c, t.me.v, t.me.who, t.me.scope, 'view'), size + 1, (at - 1) * size);
          more = rows.length > size;
          const titles = await this.titlesOf(tx, c, t.o, t.def, t.me, rows.slice(0, size));
          options = rows.slice(0, size).flatMap((r) => (titles.get(r.id)?.readable ? [{ value: r.id, label: titles.get(r.id)!.title! }] : []));
        }
      } else {
        const name = q ? { contains: q, mode: 'insensitive' as const } : undefined;
        const rows =
          f.type === 'location'
            ? (await tx.location.findMany({ where: { organizationId: org, ...(name ? { name } : {}) }, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip: (at - 1) * size, take: size + 1, select: { id: true, name: true } })).map((x) => ({ value: x.id, label: x.name }))
            : (await tx.costCentre.findMany({ where: { organizationId: org, ...(name ? { OR: [{ name }, { code: name }] } : {}) }, orderBy: [{ code: 'asc' }, { id: 'asc' }], skip: (at - 1) * size, take: size + 1, select: { id: true, name: true, code: true } })).map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }));
        more = rows.length > size;
        options = rows.slice(0, size);
      }
      return { options, page: at, more };
    });
  }

  /**
   * A list's CSV (design note §5): the same filter and scope as the list, every row through the gate and the one
   * redaction, at most 10,000 rows. Audited with the row count and field keys, never values.
   */
  exportCsv(ctx: TenantContext, user: ScopeUser, key: string, q: { filterField?: string; filterValue?: string; sort?: string; dir?: 'asc' | 'desc' }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      await this.mayOpen(tx, c, o, me);
      const view = objectScopeSql(c, me.v, me.who, me.scope, 'view');
      const f = q.filterField ? def.fields.find((x) => x.key === q.filterField) : undefined;
      if (q.filterField && !f?.slot) throw new BadRequestException('You can filter only on the fields marked for it.');
      if (f) {
        const probe = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id: 'probe', personId: null, legalEntityId: null }])).get('probe')!;
        if ((f.dataClass === 'personal' && !(me.who.systemAdmin || tenantWide(me.v, 'employee.personal.view'))) || !['view', 'edit'].includes(probe(`obj:${o.key}.${f.key}`, 'view'))) throw new ForbiddenException(`You cannot filter on ${f.label}.`);
      }
      const shaped: (ReturnType<CustomObjectsService['shape']> & { links: Record<string, { title: string | null; visible: boolean }>; files: Record<string, { name: string }>; names: Record<string, string> })[] = [];
      let total = 0;
      for (let offset = 0; offset < OBJECT_EXPORT_ROWS; offset += 500) {
        const page = await listRecords(tx, c, o.id, view, { filter: f?.slot ? { slot: f.slot, value: q.filterValue ?? '' } : null, sort: { slot: 'updated_at', dir: q.dir === 'asc' ? 'asc' : 'desc' }, limit: 500, offset });
        total = page.total;
        if (!page.rows.length) break;
        const gates = await this.fieldAccess.recordGates(tx, c, me.v, page.rows.map((r) => ({ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id })));
        const names = await this.names(tx, c.organizationId, page.rows);
        const rows = [];
        for (const r of page.rows) rows.push(this.shape(o, def, r, await this.levels(tx, c, o, me, r, gates.get(r.id)!, false), r.person_id ? (names.get(r.person_id) ?? null) : null, false));
        shaped.push(...((await this.decorate(tx, c, user, def, rows)) as typeof shaped));
        if (page.rows.length < 500) break;
      }
      const cols = def.fields.filter((x) => shaped.some((r) => r.levels[x.key] !== 'hidden'));
      const opt = (x: ObjectField, v: unknown) => def.form.sections.flatMap((s) => s.fields).find((y) => y.key === x.key)?.options?.find((op) => op.value === v)?.label ?? String(v);
      const cell = (r: (typeof shaped)[number], x: ObjectField): unknown => {
        const v = r.values[x.key];
        if (r.levels[x.key] === 'hidden' || v === null || v === undefined) return '';
        if (r.levels[x.key] === 'masked') return v;
        if (x.type === 'record') return r.links[x.key]?.visible ? (r.links[x.key].title ?? 'A record') : 'A record you cannot open';
        if (x.type === 'file') return r.files[x.key]?.name ?? '';
        if (x.type === 'person' && x.key === o.personField) return r.person ?? '';
        if (x.type === 'choice') return opt(x, v);
        if (x.type === 'multi_choice' && Array.isArray(v)) return v.map((y) => opt(x, y)).join('; ');
        if (x.type === 'checkbox') return v ? 'Yes' : 'No';
        if (x.type === 'location' || x.type === 'cost_centre' || x.type === 'person') return r.names[x.key] ?? '';
        return v;
      };
      const lines = [['Record', ...cols.map((x) => x.label), 'Updated'].map(csvCell).join(','), ...shaped.map((r) => [r.title ?? '', ...cols.map((x) => cell(r, x)), r.updatedAt].map((v) => (typeof v === 'number' ? String(v) : csvCell(v))).join(','))];
      await audit(tx, c, 'custom_record.exported', 'custom_object', o.id, { object: o.key, rows: shaped.length, fields: cols.map((x) => x.key), cut: total > shaped.length });
      return { name: `${o.key}-${todayIst()}.csv`, csv: lines.join('\r\n') + '\r\n', rows: shaped.length, cut: total > shaped.length };
    });
  }

  /** The objects the viewer can open records of (menus): live, and they hold a key, are a member, or self-service. */
  available(ctx: TenantContext, user: ScopeUser) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const objects = await tx.customObject.findMany({ where: { organizationId: c.organizationId, status: 'active' }, orderBy: { label: 'asc' } });
      const out = [];
      for (const o of objects) {
        const me = await this.who(tx, c, user, o);
        const keyed = ['view', 'create'].some((a) => me.v.grants.has(objectKey(o.key, a as 'view')));
        const member = o.scopeModel === 'restricted' && user.userId ? await tx.customObjectMember.count({ where: { organizationId: c.organizationId, objectId: o.id, userId: user.userId } }) : 0;
        const selfRecords = o.scopeModel === 'follows_person' && me.who.own ? true : false;
        if ((me.who.systemAdmin && !me.who.acting) || keyed || member || selfRecords) out.push({ key: o.key, label: o.label, pluralLabel: o.pluralLabel, selfService: o.selfService });
      }
      return out;
    });
  }

  // ------------------------------------------------------------------------------------------ part 3: public API, webhooks

  /**
   * Design §5 (Public API): a named key whose scopes list the object and action. The key sees the whole company's records
   * of the object (it has no place), only Public and Internal fields (the Internal ceiling: Personal, Confidential,
   * Special, statutory and files never go out) and less where the company capped the key on the field access page.
   */
  private async apiObject(tx: Tx, c: CompanyContext, k: CallingApiKey, key: string, action: 'view' | 'create' | 'edit') {
    const scope = `obj.${key}.${action}`;
    if (!k.id || !k.scopes.includes(scope)) throw new ForbiddenException(`This API key may not do this: it needs the ${scope} scope.`);
    const o = await tx.customObject.findFirst({ where: { organizationId: c.organizationId, key, status: 'active' } });
    // Restricted objects are members-only: never served through the API (as another company's object: not found).
    if (!o || !o.publishedVersion || o.scopeModel === 'restricted') throw new NotFoundException('No such object.');
    return { o, def: await this.published(tx, o) };
  }

  /** The key's caps (the field access page, audience apikey:<id>); every record, so the reach is the whole company. */
  private async apiLevels(tx: Tx, c: CompanyContext, k: CallingApiKey, o: Obj, canEdit: boolean): Promise<(f: ObjectField) => Level> {
    const rows = await tx.fieldAccessRule.findMany({ where: { organizationId: c.organizationId, audience: `apikey:${k.id}`, fieldSource: 'object' }, select: { fieldKey: true, level: true } });
    const caps = new Map(rows.map((r) => [r.fieldKey, r.level as Level]));
    return (f) => {
      if (!(f.dataClass === 'public' || f.dataClass === 'internal') || f.statutory || f.type === 'file') return 'hidden';
      const base: Level = canEdit ? 'edit' : 'view';
      const cap = caps.get(`${o.key}.${f.key}`);
      return cap ? lower(base, cap) : base;
    };
  }

  private apiShape(o: Obj, def: ObjectDefinition, row: RecordRow, levelOf: (f: ObjectField) => Level) {
    const { values } = redactRecord(def, this.values(o, def, row, levelOf), levelOf, 'internal');
    return { id: row.id, object: o.key, values, version: row.version, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString() };
  }

  apiRecords(ctx: TenantContext, k: CallingApiKey, key: string, page = 1, pageSize = 50) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { o, def } = await this.apiObject(tx, c, k, key, 'view');
      const levelOf = await this.apiLevels(tx, c, k, o, false);
      const size = Math.max(1, Math.min(100, pageSize));
      const at = Math.max(1, Math.min(10_000, page));
      const { rows, total } = await listRecords(tx, c, o.id, Prisma.sql`TRUE`, { filter: null, sort: { slot: 'updated_at', dir: 'desc' }, limit: size, offset: (at - 1) * size });
      return { data: rows.map((r) => this.apiShape(o, def, r, levelOf)), page: at, pageSize: size, total };
    });
  }

  apiRecord(ctx: TenantContext, k: CallingApiKey, key: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { o, def } = await this.apiObject(tx, c, k, key, 'view');
      const row = await getRecord(tx, c, o.id, id, Prisma.sql`TRUE`);
      if (!row) throw new NotFoundException('No such record.');
      return this.apiShape(o, def, row, await this.apiLevels(tx, c, k, o, false));
    });
  }

  /** A link from the API: the key reads the linked object too, and the record is live there (files: never through the API). */
  private async apiCheckLinks(tx: Tx, c: CompanyContext, k: CallingApiKey, def: ObjectDefinition, values: Answers, current: Record<string, unknown>) {
    for (const f of def.fields.filter((x) => x.type === 'record')) {
      const id = values[f.key];
      if (typeof id !== 'string' || current[f.key] === id) continue;
      const to = k.scopes.includes(`obj.${f.relation!.to}.view`) ? await tx.customObject.findFirst({ where: { organizationId: c.organizationId, key: f.relation!.to, status: 'active', scopeModel: { not: 'restricted' } } }) : null;
      if (!to || !(await recordsByIds(tx, c, to.id, [id], Prisma.sql`TRUE`)).length) throw new BadRequestException(`"${f.label}": choose a record this key can read.`);
    }
  }


  apiCreate(ctx: TenantContext, k: CallingApiKey, key: string, input: unknown) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { o, def } = await this.apiObject(tx, c, k, key, 'create');
      const { values, errors } = checkAnswers(def.form, input);
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
      const levelOf = await this.apiLevels(tx, c, k, o, true);
      this.refuseLocked(def, levelOf, Object.keys(values));
      // A key holds no role: the company's default layouts (and their rules) apply.
      await this.layoutChecks(tx, o, def, [], values, [], levelOf, false);
      await this.checkPicks(tx, org, def, values);
      await this.apiCheckLinks(tx, c, k, def, values, {});
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`object-records:${o.id}`}))`;
      if ((await countRecords(tx, c, o.id)) >= OBJECT_LIMITS.records) throw new ConflictException(`An object holds up to ${OBJECT_LIMITS.records.toLocaleString('en-IN')} records.`);
      const id = randomUUID();
      const personId = o.personField && typeof values[o.personField] === 'string' ? (values[o.personField] as string) : null;
      const place = await this.place(tx, c, def, values, personId, null);
      await insertRecord(tx, c, o.id, id, this.write(o, def, id, values, place, o.publishedVersion!), null);
      await this.uniques(tx, org, o, def, id, values);
      await writeLinks(tx, c, id, this.linksOf(def, values));
      await audit(tx, c, 'custom_record.created', 'custom_record', id, { object: o.key, fields: Object.keys(values), via: 'api', apiKey: k.id });
      await this.logChange(tx, c, o, def, id, Object.keys(values), {}, values, 'api', null);
      return { id, hook: this.hookOf(o, id, 'created', Object.keys(values)) };
    }));
  }

  apiUpdate(ctx: TenantContext, k: CallingApiKey, key: string, id: string, input: { values: unknown; version: number }) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { o, def } = await this.apiObject(tx, c, k, key, 'edit');
      const row = await getRecord(tx, c, o.id, id, Prisma.sql`TRUE`, true);
      if (!row) throw new NotFoundException('No such record.');
      const current = this.currentOf(o, def, row);
      const sent = (input.values && typeof input.values === 'object' ? input.values : {}) as Record<string, unknown>;
      const levelOf = await this.apiLevels(tx, c, k, o, true);
      // Security review (part 3): every field sent must be one the key may edit, changed or not (no guessing).
      this.refuseLocked(def, levelOf, this.sentKeys(def, sent));
      const { values, errors } = checkAnswers(def.form, { ...current, ...sent });
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
      const changed = def.fields.filter((f) => f.key in sent && JSON.stringify(values[f.key] ?? null) !== JSON.stringify(current[f.key] ?? null)).map((f) => f.key);
      await this.layoutChecks(tx, o, def, [], values, changed, levelOf, false);
      await this.checkPicks(tx, org, def, values);
      await this.apiCheckLinks(tx, c, k, def, values, current);
      const { place } = await this.placeFor(tx, c, o, def, values, row, null);
      if (!(await updateRecord(tx, c, o.id, id, input.version, Prisma.sql`TRUE`, this.write(o, def, id, values, place, o.publishedVersion!, row), null))) throw new ConflictException('Someone else changed this record. Read it again and retry.');
      await this.uniques(tx, org, o, def, id, values);
      await writeLinks(tx, c, id, this.linksOf(def, values), archivedOf(o).map((a) => a.key));
      await audit(tx, c, 'custom_record.updated', 'custom_record', id, { object: o.key, fields: changed, via: 'api', apiKey: k.id });
      await this.logChange(tx, c, o, def, id, changed, current, values, 'api', null);
      return { id, hook: changed.length ? this.hookOf(o, id, 'updated', changed) : null };
    }));
  }

  /**
   * Design §5 (Webhooks): object.<key>.created / updated / deleted with the record id, the object key and the changed
   * field keys; values only of Public and Internal fields the company has not capped for System Admins (never files).
   */
  /**
   * Security review (part 3): a thin event: the record id, the object, the event and the changed field keys, never a
   * value. The receiver reads the record with a scoped API key (field access and the key's caps apply there), as
   * Stripe and HubSpot thin events. Restricted objects (members only) never send one.
   */
  private hookOf(o: Obj, id: string, event: 'created' | 'updated' | 'deleted' | 'restored', fields: string[]): Hook | null {
    if (o.scopeModel === 'restricted' || !o.sendWebhooks) return null;
    return { event: `object.${o.key}.${event}`, data: { object: o.key, recordId: id, event, fields, at: new Date().toISOString() } };
  }

  /** After the commit: the company webhook (never fails the write; signed and allow-listed by the webhook worker). */
  private async withHook<T extends { hook?: Hook | null }>(ctx: TenantContext, done: Promise<T>): Promise<Omit<T, 'hook'>> {
    const { hook, ...rest } = await done;
    if (hook && ctx.organizationId) await this.webhooks.enqueue(ctx.organizationId, hook.event, hook.data).catch((e: unknown) => this.logger.warn(`Webhook ${hook.event} not queued: ${(e as Error).message}`));
    return rest;
  }
}

/** PLT-26 import limits (a bigger file is split by the person importing). */
export const IMPORT_LIMITS = { rows: 500, bytes: 1024 * 1024 } as const;

/** A row's error in words: field messages by label, else the refusal's message. */
function rowMessage(def: ObjectDefinition, e: unknown): string {
  const body = e && typeof e === 'object' && 'getResponse' in e ? (e as { getResponse: () => unknown }).getResponse() : null;
  const errs = body && typeof body === 'object' && 'errors' in body ? (body as { errors: Record<string, string> }).errors : null;
  if (errs) return Object.entries(errs).map(([k, m]) => `${def.fields.find((f) => f.key === k)?.label ?? k}: ${m}`).join('; ');
  if (e instanceof BadRequestException || e instanceof ForbiddenException || e instanceof ConflictException || e instanceof NotFoundException) return e.message;
  throw e;
}

export interface Hook {
  event: string;
  data: Record<string, unknown>;
}
