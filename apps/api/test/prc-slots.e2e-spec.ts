import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { markSteppedUp } from './fixtures/step-up';
import { consentBody } from './fixtures/consent';

// Proctoring part 4 (answers 3197, 3201, 3202; proctoring-design.md §3.6), end to end against the real database (forced
// RLS, the app role): slots and bookings. Two candidates on the last seat at once: one gets it. A change frees the old
// seat, within the company's limits. Cancel and move tell the candidates. A test with slots starts only in the booked
// slot. Company B and other keys see nothing.

describe('Proctoring part 4: slots and booking', () => {
  let adminApp: INestApplication;
  let runtimeApp: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let runtimeHttp: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  const send = jest.fn().mockResolvedValue({ success: true });
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const run = randomUUID().slice(0, 8);
  const PASSWORD = 'Corr3ct-Horse-Battery';
  type Who = 'adminA' | 'adminB' | 'writer' | 'proctor';
  const token = {} as Record<Who, string>;
  const users = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(http)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const cand = (ct: string, method: 'get' | 'post', path: string) => request(runtimeHttp)[method](`/api/v1${path}`).set('Authorization', `Bearer ${ct}`);
  const inOrg = <T>(o: string, fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const MSG = 'The hall is closed for repairs that day.';
  const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

  /** A published test with one question, in company A unless said. */
  const test = async (o: 'A' | 'B' = 'A', who: Who = 'adminA') => {
    const exam = (await api(who, 'post', '/exams').send({ title: `SLT ${run} ${randomUUID().slice(0, 4)}` }).expect(201)).body.id as string;
    const section = (await api(who, 'post', `/exams/${exam}/sections`).send({ title: 'One' }).expect(201)).body.id;
    await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token[who]}`).send({ questionIds: [ids[`q${o}`]] }).expect(200);
    await api(who, 'post', `/exams/${exam}/publish`).expect(201);
    return exam;
  };
  /** A signed-in candidate invited to the test. */
  const candidate = async (exam: string, who: Who = 'adminA') => {
    const c = (await api(who, 'post', '/candidates').send({ email: `c-${randomUUID().slice(0, 8)}@slt.test`, name: 'Asha' }).expect(201)).body.id;
    const inv = (await api(who, 'post', `/exams/${exam}/invitations`).send({ candidateIds: [c] }).expect(201)).body.created[0];
    const ct = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: inv.token }).expect(200)).body.accessToken as string;
    return { invitation: inv.id as string, ct };
  };
  const slot = async (exam: string, seats: number, startsInHours = 72, who: Who = 'adminA') =>
    (await api(who, 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(startsInHours), endsAt: hoursFromNow(startsInHours + 1.5), seats }).expect(201)).body.id as string;
  const booked = (id: string) => inOrg(org.A.id, (tx) => tx.assessmentSlot.findUniqueOrThrow({ where: { id }, select: { booked: true, seats: true } }));

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send }));
    ({ app: runtimeApp } = await bootRuntimeApp());
    http = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `slt-plan-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1000 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `SLT ${k}`, slug: `slt-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const hash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['writer', 'A', 'panel', ['asmt.test.manage']],
      ['proctor', 'A', 'panel', ['asmt.proctor']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k];
      const permissionProfileId = keys ? (await inOrg(o.id, (tx) => tx.permissionProfile.create({ data: { organizationId: o.id, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await inOrg(o.id, (tx) => tx.user.create({ data: { organizationId: o.id, email: `${who}-${run}@slt.test`, name: `${who} ${run}`, passwordHash: hash, role, permissionProfileId } }))).id;
      token[who] = (await request(http).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `${who}-${run}@slt.test`, password: PASSWORD }).expect(200)).body.accessToken;
      await markSteppedUp(tenantPrisma, token[who]);
    }
    for (const [k, who] of [['A', 'adminA'], ['B', 'adminB']] as const)
      ids[`q${k}`] = (await asApproved(await api(who, 'post', '/questions').send({ type: 'single_mcq', text: `Capital ${k} ${run}?`, difficulty: 'easy', marks: 10, options: [{ text: 'Yes', isCorrect: true }, { text: 'No', isCorrect: false }] }).expect(201))).body.id;
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        for (const o of [org.A.id, org.B.id]) {
          await tx.exam.deleteMany({ where: { organizationId: o } });
          await tx.question.deleteMany({ where: { organizationId: o } });
          await tx.candidate.deleteMany({ where: { organizationId: o } });
        }
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: all } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await adminApp.close();
    await runtimeApp.close();
  });

  it('a test writer adds slots and sees the week; negative: a past slot, other keys, and company B see nothing', async () => {
    const exam = await test();
    await api('writer', 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(-2), endsAt: hoursFromNow(-1), seats: 10 }).expect(400);
    const id = await slot(exam, 10, 72, 'writer');
    const from = new Date(Date.now() + 72 * 3_600_000 + 330 * 60_000).toISOString().slice(0, 10);
    const week = (await api('writer', 'get', `/asmt/slots?from=${from}`).expect(200)).body as { slots: { id: string; seats: number; booked: number }[] };
    expect(week.slots.find((s) => s.id === id)).toMatchObject({ seats: 10, booked: 0 });
    await api('proctor', 'get', `/asmt/slots?from=${from}`).expect(403);
    expect((await api('adminB', 'get', `/asmt/slots?from=${from}`).expect(200)).body.slots.map((s: { id: string }) => s.id)).not.toContain(id);
    await api('adminB', 'post', `/asmt/slots/${id}/seats`).send({ seats: 20 }).expect(404);
    await api('adminB', 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(72), endsAt: hoursFromNow(73), seats: 5 }).expect(404);
    expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.assessmentSlot.count({ where: { id } }))).toBe(0);
    const audit = await inOrg(org.A.id, (tx) => tx.auditLog.findFirstOrThrow({ where: { entityId: id, action: 'asmt.slot.created' } }));
    expect(audit.actorUserId).toBe(users.writer);
  });

  it('two candidates booking the last seat at once: one gets it, the other is told it filled up', async () => {
    const exam = await test();
    const id = await slot(exam, 1);
    const [a, b] = await Promise.all([candidate(exam), candidate(exam)]);
    const res = await Promise.all([cand(a.ct, 'post', '/attempt/slots/book').send({ slotId: id }), cand(b.ct, 'post', '/attempt/slots/book').send({ slotId: id })]);
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(res.find((r) => r.status === 409)!.body.message).toMatch(/filled up/);
    expect(await booked(id)).toEqual({ booked: 1, seats: 1 });
    expect(await inOrg(org.A.id, (tx) => tx.slotBooking.count({ where: { slotId: id, status: 'booked' } }))).toBe(1);
  });

  it('a change frees the old seat; negative: over the limit, after the cutoff, a cancelled slot, another test, another candidate', async () => {
    const exam = await test();
    const [s1, s2, s3] = [await slot(exam, 5), await slot(exam, 5, 96), await slot(exam, 5, 120)];
    const c = await candidate(exam);
    const view = (await cand(c.ct, 'post', '/attempt/slots/book').send({ slotId: s1 }).expect(200)).body;
    expect(view).toMatchObject({ uses: true, booked: { slotId: s1 }, changesLeft: 2, maxChanges: 2, cutoffHours: 24 });
    expect((await cand(c.ct, 'post', '/attempt/slots/book').send({ slotId: s2 }).expect(200)).body.changesLeft).toBe(1);
    expect(await booked(s1)).toMatchObject({ booked: 0 });
    expect(await booked(s2)).toMatchObject({ booked: 1 });
    // The company allows one change: the second is refused.
    await api('adminA', 'put', '/org/settings').send({ key: 'asmt.slot_changes', scopeType: 'tenant', value: '1' }).expect(200);
    expect((await cand(c.ct, 'post', '/attempt/slots/book').send({ slotId: s3 }).expect(400)).body.message).toMatch(/changed your slot 1 time/);
    await api('adminA', 'put', '/org/settings').send({ key: 'asmt.slot_changes', scopeType: 'tenant', value: '2' }).expect(200);
    // Inside the cutoff (24 h): no change.
    const near = await slot(exam, 5, 30);
    const d = await candidate(exam);
    await cand(d.ct, 'post', '/attempt/slots/book').send({ slotId: near }).expect(200);
    await inOrg(org.A.id, (tx) => tx.assessmentSlot.update({ where: { id: near }, data: { startsAt: hoursFromNow(10), endsAt: hoursFromNow(11.5) } }));
    expect((await cand(d.ct, 'post', '/attempt/slots/book').send({ slotId: s3 }).expect(400)).body.message).toMatch(/closes 24 hours before/);
    // A slot of another test, or another company's, is not offered.
    const other = await slot(await test(), 5);
    await cand(d.ct, 'post', '/attempt/slots/book').send({ slotId: other }).expect(404);
    const otherB = await slot(await test('B', 'adminB'), 5, 72, 'adminB');
    await cand(d.ct, 'post', '/attempt/slots/book').send({ slotId: otherB }).expect(404);
    // The candidate sees only their own booking.
    expect((await cand(d.ct, 'get', '/attempt/slots').expect(200)).body.booked.slotId).toBe(near);
  });

  it('cancel and move tell the candidates; seats never below the booked count; the bookings follow', async () => {
    const exam = await test();
    const [from, to] = [await slot(exam, 3), await slot(exam, 3, 96)];
    const people = [await candidate(exam), await candidate(exam)];
    for (const p of people) await cand(p.ct, 'post', '/attempt/slots/book').send({ slotId: from }).expect(200);
    expect((await api('adminA', 'post', `/asmt/slots/${from}/seats`).send({ seats: 1 }).expect(409)).body.message).toMatch(/2 seats are already booked/);
    await api('adminA', 'post', `/asmt/slots/${from}/seats`).send({ seats: 2 }).expect(200);
    await api('adminA', 'post', `/asmt/slots/${from}/move`).send({ toSlotId: to, message: 'short' }).expect(400);
    send.mockClear();
    expect((await api('adminA', 'post', `/asmt/slots/${from}/move`).send({ toSlotId: to, message: MSG }).expect(200)).body).toEqual({ moved: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(String(send.mock.calls[0][0].html)).toContain(MSG);
    expect(await booked(from)).toMatchObject({ booked: 0 });
    expect(await booked(to)).toMatchObject({ booked: 2 });
    // A company move does not use up the candidate's own changes.
    expect((await cand(people[0]!.ct, 'get', '/attempt/slots').expect(200)).body).toMatchObject({ booked: { slotId: to }, changesLeft: 2 });
    send.mockClear();
    expect((await api('adminA', 'post', `/asmt/slots/${to}/cancel`).send({ message: MSG }).expect(200)).body).toEqual({ cancelled: true, told: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect((await cand(people[0]!.ct, 'get', '/attempt/slots').expect(200)).body.booked).toBeNull();
    await cand(people[0]!.ct, 'post', '/attempt/slots/book').send({ slotId: to }).expect(404);
    await api('adminA', 'post', `/asmt/slots/${to}/cancel`).send({ message: MSG }).expect(409);
    const actions = await inOrg(org.A.id, (tx) => tx.auditLog.findMany({ where: { entityId: { in: [from, to] } }, select: { action: true } }));
    expect(actions.map((a) => a.action)).toEqual(expect.arrayContaining(['asmt.slot.seats_changed', 'asmt.slot.bookings_moved', 'asmt.slot.cancelled']));
  });

  it('a test with slots starts only in the booked slot; negative: before booking, before the slot', async () => {
    const exam = await test();
    const id = await slot(exam, 5);
    const c = await candidate(exam);
    expect((await cand(c.ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, c.ct)) }).expect(400)).body.message).toBe('Book a slot for this test first.');
    await cand(c.ct, 'post', '/attempt/slots/book').send({ slotId: id }).expect(200);
    expect((await cand(c.ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, c.ct)) }).expect(400)).body.message).toMatch(/has not started yet/);
    await inOrg(org.A.id, (tx) => tx.assessmentSlot.update({ where: { id }, data: { startsAt: hoursFromNow(-0.1), endsAt: hoursFromNow(1.4) } }));
    await cand(c.ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, c.ct)) }).expect(201);
    // Started: the slot can no longer change.
    await cand(c.ct, 'post', '/attempt/slots/book').send({ slotId: await slot(exam, 5) }).expect(409);
    // A test without slots is unchanged.
    const plain = await candidate(await test());
    expect((await cand(plain.ct, 'get', '/attempt/slots').expect(200)).body.uses).toBe(false);
    await cand(plain.ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, plain.ct)) }).expect(201);
  });
});
