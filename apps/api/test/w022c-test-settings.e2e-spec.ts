import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { consentBody } from './fixtures/consent';

// Answer 3218 (W-022c): the per-test settings the new builder saves on the older builder's route (PATCH exams/:id) are
// what the candidate runtime enforces: the window refuses Start outside it, shuffle gives each candidate their own order,
// the strike limit ends the attempt, the network range refuses another network, and an archived test can be neither
// started nor invited to. Unpublish goes back to a draft only while nobody has started. Another company changes nothing.
describe('W-022c per-test settings in the new builder', () => {
  let adminApp: INestApplication;
  let runtimeApp: INestApplication;
  let admin: Parameters<typeof request>[0];
  let runtime: Parameters<typeof request>[0];
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  const run = randomUUID().slice(0, 8);
  const org = { A: { id: '', slug: '', token: '' }, B: { id: '', slug: '', token: '' } };
  let n = 0;
  const fakeEmail = { send: jest.fn().mockResolvedValue({ success: true }) };

  const as = (k: 'A' | 'B') => ({
    get: (p: string) => request(admin).get(`/api/v1${p}`).set('Authorization', `Bearer ${org[k].token}`),
    post: (p: string, b?: object) => request(admin).post(`/api/v1${p}`).set('Authorization', `Bearer ${org[k].token}`).send(b ?? {}),
    patch: (p: string, b: object) => request(admin).patch(`/api/v1${p}`).set('Authorization', `Bearer ${org[k].token}`).send(b),
    put: (p: string, b: object) => request(admin).put(`/api/v1${p}`).set('Authorization', `Bearer ${org[k].token}`).send(b),
    del: (p: string) => request(admin).delete(`/api/v1${p}`).set('Authorization', `Bearer ${org[k].token}`),
  });
  const A = as('A');

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue(fakeEmail));
    ({ app: runtimeApp } = await bootRuntimeApp());
    admin = adminApp.getHttpServer();
    runtime = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `w022c-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const hash = await argon2.hash('RecruiterPassw0rd!');
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `W022c ${k}`, slug: `w022c-${k.toLowerCase()}-${run}`, planId } });
      org[k].id = o.id;
      org[k].slug = o.slug;
      await tenantPrisma.forTenant({ organizationId: o.id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o.id, email: `recruiter@w022c-${k}-${run}.test`, passwordHash: hash, role: 'recruiter' } }));
      org[k].token = (await request(admin).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `recruiter@w022c-${k}-${run}.test`, password: 'RecruiterPassw0rd!' }).expect(200)).body.accessToken;
    }
  });

  afterAll(async () => {
    try {
      for (const k of ['A', 'B'] as const) {
        const ctx = { organizationId: org[k].id, isSuperAdmin: false };
        await tenantPrisma.forTenant(ctx, (tx) => tx.exam.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.question.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.candidate.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.location.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.legalEntity.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: true }, (tx) => tx.refreshToken.deleteMany({ where: { user: { organizationId: org[k].id } } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.user.deleteMany({ where: { organizationId: org[k].id } }));
        await prisma.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
      }
      await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    } finally {
      await adminApp.close();
      await runtimeApp.close();
    }
  });

  const question = async () =>
    (await asApproved(await A.post('/questions', { type: 'single_mcq', text: `Question ${++n} of ${run}?`, difficulty: 'easy', marks: 1, options: [{ text: 'No', isCorrect: false }, { text: 'Yes', isCorrect: true }] }).expect(201))).body.id as string;

  /** A draft with one section of `count` questions and the settings the builder saves; published unless told not to. */
  const exam = async (settings: object, count = 1, publish = true) => {
    const title = `W022c ${++n}`;
    const id = (await A.post('/exams', { title }).expect(201)).body.id as string;
    const section = (await A.post(`/exams/${id}/sections`, { title: 'Only' }).expect(201)).body.id as string;
    const ids: string[] = [];
    for (let i = 0; i < count; i++) ids.push(await question());
    await A.put(`/exams/${id}/sections/${section}/questions`, { questionIds: ids }).expect(200);
    // As the builder sends it: the saved title with the step's settings.
    await A.patch(`/exams/${id}`, { title, ...settings }).expect(200);
    if (publish) await A.post(`/exams/${id}/publish`).expect(201);
    return { id, ids };
  };
  const invite = async (examId: string) => {
    const c = (await A.post('/candidates', { email: `c${++n}@w022c-${run}.test`, name: `Candidate ${n}` }).expect(201)).body.id;
    return (await A.post(`/exams/${examId}/invitations`, { candidateIds: [c] }).expect(201)).body.created[0].token as string;
  };
  const redeem = async (token: string, status = 200) => request(runtime).post('/api/v1/candidate-auth/redeem').send({ token }).expect(status);
  const start = async (access: string, status = 201) => request(runtime).post('/api/v1/attempt/start').set('Authorization', `Bearer ${access}`).send(await consentBody(runtime, access)).expect(status);
  const candidate = async (examId: string) => {
    const access = (await redeem(await invite(examId))).body.accessToken as string;
    return { access, attempt: (await start(access)).body.id as string };
  };
  const order = async (access: string) => ((await request(runtime).get('/api/v1/attempt/current').set('Authorization', `Bearer ${access}`).expect(200)).body.sections[0].questions as { id: string }[]).map((q) => q.id);
  const attemptStatus = (id: string) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, (tx) => tx.attempt.findUniqueOrThrow({ where: { id }, select: { status: true } }));

  it('the builder reads back what it saved; another company can neither read nor change the test', async () => {
    const start_ = new Date(Date.now() + 86_400_000).toISOString();
    const end = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const { id } = await exam({ schedulingEnabled: true, availabilityWindowStart: start_, availabilityWindowEnd: end, randomizeOrder: true, resultsReleaseMode: 'manual', feedbackVisibility: 'score', certificatesEnabled: true, allowedIpRange: '203.0.113.0/24', lockdownRequired: true, faceVerificationEnabled: true, faceEnrolmentPolicy: 'require_enrolment', proctoringStrikeLimit: 2 }, 1, false);
    const view = (await A.get(`/asmt/tests/${id}`).expect(200)).body;
    expect(view.settings).toEqual({ window: { start: start_, end }, shuffle: true, releaseMode: 'manual', feedback: 'score', certificate: true, ipRange: '203.0.113.0/24', safeExamBrowser: true, faceCheck: true, facePolicy: 'require_enrolment', idCheck: null, strikeLimit: 2, timeZone: 'Asia/Kolkata' });
    expect(view.canUnpublish).toBe(false);
    // Negative: the API's own checks still hold (a strike limit out of range, an end before the start, a bad range).
    const title = view.title;
    await A.patch(`/exams/${id}`, { title, proctoringStrikeLimit: 11 }).expect(400);
    await A.patch(`/exams/${id}`, { title, schedulingEnabled: true, availabilityWindowStart: end, availabilityWindowEnd: start_ }).expect(400);
    await A.patch(`/exams/${id}`, { title, allowedIpRange: 'not-a-network' }).expect(400);
    // Company B: nothing to read, change, publish, unpublish or archive.
    const B = as('B');
    await B.get(`/asmt/tests/${id}`).expect(404);
    await B.patch(`/exams/${id}`, { title: 'Taken over', randomizeOrder: false, proctoringStrikeLimit: 10 }).expect(404);
    await B.post(`/exams/${id}/publish`).expect(404);
    await B.post(`/exams/${id}/unpublish`).expect(404);
    await B.del(`/exams/${id}`).expect(404);
    const after = (await A.get(`/asmt/tests/${id}`).expect(200)).body;
    expect(after.status).toBe('draft');
    expect(after.settings).toMatchObject({ shuffle: true, strikeLimit: 2 });
  });

  // Coordinator, 9 Dec 2026: the window is the company's clock. It comes from the company's locations; India when none is set.
  it("company time zone: the builder gets the company location's zone, India by default; one company's zone is not another's", async () => {
    const B = as('B');
    const id = (await B.post('/exams', { title: 'Zone check' }).expect(201)).body.id as string;
    expect((await B.get(`/asmt/tests/${id}`).expect(200)).body.settings.timeZone).toBe('Asia/Kolkata');
    const ctx = { organizationId: org.B.id, isSuperAdmin: false };
    await tenantPrisma.forTenant(ctx, async (tx) => {
      const entity = await tx.legalEntity.create({ data: { organizationId: org.B.id, name: 'B Inc', shortName: 'BINC', isDefault: true } });
      await tx.location.create({ data: { organizationId: org.B.id, legalEntityId: entity.id, name: 'New York', code: 'NYC', address: {}, country: 'US', state: 'US-NY', timezone: 'America/New_York' } });
    });
    expect((await B.get(`/asmt/tests/${id}`).expect(200)).body.settings.timeZone).toBe('America/New_York');
    // Negative: company A has no location, so its tests stay on India's clock.
    const a = await exam({}, 1, false);
    expect((await A.get(`/asmt/tests/${a.id}`).expect(200)).body.settings.timeZone).toBe('Asia/Kolkata');
  });

  it('availability window: Start is refused before it opens; inside it Start works', async () => {
    const later = await exam({ schedulingEnabled: true, availabilityWindowStart: new Date(Date.now() + 3_600_000).toISOString(), availabilityWindowEnd: new Date(Date.now() + 7_200_000).toISOString() });
    const early = (await redeem(await invite(later.id))).body.accessToken;
    expect((await start(early, 400)).body.message).toContain('not open yet');
    const now = await exam({ schedulingEnabled: true, availabilityWindowStart: new Date(Date.now() - 3_600_000).toISOString(), availabilityWindowEnd: new Date(Date.now() + 3_600_000).toISOString() });
    const { attempt } = await candidate(now.id);
    expect((await attemptStatus(attempt)).status).toBe('in_progress');
  });

  it('shuffle: each candidate gets their own order; switched off, everyone gets the order the test was built in', async () => {
    const on = await exam({ randomizeOrder: true }, 7);
    const a = await order((await candidate(on.id)).access);
    const b = await order((await candidate(on.id)).access);
    expect([...a].sort()).toEqual([...on.ids].sort());
    expect([...b].sort()).toEqual([...on.ids].sort());
    // 7 questions: two candidates match by chance once in 5040.
    expect(a).not.toEqual(b);
    const off = await exam({ randomizeOrder: false }, 7);
    expect(await order((await candidate(off.id)).access)).toEqual(off.ids);
    expect(await order((await candidate(off.id)).access)).toEqual(off.ids);
  });

  it('strike limit: at a limit of 1 the first strike ends the attempt; at 3 it only pauses it', async () => {
    const strike = (access: string) => request(runtime).post('/api/v1/attempt/proctoring-event').set('Authorization', `Bearer ${access}`).send({ eventType: 'tab_switch' }).expect(201);
    const one = await candidate((await exam({ proctoringStrikeLimit: 1 })).id);
    await strike(one.access);
    expect((await attemptStatus(one.attempt)).status).toBe('blocked');
    const three = await candidate((await exam({ proctoringStrikeLimit: 3 })).id);
    await strike(three.access);
    expect((await attemptStatus(three.attempt)).status).toBe('paused');
  });

  it('allowed network: another network is refused at the invitation link; the candidate\'s own network gets in', async () => {
    const t = await exam({ allowedIpRange: '198.51.100.0/24' });
    const token = await invite(t.id);
    const refused = (await redeem(token, 403)).body.message as string;
    const ip = /\(([^)]+)\)/.exec(refused)![1]!;
    // Nobody has started, so the test can go back to a draft for the change.
    await A.post(`/exams/${t.id}/unpublish`).expect(201);
    await A.patch(`/exams/${t.id}`, { title: (await A.get(`/asmt/tests/${t.id}`).expect(200)).body.title, allowedIpRange: ip.replace(/^::ffff:/, '') }).expect(200);
    await A.post(`/exams/${t.id}/publish`).expect(201);
    await redeem(token, 200);
  });

  it('archive: an archived test cannot be invited to or started; Restore brings it back', async () => {
    const t = await exam({});
    const token = await invite(t.id);
    await A.del(`/exams/${t.id}`).expect(200);
    expect((await A.get(`/asmt/tests/${t.id}`).expect(200)).body.status).toBe('archived');
    const c = (await A.post('/candidates', { email: `late@w022c-${run}.test`, name: 'Late' }).expect(201)).body.id;
    await A.post(`/exams/${t.id}/invitations`, { candidateIds: [c] }).expect(400);
    expect((await redeem(token, 400)).body.message).toBe('This exam is not currently available');
    await A.post(`/asmt/tests/${t.id}/restore`).expect(200);
    const access = (await redeem(token, 200)).body.accessToken;
    await start(access);
  });

  it('unpublish: back to a draft while nobody has started; refused once someone has', async () => {
    const t = await exam({});
    expect((await A.get(`/asmt/tests/${t.id}`).expect(200)).body.canUnpublish).toBe(true);
    await A.post(`/exams/${t.id}/unpublish`).expect(201);
    const draft = (await A.get(`/asmt/tests/${t.id}`).expect(200)).body;
    expect(draft).toMatchObject({ status: 'draft', editable: true, canUnpublish: false });
    await A.post(`/exams/${t.id}/publish`).expect(201);
    await candidate(t.id);
    expect((await A.get(`/asmt/tests/${t.id}`).expect(200)).body.canUnpublish).toBe(false);
    await A.post(`/exams/${t.id}/unpublish`).expect(400);
  });
});
