import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { DataRequestsService } from '../src/people/data-requests.service';

// DSAR part 4 (PLT-27, dsar-design.md 3.1-3.4 and 10; answers 3168, 3173) against the real database (forced RLS):
// a nominee must match the nominee on record (else nothing is logged), reads back a code sent to the nominee's own
// contact, and two different people check the proof; a representative is checked by two people; a grievance's answer
// names the Data Protection Board; a candidate asks from their portal link and confirms with a code to the email they
// applied with; overdue requests show on Home and are told once a day. Company B and a support session see nothing.
describe('Data requests (DSAR part 4)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let requests: DataRequestsService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'officer' | 'approver' | 'both' | 'emp';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const portal = `portal-${randomUUID()}`;
  const sent: { to: string; subject: string; html: string }[] = [];
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const pub = (method: 'get' | 'post', path: string) => request(server())[method](`/api/v1/public/portal/${portal}${path}`);
  type Tx = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inOrg = <T>(k: 'A' | 'B', fn: (tx: Tx) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, fn);
  const day = (s: string) => new Date(`${s}T00:00:00Z`);
  // The code email is sent after the response (fire and forget): wait for it, at most 5 seconds.
  const lastCode = async (to: string, before: number) => {
    for (let i = 0; i < 50 && !sent.slice(before).some((m) => m.to === to); i++) await new Promise((ok) => setTimeout(ok, 100));
    return [...sent].reverse().find((m) => m.to === to)!.subject.slice(0, 6);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async (m: { to: string; subject: string; html: string }) => (sent.push(m), { success: true })) })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    requests = moduleRef.get(DataRequestsService);

    planId = (await prisma.plan.create({ data: { name: `dsar4-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `DSAR4 Org ${k}`, slug: `dsar4-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const tpl = (key: string) => [...ROLE_TEMPLATES.find((t) => t.key === key)!.permissions];
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['officer', 'A', 'panel', tpl('privacy_officer')],
      ['approver', 'A', 'panel', tpl('privacy_approver')],
      ['both', 'A', 'panel', [...new Set([...tpl('privacy_officer'), ...tpl('privacy_approver')])]],
      ['emp', 'A', 'panel', null],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys ? (await inOrg(k, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@dsar4-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
    }
    await inOrg('A', async (tx) => {
      const o = { organizationId: org.A.id };
      const entity = (await tx.legalEntity.create({ data: { ...o, name: 'DSAR4', shortName: `D4-${run}`, isDefault: true } })).id;
      // emp works here (signed in); gone left in 2024 and has a nominee; quiet left too, no nominee.
      for (const [key, userId, exited] of [['emp', users.emp, false], ['gone', null, true], ['quiet', null, true]] as const) {
        const p = await tx.person.create({ data: { ...o, givenName: `Dsar4${key}`, familyName: run } });
        const e = await tx.employee.create({ data: { ...o, personId: p.id, givenName: `Dsar4${key}`, familyName: run, userId } });
        await tx.employment.create({ data: { ...o, employeeId: e.id, legalEntityId: entity, employeeCode: `${key}-${run}`, codeScopeKey: entity, joinedOn: day('2020-01-06'), ...(exited ? { exitedOn: day('2024-03-31') } : {}) } });
        ids[key] = e.id;
      }
      ids.nominee = (await tx.privacyNominee.create({ data: { ...o, employeeId: ids.gone!, name: 'Meera Rao', relation: 'Spouse', email: `meera@dsar4-${run}.test`, createdBy: users.adminA } })).id;
      ids.cand = (await tx.candidate.create({ data: { ...o, email: `cand@dsar4-${run}.test`, name: `Dsar4cand ${run}`, portalToken: portal } })).id;
    });
    for (const [who, k] of Object.entries({ adminA: 'A', adminB: 'B', officer: 'A', approver: 'A', both: 'A', emp: 'A' }) as [Who, 'A' | 'B'][]) {
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@dsar4-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
  }, 240_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  type Rec = { id: string; ref: string; version: number; status: string; askedBy: string | null; items: { id: string; state: string }[]; identity: { method: string } | null; identityCode: { email: string | null } | null; canDownloadAnswer: boolean; reply: { text: string; board: string } | null; onBehalf: { askedBy: string; name: string; relation: string; proof: unknown; nomineeCode: boolean | null; canSecondCheck: boolean } | null };
  const rec = async (id: string, who: Who = 'officer'): Promise<Rec> => (await api(who, 'get', `/privacy/data-requests/${id}`).expect(200)).body;
  const v = async (id: string) => (await rec(id)).version;
  const nominee = { askedBy: 'nominee', askerName: 'Meera Rao', askerRelation: 'Spouse', askerEmail: `meera@dsar4-${run}.test` };

  it('switch on', async () => {
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.enabled', scopeType: 'tenant', value: 'on' }).expect(200);
  });

  it('section 10: a nominee who does not match the nominee on record is refused and nothing is logged', async () => {
    const before = await inOrg('A', (tx) => tx.dataRequest.count());
    for (const wrong of [{ askerName: 'Meera R' }, { askerRelation: 'Sister' }, { askerEmail: 'other@else.test' }])
      expect((await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.gone, ...nominee, ...wrong }).expect(409)).body.message).toMatch(/does not match the nominee on record/);
    // No nominee on record at all; a candidate; a kind a nominee cannot ask for.
    await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.quiet, ...nominee }).expect(409);
    await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', candidateId: ids.cand, ...nominee }).expect(400);
    await api('officer', 'post', '/privacy/data-requests').send({ kind: 'correction', employeeId: ids.gone, ...nominee }).expect(400);
    expect(await inOrg('A', (tx) => tx.dataRequest.count())).toBe(before);
  });

  it('section 10: a matching nominee with one checker is refused; the code to the nominee and a second person verify it', async () => {
    const l = (await api('both', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.gone, ...nominee, askerName: ' meera  RAO ' }).expect(201)).body;
    let r = await rec(l.id);
    expect(r).toMatchObject({ status: 'verifying_identity', askedBy: 'nominee', onBehalf: { askedBy: 'nominee', name: 'Meera Rao', relation: 'Spouse', proof: null, nomineeCode: false, canSecondCheck: false }, identityCode: { email: `m•••@dsar4-${run}.test` } });
    // The person who checks the documents cannot also confirm them.
    await api('both', 'post', `/privacy/data-requests/${l.id}/identity`).send({ version: r.version }).expect(200);
    await api('both', 'post', `/privacy/data-requests/${l.id}/identity`).send({ version: await v(l.id) }).expect(409);
    expect((await api('both', 'post', `/privacy/data-requests/${l.id}/identity/second`).send({ version: await v(l.id) }).expect(403)).body.message).toMatch(/someone else/);
    // Without the approve key; before the nominee's code.
    await api('officer', 'post', `/privacy/data-requests/${l.id}/identity/second`).send({ version: await v(l.id) }).expect(403);
    expect((await api('approver', 'post', `/privacy/data-requests/${l.id}/identity/second`).send({ version: await v(l.id) }).expect(409)).body.message).toMatch(/code/);
    // The code goes to the nominee's own email on the nominee row, never to the request's.
    const n = sent.length;
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', version: await v(l.id) }).expect(200);
    const code = await lastCode(`meera@dsar4-${run}.test`, n);
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code/check`).send({ code, version: await v(l.id) }).expect(200);
    r = await rec(l.id);
    expect(r).toMatchObject({ status: 'verifying_identity', identity: null, identityCode: null, onBehalf: { nomineeCode: true } });
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', version: r.version }).expect(409);
    expect((await rec(l.id, 'approver')).onBehalf!.canSecondCheck).toBe(true);
    await api('approver', 'post', `/privacy/data-requests/${l.id}/identity/second`).send({ version: r.version }).expect(200);
    r = await rec(l.id);
    expect(r).toMatchObject({ status: 'collecting', identity: { method: 'documents_checked' } });
    const audit = await inOrg('A', (tx) => tx.auditLog.findMany({ where: { entityId: l.id }, orderBy: { createdAt: 'asc' }, select: { action: true, metadataJson: true } }));
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['privacy.request.proof_checked', 'privacy.request.nominee_code_checked', 'privacy.request.identity_verified']));
    expect(JSON.stringify(audit)).not.toMatch(/Meera|meera/);
    // The officer hands the answer over: done, ready, downloaded.
    for (const i of r.items) await api('officer', 'post', `/privacy/data-requests/${l.id}/items/${i.id}`).send({ state: 'done', version: await v(l.id) }).expect(200);
    await api('officer', 'post', `/privacy/data-requests/${l.id}/ready`).send({ version: await v(l.id) }).expect(200);
    expect((await rec(l.id)).canDownloadAnswer).toBe(true);
    await api('officer', 'get', `/privacy/data-requests/${l.id}/answer?format=json`).expect(200);
    // Database guard: identity on a nominee's request without the second check is refused.
    await expect(inOrg('A', (tx) => tx.dataRequest.update({ where: { id: l.id }, data: { secondCheckBy: null } }))).rejects.toThrow();
  });

  it('a representative is checked by two people and gets no code', async () => {
    const l = (await api('officer', 'post', '/privacy/data-requests').send({ kind: 'erasure', employeeId: ids.quiet, askedBy: 'representative', askerName: 'Ravi Kumar', askerRelation: 'Son', askerPhone: '+91 90000 11111' }).expect(201)).body;
    let r = await rec(l.id);
    expect(r).toMatchObject({ identityCode: null, onBehalf: { askedBy: 'representative', name: 'Ravi Kumar', relation: 'Son', nomineeCode: null } });
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', version: r.version }).expect(409);
    await api('approver', 'post', `/privacy/data-requests/${l.id}/identity/second`).send({ version: r.version }).expect(409);
    await api('officer', 'post', `/privacy/data-requests/${l.id}/identity`).send({ version: r.version }).expect(200);
    await api('approver', 'post', `/privacy/data-requests/${l.id}/identity/second`).send({ version: await v(l.id) }).expect(200);
    r = await rec(l.id);
    expect(r.status).toBe('collecting');
    // The sealed asker is not stored in plain text.
    expect((await inOrg('A', (tx) => tx.dataRequest.findUniqueOrThrow({ where: { id: l.id } }))).askerSealed).not.toMatch(/Ravi/);
  });

  it('a grievance is answered in words with the Data Protection Board line; the employee reads it', async () => {
    const g = (await api('emp', 'post', '/people/me/data-requests').send({ kind: 'grievance', note: 'My leave records were shared.' }).expect(201)).body;
    const r = await rec(g.id);
    for (const i of r.items) await api('officer', 'post', `/privacy/data-requests/${g.id}/items/${i.id}`).send({ state: 'done', version: await v(g.id) }).expect(200);
    expect((await api('officer', 'post', `/privacy/data-requests/${g.id}/ready`).send({ version: await v(g.id) }).expect(400)).body.message).toMatch(/answer to the complaint/);
    // Answer 3328: the answer is the formatting-only editor: tags with no words and over 4,000 characters of words are refused.
    expect((await api('officer', 'post', `/privacy/data-requests/${g.id}/ready`).send({ version: await v(g.id), reply: '<p><strong> </strong></p>' }).expect(400)).body.message).toMatch(/answer to the complaint in at least 10/);
    expect((await api('officer', 'post', `/privacy/data-requests/${g.id}/ready`).send({ version: await v(g.id), reply: `<p>${'x'.repeat(4001)}</p>` }).expect(400)).body.message).toMatch(/4,000 characters/);
    const answer = '<p>We checked: only <strong>your manager</strong> saw them.</p><ul><li><p>We have reminded the team.</p></li></ul>';
    await api('officer', 'post', `/privacy/data-requests/${g.id}/ready`).send({ version: await v(g.id), reply: `${answer}<img src="/x.png"><script>x()</script>` }).expect(200);
    const mine = (await api('emp', 'get', '/people/me/data-requests').expect(200)).body.requests.find((x: { id: string }) => x.id === g.id);
    expect(mine.reply).toEqual({ text: answer, board: expect.stringMatching(/Data Protection Board of India/) });
    // Plain text from an older client stays as written (trimmed), and is read as it was.
    await inOrg('A', (tx) => tx.dataRequest.update({ where: { id: g.id }, data: { status: 'collecting', responseReadyAt: null } }));
    await api('officer', 'post', `/privacy/data-requests/${g.id}/ready`).send({ version: await v(g.id), reply: '  We checked again & found 2 > 1 copies.  ' }).expect(200);
    expect((await api('emp', 'get', '/people/me/data-requests').expect(200)).body.requests.find((x: { id: string }) => x.id === g.id).reply.text).toBe('We checked again & found 2 > 1 copies.');
    // A reply on another kind is refused by the database.
    const nom = await inOrg('A', (tx) => tx.dataRequest.findFirstOrThrow({ where: { askedBy: 'nominee' } }));
    await expect(inOrg('A', (tx) => tx.dataRequest.update({ where: { id: nom.id }, data: { replySealed: 'x' } }))).rejects.toThrow();
    ids.grievance = g.id;
  });

  it('a candidate asks on their portal link and confirms with a code to the email they applied with', async () => {
    await request(server()).get(`/api/v1/public/portal/nope-${run}/data-requests`).expect(404);
    expect((await pub('get', '/data-requests').expect(200)).body).toMatchObject({ enabled: true, requests: [] });
    await pub('post', '/data-requests').send({ kind: 'nomination' }).expect(400);
    const n = sent.length;
    const a = (await pub('post', '/data-requests').send({ kind: 'access', note: 'Please send what you hold.' }).expect(201)).body;
    expect(a.sentTo).toBe(`c•••@dsar4-${run}.test`);
    await pub('post', '/data-requests').send({ kind: 'access' }).expect(409);
    let list = (await pub('get', '/data-requests').expect(200)).body.requests;
    expect(list[0]).toMatchObject({ id: a.id, status: 'verifying_identity', canConfirm: true, dueOn: null });
    const code = await lastCode(`cand@dsar4-${run}.test`, n);
    await pub('post', `/data-requests/${a.id}/confirm`).send({ code: code === '000000' ? '111111' : '000000' }).expect(400);
    await pub('post', `/data-requests/${a.id}/confirm`).send({ code }).expect(200);
    await pub('post', `/data-requests/${a.id}/confirm`).send({ code }).expect(409);
    list = (await pub('get', '/data-requests').expect(200)).body.requests;
    expect(list[0]).toMatchObject({ status: 'collecting', canConfirm: false, dueOn: expect.any(String) });
    const r = await rec(a.id);
    expect(r).toMatchObject({ status: 'collecting', identity: { method: 'code_to_registered_contact' } });
    // Answer 3173: the officer carries it out in Hire; there is no officer download for a candidate.
    await api('officer', 'get', `/privacy/data-requests/${a.id}/answer`).expect(409);
    // The email carries the code only, no data.
    expect(sent.filter((m) => m.to === `cand@dsar4-${run}.test`).every((m) => !/Please send|Dsar4cand/.test(m.html))).toBe(true);
  });

  it('section 3.3: overdue requests show on Home for handlers and are told once a day', async () => {
    await inOrg('A', (tx) => tx.dataRequest.update({ where: { id: ids.grievance! }, data: { status: 'collecting', responseReadyAt: null, dueOn: day('2026-01-05') } }));
    expect((await api('officer', 'get', '/workspace/home').expect(200)).body.dataRequestsOverdue).toBe(1);
    expect((await api('emp', 'get', '/workspace/home').expect(200)).body.dataRequestsOverdue).toBeUndefined();
    expect((await api('adminB', 'get', '/workspace/home').expect(200)).body.dataRequestsOverdue).toBeUndefined();
    const notes = () => inOrg('A', (tx) => tx.userNotification.findMany({ where: { type: 'privacy.request.overdue' }, select: { recipientUserId: true, contextText: true } }));
    const today = new Date().toISOString().slice(0, 10);
    expect(await requests.overdueSweep(today)).toBeGreaterThan(0);
    const first = await notes();
    expect(first.map((n) => n.recipientUserId)).toEqual(expect.arrayContaining([users.officer, users.both, users.adminA]));
    expect(first.map((n) => n.recipientUserId)).not.toContain(users.emp);
    expect(first.every((n) => !/Dsar4|grievance|leave/i.test(n.contextText ?? ''))).toBe(true);
    // Once a day: the same day finds nothing new.
    expect(await requests.overdueSweep(today)).toBe(0);
    expect((await notes()).length).toBe(first.length);
    // Company B has nothing overdue and got nothing.
    expect(await inOrg('B', (tx) => tx.userNotification.count({ where: { type: 'privacy.request.overdue' } }))).toBe(0);
  });

  it('negative: company B gets 404 on A\'s requests, a support session sees none, the portal link of A is no key to B', async () => {
    await api('adminB', 'get', `/privacy/data-requests/${ids.grievance}`).expect(404);
    await api('adminB', 'post', `/privacy/data-requests/${ids.grievance}/identity/second`).send({ version: 0 }).expect(404);
    const support = { organizationId: org.A.id, isSuperAdmin: false, supportSessionId: randomUUID() } as TenantContext;
    expect(await tenantPrisma.forTenant(support, (tx) => tx.dataRequest.count())).toBe(0);
    // An employee without the keys cannot reach the tracker or the second check.
    await api('emp', 'post', `/privacy/data-requests/${ids.grievance}/identity/second`).send({ version: 0 }).expect(403);
  });
});
