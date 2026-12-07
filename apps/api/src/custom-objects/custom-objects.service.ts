import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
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
  OBJECT_KEY, OBJECT_LIMITS, SCOPE_MODELS, checkObjectSettings, isProtected, objectKey, parseObjectDefinition, redactRecord, uniqueNorm,
  type ObjectDefinition, type ObjectField, type ScopeModel, type Slot,
} from './object-rules';
import { mayCreateSql, objectScopeSql, type ScopeObject, type ScopeWho } from './object-scope';
import { countRecords, exportRecords, getRecord, insertRecord, listRecords, softDeleteRecord, updateRecord, type RecordRow, type RecordWrite } from './records.repository';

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly history: EmployeeHistoryService,
    private readonly fieldAccess: FieldAccessService,
    private readonly crypto: OrgSecretsCryptoService,
  ) {}

  // ------------------------------------------------------------------------------------------ definitions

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
      const before = o.publishedVersion ? await this.published(tx, o).catch(() => null) : null;
      if (before) {
        // Part 1: a published field keeps its key, type and slot, and its class only tightens (the rest is part 5).
        for (const f of before.fields) {
          const now = def.fields.find((x) => x.key === f.key);
          if (!now) throw new BadRequestException(`"${f.label}" is published; archiving a field comes with definition changes (part 5).`);
          if (now.type !== f.type) throw new BadRequestException(`"${f.label}" keeps its type once published.`);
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

  private shape(o: Obj, def: ObjectDefinition, row: RecordRow, levelOf: (f: ObjectField) => Level, person: string | null, canEdit: boolean) {
    const { values, levels } = redactRecord(def, this.values(o, def, row, levelOf), levelOf);
    // The title is a copy of the title field's value: it shows only as that field does for this viewer (review 3).
    const tf = o.titleField ? def.fields.find((f) => f.key === o.titleField) : undefined;
    const title = tf && row.title !== null ? (levels[tf.key] === 'hidden' ? null : levels[tf.key] === 'masked' ? '••••' : row.title) : null;
    return { id: row.id, title, personId: row.person_id, person, values, levels, canEdit, version: row.version, updatedAt: new Date(row.updated_at).toISOString(), createdAt: new Date(row.created_at).toISOString() };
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
      return { object: this.view(o), fields: def.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, dataClass: f.dataClass, statutory: f.statutory, filterable: Boolean(f.slot) })), form: def.form, rows: out, total, totalCapped: total > 10_000, page, canCreate };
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
      return { object: this.view(o), fields: def.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, dataClass: f.dataClass, statutory: f.statutory })), form: def.form, record: shaped, canDelete };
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
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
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
      await insertRecord(tx, c, o.id, id, this.write(o, def, id, values, place, o.publishedVersion!), user.userId ?? null);
      await this.uniques(tx, org, o, def, id, values);
      await audit(tx, c, 'custom_record.created', 'custom_record', id, { object: o.key, fields: Object.keys(values) });
      return { id };
    });
  }

  updateRecord(ctx: TenantContext, user: ScopeUser, key: string, id: string, input: { values: unknown; version: number }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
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
      await this.checkPicks(tx, org, def, values);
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
      await audit(tx, c, 'custom_record.updated', 'custom_record', id, { object: o.key, fields: changed });
      return { id };
    });
  }

  removeRecord(ctx: TenantContext, user: ScopeUser, key: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const o = await this.objectOr404(tx, c.organizationId, key);
      await this.published(tx, o);
      const me = await this.who(tx, c, user, o);
      if (me.who.acting) throw new ForbiddenException('Not while acting for someone else.');
      if (!(await softDeleteRecord(tx, c, o.id, id, objectScopeSql(c, me.v, me.who, me.scope, 'delete'), user.userId ?? null))) throw new NotFoundException('No such record.');
      await tx.customRecordUnique.deleteMany({ where: { organizationId: c.organizationId, recordId: id } });
      await audit(tx, c, 'custom_record.deleted', 'custom_record', id, { object: o.key });
    });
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
}
