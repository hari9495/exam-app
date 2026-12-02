import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomBytes, randomUUID } from 'crypto';
import { DateTime } from 'luxon';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { addDays } from '../src/time/time-maths';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';

// Tier 3 item 90 (answer 2748), end to end against the real database (forced RLS, the app role): the private calendar
// feed link. Positive: my leave, holidays, 1:1s and sessions, with no leave reason or type. Negative: a wrong or
// malformed token, another person's or company's ids, a regenerated (old) link, a link switched off, feeds turned off
// by the company, acting for nobody else's rows (owner-only RLS), and audit on create and regenerate.
describe('Calendar feed link (tier 3 item 90)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'hr' | 'mgr' | 'emp' | 'other' | 'empB';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type Tx = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inA = <T>(fn: (tx: Tx) => Promise<T>, userId?: string) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false, ...(userId ? { userId } : {}) }, fn);
  const ZONE = 'Asia/Kolkata';
  const today = DateTime.now().setZone(ZONE).toISODate()!;
  const d = (n: number) => addDays(today, n);
  const Y = Number(today.slice(0, 4));
  const ymd = (on: string) => on.replace(/-/g, '');
  const login = (who: Who) => request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[who === 'adminB' || who === 'empB' ? 'B' : 'A'].slug, email: `${who}@calfeed-${run}.test`, password: PASSWORD });
  const feedOf = (path: string) => request(server()).get(`/api/v1${path}`);
  const makeLink = async (who: Who) => (await api(who, 'post', '/time/me/calendar-feed').expect(200)).body as { path: string; regenerated: boolean };
  const approve = async (leaveRequestId: string) => {
    const r = await inA((tx) => tx.leaveRequest.findFirstOrThrow({ where: { id: leaveRequestId } }));
    const task = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { requestId: r.wfRequestId!, status: 'open' } }));
    const assignee = (Object.keys(users) as Who[]).find((w) => users[w] === task.assigneeUserId) ?? 'mgr';
    await api(assignee, 'post', `/workflow/approvals/tasks/${task.id}/decide`).send({ decision: 'approve' }).expect((x) => expect([200, 201]).toContain(x.status));
  };
  const companyFeeds = (value: 'on' | 'off') => api('adminA', 'put', '/org/settings').send({ key: 'leave.calendar_feed', value, scopeType: 'tenant' }).expect((r) => expect(r.status).toBeLessThan(300));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .overrideProvider(BlobStorageService)
      .useValue(createFakeBlobStorage())
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);

    planId = (await prisma.plan.create({ data: { name: `calfeed-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `CalFeed Org ${k}`, slug: `calfeed-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const hrKeys = ROLE_TEMPLATES.find((t) => t.key === 'hr_admin')!.permissions;
    const roster: [Who, 'A' | 'B', string, boolean][] = [
      ['adminA', 'A', 'org_admin', false],
      ['adminB', 'B', 'org_admin', false],
      ['hr', 'A', 'panel', true],
      ['mgr', 'A', 'panel', false],
      ['emp', 'A', 'panel', false],
      ['other', 'A', 'panel', false],
      ['empB', 'B', 'panel', false],
    ];
    for (const [who, k, role, hr] of roster) {
      const o = org[k].id;
      const permissionProfileId = hr ? (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `hr-${run}`, permissionsJson: JSON.stringify(hrKeys) } }))).id : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@calfeed-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await login(who).expect(200)).body.accessToken;
    }
    for (const k of ['A', 'B'] as const) {
      await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, async (tx) => {
        const o = { organizationId: org[k].id };
        ids[`entity${k}`] = (await tx.legalEntity.create({ data: { ...o, name: `CalFeed Foods ${k}`, shortName: `CF${k}-${run}`, isDefault: true } })).id;
        ids[`loc${k}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name: 'Chennai office', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: ZONE } })).id;
        const deptId = randomUUID();
        ids[`dept${k}`] = (await tx.department.create({ data: { ...o, id: deptId, name: 'Quality', code: 'QA', path: `/${deptId}/` } })).id;
        ids[`desig${k}`] = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
        ids[`perm${k}`] = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
        // Every day a working day, so leave on any weekday counts.
        await tx.locationAttendanceRule.create({ data: { ...o, locationId: ids[`loc${k}`], validFrom: new Date('2024-01-01T00:00:00Z'), shiftStart: 570, shiftEnd: 1110, weeklyOffs: [] } });
      });
    }
    const hire = async (admin: 'adminA' | 'adminB', who: Who, manager: string | null, k: 'A' | 'B' = 'A') =>
      (
        await api(admin, 'post', '/people/employees')
          .send({ legalEntityId: ids[`entity${k}`], status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before this year (test data)', givenName: who, familyName: run, joinedOn: `${Y - 1}-01-01`, userId: users[who], workEmail: `${who}@calfeed-${run}.test`, assignment: { locationId: ids[`loc${k}`], departmentId: ids[`dept${k}`], designationId: ids[`desig${k}`], employmentTypeId: ids[`perm${k}`], managerEmployeeId: manager } })
          .then((r) => {
            if (r.status !== 201) throw new Error(`hire ${who}: ${r.status} ${JSON.stringify(r.body)}`);
            return r;
          })
      ).body.id as string;
    ids.mgrEmp = await hire('adminA', 'mgr', null);
    ids.empEmp = await hire('adminA', 'emp', ids.mgrEmp);
    ids.otherEmp = await hire('adminA', 'other', ids.mgrEmp);
    ids.hrEmp = await hire('adminA', 'hr', null);
    ids.empBEmp = await hire('adminB', 'empB', null, 'B');

    // Sick leave (the type must never show) for emp, casual leave for the colleague.
    ids.SL = (await api('hr', 'post', '/time/setup/types').send({ code: 'SL', name: 'Sick leave', kind: 'sick', paid: true, rules: { halfDays: true } }).expect(201)).body.id;
    ids.CL = (await api('hr', 'post', '/time/setup/types').send({ code: 'CL', name: 'Casual leave', kind: 'other', paid: true, rules: { halfDays: true } }).expect(201)).body.id;
    ids.policy = (await api('hr', 'post', '/time/setup/policies').send({ name: 'Staff' }).expect(201)).body.id;
    await api('hr', 'post', `/time/setup/policies/${ids.policy}/versions`).send({ validFrom: `${Y - 1}-01-01`, lines: [ids.CL, ids.SL].map((leaveTypeId) => ({ leaveTypeId, annualDays: 0, frequency: 'yearly', proRata: false, rounding: 0.5, carryForwardMax: 5 })) }).expect(201);
    await api('hr', 'post', `/time/setup/policies/${ids.policy}/assign`).send({ scopeType: 'legal_entity', scopeId: ids.entityA, validFrom: `${Y - 1}-01-01` }).expect(201);
    for (const e of [ids.empEmp, ids.otherEmp]) for (const t of [ids.CL, ids.SL]) await api('hr', 'post', `/time/people/${e}/adjust`).send({ leaveTypeId: t, days: 10, reason: 'Opening balance' }).expect(201);
    const apply = async (who: Who, type: string, from: string, to: string, reason: string) =>
      (await api(who, 'post', '/time/me/leave').send({ leaveTypeId: ids[type], from, to, reason }).expect((r) => expect(r.status).toBe(201))).body.id as string;
    ids.empLeave = await apply('emp', 'SL', d(7), d(8), 'Fever and a doctor visit');
    await approve(ids.empLeave);
    ids.otherLeave = await apply('other', 'CL', d(14), d(14), 'Wedding in the family');
    await approve(ids.otherLeave);

    // A holiday, a 1:1 (emp and the manager), another 1:1 (the colleague) and a session emp is enrolled in.
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const cal = await tx.holidayCalendar.create({ data: { ...o, name: `Holidays ${run}`, locationId: null } });
      await tx.holiday.create({ data: { ...o, calendarId: cal.id, holidayOn: new Date(`${d(5)}T00:00:00Z`), name: 'Pongal' } });
      await tx.oneOnOne.create({ data: { ...o, employeeId: ids.empEmp, managerEmployeeId: ids.mgrEmp, on: new Date(`${d(3)}T00:00:00Z`) } });
      await tx.oneOnOne.create({ data: { ...o, employeeId: ids.otherEmp, managerEmployeeId: ids.mgrEmp, on: new Date(`${d(4)}T00:00:00Z`) } });
      const course = await tx.learningCourse.create({ data: { ...o, title: 'Food safety basics' } });
      const trainer = await tx.learningTrainer.create({ data: { ...o, name: 'Trainer', external: true } });
      const session = await tx.learningSession.create({ data: { ...o, courseId: course.id, mode: 'classroom', venue: 'Room 2', trainerId: trainer.id, seats: 10 } });
      await tx.learningSessionSlot.create({ data: { ...o, sessionId: session.id, position: 1, startsAt: new Date(`${d(10)}T04:30:00Z`), endsAt: new Date(`${d(10)}T06:30:00Z`) } });
      await tx.learningEnrolment.create({ data: { ...o, employeeId: ids.empEmp, courseId: course.id, source: 'self', assignedOn: new Date(`${today}T00:00:00Z`), sessionId: session.id } });
    });
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('no link at first; the company default is on', async () => {
    const r = await api('emp', 'get', '/time/me/calendar-feed').expect(200);
    expect(r.body).toEqual({ enabled: true, link: null });
    // No employee record (the company admin here): no link, said plainly.
    const admin = await api('adminA', 'get', '/time/me/calendar-feed').expect(404);
    expect(admin.body.code).toBe('NO_EMPLOYEE_RECORD');
    await api('adminA', 'post', '/time/me/calendar-feed').expect(404);
  });

  it('my link: leave (no type or reason), my holiday, my 1:1 and my session, without sign-in, and audited', async () => {
    const link = await makeLink('emp');
    expect(link.regenerated).toBe(false);
    expect(link.path).toMatch(new RegExp(`^/calendar-feed/${org.A.id}/${users.emp}/[A-Za-z0-9_-]{43}\\.ics$`));
    const res = await feedOf(link.path).expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/calendar/);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const ics = res.text;
    expect(ics).toContain('SUMMARY:On leave');
    expect(ics).toContain(`DTSTART;VALUE=DATE:${ymd(d(7))}`);
    expect(ics).toContain(`DTEND;VALUE=DATE:${ymd(d(9))}`);
    expect(ics).toContain('SUMMARY:Holiday: Pongal');
    expect(ics).toContain(`SUMMARY:1:1 with mgr ${run}`);
    expect(ics).toContain('SUMMARY:Training: Food safety basics');
    expect(ics).toContain('LOCATION:Room 2');
    for (const secret of ['Sick', 'sick', 'Fever', 'doctor', 'Casual']) expect(ics).not.toContain(secret);
    // Another person's items never show: the colleague's leave and 1:1.
    expect(ics).not.toContain(ymd(d(14)));
    expect(ics).not.toContain(`1:1 with other`);
    const a = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, entityId: users.emp, action: { startsWith: 'calendar_feed.' } } }));
    expect(a.map((x) => x.action)).toEqual(['calendar_feed.created']);
    const mine = await api('emp', 'get', '/time/me/calendar-feed').expect(200);
    expect(mine.body.link.createdAt).toBeTruthy();
    expect(JSON.stringify(mine.body)).not.toMatch(/[A-Za-z0-9_-]{43}/);
  });

  it('the colleague sees only their own items; the manager sees both 1:1s, never the team leave', async () => {
    const ics = (await feedOf((await makeLink('other')).path).expect(200)).text;
    expect(ics).toContain(`DTSTART;VALUE=DATE:${ymd(d(14))}`);
    expect(ics).not.toContain(ymd(d(7)));
    expect(ics).not.toContain('Training:');
    expect(ics).not.toContain('Wedding');
    const mgr = (await feedOf((await makeLink('mgr')).path).expect(200)).text;
    expect(mgr).toContain(`1:1 with emp ${run}`);
    expect(mgr).toContain(`1:1 with other ${run}`);
    expect(mgr).not.toContain('On leave');
  });

  it('wrong token, malformed token, another person or company in the link: the same 404', async () => {
    const good = (await makeLink('emp')).path;
    const tok = good.split('/').pop()!.replace('.ics', '');
    const fake = randomBytes(32).toString('base64url');
    await feedOf(`/calendar-feed/${org.A.id}/${users.emp}/${fake}.ics`).expect(404);
    await feedOf(`/calendar-feed/${org.A.id}/${users.emp}/short.ics`).expect(404);
    await feedOf(`/calendar-feed/${org.A.id}/${users.other}/${tok}.ics`).expect(404);
    await feedOf(`/calendar-feed/${org.B.id}/${users.emp}/${tok}.ics`).expect(404);
    await feedOf(`/calendar-feed/${org.A.id}/not-a-uuid/${tok}.ics`).expect(400);
    // The token opens nothing else: the API with it as a bearer is refused.
    await request(server()).get('/api/v1/time/me/calendar-feed').set('Authorization', `Bearer ${tok}`).expect(401);
    await feedOf(good).expect(200);
  });

  it('regenerating: the old link stops at once, the new one works, and it is audited', async () => {
    const before = (await makeLink('emp')).path;
    await feedOf(before).expect(200);
    const after = await makeLink('emp');
    expect(after.regenerated).toBe(true);
    expect(after.path).not.toBe(before);
    await feedOf(before).expect(404);
    await feedOf(after.path).expect(200);
    const a = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, entityId: users.emp, action: 'calendar_feed.regenerated' } }));
    expect(a).toBeGreaterThan(0);
  });

  it('switched off by the person: the link stops and the page shows none', async () => {
    const link = (await makeLink('other')).path;
    await api('other', 'delete', '/time/me/calendar-feed').expect(200);
    await feedOf(link).expect(404);
    expect((await api('other', 'get', '/time/me/calendar-feed').expect(200)).body.link).toBeNull();
    const a = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, entityId: users.other, action: 'calendar_feed.turned_off' } }));
    expect(a).toBe(1);
  });

  it('turned off by the company: no new link and every existing link stops; back on, links work again', async () => {
    const link = (await makeLink('emp')).path;
    await companyFeeds('off');
    try {
      expect((await api('emp', 'get', '/time/me/calendar-feed').expect(200)).body.enabled).toBe(false);
      await api('emp', 'post', '/time/me/calendar-feed').expect(409);
      await feedOf(link).expect(404);
    } finally {
      await companyFeeds('on');
    }
    await feedOf(link).expect(200);
  });

  it("nobody else reads or replaces a person's link row, HR included (owner-only RLS); another company sees nothing", async () => {
    await makeLink('emp');
    const asHr = await inA((tx) => tx.calendarFeed.findMany({ where: { organizationId: org.A.id } }), users.hr);
    expect(asHr).toEqual([]);
    const own = await inA((tx) => tx.calendarFeed.findMany({ where: { organizationId: org.A.id } }), users.emp);
    expect(own.map((r) => r.userId)).toEqual([users.emp]);
    const fromB = await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false, userId: users.empB }, (tx) => tx.calendarFeed.findMany({}));
    expect(fromB).toEqual([]);
    // Another company's person gets their own (empty) link; it never shows company A's items.
    const b = (await feedOf((await makeLink('empB')).path).expect(200)).text;
    expect(b).not.toContain('Pongal');
  });
});
