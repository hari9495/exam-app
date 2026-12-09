import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { consentBody } from './fixtures/consent';
import { markSteppedUp } from './fixtures/step-up';

// Answer 3218 (W-022d): staff release or hold one candidate's result outside an integrity decision (the score report's
// actions, on the older routes attempts/:id/results/release and /hold), and download a passing candidate's certificate.
// Releasing asks for the second factor again; another company can do none of it.
describe('W-022d one candidate: release, hold and the certificate', () => {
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
  });
  const A = as('A');

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue(fakeEmail));
    ({ app: runtimeApp } = await bootRuntimeApp());
    admin = adminApp.getHttpServer();
    runtime = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `w022d-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const hash = await argon2.hash('RecruiterPassw0rd!');
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `W022d ${k}`, slug: `w022d-${k.toLowerCase()}-${run}`, planId } });
      org[k].id = o.id;
      org[k].slug = o.slug;
      await tenantPrisma.forTenant({ organizationId: o.id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o.id, email: `recruiter@w022d-${k}-${run}.test`, passwordHash: hash, role: 'recruiter' } }));
      org[k].token = (await request(admin).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `recruiter@w022d-${k}-${run}.test`, password: 'RecruiterPassw0rd!' }).expect(200)).body.accessToken;
    }
  });

  afterAll(async () => {
    try {
      for (const k of ['A', 'B'] as const) {
        const ctx = { organizationId: org[k].id, isSuperAdmin: false };
        await tenantPrisma.forTenant(ctx, (tx) => tx.exam.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.question.deleteMany({ where: { organizationId: org[k].id } }));
        await tenantPrisma.forTenant(ctx, (tx) => tx.candidate.deleteMany({ where: { organizationId: org[k].id } }));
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

  /** A published one-question test with these settings. */
  const publishedTest = async (settings: object) => {
    const title = `W022d ${++n}`;
    const id = (await A.post('/exams', { title }).expect(201)).body.id as string;
    const section = (await A.post(`/exams/${id}/sections`, { title: 'Only' }).expect(201)).body.id as string;
    const q = (await asApproved(await A.post('/questions', { type: 'single_mcq', text: `Question ${n} of ${run}?`, difficulty: 'easy', marks: 1, options: [{ text: 'No', isCorrect: false }, { text: 'Yes', isCorrect: true }] }).expect(201))).body.id as string;
    await A.put(`/exams/${id}/sections/${section}/questions`, { questionIds: [q] }).expect(200);
    await A.patch(`/exams/${id}`, { title, ...settings }).expect(200);
    await A.post(`/exams/${id}/publish`).expect(201);
    return id;
  };
  /** One candidate takes the test, answers (right or not) and submits. */
  const take = async (id: string, answerRight: boolean) => {
    const cand = (await A.post('/candidates', { email: `c${++n}@w022d-${run}.test`, name: `Candidate ${n}` }).expect(201)).body.id as string;
    const token = (await A.post(`/exams/${id}/invitations`, { candidateIds: [cand] }).expect(201)).body.created[0].token as string;
    const ct = (await request(runtime).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200)).body.accessToken as string;
    const started = (await request(runtime).post('/api/v1/attempt/start').set('Authorization', `Bearer ${ct}`).send(await consentBody(runtime, ct)).expect(201)).body.id as string;
    if (answerRight) {
      const cur = (await request(runtime).get('/api/v1/attempt/current').set('Authorization', `Bearer ${ct}`).expect(200)).body;
      const question = cur.sections[0].questions[0] as { id: string; options: { id: string; text: string }[] };
      const yes = question.options.find((o) => o.text === 'Yes')!.id;
      await request(runtime).post('/api/v1/attempt/answer').set('Authorization', `Bearer ${ct}`).send({ questionId: question.id, selectedOptionIds: [yes] }).expect(201);
    }
    await request(runtime).post('/api/v1/attempt/submit').set('Authorization', `Bearer ${ct}`).expect(201);
    return { exam: id, cand, attempt: started };
  };
  const attempt = async (settings: object, answerRight: boolean) => take(await publishedTest(settings), answerRight);
  const report = async (a: { exam: string; cand: string }) => (await A.get(`/exams/${a.exam}/candidates/${a.cand}/report`).expect(200)).body;

  it('holds one released result and releases it again (the second factor asked for first); another company can do neither', async () => {
    const a = await attempt({ passCriteriaPercent: 50 }, true);
    const before = await report(a);
    expect(before).toMatchObject({ attemptId: a.attempt, passFail: 'pass', released: true, releaseOverride: null });
    // Company B: no such attempt for them.
    await as('B').post(`/attempts/${a.attempt}/results/hold`).expect(404);
    await A.post(`/attempts/${a.attempt}/results/hold`).expect(201);
    expect(await report(a)).toMatchObject({ released: false, releaseOverride: 'held' });
    // Negative: releasing asks for the second factor again, and nothing changes until then.
    expect((await A.post(`/attempts/${a.attempt}/results/release`)).body.code).toBe('STEP_UP_REQUIRED');
    expect(await report(a)).toMatchObject({ releaseOverride: 'held' });
    await markSteppedUp(tenantPrisma, org.A.token);
    await A.post(`/attempts/${a.attempt}/results/release`).expect(201);
    expect(await report(a)).toMatchObject({ released: true, releaseOverride: 'released' });
    await markSteppedUp(tenantPrisma, org.B.token);
    await as('B').post(`/attempts/${a.attempt}/results/release`).expect(404);
    const audit = await tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, (tx) => tx.auditLog.findMany({ where: { entityId: a.attempt, action: { startsWith: 'result.' } }, select: { action: true } }));
    expect(audit.map((x) => x.action).sort()).toEqual(['result.held', 'result.released']);
  });

  it('staff download a passing candidate\'s certificate; a fail, certificates off or another company gets none', async () => {
    const pass = await attempt({ passCriteriaPercent: 50, certificatesEnabled: true }, true);
    expect((await A.get(`/attempts/${pass.attempt}/certificate`).expect(200)).body.url).toEqual(expect.any(String));
    await as('B').get(`/attempts/${pass.attempt}/certificate`).expect(404);
    const fail = await attempt({ passCriteriaPercent: 50, certificatesEnabled: true }, false);
    await A.get(`/attempts/${fail.attempt}/certificate`).expect(403);
    const off = await attempt({ passCriteriaPercent: 50, certificatesEnabled: false }, true);
    await A.get(`/attempts/${off.attempt}/certificate`).expect(400);
  });

  // A hold must hold (coordinator, 9 Dec 2026).
  it('a whole-test release passes by results held by hand or under integrity review and says how many; another company gets 404', async () => {
    const exam = await publishedTest({ passCriteriaPercent: 50, resultsReleaseMode: 'manual' });
    const byHand = await take(exam, true);
    const review = await take(exam, true);
    const free = await take(exam, true);
    await A.post(`/attempts/${byHand.attempt}/results/hold`).expect(201);
    await tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.integrityIncident.create({ data: { attemptId: review.attempt, level: 'review' } }));
    await markSteppedUp(tenantPrisma, org.B.token);
    await as('B').post(`/exams/${exam}/results/release`).expect(404);
    await markSteppedUp(tenantPrisma, org.A.token);
    expect((await A.post(`/exams/${exam}/results/release`).expect(201)).body).toEqual({ released: 1, held: 2 });
    expect(await report(free)).toMatchObject({ released: true, releaseOverride: 'released' });
    expect(await report(byHand)).toMatchObject({ released: false, releaseOverride: 'held' });
    expect(await report(review)).toMatchObject({ released: false, releaseOverride: null });
    // Released again with nothing new: the two held stay held, and nothing more is released.
    expect((await A.post(`/exams/${exam}/results/release`).expect(201)).body).toEqual({ released: 0, held: 2 });
  });

  // A hold must hold (coordinator, 9 Dec 2026): one result is not released while its integrity outcome is not final.
  it('one result under integrity review cannot be released (409) but can be held; once decided it can; company B 404', async () => {
    const exam = await publishedTest({ passCriteriaPercent: 50, resultsReleaseMode: 'manual' });
    const a = await take(exam, true);
    const su = { organizationId: null, isSuperAdmin: true };
    const inc = await tenantPrisma.forTenant(su, (tx) => tx.integrityIncident.create({ data: { attemptId: a.attempt, level: 'review' }, select: { id: true } }));
    expect((await report(a)).integrityReviewId).toBe(inc.id);
    await markSteppedUp(tenantPrisma, org.A.token);
    const refused = await A.post(`/attempts/${a.attempt}/results/release`).expect(409);
    expect(refused.body.message).toBe('This result is under integrity review; settle the review first.');
    expect(await report(a)).toMatchObject({ released: false, releaseOverride: null });
    await A.post(`/attempts/${a.attempt}/results/hold`).expect(201);
    expect(await report(a)).toMatchObject({ releaseOverride: 'held' });
    await markSteppedUp(tenantPrisma, org.B.token);
    await as('B').post(`/attempts/${a.attempt}/results/release`).expect(404);
    // A warning whose appeal window is still open keeps it under review; once the window has closed it may be released.
    const reviewer = await tenantPrisma.forTenant(su, (tx) => tx.user.findFirstOrThrow({ where: { organizationId: org.A.id }, select: { id: true } }));
    await tenantPrisma.forTenant(su, (tx) =>
      tx.integrityIncident.update({
        where: { id: inc.id },
        data: { status: 'decided', verdict: 'warning', reason: 'Looked away often; a warning only.', decidedBy: reviewer.id, decidedAt: new Date(), appealClosesAt: new Date(Date.now() + 86_400_000) },
      }),
    );
    await A.post(`/attempts/${a.attempt}/results/release`).expect(409);
    await tenantPrisma.forTenant(su, (tx) => tx.integrityIncident.update({ where: { id: inc.id }, data: { appealClosesAt: new Date(Date.now() - 1000) } }));
    expect((await report(a)).integrityReviewId).toBeNull();
    await A.post(`/attempts/${a.attempt}/results/release`).expect(201);
    expect(await report(a)).toMatchObject({ released: true, releaseOverride: 'released' });
  });

  it('a 0 % attempt reports its sections at 0 marks out of the maximum (the chart draws 0, not "No data")', async () => {
    const zero = await attempt({ passCriteriaPercent: 50 }, false);
    const r = await report(zero);
    expect(r).toMatchObject({ percentage: 0, passFail: 'fail' });
    expect(r.sections).toEqual([expect.objectContaining({ score: 0, maxScore: 1 })]);
  });
});
