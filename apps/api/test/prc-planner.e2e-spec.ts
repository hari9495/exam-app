import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { bootAdminApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { markSteppedUp } from './fixtures/step-up';

// Proctoring part 6 (PRC-14, PRC-09; answers 3231, 3232), end to end against the real database (forced RLS, the app
// role): the company's own proctor shifts against its online slots, and a drive's capacity plan. A plan above the
// platform threshold alerts YukthiX support (a console notice to the support desk's staff); nothing is blocked.
// Company B sees and changes nothing of company A.

describe('Proctoring part 6: proctor planner and drive capacity plan', () => {
  let adminApp: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  const send = jest.fn().mockResolvedValue({ success: true });
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const run = randomUUID().slice(0, 8);
  const PASSWORD = 'Corr3ct-Horse-Battery';
  type Who = 'adminA' | 'adminB' | 'writer' | 'proctor' | 'recruiter';
  const token = {} as Record<Who, string>;
  const users = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  let support = '';
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(http)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inOrg = <T>(o: string, fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
  const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

  const test = async (who: Who = 'adminA', q = 'qA') => {
    const exam = (await api(who, 'post', '/exams').send({ title: `PLN ${run} ${randomUUID().slice(0, 4)}` }).expect(201)).body.id as string;
    const section = (await api(who, 'post', `/exams/${exam}/sections`).send({ title: 'One' }).expect(201)).body.id;
    await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token[who]}`).send({ questionIds: [ids[q]] }).expect(200);
    await api(who, 'post', `/exams/${exam}/publish`).expect(201);
    return exam;
  };
  const slot = async (exam: string, seats: number, startsInHours = 72, who: Who = 'adminA', extra: Record<string, unknown> = {}) =>
    (await api(who, 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(startsInHours), endsAt: hoursFromNow(startsInHours + 1.5), seats, ...extra }).expect(201)).body.id as string;
  const setBooked = (id: string, booked: number) => inOrg(org.A.id, (tx) => tx.assessmentSlot.update({ where: { id }, data: { booked } }));

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send }));
    http = adminApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `pln-plan-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1000 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `PLN ${k} ${run}`, slug: `pln-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const hash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['writer', 'A', 'panel', ['asmt.test.manage']],
      ['proctor', 'A', 'panel', ['asmt.proctor']],
      ['recruiter', 'A', 'panel', ['ats.candidate.manage']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k];
      const permissionProfileId = keys ? (await inOrg(o.id, (tx) => tx.permissionProfile.create({ data: { organizationId: o.id, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await inOrg(o.id, (tx) => tx.user.create({ data: { organizationId: o.id, email: `${who}-${run}@pln.test`, name: `${who} ${run}`, passwordHash: hash, role, permissionProfileId } }))).id;
      token[who] = (await request(http).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `${who}-${run}@pln.test`, password: PASSWORD }).expect(200)).body.accessToken;
      await markSteppedUp(tenantPrisma, token[who]);
    }
    for (const [k, who] of [['A', 'adminA'], ['B', 'adminB']] as const)
      ids[`q${k}`] = (await asApproved(await api(who, 'post', '/questions').send({ type: 'single_mcq', text: `Capital ${k} ${run}?`, difficulty: 'easy', marks: 10, options: [{ text: 'Yes', isCorrect: true }, { text: 'No', isCorrect: false }] }).expect(201))).body.id;
    // A YukthiX support agent (the support desk key through the support_agent staff role).
    support = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const u = await tx.user.create({ data: { organizationId: null, email: `support-${run}@yukthix.test`, name: `Support ${run}`, passwordHash: hash, role: 'super_admin' } });
      return u.id;
    });
    // The app role never writes staff roles; the owner connection does (as console-staff-roles does).
    const owner = new PrismaClient({ datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } } });
    try {
      await owner.$transaction([owner.$executeRawUnsafe(`SELECT set_config('app.is_super_admin', 'on', true)`), owner.$executeRawUnsafe(`INSERT INTO platform_staff_roles (user_id, role) VALUES ($1::uuid, 'support_agent')`, support)]);
    } finally {
      await owner.$disconnect();
    }
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        for (const o of [org.A.id, org.B.id]) {
          await tx.exam.deleteMany({ where: { organizationId: o } });
          await tx.question.deleteMany({ where: { organizationId: o } });
          await tx.walkInGroup.deleteMany({ where: { organizationId: o } });
        }
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: [...all, support] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await adminApp.close();
  });

  it('a test writer rosters the company\'s own proctors on an online slot; the planner shows need and gap; negative: centre slot, non-proctor, duplicate', async () => {
    const exam = await test();
    ids.exam = exam;
    const s = await slot(exam, 36, 72);
    ids.slot = s;
    await setBooked(s, 30);
    const from = istDay(hoursFromNow(72));
    const week = (await api('writer', 'get', `/asmt/proctor-planner?from=${from}`).expect(200)).body;
    expect(week.ratio).toBe(12);
    expect(week.proctors.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining([users.proctor, users.writer, users.adminA]));
    expect(week.proctors.map((p: { id: string }) => p.id)).not.toContain(users.recruiter);
    expect(week.slots.find((x: { id: string }) => x.id === s)).toMatchObject({ needsProctors: true, need: 3, shifts: [], missedStart: false });
    // The slot calendar marks it short of proctors until enough are on shift.
    const cal = () => api('writer', 'get', `/asmt/slots?from=${from}`).expect(200).then((r) => r.body.slots.find((x: { id: string }) => x.id === s));
    expect((await cal()).shortOfProctors).toBe(true);
    ids.shift = (await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.proctor }).expect(201)).body.id;
    await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.writer }).expect(201);
    await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.adminA }).expect(201);
    expect((await cal()).shortOfProctors).toBe(false);
    const after = (await api('proctor', 'get', `/asmt/proctor-planner?from=${from}`).expect(200)).body.slots.find((x: { id: string }) => x.id === s);
    expect(after.shifts.map((x: { userId: string }) => x.userId).sort()).toEqual([users.adminA, users.proctor, users.writer].sort());
    // Negative: the same person twice, someone who may not proctor, a centre slot, a proctor changing shifts, other keys.
    await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.proctor }).expect(409);
    expect((await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.recruiter }).expect(400)).body.message).toBe('Choose someone who may proctor.');
    const hall = (await api('adminA', 'post', '/asmt/centres').send({ name: `Hall ${run}`, address: 'FC Road, Pune', rooms: 1, seats: 40 }).expect(201)).body.id;
    const atHall = await slot(exam, 20, 96, 'adminA', { centreId: hall });
    await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: atHall, userId: users.proctor }).expect(400);
    await api('proctor', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.proctor }).expect(403);
    await api('recruiter', 'get', `/asmt/proctor-planner?from=${from}`).expect(403);
    // Removing a shift: once; it shows short again.
    await api('writer', 'post', `/asmt/proctor-planner/shifts/${ids.shift}/remove`).expect(200);
    await api('writer', 'post', `/asmt/proctor-planner/shifts/${ids.shift}/remove`).expect(404);
    expect((await cal()).shortOfProctors).toBe(true);
    const audit = await inOrg(org.A.id, (tx) => tx.auditLog.findMany({ where: { entityId: s, action: { startsWith: 'asmt.proctor_shift.' } }, select: { action: true } }));
    expect(audit.map((a) => a.action).sort()).toEqual(['asmt.proctor_shift.added', 'asmt.proctor_shift.added', 'asmt.proctor_shift.added', 'asmt.proctor_shift.removed']);
  });

  it('negative: company B sees none of company A\'s slots or shifts and cannot change them (404)', async () => {
    const from = istDay(hoursFromNow(72));
    expect((await api('adminB', 'get', `/asmt/proctor-planner?from=${from}`).expect(200)).body.slots.map((x: { id: string }) => x.id)).not.toContain(ids.slot);
    await api('adminB', 'post', '/asmt/proctor-planner/shifts').send({ slotId: ids.slot, userId: users.adminB }).expect(404);
    const live = await inOrg(org.A.id, (tx) => tx.proctorShift.findFirst({ where: { slotId: ids.slot, removedAt: null }, select: { id: true } }));
    await api('adminB', 'post', `/asmt/proctor-planner/shifts/${live!.id}/remove`).expect(404);
  });

  it('a missed start shows when nobody on shift opened the live console within 10 minutes', async () => {
    const s = await slot(ids.exam, 24, 48);
    await api('writer', 'post', '/asmt/proctor-planner/shifts').send({ slotId: s, userId: users.proctor }).expect(201);
    // Move the slot to have started 20 minutes ago (the API only adds slots ahead).
    const startsAt = new Date(Date.now() - 20 * 60_000);
    await inOrg(org.A.id, (tx) => tx.assessmentSlot.update({ where: { id: s }, data: { startsAt, endsAt: new Date(Date.now() + 60 * 60_000), booked: 10 } }));
    const look = async () => (await api('writer', 'get', `/asmt/proctor-planner?from=${istDay(startsAt.toISOString())}`).expect(200)).body.slots.find((x: { id: string }) => x.id === s);
    expect((await look()).missedStart).toBe(true);
    // The rostered proctor opened the console at the start: no longer missed.
    await inOrg(org.A.id, (tx) => tx.auditLog.create({ data: { organizationId: org.A.id, actorUserId: users.proctor, action: 'asmt.live_console.opened', entityType: 'exam', entityId: ids.exam, createdAt: new Date(startsAt.getTime() + 2 * 60_000) } }));
    expect((await look()).missedStart).toBe(false);
  });

  it('a drive capacity plan: waves worked out, over-capacity shown, support alerted above the threshold, sessions from waves; negative: bad fields, company B', async () => {
    const group = (await api('adminA', 'post', '/walk-in-groups').send({ name: `Campus ${run}` }).expect(201)).body.id as string;
    ids.group = group;
    const empty = (await api('writer', 'get', `/asmt/drives/${group}/capacity`).expect(200)).body;
    expect(empty).toMatchObject({ plan: null, waves: [], limits: { threshold: 1000, waveCapacity: 1500 }, sessions: 0 });
    // Negative: bad fields come back as field messages; nothing saved.
    const bad = (await api('writer', 'put', `/asmt/drives/${group}/capacity`).send({ expected: 100, perWave: 500, gapMinutes: 90, firstWaveAt: hoursFromNow(240) }).expect(400)).body;
    expect(bad.errors.perWave).toBe('A wave cannot be bigger than the expected candidates.');
    await api('writer', 'put', `/asmt/drives/${group}/capacity`).send({ expected: 500, perWave: 250, gapMinutes: 45, firstWaveAt: hoursFromNow(240) }).expect(400);
    // A small plan: saved, no alert.
    const notices = () => tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: false, userId: support }, (tx) => tx.staffNotice.findMany({ where: { recipientUserId: support, kind: 'capacity_plan_over' }, select: { title: true, body: true } }));
    await api('writer', 'put', `/asmt/drives/${group}/capacity`).send({ expected: 600, perWave: 300, gapMinutes: 60, firstWaveAt: hoursFromNow(240) }).expect(200);
    expect(await notices()).toEqual([]);
    // Above the threshold, a wave above the reserved capacity: saved (never blocked), shown, and support is told.
    send.mockClear();
    const first = hoursFromNow(240);
    const v = (await api('writer', 'put', `/asmt/drives/${group}/capacity`).send({ expected: 3600, perWave: 1800, gapMinutes: 90, firstWaveAt: first }).expect(200)).body;
    expect(v.plan).toMatchObject({ expected: 3600, perWave: 1800, gapMinutes: 90 });
    expect(v.waves.map((w: { size: number }) => w.size)).toEqual([1800, 1800]);
    expect(v.waves[1].startsAt).toBe(new Date(Date.parse(first) + 90 * 60_000).toISOString());
    const n = await notices();
    expect(n).toHaveLength(1);
    expect(n[0]!.title).toBe(`Big drive planned: PLN A ${run}, Campus ${run}`);
    expect(n[0]!.body).toMatch(/3,600 candidates expected \(above 1,000\)\. Wave 1: 1,800 at .*; Wave 2: 1,800 at .*\. 2 wave\(s\) above the 1,500 reserved\./);
    expect(send.mock.calls.some(([m]) => m.to === `support-${run}@yukthix.test`)).toBe(true);
    // Sessions from the waves: one per wave, once.
    expect((await api('writer', 'post', `/asmt/drives/${group}/capacity/sessions`).expect(200)).body).toEqual({ created: 2 });
    const sessions = await inOrg(org.A.id, (tx) => tx.driveSession.findMany({ where: { walkInGroupId: group }, orderBy: { startsAt: 'asc' }, select: { name: true, startsAt: true } }));
    expect(sessions.map((s) => s.name)).toEqual(['Wave 1', 'Wave 2']);
    expect((await api('writer', 'post', `/asmt/drives/${group}/capacity/sessions`).expect(400)).body.message).toMatch(/already has a session in a wave's time \(Wave 1\)/);
    expect((await api('writer', 'get', `/asmt/drives/${group}/capacity`).expect(200)).body.sessions).toBe(2);
    // Negative: company B and other keys.
    await api('adminB', 'get', `/asmt/drives/${group}/capacity`).expect(404);
    await api('adminB', 'put', `/asmt/drives/${group}/capacity`).send({ expected: 10, perWave: 10, gapMinutes: 60, firstWaveAt: first }).expect(404);
    await api('adminB', 'post', `/asmt/drives/${group}/capacity/sessions`).expect(404);
    await api('proctor', 'get', `/asmt/drives/${group}/capacity`).expect(403);
    expect((await inOrg(org.A.id, (tx) => tx.driveCapacityPlan.findUniqueOrThrow({ where: { walkInGroupId: group } }))).expected).toBe(3600);
  });

  it('negative: without a saved plan there are no sessions to create', async () => {
    const group = (await api('adminA', 'post', '/walk-in-groups').send({ name: `Empty ${run}` }).expect(201)).body.id as string;
    expect((await api('writer', 'post', `/asmt/drives/${group}/capacity/sessions`).expect(400)).body.message).toBe('Save the plan first.');
  });
});
