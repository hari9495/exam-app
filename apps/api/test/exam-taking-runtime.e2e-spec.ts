import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService } from '@exam-platform/shared';
import { TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { consentBody } from './fixtures/consent';

describe('Exam-Taking Runtime HTTP flow', () => {
  let adminApp: INestApplication;
  let runtimeApp: INestApplication;
  let adminHttp: any;
  let runtimeHttp: any;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  let orgId: string;
  let recruiterAccessToken: string;
  let viewOnlyAccessToken: string;
  let examId: string;
  let singleMcqId: string;
  let multiMcqId: string;
  let trueFalseId: string;
  let singleMcqOptions: { id: string; text: string }[];
  let multiMcqOptions: { id: string; text: string }[];
  let trueFalseOptions: { id: string; text: string }[];
  const fakeEmailService = { send: jest.fn().mockResolvedValue({ success: true, previewUrl: 'https://ethereal.email/fake' }) };

  beforeAll(async () => {
    adminApp = await bootAdminApp((builder) => builder.overrideProvider(EmailService).useValue(fakeEmailService));
    ({ app: runtimeApp } = await bootRuntimeApp());
    adminHttp = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();

    // ExamsService.getResults() calls ExamRuntimeInternalClient.settleIfExpiredBatch(), which makes a
    // real HTTP request to apps/exam-runtime's internal surface. That client reads
    // EXAM_RUNTIME_INTERNAL_URL from process.env on every call, so bootRuntimeApp() above already
    // starts the runtime app listening on a real ephemeral port and points the env var at it
    // (unlike adminApp/runtimeApp's other routes, which are driven directly via supertest against
    // getHttpServer() without a real socket).

    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);

    // Generous proctoring-minutes quota: the elapsed-duration test backdates an anti-cheating attempt by
    // hours, which counts against the monthly quota, and every later start() in this suite must not hit it.
    const plan = await prisma.plan.create({
      data: { name: `ci-attempt-plan-${randomUUID()}`, candidateLimit: 10, aiCreditLimit: 1, proctoringMinutesLimit: 100_000 },
    });
    planId = plan.id;

    const org = await prisma.organization.create({ data: { name: 'CI Attempt Org', slug: `ci-attempt-org-${randomUUID()}`, planId } });
    orgId = org.id;

    const recruiterHash = await argon2.hash('RecruiterPassw0rd!');
    const viewOnlyHash = await argon2.hash('ViewOnlyPassw0rd!');
    // A permission profile REPLACES the role's grants, so this user holds org:view only -- no results:view.
    // (Every built-in org role holds results:view, so a profile is the way to get a denied caller.)
    const viewOnlyProfile = await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) =>
      tx.permissionProfile.create({ data: { organizationId: orgId, name: 'View only', permissionsJson: JSON.stringify(['org:view']) } }),
    );
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) =>
      Promise.all([
        tx.user.create({ data: { organizationId: orgId, email: 'recruiter@ci-attempt.test', passwordHash: recruiterHash, role: 'recruiter' } }),
        tx.user.create({ data: { organizationId: orgId, email: 'viewonly@ci-attempt.test', passwordHash: viewOnlyHash, role: 'recruiter', permissionProfileId: viewOnlyProfile.id } }),
      ]),
    );

    recruiterAccessToken = (
      await request(adminHttp)
        .post('/api/v1/auth/staff/login')
        .send({ organizationSlug: org.slug, email: 'recruiter@ci-attempt.test', password: 'RecruiterPassw0rd!' })
        .expect(200)
    ).body.accessToken;

    viewOnlyAccessToken = (
      await request(adminHttp)
        .post('/api/v1/auth/staff/login')
        .send({ organizationSlug: org.slug, email: 'viewonly@ci-attempt.test', password: 'ViewOnlyPassw0rd!' })
        .expect(200)
    ).body.accessToken;

    const examResponse = await request(adminHttp)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Full Stack Round' })
      .expect(201);
    examId = examResponse.body.id;

    const sectionResponse = await request(adminHttp)
      .post(`/api/v1/exams/${examId}/sections`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Section One' })
      .expect(201);
    const sectionId = sectionResponse.body.id;

    const singleMcq = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'single_mcq', text: 'What is 2+2?', difficulty: 'easy', marks: 5,
        options: [{ text: '4', isCorrect: true }, { text: '5', isCorrect: false }],
      })
      .expect(201));
    singleMcqId = singleMcq.body.id;
    singleMcqOptions = singleMcq.body.options;

    const multiMcq = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'multi_mcq', text: 'Which are prime numbers?', difficulty: 'medium', marks: 4,
        options: [
          { text: '2', isCorrect: true }, { text: '3', isCorrect: true },
          { text: '4', isCorrect: false }, { text: '9', isCorrect: false },
        ],
      })
      .expect(201));
    multiMcqId = multiMcq.body.id;
    multiMcqOptions = multiMcq.body.options;

    const trueFalse = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'true_false', text: 'TypeScript is a superset of JavaScript.', difficulty: 'easy', marks: 1,
        options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }],
      })
      .expect(201));
    trueFalseId = trueFalse.body.id;
    trueFalseOptions = trueFalse.body.options;

    await request(adminHttp)
      .put(`/api/v1/exams/${examId}/sections/${sectionId}/questions`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ questionIds: [singleMcqId, multiMcqId, trueFalseId] })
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
    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) => tx.permissionProfile.deleteMany({ where: { organizationId: orgId } }));
    await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await adminApp.close();
    await runtimeApp.close();
  });

  async function inviteAndRedeem(email: string, name: string): Promise<{ candidateId: string; token: string }> {
    const candidateResponse = await request(adminHttp)
      .post('/api/v1/candidates')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ email, name })
      .expect(201);
    const candidateId = candidateResponse.body.id;

    const inviteResponse = await request(adminHttp)
      .post(`/api/v1/exams/${examId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ candidateIds: [candidateId] })
      .expect(201);

    return { candidateId, token: inviteResponse.body.created[0].token };
  }

  it('runs the full candidate exam-taking flow and reports a graded result to the recruiter', async () => {
    const { token } = await inviteAndRedeem('alice@ci-attempt.test', 'Alice');

    const redeemResponse = await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200);
    const candidateAccessToken = redeemResponse.body.accessToken;

    const previewResponse = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .expect(200);
    expect(previewResponse.body.exam.title).toBe('Full Stack Round');
    // Before start() the preview shows only the section outline, never question content.
    expect(previewResponse.body.sections).toEqual([{ title: 'Section One', questionCount: 3 }]);

    const startResponse = await request(runtimeHttp)
      .post('/api/v1/attempt/start')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ ...(await consentBody(runtimeHttp, candidateAccessToken)) })
      .expect(201);
    expect(startResponse.body.status).toBe('in_progress');

    const stateResponse = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .expect(200);
    expect(stateResponse.body.sections).toHaveLength(1);
    const allQuestions = stateResponse.body.sections[0].questions;
    allQuestions.forEach((question: Record<string, unknown>) => {
      (question.options as Record<string, unknown>[]).forEach((option) => expect(option).not.toHaveProperty('isCorrect'));
    });

    const correctSingleOptionId = singleMcqOptions.find((option) => option.text === '4')!.id;
    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ questionId: singleMcqId, selectedOptionIds: [correctSingleOptionId] })
      .expect(201);

    // Marking a question for review before selecting an answer must succeed with an empty selection.
    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ questionId: multiMcqId, selectedOptionIds: [], markedForReview: true })
      .expect(201);
    const markedOnlyState = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .expect(200);
    const multiMcqAnswer = markedOnlyState.body.answers.find((answer: Record<string, unknown>) => answer.questionId === multiMcqId);
    expect(multiMcqAnswer).toEqual({
      questionId: multiMcqId,
      selectedOptionIds: [],
      answerText: null,
      codeLanguage: null,
      isMarkedForReview: true,
      answerFiles: [],
    });

    const partialMultiOptionId = multiMcqOptions.find((option) => option.text === '2')!.id;
    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ questionId: multiMcqId, selectedOptionIds: [partialMultiOptionId] })
      .expect(201);

    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ questionId: 'not-a-real-question-id', selectedOptionIds: [correctSingleOptionId] })
      .expect(400);

    const correctTrueFalseOptionId = trueFalseOptions.find((option) => option.text === 'True')!.id;
    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ questionId: trueFalseId, selectedOptionIds: [correctTrueFalseOptionId] })
      .expect(201);

    const submitResponse = await request(runtimeHttp)
      .post('/api/v1/attempt/submit')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .expect(201);
    expect(submitResponse.body).toEqual({ status: 'submitted' });
    expect(submitResponse.body.score).toBeUndefined();

    const duplicateSubmitResponse = await request(runtimeHttp)
      .post('/api/v1/attempt/submit')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .expect(201);
    expect(duplicateSubmitResponse.body).toEqual({ status: 'submitted' });

    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${candidateAccessToken}`)
      .send({ questionId: trueFalseId, selectedOptionIds: [correctSingleOptionId] })
      .expect(400);

    const resultsResponse = await request(adminHttp)
      .get(`/api/v1/exams/${examId}/results`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(200);
    const aliceResult = resultsResponse.body.find((row: { candidateName: string }) => row.candidateName === 'Alice');
    expect(aliceResult.status).toBe('submitted');
    expect(aliceResult.score).toBe(6);
    expect(aliceResult.maxScore).toBe(10);
    expect(aliceResult.percentage).toBe(60);
    expect(aliceResult.passFail).toBe('pass');

    await request(adminHttp)
      .get(`/api/v1/exams/${examId}/results`)
      .set('Authorization', `Bearer ${viewOnlyAccessToken}`)
      .expect(403);
  });

  it('rejects a candidate from accessing another candidate\'s attempt', async () => {
    const bobTokens = await inviteAndRedeem('bob@ci-attempt.test', 'Bob');
    const carolTokens = await inviteAndRedeem('carol@ci-attempt.test', 'Carol');

    const bobAccess = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: bobTokens.token }).expect(200)).body.accessToken;
    const carolAccess = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: carolTokens.token }).expect(200)).body.accessToken;

    await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${bobAccess}`).send({ ...(await consentBody(runtimeHttp, bobAccess)) }).expect(201);

    const carolState = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${carolAccess}`)
      .expect(200);
    // Carol still sees only her own not-started preview (section outline, no status/answers), not Bob's attempt.
    expect(carolState.body.sections).toEqual([{ title: 'Section One', questionCount: 3 }]);
    expect(carolState.body.status).toBeUndefined();
    expect(carolState.body.answers).toBeUndefined();
  });

  it('auto-submits and grades an attempt that is touched again after its duration has elapsed', async () => {
    const { token } = await inviteAndRedeem('dave@ci-attempt.test', 'Dave');
    const daveAccess = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token }).expect(200)).body.accessToken;

    const startResponse = await request(runtimeHttp)
      .post('/api/v1/attempt/start')
      .set('Authorization', `Bearer ${daveAccess}`)
      .send({ ...(await consentBody(runtimeHttp, daveAccess)) })
      .expect(201);

    await tenantPrisma.forTenant({ organizationId: orgId, isSuperAdmin: false }, (tx) =>
      tx.attempt.update({ where: { id: startResponse.body.id }, data: { startedAt: new Date(Date.now() - 2 * 60 * 60_000) } }),
    );

    const currentResponse = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${daveAccess}`)
      .expect(200);
    expect(currentResponse.body.status).toBe('auto_submitted');
    expect(currentResponse.body.remainingSeconds).toBe(0);

    const resultsResponse = await request(adminHttp)
      .get(`/api/v1/exams/${examId}/results`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(200);
    const daveResult = resultsResponse.body.find((row: { candidateName: string }) => row.candidateName === 'Dave');
    expect(daveResult.status).toBe('auto_submitted');
    expect(daveResult.score).toBe(0);
  });

  it('rejects redeeming a revoked or expired invitation with a specific error, not a generic 404', async () => {
    const { candidateId, token } = await inviteAndRedeem('erin@ci-attempt.test', 'Erin');
    const listResponse = await request(adminHttp)
      .get(`/api/v1/exams/${examId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(200);
    const erinInvitation = listResponse.body.find((inv: { candidateId: string }) => inv.candidateId === candidateId);

    await request(adminHttp)
      .post(`/api/v1/invitations/${erinInvitation.id}/revoke`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(201);

    await request(runtimeHttp)
      .post('/api/v1/candidate-auth/redeem')
      .send({ token })
      .expect(400);

    await request(runtimeHttp)
      .post('/api/v1/candidate-auth/redeem')
      .send({ token: 'this-token-does-not-exist' })
      .expect(404);
  });

  it('applies negative marking and floors the total score at zero', async () => {
    const negMarksExamResponse = await request(adminHttp)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Negative Marking Round' })
      .expect(201);
    const negMarksExamId = negMarksExamResponse.body.id;

    const negMarksSectionResponse = await request(adminHttp)
      .post(`/api/v1/exams/${negMarksExamId}/sections`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Section One' })
      .expect(201);
    const negMarksSectionId = negMarksSectionResponse.body.id;

    // negativeMarks may not exceed a question's own marks (enforced by validateQuestionPayload), so the
    // hard question's deduction is capped at its own marks value (3) rather than the larger figure a
    // uniform-marks design might suggest. +2 (correct easy) - 3 (wrong hard) still nets negative, which is
    // all that's needed to prove both the deduction and the zero-floor in one flow.
    const easyQuestion = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'single_mcq', text: 'Capital of Japan?', difficulty: 'easy', marks: 2, negativeMarks: 1,
        options: [{ text: 'Tokyo', isCorrect: true }, { text: 'Osaka', isCorrect: false }],
      })
      .expect(201));
    const hardQuestion = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'single_mcq', text: 'What is the time complexity of binary search?', difficulty: 'hard', marks: 3, negativeMarks: 3,
        options: [{ text: 'O(log n)', isCorrect: true }, { text: 'O(n)', isCorrect: false }],
      })
      .expect(201));

    await request(adminHttp)
      .put(`/api/v1/exams/${negMarksExamId}/sections/${negMarksSectionId}/questions`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ questionIds: [easyQuestion.body.id, hardQuestion.body.id] })
      .expect(200);

    await request(adminHttp)
      .post(`/api/v1/exams/${negMarksExamId}/publish`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(201);

    const frankCandidate = await request(adminHttp)
      .post('/api/v1/candidates')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ email: 'frank@ci-attempt.test', name: 'Frank' })
      .expect(201);

    const frankInvite = await request(adminHttp)
      .post(`/api/v1/exams/${negMarksExamId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ candidateIds: [frankCandidate.body.id] })
      .expect(201);
    const frankToken = frankInvite.body.created[0].token;

    const frankRedeem = await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: frankToken }).expect(200);
    const frankAccessToken = frankRedeem.body.accessToken;

    await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${frankAccessToken}`).send({ ...(await consentBody(runtimeHttp, frankAccessToken)) }).expect(201);

    const correctEasyOptionId = easyQuestion.body.options.find((o: { text: string }) => o.text === 'Tokyo').id;
    const wrongHardOptionId = hardQuestion.body.options.find((o: { text: string }) => o.text === 'O(n)').id;

    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${frankAccessToken}`)
      .send({ questionId: easyQuestion.body.id, selectedOptionIds: [correctEasyOptionId] })
      .expect(201);

    await request(runtimeHttp)
      .post('/api/v1/attempt/answer')
      .set('Authorization', `Bearer ${frankAccessToken}`)
      .send({ questionId: hardQuestion.body.id, selectedOptionIds: [wrongHardOptionId] })
      .expect(201);

    await request(runtimeHttp).post('/api/v1/attempt/submit').set('Authorization', `Bearer ${frankAccessToken}`).expect(201);

    const resultsResponse = await request(adminHttp)
      .get(`/api/v1/exams/${negMarksExamId}/results`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(200);
    const frankResult = resultsResponse.body.find((row: { candidateName: string }) => row.candidateName === 'Frank');

    // Raw score: +2 (correct easy) - 3 (wrong hard) = -1, floored to 0.
    expect(frankResult.score).toBe(0);
    expect(frankResult.maxScore).toBe(5);
    expect(frankResult.percentage).toBe(0);
    expect(frankResult.passFail).toBe('fail');
  });

  it('draws a pool section\'s questions matching its tag criteria at attempt-start', async () => {
    const poolExamResponse = await request(adminHttp)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Pool Exam Round' })
      .expect(201);
    const poolExamId = poolExamResponse.body.id;

    const poolSectionResponse = await request(adminHttp)
      .post(`/api/v1/exams/${poolExamId}/sections`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Pool Section' })
      .expect(201);
    const poolSectionId = poolSectionResponse.body.id;

    const tagName = `pool-tag-${randomUUID()}`;
    const poolQuestionIds: string[] = [];
    for (let i = 0; i < 3; i++) {
      const createdQuestion = await asApproved(await request(adminHttp)
        .post('/api/v1/questions')
        .set('Authorization', `Bearer ${recruiterAccessToken}`)
        .send({
          type: 'true_false', text: `Pool question ${i}`, difficulty: 'medium', marks: 1, tags: [tagName],
          options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }],
        })
        .expect(201));
      poolQuestionIds.push(createdQuestion.body.id);
    }
    const poolTagId = poolQuestionIds.length > 0
      ? (await request(adminHttp).get(`/api/v1/questions/${poolQuestionIds[0]}`).set('Authorization', `Bearer ${recruiterAccessToken}`).expect(200)).body.tags[0].id
      : '';

    await request(adminHttp)
      .patch(`/api/v1/exams/${poolExamId}/sections/${poolSectionId}`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Pool Section', selectionMode: 'pool', poolSize: 2, poolTagIds: [poolTagId] })
      .expect(200);

    await request(adminHttp)
      .post(`/api/v1/exams/${poolExamId}/publish`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(201);

    const grace = await request(adminHttp)
      .post('/api/v1/candidates')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ email: 'grace@ci-attempt.test', name: 'Grace' })
      .expect(201);
    const graceInvite = await request(adminHttp)
      .post(`/api/v1/exams/${poolExamId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ candidateIds: [grace.body.id] })
      .expect(201);
    const graceAccessToken = (
      await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: graceInvite.body.created[0].token }).expect(200)
    ).body.accessToken;

    await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${graceAccessToken}`).send({ ...(await consentBody(runtimeHttp, graceAccessToken)) }).expect(201);

    const stateResponse = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${graceAccessToken}`)
      .expect(200);

    const receivedQuestionIds = stateResponse.body.sections.flatMap((section: { questions: { id: string }[] }) => section.questions.map((question) => question.id));
    expect(receivedQuestionIds).toHaveLength(2);
    receivedQuestionIds.forEach((id: string) => expect(poolQuestionIds).toContain(id));
  });

  it('serves a stable option order across repeated reads when randomizeOrder is on', async () => {
    const randExamResponse = await request(adminHttp)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Randomized Round', randomizeOrder: true })
      .expect(201);
    const randExamId = randExamResponse.body.id;

    const randSectionResponse = await request(adminHttp)
      .post(`/api/v1/exams/${randExamId}/sections`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Section One' })
      .expect(201);
    const randSectionId = randSectionResponse.body.id;

    const manyOptionsQuestion = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'single_mcq', text: 'Pick one of many', difficulty: 'easy', marks: 1,
        options: [
          { text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }, { text: 'C', isCorrect: false },
          { text: 'D', isCorrect: false }, { text: 'E', isCorrect: false },
        ],
      })
      .expect(201));

    await request(adminHttp)
      .put(`/api/v1/exams/${randExamId}/sections/${randSectionId}/questions`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ questionIds: [manyOptionsQuestion.body.id] })
      .expect(200);

    await request(adminHttp)
      .post(`/api/v1/exams/${randExamId}/publish`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(201);

    const henry = await request(adminHttp)
      .post('/api/v1/candidates')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ email: 'henry@ci-attempt.test', name: 'Henry' })
      .expect(201);
    const henryInvite = await request(adminHttp)
      .post(`/api/v1/exams/${randExamId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ candidateIds: [henry.body.id] })
      .expect(201);
    const henryAccessToken = (
      await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: henryInvite.body.created[0].token }).expect(200)
    ).body.accessToken;

    await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${henryAccessToken}`).send({ ...(await consentBody(runtimeHttp, henryAccessToken)) }).expect(201);

    const firstRead = await request(runtimeHttp).get('/api/v1/attempt/current').set('Authorization', `Bearer ${henryAccessToken}`).expect(200);
    const secondRead = await request(runtimeHttp).get('/api/v1/attempt/current').set('Authorization', `Bearer ${henryAccessToken}`).expect(200);

    const firstOrder = firstRead.body.sections[0].questions[0].options.map((option: { id: string }) => option.id);
    const secondOrder = secondRead.body.sections[0].questions[0].options.map((option: { id: string }) => option.id);
    expect(firstOrder).toEqual(secondOrder);
  });

  it('surfaces a section\'s target duration to the candidate', async () => {
    const timedExamResponse = await request(adminHttp)
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Timed Section Round' })
      .expect(201);
    const timedExamId = timedExamResponse.body.id;

    const timedSectionResponse = await request(adminHttp)
      .post(`/api/v1/exams/${timedExamId}/sections`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ title: 'Section One', targetDurationMinutes: 15 })
      .expect(201);
    const timedSectionId = timedSectionResponse.body.id;

    const timedQuestion = await asApproved(await request(adminHttp)
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({
        type: 'true_false', text: 'Timed section question', difficulty: 'easy', marks: 1,
        options: [{ text: 'True', isCorrect: true }, { text: 'False', isCorrect: false }],
      })
      .expect(201));

    await request(adminHttp)
      .put(`/api/v1/exams/${timedExamId}/sections/${timedSectionId}/questions`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ questionIds: [timedQuestion.body.id] })
      .expect(200);

    await request(adminHttp)
      .post(`/api/v1/exams/${timedExamId}/publish`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .expect(201);

    const ivy = await request(adminHttp)
      .post('/api/v1/candidates')
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ email: 'ivy@ci-attempt.test', name: 'Ivy' })
      .expect(201);
    const ivyInvite = await request(adminHttp)
      .post(`/api/v1/exams/${timedExamId}/invitations`)
      .set('Authorization', `Bearer ${recruiterAccessToken}`)
      .send({ candidateIds: [ivy.body.id] })
      .expect(201);
    const ivyAccessToken = (
      await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: ivyInvite.body.created[0].token }).expect(200)
    ).body.accessToken;

    await request(runtimeHttp).post('/api/v1/attempt/start').set('Authorization', `Bearer ${ivyAccessToken}`).send({ ...(await consentBody(runtimeHttp, ivyAccessToken)) }).expect(201);

    const stateResponse = await request(runtimeHttp)
      .get('/api/v1/attempt/current')
      .set('Authorization', `Bearer ${ivyAccessToken}`)
      .expect(200);

    expect(stateResponse.body.sections[0].targetDurationMinutes).toBe(15);
  });
});
