import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { addDays } from '../src/time/time-maths';
import { AttendanceService } from '../src/time/attendance.service';
import { TimesheetService } from '../src/time/timesheet.service';
import { mondayOf } from '../src/time/time-rules';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';
import { dropLeaveTypeVersions } from './fixtures/leave-versions-cleanup';

// Attendance and roster (Zoho comparison answers 3299 (e)/(f), 3301, 3311 (1), 3320, 3335), end to end against the real
// database (forced RLS, the app role): each item positive and negative, two companies kept apart.
describe('Time attendance (Zoho answers)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let attendance: AttendanceService;
  let timesheets: TimesheetService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'hrAdmin' | 'mgr' | 'emp' | 'peer' | 'empB' | 'payApprover';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  // The company calendar is India time.
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const d = (n: number) => addDays(today, n);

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
    attendance = moduleRef.get(AttendanceService);
    timesheets = moduleRef.get(TimesheetService);

    planId = (await prisma.plan.create({ data: { name: `att-zoho-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Att Zoho Org ${k}`, slug: `attz-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const profile = async (o: string, name: string, keys: readonly string[]) => (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${name}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, readonly string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hrAdmin', 'A', 'panel', ROLE_TEMPLATES.find((t) => t.key === 'hr_admin')!.permissions],
      ['mgr', 'A', 'panel', null],
      ['emp', 'A', 'panel', null],
      ['peer', 'A', 'panel', null],
      ['empB', 'B', 'panel', null],
      ['payApprover', 'A', 'panel', ['payroll.correction.approve']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys ? await profile(o, who, keys) : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@attz-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@attz-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    for (const k of ['A', 'B'] as const) {
      await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, async (tx) => {
        const o = { organizationId: org[k].id };
        ids[`entity${k}`] = (await tx.legalEntity.create({ data: { ...o, name: `Batch Foods ${k}`, shortName: `BF${k}-${run}`, isDefault: true } })).id;
        ids[`loc${k}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata', geoLat: 12.9716, geoLng: 77.5946, geoRadiusM: 150 } })).id;
        const deptId = randomUUID();
        ids[`dept${k}`] = (await tx.department.create({ data: { ...o, id: deptId, name: 'Ops', code: 'OPS', path: `/${deptId}/` } })).id;
        ids[`desig${k}`] = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
        ids[`perm${k}`] = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      });
    }
    const hire = async (admin: 'adminA' | 'adminB', who: Who, manager: string | null, k: 'A' | 'B' = 'A') =>
      (
        await api(admin, 'post', '/people/employees')
          .send({ legalEntityId: ids[`entity${k}`], status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: d(-3), userId: users[who], workEmail: `${who}@attz-${run}.test`, assignment: { locationId: ids[`loc${k}`], departmentId: ids[`dept${k}`], designationId: ids[`desig${k}`], employmentTypeId: ids[`perm${k}`], managerEmployeeId: manager } })
          .expect(201)
      ).body.id as string;
    ids.mgrEmp = await hire('adminA', 'mgr', null);
    ids.empEmp = await hire('adminA', 'emp', ids.mgrEmp);
    ids.peerEmp = await hire('adminA', 'peer', ids.mgrEmp);
    ids.hrEmp = await hire('adminA', 'hrAdmin', null);
    ids.empBEmp = await hire('adminB', 'empB', null, 'B');
  }, 300_000);

  afterAll(async () => {
    await dropLeaveTypeVersions([org.A.id, org.B.id]);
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

  const setting = (who: Who, key: string, value: string, scope: { scopeType: string; scopeId?: string } = { scopeType: 'tenant' }) => api(who, 'put', '/org/settings').send({ key, value, ...scope });
  const modeToday = async (employeeId: string) => (await inA((tx) => tx.attendanceDay.findFirst({ where: { employeeId, workOn: new Date(`${today}T00:00:00Z`) } })))?.mode;

  // ------------------------------------------------------------------ answer 3301 (2): assumed present by grade and named people
  describe('3301 (2) assumed present by grade and by named people', () => {
    it('positive: a named employee code, then a grade, is paid as present; everyone else stays on punch', async () => {
      await attendance.evaluateCompany(org.A.id);
      expect(await modeToday(ids.empEmp)).toBe('punch');
      const code = (await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: ids.empEmp } }))).employeeCode;
      await setting('adminA', 'attendance.assumed_present_people', ` ${code.toLowerCase()}, NOBODY-1`).expect(200);
      await attendance.evaluateCompany(org.A.id);
      expect(await modeToday(ids.empEmp)).toBe('assumed_present');
      expect(await modeToday(ids.peerEmp)).toBe('punch');
      // A grade of its own: the peer's grade is assumed present from the start of the month.
      ids.gradeA = (await inA((tx) => tx.grade.create({ data: { organizationId: org.A.id, name: 'G7', code: 'G7', rank: 7 } }))).id;
      await inA((tx) => tx.employeeAssignment.updateMany({ where: { employeeId: ids.peerEmp }, data: { gradeId: ids.gradeA } }));
      await api('adminA', 'put', '/org/settings').send({ key: 'attendance.mode', value: 'assumed_present', scopeType: 'grade', scopeId: ids.gradeA, validFrom: `${today.slice(0, 7)}-01` }).expect(200);
      await attendance.evaluateCompany(org.A.id);
      expect(await modeToday(ids.peerEmp)).toBe('assumed_present');
      expect(await modeToday(ids.mgrEmp)).toBe('punch');
    });

    it('negative: the employee cannot set it, another company is untouched, and removing the code puts the person back on punch', async () => {
      await setting('emp', 'attendance.assumed_present_people', 'X').expect(403);
      await setting('adminA', 'attendance.assumed_present_people', 'x'.repeat(2001)).expect(400);
      expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.setting.count({ where: { key: 'attendance.assumed_present_people' } }))).toBe(0);
      await setting('adminA', 'attendance.assumed_present_people', '').expect(200);
      await attendance.evaluateCompany(org.A.id);
      expect(await modeToday(ids.empEmp)).toBe('punch');
    });
  });

  // ------------------------------------------------------------------ answer 3301 (3): timesheet week sent at the cut-off
  describe('3301 (3) a draft week goes for approval at the cut-off', () => {
    const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const week = mondayOf(today);
    const k = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${week}T00:00:00Z`)) / 86_400_000;
    const noonIst = new Date(`${today}T06:30:00Z`);
    const words = Array.from({ length: 20 }, (_, i) => `audit${i}`).join(' ');
    const status = (employeeId: string) => inA((tx) => tx.timesheet.findFirst({ where: { employeeId, weekStart: new Date(`${week}T00:00:00Z`) } }).then((x) => x?.status));

    it('positive: on the due day from the reminder time, a draft with hours is sent as if the person pressed Submit', async () => {
      ids.project = (await inA((tx) => tx.timesheetProject.create({ data: { organizationId: org.A.id, code: 'AUD', name: 'Audit readiness', managerUserId: users.mgr, billable: false, activities: ['Docs'] } }))).id;
      const minutes = [0, 0, 0, 0, 0, 0, 0].map((_, i) => (i === k ? 240 : 0));
      const comments = minutes.map((m) => (m ? words : ''));
      await api('emp', 'put', '/time/me/timesheet').send({ week, lines: [{ projectId: ids.project, activity: 'Docs', billable: false, minutes, comments }] }).expect(200);
      // Negative first: the peer's week has hours but no comment, so it stays a draft.
      await api('peer', 'put', '/time/me/timesheet').send({ week, lines: [{ projectId: ids.project, activity: 'Docs', billable: false, minutes }] }).expect(200);
      await setting('adminA', 'timesheet.reminder.cutoff_day', DAYS[k]!).expect(200);
      await setting('adminA', 'timesheet.reminder.time', '08:00').expect(200);
      await setting('adminA', 'timesheet.auto_submit', 'on').expect(200);
      expect(await timesheets.autoSubmit(org.A.id, noonIst)).toBe(1);
      expect(await status(ids.empEmp)).toBe('pending');
      expect(await status(ids.peerEmp)).toBe('draft');
      const log = await inA((tx) => tx.auditLog.findFirst({ where: { action: 'time.timesheet.submitted', actorUserId: users.emp } }));
      expect(log?.metadataJson).toContain('"auto":true');
      // A re-run sends nothing twice.
      expect(await timesheets.autoSubmit(org.A.id, noonIst)).toBe(0);
    });

    it('negative: off (the default), another day, or before the reminder time sends nothing; the employee cannot turn it on', async () => {
      await setting('emp', 'timesheet.auto_submit', 'on').expect(403);
      await setting('adminA', 'timesheet.auto_submit', 'maybe').expect(400);
      await setting('adminA', 'timesheet.reminder.time', '12:00').expect(200);
      expect(await timesheets.autoSubmit(org.A.id, new Date(`${today}T05:00:00Z`))).toBe(0); // 10:30 India time
      await setting('adminA', 'timesheet.reminder.cutoff_day', DAYS[(k + 1) % 7]!).expect(200);
      expect(await timesheets.autoSubmit(org.A.id, noonIst)).toBe(0);
      await setting('adminA', 'timesheet.reminder.cutoff_day', DAYS[k]!).expect(200);
      await setting('adminA', 'timesheet.auto_submit', 'off').expect(200);
      expect(await timesheets.autoSubmit(org.A.id, noonIst)).toBe(0);
      expect(await status(ids.peerEmp)).toBe('draft');
      expect(await timesheets.autoSubmit(org.B.id, noonIst)).toBe(0);
    });
  });
});
