import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { addDays, todayIst } from '../src/org-structure/org-validation';
import { markSteppedUp } from './fixtures/step-up';
import { devSmsSink } from '../src/sms/providers';
import Redis from 'ioredis';
import { createHash } from 'crypto';
import { invalidateTenantSecurityPolicy } from '@exam-platform/shared';

// Step 2d, access, visibility and privacy, end to end against the real database (forced RLS, app role):
// scoped role grants and templates (P02 §4.2–4.3, YX-SEC-02/03/18), the record scope engine on every people and
// organisation route (§4.3, YX-SEC-05/06), field classes and pay (§4.4, R1, YX-SEC-07/08/09), self-service and
// identity / bank changes (§4.5, YX-SEC-13, M01 YX-EMP-01/02) and separation of duties (§4.6, YX-SEC-11).
describe('Access, visibility and privacy (P02 §4.2–4.6; R1)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const sent: { to: string; subject: string }[] = [];
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const runId = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  const today = todayIst();
  const joinOld = addDays(today, -700);

  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Record<string, string> = {};
  const token: Record<string, string> = {};
  type Who =
    | 'adminA'
    | 'admin2A'
    | 'adminB'
    | 'hrAll'
    | 'approverA'
    | 'hrTn'
    | 'hrBlr'
    | 'hrOps'
    | 'orgTn'
    | 'payrollTn'
    | 'lakshmiU'
    | 'divyaU'
    | 'arjunU'
    | 'imranU'
    | 'outsider'
    | 'payApprove';
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const up = (who: Who) => markSteppedUp(tenantPrisma, token[who]);
  /** The step-up window has passed (P12 YX-IAM-02). */
  const down = async (who: Who) => {
    const { sid } = JSON.parse(Buffer.from(token[who].split('.')[1], 'base64url').toString()) as { sid: string };
    await tenantPrisma.forTenant(SUPER, (tx) => tx.session.update({ where: { id: sid }, data: { mfaVerifiedAt: new Date(Date.now() - 3_600_000) } }));
  };
  const ids: Record<string, string> = {};
  const roles: Record<string, string> = {};
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  // PPL-32: a proof document on the person's record (the upload itself is covered by the documents tests).
  const proof = (employeeId: string, typeKey: string) =>
    tenantPrisma.forTenant(asA(), async (tx) => {
      const where = { organizationId: org.A.id, personId: (await tx.employee.findFirstOrThrow({ where: { id: employeeId } })).personId!, typeKey };
      return ((await tx.document.findFirst({ where })) ?? (await tx.document.create({ data: { ...where, status: 'uploaded' } }))).id;
    });
  const email = (who: string) => `${who}-${runId}@acc.test`;
  const CTC = ['2400000', '920000', '540000', '420000', '610000', '330000'];
  /** R1: no amount in any form (field names or the seeded figures). */
  const noPay = (body: unknown) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    expect(text).not.toMatch(/annualCtc|increasePercent|"compensation":\{|"min":|"max":|"mid":/);
    for (const n of CTC) expect(text).not.toContain(n);
  };
  const auditRows = async (action: string) =>
    (await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action }, orderBy: { createdAt: 'asc' } }))).map((a) => ({
      actor: a.actorUserId,
      entityId: a.entityId,
      metadata: a.metadataJson ? JSON.parse(a.metadataJson) : null,
    }));

  /** As adminA (stepped up): a grant; Confidential ones come back pending. */
  const grant = async (status: number, who: Who, role: string, scopeType: string, scopeId?: string, extra: Record<string, unknown> = {}) => {
    await up('adminA');
    const res = await api('adminA', 'post', '/access/grants').send({ userId: users[who], permissionProfileId: roles[role], scopeType, ...(scopeId ? { scopeId } : {}), reason: `${role} for ${who}`, ...extra });
    expect({ status: res.status, body: res.status === status ? null : res.body }).toEqual({ status, body: null });
    return res;
  };
  const approveGrant = async (id: string) => {
    await up('admin2A');
    return api('admin2A', 'post', `/access/grants/${id}/approve`).send({}).expect(201);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async (m: { to: string; subject: string }) => (sent.push({ to: m.to, subject: m.subject }), { success: true })) })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);

    planId = (await prisma.plan.create({ data: { name: `acc-plan-${runId}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Org ${k}`, slug: `acc-${k.toLowerCase()}-${runId}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.tn = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri TN', shortName: 'KFPL-TN' } })).id;
      const loc = (entity: string, name: string, code: string, state: string) => tx.location.create({ data: { ...o, legalEntityId: entity, name, code, address: {}, country: 'IN', state, timezone: 'Asia/Kolkata' } });
      ids.blr = (await loc(ids.kf, 'Bengaluru', 'BLR', 'IN-KA')).id;
      ids.mys = (await loc(ids.kf, 'Mysuru', 'MYS', 'IN-KA')).id;
      ids.hsr = (await loc(ids.tn, 'Hosur', 'HSR', 'IN-TN')).id;
      const dept = async (code: string, parent: { id: string; path: string } | null = null, owner: string | null = null) => {
        const id = randomUUID();
        const path = `${parent?.path ?? '/'}${id}/`;
        await tx.department.create({ data: { ...o, id, name: code, code, path, parentId: parent?.id ?? null, ownerLegalEntityId: owner } });
        return { id, path };
      };
      const ops = await dept('OPS');
      ids.ops = ops.id;
      ids.qa = (await dept('QA', ops)).id;
      ids.ppl = (await dept('PPL')).id;
      ids.prod = (await dept('PROD', null, ids.tn)).id;
      ids.analyst = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
      ids.lead = (await tx.designation.create({ data: { ...o, name: 'Lead', code: 'LEAD' } })).id;
      ids.g2 = (await tx.grade.create({ data: { ...o, name: 'G2', code: 'G2', rank: 2 } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      ids.rangeKf = (await tx.gradePayRange.create({ data: { ...o, gradeId: ids.g2, legalEntityId: ids.kf, currency: 'INR', min: 300000, mid: 450000, max: 600000, validFrom: new Date('2025-04-01T00:00:00Z') } })).id;
      ids.rangeTn = (await tx.gradePayRange.create({ data: { ...o, gradeId: ids.g2, legalEntityId: ids.tn, currency: 'INR', min: 250000, mid: 350000, max: 450000, validFrom: new Date('2025-04-01T00:00:00Z') } })).id;
    });
    ids.bEntity = (await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.legalEntity.create({ data: { organizationId: org.B.id, name: 'B Ltd', shortName: 'BLTD', isDefault: true } }))).id;

    const profile = async (name: string, keys: string[]) =>
      (await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name, permissionsJson: JSON.stringify(keys) } }))).id;
    const hrAll = await profile('HR Admin (all)', [
      'employee.profile.view', 'employee.change.manage', 'employee.change.approve', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage',
      'employee.personal.view', 'employee.profile.edit', 'employee.identity.view', 'employee.identity.manage',
    ]);
    const approver = await profile('HR Approver', ['employee.profile.view', 'employee.change.approve', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view']);
    roles.records = await profile('HR Records', ['org.structure.view', 'employee.profile.view', 'employee.change.manage', 'employee.personal.view']);
    // Founder 21 Oct 2026: bank and identity changes are approved by HR only, so this second HR person (TN) holds HR's
    // identity grant with the approval; approval alone (payroll's old template) decides nothing.
    roles.payroll = await profile('HR identity TN', ['employee.profile.view', 'employee.salary.view', 'employee.identity.view', 'employee.identity.manage', 'employee.identity.approve', 'employee.aadhaar.view', 'pay.range.view']);
    const approveOnly = await profile('Payroll approver (approve key only)', ['employee.profile.view', 'employee.identity.view', 'employee.identity.approve']);
    roles.orgAdmin = await profile('Org settings', ['org.structure.view', 'org.settings.manage']);
    roles.teamSalary = await profile('Team salary', ['employee.salary.view']);
    roles.withAts = await profile('Records + candidates', ['employee.profile.view', 'candidate:manage']);
    roles.approverTn = await profile('Approver', ['employee.profile.view', 'employee.change.approve']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['admin2A', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hrAll', 'A', 'panel', hrAll],
      ['approverA', 'A', 'panel', approver],
      ['hrTn', 'A', 'panel', null],
      ['hrBlr', 'A', 'panel', null],
      ['hrOps', 'A', 'panel', null],
      ['orgTn', 'A', 'panel', null],
      ['payrollTn', 'A', 'panel', null],
      ['payApprove', 'A', 'panel', approveOnly],
      ['lakshmiU', 'A', 'panel', null],
      ['divyaU', 'A', 'panel', null],
      ['arjunU', 'A', 'panel', null],
      ['imranU', 'A', 'panel', null],
      ['outsider', 'A', 'panel', null],
    ];
    for (const [name, k, role, permissionProfileId] of roster) {
      users[name] = (
        await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) =>
          tx.user.create({ data: { organizationId: org[k].id, email: email(name), name, passwordHash, role, permissionProfileId } }),
        )
      ).id;
      const res = await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: email(name), password: PASSWORD }).expect(200);
      token[name] = res.body.accessToken;
    }

    // A past joining date goes through the retro rules (YX-HIS-12); the pay given with a hire is a pending salary
    // revision that someone else approves (YX-SEC-11).
    const hire = async (given: string, entity: string, a: Record<string, unknown>, ctc: string, userId?: string) => {
      const res = await api('hrAll', 'post', '/people/employees')
        .send({
          legalEntityId: entity,
          status: 'confirmed',
          reason: 'Joined',
          overrideReason: 'Migrated from the old system',
          joinedOn: joinOld,
          givenName: given,
          workEmail: `${given.toLowerCase()}-${runId}@acc.test`,
          ...(userId ? { userId } : {}),
          assignment: { locationId: ids.blr, departmentId: ids.qa, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId: null, ...a },
          compensation: { currency: 'INR', annualCtc: ctc },
        })
        .expect(201);
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${res.body.payChangeId}/approve`).send({ confirmRebase: true }).expect(201);
      return res.body.id as string;
    };
    // Login emails match the work emails (P01 §4.5).
    const login = async (who: Who, given: string) => {
      await tenantPrisma.forTenant(asA(), (tx) => tx.user.update({ where: { id: users[who] }, data: { email: `${given.toLowerCase()}-${runId}@acc.test` } }));
      return users[who];
    };
    ids.lakshmi = await hire('Lakshmi', ids.kf, { departmentId: ids.ppl }, '2400000', await login('lakshmiU', 'Lakshmi'));
    ids.divya = await hire('Divya', ids.kf, { managerEmployeeId: ids.lakshmi }, '920000', await login('divyaU', 'Divya'));
    ids.arjun = await hire('Arjun', ids.kf, { managerEmployeeId: ids.divya }, '540000', await login('arjunU', 'Arjun'));
    ids.meera = await hire('Meera', ids.kf, { locationId: ids.mys, managerEmployeeId: ids.arjun }, '420000');
    ids.imran = await hire('Imran', ids.tn, { locationId: ids.hsr, departmentId: ids.prod, managerEmployeeId: ids.lakshmi }, '610000', await login('imranU', 'Imran'));
    ids.kavya = await hire('Kavya', ids.tn, { locationId: ids.hsr, departmentId: ids.prod, managerEmployeeId: ids.imran }, '330000', await login('payrollTn', 'Kavya'));
    const codes = await tenantPrisma.forTenant(asA(), (tx) => tx.employment.findMany({ where: { organizationId: org.A.id } }));
    ids.arjunCode = codes.find((e) => e.employeeId === ids.arjun)!.employeeCode;
    ids.imranCode = codes.find((e) => e.employeeId === ids.imran)!.employeeCode;
  }, 120_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        await tx.refreshToken.deleteMany({ where: { userId: { in: Object.values(users) } } });
        await tx.session.deleteMany({ where: { userId: { in: Object.values(users) } } });
        await tx.tenantSecurityPolicy.deleteMany({ where: { organizationId: { in: [org.A.id, org.B.id] } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: Object.values(users) } } });
      })
      .catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  // =====================================================================================================
  describe('roles and grants (§4.2–4.3, §4.6; YX-SEC-02/03/11/18)', () => {
    it('templates are listed and cloned into a company role; only access.role.manage reaches them', async () => {
      const list = (await api('adminA', 'get', '/access/role-templates').expect(200)).body;
      expect(list.map((t: { key: string }) => t.key)).toEqual(expect.arrayContaining(['hr_admin', 'hr_executive', 'payroll_admin', 'auditor']));
      expect(list.find((t: { key: string }) => t.key === 'payroll_admin').confidential).toBe(true);
      await api('hrAll', 'get', '/access/role-templates').expect(403);
      await api('adminA', 'post', '/access/roles/from-template').send({ templateKey: 'hr_executive', name: `Plant HR ${runId}` }).expect(403); // step-up
      await up('adminA');
      const role = (await api('adminA', 'post', '/access/roles/from-template').send({ templateKey: 'hr_executive', name: `Plant HR ${runId}` }).expect(201)).body;
      expect(role.permissions).toEqual(expect.arrayContaining(['employee.profile.view', 'employee.personal.view']));
      roles.plantHr = role.id;
      await up('adminA');
      await api('adminA', 'post', '/access/roles/from-template').send({ templateKey: 'no_such' }).expect(404);
    });

    it('a role without Confidential data counts at once, for its scope only; the people it reaches are previewed', async () => {
      const g = (await grant(201, 'hrTn', 'records', 'legal_entity', ids.tn)).body;
      expect(g).toMatchObject({ status: 'active', scope: { type: 'legal_entity', id: ids.tn, name: 'Kaveri TN' }, role: { confidential: false } });
      ids.hrTnGrant = g.id;
      await grant(201, 'hrBlr', 'records', 'location', ids.blr);
      await grant(201, 'hrOps', 'records', 'department_subtree', ids.ops);
      await grant(201, 'orgTn', 'orgAdmin', 'legal_entity', ids.tn);
      const preview = (await api('adminA', 'get', `/access/users/${users.hrTn}/effective`).expect(200)).body;
      expect(preview.keys.find((k: { key: string }) => k.key === 'employee.profile.view').people).toBe(2);
      expect(preview.keys.find((k: { key: string }) => k.key === 'employee.salary.view').people).toBe(0);
      // The guard sees the granted keys (GET /rbac/me/permissions resolves them the same way).
      expect((await api('hrTn', 'get', '/rbac/me/permissions?keys=employee.profile.view,employee.salary.view').expect(200)).body).toEqual(['employee.profile.view']);
    });

    it('a key whose module has no record scope works company-wide only: a narrower grant is refused, not silently empty', async () => {
      const res = await grant(400, 'hrTn', 'withAts', 'legal_entity', ids.tn);
      expect(res.body).toMatchObject({ code: 'KEYS_COMPANY_WIDE_ONLY', keys: ['candidate:manage'] });
      await grant(400, 'hrTn', 'orgAdmin', 'location', ids.hsr); // org keys go no narrower than an entity
      await grant(400, 'hrTn', 'records', 'legal_entity'); // which entity?
      await grant(400, 'hrTn', 'records', 'tenant', ids.tn);
      await grant(400, 'hrTn', 'records', 'legal_entity', ids.bEntity); // another company's entity
      await grant(400, 'outsider', 'records', 'all_reports'); // reports need an employee record
      await grant(400, 'hrTn', 'records', 'legal_entity', ids.tn, { validFrom: addDays(today, -1) });
    });

    it('Confidential access waits for a second admin: not the granter, not the grantee (YX-SEC-11); step-up to approve', async () => {
      const g = (await grant(201, 'payrollTn', 'payroll', 'legal_entity', ids.tn)).body;
      expect(g).toMatchObject({ status: 'pending', role: { confidential: true } });
      ids.payrollGrant = g.id;
      // Pending grants confer nothing.
      expect((await api('payrollTn', 'get', '/rbac/me/permissions?keys=employee.salary.view').expect(200)).body).toEqual([]);
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/approve`).send({}).expect(403);
      await api('admin2A', 'post', `/access/grants/${g.id}/approve`).send({}).expect(403); // no step-up
      await api('adminB', 'post', `/access/grants/${g.id}/approve`).send({}).expect(403); // another company: needs step-up first
      await markSteppedUp(tenantPrisma, token.adminB);
      await api('adminB', 'post', `/access/grants/${g.id}/approve`).send({}).expect(404);
      expect((await approveGrant(g.id)).body.status).toBe('active');
      expect((await api('payrollTn', 'get', '/rbac/me/permissions?keys=employee.salary.view').expect(200)).body).toEqual(['employee.salary.view']);
      // Lakshmi as department head gets team salary (P02 Q3) only through an approved grant.
      const ts = (await grant(201, 'lakshmiU', 'teamSalary', 'all_reports')).body;
      expect(ts.status).toBe('pending');
      await approveGrant(ts.id);
      const audits = await auditRows('access.grant.approved');
      expect(audits.map((a) => a.actor)).toEqual([users.admin2A, users.admin2A]);
    });

    it('YX-SEC-18 (a): Confidential access over more people than the company limit needs a confirmed warning', async () => {
      await up('adminA');
      await api('adminA', 'put', '/org/settings').send({ key: 'access.risk.confidential_threshold', scopeType: 'tenant', value: '5' }).expect(200);
      const warned = await grant(409, 'hrAll', 'payroll', 'tenant');
      expect(warned.body).toMatchObject({ code: 'RISK_CONFIRMATION_REQUIRED', people: 6 });
      const g = (await grant(201, 'hrAll', 'payroll', 'tenant', undefined, { confirmRisk: true })).body;
      expect(g.status).toBe('pending');
      const created = (await auditRows('access.grant.created')).find((a) => a.entityId === g.id)!;
      expect(created.metadata).toMatchObject({ riskConfirmed: true, people: 6, confidential: true });
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/reject`).send({ reason: 'x' }).expect(403); // the granter never decides
      await api('admin2A', 'post', `/access/grants/${g.id}/reject`).send({ reason: 'Too broad' }).expect(201);
    });

    it('self-granting is allowed (Q1) but recorded and told to the other admins', async () => {
      const g = (await grant(201, 'adminA', 'records', 'legal_entity', ids.kf)).body;
      expect(g.status).toBe('active');
      expect((await auditRows('access.grant.created')).find((a) => a.entityId === g.id)!.metadata).toMatchObject({ selfGrant: true });
      const bell = await tenantPrisma.forTenant(SUPER, (tx) => tx.userNotification.findMany({ where: { organizationId: org.A.id, entityId: g.id } }));
      expect(bell.map((n) => n.recipientUserId)).toEqual([users.admin2A]);
      await up('adminA');
      expect((await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'Not needed' }).expect(201)).body.status).toBe('revoked');
    });

    it('a role in use cannot gain Confidential access, nor be handed out outside Roles & access, nor be deleted once granted (§4.6)', async () => {
      await up('adminA');
      await api('adminA', 'patch', `/organizations/permission-profiles/${roles.records}`).send({ permissions: ['employee.profile.view', 'employee.salary.view'] }).expect(409);
      await up('adminA');
      await api('adminA', 'patch', `/users/${users.outsider}`).send({ permissionProfileId: roles.payroll }).expect(400);
      await up('adminA');
      await api('adminA', 'delete', `/organizations/permission-profiles/${roles.records}`).expect(409);
      // access.role.manage itself is never part of a role.
      await up('adminA');
      await api('adminA', 'post', '/organizations/permission-profiles').send({ name: `Escalate ${runId}`, permissions: ['access.role.manage'] }).expect(400);
    });

    it('revoking ends the access at once', async () => {
      await grant(201, 'outsider', 'records', 'legal_entity', ids.kf);
      await api('outsider', 'get', `/people/employees/${ids.arjun}/history`).expect(200);
      const g = (await api('adminA', 'get', `/access/grants?userId=${users.outsider}`).expect(200)).body[0];
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'Moved team' }).expect(201);
      await api('outsider', 'get', `/people/employees/${ids.arjun}/history`).expect(404);
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'again' }).expect(409);
    });

    it('795: a role nobody holds is deleted (archived when it has past grants, history kept); refused while held; audited', async () => {
      const make = async (key: string, name: string) => (await up('adminA'), (await api('adminA', 'post', '/access/roles/from-template').send({ templateKey: key, name }).expect(201)).body.id as string);
      roles.recep = await make('reception', `Reception ${runId}`);
      await down('adminA');
      await api('adminA', 'post', `/access/roles/${roles.recep}/delete`).send({ reason: 'x' }).expect(403); // step-up
      await up('adminA');
      await api('adminA', 'post', `/access/roles/${roles.recep}/delete`).send({}).expect(400); // a reason
      await up('adminB');
      await api('adminB', 'post', `/access/roles/${roles.recep}/delete`).send({ reason: 'x' }).expect(404); // another company
      await api('hrAll', 'post', `/access/roles/${roles.recep}/delete`).send({ reason: 'x' }).expect(403); // no access.role.manage
      await grant(201, 'outsider', 'recep', 'tenant');
      await up('adminA');
      expect((await api('adminA', 'post', `/access/roles/${roles.recep}/delete`).send({ reason: 'x' }).expect(409)).body.message).toMatch(/1 person holds this role/);
      const g = (await api('adminA', 'get', `/access/grants?userId=${users.outsider}`).expect(200)).body.find((x: { role: { id: string } }) => x.role.id === roles.recep);
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'Done' }).expect(201);
      await up('adminA');
      expect((await api('adminA', 'post', `/access/roles/${roles.recep}/delete`).send({ reason: 'Walk-through role' }).expect(201)).body).toEqual({ id: roles.recep, archived: true });
      expect(((await api('adminA', 'get', '/access/roles').expect(200)).body as { id: string }[]).some((r) => r.id === roles.recep)).toBe(false);
      expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.roleGrant.count({ where: { id: g.id } }))).toBe(1); // history kept
      await grant(400, 'outsider', 'recep', 'tenant'); // never granted again
      await up('adminA');
      await api('adminA', 'post', `/access/roles/${roles.recep}/delete`).send({ reason: 'again' }).expect(404);
      // The name is free again; a role never granted is deleted outright.
      const again = await make('reception', `Reception ${runId}`);
      await up('adminA');
      expect((await api('adminA', 'post', `/access/roles/${again}/delete`).send({ reason: 'Unused' }).expect(201)).body).toEqual({ id: again, archived: false });
      expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.permissionProfile.count({ where: { id: again } }))).toBe(0);
      expect((await auditRows('access.role.deleted')).map((a) => a.metadata)).toEqual([expect.objectContaining({ keptForHistory: true, reason: 'Walk-through role' }), expect.objectContaining({ keptForHistory: false })]);
    });
  });

  // =====================================================================================================
  describe('record scopes on every people route (§4.3; YX-SEC-05/06)', () => {
    it('an entity-scoped HR sees only that entity: records, lists, directory codes and code search', async () => {
      await api('hrTn', 'get', `/people/employees/${ids.imran}/history`).expect(200);
      await api('hrTn', 'get', `/people/employees/${ids.arjun}/history`).expect(404);
      await api('hrTn', 'get', `/people/employees/${ids.arjun}/as-of`).expect(404);
      const list = (await api('hrTn', 'get', '/people/employees').expect(200)).body.map((p: { id: string }) => p.id).sort();
      expect(list).toEqual([ids.imran, ids.kavya].sort());
      const dir = (await api('hrTn', 'get', '/people/directory').expect(200)).body;
      expect(dir.total).toBe(6); // Public fields of every colleague (P02 Q4)
      const codes = Object.fromEntries(dir.people.map((p: { id: string; employeeCode?: string }) => [p.id, p.employeeCode ?? null]));
      expect(codes[ids.imran]).toBe(ids.imranCode);
      expect(codes[ids.arjun]).toBeNull();
      expect((await api('hrTn', 'get', `/people/directory?q=${ids.arjunCode}`).expect(200)).body.total).toBe(0);
      expect((await api('hrTn', 'get', `/people/directory?q=${ids.imranCode}`).expect(200)).body.total).toBe(1);
      const chart = (await api('hrTn', 'get', '/people/org-chart').expect(200)).body.nodes;
      expect(chart.find((n: { id: string }) => n.id === ids.arjun).employeeCode).toBeUndefined();
      await api('hrTn', 'get', `/people/employees/${ids.imran}/segments?from=${addDays(today, -30)}&to=${today}`).expect(200);
      await api('hrTn', 'get', `/people/employees/${ids.arjun}/segments?from=${addDays(today, -30)}&to=${today}`).expect(404);
      // Settings resolved for a person read their assignment: only within scope.
      await api('hrTn', 'get', `/org/settings/resolve?key=probation.default_months&employeeId=${ids.arjun}`).expect(404);
    });

    it('location and department-subtree scopes', async () => {
      const blr = (await api('hrBlr', 'get', '/people/employees').expect(200)).body.map((p: { id: string }) => p.id).sort();
      expect(blr).toEqual([ids.lakshmi, ids.divya, ids.arjun].sort());
      await api('hrBlr', 'get', `/people/employees/${ids.meera}/history`).expect(404);
      const ops = (await api('hrOps', 'get', '/people/employees').expect(200)).body.map((p: { id: string }) => p.id).sort();
      expect(ops).toEqual([ids.divya, ids.arjun, ids.meera].sort());
      await api('hrOps', 'get', `/people/employees/${ids.lakshmi}/history`).expect(404);
    });

    it('scoped HR changes and hires only inside the scope', async () => {
      const body = (employeeId: string) => ({ employeeId, changeType: 'redesignation', effectiveDate: addDays(today, 10), payload: { assignment: { designationId: ids.analyst } }, reason: 'Re-titled' });
      await api('hrTn', 'post', '/people/changes').send(body(ids.arjun)).expect(404);
      const ch = (await api('hrTn', 'post', '/people/changes').send({ ...body(ids.imran), payload: { assignment: { designationId: ids.lead, gradeId: ids.g2 } }, changeType: 'promotion' }).expect(201)).body;
      // The change list shows HR only the people its grants reach.
      const seen = (await api('hrTn', 'get', '/people/changes').expect(200)).body.map((c: { employeeId: string }) => c.employeeId);
      expect(new Set(seen)).toEqual(new Set([ids.imran, ids.kavya]));
      await api('hrBlr', 'get', `/people/changes/${ch.id}`).expect(404);
      await up('hrTn');
      const hireBody = (legalEntityId: string, locationId: string, departmentId: string) => ({
        legalEntityId, status: 'confirmed', reason: 'Joined', joinedOn: today, givenName: `New ${legalEntityId.slice(0, 4)}`,
        assignment: { locationId, departmentId, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId: null },
      });
      await api('hrTn', 'post', '/people/employees').send(hireBody(ids.kf, ids.blr, ids.qa)).expect(403);
      ids.newTn = (await api('hrTn', 'post', '/people/employees').send(hireBody(ids.tn, ids.hsr, ids.prod)).expect(201)).body.id;
      // Pay on a hire needs the salary grant (R1).
      await api('hrTn', 'post', '/people/employees').send({ ...hireBody(ids.tn, ids.hsr, ids.prod), compensation: { currency: 'INR', annualCtc: '1' } }).expect(403);
      await api('hrTn', 'put', `/people/employees/${ids.arjun}/code`).send({ employeeCode: 'X-1', reason: 'Correction' }).expect(404);
      await api('hrTn', 'post', `/people/employees/${ids.arjun}/probation/extend`).send({ months: 1, reason: 'Needs time' }).expect(404);
    });

    it('the HR desk approving needs its grant to reach the person', async () => {
      const raised = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.arjun, changeType: 'redesignation', effectiveDate: addDays(today, 12), payload: { assignment: { designationId: ids.lead } }, reason: 'Re-titled' }).expect(201)).body;
      // An approver for the TN entity only: a KF person's change is not theirs (and does not exist for them).
      await grant(201, 'hrOps', 'approverTn', 'legal_entity', ids.tn);
      await up('hrOps');
      await api('hrOps', 'post', `/people/changes/${raised.id}/approve`).send({ confirmRebase: true }).expect(404);
      await api('hrOps', 'post', `/people/changes/${raised.id}/reject`).send({ reason: 'Not ours' }).expect(404);
      // No approval key anywhere: refused at the door.
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/changes/${raised.id}/approve`).send({}).expect(403);
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${raised.id}/approve`).send({ confirmRebase: true }).expect(201);
      // The TN HR also gets TN payroll duties (identity approvals, pay) for later checks.
      await approveGrant((await grant(201, 'hrTn', 'payroll', 'legal_entity', ids.tn)).body.id);
    });

    it('managers see their team; the company can narrow it to direct reports (Q2); time-aware after a transfer (YX-SEC-06)', async () => {
      await api('divyaU', 'get', `/people/employees/${ids.meera}/history`).expect(200);
      await api('divyaU', 'get', `/people/employees/${ids.imran}/history`).expect(404);
      await up('adminA');
      const set = (await api('adminA', 'put', '/org/settings').send({ key: 'access.manager.view_scope', scopeType: 'tenant', value: 'direct_reports' }).expect(200)).body;
      await api('divyaU', 'get', `/people/employees/${ids.meera}/history`).expect(404);
      await api('divyaU', 'get', `/people/employees/${ids.arjun}/history`).expect(200);
      expect((await api('divyaU', 'get', '/people/team').expect(200)).body.members.map((m: { id: string }) => m.id)).toEqual([ids.arjun]);
      await up('adminA');
      await api('adminA', 'delete', `/org/settings/${set.id}`).expect(204);
      // Meera moves to Bengaluru from 20 days ago: the Bengaluru HR sees her from that day only.
      const moved = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.meera, changeType: 'transfer', effectiveDate: addDays(today, -20), payload: { assignment: { locationId: ids.blr } }, reason: 'Moved' }).expect(201)).body;
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${moved.id}/approve`).send({ confirmRebase: true }).expect(201);
      await api('hrBlr', 'get', `/people/employees/${ids.meera}/as-of?date=${addDays(today, -5)}`).expect(200);
      await api('hrBlr', 'get', `/people/employees/${ids.meera}/as-of?date=${addDays(today, -60)}`).expect(404);
      const hist = (await api('hrBlr', 'get', `/people/employees/${ids.meera}/history`).expect(200)).body;
      expect(hist.assignment.every((r: { validTo: string | null }) => r.validTo === null || r.validTo >= addDays(today, -20))).toBe(true);
    });

    it('a department head sees the department subtree (implicit grant, YX-SEC-04), without pay', async () => {
      await api('imranU', 'get', `/people/employees/${ids.arjun}/history`).expect(404);
      await up('adminA');
      await api('adminA', 'put', `/org/masters/departments/${ids.qa}`).send({ name: 'QA', code: 'QA', headEmployeeId: ids.imran }).expect(200);
      const h = (await api('imranU', 'get', `/people/employees/${ids.arjun}/history?pay=true`).expect(200)).body;
      expect(h.payAccess).toBe(false);
      noPay(h);
      await api('imranU', 'get', `/people/employees/${ids.lakshmi}/history`).expect(404);
      await up('adminA');
      await api('adminA', 'put', `/org/masters/departments/${ids.qa}`).send({ name: 'QA', code: 'QA', headEmployeeId: randomUUID() }).expect(400);
    });

    it('organisation data: an entity-scoped admin changes only that entity; shared masters and company settings need the whole company', async () => {
      const loc = (legalEntityId: string, code: string) => ({ legalEntityId, name: code, code, address: { lines: ['1 Road'], city: 'Hosur', state: 'IN-TN', country: 'IN' }, timezone: 'Asia/Kolkata' });
      await api('orgTn', 'post', '/org/locations').send(loc(ids.tn, 'HSR2')).expect(201);
      await api('orgTn', 'post', '/org/locations').send({ ...loc(ids.kf, 'BLR2'), address: { lines: ['1 Road'], city: 'Bengaluru', state: 'IN-KA', country: 'IN' } }).expect(404);
      await api('orgTn', 'put', `/org/locations/${ids.blr}`).send({ ...loc(ids.kf, 'BLR'), name: 'Hacked', address: { lines: ['1 Road'], city: 'Bengaluru', state: 'IN-KA', country: 'IN' } }).expect(404);
      await api('orgTn', 'post', '/org/masters/departments').send({ name: 'Shared dept', ownerLegalEntityId: null }).expect(403);
      await api('orgTn', 'post', '/org/masters/departments').send({ name: 'TN Stores', ownerLegalEntityId: ids.tn }).expect(201);
      await api('orgTn', 'post', `/org/masters/departments/${ids.qa}/archive`).expect(403);
      await api('orgTn', 'put', '/org/settings').send({ key: 'probation.default_months', scopeType: 'tenant', value: '3' }).expect(403);
      await api('orgTn', 'put', '/org/settings').send({ key: 'probation.default_months', scopeType: 'legal_entity', scopeId: ids.kf, value: '3' }).expect(404);
      await api('orgTn', 'put', '/org/settings').send({ key: 'probation.default_months', scopeType: 'legal_entity', scopeId: ids.tn, value: '3' }).expect(200);
      await api('orgTn', 'put', `/org/legal-entities/${ids.kf}`).send({ name: 'Hacked' }).expect(400); // validated first
      await api('orgTn', 'post', `/org/legal-entities/${ids.kf}/archive`).expect(404);
      await api('orgTn', 'post', `/org/legal-entities/${ids.tn}/default`).expect(403); // the default entity is a company matter
      // India's states and the open regions are public reference data: anyone signed in reads them (own address, §4.5).
      expect((await api('outsider', 'get', '/org/reference').expect(200)).body.states.length).toBeGreaterThan(30);
      await request(server()).get('/api/v1/org/reference').expect(401);
    });

    it('pay ranges: only the entities the pay grant reaches (R1)', async () => {
      const rows = (await api('payrollTn', 'get', `/org/grades/${ids.g2}/pay-ranges`).expect(200)).body;
      expect(rows.map((r: { id: string }) => r.id)).toEqual([ids.rangeTn]);
      expect((await api('payrollTn', 'get', `/org/grades/${ids.g2}/pay-ranges?legalEntityId=${ids.kf}`).expect(200)).body).toEqual([]);
      await api('hrTn', 'get', `/org/grades/${ids.g2}/pay-ranges`).expect(200).then((r) => expect(r.body.map((x: { id: string }) => x.id)).toEqual([ids.rangeTn]));
      await api('hrBlr', 'get', `/org/grades/${ids.g2}/pay-ranges`).expect(403);
    });

    it('settings that loosen an access or fraud guard also need access.role.manage (P02 §4.2, YX-SEC-02)', async () => {
      // Entity-scoped settings admin: may set entity values, but not the bank-change cooling period.
      await api('orgTn', 'put', '/org/settings').send({ key: 'employee.bank_change.cooling_hours', scopeType: 'legal_entity', scopeId: ids.tn, value: '0' }).expect(403);
      // Company-wide settings admin without access management.
      const g = (await grant(201, 'hrOps', 'orgAdmin', 'tenant')).body;
      expect(g.status).toBe('active');
      for (const [key, value] of [['access.manager.view_scope', 'direct_reports'], ['access.risk.confidential_threshold', '250'], ['privacy.who_accessed', 'off'], ['employee.bank_change.cooling_hours', '0']]) {
        await api('hrOps', 'put', '/org/settings').send({ key, scopeType: 'tenant', value }).expect(403);
      }
      const plain = (await api('hrOps', 'put', '/org/settings').send({ key: 'probation.review_lead_days', scopeType: 'tenant', value: '30' }).expect(200)).body;
      await api('hrOps', 'delete', `/org/settings/${plain.id}`).expect(204);
      // Nor can such an admin remove one the access admin set.
      await up('adminA');
      const set = (await api('adminA', 'put', '/org/settings').send({ key: 'employee.bank_change.cooling_hours', scopeType: 'tenant', value: '72' }).expect(200)).body;
      await api('hrOps', 'delete', `/org/settings/${set.id}`).expect(403);
      await api('adminA', 'delete', `/org/settings/${set.id}`).expect(204);
      await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'Test over' }).expect(201);
    });

    it('a bulk batch is visible and decided only by HR whose grants reach everyone in it', async () => {
      const csv = `employee_code,legal_entity,change_type,effective_date,reason,designation
${ids.arjunCode},KFPL,redesignation,${addDays(today, 20)},Re-titled,AN
`;
      const b = (await api('hrAll', 'post', '/people/change-batches').send({ csv, reason: 'Titles' }).expect(201)).body.batch;
      await api('hrTn', 'get', `/people/change-batches/${b.id}`).expect(404);
      expect((await api('hrTn', 'get', '/people/change-batches').expect(200)).body.map((x: { id: string }) => x.id)).not.toContain(b.id);
      await api('hrBlr', 'get', `/people/change-batches/${b.id}`).expect(200);
      // A KF-only row in a TN-scoped HR's file is refused row by row.
      const dry = (await api('hrTn', 'post', '/people/change-batches').send({ csv, reason: 'Titles', dryRun: true }).expect(201)).body;
      // A code outside the scope reads as unknown: a file cannot probe another entity's codes.
      expect(dry.rows).toEqual([expect.objectContaining({ ok: false, name: null, error: `No current employee with the code ${ids.arjunCode}.` })]);
      await api('hrAll', 'post', `/people/change-batches/${b.id}/cancel`).send({ reason: 'Not now' }).expect(201);
    });
  });

  // =====================================================================================================
  describe('field classes and pay (§4.4; R1; YX-SEC-07/08/09)', () => {
    it('self-service: Personal edited directly (audited without values); identity / bank changes need step-up and approval (§4.5)', async () => {
      const mine = (await api('imranU', 'get', '/people/me').expect(200)).body;
      expect(mine.employeeId).toBe(ids.imran);
      const personal = (body: object) => api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send(body);
      // PPL-03 (founder 28 Oct 2026): the company's required details (starter: date of birth, gender, personal
      // phone, address, city, state) are refused empty on every save, naming each one.
      const refused = (await personal({ dateOfBirth: '1990-05-17', personalEmail: `imran.home-${runId}@mail.test`, personalPhone: '098450 77777', addressLine1: '5 Main Rd', stateCode: 'IN-TN', country: 'IN' }).expect(400)).body;
      expect(refused.message).toBe('Fill in the required personal details: Gender, City.');
      expect((await api('imranU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.personalRequired).toEqual(['dateOfBirth', 'gender', 'personalPhone', 'addressLine1', 'city', 'stateCode']);
      await personal({ dateOfBirth: '1990-05-17', gender: 'male', personalEmail: `imran.home-${runId}@mail.test`, personalPhone: '098450 77777', addressLine1: '5 Main Rd', city: 'Hosur', stateCode: 'IN-TN', country: 'IN' }).expect(200);
      expect((await personal({ city: null }).expect(400)).body.message).toBe('Fill in the required personal details: City.');
      // Formats: an Indian mobile (with or without +91), a real email, and at least 14 years old.
      for (const p of ['12345', '+44 20 7946 0958', '5845077777']) expect((await personal({ personalPhone: p }).expect(400)).body.message).toBe('Enter a 10-digit mobile number starting with 6, 7, 8 or 9.');
      await personal({ personalPhone: '+91 98450 77777' }).expect(200);
      expect((await personal({ personalEmail: 'imran.home' }).expect(400)).body.message).toEqual(expect.arrayContaining(['Enter a personal email like name@example.com.']));
      expect((await personal({ dateOfBirth: `${Number(today.slice(0, 4)) - 10}-01-01` }).expect(400)).body.message).toBe('The person must be at least 14 years old.');
      // HR changes the list in Settings › Company rules: any of the listed fields, none at all included.
      await api('adminA', 'put', '/org/settings').send({ key: 'employee.personal.required', scopeType: 'tenant', value: 'dateOfBirth,shoeSize' }).expect(400);
      const none = (await api('adminA', 'put', '/org/settings').send({ key: 'employee.personal.required', scopeType: 'tenant', value: '' }).expect(200)).body;
      await personal({ city: null }).expect(200);
      await api('adminA', 'delete', `/org/settings/${none.id}`).expect(204);
      await personal({ city: 'Hosur' }).expect(200);
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ stateCode: 'IN-KX' }).expect(400);
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ dateOfBirth: addDays(today, 1) }).expect(400);
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ salary: 1 }).expect(400);
      const audited = (await auditRows('employee.personal.updated'))[0];
      expect(audited.metadata).toEqual({ fields: expect.arrayContaining(['dateOfBirth', 'personalEmail', 'personalPhone']), by: 'self' });
      expect(JSON.stringify(audited)).not.toContain('1990-05-17');
      // A manager (Lakshmi manages Imran) never edits or sees Personal data.
      await api('lakshmiU', 'put', `/people/employees/${ids.imran}/personal`).send({ city: 'X' }).expect(403);

      const bank = { kind: 'bank_salary', value: { holderName: 'Imran', accountNumber: '123456789012', ifsc: 'HDFC0001234' }, proofDocumentId: await proof(ids.imran, 'bank_proof') };
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send(bank).expect(403); // step-up
      await up('imranU');
      // PPL-32: one's own change needs its proof (company default), the person's own document of that kind.
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ ...bank, proofDocumentId: undefined }).expect(400);
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ ...bank, proofDocumentId: await proof(ids.imran, 'pan_card') }).expect(400);
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ ...bank, proofDocumentId: await proof(ids.kavya, 'bank_proof') }).expect(400);
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'legal_name', value: { legalName: 'Imran K' }, proofDocumentId: await proof(ids.imran, 'name_change_proof'), effectiveOn: addDays(today, 1) }).expect(400);
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ ...bank, value: { ...bank.value, ifsc: 'HDFC1234' } }).expect(400);
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ ...bank, value: { ...bank.value, pan: 'ABCPE1234F' } }).expect(400);
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'aadhaar', value: { aadhaar: '468135790249' }, reason: 'x' }).expect(400); // checksum
      ids.bankReq = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send(bank).expect(201)).body.id;
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send(bank).expect(409);
      ids.panReq = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'pan', value: { pan: 'ABCPE1234F' }, proofDocumentId: await proof(ids.imran, 'pan_card') }).expect(201)).body.id;
      ids.aadhaarReq = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'aadhaar', value: { aadhaar: '468135790248' }, proofDocumentId: await proof(ids.imran, 'aadhaar') }).expect(201)).body.id;
      const name = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'legal_name', value: { legalName: 'Imran K' }, proofDocumentId: await proof(ids.imran, 'name_change_proof'), effectiveOn: today }).expect(201)).body;
      expect(name).toMatchObject({ effectiveOn: today, proofDocumentId: expect.any(String), reason: null });
      const form = (await api('imranU', 'get', '/people/me/change-form').expect(200)).body;
      expect(form).toMatchObject({ employeeId: ids.imran, proofRequired: true, coolingHours: expect.any(Number) });
      expect(Object.keys(form.current)).toEqual(expect.arrayContaining(['bank_salary', 'pan', 'legal_name']));
      // Someone else's record: only with employee.identity.manage reaching them.
      await up('lakshmiU');
      await api('lakshmiU', 'post', `/people/employees/${ids.imran}/profile-requests`).send(bank).expect(403);
    });

    it('approved by someone who is neither the requester nor the person, within scope; old contact told; cooling period (YX-SEC-11/13)', async () => {
      await up('imranU');
      await api('imranU', 'post', `/people/profile-requests/${ids.bankReq}/approve`).send({}).expect(403); // no approve key at all
      await up('hrAll');
      await api('hrAll', 'post', `/people/profile-requests/${ids.bankReq}/approve`).send({}).expect(403);
      // The approval key without HR's identity grant (payroll) decides nothing; it still reads approved details elsewhere.
      await up('payApprove');
      await api('payApprove', 'post', `/people/profile-requests/${ids.bankReq}/approve`).send({}).expect(404);
      await up('payrollTn');
      const queue = (await api('payrollTn', 'get', '/people/profile-requests?status=pending').expect(200)).body.rows;
      expect(queue.map((r: { id: string }) => r.id)).toEqual(expect.arrayContaining([ids.bankReq, ids.panReq]));
      expect(JSON.stringify(queue)).not.toContain('123456789012');
      sent.length = 0;
      await api('payrollTn', 'post', `/people/profile-requests/${ids.bankReq}/approve`).send({}).expect(201);
      expect(sent.map((s) => s.to).sort()).toEqual([`imran-${runId}@acc.test`, `imran.home-${runId}@mail.test`].sort());
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/profile-requests/${ids.panReq}/approve`).send({}).expect(201);
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/profile-requests/${ids.aadhaarReq}/approve`).send({}).expect(201);
      // A second salary account replaces the first and waits for the cooling period.
      await up('imranU');
      const second = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'bank_salary', value: { holderName: 'Imran', accountNumber: '999988887777', ifsc: 'SBIN0004321' }, proofDocumentId: await proof(ids.imran, 'bank_proof') }).expect(201)).body.id;
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/profile-requests/${second}/approve`).send({}).expect(201);
      const p = (await api('imranU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body;
      expect(p.identity.bankAccounts).toEqual([expect.objectContaining({ purpose: 'salary', account: '•••• 7777', ifsc: 'SBIN0004321' })]);
      expect(new Date(p.identity.bankAccounts[0].usableFrom).getTime()).toBeGreaterThan(Date.now() + 47 * 3_600_000);
      // PPL-32: my request says when the new account starts being used.
      const mine = (await api('imranU', 'get', '/people/profile-requests').expect(200)).body.rows.find((r: { id: string }) => r.id === second);
      expect(mine.usableFrom).toBe(p.identity.bankAccounts[0].usableFrom);
      // Payroll never approves a change about themselves (Kavya signs in as payrollTn).
      await up('payrollTn');
      const own = (await api('payrollTn', 'post', `/people/employees/${ids.kavya}/profile-requests`).send({ kind: 'uan', value: { uan: '100912345678' }, reason: 'UAN' }).expect(201)).body.id;
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/profile-requests/${own}/approve`).send({}).expect(403);
      await api('payrollTn', 'post', `/people/profile-requests/${own}/cancel`).send({ reason: 'Wrong' }).expect(201);
      // Another company's admin sees nothing.
      await markSteppedUp(tenantPrisma, token.adminB);
      await api('adminB', 'post', `/people/profile-requests/${second}/reject`).send({ reason: 'x' }).expect(403);
    });

    it('YX-EMP-02: a PAN another active employee holds blocks approval until a reason is given', async () => {
      await up('hrAll');
      // HR raises on Kavya's behalf (employee.identity.manage): Imran's PAN.
      const req = (await api('hrAll', 'post', `/people/employees/${ids.kavya}/profile-requests`).send({ kind: 'pan', value: { pan: 'ABCPE1234F' }, reason: 'From the joining form' }).expect(201)).body.id;
      await up('approverA');
      await api('approverA', 'post', `/people/profile-requests/${req}/approve`).send({}).expect(403);
      // Kavya cannot approve her own; TN payroll is Kavya. A second payroll grant for TN goes to the TN HR.
      await up('hrTn');
      const dup = await api('hrTn', 'post', `/people/profile-requests/${req}/approve`).send({}).expect(409);
      expect(dup.body).toMatchObject({ code: 'DUPLICATE_IDENTIFIER', conflicts: [{ employeeId: ids.imran, name: 'Imran' }] });
      await up('hrTn');
      await api('hrTn', 'post', `/people/profile-requests/${req}/approve`).send({ overrideReason: 'Checked: data entry error to be fixed' }).expect(201);
    });

    it('classes by viewer: the person, a manager, HR with Personal access, Payroll with identity access', async () => {
      const self = (await api('imranU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body;
      expect(self.classes).toMatchObject({ internal: true, personal: true, identity: true, aadhaar: false, pay: true });
      expect(self.identity).toMatchObject({ pan: '•••• 234F', aadhaar: '•••• 0248' });
      // Lakshmi manages Imran: Internal yes, Personal and identity never; pay only through her team-salary grant (Q3).
      const mgr = (await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body;
      expect(mgr).toMatchObject({ personal: null, identity: null, classes: { internal: true, personal: false, identity: false, pay: true } });
      const peer = (await api('divyaU', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body;
      expect(peer).toMatchObject({ personal: null, identity: null, classes: { internal: true, personal: false, identity: false, pay: false } });
      const hr = (await api('hrTn', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body;
      expect(hr.personal).toMatchObject({ dateOfBirth: '1990-05-17', personalPhone: '+919845077777' });
      await api('hrBlr', 'get', `/people/employees/${ids.imran}/profile`).expect(404);
      await api('arjunU', 'get', `/people/employees/${ids.imran}/profile`).expect(404);
      await api('adminB', 'get', `/people/employees/${ids.imran}/profile`).expect(404);
    });

    it('full identifiers: step-up, audited for someone else; Aadhaar only with employee.aadhaar.view, even for oneself (YX-SEC-08/09)', async () => {
      await down('payrollTn');
      await api('payrollTn', 'post', `/people/employees/${ids.imran}/identity/reveal`).send({ field: 'pan' }).expect(403); // step-up
      await up('payrollTn');
      expect((await api('payrollTn', 'post', `/people/employees/${ids.imran}/identity/reveal`).send({ field: 'pan' }).expect(201)).body).toEqual({ field: 'pan', value: 'ABCPE1234F' });
      await up('payrollTn');
      expect((await api('payrollTn', 'post', `/people/employees/${ids.imran}/identity/reveal`).send({ field: 'aadhaar' }).expect(201)).body.value).toBe('468135790248');
      await up('imranU');
      expect((await api('imranU', 'post', `/people/employees/${ids.imran}/identity/reveal`).send({ field: 'bank_salary' }).expect(201)).body.value).toBe('999988887777');
      await up('imranU');
      await api('imranU', 'post', `/people/employees/${ids.imran}/identity/reveal`).send({ field: 'aadhaar' }).expect(403);
      await up('hrTn');
      await api('hrTn', 'post', `/people/employees/${ids.arjun}/identity/reveal`).send({ field: 'pan' }).expect(404);
      expect((await auditRows('employee.identity.viewed')).map((a) => [a.actor, a.entityId, a.metadata.field])).toEqual([[users.payrollTn, ids.imran, 'pan']]);
      expect((await auditRows('employee.aadhaar.viewed')).map((a) => [a.actor, a.entityId])).toEqual([[users.payrollTn, ids.imran]]);
    });

    it('PPL-03 record parity: marital status (Personal), passport by approved request, work phone (Internal), activity by key', async () => {
      // Marital status: the person edits it; HR with Personal access reads it; a manager never.
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ maritalStatus: 'married' }).expect(200);
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ maritalStatus: 'complicated' }).expect(400);
      expect((await api('hrTn', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.personal.maritalStatus).toBe('married');
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.personal).toBeNull();
      // The birthday (Internal, as the directory shows it) is on the record for the manager; never the year.
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.birthday).toBe('05-17');
      // Passport: a change with approval, masked on the record, the number only to identity access.
      await up('imranU');
      await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'passport', value: { passport: 'Z4417728' }, reason: 'New passport' }).expect(400);
      const pp = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'passport', value: { passport: 'Z4417728', passportExpiresOn: '2031-02-08' }, proofDocumentId: await proof(ids.imran, 'passport') }).expect(201)).body.id;
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/profile-requests/${pp}/approve`).send({}).expect(201);
      expect((await api('hrTn', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.identity).toMatchObject({ passport: '•••• 7728', passportExpiresOn: '2031-02-08' });
      await up('payrollTn');
      expect((await api('payrollTn', 'post', `/people/employees/${ids.imran}/identity/reveal`).send({ field: 'passport' }).expect(201)).body.value).toBe('Z4417728');
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.identity).toBeNull();
      // Work phone: HR with employee.profile.edit sets it; Internal, so the manager reads it; nobody else writes it.
      await api('hrAll', 'put', `/people/employees/${ids.imran}/work-phone`).send({ workPhone: '044 4012 3142' }).expect(200);
      await api('hrAll', 'put', `/people/employees/${ids.imran}/work-phone`).send({ workPhone: 'call me' }).expect(400);
      await api('lakshmiU', 'put', `/people/employees/${ids.imran}/work-phone`).send({ workPhone: '044 4012 0000' }).expect(403);
      await api('imranU', 'put', `/people/employees/${ids.imran}/work-phone`).send({ workPhone: '044 4012 0000' }).expect(403);
      await api('arjunU', 'put', `/people/employees/${ids.imran}/work-phone`).send({ workPhone: '044 4012 0000' }).expect(404);
      await api('adminB', 'put', `/people/employees/${ids.imran}/work-phone`).send({ workPhone: '044 4012 0000' }).expect(404);
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.work).toMatchObject({ phone: '+914440123142' });
      // T2-F 87 About me: the person writes it (500 at most, no approval); anyone who opens the record reads it; HR clears it with a reason.
      const about = `/people/employees/${ids.imran}/about-me`;
      await api('imranU', 'put', about).send({ aboutMe: 'x'.repeat(501) }).expect(400);
      expect((await api('imranU', 'put', about).send({ aboutMe: '  Quality inspector who bakes on weekends.  ' }).expect(200)).body).toEqual({ aboutMe: 'Quality inspector who bakes on weekends.' });
      await api('imranU', 'put', about).send({ aboutMe: 'y'.repeat(500) }).expect(200);
      await api('imranU', 'put', about).send({ aboutMe: 'Quality inspector who bakes on weekends.' }).expect(200);
      await api('hrAll', 'put', about).send({ aboutMe: 'Written by HR' }).expect(403);
      await api('lakshmiU', 'put', about).send({ aboutMe: 'Written by the manager' }).expect(403);
      await api('adminB', 'put', about).send({ aboutMe: 'Other company' }).expect(404);
      const mgrView = (await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body;
      expect(mgrView.aboutMe).toBe('Quality inspector who bakes on weekends.');
      expect(mgrView.can).toMatchObject({ editAbout: false, clearAbout: false });
      expect((await api('imranU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.can).toMatchObject({ editAbout: true, clearAbout: false });
      expect((await api('hrAll', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.can).toMatchObject({ editAbout: false, clearAbout: true });
      await api('hrAll', 'post', `${about}/clear`).send({ reason: '' }).expect(400);
      await api('lakshmiU', 'post', `${about}/clear`).send({ reason: 'Not suitable' }).expect(403);
      await api('imranU', 'post', `${about}/clear`).send({ reason: 'Not suitable' }).expect(403);
      await api('adminB', 'post', `${about}/clear`).send({ reason: 'Not suitable' }).expect(404);
      expect((await api('hrAll', 'post', `${about}/clear`).send({ reason: 'Has a phone number in it' }).expect(200)).body).toEqual({ aboutMe: null });
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.aboutMe).toBeNull();
      expect((await auditRows('employee.about_me.cleared')).map((a) => a.metadata)).toEqual([{ reason: 'Has a phone number in it' }]);
      expect(JSON.stringify(await auditRows('employee.about_me.updated'))).not.toMatch(/bakes/);
      // Never on exports: one's own data file leaves it out.
      await api('imranU', 'put', about).send({ aboutMe: 'Back again.' }).expect(200);
      // Activity: identity requests only for the person and identity keys; nobody outside the record.
      const mine = (await api('imranU', 'get', `/people/employees/${ids.imran}/activity`).expect(200)).body.entries as { text: string; actor: string | null }[];
      expect(mine.some((e) => e.text === 'Asked to change the passport')).toBe(true);
      expect(mine.some((e) => e.text === 'Approved the passport change')).toBe(true);
      const mgr = (await api('lakshmiU', 'get', `/people/employees/${ids.imran}/activity`).expect(200)).body.entries as { text: string }[];
      expect(mgr.some((e) => /passport|bank|PAN/i.test(e.text))).toBe(false);
      expect(JSON.stringify(mgr)).not.toMatch(/Z4417728|7728/);
      await api('arjunU', 'get', `/people/employees/${ids.imran}/activity`).expect(404);
      await api('adminB', 'get', `/people/employees/${ids.imran}/activity`).expect(404);
    });

    it('PPL-03 family, nominees and emergency contacts: Personal class; HR edits family, the person their contacts; shares total 100', async () => {
      const path = `/people/employees/${ids.imran}`;
      const family = { members: [{ name: 'Shalini K', relation: 'Spouse', dateOfBirth: '1994-11-02', dependant: true }, { name: 'Suman K', relation: 'Mother', dependant: true }], nominations: [{ scheme: 'gratuity', member: 0, sharePercent: 60 }, { scheme: 'gratuity', member: 1, sharePercent: 40 }, { scheme: 'pf', member: 0, sharePercent: 100 }] };
      // Shares per scheme total exactly 100; a nominee is one of the family being saved.
      expect((await api('hrAll', 'put', `${path}/family`).send({ ...family, nominations: [{ scheme: 'gratuity', member: 0, sharePercent: 60 }] }).expect(400)).body.message).toMatch(/Gratuity shares must total 100/);
      await api('hrAll', 'put', `${path}/family`).send({ ...family, nominations: [{ scheme: 'pf', member: 2, sharePercent: 100 }] }).expect(400);
      // HR with employee.profile.edit saves; the person, a manager and HR without the edit key cannot; another company never finds the record.
      const saved = (await api('hrAll', 'put', `${path}/family`).send(family).expect(200)).body;
      expect(saved.nominations.map((n: { scheme: string; name: string; sharePercent: number }) => [n.scheme, n.name, n.sharePercent])).toEqual([['gratuity', 'Shalini K', 60], ['gratuity', 'Suman K', 40], ['pf', 'Shalini K', 100]]);
      await api('imranU', 'put', `${path}/family`).send(family).expect(403);
      await api('lakshmiU', 'put', `${path}/family`).send(family).expect(403);
      await api('hrTn', 'put', `${path}/family`).send(family).expect(403);
      await api('adminB', 'put', `${path}/family`).send(family).expect(404);
      // A rename keeps the member (and its nominations); an unchanged nomination set is not re-reviewed.
      const members = saved.members.map((m: { id: string; name: string; relation: string; dependant: boolean }) => ({ id: m.id, name: m.name, relation: m.relation, dependant: m.dependant }));
      members[1].name = 'Suman Kulkarni';
      const again = (await api('hrAll', 'put', `${path}/family`).send({ members, nominations: family.nominations }).expect(200)).body;
      expect(again.nominations[1].name).toBe('Suman Kulkarni');
      expect(again.nominationsReviewedAt).toBe(saved.nominationsReviewedAt);
      // Emergency contacts: the person edits their own (phone validated); a manager cannot.
      await api('imranU', 'put', `${path}/emergency-contacts`).send({ contacts: [{ name: 'Shalini K', relation: 'Spouse', phone: 'call me' }] }).expect(400);
      expect((await api('imranU', 'put', `${path}/emergency-contacts`).send({ contacts: [{ name: 'Shalini K', relation: 'Spouse', phone: '98450 22872' }] }).expect(200)).body).toEqual([{ name: 'Shalini K', relation: 'Spouse', phone: '+919845022872' }]);
      await api('lakshmiU', 'put', `${path}/emergency-contacts`).send({ contacts: [] }).expect(403);
      await api('adminB', 'put', `${path}/emergency-contacts`).send({ contacts: [] }).expect(404);
      // Reading: the person and HR with Personal access; never a manager; the person may not edit the family.
      const own = (await api('imranU', 'get', `${path}/profile`).expect(200)).body;
      expect(own.family.contacts).toHaveLength(1);
      expect(own.can.editFamily).toBe(false);
      expect((await api('hrTn', 'get', `${path}/profile`).expect(200)).body.family.members).toHaveLength(2);
      const mgr = (await api('lakshmiU', 'get', `${path}/profile`).expect(200)).body;
      expect(mgr.family).toBeNull();
      expect(JSON.stringify(mgr)).not.toMatch(/Shalini|9845022872/);
      // Audited without values.
      const rows = [...(await auditRows('employee.family.updated')), ...(await auditRows('employee.emergency_contacts.updated'))];
      expect(rows.map((a) => a.metadata)).toEqual([{ members: 2, removed: 0, nominationsChanged: true, by: 'hr' }, { members: 2, removed: 0, nominationsChanged: false, by: 'hr' }, { count: 1, by: 'self' }]);
      expect(JSON.stringify(rows)).not.toMatch(/Shalini|9845022872/);
      // Job tab (Internal): what is in force on the day, for the manager too; nothing set yet reads null.
      const job = (await api('lakshmiU', 'get', `${path}/as-of`).expect(200)).body.job;
      expect(Object.keys(job).sort()).toEqual(['holidayCalendar', 'noticePeriod', 'probationEndsOn', 'shiftPattern']);
      expect(job.holidayCalendar).toBeNull();
      // Time tab: the month's attendance in the muster's scope (the person, their manager); HR without attendance.view and another company never.
      const month = today.slice(0, 7);
      expect((await api('imranU', 'get', `/time/people/${ids.imran}/attendance?month=${month}`).expect(200)).body).toMatchObject({ month, present: 0, late: [], missing: [] });
      await api('lakshmiU', 'get', `/time/people/${ids.imran}/attendance?month=${month}`).expect(200);
      await api('arjunU', 'get', `/time/people/${ids.imran}/attendance?month=${month}`).expect(404);
      await api('adminB', 'get', `/time/people/${ids.imran}/attendance?month=${month}`).expect(404);
    });

    it('pay: only with a salary grant reaching the person, audited; a department head with team salary sees their subtree (Q3)', async () => {
      const tn = (await api('payrollTn', 'get', `/people/employees/${ids.imran}/history?pay=true`).expect(200)).body;
      expect(tn.compensation.map((r: { annualCtc: string }) => r.annualCtc)).toEqual(['610000.00']);
      await api('payrollTn', 'get', `/people/employees/${ids.arjun}/history?pay=true`).expect(404);
      const lak = (await api('lakshmiU', 'get', `/people/employees/${ids.arjun}/as-of?pay=true`).expect(200)).body;
      expect(lak.compensation).toMatchObject({ annualCtc: '540000.00' });
      const audits = await auditRows('employee.pay.viewed');
      expect(audits.map((a) => [a.actor, a.entityId])).toEqual(expect.arrayContaining([[users.payrollTn, ids.imran], [users.lakshmiU, ids.arjun]]));
    });

    it('who accessed my data: the person sees the views of their Confidential / Special data; the company can hide the list', async () => {
      const log = (await api('imranU', 'get', '/people/me/access-log').expect(200)).body;
      expect(log.enabled).toBe(true);
      expect(log.entries.map((e: { what: string; who: string }) => [e.what, e.who])).toEqual(expect.arrayContaining([['PAN', 'payrollTn'], ['Aadhaar', 'payrollTn'], ['Pay', 'payrollTn']]));
      expect(log.entries.some((e: { who: string }) => e.who === 'imranU')).toBe(false);
      // PPL-33: each look says where it happened; the page names the company.
      expect(log.company).toEqual(expect.any(String));
      expect(log.entries.find((e: { what: string }) => e.what === 'PAN')).toMatchObject({ context: 'Shown in full on your record' });
      expect(log.entries.find((e: { what: string }) => e.what === 'Pay')).toMatchObject({ context: expect.any(String), role: 'Analyst' });
      // My data as a file: JSON or PDF, identifiers masked as on the record, recorded; only one's own.
      const json = await api('imranU', 'get', '/people/me/data').expect(200);
      expect(json.headers['content-disposition']).toContain('my-data.json');
      expect(json.body).toMatchObject({ company: log.company, name: expect.any(String), personal: expect.any(Object), identity: expect.any(Object), viewedBy: expect.any(Array), documents: expect.any(Array) });
      expect(json.text).not.toContain('ABCPE1234F');
      expect(json.text).not.toContain('Back again.'); // T2-F 87: About me is never on exports
      const pdf = await api('imranU', 'get', '/people/me/data?format=pdf').buffer(true).parse((res, cb) => {
        const parts: Buffer[] = [];
        res.on('data', (c: Buffer) => parts.push(c));
        res.on('end', () => cb(null, Buffer.concat(parts)));
      }).expect(200);
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      await api('imranU', 'get', '/people/me/data?format=doc').expect(400);
      expect((await auditRows('employee.data.exported')).length).toBe(2);
      await api('outsider', 'get', '/people/me/data').expect(404);
      await up('adminA');
      await api('adminA', 'put', '/org/settings').send({ key: 'privacy.who_accessed', scopeType: 'tenant', value: 'off' }).expect(200);
      expect((await api('imranU', 'get', '/people/me/access-log').expect(200)).body).toEqual({ enabled: false, company: log.company, retention: { internal: 8, personal: 3, confidential: 8, special: 1 }, entries: [] });
      await api('outsider', 'get', '/people/me/access-log').expect(404);
    });

    it('nobody without pay access sees any amount: records, lists, search, chart, changes, batches, profiles, audit views and exports (R1)', async () => {
      const raise = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.imran, changeType: 'salary_revision', effectiveDate: addDays(today, 30), payload: { compensation: { annualCtc: '640000' } }, reason: 'Raise' }).expect(201)).body;
      expect(raise.payload.compensation).toEqual({ annualCtc: '640000' });
      CTC.push('640000');
      // Everyone here lacks a salary grant reaching Arjun and Imran (hrTn and Payroll hold TN pay; Lakshmi her team's).
      for (const who of ['hrBlr', 'hrOps', 'divyaU', 'imranU', 'adminA', 'outsider'] as Who[]) {
        const gets = ['/people/directory?q=a', '/people/employees', '/people/org-chart', '/people/team', '/people/change-batches', '/people/profile-requests'];
        if (who !== 'imranU') gets.push(`/people/employees/${ids.arjun}/history?pay=true`, `/people/employees/${ids.arjun}/as-of?pay=true`);
        if (who !== 'divyaU' && who !== 'imranU') gets.push('/people/changes', `/people/changes/${raise.id}`);
        for (const path of gets) {
          const res = await api(who, 'get', path);
          if (res.status === 200) noPay(res.body);
        }
      }
      for (const path of ['/audit-logs?limit=200', '/audit-logs/export']) {
        const res = await api('adminA', 'get', path).expect(200);
        noPay(res.text);
      }
      const p = (await api('hrBlr', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body;
      noPay(p);
      expect(p.classes).toMatchObject({ personal: true, identity: false, pay: false });
    });
  });

  // =====================================================================================================
  // Independent review of step 2: each attack, reproduced, now fails safely.
  describe('review hardening: every reported attack now fails safely', () => {
    const role = async (key: string, keys: string[]) => {
      roles[key] = (await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${key} ${runId}`, permissionsJson: JSON.stringify(keys) } }))).id;
    };
    const codeOf = async (employeeId: string) => (await tenantPrisma.forTenant(asA(), (tx) => tx.employment.findFirstOrThrow({ where: { organizationId: org.A.id, employeeId } }))).employeeCode;

    it('a base-role override cannot hand out pay, Aadhaar or identity keys; a row stored earlier confers nothing (P02 §4.6, R1)', async () => {
      await up('adminA');
      const res = await api('adminA', 'put', '/organizations/role-permissions/panel').send({ permissions: ['org:view', 'employee.profile.view', 'employee.salary.view', 'employee.aadhaar.view', 'employee.identity.view'] }).expect(400);
      expect(res.body.message).toMatch(/Roles & access/);
      expect((await api('adminA', 'get', '/organizations/role-permissions').expect(200)).body.assignablePermissions.map((p: { key: string }) => p.key)).not.toContain('employee.salary.view');
      // An override written before the refusal existed is ignored by the one resolver every guard uses.
      await tenantPrisma.forTenant(asA(), (tx) => tx.orgRolePermission.create({ data: { organizationId: org.A.id, role: 'panel', permissionsJson: JSON.stringify(['org:view', 'results:view', 'interview:view_assigned', 'employee.profile.view', 'employee.salary.view', 'employee.aadhaar.view']) } }));
      try {
        expect((await api('outsider', 'get', '/rbac/me/permissions?keys=org:view,employee.profile.view,employee.salary.view,employee.aadhaar.view').expect(200)).body).toEqual(['org:view']);
        await api('outsider', 'get', `/people/employees/${ids.arjun}/as-of?pay=true`).expect(404);
      } finally {
        await tenantPrisma.forTenant(asA(), (tx) => tx.orgRolePermission.deleteMany({ where: { organizationId: org.A.id, role: 'panel' } }));
      }
    });

    it('scoped HR cannot rewrite the present of someone who left its scope with a past-dated change, nor approve one (P02 §4.3, P06 fold)', async () => {
      const moved = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.arjun, changeType: 'transfer', effectiveDate: addDays(today, -5), payload: { assignment: { locationId: ids.mys } }, reason: 'Moved to Mysuru' }).expect(201)).body;
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${moved.id}/approve`).send({ confirmRebase: true }).expect(201);
      // The Bengaluru HR also gets retro and approval rights, for Bengaluru.
      await role('blrDesk', ['employee.profile.view', 'employee.change.manage', 'employee.change.approve', 'employee.change.retro']);
      await grant(201, 'hrBlr', 'blrDesk', 'location', ids.blr);
      const body = (employeeId: string, date: string) => ({ employeeId, changeType: 'redesignation', effectiveDate: date, payload: { assignment: { designationId: ids.lead } }, reason: 'Back-dated title' });
      // Arjun was in Bengaluru 30 days ago, but the change would carry into today, in Mysuru: as if unknown.
      await api('hrBlr', 'post', '/people/changes').send(body(ids.arjun, addDays(today, -30))).expect(404);
      await api('hrBlr', 'post', '/people/changes/preview').send(body(ids.arjun, addDays(today, -30))).expect(404);
      // Someone still in Bengaluru: allowed.
      const ok = (await api('hrBlr', 'post', '/people/changes').send(body(ids.divya, addDays(today, -30))).expect(201)).body;
      await api('hrBlr', 'post', `/people/changes/${ok.id}/cancel`).send({ reason: 'Test only' }).expect(201);
      // The approval side: the same date check is not enough to approve someone HR no longer reaches.
      const raised = (await api('hrAll', 'post', '/people/changes').send(body(ids.arjun, addDays(today, -30))).expect(201)).body;
      await up('hrBlr');
      await api('hrBlr', 'post', `/people/changes/${raised.id}/approve`).send({ confirmRebase: true }).expect(404);
      await api('hrAll', 'post', `/people/changes/${raised.id}/cancel`).send({ reason: 'Test only' }).expect(201);
    });

    it('a hire never applies pay or a past joining date on one person’s word (YX-SEC-11, YX-HIS-12)', async () => {
      // No employee.change.retro: a past joining date is refused.
      await up('hrTn');
      const hire = (extra: Record<string, unknown>) => ({ legalEntityId: ids.tn, status: 'confirmed', reason: 'Joined', givenName: `Hire ${randomUUID().slice(0, 4)}`, joinedOn: today, assignment: { locationId: ids.hsr, departmentId: ids.prod, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId: null }, ...extra });
      await api('hrTn', 'post', '/people/employees').send(hire({ joinedOn: addDays(today, -3) })).expect(403);
      // Pay with a hire waits for someone else: the hirer cannot approve it, and nothing is paid until then.
      const created = (await api('hrAll', 'post', '/people/employees').send(hire({ compensation: { currency: 'INR', annualCtc: '480000' } })).expect(201)).body;
      CTC.push('480000');
      expect((await api('hrAll', 'get', `/people/changes/${created.payChangeId}`).expect(200)).body).toMatchObject({ status: 'pending', changeType: 'salary_revision', requestedBy: users.hrAll });
      expect((await api('hrAll', 'get', `/people/employees/${created.id}/as-of?pay=true`).expect(200)).body.compensation).toBeNull();
      await up('hrAll');
      await api('hrAll', 'post', `/people/changes/${created.payChangeId}/approve`).send({}).expect(403);
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${created.payChangeId}/approve`).send({}).expect(201);
      expect((await api('hrAll', 'get', `/people/employees/${created.id}/as-of?pay=true`).expect(200)).body.compensation).toMatchObject({ annualCtc: '480000.00' });
    });

    it('a department head is named only by an access admin, never oneself, and sees the department only from that day (YX-SEC-04/06)', async () => {
      await role('settingsAll', ['org.structure.view', 'org.settings.manage']);
      const g = (await grant(201, 'hrOps', 'settingsAll', 'tenant')).body;
      await api('hrOps', 'put', `/org/masters/departments/${ids.ops}`).send({ name: 'OPS', code: 'OPS', headEmployeeId: ids.divya }).expect(403);
      // The structure itself still changes with the settings grant alone.
      await api('hrOps', 'put', `/org/masters/departments/${ids.ops}`).send({ name: 'Operations', code: 'OPS' }).expect(200);
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'Test over' }).expect(201);
      // An access admin with an employee record cannot name themselves.
      const own = (await api('hrAll', 'post', '/people/employees').send({ legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', givenName: 'Admin Two', joinedOn: today, userId: users.admin2A, workEmail: email('admin2A'), assignment: { locationId: ids.blr, departmentId: ids.ppl, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201)).body.id;
      await api('admin2A', 'put', `/org/masters/departments/${ids.ppl}`).send({ name: 'PPL', code: 'PPL', headEmployeeId: own }).expect(403);
      const head = (await auditRows('access.implicit_grant.changed')).find((a) => a.entityId === ids.qa)!;
      expect(head).toMatchObject({ actor: users.adminA, metadata: { grant: 'department_head', from: null, to: ids.imran } });
      // Imran became head of QA today: nothing of the department from before.
      await api('imranU', 'get', `/people/employees/${ids.meera}/as-of?date=${addDays(today, -1)}`).expect(404);
      const h = (await api('imranU', 'get', `/people/employees/${ids.meera}/history`).expect(200)).body;
      expect(h.assignment.every((r: { validTo: string | null }) => r.validTo === null || r.validTo >= today)).toBe(true);
      expect(h.changes.every((c: { effectiveDate: string }) => c.effectiveDate >= today)).toBe(true);
    });

    it('the person’s phone is Personal: not for employee.profile.view alone (YX-SEC-07)', async () => {
      const lakshmi = await tenantPrisma.forTenant(asA(), (tx) => tx.employee.findFirstOrThrow({ where: { id: ids.lakshmi } }));
      await tenantPrisma.forTenant(asA(), (tx) => tx.person.update({ where: { id: lakshmi.personId }, data: { primaryPhone: '+919845011111' } }));
      const auditor = (await api('approverA', 'get', `/people/employees/${ids.lakshmi}/person`).expect(200)).body;
      expect(auditor).toMatchObject({ primaryPhone: null, primaryEmail: `lakshmi-${runId}@acc.test` });
      expect((await api('hrBlr', 'get', `/people/employees/${ids.lakshmi}/person`).expect(200)).body.primaryPhone).toBe('+919845011111');
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.lakshmi}/person`).expect(200)).body.primaryPhone).toBe('+919845011111');
    });

    it('pay in change lists follows the salary grant on each change’s date, and every view is recorded (R1, YX-SEC-09)', async () => {
      await role('blrSalary', ['employee.salary.view']);
      await approveGrant((await grant(201, 'hrOps', 'blrSalary', 'location', ids.blr)).body.id);
      // Meera has been in Bengaluru for 20 days; her hire pay (from when she was in Mysuru) stays hidden.
      const raise = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.meera, changeType: 'salary_revision', effectiveDate: addDays(today, 5), payload: { compensation: { annualCtc: '455000' } }, reason: 'Raise' }).expect(201)).body;
      const list = (await api('hrOps', 'get', `/people/changes?employeeId=${ids.meera}`).expect(200)).body as { id: string; effectiveDate: string; changeType: string; payload: { compensation?: { annualCtc: string } } }[];
      expect(list.find((c) => c.id === raise.id)!.payload.compensation).toEqual({ annualCtc: '455000' });
      const hirePay = list.find((c) => c.changeType === 'salary_revision' && c.effectiveDate === joinOld)!;
      expect(hirePay.payload.compensation).toBeUndefined();
      expect((await auditRows('employee.pay.viewed')).filter((a) => a.actor === users.hrOps).map((a) => [a.entityId, a.metadata.what])).toEqual([[ids.meera, 'change']]);
      await api('hrAll', 'post', `/people/changes/${raise.id}/cancel`).send({ reason: 'Test only' }).expect(201);
    });

    it('an impact preview shows a scoped viewer nothing dated outside its periods (P02 §4.3)', async () => {
      // Meera is to move back to Mysuru in 40 days; a correction dated inside Bengaluru's period rebases that move.
      const back = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.meera, changeType: 'transfer', effectiveDate: addDays(today, 40), payload: { assignment: { locationId: ids.mys } }, reason: 'Back to Mysuru' }).expect(201)).body;
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${back.id}/approve`).send({ confirmRebase: true }).expect(201);
      const fix = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.meera, changeType: 'redesignation', effectiveDate: addDays(today, -10), payload: { assignment: { designationId: ids.lead } }, reason: 'Title fix' }).expect(201)).body;
      const all = (await api('hrAll', 'get', `/people/changes/${fix.id}/preview`).expect(200)).body;
      expect(all.rebased.map((r: { changeId: string }) => r.changeId)).toContain(back.id);
      const scoped = (await api('hrBlr', 'get', `/people/changes/${fix.id}/preview`).expect(200)).body;
      expect(scoped.facts).toEqual(all.facts);
      expect(scoped.rebased).toEqual([]);
      // And the scoped HR could not have raised it: Meera leaves Bengaluru, so it is not theirs to shape.
      await api('hrBlr', 'post', '/people/changes/preview').send({ employeeId: ids.meera, changeType: 'redesignation', effectiveDate: addDays(today, -10), payload: { assignment: { designationId: ids.lead } }, reason: 'Title fix' }).expect(404);
      await api('hrAll', 'post', `/people/changes/${fix.id}/cancel`).send({ reason: 'Test only' }).expect(201);
    });

    it('a bulk file cannot look up employee codes outside the uploader’s scope (YX-SEC-05)', async () => {
      // A code no one in the uploader's entity shares, so only an out-of-scope lookup could resolve it.
      await api('hrAll', 'put', `/people/employees/${ids.arjun}/code`).send({ employeeCode: 'KF-0042', reason: 'Match the payroll series' }).expect(200);
      ids.arjunCode = 'KF-0042';
      const csv = `employee_code,legal_entity,change_type,effective_date,reason,manager
${ids.imranCode},KFPL-TN,manager_change,${addDays(today, 20)},New manager,${ids.arjunCode}
`;
      const dry = (await api('hrTn', 'post', '/people/change-batches').send({ csv, reason: 'Probe', dryRun: true }).expect(201)).body;
      expect(dry.rows).toEqual([expect.objectContaining({ ok: false, error: `No current employee you manage has the code ${ids.arjunCode}.` })]);
      expect(JSON.stringify(dry)).not.toContain('Arjun');
    });

    it('nobody rejects a change about themselves, and only an approver undoes an approved one; whoever approved it is told (YX-SEC-11, Q7)', async () => {
      await role('approverAll', ['employee.profile.view', 'employee.change.approve']);
      await grant(201, 'lakshmiU', 'approverAll', 'tenant');
      const own = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.lakshmi, changeType: 'redesignation', effectiveDate: addDays(today, 15), payload: { assignment: { designationId: ids.lead } }, reason: 'Title' }).expect(201)).body;
      await api('lakshmiU', 'post', `/people/changes/${own.id}/reject`).send({ reason: 'No thanks' }).expect(403);
      const csv = `employee_code,legal_entity,change_type,effective_date,reason,designation
${await codeOf(ids.lakshmi)},KFPL,redesignation,${addDays(today, 16)},Title,AN
`;
      const b = (await api('hrAll', 'post', '/people/change-batches').send({ csv, reason: 'Titles' }).expect(201)).body.batch;
      await api('lakshmiU', 'post', `/people/change-batches/${b.id}/reject`).send({ reason: 'No thanks' }).expect(403);
      await api('hrAll', 'post', `/people/change-batches/${b.id}/cancel`).send({ reason: 'Test only' }).expect(201);
      await api('hrAll', 'post', `/people/changes/${own.id}/cancel`).send({ reason: 'Test only' }).expect(201);
      // An approved change for Divya: the OPS desk may raise changes for her but not approve them, so it cannot undo one.
      const sched = (await api('hrAll', 'post', '/people/changes').send({ employeeId: ids.divya, changeType: 'redesignation', effectiveDate: addDays(today, 15), payload: { assignment: { designationId: ids.lead } }, reason: 'Title' }).expect(201)).body;
      await up('approverA');
      await api('approverA', 'post', `/people/changes/${sched.id}/approve`).send({ confirmRebase: true }).expect(201);
      await api('hrOps', 'post', `/people/changes/${sched.id}/cancel`).send({ reason: 'Undo' }).expect(403);
      await api('hrAll', 'post', `/people/changes/${sched.id}/cancel`).send({ reason: 'Postponed', confirmRebase: true }).expect(201);
      // The approvers' bell also has the "waiting for your approval" notices from when it was raised (since 28 Oct 2026).
      const bell = await tenantPrisma.forTenant(SUPER, (tx) => tx.userNotification.findMany({ where: { organizationId: org.A.id, entityId: sched.id, type: { not: 'employee.change.approval_needed' } } }));
      expect(bell.map((n) => [n.recipientUserId, n.type])).toEqual([[users.approverA, 'employee.change.cancelled']]);
    });

    it('the record as recorded before a correction is for company-wide HR and the person only (YX-SEC-06)', async () => {
      const at = new Date().toISOString();
      await api('hrBlr', 'get', `/people/employees/${ids.lakshmi}/as-of?recordedAt=${encodeURIComponent(at)}`).expect(403);
      await api('divyaU', 'get', `/people/employees/${ids.arjun}/as-of?recordedAt=${encodeURIComponent(at)}`).expect(403);
      await api('hrAll', 'get', `/people/employees/${ids.lakshmi}/as-of?recordedAt=${encodeURIComponent(at)}`).expect(200);
      await api('lakshmiU', 'get', `/people/employees/${ids.lakshmi}/as-of?recordedAt=${encodeURIComponent(at)}`).expect(200);
    });

    it('a new personal email tells the old one, and a bank notice goes to the contact on file when it was raised (YX-SEC-13)', async () => {
      sent.length = 0;
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ personalEmail: `imran.new-${runId}@mail.test` }).expect(200);
      expect(sent.map((s) => s.to).sort()).toEqual([`imran-${runId}@acc.test`, `imran.home-${runId}@mail.test`].sort());
      await up('imranU');
      const req = (await api('imranU', 'post', `/people/employees/${ids.imran}/profile-requests`).send({ kind: 'bank_reimbursement', value: { holderName: 'Imran', accountNumber: '555566667777', ifsc: 'ICIC0001111' }, proofDocumentId: await proof(ids.imran, 'bank_proof') }).expect(201)).body.id;
      // Someone holding the session swaps the personal email before approval.
      await api('imranU', 'put', `/people/employees/${ids.imran}/personal`).send({ personalEmail: `attacker-${runId}@evil.test` }).expect(200);
      sent.length = 0;
      await up('payrollTn');
      await api('payrollTn', 'post', `/people/profile-requests/${req}/approve`).send({}).expect(201);
      expect(sent.map((s) => s.to)).toEqual(expect.arrayContaining([`imran.new-${runId}@mail.test`, `imran-${runId}@acc.test`]));
    });

    it('settings that loosen approval or retro controls need access.role.manage and are recorded as control changes (YX-SEC-02)', async () => {
      const g = (await grant(201, 'hrOps', 'settingsAll', 'tenant')).body;
      await api('hrOps', 'put', '/org/settings').send({ key: 'probation.auto_confirm_after_days', scopeType: 'tenant', value: '0' }).expect(403);
      await api('hrOps', 'put', '/org/settings').send({ key: 'employee_change.retro_limit', scopeType: 'tenant', value: 'previous_fy' }).expect(403);
      await api('orgTn', 'put', '/org/settings').send({ key: 'probation.auto_confirm_after_days', scopeType: 'legal_entity', scopeId: ids.tn, value: '0' }).expect(403);
      await up('adminA');
      const set = (await api('adminA', 'put', '/org/settings').send({ key: 'employee_change.retro_limit', scopeType: 'tenant', value: 'previous_fy' }).expect(200)).body;
      expect((await auditRows('org.setting.changed')).find((a) => a.entityId === set.id)!.metadata).toMatchObject({ key: 'employee_change.retro_limit', control: true });
      await api('adminA', 'delete', `/org/settings/${set.id}`).expect(204);
      await up('adminA');
      await api('adminA', 'post', `/access/grants/${g.id}/revoke`).send({ reason: 'Test over' }).expect(201);
    });

    // Answer 3227 (D-082): HR sets a field worker's mobile for sign-in; it waits until the person confirms its code.
    it('HR sets a mobile for sign-in; it signs in only after the person confirms the code (answer 3227)', async () => {
      const seed = Number.parseInt(runId.slice(0, 6), 16) % 900_000;
      const num = (n: number) => `+9197${String(seed + n * 1000).padStart(8, '0')}`;
      const codeTo = async (to: string) => {
        for (let i = 0; i < 50; i++) {
          const m = [...devSmsSink.sent].reverse().find((x) => x.to === to);
          if (m) return m.text.slice(0, 6);
          await new Promise((r) => setTimeout(r, 100));
        }
        throw new Error(`no text to ${to}`);
      };
      const set = (who: Who, mobileNumber: string) => api(who, 'post', `/people/employees/${ids.imran}/sign-in-mobile`).send({ mobileNumber });
      const imranUser = () => tenantPrisma.forTenant(SUPER, (tx) => tx.user.findUniqueOrThrow({ where: { id: users.imranU }, select: { mobileNumber: true, mobileVerifiedAt: true, pendingMobileNumber: true } }));
      await tenantPrisma.forTenant(SUPER, (tx) => tx.tenantSecurityPolicy.upsert({ where: { organizationId: org.A.id }, create: { organizationId: org.A.id, otpSignInChannels: ['sms'] }, update: { otpSignInChannels: ['sms'] } }));
      invalidateTenantSecurityPolicy(org.A.id);
      const smsSignIn = async (identifier: string) => {
        // Each check starts clean: the resend cooldown for this sign-in would otherwise refuse the second start (429).
        const id = createHash('sha256').update(`signin ${org.A.slug} ${identifier}`).digest('hex');
        const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
        await redis.del(`auth:otp:cool:${id}`, `auth:otp:sends:${id}`);
        redis.disconnect();
        const before = devSmsSink.sent.length;
        await request(server()).post('/api/v1/auth/otp/start').send({ organizationSlug: org.A.slug, identifier, channel: 'sms' }).expect(200);
        await new Promise((r) => setTimeout(r, 500));
        return devSmsSink.sent.slice(before).some((m) => m.to === identifier);
      };

      // Negative: no permission (403), another company (404), a bad number (400), a number confirmed by someone else here (409).
      await set('lakshmiU', num(1)).expect(403);
      await set('adminB', num(1)).expect(404);
      await set('hrAll', 'call me').expect(400);
      await tenantPrisma.forTenant(SUPER, (tx) => tx.user.update({ where: { id: users.divyaU }, data: { mobileNumber: num(2), mobileVerifiedAt: new Date() } }));
      expect((await set('hrAll', num(2)).expect(409)).body.message).toMatch(/already confirmed for sign-in by another person/);

      // Positive: HR sets it; it waits, a code goes to it, it is audited (masked) and the person is told.
      sent.length = 0;
      expect((await set('hrAll', num(1)).expect(200)).body).toMatchObject({ pendingMobileNumber: num(1) });
      const first = await codeTo(num(1));
      expect(await imranUser()).toMatchObject({ mobileNumber: null, mobileVerifiedAt: null, pendingMobileNumber: num(1) });
      const [row] = (await auditRows('user.mobile_set_for_sign_in')).slice(-1);
      expect(row).toMatchObject({ actor: users.hrAll, entityId: users.imranU });
      expect(JSON.stringify(row!.metadata)).not.toContain(num(1));
      await new Promise((r) => setTimeout(r, 300));
      expect(sent.some((m) => m.to === `imran-${runId}@acc.test` && /mobile number was added/.test(m.subject))).toBe(true);
      // HR sees it waiting; the manager does not see it at all.
      expect((await api('hrAll', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.signInMobile).toMatchObject({ confirmed: null, pending: num(1) });
      expect((await api('lakshmiU', 'get', `/people/employees/${ids.imran}/profile`).expect(200)).body.signInMobile).toBeNull();
      // Rate-limited: HR cannot text it again at once, nor can the person.
      await set('hrAll', num(1)).expect(429);
      await api('imranU', 'post', '/auth/otp/mobile/pending/resend').send({}).expect(429);

      // Negative: the waiting number does not sign in (nothing is texted, exactly like an unknown number).
      expect(await smsSignIn(num(1))).toBe(false);
      // Negative: a wrong code does not confirm; someone else cannot confirm it for the person.
      await api('imranU', 'post', '/auth/otp/mobile/pending/verify').send({ code: first === '000000' ? '111111' : '000000' }).expect(400);
      await api('arjunU', 'post', '/auth/otp/mobile/pending/verify').send({ code: first }).expect(404);
      // Positive: the person confirms with the code; it becomes the sign-in number and signs in by text.
      expect((await api('imranU', 'post', '/auth/otp/mobile/pending/verify').send({ code: first }).expect(200)).body).toEqual({ mobileNumber: num(1) });
      expect(await imranUser()).toMatchObject({ mobileNumber: num(1), pendingMobileNumber: null });
      expect((await imranUser()).mobileVerifiedAt).not.toBeNull();
      expect(await smsSignIn(num(1))).toBe(true);
      // Setting the same confirmed number again is refused.
      await set('hrAll', num(1)).expect(400);
    });

    it('the org chart on a past date: everyone who may open the chart (founder 20 Oct 2026), only their scope (YX-SEC-05)', async () => {
      await api('hrTn', 'get', `/people/org-chart?asOf=${addDays(today, -30)}`).expect(200);
      await api('hrTn', 'get', '/people/org-chart').expect(200);
      await api('hrAll', 'get', `/people/org-chart?asOf=${addDays(today, -30)}`).expect(200);
    });
  });
});
