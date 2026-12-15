import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { bootAdminApp, bootRuntimeApp } from './dual-app';
import { BlobStorageService, PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../src/email/email.service';
import { PhoneCheckinPhotosService } from '../src/face-enrolment/phone-checkin-photos.service';
import { asApproved } from './fixtures/approved-question';
import { markSteppedUp } from './fixtures/step-up';

// Phone check-in (answers 3221, 3222), end to end against the real database (forced RLS, the app roles): the QR token
// works once and only for its own invitation; the phone's photos go to the ID review queue (source 'phone'); a test that
// requires the check does not start until a person clears it; the ID photo is gone after the decision and after a
// timeout; company B sees and decides nothing. Blob storage is an in-memory stand-in so deletions can be checked.

describe('Phone check-in (answers 3221, 3222)', () => {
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
  type Who = 'adminA' | 'adminB' | 'proctor';
  const token = {} as Record<Who, string>;
  const users = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(32).fill(7)]).toString('base64')}`;
  const blobs = new Set<string>();
  const fakeBlob = {
    isConfigured: () => true,
    upload: jest.fn(async (path: string) => {
      const url = `memory://${path}`;
      blobs.add(url);
      return url;
    }),
    deleteByUrl: jest.fn(async (url: string) => (blobs.delete(url), 'deleted')),
    signIfOurs: jest.fn(async (v: unknown) => v),
  };
  const api = (who: Who, method: 'get' | 'post' | 'patch', path: string) => request(http)[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const cand = (ct: string, method: 'get' | 'post', path: string) => request(runtimeHttp)[method](`/api/v1${path}`).set('Authorization', `Bearer ${ct}`);
  const phone = (path: string) => request(runtimeHttp).post(`/api/v1/phone-checkin${path}`);
  const inOrg = <T>(o: string, fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);

  /** A published test (with its ID check) and a signed-in candidate invited to it. */
  const candidate = async (idCheck: 'off' | 'person' | 'required' | null, o: 'A' | 'B' = 'A') => {
    const who: Who = o === 'A' ? 'adminA' : 'adminB';
    const exam = (await api(who, 'post', '/exams').send({ title: `PHC ${run} ${randomUUID().slice(0, 4)}`, ...(idCheck ? { idCheck } : {}) }).expect(201)).body.id;
    const section = (await api(who, 'post', `/exams/${exam}/sections`).send({ title: 'One' }).expect(201)).body.id;
    await request(http).put(`/api/v1/exams/${exam}/sections/${section}/questions`).set('Authorization', `Bearer ${token[who]}`).send({ questionIds: [ids[`q${o}`]] }).expect(200);
    await api(who, 'post', `/exams/${exam}/publish`).expect(201);
    const c = (await api(who, 'post', '/candidates').send({ email: `c-${randomUUID().slice(0, 8)}@phc.test`, name: 'Asha' }).expect(201)).body.id;
    const inv = (await api(who, 'post', `/exams/${exam}/invitations`).send({ candidateIds: [c] }).expect(201)).body.created[0];
    const ct = (await request(runtimeHttp).post('/api/v1/candidate-auth/redeem').send({ token: inv.token }).expect(200)).body.accessToken as string;
    return { exam, invitation: inv.id as string, ct };
  };
  /** The laptop makes a code; the phone opens it. */
  const paired = async (ct: string) => {
    const code = (await cand(ct, 'post', '/attempt/phone-checkin').expect(201)).body as { token: string };
    const open = (await phone('/open').send({ token: code.token }).expect(200)).body as { checkinId: string; key: string; companyName: string };
    return { ...code, ...open };
  };
  const shoot = async (p: { checkinId: string; key: string }) => {
    for (const kind of ['selfie', 'id_front', 'id_back'] as const) await phone(`/${p.checkinId}/photo`).send({ key: p.key, kind, photo: JPEG }).expect(200);
    for (let i = 0; i < 4; i++) await phone(`/${p.checkinId}/photo`).send({ key: p.key, kind: 'room', index: i, photo: JPEG }).expect(200);
  };
  const row = (id: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.phoneCheckin.findUniqueOrThrow({ where: { id } }));
  const startBody = async (ct: string) => {
    const cur = (await cand(ct, 'get', '/attempt/current').expect(200)).body as { exam: { consentHash?: string } };
    return { consent: true, ...(cur.exam.consentHash ? { consentHash: cur.exam.consentHash } : {}) };
  };

  beforeAll(async () => {
    adminApp = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn().mockResolvedValue({ success: true }) }).overrideProvider(BlobStorageService).useValue(fakeBlob));
    ({ app: runtimeApp } = await bootRuntimeApp((b) => b.overrideProvider(BlobStorageService).useValue(fakeBlob)));
    http = adminApp.getHttpServer();
    runtimeHttp = runtimeApp.getHttpServer();
    prisma = adminApp.get(PrismaService);
    tenantPrisma = adminApp.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `phc-plan-${run}`, candidateLimit: 50, aiCreditLimit: 1, proctoringMinutesLimit: 100 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `PHC ${k} ${run}`, slug: `phc-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const hash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['proctor', 'A', 'panel', ['asmt.proctor']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k];
      const permissionProfileId = keys ? (await inOrg(o.id, (tx) => tx.permissionProfile.create({ data: { organizationId: o.id, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await inOrg(o.id, (tx) => tx.user.create({ data: { organizationId: o.id, email: `${who}-${run}@phc.test`, name: `${who} ${run}`, passwordHash: hash, role, permissionProfileId } }))).id;
      token[who] = (await request(http).post('/api/v1/auth/staff/login').send({ organizationSlug: o.slug, email: `${who}-${run}@phc.test`, password: PASSWORD }).expect(200)).body.accessToken;
      await markSteppedUp(tenantPrisma, token[who]);
    }
    for (const [k, who] of [['A', 'adminA'], ['B', 'adminB']] as const)
      ids[`q${k}`] = (await asApproved(await api(who, 'post', '/questions').send({ type: 'single_mcq', text: `Phone ${k} ${run}?`, difficulty: 'easy', marks: 10, options: [{ text: 'Yes', isCorrect: true }, { text: 'No', isCorrect: false }] }).expect(201))).body.id;
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        for (const o of [org.A.id, org.B.id]) {
          await tx.exam.deleteMany({ where: { organizationId: o } });
          await tx.question.deleteMany({ where: { organizationId: o } });
          await tx.candidate.deleteMany({ where: { organizationId: o } });
          await tx.setting.deleteMany({ where: { organizationId: o } });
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

  it('the code works once (reuse refused), only the token hash is stored, and the phone learns the company', async () => {
    const c = await candidate('person');
    const code = (await cand(c.ct, 'post', '/attempt/phone-checkin').expect(201)).body as { token: string };
    const opened = (await phone('/open').send({ token: code.token }).expect(200)).body;
    expect(opened.companyName).toBe(`PHC A ${run}`);
    await phone('/open').send({ token: code.token }).expect(410);
    await phone('/open').send({ token: 'x'.repeat(43) }).expect(410);
    const r = await row(opened.checkinId);
    expect(r.tokenHash).not.toContain(code.token);
    expect(r.status).toBe('opened');
    expect((await cand(c.ct, 'get', '/attempt/phone-checkin').expect(200)).body).toMatchObject({ mode: 'person', checkin: { status: 'opened' }, blocksStart: false });
  });

  it("negative: another attempt's key is refused for this check-in, and a replaced code stops working", async () => {
    const a = await candidate('person');
    const b = await candidate('person');
    const pa = await paired(a.ct);
    const pb = await paired(b.ct);
    await phone(`/${pa.checkinId}/photo`).send({ key: pb.key, kind: 'selfie', photo: JPEG }).expect(403);
    await phone(`/${pa.checkinId}/finish`).send({ key: pb.key }).expect(403);
    // A new code on the laptop abandons the open one (and deletes its photos).
    await phone(`/${pa.checkinId}/photo`).send({ key: pa.key, kind: 'selfie', photo: JPEG }).expect(200);
    const selfie = (await row(pa.checkinId)).selfiePath!;
    await cand(a.ct, 'post', '/attempt/phone-checkin').expect(201);
    await phone(`/${pa.checkinId}/photo`).send({ key: pa.key, kind: 'id_front', photo: JPEG }).expect(410);
    expect(await row(pa.checkinId)).toMatchObject({ status: 'abandoned', selfiePath: null });
    expect(blobs.has(selfie)).toBe(false);
  });

  it('negative: a photo that is not a JPEG or PNG, an unfinished set, and a test with no ID check are refused', async () => {
    const c = await candidate('person');
    const p = await paired(c.ct);
    await phone(`/${p.checkinId}/photo`).send({ key: p.key, kind: 'selfie', photo: `data:image/jpeg;base64,${Buffer.from('<svg/>').toString('base64')}` }).expect(400);
    await phone(`/${p.checkinId}/finish`).send({ key: p.key }).expect(400);
    const off = await candidate(null);
    await cand(off.ct, 'post', '/attempt/phone-checkin').expect(400);
  });

  it('required mode blocks the start until a person clears it; the ID photo is gone after the decision; company B gets 404', async () => {
    const c = await candidate('required');
    const p = await paired(c.ct);
    await shoot(p);
    await phone(`/${p.checkinId}/finish`).send({ key: p.key }).expect(200);
    const done = await row(p.checkinId);
    const front = done.idFrontPath!;
    expect(done.status).toBe('done');
    expect(blobs.has(front)).toBe(true);
    const review = await inOrg(org.A.id, (tx) => tx.idReview.findUniqueOrThrow({ where: { id: done.idReviewId! } }));
    expect(review).toMatchObject({ source: 'phone', status: 'pending' });
    expect((await cand(c.ct, 'get', '/attempt/phone-checkin').expect(200)).body).toMatchObject({ review: 'pending', blocksStart: true });
    const refused = await cand(c.ct, 'post', '/attempt/start').send(await startBody(c.ct)).expect(403);
    expect(refused.body.code).toBe('ID_CHECK_REQUIRED');

    // The queue shows the transient photo while open; company B sees nothing and cannot decide.
    const q = (await api('proctor', 'get', '/asmt/id-reviews').expect(200)).body as { id: string; photo: string | null; source: string }[];
    expect(q.find((x) => x.id === review.id)).toMatchObject({ source: 'phone', photo: front });
    expect(((await api('adminB', 'get', '/asmt/id-reviews').expect(200)).body as { id: string }[]).map((x) => x.id)).not.toContain(review.id);
    await api('adminB', 'post', `/asmt/id-reviews/${review.id}/clear`).send({ reason: 'Looks fine to company B' }).expect(404);

    await api('proctor', 'post', `/asmt/id-reviews/${review.id}/clear`).send({ reason: 'Photo ID matches the selfie' }).expect(200);
    expect(await row(p.checkinId)).toMatchObject({ idFrontPath: null, idBackPath: null });
    expect(blobs.has(front)).toBe(false);
    expect((await row(p.checkinId)).selfiePath).not.toBeNull(); // the selfie follows asmt.retention
    expect((await cand(c.ct, 'get', '/attempt/phone-checkin').expect(200)).body).toMatchObject({ review: 'cleared', blocksStart: false });
    await cand(c.ct, 'post', '/attempt/start').send(await startBody(c.ct)).expect(201);
  });

  it('ask again (phone source only): the photo goes, the candidate makes a new code; a manual check cannot be asked again', async () => {
    const c = await candidate('required');
    const p = await paired(c.ct);
    await shoot(p);
    await phone(`/${p.checkinId}/finish`).send({ key: p.key }).expect(200);
    const r = await row(p.checkinId);
    await api('proctor', 'post', `/asmt/id-reviews/${r.idReviewId}/ask-again`).send({ reason: 'short' }).expect(400);
    await api('proctor', 'post', `/asmt/id-reviews/${r.idReviewId}/ask-again`).send({ reason: 'The ID photo is too dark to read' }).expect(200);
    expect(await row(p.checkinId)).toMatchObject({ idFrontPath: null, idBackPath: null });
    expect(blobs.has(r.idFrontPath!)).toBe(false);
    expect((await cand(c.ct, 'get', '/attempt/phone-checkin').expect(200)).body).toMatchObject({ review: 'retake', blocksStart: true });
    await cand(c.ct, 'post', '/attempt/phone-checkin').expect(201);
    const other = await candidate('person');
    const manual = await inOrg(org.A.id, (tx) => tx.idReview.create({ data: { organizationId: org.A.id, invitationId: other.invitation } }));
    await api('proctor', 'post', `/asmt/id-reviews/${manual.id}/ask-again`).send({ reason: 'Not a phone check-in' }).expect(400);
  });

  it('a check-in not finished in time loses every photo (timeout sweep)', async () => {
    const c = await candidate('person');
    const p = await paired(c.ct);
    await phone(`/${p.checkinId}/photo`).send({ key: p.key, kind: 'id_front', photo: JPEG }).expect(200);
    const front = (await row(p.checkinId)).idFrontPath!;
    await tenantPrisma.forTenant(SUPER, (tx) => tx.phoneCheckin.update({ where: { id: p.checkinId }, data: { expiresAt: new Date(Date.now() - 1000) } }));
    await phone(`/${p.checkinId}/photo`).send({ key: p.key, kind: 'id_back', photo: JPEG }).expect(410);
    expect(await adminApp.get(PhoneCheckinPhotosService).sweep()).toBeGreaterThan(0);
    expect(await row(p.checkinId)).toMatchObject({ status: 'abandoned', idFrontPath: null });
    expect(blobs.has(front)).toBe(false);
    expect((await cand(c.ct, 'get', '/attempt/phone-checkin').expect(200)).body.checkin).toBeNull();
  });

  it('the company setting is the default; a test may choose its own', async () => {
    await inOrg(org.B.id, (tx) => tx.setting.create({ data: { organizationId: org.B.id, key: 'asmt.id_check', scopeType: 'tenant', scopeId: org.B.id, value: 'required' } }));
    const byCompany = await candidate(null, 'B');
    expect((await cand(byCompany.ct, 'get', '/attempt/phone-checkin').expect(200)).body).toMatchObject({ mode: 'required', blocksStart: true });
    const ownChoice = await candidate('off', 'B');
    expect((await cand(ownChoice.ct, 'get', '/attempt/phone-checkin').expect(200)).body).toMatchObject({ mode: 'off', blocksStart: false });
  });
});
