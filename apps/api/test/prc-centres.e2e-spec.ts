import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { markSteppedUp } from './fixtures/step-up';
import { consentBody } from './fixtures/consent';
import type Redis from 'ioredis';
import { LOGIN_PROTECTION_REDIS } from '../src/auth/login-protection.service';
import { todayIst } from '../src/org-structure/org-validation';
import { dayRange } from '../src/assessments/centres/centre-rules';

// Proctoring part 5 (answers 3176, 3192, 3196, 3198, 3200; proctoring-design.md §3.1, §3.5), end to end against the real
// database (forced RLS, the app role): centres, their invigilator lists, the board and seat plan, and the invigilator
// portal on the shared portal_sessions table. An invigilator reaches only their centre, today, while on the list;
// codes never say who is on a list. Company B and other keys see nothing.

describe('Proctoring part 5: centres and invigilators', () => {
  let adminApp: INestApplication;
  let runtimeApp: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let runtimeHttp: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  let redis: Redis;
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
    const exam = (await api(who, 'post', '/exams').send({ title: `CTR ${run} ${randomUUID().slice(0, 4)}` }).expect(201)).body.id as string;
    const section = (await api(who, 'post', `/exams/${exam}/sections`).send({ title: 'One' }).expect(201)).body.id;
    await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token[who]}`).send({ questionIds: [ids[`q${o}`]] }).expect(200);
    await api(who, 'post', `/exams/${exam}/publish`).expect(201);
    return exam;
  };
  /** A signed-in candidate invited to the test. */
  const candidate = async (exam: string, who: Who = 'adminA') => {
    const c = (await api(who, 'post', '/candidates').send({ email: `c-${randomUUID().slice(0, 8)}@ctr.test`, name: 'Asha' }).expect(201)).body.id;
    const inv = (await api(who, 'post', `/exams/${exam}/invitations`).send({ candidateIds: [c] }).expect(201)).body.created[0];
    const ct = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: inv.token }).expect(200)).body.accessToken as string;
    return { invitation: inv.id as string, ct };
  };
  const slot = async (exam: string, seats: number, startsInHours = 72, who: Who = 'adminA') =>
    (await api(who, 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(startsInHours), endsAt: hoursFromNow(startsInHours + 1.5), seats }).expect(201)).body.id as string;
  const booked = (id: string) => inOrg(org.A.id, (tx) => tx.assessmentSlot.findUniqueOrThrow({ where: { id }, select: { booked: true, seats: true } }));

  const portal = (method: 'get' | 'post', path: string, t?: string, slug = org.A.slug) => {
    const r = request(http)[method](`/api/v1/public/invigilator-portal/${slug}${path}`);
    return t ? r.set('X-Invigilator-Portal', t) : r;
  };
  /** The resend cooldown of an email (the OTP service's own key), cleared between deliberate sign-ins. */
  const cool = (email: string, o = org.A.id) => {
    const id = createHash('sha256').update(`invigilator-portal:${o}:${email}`).digest('hex');
    return redis.del(`auth:otp:cool:${id}`, `auth:otp:sends:${id}`);
  };
  /** Ask for a code and read it from the (mocked) email; '' when none was sent. */
  const codeFor = async (email: string, slug = org.A.slug, o = org.A.id) => {
    send.mockClear();
    await cool(email, o);
    expect((await portal('post', '/code', undefined, slug).send({ email }).expect(200)).body).toEqual({ sent: true });
    for (let i = 0; i < 20; i++) {
      const m = send.mock.calls.find(([x]) => x.to === email);
      if (m) return (m[0].subject as string).slice(0, 6);
      await new Promise((r) => setTimeout(r, 100));
    }
    return '';
  };
  const signIn = async (email: string) => (await portal('post', '/verify').send({ email, code: await codeFor(email) }).expect(200)).body.token as string;
  /** Move a slot to today, running now (the API only adds slots ahead). */
  const toToday = (id: string) => {
    const { start } = dayRange(todayIst());
    return inOrg(org.A.id, (tx) => tx.assessmentSlot.update({ where: { id }, data: { startsAt: new Date(Math.max(start.getTime(), Date.now() - 60_000)), endsAt: new Date(Date.now() + 2 * 3_600_000) } }));
  };
  const centre = async (name: string, seats = 40, who: Who = 'adminA') => (await api(who, 'post', '/asmt/centres').send({ name: `${name} ${run}`, address: 'FC Road, Pune 411004', rooms: 2, seats }).expect(201)).body.id as string;
  const centreSlot = async (exam: string, centreId: string, seats = 10) =>
    (await api('adminA', 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(72), endsAt: hoursFromNow(73.5), seats, centreId }).expect(201)).body.id as string;
  const RAVI = `ravi-${run}@ctr.test`;
  const LATA = `lata-${run}@ctr.test`;

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send }));
    ({ app: runtimeApp } = await bootRuntimeApp());
    http = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    redis = adminApp.get<Redis>(LOGIN_PROTECTION_REDIS);
    const stale = [...(await redis.keys('auth:otp:ip:*')), ...(await redis.keys('*invigilator-portal*'))];
    if (stale.length) await redis.del(...stale);
    planId = (await prisma.plan.create({ data: { name: `ctr-plan-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1000 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CTR ${k}`, slug: `ctr-${k.toLowerCase()}-${run}`, planId } });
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
      users[who] = (await inOrg(o.id, (tx) => tx.user.create({ data: { organizationId: o.id, email: `${who}-${run}@ctr.test`, name: `${who} ${run}`, passwordHash: hash, role, permissionProfileId } }))).id;
      token[who] = (await request(http).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `${who}-${run}@ctr.test`, password: PASSWORD }).expect(200)).body.accessToken;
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

  it('a test writer adds centres and invigilators; a slot at a centre fits its seats; negative: other keys and company B', async () => {
    const pune = await centre('Pune Hall', 40);
    ids.pune = pune;
    await api('writer', 'post', '/asmt/centres').send({ name: `Pune Hall ${run}`, address: 'Elsewhere', rooms: 1, seats: 10 }).expect(409);
    await api('writer', 'post', '/asmt/centres').send({ name: ' ', address: 'x', rooms: 1, seats: 10 }).expect(400);
    ids.ravi = (await api('writer', 'post', `/asmt/centres/${pune}/invigilators`).send({ name: 'Ravi Kumar', email: RAVI }).expect(201)).body.id;
    await api('writer', 'post', `/asmt/centres/${pune}/invigilators`).send({ name: 'Ravi again', email: RAVI.toUpperCase() }).expect(409);
    const list = (await api('writer', 'get', '/asmt/centres').expect(200)).body.centres as { id: string; invigilators: { email: string }[] }[];
    expect(list.find((c) => c.id === pune)?.invigilators.map((i) => i.email)).toEqual([RAVI]);
    await api('proctor', 'get', '/asmt/centres').expect(403);
    expect((await api('adminB', 'get', '/asmt/centres').expect(200)).body.centres.map((c: { id: string }) => c.id)).not.toContain(pune);
    await api('adminB', 'post', `/asmt/centres/${pune}`).send({ name: 'Taken', address: 'x', rooms: 1, seats: 5 }).expect(404);
    await api('adminB', 'post', `/asmt/centres/${pune}/invigilators`).send({ name: 'Spy', email: 'spy@b.test' }).expect(404);
    await api('adminB', 'get', `/asmt/centres/${pune}/board?day=${todayIst()}`).expect(404);
    await api('adminB', 'get', `/asmt/centres/${pune}/seat-plan.csv?day=${todayIst()}`).expect(404);
    // A slot at the centre: never more seats than the centre, and it shows the centre as its place.
    const exam = await test();
    ids.exam = exam;
    await api('adminA', 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(72), endsAt: hoursFromNow(73), seats: 41, centreId: pune }).expect(400);
    const s = await centreSlot(exam, pune, 10);
    const from = new Date(Date.now() + 72 * 3_600_000 + 330 * 60_000).toISOString().slice(0, 10);
    expect((await api('adminA', 'get', `/asmt/slots?from=${from}`).expect(200)).body.slots.find((x: { id: string }) => x.id === s)).toMatchObject({ centreId: pune, place: `Pune Hall ${run}` });
    // The centre cannot shrink below a slot ahead, nor be archived while slots are ahead.
    expect((await api('adminA', 'post', `/asmt/centres/${pune}`).send({ name: `Pune Hall ${run}`, address: 'FC Road', rooms: 2, seats: 5 }).expect(409)).body.message).toMatch(/has 10 seats/);
    expect((await api('adminA', 'post', `/asmt/centres/${pune}/archive`).expect(409)).body.message).toMatch(/1 slot is still ahead/);
    const B = await centre('B Hall', 10, 'adminB');
    await api('adminA', 'post', '/asmt/slots').send({ examId: exam, startsAt: hoursFromNow(72), endsAt: hoursFromNow(73), seats: 5, centreId: B }).expect(404);
    expect(await inOrg(org.B.id, (tx) => tx.testCentre.count({ where: { id: pune } }))).toBe(0);
  });

  it('the invigilator signs in by code (never telling who is listed) and sees only today at their centre: name, ref and seat', async () => {
    // A candidate books the centre slot, which then runs today; another books a slot at the same centre tomorrow.
    const today = await centreSlot(ids.exam!, ids.pune!, 10);
    const tomorrow = await centreSlot(ids.exam!, ids.pune!, 10);
    const a = await candidate(ids.exam!);
    const b = await candidate(ids.exam!);
    await cand(a.ct, 'post', '/attempt/slots/book').send({ slotId: today }).expect(200);
    await cand(b.ct, 'post', '/attempt/slots/book').send({ slotId: tomorrow }).expect(200);
    expect((await cand(a.ct, 'get', '/attempt/slots').expect(200)).body.booked.place).toBe(`Pune Hall ${run}, FC Road, Pune 411004`);
    await toToday(today);
    ids.today = today;
    ids.a = a.invitation;
    ids.act = a.ct;
    ids.tomorrowBooking = (await inOrg(org.A.id, (tx) => tx.slotBooking.findFirstOrThrow({ where: { invitationId: b.invitation, status: 'booked' } }))).id;
    // Not listed, and listed only at a centre with no slots today: the same answer, and no email.
    expect(await codeFor(`nobody-${run}@ctr.test`)).toBe('');
    const hosur = await centre('Hosur Hall', 20);
    await api('adminA', 'post', `/asmt/centres/${hosur}/invigilators`).send({ name: 'Lata', email: LATA }).expect(201);
    expect(await codeFor(LATA)).toBe('');
    // Company B's invigilator asking at company A's address gets nothing either.
    const bHall = (await api('adminB', 'get', '/asmt/centres').expect(200)).body.centres[0].id as string;
    await api('adminB', 'post', `/asmt/centres/${bHall}/invigilators`).send({ name: 'B person', email: `bp-${run}@ctr.test` }).expect(201);
    expect(await codeFor(`bp-${run}@ctr.test`)).toBe('');
    // Ravi: a code, a wrong one is 401, the right one gives a session kept only as a hash.
    const code = await codeFor(RAVI);
    expect(code).toMatch(/^\d{6}$/);
    await portal('post', '/verify').send({ email: RAVI, code: code === '000000' ? '111111' : '000000' }).expect(401);
    const t = (await portal('post', '/verify').send({ email: RAVI, code }).expect(200)).body.token as string;
    ids.token = t;
    const row = await inOrg(org.A.id, (tx) => tx.portalSession.findFirstOrThrow({ where: { subjectId: ids.ravi } }));
    expect(row).toMatchObject({ kind: 'invigilator', organizationId: org.A.id, revokedAt: null });
    expect(row.tokenHash).toHaveLength(64);
    expect(row.tokenHash).not.toBe(t);
    await portal('get', '/me').expect(401);
    await portal('get', '/me', 'not-a-token').expect(401);
    // The token is no good at another company's address.
    await portal('get', '/me', t, org.B.slug).expect(401);
    const me = (await portal('get', '/me', t).expect(200)).body;
    expect(me).toMatchObject({ you: 'Ravi Kumar', centre: { name: `Pune Hall ${run}` }, day: todayIst() });
    expect((await api('writer', 'get', '/asmt/centres').expect(200)).body.centres.find((c: { id: string }) => c.id === ids.pune).slotsToday).toBe(1);
    expect(me.slots.map((s: { id: string }) => s.id)).toEqual([today]);
    expect(me.slots[0].candidates).toEqual([{ bookingId: expect.any(String), name: 'Asha', ref: expect.stringMatching(/^[0-9A-F]{8}$/), seat: null, status: null, idCheck: null, started: false }]);
    expect(JSON.stringify(me)).not.toMatch(/@ctr\.test|email|photo/i);
    ids.booking = me.slots[0].candidates[0].bookingId;
  });

  it('roll call, seat and the ID check (no image), audited; negative: a reason is needed, another day or centre is not found', async () => {
    const t = ids.token!;
    // The ID seen at the desk also marks the candidate present.
    await portal('post', `/bookings/${ids.booking}/id-check`, t).send({ result: 'seen' }).expect(200);
    expect(await inOrg(org.A.id, (tx) => tx.slotCheckin.findFirstOrThrow({ where: { bookingId: ids.booking }, select: { status: true, idCheck: true } }))).toEqual({ status: 'present', idCheck: 'seen' });
    await portal('post', `/bookings/${ids.booking}/mark`, t).send({ status: 'present', seat: 'B-12' }).expect(200);
    await portal('post', `/bookings/${ids.booking}/mark`, t).send({ status: 'asleep' }).expect(400);
    expect((await portal('post', `/bookings/${ids.booking}/id-check`, t).send({ result: 'refused', reason: 'no' }).expect(400)).body.message).toMatch(/at least 10 characters/);
    await portal('post', `/bookings/${ids.booking}/id-check`, t).send({ result: 'admitted', reason: 'Photo is ten years old; face and name match.' }).expect(200);
    const c = await inOrg(org.A.id, (tx) => tx.slotCheckin.findFirstOrThrow({ where: { bookingId: ids.booking } }));
    expect(c).toMatchObject({ status: 'present', seat: 'B-12', idCheck: 'admitted', idReason: 'Photo is ten years old; face and name match.' });
    // The board shows the same, and the seat plan CSV.
    const board = (await api('writer', 'get', `/asmt/centres/${ids.pune}/board?day=${todayIst()}`).expect(200)).body;
    expect(board.slots.find((s: { id: string }) => s.id === ids.today).candidates[0]).toMatchObject({ seat: 'B-12', status: 'present', idCheck: 'admitted' });
    const csv = await api('writer', 'get', `/asmt/centres/${ids.pune}/seat-plan.csv?day=${todayIst()}`).expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toMatch(/^Slot,Seat,Candidate,Ref,Attendance,Photo ID/);
    expect(csv.text).toMatch(/B-12,Asha,[0-9A-F]{8},present,admitted/);
    expect(csv.text).not.toMatch(/@ctr\.test/);
    // Tomorrow's booking at the same centre, and a booking at another company, are not found.
    await portal('post', `/bookings/${ids.tomorrowBooking}/mark`, t).send({ status: 'present' }).expect(404);
    await portal('post', `/bookings/${randomUUID()}/mark`, t).send({ status: 'present' }).expect(404);
    const audit = await inOrg(org.A.id, (tx) => tx.auditLog.findMany({ where: { entityId: ids.booking }, select: { action: true, metadataJson: true } }));
    expect(audit.map((x) => x.action)).toEqual(expect.arrayContaining(['asmt.checkin.marked', 'asmt.checkin.id_checked']));
  });

  it('an incident goes to the integrity log once the test has started; negative: before it starts', async () => {
    const t = ids.token!;
    expect((await portal('post', `/bookings/${ids.booking}/incident`, t).send({ type: 'device', note: 'Phone under the desk at 10:05.' }).expect(409)).body.message).toMatch(/not started/);
    await cand(ids.act!, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, ids.act!)) }).expect(201);
    await portal('post', `/bookings/${ids.booking}/incident`, t).send({ type: 'aliens', note: 'Phone under the desk at 10:05.' }).expect(400);
    const r = (await portal('post', `/bookings/${ids.booking}/incident`, t).send({ type: 'device', note: 'Phone under the desk at 10:05.', seat: 'B-12' }).expect(200)).body;
    const inc = await inOrg(org.A.id, (tx) => tx.integrityIncident.findUniqueOrThrow({ where: { id: r.incidentId }, select: { level: true, attempt: { select: { invitationId: true } } } }));
    expect(inc).toEqual({ level: 'manual', attempt: { invitationId: ids.a } });
    const ev = await inOrg(org.A.id, (tx) => tx.proctoringEvent.findFirstOrThrow({ where: { eventType: 'invigilator_report', attempt: { invitationId: ids.a } } }));
    expect(JSON.parse(ev.metadataJson!)).toMatchObject({ type: 'device', seat: 'B-12', by: 'Ravi Kumar' });
    // A second report joins the same incident.
    expect((await portal('post', `/bookings/${ids.booking}/incident`, t).send({ type: 'talking', note: 'Talking to seat B-13 at 10:20.' }).expect(200)).body.incidentId).toBe(r.incidentId);
  });

  it('sessions end: signed out, expired, removed from the list, or the day over', async () => {
    const t = ids.token!;
    await portal('post', '/sign-out', t).expect(200);
    await portal('get', '/me', t).expect(401);
    const t2 = await signIn(RAVI);
    await inOrg(org.A.id, (tx) => tx.portalSession.updateMany({ where: { subjectId: ids.ravi }, data: { expiresAt: new Date(Date.now() - 1000) } }));
    await portal('get', '/me', t2).expect(401);
    const t3 = await signIn(RAVI);
    await api('proctor', 'post', `/asmt/centres/${ids.pune}/invigilators/${ids.ravi}/remove`).expect(403);
    await api('adminB', 'post', `/asmt/centres/${ids.pune}/invigilators/${ids.ravi}/remove`).expect(404);
    await api('writer', 'post', `/asmt/centres/${ids.pune}/invigilators/${ids.ravi}/remove`).expect(200);
    await portal('get', '/me', t3).expect(401);
    await portal('post', `/bookings/${ids.booking}/mark`, t3).send({ status: 'late' }).expect(401);
    expect(await codeFor(RAVI)).toBe('');
    // Once the day's slots are over (plus grace), there is nothing to sign in to.
    ids.ravi2 = (await api('writer', 'post', `/asmt/centres/${ids.pune}/invigilators`).send({ name: 'Ravi Kumar', email: RAVI }).expect(201)).body.id;
    await inOrg(org.A.id, (tx) => tx.assessmentSlot.updateMany({ where: { centreId: ids.pune, startsAt: { gte: dayRange(todayIst()).start, lt: dayRange(todayIst()).end } }, data: { endsAt: new Date(Date.now() - 31 * 60_000), startsAt: new Date(Math.max(dayRange(todayIst()).start.getTime(), Date.now() - 2 * 3_600_000)) } }));
    expect(await codeFor(RAVI)).toBe('');
    const actions = await inOrg(org.A.id, (tx) => tx.auditLog.findMany({ where: { action: { startsWith: 'asmt.' } }, select: { action: true } }));
    expect(actions.map((a) => a.action)).toEqual(expect.arrayContaining(['asmt.centre.created', 'asmt.centre.invigilator_added', 'asmt.centre.invigilator_removed', 'asmt.invigilator.signed_in', 'asmt.invigilator.incident_reported']));
  });
});
