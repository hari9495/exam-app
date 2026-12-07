import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { EmployeeHistoryService, type Viewer } from '../employee-history/employee-history.service';
import { Prisma } from '@prisma/client';
import { objectGovernedField, parseObjectDefinition } from '../custom-objects/object-rules';
import { CUSTOM, GOVERNED_FIELDS, NO_CAP, capFor, ceilingOf, customField, effective, fieldOf, floorName, isCustomKey, isOpening, roleCounts, type Audience, type Cap, type GovernedField, type Level, type Reach, type Relation } from './field-access-rules';

/** Answers what the viewer gets on each governed field of one record: the lower of their baseline and the company cap. */
export type FieldGate = (field: string, baseline: Level) => Level;
const OPEN: FieldGate = (_f, b) => b;
/**
 * Built-in fields are stored by key; custom fields (answer 3061) as source 'custom' with the definition id; custom object
 * fields (item 103) as source 'object' with "<object key>.<field key>".
 */
const OBJ = 'obj:';
const stored = (field: string) =>
  isCustomKey(field) ? { fieldSource: 'custom', fieldKey: field.slice(CUSTOM.length) } : field.startsWith(OBJ) ? { fieldSource: 'object', fieldKey: field.slice(OBJ.length) } : { fieldSource: 'builtin', fieldKey: field };
const named = (r: { fieldSource: string; fieldKey: string }) => (r.fieldSource === 'custom' ? `${CUSTOM}${r.fieldKey}` : r.fieldSource === 'object' ? `${OBJ}${r.fieldKey}` : r.fieldKey);
/** The governed fields of the company's live objects (their published versions), optionally only these object keys. */
async function objectFields(tx: Tx, org: string, only?: readonly string[]): Promise<GovernedField[]> {
  const objects = await tx.customObject.findMany({ where: { organizationId: org, status: 'active', ...(only ? { key: { in: [...only] } } : {}) }, orderBy: { label: 'asc' } });
  const versions = objects.length ? await tx.customObjectVersion.findMany({ where: { organizationId: org, OR: objects.map((o) => ({ objectId: o.id, version: o.publishedVersion ?? -1 })) } }) : [];
  return objects.flatMap((o) => {
    const v = versions.find((x) => x.objectId === o.id && x.version === o.publishedVersion);
    if (!v) return [];
    try {
      return parseObjectDefinition(v.definition).fields.map((f) => objectGovernedField(o, f));
    } catch {
      return [];
    }
  });
}
const keysOf = (json: string): string[] => {
  try {
    const k = JSON.parse(json);
    return Array.isArray(k) ? k.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
/** One change at a time per field and audience (ask and approve), so nothing decided in between is overwritten. */
const lockCell = (tx: Tx, org: string, field: string, audience: string) => tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`field-access:${org}:${field}:${audience}`}))`);

/**
 * Item 106: field access. `gate` is the ONE step every read of a governed field of the employee record goes through
 * (profile, reveal, the person's own data, the same-person check, letters). The company's caps are read on each request
 * (one indexed query), so a change is in force on the next read with nothing cached to drop. Admin: the caps by role,
 * a preview of who is affected, ask (a closing applies at once; an opening waits for a second person) and approve.
 */
@Injectable()
export class FieldAccessService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly history: EmployeeHistoryService,
  ) {}

  private static key(field: string, audience: string) {
    return `${field}|${audience}`;
  }

  private async caps(tx: Tx, org: string): Promise<Map<string, Cap>> {
    const rows = await tx.fieldAccessRule.findMany({ where: { organizationId: org } });
    return new Map(rows.map((r) => [FieldAccessService.key(named(r), r.audience), { level: r.level as Level, reach: r.reach as Reach }]));
  }

  /** The roles a user holds today (their permission profile and active role grants), with each role's keys. */
  private async roles(tx: Tx, org: string, userId: string | null): Promise<{ id: string; keys: string[] }[]> {
    if (!userId) return [];
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const user = await tx.user.findFirst({ where: { id: userId, organizationId: org }, select: { permissionProfileId: true } });
    const grants = await tx.roleGrant.findMany({ where: { organizationId: org, userId, status: 'active', validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, select: { permissionProfileId: true } });
    const ids = [...new Set([...(user?.permissionProfileId ? [user.permissionProfileId] : []), ...grants.map((g) => g.permissionProfileId)])];
    if (!ids.length) return [];
    const profiles = await tx.permissionProfile.findMany({ where: { organizationId: org, id: { in: ids } }, select: { id: true, permissionsJson: true } });
    return profiles.map((p) => ({ id: p.id, keys: keysOf(p.permissionsJson) }));
  }

  /**
   * Answer 3069: whose birthday (day and month) this viewer may see in lists of colleagues: not where the company caps
   * the date of birth below View for them. `user` is who is asking (acting for someone never widens).
   */
  async birthdaysShown(tx: Tx, c: CompanyContext, user: { userId?: string | null; impersonatorUserId?: string; actingSuperAdmin?: boolean }, employeeIds: readonly string[]): Promise<Set<string>> {
    const v: Viewer = { userId: user.userId ?? null, grants: new Set(), scopes: new Map(), actingForOther: Boolean(user.impersonatorUserId || user.actingSuperAdmin) };
    const gates = await this.gates(tx, c, v, employeeIds);
    return new Set([...gates].filter(([, g]) => ['view', 'edit'].includes(g('dateOfBirth', 'view'))).map(([id]) => id));
  }

  /** The gate for one viewer and one record. With no caps in the company it changes nothing (and costs one query). */
  async gate(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string): Promise<FieldGate> {
    return (await this.gates(tx, c, v, [employeeId])).get(employeeId) ?? OPEN;
  }

  /**
   * The gates for one viewer and many records (lists, exports): the caps once, the viewer's roles once, and who they
   * manage and which entity each record is in, in one query each. With no caps in the company it changes nothing.
   */
  async gates(tx: Tx, c: CompanyContext, v: Viewer, employeeIds: readonly string[]): Promise<Map<string, FieldGate>> {
    const ids = [...new Set(employeeIds)];
    const ctx = ids.length ? await this.context(tx, c, v) : null;
    if (!ctx) return new Map(ids.map((id) => [id, OPEN]));
    const org = c.organizationId;
    const { own } = ctx;
    let managed = new Set<string>();
    const entity = new Map<string, string | null>();
    if (own) {
      const others = ids.filter((id) => id !== own);
      if (others.length) {
        const rows = await tx.$queryRaw<{ id: string }[]>`SELECT e.id::text AS id FROM unnest(${others}::uuid[]) AS e(id)
          WHERE yx_scope_periods(${org}::uuid, e.id, 'all_reports', NULL::uuid, ${own}::uuid) @> ${todayIst()}::date`;
        managed = new Set(rows.map((x) => x.id));
      }
      const ents = await tx.$queryRaw<{ id: string; le: string | null }[]>`SELECT DISTINCT ON (employee_id) employee_id::text AS id, legal_entity_id::text AS le
        FROM employments WHERE organization_id = ${org}::uuid AND employee_id = ANY(${[own, ...ids]}::uuid[]) ORDER BY employee_id, joined_on DESC`;
      for (const x of ents) entity.set(x.id, x.le);
    }
    const out = new Map<string, FieldGate>();
    for (const id of ids) {
      const self = own === id;
      out.set(id, ctx.make({ self, manager: managed.has(id), sameEntity: Boolean(own && !self && entity.get(own) && entity.get(own) === entity.get(id)) }));
    }
    return out;
  }

  /**
   * Item 103: the gates for custom object records. A record about a person is related to the viewer as that person is
   * (self, manager, same entity); any other record by its own legal entity (never "self" or "manager").
   */
  async recordGates(tx: Tx, c: CompanyContext, v: Viewer, rows: readonly { id: string; personId: string | null; legalEntityId: string | null }[]): Promise<Map<string, FieldGate>> {
    const out = new Map<string, FieldGate>();
    const byPerson = await this.gates(tx, c, v, rows.flatMap((r) => (r.personId ? [r.personId] : [])));
    const loose = rows.filter((r) => !r.personId);
    const ctx = loose.length ? await this.context(tx, c, v) : null;
    const ownEntity = ctx?.own ? (await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: ctx.own }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true } }))?.legalEntityId ?? null : null;
    for (const r of rows) {
      if (r.personId) out.set(r.id, byPerson.get(r.personId) ?? OPEN);
      else out.set(r.id, ctx ? ctx.make({ self: false, manager: false, sameEntity: Boolean(ownEntity && ownEntity === r.legalEntityId) }) : OPEN);
    }
    return out;
  }

  /** The System Admin audience's gate, with no one signed in (the whole-company export, scheduled or started). */
  async adminGate(tx: Tx, c: CompanyContext): Promise<FieldGate> {
    const ctx = await this.context(tx, c, { userId: null, grants: new Set(), scopes: new Map(), actingForOther: false }, true);
    return ctx ? ctx.make({ self: false, manager: false, sameEntity: false }) : OPEN;
  }

  /** What every gate needs once per viewer: the caps, the viewer's roles, the roles' keys and the fields' definitions. */
  private async context(tx: Tx, c: CompanyContext, v: Viewer, asAdmin = false) {
    const caps = await this.caps(tx, c.organizationId);
    if (!caps.size) return null;
    const org = c.organizationId;
    const own = await this.history.ownEmployeeId(tx, c, v);
    const roles = await this.roles(tx, org, v.userId);
    // The keys of every role with a row, so a role without the field's key never counts (review N1).
    const capRoles = [...new Set([...caps.keys()].map((k) => k.slice(k.indexOf('|') + 1)).filter((a) => a.startsWith('role:')).map((a) => a.slice(5)))];
    const roleKeys = new Map((await tx.permissionProfile.findMany({ where: { organizationId: org, id: { in: capRoles } }, select: { id: true, permissionsJson: true } })).map((p) => [p.id, keysOf(p.permissionsJson)]));
    // The company's own fields with a cap (their class gives the keys that open them).
    const customIds = [...new Set([...caps.keys()].map((k) => k.slice(0, k.indexOf('|'))).filter(isCustomKey).map((k) => k.slice(CUSTOM.length)))];
    const customs = new Map((customIds.length ? await tx.customFieldDefinition.findMany({ where: { organizationId: org, id: { in: customIds }, entityType: 'employee' }, select: { id: true, label: true, dataClass: true, fieldType: true } }) : []).map((d) => [`${CUSTOM}${d.id}`, customField(d)]));
    // The custom object fields with a cap (item 103): their class, floor and the key that opens them.
    const objectKeys = [...new Set([...caps.keys()].map((k) => k.slice(0, k.indexOf('|'))).filter((k) => k.startsWith(OBJ)).map((k) => k.slice(OBJ.length, k.indexOf('.'))))];
    for (const f of objectKeys.length ? await objectFields(tx, org, objectKeys) : []) customs.set(f.key, f);
    const admin = asAdmin || Boolean(v.userId && (await tx.user.findFirst({ where: { id: v.userId, organizationId: org }, select: { role: true } }))?.role === 'org_admin');
    return {
      own,
      make: (r: { self: boolean; manager: boolean; sameEntity: boolean }): FieldGate => {
        // Acting for someone else (impersonation, a support session) never widens: the strictest row applies.
        const rel: Relation = { ...r, roles, acting: v.actingForOther, admin };
        return (field, baseline) => {
          const f = fieldOf(field) ?? customs.get(field);
          return f ? effective(baseline, capFor(field, rel, caps, f.baseKeys, roleKeys)) : baseline;
        };
      },
    };
  }

  // ------------------------------------------------------------------------------------------ admin

  private async audiences(tx: Tx, org: string) {
    const profiles = await tx.permissionProfile.findMany({ where: { organizationId: org }, orderBy: { name: 'asc' }, select: { id: true, name: true, permissionsJson: true } });
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const holders = async (profileId: string) => {
      const direct = await tx.user.findMany({ where: { organizationId: org, permissionProfileId: profileId }, select: { id: true, name: true } });
      const granted = await tx.roleGrant.findMany({ where: { organizationId: org, permissionProfileId: profileId, status: 'active', validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, select: { userId: true } });
      const ids = new Set([...direct.map((u) => u.id), ...granted.map((g) => g.userId)]);
      const names = (await tx.user.findMany({ where: { organizationId: org, id: { in: [...ids].slice(0, 3) } }, select: { name: true, email: true } })).map((u) => u.name || u.email);
      return { count: ids.size, names };
    };
    const employees = await tx.employee.count({ where: { organizationId: org } });
    const managers = (await tx.$queryRaw<{ n: bigint }[]>`SELECT count(DISTINCT manager_employee_id) AS n FROM employee_assignments WHERE organization_id = ${org}::uuid AND superseded_at IS NULL AND manager_employee_id IS NOT NULL AND (valid_to IS NULL OR valid_to >= CURRENT_DATE)`)[0]?.n ?? 0n;
    const out: { id: Audience; name: string; keys: string[]; people: number; names: string[] }[] = [
      { id: 'self', name: 'Employee (own record)', keys: [], people: employees, names: [] },
      { id: 'manager', name: 'Manager (their team)', keys: [], people: Number(managers), names: [] },
      // System Admins whose keys come from the base role only (answer 3070). Their keys are the System Admin role's
      // (global; the company cannot override that role), so the floor treats them like any role holding those keys.
      { id: 'admin', name: 'System Admin (no role)', keys: (await tx.rolePermission.findMany({ where: { role: 'org_admin' }, select: { permission: { select: { key: true } } } })).map((g) => g.permission.key), people: await tx.user.count({ where: { organizationId: org, role: 'org_admin', permissionProfileId: null } }), names: [] },
    ];
    for (const p of profiles) {
      const keys = keysOf(p.permissionsJson);
      const h = await holders(p.id);
      out.push({ id: `role:${p.id}`, name: p.name, keys, people: h.count, names: h.names });
    }
    // Custom objects part 3: a working named API key that reads or writes objects is an audience for object fields.
    const apiKeys = await tx.apiKey.findMany({ where: { organizationId: org, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { name: 'asc' }, select: { id: true, name: true, scopes: true } });
    for (const k of apiKeys.filter((x) => x.scopes.some((s) => s.startsWith('obj.')))) out.push({ id: `apikey:${k.id}`, name: `API key: ${k.name}`, keys: [], people: 0, names: [] });
    return out;
  }

  view(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const caps = await this.caps(tx, org);
      const audiences = await this.audiences(tx, org);
      const changes = await tx.fieldAccessChange.findMany({ where: { organizationId: org }, orderBy: { raisedAt: 'desc' }, take: 200 });
      const users = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: [...new Set(changes.flatMap((x) => [x.raisedBy, ...(x.decidedBy ? [x.decidedBy] : [])]))] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name || u.email]));
      const row = (x: (typeof changes)[number]) => ({ id: x.id, field: named(x), audience: x.audience, from: { level: x.fromLevel, reach: x.fromReach }, to: { level: x.toLevel, reach: x.toReach }, reason: x.reason, status: x.status, raisedBy: users.get(x.raisedBy) ?? '', raisedById: x.raisedBy, raisedAt: x.raisedAt.toISOString(), decidedBy: x.decidedBy ? (users.get(x.decidedBy) ?? '') : null, decidedAt: x.decidedAt?.toISOString() ?? null, note: x.note });
      return {
        fields: (await this.fields(tx, org)).map((f) => ({ key: f.key, label: f.label, group: f.group, cls: f.cls, statutory: Boolean(f.statutory), floorKey: f.floorKey ?? null, custom: Boolean(f.custom) })),
        audiences: audiences.map(({ id, name, keys, people }) => ({ id, name, keys, people })),
        caps: [...caps.entries()].map(([k, cap]) => ({ field: k.split('|')[0], audience: k.split('|')[1], ...cap })),
        pending: changes.filter((x) => x.status === 'pending').map(row),
        history: changes.filter((x) => x.status !== 'pending').map(row),
      };
    });
  }

  /** The built-in fields, then the company's own live employee fields (answer 3061). */
  private async fields(tx: Tx, org: string): Promise<GovernedField[]> {
    const defs = await tx.customFieldDefinition.findMany({ where: { organizationId: org, entityType: 'employee', archivedAt: null }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }], select: { id: true, label: true, dataClass: true, fieldType: true } });
    return [...GOVERNED_FIELDS, ...defs.map(customField), ...(await objectFields(tx, org))];
  }

  private async check(tx: Tx, org: string, dto: { field: string; audience: string; level: Level; reach: Reach }) {
    // A custom field must be a live employee field of this company (archived or another company's: unknown).
    const field = (await this.fields(tx, org)).find((f) => f.key === dto.field);
    if (!field) throw new BadRequestException('No such field.');
    const audiences = await this.audiences(tx, org);
    const aud = audiences.find((a) => a.id === dto.audience);
    if (!aud) throw new BadRequestException('No such role in your company.');
    const ceiling = ceilingOf(field, aud.id, aud.keys);
    // "No limit" (Edit for the whole company) is always allowed: it is no cap at all, so a closed field can be opened
    // back to the keys alone (caps only narrow; the keys still decide), never past them.
    const noLimit = dto.level === NO_CAP.level && dto.reach === NO_CAP.reach && dto.audience !== 'self';
    if (!noLimit && dto.level !== 'hidden' && dto.level !== 'masked' && ceiling === 'masked')
      throw new BadRequestException(`${field.label} is ${floorName(field)}: it never opens past Masked for ${aud.name} without its own key.`);
    if (dto.audience === 'self' && dto.reach !== 'own') throw new BadRequestException("The person's own row covers only their own record.");
    if (dto.audience.startsWith('apikey:') && !field.key.startsWith(OBJ)) throw new BadRequestException('An API key reads only custom object fields.');
    if (dto.audience.startsWith('apikey:') && dto.reach !== 'company') throw new BadRequestException("An API key's row covers every record (the whole company).");
    const current = await tx.fieldAccessRule.findUnique({ where: { organizationId_fieldSource_fieldKey_audience: { organizationId: org, ...stored(field.key), audience: aud.id } } });
    const from: Cap = current ? { level: current.level as Level, reach: current.reach as Reach } : NO_CAP;
    return { field, aud, from };
  }

  /** Who holds the audience: they gain on an opening, lose on a closing. */
  preview(ctx: TenantContext, dto: { field: string; audience: string; level: Level; reach: Reach }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { field, aud, from } = await this.check(tx, c.organizationId, dto);
      const to = { level: dto.level, reach: dto.reach };
      const opening = isOpening(from, to);
      const same = from.level === to.level && from.reach === to.reach;
      const holders = aud.id.startsWith('role:') ? aud.names : [];
      // A role holding no key that opens the field is left out of its caps (review 7): say so rather than count people.
      if (aud.id.startsWith('role:') && !roleCounts(field.baseKeys, aud.keys))
        return { gains: 0, loses: 0, names: [], opening, note: `${aud.name} holds no key that shows ${field.label}, so a limit here changes nothing for its people; they see it only through their other roles.` };
      return { gains: !same && opening ? aud.people : 0, loses: !same && !opening ? aud.people : 0, names: holders, opening };
    });
  }

  /** A closing applies at once (audited); an opening waits for a second person. One open change per field and role. */
  ask(ctx: TenantContext, userId: string, dto: { field: string; audience: string; level: Level; reach: Reach; reason: string }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      await lockCell(tx, org, dto.field, dto.audience);
      const { field, aud, from } = await this.check(tx, org, dto);
      const to: Cap = { level: dto.level, reach: dto.reach };
      if (from.level === to.level && from.reach === to.reach) throw new BadRequestException('Choose a different access first.');
      const opening = isOpening(from, to);
      // Only openings queue: a closing applies at once even while an opening waits (that opening then fails its
      // "changed since" check when someone tries to approve it).
      if (opening && (await tx.fieldAccessChange.count({ where: { organizationId: org, ...stored(field.key), audience: aud.id, status: 'pending' } })))
        throw new ConflictException('A change to this field for this role is already waiting for a second person.');
      if (opening && dto.reason.trim().length < 10) throw new BadRequestException('Say why this role needs more, in a sentence or more.');
      const base = { organizationId: org, ...stored(field.key), audience: aud.id, fromLevel: from.level, fromReach: from.reach, toLevel: to.level, toReach: to.reach, reason: dto.reason.trim(), raisedBy: userId };
      if (opening) {
        const ch = await tx.fieldAccessChange.create({ data: base });
        await audit(tx, c, 'field_access.change.asked', 'field_access_change', ch.id, { field: field.key, audience: aud.id, from, to });
        return { id: ch.id, status: 'pending' as const };
      }
      const ch = await tx.fieldAccessChange.create({ data: { ...base, status: 'applied', decidedBy: userId, decidedAt: new Date() } });
      await this.put(tx, org, field.key, aud.id, to, userId, ch.id);
      await audit(tx, c, 'field_access.change.applied', 'field_access_change', ch.id, { field: field.key, audience: aud.id, from, to, closing: true });
      return { id: ch.id, status: 'applied' as const };
    });
  }

  /** A cap changes only with the applied change that carries it (the database checks the change). */
  private async put(tx: Tx, org: string, field: string, audience: string, to: Cap, userId: string, changeId: string) {
    const where = { organizationId_fieldSource_fieldKey_audience: { organizationId: org, ...stored(field), audience } };
    await tx.fieldAccessRule.upsert({ where, create: { organizationId: org, ...stored(field), audience, level: to.level, reach: to.reach, updatedBy: userId, changeId }, update: { level: to.level, reach: to.reach, updatedBy: userId, updatedAt: new Date(), changeId } });
  }

  /** A second person applies an opening; the cap must still be what it was when it was asked. */
  approve(ctx: TenantContext, userId: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const found = await tx.fieldAccessChange.findFirst({ where: { organizationId: org, id } });
      if (!found) throw new NotFoundException('No such change.');
      await lockCell(tx, org, named(found), found.audience);
      // Read again under the lock: a closing or a decision committed in between is seen.
      const ch = (await tx.fieldAccessChange.findFirst({ where: { organizationId: org, id } }))!;
      if (ch.status !== 'pending') throw new ConflictException('This change was already decided.');
      if (ch.raisedBy === userId) throw new ForbiddenException('You asked for this change; another person approves it.');
      const to: Cap = { level: ch.toLevel as Level, reach: ch.toReach as Reach };
      const { from } = await this.check(tx, org, { field: named(ch), audience: ch.audience, ...to });
      if (from.level !== ch.fromLevel || from.reach !== ch.fromReach) throw new ConflictException('This field changed since the request was made. Send it back and ask again.');
      await tx.fieldAccessChange.update({ where: { id: ch.id }, data: { status: 'applied', decidedBy: userId, decidedAt: new Date() } });
      await this.put(tx, org, named(ch), ch.audience, to, userId, ch.id);
      await audit(tx, c, 'field_access.change.approved', 'field_access_change', ch.id, { field: named(ch), audience: ch.audience, from, to, raisedBy: ch.raisedBy });
      return { id: ch.id, status: 'applied' as const };
    });
  }

  sendBack(ctx: TenantContext, userId: string, id: string, note: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ch = await tx.fieldAccessChange.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!ch) throw new NotFoundException('No such change.');
      if (ch.status !== 'pending') throw new ConflictException('This change was already decided.');
      if (ch.raisedBy === userId) throw new ForbiddenException('You asked for this change; another person decides it.');
      await tx.fieldAccessChange.update({ where: { id: ch.id }, data: { status: 'sent_back', decidedBy: userId, decidedAt: new Date(), note } });
      await audit(tx, c, 'field_access.change.sent_back', 'field_access_change', ch.id, { field: named(ch), audience: ch.audience });
      return { id: ch.id, status: 'sent_back' as const };
    });
  }
}
