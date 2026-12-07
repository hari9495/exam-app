import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CONFIDENTIAL_KEYS, GrantScope, PrismaService, TenantContext, TenantPrismaService, grantScopesFor, holdsConfidential, resolveScopedGrants, revokeStaffSessions } from '@exam-platform/shared';
import { audit, CompanyContext, inCompany, Tx } from '../org-structure/org-structure.service';
import { asDate, isoDate, todayIst } from '../org-structure/org-validation';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';
import { appUrl, button, details, noticeEmail, text } from '../email/account-emails';
import { assertAnotherSystemAdmin, SYSTEM_ADMIN_ROLE } from '../users/system-admins';
import { PermissionProfilesService } from '../permission-profiles/permission-profiles.service';
import { settingFor } from '../people/probation';
import { GrantDto } from './dto';
import { ROLE_TEMPLATES } from './role-templates';

// Roles & access (P02 §4.2–4.3, §4.6, YX-SEC-02/03/11/18). A grant gives a user a role (a permission profile)
// over a scope, from a date, optionally to a date. Rights are the union of the user's base role and their
// active grants (resolveScopedGrants). A grant opening Confidential or Special data waits for a second admin
// (neither the granter nor the grantee) before it counts; self-granting is allowed but audited and the other
// admins are told (Q1). Before saving, a risk check counts the people a Confidential grant opens (YX-SEC-18 a).

type GrantRow = Prisma.RoleGrantGetPayload<object>;

async function grantOr404(tx: Tx, c: CompanyContext, id: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`role-grant:${c.organizationId}:${id}`}))`;
  const row = await tx.roleGrant.findFirst({ where: { id, organizationId: c.organizationId } });
  if (!row) throw new NotFoundException('Grant not found');
  return row;
}

/**
 * Ends a grant now (Roles & access › Revoke, and People › Team pay access › End access). A team pay access request the
 * grant came from, still open, ends with it: who, when and why, and its last day becomes today.
 */
export async function revokeGrant(tx: Tx, c: CompanyContext, id: string, actorUserId: string, reason: string) {
  const why = reason.trim();
  const row = await grantOr404(tx, c, id);
  if (row.status !== 'active' && row.status !== 'pending') throw new ConflictException(`This grant is ${row.status}.`);
  const now = new Date();
  const updated = await tx.roleGrant.update({ where: { id }, data: { status: 'revoked', revokedBy: actorUserId, revokedAt: now, decisionNote: why } });
  await audit(tx, c, 'access.grant.revoked', 'role_grant', id, { userId: row.userId, reason: why });
  const today = todayIst();
  const pay = await tx.payAccessRequest.findFirst({ where: { organizationId: c.organizationId, grantId: id, endedAt: null, validTo: { gte: asDate(today) } }, select: { id: true, validTo: true } });
  if (pay) {
    await tx.payAccessRequest.update({ where: { id: pay.id }, data: { endedBy: actorUserId, endedAt: now, endNote: why, validTo: asDate(today) } });
    await audit(tx, c, 'employee.pay_access.ended', 'pay_access_request', pay.id, { grantId: id, lastDayWas: isoDate(pay.validTo!), reason: why });
  }
  return updated;
}

/** Keys the effective-access preview counts people for ("can approve job changes for 4 people", P02 §7). */
const PREVIEW_KEYS: readonly { key: string; label: string }[] = [
  { key: 'employee.profile.view', label: 'See job records' },
  { key: 'employee.change.approve', label: 'Approve job changes' },
  { key: 'employee.personal.view', label: 'See personal details' },
  { key: 'employee.identity.view', label: 'See identity and bank details' },
  { key: 'employee.identity.approve', label: 'Approve bank and identity changes' },
  { key: 'employee.aadhaar.view', label: 'See Special data' },
  { key: 'employee.salary.view', label: 'See salary' },
];

/** Plain words for the Confidential keys, for the role risk warning admins read (no permission codes on screen). */
export const CONFIDENTIAL_LABEL: Record<string, string> = {
  'employee.salary.view': 'see salary',
  'employee.salary.manage': 'change salary',
  'employee.identity.view': 'see identity and bank details',
  'employee.identity.manage': 'change identity and bank details',
  'employee.identity.approve': 'approve bank and identity changes',
  'employee.aadhaar.view': 'see Special data',
  'employee.special_fields.view': 'see Special company fields',
  'pay.range.view': 'see pay ranges',
  'pay.range.manage': 'change pay ranges',
  'org.entity.statutory.manage': 'change company tax identifiers',
  'succession.manage': 'see and edit succession plans',
  'employee.disability.view': 'see disability declarations',
  'compliance.declaration.manage': 'see declared holdings and approve trades',
};

const SCOPE_TARGET: Record<string, 'legalEntityId' | 'locationId' | 'departmentId' | null> = {
  tenant: null,
  legal_entity: 'legalEntityId',
  location: 'locationId',
  department_subtree: 'departmentId',
  all_reports: null,
  direct_reports: null,
  one_report: null,
};

@Injectable()
export class AccessService {
  private readonly logger = new Logger(AccessService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly profiles: PermissionProfilesService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  templates() {
    return ROLE_TEMPLATES.map((t) => ({ ...t, confidential: holdsConfidential(t.permissions) }));
  }

  /** Q5: a company role from a template, edited afterwards like any role; the template itself never changes. */
  async fromTemplate(ctx: TenantContext, actorUserId: string, templateKey: string, name: string | undefined) {
    const t = ROLE_TEMPLATES.find((x) => x.key === templateKey);
    if (!t) throw new NotFoundException('No such role template');
    const role = await this.profiles.create(ctx, actorUserId, { name: name?.trim() || t.name, permissions: [...t.permissions] });
    // It follows the template: keys the template gains later reach it until someone edits its keys (template-sync).
    await this.tenantPrisma.forTenant(ctx, (tx) => tx.permissionProfile.update({ where: { id: role.id }, data: { templateKey: t.key, templateSet: JSON.stringify([...new Set(t.permissions)].sort()) } }));
    return role;
  }

  /**
   * Answer 795: a role nobody holds (no active or waiting grant, nobody assigned it) can be deleted, with a reason;
   * audited. A role with past grants is archived instead: its grants keep their history, it leaves every list and
   * its name is freed. Refused while anyone holds it.
   */
  async deleteRole(ctx: TenantContext, actorUserId: string, id: string, reason: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const role = await tx.permissionProfile.findFirst({ where: { id, organizationId: c.organizationId, archivedAt: null } });
      if (!role) throw new NotFoundException('Role not found.');
      const held = (await tx.roleGrant.count({ where: { organizationId: c.organizationId, permissionProfileId: id, status: { in: ['active', 'pending'] } } })) + (await tx.user.count({ where: { organizationId: c.organizationId, permissionProfileId: id } }));
      if (held) throw new ConflictException(`${held} ${held === 1 ? 'person holds' : 'people hold'} this role. Revoke or change their access first.`);
      const history = await tx.roleGrant.count({ where: { organizationId: c.organizationId, permissionProfileId: id } });
      if (history) {
        const day = new Date().toISOString().slice(0, 10);
        await tx.permissionProfile.update({ where: { id }, data: { archivedAt: new Date(), name: `${role.name} · deleted ${day} · ${id.slice(0, 8)}`.slice(0, 200), templateKey: null } });
      } else await tx.permissionProfile.delete({ where: { id } });
      await audit(tx, { ...c, userId: actorUserId }, 'access.role.deleted', 'permission_profile', id, { name: role.name, reason: reason.trim(), keptForHistory: Boolean(history) });
      return { id, archived: Boolean(history) };
    });
  }

  /** The company's roles with how many people hold each (base assignment or grant). */
  roles(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.permissionProfile.findMany({ where: { organizationId: c.organizationId, archivedAt: null }, orderBy: { name: 'asc' } });
      const grants = await tx.roleGrant.groupBy({ by: ['permissionProfileId'], where: { organizationId: c.organizationId, status: { in: ['active', 'pending'] } }, _count: true });
      const users = await tx.user.groupBy({ by: ['permissionProfileId'], where: { organizationId: c.organizationId, permissionProfileId: { not: null } }, _count: true });
      return rows.map((p) => {
        const permissions = JSON.parse(p.permissionsJson) as string[];
        return {
          id: p.id,
          name: p.name,
          permissions,
          confidential: holdsConfidential(permissions),
          companyWideOnly: permissions.filter((k) => grantScopesFor(k).length === 1),
          grants: grants.find((g) => g.permissionProfileId === p.id)?._count ?? 0,
          assignedUsers: users.find((u) => u.permissionProfileId === p.id)?._count ?? 0,
        };
      });
    });
  }

  /** Staff of the company, for the user picker. */
  users(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.user.findMany({ where: { organizationId: c.organizationId, role: { not: 'super_admin' } }, select: { id: true, name: true, email: true, role: true, status: true, permissionProfileId: true }, orderBy: [{ name: 'asc' }, { email: 'asc' }], take: 1000 });
      const employees = await tx.employee.findMany({ where: { organizationId: c.organizationId, userId: { in: rows.map((r) => r.id) } }, select: { userId: true, id: true } });
      return rows.map((r) => ({ ...r, employeeId: employees.find((e) => e.userId === r.id)?.id ?? null }));
    });
  }

  grants(ctx: TenantContext, q: { userId?: string; status?: string }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.roleGrant.findMany({
        where: { organizationId: c.organizationId, ...(q.userId ? { userId: q.userId } : {}), ...(q.status ? { status: q.status } : {}) },
        orderBy: [{ createdAt: 'desc' }],
        take: 500,
      });
      return this.views(tx, c, rows);
    });
  }

  private async views(tx: Tx, c: CompanyContext, rows: GrantRow[]) {
    const org = { organizationId: c.organizationId };
    const ids = (f: (r: GrantRow) => (string | null)[]) => [...new Set(rows.flatMap(f).filter((x): x is string => Boolean(x)))];
    const [users, profiles, entities, locations, departments, people] = await Promise.all([
      tx.user.findMany({ where: { ...org, id: { in: ids((r) => [r.userId, r.grantedBy, r.decidedBy, r.revokedBy]) } }, select: { id: true, name: true, email: true } }),
      tx.permissionProfile.findMany({ where: { ...org, id: { in: ids((r) => [r.permissionProfileId]) } }, select: { id: true, name: true, permissionsJson: true } }),
      tx.legalEntity.findMany({ where: { ...org, id: { in: ids((r) => [r.legalEntityId]) } }, select: { id: true, name: true } }),
      tx.location.findMany({ where: { ...org, id: { in: ids((r) => [r.locationId]) } }, select: { id: true, name: true } }),
      tx.department.findMany({ where: { ...org, id: { in: ids((r) => [r.departmentId]) } }, select: { id: true, name: true } }),
      tx.employee.findMany({ where: { ...org, id: { in: ids((r) => [r.employeeId]) } }, select: { id: true, givenName: true, familyName: true, preferredName: true } }),
    ]);
    const who = (id: string | null) => (id ? (users.find((u) => u.id === id)?.name || users.find((u) => u.id === id)?.email || null) : null);
    const person = (r: GrantRow) => {
      const p = people.find((x) => x.id === r.employeeId);
      return p ? { id: p.id, name: p.preferredName?.trim() || [p.givenName, p.familyName].filter(Boolean).join(' ') } : null;
    };
    const target = (r: GrantRow) => entities.find((x) => x.id === r.legalEntityId) ?? locations.find((x) => x.id === r.locationId) ?? departments.find((x) => x.id === r.departmentId) ?? person(r);
    return rows.map((r) => {
      const profile = profiles.find((p) => p.id === r.permissionProfileId);
      const t = target(r);
      return {
        id: r.id,
        userId: r.userId,
        userName: who(r.userId),
        role: { id: r.permissionProfileId, name: profile?.name ?? null, confidential: profile ? holdsConfidential(JSON.parse(profile.permissionsJson) as string[]) : false },
        scope: { type: r.scopeType, id: t?.id ?? null, name: t ? String(t.name) : null },
        validFrom: isoDate(r.validFrom),
        validTo: r.validTo ? isoDate(r.validTo) : null,
        status: r.status,
        reason: r.reason,
        grantedBy: who(r.grantedBy),
        grantedById: r.grantedBy,
        createdAt: r.createdAt,
        decidedBy: who(r.decidedBy),
        decidedAt: r.decidedAt,
        decisionNote: r.decisionNote,
        revokedBy: who(r.revokedBy),
        revokedAt: r.revokedAt,
      };
    });
  }

  /** How many people employed today a scope reaches, seen from the grantee (report scopes start at their record). */
  private async peopleIn(tx: Tx, c: CompanyContext, scope: GrantScope, granteeEmployee: string | null): Promise<number> {
    const today = todayIst();
    const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM employees e
      WHERE e.organization_id = ${c.organizationId}::uuid
        AND EXISTS (SELECT 1 FROM employments m WHERE m.organization_id = e.organization_id AND m.employee_id = e.id
                    AND m.joined_on <= ${today}::date AND (m.exited_on IS NULL OR m.exited_on >= ${today}::date))
        AND yx_scope_periods(${c.organizationId}::uuid, e.id, ${scope.type}, ${scope.id}::uuid, ${granteeEmployee}::uuid) @> ${today}::date`;
    return Number(n);
  }

  private async employeeOf(tx: Tx, c: CompanyContext, userId: string) {
    return (await tx.employee.findFirst({ where: { organizationId: c.organizationId, userId }, select: { id: true } }))?.id ?? null;
  }

  /** The company's admins other than `except` (who are told about self-grants and grants waiting for them). */
  private async otherAdmins(tx: Tx, c: CompanyContext, except: (string | null)[]) {
    const admins = await tx.user.findMany({ where: { organizationId: c.organizationId, role: 'org_admin', status: 'active' }, select: { id: true } });
    return admins.map((a) => a.id).filter((id) => !except.includes(id));
  }

  async create(ctx: TenantContext, actorUserId: string, dto: GrantDto) {
    const result = await inCompany(this.tenantPrisma, ctx, (tx, c) => this.grantIn(tx, c, actorUserId, dto));
    await this.tellAdmins(ctx, actorUserId, result);
    return result.view;
  }

  /** Saves a grant with every rule of Give access, inside the caller's transaction (also used by access requests, answer 946). */
  async grantIn(tx: Tx, c: CompanyContext, actorUserId: string, dto: GrantDto) {
    const user = await tx.user.findFirst({ where: { id: dto.userId, organizationId: c.organizationId } });
    if (!user || user.role === 'super_admin') throw new BadRequestException('Choose a user of this company.');
    if (user.status !== 'active') throw new BadRequestException('That user is not active.');
    const profile = await tx.permissionProfile.findFirst({ where: { id: dto.permissionProfileId, organizationId: c.organizationId, archivedAt: null } });
    if (!profile) throw new BadRequestException('Choose a role of this company.');
    const keys = JSON.parse(profile.permissionsJson) as string[];
    const column = SCOPE_TARGET[dto.scopeType];
    if (column ? !dto.scopeId : dto.scopeId) throw new BadRequestException(column ? 'Say which record the scope is for.' : 'This scope takes no record.');
    if (dto.scopeType === 'legal_entity' && !(await tx.legalEntity.findFirst({ where: { id: dto.scopeId, organizationId: c.organizationId } }))) throw new BadRequestException('No such legal entity in this company.');
    if (dto.scopeType === 'location' && !(await tx.location.findFirst({ where: { id: dto.scopeId, organizationId: c.organizationId } }))) throw new BadRequestException('No such location in this company.');
    if (dto.scopeType === 'department_subtree' && !(await tx.department.findFirst({ where: { id: dto.scopeId, organizationId: c.organizationId } }))) throw new BadRequestException('No such department in this company.');
    const granteeEmployee = await this.employeeOf(tx, c, user.id);
    if ((dto.scopeType === 'all_reports' || dto.scopeType === 'direct_reports') && !granteeEmployee) throw new BadRequestException('A "reports" scope needs the user to have an employee record.');
    // P02 §4.3: a key whose module has no record scope works company-wide only; say so instead of granting nothing.
    const unscoped = keys.filter((k) => !grantScopesFor(k).includes(dto.scopeType));
    if (unscoped.length) throw new BadRequestException({ statusCode: 400, code: 'KEYS_COMPANY_WIDE_ONLY', message: `These permissions work only for the whole company: ${unscoped.join(', ')}. Grant the role company-wide, or use a role without them.`, keys: unscoped });
    const today = todayIst();
    const validFrom = dto.validFrom ?? today;
    if (validFrom < today) throw new BadRequestException('A grant starts today or later.');
    if (dto.validTo && dto.validTo < validFrom) throw new BadRequestException('The end date is before the start date.');
    // YX-SEC-18 (a): Confidential / Special access over many people warns first.
    const confidential = holdsConfidential(keys);
    const people = await this.peopleIn(tx, c, { type: dto.scopeType, id: dto.scopeId ?? null }, granteeEmployee);
    const threshold = Number(await settingFor(tx, c, 'access.risk.confidential_threshold', { legalEntityId: '' }));
    const warnings = confidential && people > threshold ? [`Lets them ${keys.filter((k) => CONFIDENTIAL_KEYS.includes(k)).map((k) => CONFIDENTIAL_LABEL[k] ?? 'open Confidential data').join(', ')} for ${people} people, more than the company's limit of ${threshold}.`] : [];
    if (warnings.length && !dto.confirmRisk) {
      throw new ConflictException({ statusCode: 409, code: 'RISK_CONFIRMATION_REQUIRED', message: warnings[0], warnings, people });
    }
    const selfGrant = user.id === actorUserId;
    const row = await tx.roleGrant.create({
      data: {
        organizationId: c.organizationId,
        userId: user.id,
        permissionProfileId: profile.id,
        scopeType: dto.scopeType,
        ...(column ? { [column]: dto.scopeId } : {}),
        validFrom: asDate(validFrom),
        validTo: dto.validTo ? asDate(dto.validTo) : null,
        // §4.6: Confidential access waits for a second admin; everything else counts at once.
        status: confidential ? 'pending' : 'active',
        reason: dto.reason.trim(),
        grantedBy: actorUserId,
      },
    });
    await audit(tx, c, 'access.grant.created', 'role_grant', row.id, { userId: user.id, role: profile.name, scopeType: dto.scopeType, scopeId: dto.scopeId ?? null, validFrom, validTo: dto.validTo ?? null, status: row.status, confidential, people, riskConfirmed: warnings.length > 0, selfGrant });
    return { view: (await this.views(tx, c, [row]))[0], selfGrant, pending: confidential, notify: await this.otherAdmins(tx, c, [actorUserId, user.id]), organizationId: c.organizationId };
  }

  /** Q1: self-grants and grants waiting for approval are told to the other admins (bell + email, best effort). */
  async tellAdmins(ctx: TenantContext, actorUserId: string, result: Awaited<ReturnType<AccessService['grantIn']>>) {
    if (result.selfGrant || result.pending) {
      await this.notifications
        .notify(ctx, actorUserId, result.notify, 'access.grant', {
          entityType: 'role_grant',
          entityId: result.view.id,
          contextText: `${result.view.userName ?? 'A user'} · ${result.view.role.name ?? 'a role'}${result.pending ? ' · waiting for your approval' : ' · granted to themselves'}`,
          linkPath: '/yx/settings/access',
        })
        .catch((e) => this.logger.error(e));
    }
  }

  /** YX-SEC-11: approved by an admin who neither asked for it nor receives it. */
  decide(ctx: TenantContext, actorUserId: string, id: string, outcome: 'active' | 'rejected', note: string | undefined) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const row = await grantOr404(tx, c, id);
      if (row.status !== 'pending') throw new ConflictException(`This grant is ${row.status}.`);
      if (row.userId === actorUserId) throw new ForbiddenException('A grant to yourself is decided by another admin (YX-SEC-11).');
      if (row.grantedBy === actorUserId) throw new ForbiddenException('You asked for this grant, so another admin decides it (YX-SEC-11).');
      const updated = await tx.roleGrant.update({ where: { id }, data: { status: outcome, decidedBy: actorUserId, decidedAt: new Date(), decisionNote: note?.trim() || null } });
      await audit(tx, c, outcome === 'active' ? 'access.grant.approved' : 'access.grant.rejected', 'role_grant', id, { userId: row.userId });
      return (await this.views(tx, c, [updated]))[0];
    });
  }

  revoke(ctx: TenantContext, actorUserId: string, id: string, reason: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      return (await this.views(tx, c, [await revokeGrant(tx, c, id, actorUserId, reason)]))[0];
    });
  }

  /**
   * Makes a person a System Admin (users.role = org_admin) or takes it away (founder decision, 8 Oct 2026). The
   * reason is audited; the last active System Admin is never removed; the person's sessions end so their new
   * menus apply from their next sign-in; a new System Admin must set up two-step verification at that sign-in
   * (org_admin holds MFA-sensitive permissions, and the enrolment grace ends now). The person and every other
   * System Admin are emailed.
   */
  async setSystemAdmin(ctx: TenantContext, actorUserId: string, userId: string, makeAdmin: boolean, reason: string) {
    const why = reason.trim();
    const result = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const user = await tx.user.findFirst({ where: { id: userId, organizationId: c.organizationId } });
      if (!user || user.role === 'super_admin') throw new NotFoundException('User not found');
      const isAdmin = user.role === SYSTEM_ADMIN_ROLE;
      if (makeAdmin === isAdmin) throw new ConflictException(isAdmin ? 'They are already a System Admin.' : 'They are not a System Admin.');
      let role = SYSTEM_ADMIN_ROLE;
      if (makeAdmin) {
        if (user.status !== 'active') throw new BadRequestException('That user is not active.');
        if (user.id === actorUserId) throw new ForbiddenException('Another System Admin has to make you one.');
      } else {
        await assertAnotherSystemAdmin(tx, c.organizationId, user.id);
        // Back to the role they had before, as recorded when they were made System Admin.
        const made = await tx.auditLog.findFirst({ where: { organizationId: c.organizationId, action: 'access.system_admin.granted', entityId: user.id }, orderBy: { createdAt: 'desc' }, select: { metadataJson: true } });
        const previous = made?.metadataJson ? (JSON.parse(made.metadataJson) as { previousRole?: string }).previousRole : undefined;
        role = previous && previous !== SYSTEM_ADMIN_ROLE && previous !== 'super_admin' ? previous : 'panel';
      }
      const now = new Date();
      await tx.user.update({
        where: { id: user.id },
        data: { role, ...(makeAdmin && user.mfaEnrolmentDueAt > now ? { mfaEnrolmentDueAt: now } : {}) },
      });
      await tx.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } });
      const sessionsRevoked = await revokeStaffSessions(tx, { userId: user.id }, 'privileges_changed');
      await audit(tx, c, makeAdmin ? 'access.system_admin.granted' : 'access.system_admin.removed', 'user', user.id, { reason: why, previousRole: user.role, role, sessionsRevoked });
      const admins = await tx.user.findMany({ where: { organizationId: c.organizationId, role: SYSTEM_ADMIN_ROLE, status: 'active', id: { not: user.id } }, select: { email: true } });
      const [org, actor] = await Promise.all([
        tx.organization.findUnique({ where: { id: c.organizationId }, select: { name: true } }),
        tx.user.findFirst({ where: { id: actorUserId, organizationId: c.organizationId }, select: { name: true, email: true } }),
      ]);
      return {
        user: { id: user.id, name: user.name, email: user.email, role, status: user.status, permissionProfileId: user.permissionProfileId },
        others: admins.map((a) => a.email),
        company: org?.name ?? null,
        by: actor?.name || actor?.email || 'An admin',
        organizationId: c.organizationId,
      };
    });
    const who = result.user.name || result.user.email;
    const rows: [string, string][] = [['Person', who], ['Changed by', result.by], ['Reason', why]];
    const mails = [
      {
        to: result.user.email,
        subject: makeAdmin ? 'You are now a System Admin in YukthiX' : 'You are no longer a System Admin in YukthiX',
        heading: makeAdmin ? 'You are now a System Admin' : 'You are no longer a System Admin',
        blocks: makeAdmin
          ? [text('You can now decide who has access in YukthiX and give rights to others.'), details(rows), text('Sign in again to see your new menus. If you have not set up two-step verification yet, you will be asked to do it then.'), button('Open Roles & access', appUrl('/yx/settings/access'))]
          : [text('You can no longer decide who has access in YukthiX. Any other roles you hold still apply.'), details(rows), text('Sign in again to continue.')],
      },
      ...result.others.map((to) => ({
        to,
        subject: makeAdmin ? `${who} is now a System Admin` : `${who} is no longer a System Admin`,
        heading: makeAdmin ? 'A new System Admin' : 'A System Admin was removed',
        blocks: [
          text(makeAdmin ? `${who} can now decide who has access and give rights to others.` : `${who} can no longer decide who has access.`),
          details(rows),
          text('Did not expect this? Check Roles & access now.'),
          button('Open Roles & access', appUrl('/yx/settings/access')),
        ],
      })),
    ];
    // Best effort: the change is saved and audited whether or not a mail goes out.
    await Promise.all(
      mails.map(async (m) => {
        try {
          const mail = await noticeEmail({ ...m, company: result.company });
          await this.email.send({ to: m.to, ...mail, organizationId: result.organizationId });
        } catch (e) {
          this.logger.error(e);
        }
      }),
    );
    return result.user;
  }

  /**
   * P02 §7 effective-access preview: for a user, what each people key reaches today ("can approve job changes
   * for 4 people, view salary for 0 people"), from their base role and active grants. Implicit team views are
   * listed separately: they never include pay or Personal data.
   */
  async effective(ctx: TenantContext, userId: string) {
    const user = await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.user.findFirst({ where: { id: userId, organizationId: c.organizationId }, select: { id: true, role: true, permissionProfileId: true, organizationId: true } }));
    if (!user) throw new NotFoundException('User not found');
    const scopes = await resolveScopedGrants(this.prisma, this.tenantPrisma, { role: user.role, organizationId: user.organizationId, permissionProfileId: user.permissionProfileId, userId: user.id }, PREVIEW_KEYS.map((k) => k.key));
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const own = await this.employeeOf(tx, c, user.id);
      const out = [];
      for (const { key, label } of PREVIEW_KEYS) {
        const list = scopes.get(key) ?? [];
        let people = 0;
        if (list.length) {
          const parts = list.map((s) => Prisma.sql`yx_scope_periods(${c.organizationId}::uuid, e.id, ${s.type}, ${s.id}::uuid, ${own}::uuid)`);
          const today = todayIst();
          const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`
            SELECT count(*) AS n FROM employees e
            WHERE e.organization_id = ${c.organizationId}::uuid
              AND EXISTS (SELECT 1 FROM employments m WHERE m.organization_id = e.organization_id AND m.employee_id = e.id
                          AND m.joined_on <= ${today}::date AND (m.exited_on IS NULL OR m.exited_on >= ${today}::date))
              AND (${Prisma.join(parts, ' + ')}) @> ${today}::date`;
          people = Number(n);
        }
        out.push({ key, label, people, scopes: list });
      }
      return { userId: user.id, hasEmployeeRecord: Boolean(own), keys: out };
    });
  }
}
