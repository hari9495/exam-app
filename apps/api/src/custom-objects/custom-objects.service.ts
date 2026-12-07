import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { OrgSecretsCryptoService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, tenantWide, type ScopeUser, type Viewer } from '../access/scope';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { EmployeeHistoryService } from '../employee-history/employee-history.service';
import { FieldAccessService, type FieldGate } from '../field-access/field-access.service';
import { RuleError } from '../rules-engine/conditions';
import { checkAnswers, type Answers } from '../rules-engine/forms';
import { lower, type Level } from '../field-access/field-access-rules';
import {
  LAYOUT_DEVICES, OBJECT_KEY, OBJECT_LIMITS, SCOPE_MODELS, checkObjectSettings, isProtected, layoutFor, objectKey, parseLayout, parseObjectDefinition, redactRecord, uniqueNorm,
  type LayoutDevice, type LayoutSection, type ObjectDefinition, type ObjectField, type ScopeModel, type Slot,
} from './object-rules';
import { mayCreateSql, objectScopeSql, type ScopeObject, type ScopeWho } from './object-scope';
import {
  countLinksTo, countRecords, exportRecords, getRecord, holderOfFile, insertRecord, linkingRecords, listRecords, recordsByIds, searchTitles, softDeleteRecord, updateRecord, writeLinks,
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
}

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
    return { id: o.id, key: o.key, label: o.label, pluralLabel: o.pluralLabel, description: o.description, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, selfService: o.selfService, status: o.status, publishedVersion: o.publishedVersion, version: o.version, draft: o.draft, updatedAt: o.updatedAt.toISOString() };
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
      return { ...this.view(o), versions: versions.map((v) => ({ version: v.version, publishedAt: v.publishedAt.toISOString() })), members: members.map((m) => m.userId), limits: OBJECT_LIMITS };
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

  /** The draft (definition and settings) is edited freely; nothing changes for records until it is published. */
  saveDraft(ctx: TenantContext, key: string, dto: ObjectSettingsInput & { definition: unknown; version: number }) {
    const s = this.settings(dto);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      if (o.status === 'retired') throw new ConflictException('This object is retired.');
      // A published object's scope model, person field and title field change only with a second person (part 5): kept
      // here. The title is a stored copy of one field, so a new title field would show old rows' values at its level.
      const locked = o.publishedVersion ? { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField } : {};
      const n = await tx.customObject.updateMany({ where: { id: o.id, version: dto.version }, data: { ...s, ...locked, draft: (dto.definition ?? { sections: [], rules: [] }) as Prisma.InputJsonValue, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone else changed this object. Reload and try again.');
      return this.view(await tx.customObject.findFirstOrThrow({ where: { id: o.id } }));
    });
  }

  /** Checks the draft again and freezes it as the next version; the object is then live. Audited with the field diff. */
  publish(ctx: TenantContext, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      if (o.status === 'retired') throw new ConflictException('This object is retired.');
      let def: ObjectDefinition;
      try {
        def = parseObjectDefinition(o.draft);
        checkObjectSettings(def, { scopeModel: o.scopeModel as ScopeModel, personField: o.personField, titleField: o.titleField });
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
      for (const l of await tx.customObjectLayout.findMany({ where: { organizationId: org, objectId: o.id } })) {
        const bad = (l.sections as unknown as LayoutSection[]).flatMap((s) => s.fields).find((x) => (x.hidden || x.locked) && required.has(x.key));
        if (bad) throw new BadRequestException(`"${def.fields.find((f) => f.key === bad.key)?.label ?? bad.key}" is now required but is hidden or locked on the ${l.device} page layout. Show it and unlock it there, then publish.`);
      }
      const before = o.publishedVersion ? await this.published(tx, o).catch(() => null) : null;
      if (before) {
        // Part 1: a published field keeps its key, type and slot, and its class only tightens (the rest is part 5).
        for (const f of before.fields) {
          const now = def.fields.find((x) => x.key === f.key);
          if (!now) throw new BadRequestException(`"${f.label}" is published; archiving a field comes with definition changes (part 5).`);
          if (now.type !== f.type) throw new BadRequestException(`"${f.label}" keeps its type once published.`);
          if (now.relation?.to !== f.relation?.to) throw new BadRequestException(`"${f.label}" keeps the object it links to once published.`);
          if (now.slot !== f.slot || now.unique !== f.unique) throw new BadRequestException(`"${f.label}": filtering and uniqueness stay as published.`);
          const rank = ['public', 'internal', 'personal', 'confidential', 'special'];
          if (rank.indexOf(now.dataClass) < rank.indexOf(f.dataClass) || (f.statutory && !now.statutory)) throw new BadRequestException(`"${f.label}": a class only tightens once published (loosening needs a second person, part 5).`);
          if (isProtected(now) !== isProtected(f)) throw new BadRequestException(`"${f.label}": moving a value into or out of the protected store comes with definition changes (part 5).`);
        }
      }
      const version = (o.publishedVersion ?? 0) + 1;
      await tx.customObjectVersion.create({ data: { organizationId: org, objectId: o.id, version, definition: o.draft as Prisma.InputJsonValue, publishedBy: c.userId ?? null } });
      await tx.customObject.update({ where: { id: o.id }, data: { status: 'active', publishedVersion: version, version: { increment: 1 }, updatedBy: c.userId ?? null, updatedAt: new Date() } });
      const keys = (d: ObjectDefinition | null) => new Set(d?.fields.map((f) => f.key) ?? []);
      await audit(tx, c, 'custom_object.version_published', 'custom_object', o.id, { key, version, added: [...keys(def)].filter((k) => !keys(before).has(k)), classes: Object.fromEntries(def.fields.map((f) => [f.key, f.dataClass])) });
      return { key, version };
    });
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
    const out: Record<string, unknown> = { ...(row.data ?? {}) };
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

  /** The object's layouts for both devices (saved, or the form's sections), with fields since added brought in. */
  private async layoutsOf(tx: Tx, o: Obj, def: ObjectDefinition) {
    const saved = await tx.customObjectLayout.findMany({ where: { organizationId: o.organizationId, objectId: o.id } });
    const of = (d: LayoutDevice) => {
      const row = saved.find((x) => x.device === d);
      return { sections: layoutFor(def, row ? (row.sections as unknown as LayoutSection[]) : null), version: row?.version ?? 0, saved: Boolean(row) };
    };
    return { desk: of('desk'), phone: of('phone') };
  }

  /** Fields locked on either layout: only a System Admin changes them (a layout locks; it never opens). */
  private async lockedKeys(tx: Tx, o: Obj): Promise<Set<string>> {
    const saved = await tx.customObjectLayout.findMany({ where: { organizationId: o.organizationId, objectId: o.id }, select: { sections: true } });
    return new Set(saved.flatMap((x) => (x.sections as unknown as LayoutSection[]).flatMap((s) => s.fields.filter((f) => f.locked).map((f) => f.key))));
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
  records(ctx: TenantContext, user: ScopeUser, key: string, q: { filterField?: string; filterValue?: string; sort?: string; dir?: 'asc' | 'desc'; page?: number }) {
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
      // Sorting by the title orders by the title field's value: only for a viewer who reads that field.
      if (q.sort === 'title' && o.titleField) {
        const probe = (await this.fieldAccess.recordGates(tx, c, me.v, [{ id: 'probe', personId: null, legalEntityId: null }])).get('probe')!;
        if (!['view', 'edit'].includes(probe(`obj:${o.key}.${o.titleField}`, 'view'))) throw new ForbiddenException('You cannot sort by the title.');
      }
      const sortSlot = q.sort === 'title' || q.sort === 'updated_at' || !q.sort ? ((q.sort ?? 'updated_at') as 'title' | 'updated_at') : await slotOf(q.sort);
      const page = Math.max(1, Math.min(200, Number(q.page) || 1));
      const { rows, total } = await listRecords(tx, c, o.id, view, { filter: filterSlot ? { slot: filterSlot, value: q.filterValue ?? '' } : null, sort: { slot: sortSlot!, dir: q.dir === 'asc' ? 'asc' : 'desc' }, limit: 50, offset: (page - 1) * 50 });
      const gates = await this.fieldAccess.recordGates(tx, c, me.v, rows.map((r) => ({ id: r.id, personId: r.person_id, legalEntityId: r.legal_entity_id })));
      const editable = new Set((await Promise.all(rows.map(async (r) => ((await getRecord(tx, c, o.id, r.id, objectScopeSql(c, me.v, me.who, me.scope, 'edit'))) ? r.id : null)))).filter((x): x is string => Boolean(x)));
      const names = await this.names(tx, c.organizationId, rows);
      const out = [];
      for (const r of rows) out.push(this.shape(o, def, r, await this.levels(tx, c, o, me, r, gates.get(r.id)!, editable.has(r.id)), r.person_id ? (names.get(r.person_id) ?? null) : null, editable.has(r.id)));
      const canCreate = !me.who.acting && (me.who.systemAdmin || me.v.grants.has(objectKey(o.key, 'create')) || (o.selfService && o.scopeModel === 'follows_person' && Boolean(me.who.own)));
      return { object: this.view(o), fields: this.fieldList(def), form: def.form, rows: await this.decorate(tx, c, user, def, out), total, totalCapped: total > 10_000, page, canCreate, unlocked: me.who.systemAdmin && !me.who.acting, layouts: await this.layoutsOf(tx, o, def) };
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
      return { object: this.view(o), fields: this.fieldList(def), form: def.form, record, canDelete, related: await this.related(tx, c, user, o, row.id), layouts: await this.layoutsOf(tx, o, def), activity };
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
  private write(o: Obj, def: ObjectDefinition, recordId: string, values: Answers, place: { legalEntityId: string | null; locationId: string | null; departmentId: string | null }, version: number): RecordWrite {
    const data: Record<string, unknown> = {};
    const prot: Record<string, unknown> = {};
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
  private refuseLocked(def: ObjectDefinition, levelOf: (f: ObjectField) => Level, changed: string[]) {
    const locked = def.fields.filter((f) => changed.includes(f.key) && levelOf(f) !== 'edit');
    if (locked.length) throw new ForbiddenException(`You may not set: ${locked.map((f) => f.label).join(', ')}.`);
  }

  createRecord(ctx: TenantContext, user: ScopeUser, key: string, input: unknown) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      const def = await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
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
      this.refuseLocked(def, await this.levels(tx, c, o, me, pseudo, gate, true), Object.keys(values));
      await this.checkLinks(tx, c, user, def, values, {}, id);
      await insertRecord(tx, c, o.id, id, this.write(o, def, id, values, place, o.publishedVersion!), user.userId ?? null);
      await this.uniques(tx, org, o, def, id, values);
      await writeLinks(tx, c, id, this.linksOf(def, values));
      await audit(tx, c, 'custom_record.created', 'custom_record', id, { object: o.key, fields: Object.keys(values) });
      return { id, hook: await this.hookOf(tx, c, o, def, id, 'created', Object.keys(values), values) };
    }));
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
      const current = this.values(o, def, row, () => 'view');
      const sent = (input.values && typeof input.values === 'object' ? input.values : {}) as Record<string, unknown>;
      const { values, errors } = checkAnswers(def.form, { ...current, ...sent });
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
      const changed = def.fields.filter((f) => f.key in sent && JSON.stringify(values[f.key] ?? null) !== JSON.stringify(current[f.key] ?? null)).map((f) => f.key);
      this.refuseLocked(def, levelOf, changed);
      // Part 2 (PLT-23): a field locked on the page layout is changed by a System Admin only.
      if (!(me.who.systemAdmin && !me.who.acting)) {
        const locked = await this.lockedKeys(tx, o);
        const hit = def.fields.filter((f) => changed.includes(f.key) && locked.has(f.key));
        if (hit.length) throw new ForbiddenException(`Locked on this object's page layout: ${hit.map((f) => f.label).join(', ')}. Ask your System Admin to change it.`);
      }
      await this.checkPicks(tx, org, def, values);
      await this.checkLinks(tx, c, user, def, values, current, id);
      const personId = o.personField && typeof values[o.personField] === 'string' ? (values[o.personField] as string) : null;
      // The record keeps its place unless its person or a location field says where it is (never the editor's own place).
      const placed = Boolean(personId) || def.fields.some((f) => f.type === 'location' && typeof values[f.key] === 'string');
      const place = placed ? await this.place(tx, c, def, values, personId, me.who.own) : { legalEntityId: row.legal_entity_id, locationId: row.location_id, departmentId: row.department_id };
      // A record never moves out of the writer's reach by an edit.
      const [ok] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT ${mayCreateSql(c, me.v, me.who, { ...me.scope }, { personId, ...place })} OR ${me.who.systemAdmin && !me.who.acting} AS ok`;
      const moved = personId !== row.person_id || place.legalEntityId !== row.legal_entity_id || place.locationId !== row.location_id || place.departmentId !== row.department_id;
      if (!ok?.ok && moved) throw new ForbiddenException('You cannot move this record out of your reach.');
      if (!(await updateRecord(tx, c, o.id, id, input.version, edit, this.write(o, def, id, values, place, o.publishedVersion!), user.userId ?? null))) throw new ConflictException('Someone else changed this record. Reload and try again.');
      await this.uniques(tx, org, o, def, id, values);
      await writeLinks(tx, c, id, this.linksOf(def, values));
      await audit(tx, c, 'custom_record.updated', 'custom_record', id, { object: o.key, fields: changed });
      return { id, hook: changed.length ? await this.hookOf(tx, c, o, def, id, 'updated', changed, values) : null };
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
      return { hook: await this.hookOf(tx, c, o, def, id, 'deleted', [], {}) };
    }));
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

  /** The object's desk and phone layouts with its fields, for the layout builder (System admins). */
  layouts(ctx: TenantContext, key: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      const def = await this.published(tx, o).catch(() => {
        throw new ConflictException('Publish the object first: a layout places its published fields.');
      });
      return { object: this.view(o), fields: this.fieldList(def), ...(await this.layoutsOf(tx, o, def)) };
    });
  }

  /** Saves one device's layout (row lock by version; 0 = none saved yet). Audited with the hidden and locked keys. */
  saveLayout(ctx: TenantContext, key: string, device: LayoutDevice, input: { sections: unknown; version: number }) {
    if (!(LAYOUT_DEVICES as readonly string[]).includes(device)) throw new BadRequestException('Choose desk or phone.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const o = await this.objectOr404(tx, org, key);
      if (o.status === 'retired') throw new ConflictException('This object is retired.');
      const def = await this.published(tx, o).catch(() => {
        throw new ConflictException('Publish the object first: a layout places its published fields.');
      });
      let sections: LayoutSection[];
      try {
        sections = parseLayout(def, input.sections);
      } catch (e) {
        throw plain(e);
      }
      const data = { sections: sections as unknown as Prisma.InputJsonValue, updatedBy: c.userId ?? null, updatedAt: new Date() };
      if (input.version > 0) {
        const n = await tx.customObjectLayout.updateMany({ where: { organizationId: org, objectId: o.id, device, version: input.version }, data: { ...data, version: { increment: 1 } } });
        if (!n.count) throw new ConflictException('Someone else changed this layout. Reload and try again.');
      } else {
        try {
          await tx.customObjectLayout.create({ data: { organizationId: org, objectId: o.id, device, ...data } });
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Someone else changed this layout. Reload and try again.');
          throw e;
        }
      }
      const keys = (p: 'hidden' | 'locked') => sections.flatMap((x) => x.fields.filter((f) => f[p]).map((f) => f.key));
      await audit(tx, c, 'custom_object.layout_saved', 'custom_object', o.id, { key, device, sections: sections.length, hidden: keys('hidden'), locked: keys('locked') });
      return (await this.layoutsOf(tx, o, def))[device];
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

  private async refuseLayoutLocked(tx: Tx, o: Obj, def: ObjectDefinition, changed: string[]) {
    const locked = await this.lockedKeys(tx, o);
    const hit = def.fields.filter((f) => changed.includes(f.key) && locked.has(f.key));
    if (hit.length) throw new ForbiddenException(`Locked on this object's page layout: ${hit.map((f) => f.label).join(', ')}.`);
  }

  apiCreate(ctx: TenantContext, k: CallingApiKey, key: string, input: unknown) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { o, def } = await this.apiObject(tx, c, k, key, 'create');
      const { values, errors } = checkAnswers(def.form, input);
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
      this.refuseLocked(def, await this.apiLevels(tx, c, k, o, true), Object.keys(values));
      await this.refuseLayoutLocked(tx, o, def, Object.keys(values));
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
      return { id, hook: await this.hookOf(tx, c, o, def, id, 'created', Object.keys(values), values) };
    }));
  }

  apiUpdate(ctx: TenantContext, k: CallingApiKey, key: string, id: string, input: { values: unknown; version: number }) {
    return this.withHook(ctx, inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { o, def } = await this.apiObject(tx, c, k, key, 'edit');
      const row = await getRecord(tx, c, o.id, id, Prisma.sql`TRUE`, true);
      if (!row) throw new NotFoundException('No such record.');
      const current = this.values(o, def, row, () => 'view');
      const sent = (input.values && typeof input.values === 'object' ? input.values : {}) as Record<string, unknown>;
      const { values, errors } = checkAnswers(def.form, { ...current, ...sent });
      if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, message: 'Some answers need fixing.', errors });
      const changed = def.fields.filter((f) => f.key in sent && JSON.stringify(values[f.key] ?? null) !== JSON.stringify(current[f.key] ?? null)).map((f) => f.key);
      this.refuseLocked(def, await this.apiLevels(tx, c, k, o, true), changed);
      await this.refuseLayoutLocked(tx, o, def, changed);
      await this.checkPicks(tx, org, def, values);
      await this.apiCheckLinks(tx, c, k, def, values, current);
      const personId = o.personField && typeof values[o.personField] === 'string' ? (values[o.personField] as string) : null;
      const placed = Boolean(personId) || def.fields.some((f) => f.type === 'location' && typeof values[f.key] === 'string');
      const place = placed ? await this.place(tx, c, def, values, personId, null) : { legalEntityId: row.legal_entity_id, locationId: row.location_id, departmentId: row.department_id };
      if (!(await updateRecord(tx, c, o.id, id, input.version, Prisma.sql`TRUE`, this.write(o, def, id, values, place, o.publishedVersion!), null))) throw new ConflictException('Someone else changed this record. Read it again and retry.');
      await this.uniques(tx, org, o, def, id, values);
      await writeLinks(tx, c, id, this.linksOf(def, values));
      await audit(tx, c, 'custom_record.updated', 'custom_record', id, { object: o.key, fields: changed, via: 'api', apiKey: k.id });
      return { id, hook: changed.length ? await this.hookOf(tx, c, o, def, id, 'updated', changed, values) : null };
    }));
  }

  /**
   * Design §5 (Webhooks): object.<key>.created / updated / deleted with the record id, the object key and the changed
   * field keys; values only of Public and Internal fields the company has not capped for System Admins (never files).
   */
  private async hookOf(tx: Tx, c: CompanyContext, o: Obj, def: ObjectDefinition, id: string, event: 'created' | 'updated' | 'deleted', fields: string[], values: Answers): Promise<Hook> {
    const gate = await this.fieldAccess.adminGate(tx, c);
    const out: Record<string, unknown> = {};
    for (const f of def.fields) {
      if (event === 'deleted' || !fields.includes(f.key) || !(f.dataClass === 'public' || f.dataClass === 'internal') || f.statutory || f.type === 'file') continue;
      if (['view', 'edit'].includes(gate(`obj:${o.key}.${f.key}`, 'view'))) out[f.key] = values[f.key] ?? null;
    }
    return { event: `object.${o.key}.${event}`, data: { object: o.key, recordId: id, fields, values: out, at: new Date().toISOString() } };
  }

  /** After the commit: the company webhook (never fails the write; signed and allow-listed by the webhook worker). */
  private async withHook<T extends { hook?: Hook | null }>(ctx: TenantContext, done: Promise<T>): Promise<Omit<T, 'hook'>> {
    const { hook, ...rest } = await done;
    if (hook && ctx.organizationId) await this.webhooks.enqueue(ctx.organizationId, hook.event, hook.data).catch((e: unknown) => this.logger.warn(`Webhook ${hook.event} not queued: ${(e as Error).message}`));
    return rest;
  }
}

export interface Hook {
  event: string;
  data: Record<string, unknown>;
}
