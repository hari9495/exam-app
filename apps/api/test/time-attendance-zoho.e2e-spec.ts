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
import { AttendanceAlertsService } from '../src/time/attendance-alerts.service';
import { ExitExtrasService } from '../src/lifecycle/exit-extras.service';
import { ScheduleBook } from '../src/time/schedule';
import { factsOn } from '../src/time/time-core';
import { instantAt } from '../src/time/time-maths';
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
  let alerts: AttendanceAlertsService;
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
    alerts = moduleRef.get(AttendanceAlertsService);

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

  // ------------------------------------------------------------------ answers 3301 (1), 3320 (1) and (4): the punch watch
  describe('3301 (1) / 3320 (1) punch reminders and 3320 (4) auto clock-out', () => {
    const Z = 'Asia/Kolkata';
    let on = '';
    let shift = { shiftStart: 0, shiftEnd: 0 };
    const bell = (who: Who, type: string) => inA((tx) => tx.userNotification.count({ where: { recipientUserId: users[who], type } }));
    const watched = (employeeId: string, key: string) => inA((tx) => tx.auditLog.count({ where: { action: 'time.punch_watch', entityId: employeeId, metadataJson: { contains: `"${on}:${key}"` } } }));

    it('positive: no check-in 15 minutes after the start reminds the person once, then the manager 30 minutes later', async () => {
      // The latest working day since the joiners joined (a weekend has no shift).
      await inA(async (tx) => {
        const book = await ScheduleBook.load(tx, org.A.id);
        for (let n = 0; n >= -3 && !on; n--) {
          const s = (await book.day((await factsOn(tx, org.A.id, ids.empEmp, d(n)))!, d(n))).shift;
          if (s) [on, shift] = [d(n), s];
        }
      });
      expect(on).not.toBe('');
      await inA((tx) => tx.punch.deleteMany({ where: { employeeId: { in: [ids.empEmp, ids.mgrEmp] }, workOn: new Date(`${on}T00:00:00Z`) } }));
      expect(await alerts.punchWatch(org.A.id, instantAt(on, Z, shift.shiftStart + 20))).toBe(0); // off by default
      await setting('adminA', 'attendance.punch_reminder_minutes', '15').expect(200);
      await alerts.punchWatch(org.A.id, instantAt(on, Z, shift.shiftStart + 20));
      expect(await watched(ids.empEmp, 'remind_in')).toBe(1);
      expect(await bell('emp', 'time.punch_reminder')).toBe(1);
      expect(await watched(ids.empEmp, 'manager_in')).toBe(0);
      await alerts.punchWatch(org.A.id, instantAt(on, Z, shift.shiftStart + 50));
      expect(await watched(ids.empEmp, 'remind_in')).toBe(1); // once a shift
      expect(await watched(ids.empEmp, 'manager_in')).toBe(1);
      expect(await bell('mgr', 'time.punch_reminder.manager')).toBeGreaterThanOrEqual(1);
      // Negative: the peer is paid as present by grade (3301 (2)), so never reminded.
      expect(await watched(ids.peerEmp, 'remind_in')).toBe(0);
    });

    it('positive: checked in and not out, 2 hours after the end clocks out at the shift end and tells the manager', async () => {
      await inA((tx) => tx.punch.create({ data: { organizationId: org.A.id, employeeId: ids.empEmp, punchedAt: instantAt(on, Z, shift.shiftStart), workOn: new Date(`${on}T00:00:00Z`), kind: 'in', accepted: true, verdict: 'no_fence' } }));
      const end = shift.shiftEnd > shift.shiftStart ? shift.shiftEnd : shift.shiftEnd + 1440;
      await setting('adminA', 'attendance.auto_clock_out_hours', '2').expect(200);
      await alerts.punchWatch(org.A.id, instantAt(on, Z, end + 100));
      expect(await watched(ids.empEmp, 'remind_out')).toBe(1);
      expect(await watched(ids.empEmp, 'auto_out')).toBe(0);
      await alerts.punchWatch(org.A.id, instantAt(on, Z, end + 121));
      const out = await inA((tx) => tx.punch.findFirstOrThrow({ where: { employeeId: ids.empEmp, workOn: new Date(`${on}T00:00:00Z`), kind: 'out' } }));
      expect(out.punchedAt.toISOString()).toBe(instantAt(on, Z, end).toISOString());
      expect(out.note).toContain('automatically');
      expect(await bell('mgr', 'time.punch.auto_out')).toBe(1);
      // Never overtime by itself: no time past the shift's end, so no open overtime for the day.
      const day = await inA((tx) => tx.attendanceDay.findFirstOrThrow({ where: { employeeId: ids.empEmp, workOn: new Date(`${on}T00:00:00Z`) } }));
      expect(day.lastOut?.toISOString()).toBe(out.punchedAt.toISOString());
      // A re-run adds nothing.
      await alerts.punchWatch(org.A.id, instantAt(on, Z, end + 200));
      expect(await inA((tx) => tx.punch.count({ where: { employeeId: ids.empEmp, workOn: new Date(`${on}T00:00:00Z`), kind: 'out' } }))).toBe(1);
    });

    it('negative: the employee cannot turn them on, a bad value is refused, another company is untouched, off sends nothing', async () => {
      await setting('emp', 'attendance.punch_reminder_minutes', '10').expect(403);
      await setting('adminA', 'attendance.auto_clock_out_hours', '3').expect(400);
      expect(await alerts.punchWatch(org.B.id, instantAt(on, Z, shift.shiftStart + 50))).toBe(0);
      await setting('adminA', 'attendance.punch_reminder_minutes', 'off').expect(200);
      await setting('adminA', 'attendance.auto_clock_out_hours', 'off').expect(200);
      await inA((tx) => tx.punch.deleteMany({ where: { employeeId: ids.mgrEmp, workOn: new Date(`${on}T00:00:00Z`) } }));
      expect(await alerts.punchWatch(org.A.id, instantAt(on, Z, shift.shiftStart + 50))).toBe(0);
    });
  });

  // ------------------------------------------------------------------ answers 3320 (2) and (3): availability and giving a shift away
  describe('3320 (2) staff availability and 3320 (3) giving a shift away', () => {
    const inbox = async (who: Who) => (await api(who, 'get', '/workflow/approvals/inbox').expect(200)).body as { taskId: string; title: string; step: { name: string } }[];
    const decide = (who: Who, taskId: string, decision: 'approve' | 'reject') => api(who, 'post', `/workflow/approvals/tasks/${taskId}/decide`).send({ decision, ...(decision === 'reject' ? { reason: 'No cover that day' } : {}) });
    const workingDays: string[] = [];
    const isoWeekday = (iso: string) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const entry = (employeeId: string, on: string) => inA((tx) => tx.rosterEntry.findFirst({ where: { employeeId, workOn: new Date(`${on}T00:00:00Z`) } }));

    beforeAll(async () => {
      await inA(async (tx) => {
        const book = await ScheduleBook.load(tx, org.A.id);
        for (let n = 2; n <= 20; n++) if ((await book.day((await factsOn(tx, org.A.id, ids.empEmp, d(n)))!, d(n))).shift) workingDays.push(d(n));
      });
    });

    it('availability: off by default; then a weekly day and a date at least 7 days ahead; the roster warns, never blocks', async () => {
      await api('emp', 'post', '/time/me/availability').send({ weekday: 2 }).expect(400);
      await setting('adminA', 'roster.availability_notice_days', '7').expect(200);
      const far = workingDays.find((x) => x >= d(7))!;
      // Negative: inside the notice, both or neither kind, a bad weekday.
      expect((await api('emp', 'post', '/time/me/availability').send({ on: d(3) }).expect(400)).body.message).toContain('at least 7 days ahead');
      await api('emp', 'post', '/time/me/availability').send({ weekday: 2, on: far }).expect(400);
      await api('emp', 'post', '/time/me/availability').send({}).expect(400);
      await api('emp', 'post', '/time/me/availability').send({ weekday: 9 }).expect(400);
      const once = (await api('emp', 'post', '/time/me/availability').send({ on: far, note: 'Exam' }).expect(201)).body;
      await api('emp', 'post', '/time/me/availability').send({ on: far }).expect(409);
      const weekly = (await api('emp', 'post', '/time/me/availability').send({ weekday: isoWeekday(far) === 1 ? 2 : 1 }).expect(201)).body;
      expect(weekly.validFrom).toBe(d(7));
      const mine = (await api('emp', 'get', `/time/me/shifts?week=${today}`).expect(200)).body;
      expect(mine.availability).toMatchObject({ noticeDays: 7, earliest: d(7) });
      expect(mine.availability.items).toHaveLength(2);
      const week = (await api('mgr', 'get', `/time/roster?week=${far}`).expect(200)).body;
      const cell = week.people.find((x: { id: string }) => x.id === ids.empEmp).cells.find((c: { on: string }) => c.on === far);
      expect(cell.conflicts).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'unavailable', message: 'Not available: Exam' })]));
      // Removing: someone else's is not found; the date (outside the notice) ends; twice is refused.
      await api('peer', 'post', `/time/me/availability/${once.id}/end`).expect(404);
      await api('empB', 'post', `/time/me/availability/${once.id}/end`).expect(404);
      await api('emp', 'post', `/time/me/availability/${once.id}/end`).expect(200);
      await api('emp', 'post', `/time/me/availability/${once.id}/end`).expect(409);
      expect((await api('emp', 'post', `/time/me/availability/${weekly.id}/end`).expect(200)).body.validTo).toBe(d(6));
    });

    it('giveaway: off by default; a teammate agrees and the manager approves, the roster changes', async () => {
      const [x1] = workingDays;
      await api('emp', 'post', '/time/me/giveaways').send({ on: x1, colleagueEmployeeId: ids.peerEmp, reason: 'Exam' }).expect(400);
      await setting('adminA', 'roster.giveaway', 'on').expect(200);
      // A named shift on the day for emp; the peer is off that day so the shift fits their rest and hours.
      const shiftId = (await api('hrAdmin', 'post', '/time/shifts').send({ code: 'GM', name: 'Gift morning', colour: 'orange', night: false, validFrom: today, start: 600, end: 960, graceMinutes: 10, halfDayMinutes: 180, fullDayMinutes: 330, breakMinutes: 30, breakAboveMinutes: 300 }).expect(201)).body.id as string;
      await inA((tx) => tx.rosterEntry.createMany({ data: [{ organizationId: org.A.id, employeeId: ids.empEmp, workOn: new Date(`${x1}T00:00:00Z`), shiftId, isOff: false, published: true, source: 'manual' }, { organizationId: org.A.id, employeeId: ids.peerEmp, workOn: new Date(`${x1}T00:00:00Z`), shiftId: null, isOff: true, published: true, source: 'manual' }] }));
      // Negative: not a teammate (the manager has no manager), another company's person.
      await api('emp', 'post', '/time/me/giveaways').send({ on: x1, colleagueEmployeeId: ids.hrEmp, reason: 'Exam' }).expect(404);
      await api('emp', 'post', '/time/me/giveaways').send({ on: x1, colleagueEmployeeId: ids.empBEmp, reason: 'Exam' }).expect(404);
      const g = (await api('emp', 'post', '/time/me/giveaways').send({ on: x1, colleagueEmployeeId: ids.peerEmp, reason: 'Exam' }).expect(201)).body;
      await api('emp', 'post', '/time/me/giveaways').send({ on: x1, colleagueEmployeeId: ids.peerEmp, reason: 'Again' }).expect(409);
      const ask = (await inbox('peer')).find((t) => t.title.includes('Gift morning'))!;
      expect(ask.step.name).toBe('Colleague agrees');
      await decide('peer', ask.taskId, 'approve').expect(200);
      const boss = (await inbox('mgr')).find((t) => t.title.includes('Gift morning'))!;
      await decide('mgr', boss.taskId, 'approve').expect(200);
      expect(await entry(ids.empEmp, x1)).toMatchObject({ isOff: true, published: true, source: 'giveaway' });
      expect(await entry(ids.peerEmp, x1)).toMatchObject({ shiftId, isOff: false, published: true, source: 'giveaway' });
      expect((await api('emp', 'get', `/time/me/shifts?week=${today}`).expect(200)).body.giveaways.find((x: { id: string }) => x.id === g.id)).toMatchObject({ status: 'approved', with: expect.any(String) });
    });

    it('giveaway: dropping needs the notice, the manager decides; withdraw and the usual shift to a colleague are refused', async () => {
      const x2 = workingDays[1]!;
      await setting('adminA', 'roster.giveaway_notice_hours', '72').expect(200);
      const tooSoon = workingDays.find((x) => x <= d(2));
      if (tooSoon) expect((await api('emp', 'post', '/time/me/giveaways').send({ on: tooSoon, reason: 'Exam' }).expect(400)).body.message).toContain('72 hours');
      await setting('adminA', 'roster.giveaway_notice_hours', '24').expect(200);
      await api('emp', 'post', '/time/me/giveaways').send({ on: x2, colleagueEmployeeId: ids.peerEmp, reason: 'Exam' }).expect(400); // the location's usual shift has no id
      const g = (await api('emp', 'post', '/time/me/giveaways').send({ on: x2, reason: 'Exam' }).expect(201)).body;
      await api('peer', 'post', `/time/me/giveaways/${g.id}/withdraw`).expect(404);
      await api('emp', 'post', `/time/me/giveaways/${g.id}/withdraw`).expect(200);
      await api('emp', 'post', `/time/me/giveaways/${g.id}/withdraw`).expect(409);
      const again = (await api('emp', 'post', '/time/me/giveaways').send({ on: x2, reason: 'Exam' }).expect(201)).body;
      const t = (await inbox('mgr')).find((x) => x.title.includes('drops'))!;
      expect(t.step.name).toBe('Manager');
      await decide('mgr', t.taskId, 'reject').expect(200);
      expect(await inA((tx) => tx.shiftGiveaway.findUnique({ where: { id: again.id } }).then((x) => x?.status))).toBe('rejected');
      expect(await entry(ids.empEmp, x2)).toBeNull();
      expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.shiftGiveaway.count())).toBe(0);
    });
  });

  // ------------------------------------------------------------------ answers 3311 (1) and 3335: absent days in a row; HR starts absconding
  describe('3311 (1) absent days in a row, and 3335: HR starts the absconding process, never the system', () => {
    const put = (employeeId: string, on: string, status: string) =>
      inA((tx) => tx.attendanceDay.upsert({ where: { organizationId_employeeId_workOn: { organizationId: org.A.id, employeeId, workOn: new Date(`${on}T00:00:00Z`) } }, create: { organizationId: org.A.id, employeeId, workOn: new Date(`${on}T00:00:00Z`), mode: 'punch', status }, update: { status } }));
    const bells = (who: Who) => inA((tx) => tx.userNotification.findMany({ where: { recipientUserId: users[who], type: 'time.absence_run' }, select: { linkPath: true, entityId: true } }));
    const timelines = (employeeId: string) => inA((tx) => tx.abscondingTimeline.findMany({ where: { employeeId } }));

    beforeAll(async () => {
      // emp: present, then absent two working days. peer: a fix waiting on one absent day. mgr: on leave after an absent day.
      await put(ids.empEmp, d(-3), 'present');
      await put(ids.empEmp, d(-2), 'absent');
      await put(ids.empEmp, d(-1), 'absent');
      await put(ids.peerEmp, d(-3), 'present');
      await put(ids.peerEmp, d(-2), 'absent');
      await put(ids.peerEmp, d(-1), 'absent');
      await inA((tx) => tx.attendanceRequest.create({ data: { organizationId: org.A.id, employeeId: ids.peerEmp, workOn: new Date(`${d(-2)}T00:00:00Z`), kind: 'regularise', reason: 'Was at the client site all day', status: 'pending' } }));
      await put(ids.mgrEmp, d(-2), 'absent');
      await put(ids.mgrEmp, d(-1), 'leave');
    });

    it('negative: off by default, no alert and an empty report saying the alert is off', async () => {
      expect(await alerts.absenceAlerts(org.A.id)).toBe(0);
      const r = (await api('hrAdmin', 'get', '/time/reports/absent-runs').expect(200)).body;
      expect(r).toMatchObject({ alertsOn: false, canStart: true, rows: [] });
    });

    it('positive: after 2 absent days the manager and HR hear once, with a link to the start form; leave and a waiting fix break the run', async () => {
      await setting('adminA', 'attendance.absence_alert_days', '2').expect(200);
      expect(await alerts.absenceAlerts(org.A.id)).toBeGreaterThan(0);
      const toMgr = await bells('mgr');
      expect(toMgr.filter((x) => x.entityId === ids.empEmp)).toEqual([{ linkPath: `/yx/people/absconding?start=${ids.empEmp}&last=${d(-3)}`, entityId: ids.empEmp }]);
      const toHr = (await bells('hrAdmin')).map((x) => x.entityId);
      expect(toHr).toContain(ids.empEmp);
      // A waiting fix (peer) and a leave day (mgr) break the run.
      expect([...toHr, ...toMgr.map((x) => x.entityId)]).not.toEqual(expect.arrayContaining([ids.peerEmp]));
      expect(toHr).not.toContain(ids.mgrEmp);
      expect(await bells('emp')).toEqual([]);
      // Once per run.
      expect(await alerts.absenceAlerts(org.A.id)).toBe(0);
      const hr = (await api('hrAdmin', 'get', '/time/reports/absent-runs').expect(200)).body;
      expect(hr.rows.find((x: { id: string }) => x.id === ids.empEmp)).toMatchObject({ days: 2, from: d(-2), to: d(-1), lastPresentOn: d(-3) });
      expect(hr.rows.map((x: { id: string }) => x.id)).not.toEqual(expect.arrayContaining([ids.peerEmp]));
      expect(hr.rows.map((x: { id: string }) => x.id)).not.toContain(ids.mgrEmp);
      const mgr = (await api('mgr', 'get', '/time/reports/absent-runs').expect(200)).body;
      expect(mgr).toMatchObject({ scope: 'team', canStart: false });
      expect(mgr.rows.map((x: { id: string }) => x.id)).toContain(ids.empEmp);
      expect(mgr.rows.map((x: { id: string }) => x.id)).not.toContain(ids.hrEmp);
      // Another company sees none of it.
      expect((await api('empB', 'get', '/time/reports/absent-runs').expect(200)).body.rows).toEqual([]);
    });

    it('negative (3335): the daily sweep never starts a timeline from absences', async () => {
      const extras = app.get(ExitExtrasService);
      await extras.abscondingSweep(today);
      expect(await timelines(ids.empEmp)).toHaveLength(0);
      expect(await timelines(ids.peerEmp)).toHaveLength(0);
    });

    it('positive (3335): HR starts it from the alert; the sweep then runs its due steps', async () => {
      const extras = app.get(ExitExtrasService);
      await api('mgr', 'post', '/lifecycle/absconding').send({ employeeId: ids.empEmp, lastPresentOn: d(-3) }).expect((r) => expect([403, 404]).toContain(r.status));
      const t = (await api('hrAdmin', 'post', '/lifecycle/absconding').send({ employeeId: ids.empEmp, lastPresentOn: d(-3) }).expect(201)).body;
      await extras.abscondingSweep(today);
      const [row] = await timelines(ids.empEmp);
      expect(row!.id).toBe(t.id);
      // The first step (salary hold, day 3 after the last day present) is due today and runs; later ones wait.
      const steps = row!.steps as { day: number; doneAt: string | null }[];
      expect(steps[0]).toMatchObject({ day: 3, doneAt: expect.any(String) });
      expect(steps.slice(1).every((s) => !s.doneAt)).toBe(true);
      expect(await inA((tx) => tx.auditLog.count({ where: { entityId: ids.empEmp, action: 'absconding.started', metadataJson: { contains: '"by":"hr"' } } }))).toBe(1);
    });
  });
});
