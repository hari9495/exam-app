import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// 2994 My exit and 2995 Team member against the real database (forced RLS, the app role):
//  2994  the leaver reads their own exit read only: status and last day, clearance items (never the owner's notes or a
//        recovery amount) and the assets to return; another person reads only their own (none); another company none.
//  2995  a manager's summary of one report (direct or indirect): role, team, today, balances, open leave and attendance
//        requests, never pay or personal fields; a peer, the person themselves, an admin outside the line and another
//        company get "not found".

jest.setTimeout(300_000);

describe('2994 My exit and 2995 Team member', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'mgr' | 'lead' | 'emp' | 'peer' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const want = (status: number) => (r: request.Response) => {
    if (r.status !== status) throw new Error(`${r.status}: ${JSON.stringify(r.body)}`);
  };
  // India time (UTC+5:30), so the tests hold whatever the calendar says.
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const day = (s: string) => new Date(`${s}T00:00:00Z`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);

    planId = (await prisma.plan.create({ data: { name: `xts-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `XTS Org ${k}`, slug: `xts-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['admin', 'mgr', 'lead', 'emp', 'peer', 'adminB'] as Who[]) {
      const k = who === 'adminB' ? 'B' : 'A';
      const role = who.startsWith('admin') ? 'org_admin' : 'panel';
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@xts-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@xts-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'XTS Tech', shortName: `XTS-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Chennai', code: 'CHN', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Delivery', code: 'DEL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Engineer', code: 'ENG' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      ids.cl = (await tx.leaveType.create({ data: { ...o, code: 'CL', name: 'Casual leave', kind: 'casual' } })).id;
    });
    const hire = async (who: Who, manager: string | null) =>
      (
        await api('admin', 'post', '/people/employees')
          .send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Tier 3 tests', givenName: who, familyName: run, joinedOn: addDays(today, -400), userId: users[who], workEmail: `${who}@xts-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } })
          .expect(want(201))
      ).body.id as string;
    ids.mgr = await hire('mgr', null);
    ids.lead = await hire('lead', ids.mgr);
    ids.emp = await hire('emp', ids.lead);
    ids.peer = await hire('peer', ids.lead);
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const e = await tx.employee.findUniqueOrThrow({ where: { id: ids.emp } });
      const m = await tx.employment.findFirstOrThrow({ where: { employeeId: ids.emp } });
      // emp resigned and was accepted: last day in 30 days; two clearance items and a laptop with them.
      const k = await tx.exitCase.create({ data: { ...o, employmentId: m.id, employeeId: ids.emp, personId: e.personId!, exitType: 'resignation', initiatedBy: 'employee', reasonCode: 'career', reasonText: 'A new role', submittedOn: day(today), noticePeriod: '30d', standardLwd: day(addDays(today, 30)), approvedLwd: day(addDays(today, 30)), acceptedAt: new Date(), status: 'accepted' } });
      await tx.clearanceItem.create({ data: { ...o, exitCaseId: k.id, department: 'it', title: 'Return the laptop', ownerUserId: users.admin, status: 'cleared', signedOffBy: users.admin, signedOffAt: new Date(`${today}T05:00:00Z`) } });
      await tx.clearanceItem.create({ data: { ...o, exitCaseId: k.id, department: 'finance', title: 'Settle the travel advance', ownerUserId: users.admin, status: 'open', note: 'Internal: check the Goa trip', recoveryAmount: 12500, recoveryReason: 'Advance not settled' } });
      const asset = await tx.asset.create({ data: { ...o, category: 'Laptop', name: 'MacBook Air 13', tag: `KF-LT-${run}`, status: 'assigned' } });
      await tx.assetAssignment.create({ data: { ...o, assetId: asset.id, personId: e.personId!, issuedOn: day(addDays(today, -300)), issueCondition: 'Good' } });
      // A leave request waiting, for the team summary.
      await tx.leaveRequest.create({ data: { ...o, employeeId: ids.emp, leaveTypeId: ids.cl, fromOn: day(addDays(today, 10)), toOn: day(addDays(today, 11)), days: 2, status: 'pending' } });
    });
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  // ------------------------------------------------------------------------------------------ 2994

  it('2994: the leaver reads their exit: status, last day, clearance (no notes or amounts) and the laptop to return', async () => {
    const r = (await api('emp', 'get', '/lifecycle/me/exit').expect(200)).body;
    expect(r.exit).toMatchObject({ status: 'accepted', submittedOn: today, lastDay: addDays(today, 30), interview: null });
    expect(r.exit.clearance).toEqual([
      { id: expect.any(String), department: 'finance', title: 'Settle the travel advance', status: 'open', doneOn: null },
      { id: expect.any(String), department: 'it', title: 'Return the laptop', status: 'cleared', doneOn: today },
    ]);
    expect(r.exit.assets).toEqual([{ id: expect.any(String), name: 'MacBook Air 13', tag: `KF-LT-${run}`, category: 'Laptop' }]);
    expect(JSON.stringify(r)).not.toMatch(/Goa|12500|Advance not settled/);
  });

  it('negative 2994: another person reads only their own (none); no record 404; another company none; nothing to change', async () => {
    expect((await api('peer', 'get', '/lifecycle/me/exit').expect(200)).body.exit).toBeNull();
    expect((await api('lead', 'get', '/lifecycle/me/exit').expect(200)).body.exit).toBeNull();
    await api('admin', 'get', '/lifecycle/me/exit').expect(404);
    await api('adminB', 'get', '/lifecycle/me/exit').expect(404);
    // Read only: no write route.
    for (const m of ['post', 'put'] as const) await request(server())[m]('/api/v1/lifecycle/me/exit').set('Authorization', `Bearer ${token.emp}`).send({}).expect(404);
  });

  // ------------------------------------------------------------------------------------------ 2995

  it('2995: the direct manager and the manager above read the summary; only the allowed fields', async () => {
    for (const who of ['lead', 'mgr'] as const) {
      const r = (await api(who, 'get', `/time/team/${ids.emp}/summary`).expect(200)).body;
      expect(r.person).toEqual({ id: ids.emp, name: `emp ${run}`, role: 'Engineer', team: 'Delivery', location: 'Chennai', manager: `lead ${run}`, direct: who === 'lead' });
      expect(r.todayState.state).toEqual(expect.any(String));
      expect(r.requests).toEqual([{ id: expect.any(String), kind: 'leave', title: 'Casual leave', from: addDays(today, 10), to: addDays(today, 11), days: 2 }]);
      expect(Array.isArray(r.balances)).toBe(true);
      expect(Object.keys(r).sort()).toEqual(['balances', 'month', 'person', 'requests', 'today', 'todayState']);
      expect(JSON.stringify(r)).not.toMatch(/salary|bank|aadhaar|address|medical|ctc|dateOfBirth|email|phone/i);
    }
  });

  it('negative 2995: a peer, the person themselves, an admin outside the line, another company and an unknown id: not found', async () => {
    await api('peer', 'get', `/time/team/${ids.emp}/summary`).expect(404);
    await api('emp', 'get', `/time/team/${ids.emp}/summary`).expect(404);
    await api('admin', 'get', `/time/team/${ids.emp}/summary`).expect(404);
    await api('adminB', 'get', `/time/team/${ids.emp}/summary`).expect(404);
    await api('emp', 'get', `/time/team/${ids.lead}/summary`).expect(404);
    await api('mgr', 'get', `/time/team/${randomUUID()}/summary`).expect(404);
  });

  it('3017: the phone nudge is the check-in nudge: the manager above reminds once; again, a peer and another company are refused', async () => {
    const nudge = (who: Who) => api(who, 'post', `/time/people/${ids.emp}/nudge`);
    await nudge('peer').expect(404);
    await nudge('adminB').expect(404);
    await nudge('emp').expect(400);
    await nudge('mgr').expect(200);
    expect((await nudge('lead').expect(409)).body.message).toMatch(/already reminded today/);
  });
});
