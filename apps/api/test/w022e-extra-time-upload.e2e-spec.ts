import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { asApproved } from './fixtures/approved-question';
import { consentBody } from './fixtures/consent';

// Answer 3218 (W-022e): staff set extra time on one invitation (POST invitations/:id/accommodation, 0 to 300 %, audited,
// only until the candidate starts) and invite a whole list from a file (POST candidates/bulk-upload-invite). Another
// company can do neither on our tests or invitations.
describe('W-022e extra time on one invitation and upload-and-invite', () => {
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
    planId = (await prisma.plan.create({ data: { name: `w022e-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const hash = await argon2.hash('RecruiterPassw0rd!');
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `W022e ${k}`, slug: `w022e-${k.toLowerCase()}-${run}`, planId } });
      org[k].id = o.id;
      org[k].slug = o.slug;
      await tenantPrisma.forTenant({ organizationId: o.id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o.id, email: `recruiter@w022e-${k}-${run}.test`, passwordHash: hash, role: 'recruiter' } }));
      org[k].token = (await request(admin).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `recruiter@w022e-${k}-${run}.test`, password: 'RecruiterPassw0rd!' }).expect(200)).body.accessToken;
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

  const publishedTest = async () => {
    const title = `W022e ${++n}`;
    const id = (await A.post('/exams', { title }).expect(201)).body.id as string;
    const section = (await A.post(`/exams/${id}/sections`, { title: 'Only' }).expect(201)).body.id as string;
    const q = (await asApproved(await A.post('/questions', { type: 'single_mcq', text: `Question ${n} of ${run}?`, difficulty: 'easy', marks: 1, options: [{ text: 'No', isCorrect: false }, { text: 'Yes', isCorrect: true }] }).expect(201))).body.id as string;
    await A.put(`/exams/${id}/sections/${section}/questions`, { questionIds: [q] }).expect(200);
    await A.post(`/exams/${id}/publish`).expect(201);
    return id;
  };
  const invite = async (exam: string) => {
    const cand = (await A.post('/candidates', { email: `c${++n}@w022e-${run}.test`, name: `Candidate ${n}` }).expect(201)).body.id as string;
    const created = (await A.post(`/exams/${exam}/invitations`, { candidateIds: [cand] }).expect(201)).body.created[0] as { id: string; token: string };
    return created;
  };
  const extraOf = async (id: string) => ((await A.get('/asmt/invitations').expect(200)).body as { id: string; extraTimePercent: number }[]).find((r) => r.id === id)?.extraTimePercent;

  it('sets extra time on one invitation (audited); out-of-range, after the start or for another company is refused', async () => {
    const exam = await publishedTest();
    const inv = await invite(exam);
    await A.post(`/invitations/${inv.id}/accommodation`, { extraTimePercent: 50 }).expect(201);
    expect(await extraOf(inv.id)).toBe(50);
    const audit = await tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, (tx) => tx.auditLog.findMany({ where: { entityId: inv.id, action: 'invitation.accommodation_updated' } }));
    expect(audit).toHaveLength(1);
    for (const bad of [301, -1, 12.5]) await A.post(`/invitations/${inv.id}/accommodation`, { extraTimePercent: bad }).expect(400);
    await as('B').post(`/invitations/${inv.id}/accommodation`, { extraTimePercent: 10 }).expect(404);
    expect(await extraOf(inv.id)).toBe(50);
    await A.post(`/invitations/${inv.id}/accommodation`, { extraTimePercent: 0 }).expect(201);
    expect(await extraOf(inv.id)).toBe(0);
    // Once the candidate starts, it cannot change, and the refusal is in plain words.
    const ct = (await request(runtime).post('/api/v1/candidate-auth/redeem').send({ token: inv.token }).expect(200)).body.accessToken as string;
    await request(runtime).post('/api/v1/attempt/start').set('Authorization', `Bearer ${ct}`).send(await consentBody(runtime, ct)).expect(201);
    const late = await A.post(`/invitations/${inv.id}/accommodation`, { extraTimePercent: 25 }).expect(400);
    expect(late.body.message).toBe('The candidate has already started this test, so the extra time can no longer change.');
    expect(await extraOf(inv.id)).toBe(0);
  });

  it('invites a list from a CSV, reporting skipped and unread rows; another company cannot use our test', async () => {
    const exam = await publishedTest();
    const already = await A.post('/candidates', { email: `known@w022e-${run}.test`, name: 'Known Person' }).expect(201);
    await A.post(`/exams/${exam}/invitations`, { candidateIds: [already.body.id] }).expect(201);
    const csv = ['Email,First Name,Last Name', `new@w022e-${run}.test,New,Person`, `known@w022e-${run}.test,Known,Person`, `bad@w022e-${run}.test,No,`].join(String.fromCharCode(10));
    const up = (k: 'A' | 'B') => request(admin).post('/api/v1/candidates/bulk-upload-invite').set('Authorization', `Bearer ${org[k].token}`).field('examId', exam).attach('file', Buffer.from(csv), 'list.csv');
    const out = (await up('A').expect(201)).body as { created: { candidateId: string }[]; skipped: { email: string }[]; errors: { row: number; message: string }[] };
    expect(out.created).toHaveLength(1);
    expect(out.skipped.map((s) => s.email)).toEqual([`known@w022e-${run}.test`]);
    expect(out.errors).toEqual([{ row: 3, message: 'Missing last name' }]); // the third person on the list (the header is not counted)
    const rows = (await A.get('/asmt/invitations').expect(200)).body as { email: string; examId: string }[];
    expect(rows.filter((r) => r.examId === exam).map((r) => r.email).sort()).toEqual([`known@w022e-${run}.test`, `new@w022e-${run}.test`]);
    await up('B').expect(404);
  });
});
