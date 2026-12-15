import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { notOnHold } from '../src/assessments/asmt-rules';
import { asApproved } from './fixtures/approved-question';
import { ProctoringRetentionService } from '../src/proctoring-retention/proctoring-retention.service';

/** The notice text as the runtime stores and hashes it (proctoring-consent.ts consentText): the rows, then the box. */
const noticeOf = (rows: { what: string; how: string }[], agreement: string) => [...rows.map((r) => `${r.what}: ${r.how}`), `Agreement: ${agreement}`].join('\n');
import { AiApiKeyResolverService } from '@exam-platform/shared';
import { AttemptAnalysisService } from '../../exam-runtime/src/proctoring-analysis/attempt-analysis.service';
import { consentBody } from './fixtures/consent';

// Founder answers 3189-3203 (8 Dec 2026, "fix the bugs first"): proctoring privacy fixes, end to end against the real
// database (forced RLS, the app role):
//   3193 the agreement is a candidate_consents row (purpose 'proctoring') with the notice version the candidate read;
//        the consent rows name the AI review (provider and country) when screen capture is on;
//   3195 opening the candidate report or the proctoring log (signed pictures) writes an audit row; another company none;
//   3196 attempts, proctoring events and face enrolments are out of reach inside a support session;
//   3197 a candidate under legal hold keeps their evidence: the retention filter and the requested erasure wait;
//   3201 invitation tokens are stored as SHA-256; the link works, the stored value does not; a resend ends the old link.
describe('Proctoring privacy (answers 3189-3203)', () => {
  let adminApp: INestApplication;
  let runtimeApp: INestApplication;
  let http: ReturnType<INestApplication['getHttpServer']>;
  let runtimeHttp: ReturnType<INestApplication['getHttpServer']>;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const run = randomUUID().slice(0, 8);
  const PASSWORD = 'Corr3ct-Horse-Battery';
  type Who = 'adminA' | 'adminB';
  const token = {} as Record<Who, string>;
  const users = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(http)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const cand = (ct: string, method: 'get' | 'post', path: string) => request(runtimeHttp)[method](`/api/v1${path}`).set('Authorization', `Bearer ${ct}`);
  const inOrg = <T>(o: string, fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const sha = (s: string) => createHash('sha256').update(s).digest('hex');
  const redeem = (t: string) => request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: t });

  /** A published exam in company A (screen capture on when asked), a new candidate and their invitation. */
  const invite = async (screen = false, monitored = true) => {
    const exam = (await api('adminA', 'post', '/exams').send({ title: `PP ${run} ${randomUUID().slice(0, 4)}` }).expect(201)).body.id as string;
    const section = (await api('adminA', 'post', `/exams/${exam}/sections`).send({ title: 'Java' }).expect(201)).body.id;
    await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token.adminA}`).send({ questionIds: [ids.q] }).expect(200);
    // Unmonitored: nothing goes to an AI model (the default proctor mode turns webcam AI on).
    if (!monitored) await inOrg(org.A.id, (tx) => tx.exam.update({ where: { id: exam }, data: { enableAntiCheating: false } }));
    if (screen) await inOrg(org.A.id, (tx) => tx.exam.update({ where: { id: exam }, data: { enableAntiCheating: true, screenCaptureEnabled: true } }));
    await api('adminA', 'post', `/exams/${exam}/publish`).expect(201);
    const candidateId = (await api('adminA', 'post', '/candidates').send({ email: `p-${randomUUID().slice(0, 8)}@pp.test`, name: 'Priya' }).expect(201)).body.id as string;
    const inv = (await api('adminA', 'post', `/exams/${exam}/invitations`).send({ candidateIds: [candidateId] }).expect(201)).body.created[0];
    return { exam, candidateId, invitationId: inv.id as string, link: inv.token as string };
  };
  const started = async (screen = false, monitored = true) => {
    const i = await invite(screen, monitored);
    const ct = (await redeem(i.link).expect(200)).body.accessToken as string;
    const current = (await cand(ct, 'get', '/attempt/current').expect(200)).body;
    const attemptId = (await cand(ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, ct)) }).expect(201)).body.id as string;
    return { ...i, ct, attemptId, current };
  };

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }));
    ({ app: runtimeApp } = await bootRuntimeApp());
    http = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `pp-plan-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 100 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `PP ${k}`, slug: `pp-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const hash = await argon2.hash(PASSWORD);
    for (const [who, k] of [['adminA', 'A'], ['adminB', 'B']] as const) {
      const o = org[k];
      users[who] = (await inOrg(o.id, (tx) => tx.user.create({ data: { organizationId: o.id, email: `${who}-${run}@pp.test`, name: `${who} ${run}`, passwordHash: hash, role: 'org_admin' } }))).id;
      token[who] = (await request(http).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `${who}-${run}@pp.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    ids.q = (await asApproved(await api('adminA', 'post', '/questions').send({ type: 'single_mcq', text: `Capital ${run}?`, difficulty: 'easy', marks: 10, options: [{ text: 'Yes', isCorrect: true }, { text: 'No', isCorrect: false }] }).expect(201))).body.id;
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

  describe('3193: the monitoring agreement', () => {
    it('shows the AI review row with the provider and country, and stores the agreement with the notice the candidate read', async () => {
      const s = await started(true);
      const rows = s.current.exam.consentRows as { what: string; how: string }[];
      expect(rows.find((r) => r.what === 'Screen')?.how).toBe('Screenshots of your whole screen about every minute, and when a rule is broken');
      expect(rows.find((r) => r.what === 'AI review')?.how).toMatch(/checked by an AI model from Anthropic \(United States\)\. A person reviews every flag/);
      const attempt = await inOrg(org.A.id, (tx) => tx.attempt.findUniqueOrThrow({ where: { id: s.attemptId } }));
      expect(attempt.proctoringConsentId).toBeTruthy();
      const consent = await inOrg(org.A.id, (tx) => tx.candidateConsent.findUniqueOrThrow({ where: { id: attempt.proctoringConsentId! } }));
      expect(consent).toMatchObject({ candidateId: s.candidateId, purpose: 'proctoring', source: 'assessment', withdrawnAt: null });
      const notice = await inOrg(org.A.id, (tx) => tx.consentNotice.findUniqueOrThrow({ where: { id: consent.noticeId } }));
      // The stored notice is every row and the consent box's sentence, as the candidate read them (W-020 follow-ups).
      expect(notice.text).toBe(noticeOf(rows, s.current.exam.consentAgreement));
      // The same text next time is the same notice version; a test without screen capture is a new version.
      const again = await started(true);
      const c2 = await inOrg(org.A.id, async (tx) => tx.candidateConsent.findUniqueOrThrow({ where: { id: (await tx.attempt.findUniqueOrThrow({ where: { id: again.attemptId } })).proctoringConsentId! } }));
      expect(c2.noticeId).toBe(consent.noticeId);
      const plain = await started(false, false);
      expect((plain.current.exam.consentRows as { what: string }[]).map((r) => r.what)).not.toContain('AI review');
      const c3 = await inOrg(org.A.id, async (tx) => tx.candidateConsent.findUniqueOrThrow({ where: { id: (await tx.attempt.findUniqueOrThrow({ where: { id: plain.attemptId } })).proctoringConsentId! } }));
      expect(c3.version).toBe(notice.version + 1);
    });

    it('negative: no agreement, no attempt and no consent row', async () => {
      const i = await invite(true);
      const ct = (await redeem(i.link).expect(200)).body.accessToken as string;
      await cand(ct, 'post', '/attempt/start').send({ consent: false }).expect(400);
      expect(await inOrg(org.A.id, (tx) => tx.candidateConsent.count({ where: { candidateId: i.candidateId, purpose: 'proctoring' } }))).toBe(0);
    });

    it('negative: the database refuses an unknown consent purpose', async () => {
      const n = await inOrg(org.A.id, (tx) => tx.consentNotice.findFirstOrThrow({ where: { purpose: 'proctoring' } }));
      await expect(inOrg(org.A.id, (tx) => tx.consentNotice.create({ data: { organizationId: org.A.id, purpose: 'marketing', version: 1, text: 'x' } }))).rejects.toThrow();
      expect(n.purpose).toBe('proctoring');
    });
  });

  // Security review (8 Dec 2026), one round of fixes.
  describe('review: the consent notice under load, and the text agreed to is the text stored', () => {
    /** A published monitored exam in company B (no notice there yet), and `n` invited candidates signed in. */
    const signedInB = async (n: number, screen: boolean) => {
      ids.qB ??= (await asApproved(await api('adminB', 'post', '/questions').send({ type: 'single_mcq', text: `B ${run}?`, difficulty: 'easy', marks: 10, options: [{ text: 'Yes', isCorrect: true }, { text: 'No', isCorrect: false }] }).expect(201))).body.id;
      const exam = (await api('adminB', 'post', '/exams').send({ title: `PB ${run} ${randomUUID().slice(0, 4)}` }).expect(201)).body.id as string;
      const section = (await api('adminB', 'post', `/exams/${exam}/sections`).send({ title: 'Java' }).expect(201)).body.id;
      await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token.adminB}`).send({ questionIds: [ids.qB] }).expect(200);
      if (screen) await inOrg(org.B.id, (tx) => tx.exam.update({ where: { id: exam }, data: { enableAntiCheating: true, screenCaptureEnabled: true } }));
      await api('adminB', 'post', `/exams/${exam}/publish`).expect(201);
      const candidateIds: string[] = [];
      for (let i = 0; i < n; i++) candidateIds.push((await api('adminB', 'post', '/candidates').send({ email: `b-${randomUUID().slice(0, 8)}@pp.test`, name: 'Ravi' }).expect(201)).body.id);
      const created = (await api('adminB', 'post', `/exams/${exam}/invitations`).send({ candidateIds }).expect(201)).body.created as { token: string }[];
      return Promise.all(created.map(async (c) => (await redeem(c.token).expect(200)).body.accessToken as string));
    };
    const notices = () => inOrg(org.B.id, (tx) => tx.consentNotice.findMany({ where: { purpose: 'proctoring' }, orderBy: { version: 'asc' } }));

    it('20 candidates starting at once all start and share one notice; another text is one more notice, not one per start', async () => {
      const cts = await signedInB(20, false);
      const res = await Promise.all(cts.map(async (ct) => cand(ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, ct)) })));
      expect(res.map((r) => r.status)).toEqual(cts.map(() => 201));
      const first = await notices();
      expect(first).toHaveLength(1);
      const used = await inOrg(org.B.id, (tx) => tx.candidateConsent.findMany({ where: { purpose: 'proctoring' }, select: { noticeId: true } }));
      expect(used).toHaveLength(20);
      expect(new Set(used.map((u) => u.noticeId))).toEqual(new Set([first[0]!.id]));
      // Two exams with screen capture (another text), started twice: one more notice, version 2.
      for (const ct of [...(await signedInB(1, true)), ...(await signedInB(1, true))]) await cand(ct, 'post', '/attempt/start').send({ ...(await consentBody(runtimeHttp, ct)) }).expect(201);
      expect((await notices()).map((n) => n.version)).toEqual([1, 2]);
    });

    it('negative: Start is refused with CONSENT_CHANGED when the AI provider changes between the page and Start', async () => {
      const [ct] = await signedInB(1, true);
      const shown = (await cand(ct!, 'get', '/attempt/current').expect(200)).body.exam as { consentHash: string; consentAgreement: string; consentRows: { what: string; how: string }[] };
      expect(shown.consentHash).toBe(sha(noticeOf(shown.consentRows, shown.consentAgreement)));
      const original = await prisma.organization.findUniqueOrThrow({ where: { id: org.B.id }, select: { aiProvider: true, aiBaseUrl: true } });
      await prisma.organization.update({ where: { id: org.B.id }, data: { aiProvider: 'openai-compatible', aiBaseUrl: 'https://llm.example.org/v1', aiApiKeyEncrypted: null } });
      const attempts = () => inOrg(org.B.id, (tx) => tx.attempt.count());
      const before = await attempts();
      try {
        const refused = await cand(ct!, 'post', '/attempt/start').send({ consent: true, consentHash: shown.consentHash }).expect(409);
        expect(refused.body.code).toBe('CONSENT_CHANGED');
        expect(await attempts()).toBe(before);
        // The page fetches the new text; agreeing to it starts.
        const again = (await cand(ct!, 'get', '/attempt/current').expect(200)).body.exam as { consentHash: string };
        expect(again.consentHash).not.toBe(shown.consentHash);
        await cand(ct!, 'post', '/attempt/start').send({ consent: true, consentHash: again.consentHash }).expect(201);
      } finally {
        await prisma.organization.update({ where: { id: org.B.id }, data: { aiProvider: original.aiProvider, aiBaseUrl: original.aiBaseUrl } });
      }
    });
  });

  describe('review: strict fingerprint, and AI only when the agreement named it', () => {
    it('negative: a monitored Start without the fingerprint is refused with CONSENT_CHANGED; an unmonitored one starts', async () => {
      const m = await invite(true);
      const mct = (await redeem(m.link).expect(200)).body.accessToken as string;
      expect((await cand(mct, 'post', '/attempt/start').send({ consent: true }).expect(409)).body.code).toBe('CONSENT_CHANGED');
      expect(await inOrg(org.A.id, (tx) => tx.attempt.count({ where: { invitationId: m.invitationId } }))).toBe(0);
      const u = await invite(false, false);
      const uct = (await redeem(u.link).expect(200)).body.accessToken as string;
      await cand(uct, 'post', '/attempt/start').send({ consent: true }).expect(201);
    });

    it('a test started while AI was not set up never goes to AI, even after a key is added and it is reanalysed', async () => {
      // AI is not set up (the key lookup fails), so the page has no AI review row.
      const noKey = jest.spyOn(runtimeApp.get(AiApiKeyResolverService), 'resolve').mockRejectedValue(new Error('no AI key'));
      let s: Awaited<ReturnType<typeof started>>;
      try {
        s = await started();
      } finally {
        noKey.mockRestore();
      }
      expect((s.current.exam.consentRows as { what: string }[]).map((r) => r.what)).not.toContain('AI review');
      await inOrg(org.A.id, (tx) => tx.proctoringEvent.create({ data: { attemptId: s.attemptId, eventType: 'tab_switch', severity: 'medium' } }));
      await runtimeApp.get(AttemptAnalysisService).analyze(s.attemptId);
      const row = await inOrg(org.A.id, (tx) => tx.proctoringAnalysis.findUniqueOrThrow({ where: { attemptId: s.attemptId } }));
      expect(row.status).toBe('skipped_no_consent');
    });
  });

  describe('3195: opening evidence is audited', () => {
    it('the candidate report and the proctoring log each write an audit row for the viewer', async () => {
      const s = await started();
      await api('adminA', 'get', `/exams/${s.exam}/candidates/${s.candidateId}/report?attemptId=${s.attemptId}`).expect(200);
      await api('adminA', 'get', `/attempts/${s.attemptId}/proctoring-events`).expect(200);
      const rows = await inOrg(org.A.id, (tx) => tx.auditLog.findMany({ where: { action: 'asmt.evidence.viewed', entityId: s.attemptId }, orderBy: { createdAt: 'asc' } }));
      expect(rows.map((r) => [r.actorUserId, (JSON.parse(r.metadataJson ?? '{}') as { view: string }).view])).toEqual([
        [users.adminA, 'candidate_report'],
        [users.adminA, 'proctoring_log'],
      ]);
    });

    it('negative: another company sees nothing and nothing is recorded', async () => {
      const s = await started();
      await api('adminB', 'get', `/attempts/${s.attemptId}/proctoring-events`).expect(404);
      await api('adminB', 'get', `/exams/${s.exam}/candidates/${s.candidateId}/report?attemptId=${s.attemptId}`).expect(404);
      expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { action: 'asmt.evidence.viewed', entityId: s.attemptId } }))).toBe(0);
    });
  });

  describe('3196: support sessions', () => {
    it('attempts, proctoring events and face enrolments are out of reach inside a support session', async () => {
      const s = await started();
      await inOrg(org.A.id, async (tx) => {
        await tx.proctoringEvent.create({ data: { attemptId: s.attemptId, eventType: 'tab_switch', severity: 'low' } });
        await tx.faceEnrolment.create({ data: { attemptId: s.attemptId, status: 'not_verified' } });
      });
      const count = (supportSessionId: string | null) =>
        tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false, supportSessionId }, async (tx) => [
          await tx.attempt.count({ where: { id: s.attemptId } }),
          await tx.proctoringEvent.count({ where: { attemptId: s.attemptId } }),
          await tx.faceEnrolment.count({ where: { attemptId: s.attemptId } }),
        ]);
      expect(await count(null)).toEqual([1, 1, 1]);
      expect(await count(randomUUID())).toEqual([0, 0, 0]);
      // Nor can one be planted from inside a support session.
      await expect(
        tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false, supportSessionId: randomUUID() }, (tx) =>
          tx.proctoringEvent.create({ data: { attemptId: s.attemptId, eventType: 'tab_switch', severity: 'low', organizationId: org.A.id } }),
        ),
      ).rejects.toThrow();
    });
  });

  describe('3197: legal hold', () => {
    it('a candidate under legal hold keeps their evidence: retention skips it and the erasure waits until the hold is lifted', async () => {
      const s = await started();
      await inOrg(org.A.id, (tx) => tx.proctoringEvent.create({ data: { attemptId: s.attemptId, eventType: 'webcam_snapshot', severity: 'low', metadataJson: JSON.stringify({ snapshot: `local-blob:webcam-snapshots/${s.attemptId}.jpg` }) } }));
      await cand(s.ct, 'post', '/attempt/submit').send({}).expect(201);
      const deletable = () => inOrg(org.A.id, (tx) => tx.proctoringEvent.count({ where: { attemptId: s.attemptId, AND: [notOnHold(new Date())] } }));
      expect(await deletable()).toBe(1);
      await api('adminA', 'put', `/hiring/candidates/${s.candidateId}/legal-hold`).send({ on: true, reason: 'Dispute raised by the candidate on 3 Nov 2026.' }).expect(200);
      expect(await deletable()).toBe(0);
      // The candidate asks to erase: the privacy page says it is held, and the nightly sweep leaves everything.
      expect((await cand(s.ct, 'post', '/attempt/privacy/erase').send({}).expect(200)).body).toMatchObject({ held: true, request: { status: 'waiting' } });
      const sweep = adminApp.get(ProctoringRetentionService);
      await sweep.eraseRequested();
      expect((await cand(s.ct, 'get', '/attempt/privacy').expect(200)).body).toMatchObject({ recordings: { frames: 1 }, request: { status: 'waiting' } });
      // Lifted: the next sweep erases.
      await api('adminA', 'put', `/hiring/candidates/${s.candidateId}/legal-hold`).send({ on: false }).expect(200);
      expect(await deletable()).toBe(1);
      await sweep.eraseRequested();
      expect((await cand(s.ct, 'get', '/attempt/privacy').expect(200)).body).toMatchObject({ recordings: { frames: 0 }, held: false, request: { status: 'done' } });
    });
  });

  describe('review: legal hold also keeps accommodation files', () => {
    it("a held candidate's accommodation file survives the nightly run; one not held is removed", async () => {
      const held = await invite();
      const free = await invite();
      const decidedAt = new Date('2020-01-06T10:00:00Z');
      const file = (i: { invitationId: string }) =>
        inOrg(org.A.id, (tx) => tx.accommodationRequest.create({ data: { invitationId: i.invitationId, kinds: ['time'], approvedKinds: ['time'], status: 'approved', decidedBy: users.adminA, decidedAt, evidencePath: `local-blob:accommodation/${i.invitationId}.pdf`, evidenceName: 'note.pdf', evidenceType: 'application/pdf' } }));
      const [h, f] = [await file(held), await file(free)];
      await api('adminA', 'put', `/hiring/candidates/${held.candidateId}/legal-hold`).send({ on: true, reason: 'Dispute raised by the candidate on 3 Nov 2026.' }).expect(200);
      await adminApp.get(ProctoringRetentionService).pruneAccommodation();
      const path = (id: string) => inOrg(org.A.id, async (tx) => (await tx.accommodationRequest.findUniqueOrThrow({ where: { id } })).evidencePath);
      expect(await path(h.id)).toBe(`local-blob:accommodation/${held.invitationId}.pdf`);
      expect(await path(f.id)).toBeNull();
    });
  });

  describe('review: walk-in registration never returns the link', () => {
    it('a new and an already-invited email get the same answer; a new link goes out at most once in 15 minutes, and then the old one stops working', async () => {
      const exam = (await api('adminA', 'post', '/exams').send({ title: `WI ${run}` }).expect(201)).body.id as string;
      const section = (await api('adminA', 'post', `/exams/${exam}/sections`).send({ title: 'Java' }).expect(201)).body.id;
      await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token.adminA}`).send({ questionIds: [ids.q] }).expect(200);
      await api('adminA', 'post', `/exams/${exam}/publish`).expect(201);
      await inOrg(org.A.id, (tx) => tx.exam.update({ where: { id: exam }, data: { walkInEnabled: true } }));
      const email = adminApp.get(EmailService) as unknown as { send: jest.Mock };
      const register = (address: string) => request(http).post(`/api/v1/public/walk-in/${org.A.slug}/register`).send({ examId: exam, name: 'Meera Iyer', email: address });
      const linkTo = async (address: string) => {
        for (let i = 0; i < 50 && !email.send.mock.calls.some((c) => c[0].to === address); i++) await new Promise((r) => setTimeout(r, 100));
        const html = email.send.mock.calls.filter((c) => c[0].to === address).at(-1)![0].html as string;
        return /token=([0-9a-f]{64})/.exec(html)![1]!;
      };
      const address = `w-${randomUUID().slice(0, 8)}@pp.test`;
      const first = await register(address);
      const firstLink = await linkTo(address);
      email.send.mockClear();
      // Two quick re-registrations (a stranger re-posting the form): the same answer, no email, the link still works.
      const again = await register(address);
      const third = await register(address);
      const other = await register(`w-${randomUUID().slice(0, 8)}@pp.test`);
      expect([first.status, again.status, third.status, other.status]).toEqual([201, 201, 201, 201]);
      expect(first.body).toEqual({ token: null });
      for (const r of [again, third, other]) expect(r.body).toEqual(first.body);
      await new Promise((r) => setTimeout(r, 300));
      expect(email.send.mock.calls.filter((c) => c[0].to === address)).toHaveLength(0);
      await redeem(firstLink).expect(200);
      // 15 minutes later (the last link's time moved back): registering again sends a new link; the old one ends.
      const back = new Date(Date.now() - 16 * 60 * 1000);
      await inOrg(org.A.id, (tx) => tx.invitation.updateMany({ where: { examId: exam, candidate: { email: address } }, data: { linkSentAt: back } }));
      expect((await register(address)).body).toEqual(first.body);
      const secondLink = await linkTo(address);
      expect(secondLink).not.toBe(firstLink);
      expect(email.send.mock.calls.filter((c) => c[0].to === address)).toHaveLength(1);
      await redeem(firstLink).expect(404);
      await redeem(secondLink).expect(200);
    });
  });

  describe('3201: invitation tokens are stored hashed', () => {
    it('the database keeps the SHA-256; the link signs in, the stored value does not', async () => {
      const i = await invite();
      const row = await inOrg(org.A.id, (tx) => tx.invitation.findUniqueOrThrow({ where: { id: i.invitationId } }));
      expect(row.token).toBe(sha(i.link));
      expect(row.token).not.toBe(i.link);
      await redeem(i.link).expect(200);
      await redeem(row.token).expect(404);
    });

    it('a resend makes a new link and the old one stops working', async () => {
      const i = await invite();
      const resent = (await api('adminA', 'post', `/invitations/${i.invitationId}/resend`).expect(201)).body;
      expect(resent.token).not.toBe(i.link);
      expect((await inOrg(org.A.id, (tx) => tx.invitation.findUniqueOrThrow({ where: { id: i.invitationId } }))).token).toBe(sha(resent.token));
      await redeem(i.link).expect(404);
      await redeem(resent.token).expect(200);
    });

    it('negative: a forged Safe Exam Browser link does not sign in', async () => {
      const i = await invite();
      await redeem(`seb.${i.invitationId}.${'0'.repeat(64)}`).expect(404);
    });
  });
});
