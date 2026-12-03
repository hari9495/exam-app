import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { EmployeeHistoryService, type Viewer } from '../employee-history/employee-history.service';
import { covers } from '../access/scope';
import { GOVERNED_FIELDS, NO_CAP, capFor, ceilingOf, effective, fieldOf, isOpening, type Audience, type Cap, type Level, type Reach, type Relation } from './field-access-rules';

/** Answers what the viewer gets on each governed field of one record: the lower of their baseline and the company cap. */
export type FieldGate = (field: string, baseline: Level) => Level;
const OPEN: FieldGate = (_f, b) => b;
const SOURCE = 'builtin';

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
    const rows = await tx.fieldAccessRule.findMany({ where: { organizationId: org, fieldSource: SOURCE } });
    return new Map(rows.map((r) => [FieldAccessService.key(r.fieldKey, r.audience), { level: r.level as Level, reach: r.reach as Reach }]));
  }

  /** The roles a user holds today: their permission profile and their active role grants. */
  private async roleIds(tx: Tx, org: string, userId: string | null): Promise<string[]> {
    if (!userId) return [];
    const today = new Date(`${todayIst()}T00:00:00Z`);
    const user = await tx.user.findFirst({ where: { id: userId, organizationId: org }, select: { permissionProfileId: true } });
    const grants = await tx.roleGrant.findMany({ where: { organizationId: org, userId, status: 'active', validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, select: { permissionProfileId: true } });
    return [...new Set([...(user?.permissionProfileId ? [user.permissionProfileId] : []), ...grants.map((g) => g.permissionProfileId)])];
  }

  /** The gate for one viewer and one record. With no caps in the company it changes nothing (and costs one query). */
  async gate(tx: Tx, c: CompanyContext, v: Viewer, employeeId: string): Promise<FieldGate> {
    const caps = await this.caps(tx, c.organizationId);
    if (!caps.size) return OPEN;
    const own = await this.history.ownEmployeeId(tx, c, v);
    const self = own === employeeId;
    let manager = false;
    let sameEntity = false;
    if (own && !self) {
      manager = covers(await this.history.chainPeriods(tx, c, employeeId, own), todayIst());
      const [a, b] = await Promise.all([own, employeeId].map((id) => tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: id }, orderBy: { joinedOn: 'desc' }, select: { legalEntityId: true } })));
      sameEntity = Boolean(a && b && a.legalEntityId === b.legalEntityId);
    }
    // Acting for someone else never widens: the caps of the person signed in and of the one acted for both apply.
    const rel: Relation = { self: self && !v.actingForOther, manager, sameEntity, roleIds: await this.roleIds(tx, c.organizationId, v.userId) };
    return (field, baseline) => (fieldOf(field) ? effective(baseline, capFor(field, rel, caps)) : baseline);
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
    ];
    for (const p of profiles) {
      let keys: string[] = [];
      try {
        keys = JSON.parse(p.permissionsJson) as string[];
      } catch {
        keys = [];
      }
      const h = await holders(p.id);
      out.push({ id: `role:${p.id}`, name: p.name, keys, people: h.count, names: h.names });
    }
    return out;
  }

  view(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const caps = await this.caps(tx, org);
      const audiences = await this.audiences(tx, org);
      const changes = await tx.fieldAccessChange.findMany({ where: { organizationId: org, fieldSource: SOURCE }, orderBy: { raisedAt: 'desc' }, take: 200 });
      const users = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: [...new Set(changes.flatMap((x) => [x.raisedBy, ...(x.decidedBy ? [x.decidedBy] : [])]))] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name || u.email]));
      const row = (x: (typeof changes)[number]) => ({ id: x.id, field: x.fieldKey, audience: x.audience, from: { level: x.fromLevel, reach: x.fromReach }, to: { level: x.toLevel, reach: x.toReach }, reason: x.reason, status: x.status, raisedBy: users.get(x.raisedBy) ?? '', raisedById: x.raisedBy, raisedAt: x.raisedAt.toISOString(), decidedBy: x.decidedBy ? (users.get(x.decidedBy) ?? '') : null, decidedAt: x.decidedAt?.toISOString() ?? null, note: x.note });
      return {
        fields: GOVERNED_FIELDS.map((f) => ({ key: f.key, label: f.label, group: f.group, cls: f.cls, statutory: Boolean(f.statutory), floorKey: f.floorKey ?? null })),
        audiences: audiences.map(({ id, name, keys, people }) => ({ id, name, keys, people })),
        caps: [...caps.entries()].map(([k, cap]) => ({ field: k.split('|')[0], audience: k.split('|')[1], ...cap })),
        pending: changes.filter((x) => x.status === 'pending').map(row),
        history: changes.filter((x) => x.status !== 'pending').map(row),
      };
    });
  }

  private async check(tx: Tx, org: string, dto: { field: string; audience: string; level: Level; reach: Reach }) {
    const field = fieldOf(dto.field);
    if (!field) throw new BadRequestException('No such field.');
    const audiences = await this.audiences(tx, org);
    const aud = audiences.find((a) => a.id === dto.audience);
    if (!aud) throw new BadRequestException('No such role in your company.');
    const ceiling = ceilingOf(field, aud.id, aud.keys);
    if (dto.level !== 'hidden' && dto.level !== 'masked' && ceiling === 'masked')
      throw new BadRequestException(`${field.label} is ${field.cls === 'special' ? 'Special data' : 'statutory identity'}: it never opens past Masked for ${aud.name} without its own key.`);
    if (dto.audience === 'self' && dto.reach !== 'own') throw new BadRequestException("The person's own row covers only their own record.");
    const current = await tx.fieldAccessRule.findUnique({ where: { organizationId_fieldSource_fieldKey_audience: { organizationId: org, fieldSource: SOURCE, fieldKey: field.key, audience: aud.id } } });
    const from: Cap = current ? { level: current.level as Level, reach: current.reach as Reach } : NO_CAP;
    return { field, aud, from };
  }

  /** Who holds the audience: they gain on an opening, lose on a closing. */
  preview(ctx: TenantContext, dto: { field: string; audience: string; level: Level; reach: Reach }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { aud, from } = await this.check(tx, c.organizationId, dto);
      const to = { level: dto.level, reach: dto.reach };
      const opening = isOpening(from, to);
      const same = from.level === to.level && from.reach === to.reach;
      const holders = aud.id.startsWith('role:') ? aud.names : [];
      return { gains: !same && opening ? aud.people : 0, loses: !same && !opening ? aud.people : 0, names: holders, opening };
    });
  }

  /** A closing applies at once (audited); an opening waits for a second person. One open change per field and role. */
  ask(ctx: TenantContext, userId: string, dto: { field: string; audience: string; level: Level; reach: Reach; reason: string }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { field, aud, from } = await this.check(tx, org, dto);
      const to: Cap = { level: dto.level, reach: dto.reach };
      if (from.level === to.level && from.reach === to.reach) throw new BadRequestException('Choose a different access first.');
      if (await tx.fieldAccessChange.count({ where: { organizationId: org, fieldSource: SOURCE, fieldKey: field.key, audience: aud.id, status: 'pending' } }))
        throw new ConflictException('A change to this field for this role is already waiting for a second person.');
      const opening = isOpening(from, to);
      if (opening && dto.reason.trim().length < 10) throw new BadRequestException('Say why this role needs more, in a sentence or more.');
      const base = { organizationId: org, fieldSource: SOURCE, fieldKey: field.key, audience: aud.id, fromLevel: from.level, fromReach: from.reach, toLevel: to.level, toReach: to.reach, reason: dto.reason.trim(), raisedBy: userId };
      if (opening) {
        const ch = await tx.fieldAccessChange.create({ data: base });
        await audit(tx, c, 'field_access.change.asked', 'field_access_change', ch.id, { field: field.key, audience: aud.id, from, to });
        return { id: ch.id, status: 'pending' as const };
      }
      await this.put(tx, org, field.key, aud.id, to, userId);
      const ch = await tx.fieldAccessChange.create({ data: { ...base, status: 'applied', decidedBy: userId, decidedAt: new Date() } });
      await audit(tx, c, 'field_access.change.applied', 'field_access_change', ch.id, { field: field.key, audience: aud.id, from, to, closing: true });
      return { id: ch.id, status: 'applied' as const };
    });
  }

  private async put(tx: Tx, org: string, fieldKey: string, audience: string, to: Cap, userId: string) {
    const where = { organizationId_fieldSource_fieldKey_audience: { organizationId: org, fieldSource: SOURCE, fieldKey, audience } };
    await tx.fieldAccessRule.upsert({ where, create: { organizationId: org, fieldSource: SOURCE, fieldKey, audience, level: to.level, reach: to.reach, updatedBy: userId }, update: { level: to.level, reach: to.reach, updatedBy: userId, updatedAt: new Date() } });
  }

  /** A second person applies an opening; the cap must still be what it was when it was asked. */
  approve(ctx: TenantContext, userId: string, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const ch = await tx.fieldAccessChange.findFirst({ where: { organizationId: org, id } });
      if (!ch) throw new NotFoundException('No such change.');
      if (ch.status !== 'pending') throw new ConflictException('This change was already decided.');
      if (ch.raisedBy === userId) throw new ForbiddenException('You asked for this change; another person approves it.');
      const to: Cap = { level: ch.toLevel as Level, reach: ch.toReach as Reach };
      const { from } = await this.check(tx, org, { field: ch.fieldKey, audience: ch.audience, ...to });
      if (from.level !== ch.fromLevel || from.reach !== ch.fromReach) throw new ConflictException('This field changed since the request was made. Send it back and ask again.');
      await this.put(tx, org, ch.fieldKey, ch.audience, to, userId);
      await tx.fieldAccessChange.update({ where: { id: ch.id }, data: { status: 'applied', decidedBy: userId, decidedAt: new Date() } });
      await audit(tx, c, 'field_access.change.approved', 'field_access_change', ch.id, { field: ch.fieldKey, audience: ch.audience, from, to, raisedBy: ch.raisedBy });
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
      await audit(tx, c, 'field_access.change.sent_back', 'field_access_change', ch.id, { field: ch.fieldKey, audience: ch.audience });
      return { id: ch.id, status: 'sent_back' as const };
    });
  }
}
