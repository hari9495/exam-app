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

// DSAR part 1 (PLT-27; dsar-design.md, answers 3164-3173) against the real database (forced RLS): off by default; the
// person asks signed in or confirms what the officer logged; the clock starts at identity; one extension; the answer
// downloads signed in; a refusal needs a second person; legal entity scope; another company and a support session see
// nothing. Positive and negative in each block. Dates are compared with the identity day the database recorded.
describe('Data requests (DSAR part 1)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'officer' | 'approver' | 'plant' | 'emp' | 'emp2';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const sent: { to: string; subject: string; html: string }[] = [];
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type Tx = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inOrg = <T>(k: 'A' | 'B', fn: (tx: Tx) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, fn);
  const day = (s: string) => new Date(`${s}T00:00:00Z`);
  const req = (id: string) => inOrg('A', (tx) => tx.dataRequest.findUniqueOrThrow({ where: { id } }));
  /** Days from the identity day (India time) to the due date, as the database holds them. */
  const dueAfter = async (id: string) =>
    Number((await inOrg('A', (tx) => tx.$queryRaw<{ n: number }[]>`SELECT (COALESCE(extended_to, due_on) - (identity_at AT TIME ZONE 'Asia/Kolkata')::date)::int AS n FROM data_requests WHERE id = ${id}::uuid`))[0]!.n);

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

    planId = (await prisma.plan.create({ data: { name: `dsar-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `DSAR Org ${k}`, slug: `dsar-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const tpl = (key: string) => [...ROLE_TEMPLATES.find((t) => t.key === key)!.permissions];
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['officer', 'A', 'panel', tpl('privacy_officer')],
      ['approver', 'A', 'panel', tpl('privacy_approver')],
      ['plant', 'A', 'panel', null],
      ['emp', 'A', 'panel', null],
      ['emp2', 'A', 'panel', null],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys ? (await inOrg(k, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@dsar-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
    }
    await inOrg('A', async (tx) => {
      const o = { organizationId: org.A.id };
      for (const e of ['1', '2']) ids[`entity${e}`] = (await tx.legalEntity.create({ data: { ...o, name: `DSAR ${e}`, shortName: `DS${e}-${run}`, isDefault: e === '1' } })).id;
      const loc: Record<string, string> = {};
      for (const e of ['1', '2']) loc[e] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${e}`], name: `DSAR site ${e}`, code: `DS${e}`, address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      const dept = await tx.department.create({ data: { id: deptId, ...o, name: 'DSAR Ops', code: 'DSOPS', path: `/${deptId}/` } });
      const desig = await tx.designation.create({ data: { ...o, name: 'DSAR Operator', code: 'DSOP' } });
      const etype = await tx.employmentType.create({ data: { ...o, name: 'DSAR Permanent', code: 'DSPERM', category: 'permanent' } });
      // Employees: emp (entity 1), emp2 (entity 2), the officer (entity 1) and one with no sign-in (entity 2).
      for (const [key, entity, userId] of [['emp', '1', users.emp], ['emp2', '2', users.emp2], ['off', '1', users.officer], ['nologin', '2', null]] as const) {
        const p = await tx.person.create({ data: { ...o, givenName: `Dsar${key}`, familyName: run } });
        const e = await tx.employee.create({ data: { ...o, personId: p.id, givenName: `Dsar${key}`, familyName: run, userId } });
        const job = await tx.employment.create({ data: { ...o, employeeId: e.id, legalEntityId: ids[`entity${entity}`], employeeCode: `${key}-${run}`, codeScopeKey: ids[`entity${entity}`], joinedOn: day('2020-01-06') } });
        const join = await tx.employeeChange.create({ data: { ...o, employeeId: e.id, employmentId: job.id, changeType: 'join', effectiveDate: day('2020-01-06'), status: 'effective', appliedAt: new Date(), payload: {}, reason: 'join' } });
        await tx.employeeAssignment.create({ data: { ...o, legalEntityId: ids[`entity${entity}`], employeeId: e.id, employmentId: job.id, validFrom: day('2020-01-06'), locationId: loc[entity], departmentId: dept.id, designationId: desig.id, employmentTypeId: etype.id, changeId: join.id } });
        ids[key] = e.id;
      }
      // A plant officer: the privacy officer's key over legal entity 2 only.
      const profile = (await tx.user.findFirstOrThrow({ where: { id: users.officer }, select: { permissionProfileId: true } })).permissionProfileId!;
      await tx.roleGrant.create({ data: { ...o, userId: users.plant, permissionProfileId: profile, scopeType: 'legal_entity', legalEntityId: ids.entity2, validFrom: day('2020-01-01'), status: 'active', reason: 'Plant privacy officer' } });
    });
    for (const [who, k] of Object.entries({ adminA: 'A', adminB: 'B', officer: 'A', approver: 'A', plant: 'A', emp: 'A', emp2: 'A' }) as [Who, 'A' | 'B'][]) {
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@dsar-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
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

  let accessId = '';

  it('3164 negative: off by default; asking and logging are refused, "Download my data" keeps working', async () => {
    const mine = (await api('emp', 'get', '/people/me/data-requests').expect(200)).body;
    expect(mine).toMatchObject({ enabled: false, requests: [] });
    expect((await api('emp', 'post', '/people/me/data-requests').send({ kind: 'access' }).expect(409)).body.message).toMatch(/not switched on/);
    await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.emp }).expect(409);
    await api('emp', 'get', '/people/me/data').expect(200);
    // Only whoever manages access switches it on (the officer cannot).
    await api('officer', 'put', '/org/settings').send({ key: 'privacy.dsar.enabled', scopeType: 'tenant', value: 'on' }).expect(403);
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.enabled', scopeType: 'tenant', value: 'on' }).expect(200);
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.due_days', scopeType: 'tenant', value: '15' }).expect(200);
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.due_days', scopeType: 'tenant', value: '45' }).expect(400);
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.officer_contact', scopeType: 'tenant', value: 'privacy@dsar.test' }).expect(200);
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.processing_summary', scopeType: 'tenant', value: 'We use your data to employ and pay you.' }).expect(200);
  });

  it('a person asks signed in: identity is verified at once, the due date counts from it; one open request per kind', async () => {
    const res = (await api('emp', 'post', '/people/me/data-requests').send({ kind: 'access', note: 'Please send everything you hold about my leave.' }).expect(201)).body;
    accessId = res.id;
    expect(res.ref).toMatch(/^DSR-\d{2}-0001$/);
    const r = await req(accessId);
    expect(r).toMatchObject({ status: 'collecting', channel: 'me_privacy', identityMethod: 'signed_in', identityBy: users.emp, legalEntityId: ids.entity1 });
    expect(await dueAfter(accessId)).toBe(15);
    // Sealed with the company key: the text is not in the row.
    expect(r.noteSealed).not.toContain('leave');
    await api('emp', 'post', '/people/me/data-requests').send({ kind: 'access' }).expect(409);
    await api('emp', 'post', '/people/me/data-requests').send({ kind: 'nomination' }).expect(400);
    const mine = (await api('emp', 'get', '/people/me/data-requests').expect(200)).body;
    expect(mine).toMatchObject({ enabled: true, officerContact: 'privacy@dsar.test' });
    expect(mine.requests).toEqual([expect.objectContaining({ id: accessId, kind: 'access', status: 'collecting', canDownload: false, canConfirm: false })]);
  });

  it('negative: without the key, another company and a support session see nothing; the audit holds no request text', async () => {
    await api('emp', 'get', '/privacy/data-requests').expect(403);
    // DSAR part 3: the second person (approve key) opens the list and the record to decide; working a request stays the handler's.
    await api('approver', 'get', '/privacy/data-requests').expect(200);
    expect((await api('adminB', 'get', '/privacy/data-requests').expect(200)).body.rows).toEqual([]);
    await api('adminB', 'get', `/privacy/data-requests/${accessId}`).expect(404);
    expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.dataRequest.count({ where: { id: accessId } }))).toBe(0);
    const support = { organizationId: org.A.id, isSuperAdmin: false, supportSessionId: randomUUID() } as TenantContext;
    expect(await tenantPrisma.forTenant(support, (tx) => tx.dataRequest.count())).toBe(0);
    expect(await tenantPrisma.forTenant(support, (tx) => tx.dataRequestItem.count())).toBe(0);
    const audits = await inOrg('A', (tx) => tx.auditLog.findMany({ where: { entityType: 'data_request', entityId: accessId } }));
    expect(audits.map((a) => a.action).sort()).toEqual(['privacy.request.identity_verified', 'privacy.request.logged']);
    expect(JSON.stringify(audits.map((a) => a.metadataJson))).not.toContain('leave');
  });

  it('the officer works it: record with the note and activity; nothing is ready while a module is to do; the person downloads the answer', async () => {
    const list = (await api('officer', 'get', '/privacy/data-requests').expect(200)).body;
    expect(list.rows).toEqual([expect.objectContaining({ id: accessId, principal: `Dsaremp ${run}`, status: 'collecting' })]);
    let rec = (await api('officer', 'get', `/privacy/data-requests/${accessId}`).expect(200)).body;
    expect(rec).toMatchObject({ note: 'Please send everything you hold about my leave.', identity: { method: 'signed_in' }, canRefuse: false });
    expect(rec.items).toEqual([expect.objectContaining({ module: 'people', action: 'include', state: 'todo' })]);
    expect(rec.activity.map((a: { action: string }) => a.action)).toContain('privacy.request.logged');
    // Negative: the answer is not ready with a module to do, and a stale version is refused.
    expect((await api('officer', 'post', `/privacy/data-requests/${accessId}/ready`).send({ version: rec.version }).expect(409)).body.message).toMatch(/still to do/);
    await api('officer', 'post', `/privacy/data-requests/${accessId}/items/${rec.items[0].id}`).send({ state: 'done', version: rec.version + 5 }).expect(409);
    await api('officer', 'post', `/privacy/data-requests/${accessId}/items/${rec.items[0].id}`).send({ state: 'blocked', version: rec.version }).expect(400);
    await api('officer', 'post', `/privacy/data-requests/${accessId}/items/${rec.items[0].id}`).send({ state: 'done', version: rec.version }).expect(200);
    rec = (await api('officer', 'get', `/privacy/data-requests/${accessId}`).expect(200)).body;
    // Negative: the answer can't be downloaded before it is ready.
    await api('emp', 'get', `/people/me/data-requests/${accessId}/answer`).expect(404);
    await api('officer', 'post', `/privacy/data-requests/${accessId}/ready`).send({ version: rec.version }).expect(200);
    // The person is told to sign in; the email carries no data and no link.
    const mail = sent.find((m) => m.to === `emp@dsar-${run}.test` && m.html.includes('has an answer'));
    expect(mail?.html).not.toContain('leave');
    expect(mail?.html).not.toMatch(/https?:\/\//);
    expect((await api('emp', 'get', '/people/me/data-requests').expect(200)).body.requests[0]).toMatchObject({ status: 'response_ready', canDownload: true });
    const answer = JSON.parse((await api('emp', 'get', `/people/me/data-requests/${accessId}/answer`).buffer(true).expect(200)).text) as Record<string, unknown>;
    expect(answer).toMatchObject({ request: expect.stringMatching(/^DSR-/), howWeUseYourData: 'We use your data to employ and pay you.', name: `Dsaremp ${run}` });
    // Negative: someone else can't download another person's answer.
    await api('emp2', 'get', `/people/me/data-requests/${accessId}/answer`).expect(404);
    rec = (await api('officer', 'get', `/privacy/data-requests/${accessId}`).expect(200)).body;
    await api('officer', 'post', `/privacy/data-requests/${accessId}/close`).send({ version: rec.version }).expect(200);
    expect(await req(accessId)).toMatchObject({ status: 'closed', outcome: 'done' });
    const actions = (await inOrg('A', (tx) => tx.auditLog.findMany({ where: { entityType: 'data_request', entityId: accessId } }))).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['privacy.request.item_done', 'privacy.request.response_ready', 'privacy.request.downloaded', 'privacy.request.closed']));
  });

  it('a logged request waits for identity: nothing is collected before; the person confirms signed in, the clock starts then', async () => {
    const logged = (await api('officer', 'post', '/privacy/data-requests').send({ kind: 'erasure', employeeId: ids.emp, note: 'Letter of 2 Dec' }).expect(201)).body;
    expect(logged.notified).toBe(true);
    let rec = (await api('officer', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    expect(rec).toMatchObject({ status: 'verifying_identity', dueOn: null, identity: null, channel: 'logged_by_officer' });
    expect((await api('officer', 'post', `/privacy/data-requests/${logged.id}/items/${rec.items[0].id}`).send({ state: 'done', version: rec.version }).expect(409)).body.message).toMatch(/Verify identity first/);
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/extend`).send({ reason: 'large_volume', version: rec.version }).expect(409);
    // The confirmation goes to the person's own sign-in; another person cannot confirm it.
    expect(sent.some((m) => m.to === `emp@dsar-${run}.test` && m.html.includes('was logged for you'))).toBe(true);
    await api('emp2', 'post', `/people/me/data-requests/${logged.id}/confirm`).expect(404);
    await api('emp', 'post', `/people/me/data-requests/${logged.id}/confirm`).expect(200);
    await api('emp', 'post', `/people/me/data-requests/${logged.id}/confirm`).expect(409);
    expect(await req(logged.id)).toMatchObject({ status: 'collecting', identityMethod: 'signed_in', identityBy: users.emp });
    expect(await dueAfter(logged.id)).toBe(15);
    // One extension by the same days, never a second.
    rec = (await api('officer', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/extend`).send({ reason: 'not_a_reason', version: rec.version }).expect(400);
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/extend`).send({ reason: 'large_volume', version: rec.version }).expect(200);
    expect(await dueAfter(logged.id)).toBe(30);
    rec = (await api('officer', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    expect((await api('officer', 'post', `/privacy/data-requests/${logged.id}/extend`).send({ reason: 'large_volume', version: rec.version }).expect(409)).body.message).toMatch(/once already/);
  });

  it('no sign-in: the officer records the documents checked; never for their own request', async () => {
    const logged = (await api('officer', 'post', '/privacy/data-requests').send({ kind: 'correction', employeeId: ids.nologin }).expect(201)).body;
    expect(logged.notified).toBe(false);
    const rec = (await api('officer', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/identity`).send({ version: rec.version }).expect(200);
    expect(await req(logged.id)).toMatchObject({ status: 'collecting', identityMethod: 'documents_checked', identityBy: users.officer });
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/identity`).send({ version: rec.version + 1 }).expect(409);
    expect((await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.off }).expect(403)).body.message).toMatch(/Me › Privacy/);
  });

  it('3168: a refusal is a second person with the approve key, never the handler', async () => {
    const logged = (await api('officer', 'post', '/privacy/data-requests').send({ kind: 'grievance', employeeId: ids.emp2 }).expect(201)).body;
    let rec = (await api('officer', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    // The approver does not handle requests, so they can't be assigned one.
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/assign`).send({ userId: users.approver, version: rec.version }).expect(400);
    await api('adminA', 'post', `/privacy/data-requests/${logged.id}/assign`).send({ userId: users.adminA, version: rec.version }).expect(200);
    rec = (await api('adminA', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    expect(rec.canRefuse).toBe(false);
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/refuse`).send({ reason: 'repeat_request', version: rec.version }).expect(403);
    expect((await api('adminA', 'post', `/privacy/data-requests/${logged.id}/refuse`).send({ reason: 'repeat_request', version: rec.version }).expect(403)).body.message).toMatch(/someone else decides/);
    await api('approver', 'post', `/privacy/data-requests/${logged.id}/refuse`).send({ reason: 'no_reason', version: rec.version }).expect(400);
    await api('approver', 'post', `/privacy/data-requests/${logged.id}/refuse`).send({ reason: 'identity_not_verified', version: rec.version }).expect(200);
    expect(await req(logged.id)).toMatchObject({ status: 'closed', outcome: 'refused', refusalReason: 'identity_not_verified', identityMethod: null });
    expect((await api('emp2', 'get', '/people/me/data-requests').expect(200)).body.requests[0]).toMatchObject({ status: 'closed', outcome: 'refused', canDownload: false });
  });

  it('legal entity scope: the plant officer sees and logs only for entity 2', async () => {
    const rows = (await api('plant', 'get', '/privacy/data-requests').expect(200)).body.rows as { id: string; principal: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.principal === `Dsaremp2 ${run}` || r.principal === `Dsarnologin ${run}`)).toBe(true);
    await api('plant', 'get', `/privacy/data-requests/${accessId}`).expect(404);
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.emp }).expect(404);
    expect((await api('plant', 'get', `/privacy/data-requests/people?q=Dsar`).expect(200)).body.map((p: { id: string }) => p.id).sort()).toEqual([ids.emp2, ids.nologin].sort());
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.emp2 }).expect(201);
  });
});
