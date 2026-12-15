import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { markSteppedUp } from './fixtures/step-up';

// Proctoring part 3 (answers 3195, 3196, 3201, 3222), end to end against the real database (forced RLS, the app role):
// a candidate's manual identity check goes to the ID review queue, not the accommodation queue; one proctor clears it;
// refusing is proposed by one and confirmed or sent back by another, never the same person (API and database); the
// stored row has no document number, face score or photo; company B and other keys see nothing.

describe('Proctoring part 3: the ID review queue', () => {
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
  type Who = 'adminA' | 'adminB' | 'writer' | 'proctor' | 'proctor2' | 'evaluator' | 'reader';
  const token = {} as Record<Who, string>;
  const users = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post', path: string) => request(http)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const cand = (ct: string, method: 'get' | 'post', path: string) => request(runtimeHttp)[method](`/api/v1${path}`).set('Authorization', `Bearer ${ct}`);
  const inOrg = <T>(o: string, fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 doctor letter').toString('base64')}`;
  const FAKE_PDF = `data:application/pdf;base64,${Buffer.from('<html><script>alert(1)</script>').toString('base64')}`;

  /** A published test with one question and a signed-in candidate invited to it (in company A unless said). */
  const candidate = async (o: 'A' | 'B' = 'A', who: Who = 'adminA', face = false) => {
    const exam = (await api(who, 'post', '/exams').send({ title: `IDR ${run} ${randomUUID().slice(0, 4)}`, faceVerificationEnabled: face }).expect(201)).body.id;
    const section = (await api(who, 'post', `/exams/${exam}/sections`).send({ title: 'One' }).expect(201)).body.id;
    await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token[who]}`).send({ questionIds: [ids[`q${o}`]] }).expect(200);
    await api(who, 'post', `/exams/${exam}/publish`).expect(201);
    const c = (await api(who, 'post', '/candidates').send({ email: `c-${randomUUID().slice(0, 8)}@idr.test`, name: 'Asha' }).expect(201)).body.id;
    const inv = (await api(who, 'post', `/exams/${exam}/invitations`).send({ candidateIds: [c] }).expect(201)).body.created[0];
    const ct = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: inv.token }).expect(200)).body.accessToken as string;
    return { exam, invitation: inv.id as string, ct };
  };

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn().mockResolvedValue({ success: true }) }));
    ({ app: runtimeApp } = await bootRuntimeApp());
    http = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `idr-plan-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `IDR ${k}`, slug: `idr-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const hash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['writer', 'A', 'panel', ['asmt.test.manage']],
      ['proctor', 'A', 'panel', ['asmt.proctor']],
      ['proctor2', 'A', 'panel', ['asmt.proctor']],
      ['evaluator', 'A', 'panel', ['asmt.evaluate']],
      ['reader', 'A', 'panel', ['asmt.results.view']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k];
      const permissionProfileId = keys ? (await inOrg(o.id, (tx) => tx.permissionProfile.create({ data: { organizationId: o.id, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await inOrg(o.id, (tx) => tx.user.create({ data: { organizationId: o.id, email: `${who}-${run}@idr.test`, name: `${who} ${run}`, passwordHash: hash, role, permissionProfileId } }))).id;
      token[who] = (await request(http).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `${who}-${run}@idr.test`, password: PASSWORD }).expect(200)).body.accessToken;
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

  const queue = async (who: Who) => (await api(who, 'get', '/asmt/id-reviews').expect(200)).body as { id: string; candidate: string; status: string; proposal: { mine: boolean } | null }[];
  const ask = async () => {
    const c = await candidate('A', 'adminA', true);
    const help = (await cand(c.ct, 'post', '/attempt/accommodation').send({ kinds: ['identity'] }).expect(201)).body;
    expect(help.identityCheck).toBe('asked');
    const row = await inOrg(org.A.id, (tx) => tx.idReview.findFirstOrThrow({ where: { invitationId: c.invitation } }));
    return { ...c, id: row.id };
  };

  it('the manual check goes to the ID review queue, not to the test owner; nothing about the ID is stored', async () => {
    const c = await ask();
    expect(await inOrg(org.A.id, (tx) => tx.accommodationRequest.count({ where: { invitationId: c.invitation } }))).toBe(0);
    expect((await queue('proctor')).map((r) => r.id)).toContain(c.id);
    const row = await inOrg(org.A.id, (tx) => tx.idReview.findUniqueOrThrow({ where: { id: c.id } }));
    expect(Object.keys(row).sort()).toEqual(['clearedAt', 'clearedBy', 'createdAt', 'id', 'invitationId', 'organizationId', 'proposedAt', 'proposedBy', 'proposedReason', 'reason', 'refusedAt', 'refusedBy', 'source', 'status']);
    // Asked again while open: refused; the candidate is told a proctor is checking.
    await cand(c.ct, 'post', '/attempt/accommodation').send({ kinds: ['identity'] }).expect(409);
  });

  it('one proctor clears with a reason; the candidate may start without the photo', async () => {
    const c = await ask();
    await api('proctor', 'post', `/asmt/id-reviews/${c.id}/clear`).send({ reason: 'short' }).expect(400);
    expect((await api('proctor', 'post', `/asmt/id-reviews/${c.id}/clear`).send({ reason: 'Matched the admit card on video' }).expect(200)).body).toEqual({ status: 'cleared' });
    expect((await cand(c.ct, 'get', '/attempt/accommodation').expect(200)).body.identityCheck).toBe('cleared');
    await api('proctor2', 'post', `/asmt/id-reviews/${c.id}/clear`).send({ reason: 'Matched the admit card again' }).expect(409);
    const audit = await inOrg(org.A.id, (tx) => tx.auditLog.findFirstOrThrow({ where: { entityId: c.id, action: 'asmt.id_review.cleared' } }));
    expect(audit.actorUserId).toBe(users.proctor);
  });

  it('refusing takes two different people: the proposer cannot confirm (API and database); send back returns it', async () => {
    const c = await ask();
    await api('proctor', 'post', `/asmt/id-reviews/${c.id}/propose-refusal`).send({ reason: 'Face did not match the photo' }).expect(200);
    expect((await queue('proctor')).find((r) => r.id === c.id)).toMatchObject({ status: 'refusal_proposed', proposal: { mine: true } });
    expect((await cand(c.ct, 'get', '/attempt/accommodation').expect(200)).body.identityCheck).toBe('asked');
    await api('proctor', 'post', `/asmt/id-reviews/${c.id}/confirm-refusal`).expect(403);
    await expect(inOrg(org.A.id, (tx) => tx.idReview.update({ where: { id: c.id }, data: { status: 'refused', refusedBy: users.proctor, refusedAt: new Date() } }))).rejects.toThrow(/id_reviews_two_people_check/);
    await api('proctor2', 'post', `/asmt/id-reviews/${c.id}/send-back`).send({ reason: 'Ask for a live video check first' }).expect(200);
    expect((await queue('proctor2')).find((r) => r.id === c.id)).toMatchObject({ status: 'pending', proposal: null });
    await api('proctor', 'post', `/asmt/id-reviews/${c.id}/propose-refusal`).send({ reason: 'Video check: a different person' }).expect(200);
    expect((await api('proctor2', 'post', `/asmt/id-reviews/${c.id}/confirm-refusal`).expect(200)).body).toEqual({ status: 'refused' });
    expect((await cand(c.ct, 'get', '/attempt/accommodation').expect(200)).body.identityCheck).toBe('refused');
    await cand(c.ct, 'post', '/attempt/accommodation').send({ kinds: ['identity'] }).expect(400);
  });

  it('negative: company B, an evaluator, a results reader and the app itself see or change nothing; the owner cannot approve identity', async () => {
    const c = await ask();
    expect((await queue('adminB')).some((r) => r.id === c.id)).toBe(false);
    await api('adminB', 'post', `/asmt/id-reviews/${c.id}/clear`).send({ reason: 'Matched the admit card on video' }).expect(404);
    await api('evaluator', 'get', '/asmt/id-reviews').expect(403);
    await api('reader', 'post', `/asmt/id-reviews/${c.id}/clear`).send({ reason: 'Matched the admit card on video' }).expect(403);
    await expect(inOrg(org.A.id, (tx) => tx.idReview.deleteMany({ where: { id: c.id } }))).rejects.toThrow(/permission denied/);
    // An older request with the identity check is still decided by the owner for its other help only.
    const legacy = await inOrg(org.A.id, (tx) => tx.accommodationRequest.create({ data: { invitationId: c.invitation, kinds: ['font', 'identity'] } }));
    await api('writer', 'post', `/asmt/accommodations/${legacy.id}/decide`).send({ approvedKinds: ['font', 'identity'] }).expect(400);
  });
});
