import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService } from '@exam-platform/shared';
import { TenantPrismaService } from '@exam-platform/shared';
import { markSteppedUp } from './fixtures/step-up';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { consentBody } from './fixtures/consent';

describe('Session Enforcement & Anti-Cheat HTTP flow', () => {
  let adminApp: INestApplication;
  let runtimeApp: INestApplication;
  let adminHttp: any;
  let runtimeHttp: any;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  let orgId: string;
  let recruiterAccessToken: string;
  let panelAccessToken: string;
  let examId: string;
  const fakeEmailService = { send: jest.fn().mockResolvedValue({ success: true, previewUrl: 'https://ethereal.email/fake' }) };

  beforeAll(async () => {
    adminApp = await bootAdminApp((builder) => builder.overrideProvider(EmailService).useValue(fakeEmailService));
    ({ app: runtimeApp } = await bootRuntimeApp());
    adminHttp = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();

    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);

    const plan = await prisma.plan.create({
      data: { name: `ci-anticheat-plan-${randomUUID()}`, candidateLimit: 10, aiCreditLimit: 1, proctoringMinutesLimit: 1 },
    });
    planId = plan.id;

    const org = await prisma.organization.create({ data: { name: 'CI Anti-Cheat Org', slug: `ci-anticheat-org-${randomUUID()}`, planId } });
    orgId = org.id;

    const recruiterHash = await argon2.hash('RecruiterPassw0rd!');
    const panelHash = await argon2.hash('PanelPassw0rd!');
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) =>
      Promise.all([
        tx.user.create({ data: { organizationId: orgId, email: 'recruiter@ci-anticheat.test', passwordHash: recruiterHash, role: 'recruiter' } }),
        tx.user.create({ data: { organizationId: orgId, email: 'panel@ci-anticheat.test', passwordHash: panelHash, role: 'panel' } }),
      ]),
    );

    recruiterAccessToken = (
      await request(adminHttp)
        .post('/api/v1/auth/staff/login')
        .send({ organizationSlug: org.slug, email: 'recruiter@ci-anticheat.test', password: 'RecruiterPassw0rd!' })
        .expect(200)
    ).body.accessToken;

    panelAccessToken = (
      await request(adminHttp)
        .post('/api/v1/auth/staff/login')
        .send({ organizationSlug: org.slug, email: 'panel@ci-anticheat.test', password: 'PanelPassw0rd!' })
        .expect(200)
    ).body.accessToken;

    const examResponse = await request(adminHttp)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Anti-Cheat Round' })
      .expect(201);
    examId = examResponse.body.id;

    const sectionResponse = await request(adminHttp)
      .post(`/api/v1/exams/${examId}/sections`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Section One' })
      .expect(201);
    const sectionId = sectionResponse.body.id;

    const questionResponse = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'true_false', text: 'Is this a test question?', difficulty: 'easy', marks: 5,
        options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }],
      })
      .expect(201));

    await request(adminHttp)
      .put(`/api/v1/exams/${examId}/sections/${sectionId}/questions`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ questionIds: [questionResponse.body.id] })
      .expect(200);

    await request(adminHttp)
      .post(`/api/v1/exams/${examId}/publish`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(201);
  });

  afterAll(async () => {
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) => tx.exam.deleteMany({ where: { organizationId: orgId } }));
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) => tx.question.deleteMany({ where: { organizationId: orgId } }));
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) => tx.candidate.deleteMany({ where: { organizationId: orgId } }));
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: true }, (tx) => tx.refreshToken.deleteMany({ where: { user: { organizationId: orgId } } }));
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) => tx.user.deleteMany({ where: { organizationId: orgId } }));
    await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await adminApp.close();
    await runtimeApp.close();
  });

  async function inviteAndGetToken(email: string, name: string): Promise<string> {
    const candidateResponse = await request(adminHttp)
      .post('/api/v1/candidates')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ email, name })
      .expect(201);

    const inviteResponse = await request(adminHttp)
      .post(`/api/v1/exams/${examId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ candidateIds: [candidateResponse.body.id] })
      .expect(201);

    return inviteResponse.body.created[0].token;
  }

  it('kills an old session live when the same invitation is redeemed again, and logs a multi_login event once an attempt exists', async () => {
    const token = await inviteAndGetToken('alice@ci-anticheat.test', 'Alice');

    const firstRedeem = await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200);
    const firstAccessToken = firstRedeem.body.accessToken;

    const startResponse = await request(runtimeHttp)
      .post('/api/v1/attempt/start')
      .set('Authorization', `Bearer ${firstAccessToken}`)
      .send({ ...(await consentBody(runtimeHttp, firstAccessToken)), deviceFingerprint: 'fp-first-device' })
      .expect(201);
    const attemptId = startResponse.body.id;

    const secondRedeem = await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200);
    const secondAccessToken = secondRedeem.body.accessToken;

    await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${firstAccessToken}`)
      .expect(401);

    await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${secondAccessToken}`)
      .expect(200);

    const eventsResponse = await request(adminHttp)
      .get(`/api/v1/attempts/${attemptId}/proctoring-events`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(200);
    const multiLoginEvent = eventsResponse.body.find((event: { eventType: string }) => event.eventType === 'multi_login');
    expect(multiLoginEvent).toBeDefined();
    expect(multiLoginEvent.severity).toBe('high');
  });

  it('records client-reported proctoring events with server-computed severity, and rejects a client-submitted multi_login', async () => {
    const token = await inviteAndGetToken('bob@ci-anticheat.test', 'Bob');
    const accessToken = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200)).body.accessToken;
    const attemptId = (await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${accessToken}`).send({ ...(await consentBody(runtimeHttp, accessToken)) }).expect(201)).body.id;

    await request(runtimeHttp)
      .post('/api/v1/attempt/proctoring-event')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ eventType: 'tab_switch' })
      .expect(201);

    await request(runtimeHttp)
      .post('/api/v1/attempt/proctoring-event')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ eventType: 'multi_login' })
      .expect(400);

    const eventsResponse = await request(adminHttp)
      .get(`/api/v1/attempts/${attemptId}/proctoring-events`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(200);
    const tabSwitchEvent = eventsResponse.body.find((event: { eventType: string }) => event.eventType === 'tab_switch');
    expect(tabSwitchEvent.severity).toBe('medium');

    await request(adminHttp)
      .get(`/api/v1/attempts/${attemptId}/proctoring-events`)
      .set('Authorization', `Bearer ${panelAccessToken}`)
      .expect(403);
  });

  it('force-submits an in-progress attempt and records an audit log entry', async () => {
    const token = await inviteAndGetToken('carol@ci-anticheat.test', 'Carol');
    const accessToken = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200)).body.accessToken;
    const attemptId = (await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${accessToken}`).send({ ...(await consentBody(runtimeHttp, accessToken)) }).expect(201)).body.id;

    await markSteppedUp(tenantPrisma, recruiterAccessToken); // AS-0 (2006): the second factor again
    const forceSubmitResponse = await request(adminHttp)
      .post(`/api/v1/attempts/${attemptId}/force-submit`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ reason: 'Ended by the recruiter in the e2e' })
      .expect(201);
    expect(forceSubmitResponse.body).toEqual({ status: 'force_submitted' });

    await markSteppedUp(tenantPrisma, recruiterAccessToken); // AS-0 (2006): the second factor again
    await request(adminHttp)
      .post(`/api/v1/attempts/${attemptId}/force-submit`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ reason: 'Ended by the recruiter in the e2e' })
      .expect(400);

    const auditRows = await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) =>
      tx.auditLog.findMany({ where: { entityType: 'attempt', entityId: attemptId, action: 'attempt.force_submit' } }),
    );
    expect(auditRows).toHaveLength(1);
  });

  it('starts an attempt successfully with no device fingerprint provided', async () => {
    const token = await inviteAndGetToken('dave@ci-anticheat.test', 'Dave');
    const accessToken = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200)).body.accessToken;

    await request(runtimeHttp)
      .post('/api/v1/attempt/start')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ ...(await consentBody(runtimeHttp, accessToken)) })
      .expect(201);
  });
});
