import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PDFDocument } from 'pdf-lib';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { mondayOf } from '../src/time/time-rules';

// Tier 3 small items against the real database (forced RLS, the app role):
//  88  my hours a day and leave taken against my team's average: averages only, never with fewer than 3 others, and the
//      company may turn it off (leave.team_compare);
//  89  the year's leave by type, mine and, for a manager of 3 or more, the team's totals;
//  94  files on a timesheet week: the person adds (checked type, up to 5) and removes them until the week is approved;
//      the week's approver opens them once scanned; anyone else, and another company, gets "not found".

jest.setTimeout(300_000);

describe('Tier 3 small items (88, 89, 94)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'mgr' | 'emp' | 'p1' | 'p2' | 'p3' | 'mgr2' | 'solo' | 'duo' | 'adminB';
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
  const week = mondayOf(today);
  let pdf: Buffer;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    pdf = Buffer.from(await (await PDFDocument.create()).save());

    planId = (await prisma.plan.create({ data: { name: `t3s-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `T3S Org ${k}`, slug: `t3s-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['admin', 'mgr', 'emp', 'p1', 'p2', 'p3', 'mgr2', 'solo', 'duo', 'adminB'] as Who[]) {
      const k = who === 'adminB' ? 'B' : 'A';
      const role = who.startsWith('admin') ? 'org_admin' : 'panel';
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@t3s-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@t3s-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'T3S Tech', shortName: `T3S-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Chennai', code: 'CHN', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Delivery', code: 'DEL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Engineer', code: 'ENG' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      ids.cl = (await tx.leaveType.create({ data: { ...o, code: 'CL', name: 'Casual leave', kind: 'casual' } })).id;
      ids.project = (await tx.timesheetProject.create({ data: { ...o, code: 'GEN', name: 'General', active: true } })).id;
      // Comments are not the point here.
      await tx.setting.create({ data: { ...o, scopeType: 'tenant', scopeId: org.A.id, key: 'timesheet.note.required', value: 'off' } });
    });
    const hire = async (who: Who, manager: string | null) =>
      (
        await api('admin', 'post', '/people/employees')
          .send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Tier 3 tests', givenName: who, familyName: run, joinedOn: addDays(today, -400), userId: users[who], workEmail: `${who}@t3s-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } })
          .expect(want(201))
      ).body.id as string;
    ids.mgr = await hire('mgr', null);
    for (const w of ['emp', 'p1', 'p2', 'p3'] as const) ids[w] = await hire(w, ids.mgr);
    ids.mgr2 = await hire('mgr2', null);
    for (const w of ['solo', 'duo'] as const) ids[w] = await hire(w, ids.mgr2);
    // Hours yesterday (emp 9 h; peers 7, 8 and 9 h: average 8) and leave taken today (emp and p1 a day, p2 half a day).
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      for (const [w, h] of [['emp', 9], ['p1', 7], ['p2', 8], ['p3', 9]] as const) await tx.attendanceDay.create({ data: { ...o, employeeId: ids[w], workOn: day(addDays(today, -1)), mode: 'punch', status: 'present', workedMinutes: h * 60 } });
      for (const [w, n] of [['emp', 1], ['p1', 1], ['p2', 0.5]] as const) {
        const r = await tx.leaveRequest.create({ data: { ...o, employeeId: ids[w], leaveTypeId: ids.cl, fromOn: day(today), toOn: day(today), fromHalf: 'full', toHalf: n === 1 ? 'full' : 'first', days: n, status: 'approved' } });
        await tx.leaveRequestDay.create({ data: { ...o, requestId: r.id, employeeId: ids[w], leaveOn: day(today), part: n === 1 ? 'full' : 'first', portion: n, countedAs: 'leave' } });
      }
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

  // ------------------------------------------------------------------------------------------ 88 and 89

  it('88: my numbers against my team of 3 others (averages only); 89: my year by type', async () => {
    const r = (await api('emp', 'get', '/time/me/insights').expect(200)).body;
    expect(r.compare.hoursPerDay).toEqual({ me: 9, team: 8, teamSize: 3 });
    // (1 + 0.5 + 0) / 3 others.
    expect(r.compare.leaveDays).toEqual({ me: 1, team: 0.5, teamSize: 3 });
    expect(r.usage.me.types).toEqual([{ id: ids.cl, name: 'Casual leave' }]);
    expect(r.usage.me.months[0][Number(today.slice(5, 7)) - 1]).toBe(1);
    // Never another person's numbers or names.
    expect(JSON.stringify(r)).not.toMatch(/p1|p2|p3/);
    expect(r.usage.team).toBeNull();
  });

  it("89: a manager of 4 sees the team's totals by type; a year with nothing is empty; a bad year is refused", async () => {
    const r = (await api('mgr', 'get', '/time/me/insights').expect(200)).body;
    expect(r.usage.team.size).toBe(4);
    const month = Number(today.slice(5, 7)) - 1;
    expect(r.usage.team.months[0][month]).toBe(2.5);
    expect(JSON.stringify(r.usage.team)).not.toMatch(new RegExp(ids.emp));
    expect((await api('mgr', 'get', `/time/me/insights?year=${Number(today.slice(0, 4)) - 5}`).expect(200)).body.usage.team.types).toEqual([]);
    await api('mgr', 'get', '/time/me/insights?year=26').expect(400);
  });

  it('3014: the chart follows the company leave year: January (the default) and April', async () => {
    const y = Number(today.slice(0, 4));
    const m = Number(today.slice(5, 7));
    const jan = (await api('emp', 'get', '/time/me/insights').expect(200)).body;
    expect(jan).toMatchObject({ year: y, startMonth: 1, label: String(y) });
    expect(jan.usage.me.months[0][m - 1]).toBe(1);
    const s = await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'leave.year_start_month', value: '4' } }));
    try {
      // Today's leave year starts in April of this year, or of last year from January to March.
      const start = m >= 4 ? y : y - 1;
      const apr = (await api('emp', 'get', '/time/me/insights').expect(200)).body;
      expect(apr).toMatchObject({ year: start, startMonth: 4, label: `${start}-${String(start + 1).slice(2)}` });
      // The months run April to March: today's month sits at (month - 4) mod 12.
      expect(apr.usage.me.months[0][(m - 4 + 12) % 12]).toBe(1);
      expect(apr.usage.me.months[0].reduce((a: number, b: number) => a + b, 0)).toBe(1);
      // ?year= is the leave year starting in that year: the next one has nothing yet.
      const next = (await api('emp', 'get', `/time/me/insights?year=${start + 1}`).expect(200)).body;
      expect(next).toMatchObject({ year: start + 1, label: `${start + 1}-${String(start + 2).slice(2)}` });
      expect(next.usage.me.types).toEqual([]);
    } finally {
      await inA((tx) => tx.setting.delete({ where: { id: s.id } }));
    }
  });

  it('negative: a team with one other shows no average; the company switch off hides the strip', async () => {
    expect((await api('solo', 'get', '/time/me/insights').expect(200)).body.compare.leaveDays).toEqual({ me: 0, team: null, teamSize: 1 });
    expect((await api('mgr2', 'get', '/time/me/insights').expect(200)).body.usage.team).toBeNull();
    const s = await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'leave.team_compare', value: 'off' } }));
    try {
      const r = (await api('emp', 'get', '/time/me/insights').expect(200)).body;
      expect(r.compare).toBeNull();
      expect(r.usage.me.types).toHaveLength(1);
    } finally {
      await inA((tx) => tx.setting.delete({ where: { id: s.id } }));
    }
    // No employee record in this company: not found.
    await api('admin', 'get', '/time/me/insights').expect(404);
  });

  // ------------------------------------------------------------------------------------------ 94

  it('94: files on my week; type and count checked; approvers open them once scanned; others get not found', async () => {
    const lines = [{ projectId: ids.project, activity: null, billable: false, minutes: [480, 0, 0, 0, 0, 0, 0] }];
    await api('emp', 'put', '/time/me/timesheet').send({ week, lines }).expect(want(200));
    const sheet = (await api('emp', 'get', `/time/me/timesheet?week=${week}`).expect(200)).body.sheet.id as string;
    const add = (who: Who, data: Buffer, name: string) => api(who, 'post', `/time/me/timesheet/${sheet}/files`).attach('file', data, name);
    const first = (await add('emp', pdf, 'client-signoff.pdf').expect(201)).body.files;
    expect(first).toEqual([expect.objectContaining({ name: 'client-signoff.pdf', scanStatus: expect.stringMatching(/^(pending|clean)$/) })]);
    const fileId = first[0].id as string;
    expect((await api('emp', 'get', `/time/me/timesheet?week=${week}`).expect(200)).body.files).toHaveLength(1);
    // Negative: a file that is not what its name says; someone else's week; another company.
    expect((await add('emp', Buffer.from('MZ not a pdf'), 'evil.pdf').expect(400)).body.message).toMatch(/was not added/);
    await add('p1', pdf, 'x.pdf').expect(404);
    await add('adminB', pdf, 'x.pdf').expect(404);
    // Up to 5.
    for (let i = 2; i <= 5; i++) await add('emp', pdf, `page-${i}.pdf`).expect(201);
    expect((await add('emp', pdf, 'six.pdf').expect(409)).body.message).toBe('A week takes up to 5 files.');
    const extra = (await api('emp', 'get', `/time/me/timesheet?week=${week}`).expect(200)).body.files.at(-1).id as string;
    expect((await api('emp', 'delete', `/time/me/timesheet/${sheet}/files/${extra}`).expect(200)).body.files).toHaveLength(4);
    await api('p1', 'delete', `/time/me/timesheet/${sheet}/files/${fileId}`).expect(404);

    // Sent: the manager approves the week (a task); the summary says files are attached.
    await api('emp', 'post', '/time/me/timesheet/submit').send({ week }).expect(want(200));
    const wf = await inA((tx) => tx.timesheet.findUniqueOrThrow({ where: { id: sheet } }).then((s) => tx.wfRequest.findUniqueOrThrow({ where: { id: s.wfRequestId! } })));
    expect(JSON.stringify(wf.summary)).toContain('4 attached');
    const open = (who: Who) => api(who, 'get', `/time/timesheets/${sheet}/files/${fileId}`);
    // A file not scanned yet: nobody opens it.
    const waiting = await inA(async (tx) => {
      const f = await tx.file.create({ data: { organizationId: org.A.id, area: 'timesheet', storageRef: `org/${org.A.id}/timesheet/none`, fileName: 'waiting.pdf', mime: 'application/pdf', size: 10, sha256: '0'.repeat(64), uploadedBy: users.emp, uploadedVia: 'self' } });
      await tx.timesheetFile.create({ data: { organizationId: org.A.id, timesheetId: sheet, fileId: f.id } });
      return f.id;
    });
    expect((await api('mgr', 'get', `/time/timesheets/${sheet}/files/${waiting}`).expect(400)).body.message).toMatch(/still being checked/);
    // The upload itself: no scanner runs in the e2e app, so mark it clean as the scanner would (as contract-labour and expenses do).
    await inA((tx) => tx.file.updateMany({ where: { id: fileId, scanStatus: 'pending' }, data: { scanStatus: 'clean', scannedAt: new Date() } }));
    const got = await open('mgr').buffer(true).parse((res, cb) => { const chunks: Buffer[] = []; res.on('data', (c: Buffer) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks))); }).expect(200);
    expect((got.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expect(got.headers['content-type']).toBe('application/pdf');
    expect(await inA((tx) => tx.auditLog.count({ where: { entityType: 'timesheet', entityId: sheet, action: 'timesheet.file_opened' } }))).toBe(2); // every open is recorded, the one refused while unscanned too
    await api('emp', 'get', `/time/me/timesheet/${sheet}/files/${fileId}`).expect(200);
    // Negative: a peer, another manager, another company: not found.
    for (const who of ['p1', 'mgr2', 'adminB'] as const) await open(who).expect(404);
    // 3012: the Approvals inbox names the week, and its approver lists the files (the same check); others: not found.
    const item = ((await api('mgr', 'get', '/workflow/approvals/inbox').expect(200)).body as { requestId: string; subject: { type: string; id: string } | null }[]).find((x) => x.requestId === wf.id);
    expect(item?.subject).toEqual({ type: 'timesheet', id: sheet });
    const listed = (await api('mgr', 'get', `/time/timesheets/${sheet}/files`).expect(200)).body.files as { id: string; name: string; scanStatus: string }[];
    expect(listed.map((f) => f.name)).toEqual(expect.arrayContaining(['client-signoff.pdf', 'waiting.pdf']));
    for (const who of ['p1', 'mgr2', 'adminB', 'emp'] as const) await api(who, 'get', `/time/timesheets/${sheet}/files`).expect(404);
    // Approved: files stay, no more added or removed.
    await inA((tx) => tx.timesheet.update({ where: { id: sheet }, data: { status: 'approved' } }));
    await add('emp', pdf, 'late.pdf').expect(409);
    await api('emp', 'delete', `/time/me/timesheet/${sheet}/files/${fileId}`).expect(409);
    expect(await inA((tx) => tx.auditLog.count({ where: { entityType: 'timesheet', entityId: sheet, action: { in: ['timesheet.file_added', 'timesheet.file_removed'] } } }))).toBe(6);
  });
});
