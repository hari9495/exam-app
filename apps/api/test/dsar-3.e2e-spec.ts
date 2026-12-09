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
import { ErasureService } from '../src/people/erasure.service';
import { OtpService } from '../src/auth/otp.service';

// DSAR part 3 (PLT-27, dsar-design.md 3.4-3.6 and 10; answers 3168, 3169, 3172, 3208) against the real database (forced
// RLS): Run erasure by a second person who is not the handler; kept-by-law rows stay with the statutory list's reason and
// until when; Special data goes by ErasureService's per-person path with the dry run's counts; a legal hold refuses;
// someone still working here keeps everything but their help desk words; re-running finds nothing more; the erasure log
// is the answer. Someone with no sign-in confirms with a one-time code to the contact on record only (wrong, expired and
// used codes refused, sends rate-limited). Company B and a support session see nothing; emails carry no data.
describe('Data requests (DSAR part 3)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  let erasure: ErasureService;
  let otp: OtpService;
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
    erasure = moduleRef.get(ErasureService);
    otp = moduleRef.get(OtpService);

    planId = (await prisma.plan.create({ data: { name: `dsar3-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `DSAR3 Org ${k}`, slug: `dsar3-${k.toLowerCase()}-${run}`, planId } });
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
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@dsar3-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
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
      // Employees: emp (entity 1), emp2 (entity 2), the officer (entity 1); three who left in 2024 (entity 1, no sign-in):
      // gone (Aadhaar and a personal email on record), held (a legal hold on them), quiet (no contact on record).
      for (const [key, entity, userId] of [['emp', '1', users.emp], ['emp2', '2', users.emp2], ['off', '1', users.officer], ['gone', '1', null], ['held', '1', null], ['quiet', '1', null]] as const) {
        const p = await tx.person.create({ data: { ...o, givenName: `Dsar${key}`, familyName: run } });
        const e = await tx.employee.create({ data: { ...o, personId: p.id, givenName: `Dsar${key}`, familyName: run, userId } });
        const job = await tx.employment.create({ data: { ...o, employeeId: e.id, legalEntityId: ids[`entity${entity}`], employeeCode: `${key}-${run}`, codeScopeKey: ids[`entity${entity}`], joinedOn: day('2020-01-06'), ...(['gone', 'held', 'quiet'].includes(key) ? { exitedOn: day('2024-03-31') } : {}) } });
        const join = await tx.employeeChange.create({ data: { ...o, employeeId: e.id, employmentId: job.id, changeType: 'join', effectiveDate: day('2020-01-06'), status: 'effective', appliedAt: new Date(), payload: {}, reason: 'join' } });
        await tx.employeeAssignment.create({ data: { ...o, legalEntityId: ids[`entity${entity}`], employeeId: e.id, employmentId: job.id, validFrom: day('2020-01-06'), locationId: loc[entity], departmentId: dept.id, designationId: desig.id, employmentTypeId: etype.id, changeId: join.id } });
        ids[key] = e.id;
        ids[`${key}Person`] = p.id;
      }
      for (const k of ['gone', 'held']) await tx.employeeIdentifiers.create({ data: { ...o, employeeId: ids[k]!, aadhaarEnc: 'sealed', aadhaarHash: 'a'.repeat(64), aadhaarLast4: '1234' } });
      await tx.employeePersonalDetails.create({ data: { ...o, employeeId: ids.gone!, personalEmail: `gone.home@dsar3-${run}.test` } });
      await tx.auditLegalHold.create({ data: { ...o, caseRef: `CASE-${run}`, employeeId: ids.held!, fromAt: day('2020-01-01'), toAt: day('2030-01-01'), reason: 'Labour court case', setBy: users.adminA } });
      // Leave: two requests for emp, one for the former employee.
      const lt = await tx.leaveType.create({ data: { ...o, code: `DSCL${run.slice(0, 4)}`, name: 'Casual leave', kind: 'casual' } });
      for (const [emp, from] of [['emp', '2025-02-03'], ['emp', '2025-06-09'], ['gone', '2023-08-14']] as const)
        await tx.leaveRequest.create({ data: { ...o, employeeId: ids[emp]!, leaveTypeId: lt.id, fromOn: day(from), toOn: day(from), days: 1, status: 'approved' } });
      // A pre-boarding hire for entity 2 who has not joined, and a candidate in Hire.
      const pp = await tx.person.create({ data: { ...o, givenName: 'Dsarjoiner', familyName: run, primaryEmail: `joiner.home@dsar3-${run}.test` } });
      ids.joiner = (await tx.preboarding.create({ data: { ...o, personId: pp.id, source: 'direct', joiningOn: day('2027-01-04'), legalEntityId: ids.entity2!, locationId: loc['2']!, hrOwnerUserId: users.adminA, status: 'invited' } })).id;
      ids.cand = (await tx.candidate.create({ data: { ...o, email: `cand@dsar3-${run}.test`, name: `Dsarcand ${run}` } })).id;
      // A plant officer: the privacy officer's key over legal entity 2 only.
      const profile = (await tx.user.findFirstOrThrow({ where: { id: users.officer }, select: { permissionProfileId: true } })).permissionProfileId!;
      await tx.roleGrant.create({ data: { ...o, userId: users.plant, permissionProfileId: profile, scopeType: 'legal_entity', legalEntityId: ids.entity2, validFrom: day('2020-01-01'), status: 'active', reason: 'Plant privacy officer' } });
    });
    for (const [who, k] of Object.entries({ adminA: 'A', adminB: 'B', officer: 'A', approver: 'A', plant: 'A', emp: 'A', emp2: 'A' }) as [Who, 'A' | 'B'][]) {
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@dsar3-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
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

  type Item = { id: string; module: string; state: string; step?: string; plan?: string | null; keptReason: string | null; erased: string | null };
  type Rec = { id: string; ref: string; version: number; status: string; items: Item[]; erasure: { hold: string | null; canRun: boolean } | null; identityCode: { email: string | null; phone: string | null } | null; identity: { method: string } | null };
  const rec = async (id: string, who: Who = 'officer'): Promise<Rec> => (await api(who, 'get', `/privacy/data-requests/${id}`).expect(200)).body;
  const itemOf = (r: Rec, m: string) => r.items.find((i) => i.module === m)!;
  const log = async (body: Record<string, string>) => (await api('officer', 'post', '/privacy/data-requests').send(body).expect(201)).body as { id: string; ref: string };
  const verify = async (id: string) => api('officer', 'post', `/privacy/data-requests/${id}/identity`).send({ version: (await rec(id)).version }).expect(200);
  const assign = async (id: string, by: Who = 'officer', to: Who = 'officer') => api(by, 'post', `/privacy/data-requests/${id}/assign`).send({ userId: users[to], version: (await rec(id)).version }).expect(200);
  const erase = async (id: string, status: number, who: Who = 'approver') => api(who, 'post', `/privacy/data-requests/${id}/erase`).send({ version: (await rec(id)).version }).expect(status);
  const ctxA = () => ({ organizationId: org.A.id, isSuperAdmin: false, userId: users.adminA }) as TenantContext;
  const aadhaarOf = (k: string) => inOrg('A', (tx) => tx.employeeIdentifiers.findFirst({ where: { employeeId: ids[k] }, select: { aadhaarLast4: true } }));

  it('switch on', async () => {
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.enabled', scopeType: 'tenant', value: 'on' }).expect(200);
  });

  it('a former employee: Special data goes with the dry run\'s counts; the leave registers are kept by law with the reason and until when', async () => {
    const before = await erasure.report(ctxA());
    expect(before.due).toMatchObject({ people: 2, aadhaar: 2 });
    const l = await log({ kind: 'erasure', employeeId: ids.gone! });
    // Negative: nothing runs before identity is verified.
    expect((await erase(l.id, 409)).body.message).toMatch(/Verify identity first/);
    await verify(l.id);
    let r = await rec(l.id);
    expect(itemOf(r, 'people')).toMatchObject({ step: 'erase', state: 'todo' });
    expect(itemOf(r, 'people').plan).toMatch(/^Aadhaar number; name and job record kept/);
    // The statutory list's own line (company_statutory_tables, shared with company deletion), 2024-03-31 + 8 years.
    expect(itemOf(r, 'leave')).toMatchObject({ step: 'keep', plan: 'Kept by law until 2032-03-31: Statutory registers.' });
    expect(r.erasure).toEqual({ hold: null, canRun: false });
    // Negative: the handler does not mark a Run erasure row by hand; nobody runs it before a handler is assigned.
    expect((await api('officer', 'post', `/privacy/data-requests/${l.id}/items/${itemOf(r, 'people').id}`).send({ state: 'done', version: r.version }).expect(409)).body.message).toMatch(/Run erasure does this one/);
    expect((await erase(l.id, 409)).body.message).toMatch(/Assign the request/);
    await assign(l.id);
    // Negative: the handler holds no approve key; a stale version is refused.
    await erase(l.id, 403, 'officer');
    await api('approver', 'post', `/privacy/data-requests/${l.id}/erase`).send({ version: 0 }).expect(409);
    expect((await rec(l.id, 'approver')).erasure).toEqual({ hold: null, canRun: true });
    expect((await erase(l.id, 200)).body).toEqual({ id: l.id, erased: 1, kept: 1 });
    r = await rec(l.id);
    expect(itemOf(r, 'people')).toMatchObject({ state: 'done', erased: 'Aadhaar number erased; name and job record kept for pay and tax records.' });
    expect(itemOf(r, 'leave')).toMatchObject({ state: 'blocked', keptReason: 'Kept by law until 2032-03-31: Statutory registers.' });
    expect(await aadhaarOf('gone')).toEqual({ aadhaarLast4: null });
    expect((await erasure.report(ctxA())).due).toMatchObject({ people: 1, aadhaar: 1 });
    // Negative: running again finds nothing to do.
    expect((await erase(l.id, 409)).body.message).toMatch(/already run/);
    // The answer is the erasure log; the audit carries counts only.
    await api('officer', 'post', `/privacy/data-requests/${l.id}/ready`).send({ version: (await rec(l.id)).version }).expect(200);
    const answer = JSON.parse((await api('officer', 'get', `/privacy/data-requests/${l.id}/answer`).buffer(true).expect(200)).text);
    expect(answer.erasure).toEqual([
      { module: 'leave', result: 'Kept', what: null, why: 'Kept by law until 2032-03-31: Statutory registers.' },
      { module: 'people', result: 'Erased', what: 'Aadhaar number erased; name and job record kept for pay and tax records.', why: null },
    ]);
    const a = await inOrg('A', (tx) => tx.auditLog.findFirstOrThrow({ where: { entityId: l.id, action: 'privacy.request.erased' } }));
    expect(JSON.parse(a.metadataJson!)).toEqual({ ref: l.ref, erased: 1, kept: 1 });
  });

  it('a second erasure request about the same person finds nothing more', async () => {
    const l = await log({ kind: 'erasure', employeeId: ids.gone! });
    await verify(l.id);
    expect(itemOf(await rec(l.id), 'people').plan).toMatch(/^No Special data on file/);
    await assign(l.id);
    expect((await erase(l.id, 200)).body).toMatchObject({ erased: 1, kept: 1 });
    expect(itemOf(await rec(l.id), 'people').erased).toBe('No Special data was left to erase; name and job record kept for pay and tax records.');
  });

  it('answer 3168 negative: the second person cannot be the handler', async () => {
    const l = await log({ kind: 'erasure', employeeId: ids.quiet! });
    await verify(l.id);
    await assign(l.id, 'adminA', 'adminA');
    expect((await rec(l.id, 'adminA')).erasure!.canRun).toBe(false);
    expect((await erase(l.id, 403, 'adminA')).body.message).toMatch(/someone else runs the erasure/);
    await erase(l.id, 200);
  });

  it('a legal hold on the person refuses the erasure (case reference to the officer); the approver refuses with the reason', async () => {
    const l = await log({ kind: 'erasure', employeeId: ids.held! });
    await verify(l.id);
    await assign(l.id);
    expect((await rec(l.id, 'approver')).erasure).toEqual({ hold: `CASE-${run}`, canRun: false });
    expect((await erase(l.id, 409)).body.message).toMatch(new RegExp(`CASE-${run}`));
    expect(await aadhaarOf('held')).toEqual({ aadhaarLast4: '1234' });
    expect((await rec(l.id)).items.every((i) => i.state === 'todo')).toBe(true);
    await api('approver', 'post', `/privacy/data-requests/${l.id}/refuse`).send({ reason: 'legal_hold', version: (await rec(l.id)).version }).expect(200);
  });

  it('a company-wide audit hold (no named person) refuses every erasure with its reference; once released the erasure runs', async () => {
    const wide = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLegalHold.create({ data: { organizationId: org.A.id, caseRef: `WIDE-${run}`, fromAt: day('2020-01-01'), toAt: day('2030-01-01'), reason: 'Regulator inquiry', setBy: users.adminA } }));
    const l = await log({ kind: 'erasure', employeeId: ids.quiet! });
    await verify(l.id);
    await assign(l.id);
    expect((await rec(l.id, 'approver')).erasure).toEqual({ hold: `WIDE-${run}`, canRun: false });
    expect((await erase(l.id, 409)).body.message).toMatch(new RegExp(`WIDE-${run}`));
    expect((await rec(l.id)).items.every((i) => i.state === 'todo')).toBe(true);
    // A released company-wide hold blocks nothing.
    await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLegalHold.update({ where: { id: wide.id }, data: { releasedAt: new Date(), releasedBy: users.adminA } }));
    expect((await rec(l.id, 'approver')).erasure).toEqual({ hold: null, canRun: true });
    await erase(l.id, 200);
  });

  it('answer 3172: someone still working here keeps everything but their help desk words; their name stays', async () => {
    const desk = (await api('adminA', 'post', '/desk/desks').send({ name: 'DSAR help', key: 'DH', kind: 'it' }).expect(201)).body;
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      const o = { organizationId: org.A.id, deskId: desk.id };
      const type = await tx.sdTicketType.findFirstOrThrow({ where: { deskId: desk.id } });
      const status = await tx.sdStatus.findFirstOrThrow({ where: { deskId: desk.id } });
      const t = await tx.sdTicket.create({ data: { ...o, seq: 1n, number: `DH-1-${run}`, typeId: type.id, statusId: status.id, priority: 3, subject: 'Laptop', requesterPersonId: ids.empPerson!, channel: 'portal' } });
      await tx.sdTicketMessage.create({ data: { ...o, ticketId: t.id, kind: 'reply', side: 'requester', authorPersonId: ids.empPerson, bodyHtml: '<p>My home address is 12 Lake Road</p>', bodyText: 'My home address is 12 Lake Road', channel: 'portal' } });
    });
    const asked = (await api('emp', 'post', '/people/me/data-requests').send({ kind: 'erasure' }).expect(201)).body;
    let r = await rec(asked.id);
    expect(itemOf(r, 'helpdesk')).toMatchObject({ step: 'erase', plan: 'Their words and files in help desk tickets.' });
    for (const m of ['people', 'leave']) expect(itemOf(r, m)).toMatchObject({ step: 'keep', plan: 'Kept while they work here: their employment needs it (answer 3169).' });
    await assign(asked.id);
    expect((await erase(asked.id, 200)).body).toMatchObject({ erased: 1, kept: 2 });
    r = await rec(asked.id);
    expect(itemOf(r, 'helpdesk')).toMatchObject({ state: 'done', erased: '1 message and 0 files erased.' });
    const words = await tenantPrisma.forTenant(SUPER, (tx) => tx.sdTicketMessage.findFirstOrThrow({ where: { organizationId: org.A.id, authorPersonId: ids.empPerson } }));
    expect(words.bodyText).toBe('[Removed]');
    expect((await inOrg('A', (tx) => tx.person.findFirstOrThrow({ where: { id: ids.empPerson } }))).givenName).toBe('Dsaremp');
    // The person downloads the erasure log signed in; the email only says there is an answer.
    await api('officer', 'post', `/privacy/data-requests/${asked.id}/ready`).send({ version: r.version }).expect(200);
    const answer = JSON.parse((await api('emp', 'get', `/people/me/data-requests/${asked.id}/answer`).buffer(true).expect(200)).text);
    expect(answer.erasure.map((x: { module: string; result: string }) => `${x.module}:${x.result}`)).toEqual(['helpdesk:Erased', 'leave:Kept', 'people:Kept']);
    const told = sent.filter((m) => m.to === `emp@dsar3-${run}.test`);
    expect(told.length).toBeGreaterThan(0);
    for (const m of told) expect(m.html).not.toMatch(/Lake Road|Removed|erased|Kept/);
  });

  it('answer 3208: a one-time code to the email on record; wrong and used codes refused; sends rate-limited; the email carries only the code', async () => {
    const l = await log({ kind: 'access', preboardingId: ids.joiner! });
    let r = await rec(l.id);
    expect(r.identityCode!.email).toBe(`j•••@dsar3-${run}.test`);
    // Negative: the address is never taken from the request.
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', email: 'someone@else.test', version: r.version }).expect(400);
    if (!r.identityCode!.phone) expect((await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'phone', version: r.version }).expect(409)).body.message).toMatch(/no phone on record|not set up/);
    const n = sent.length;
    expect((await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', version: r.version }).expect(200)).body).toEqual({ sentTo: `j•••@dsar3-${run}.test` });
    for (let i = 0; i < 50 && sent.length === n; i++) await new Promise((ok) => setTimeout(ok, 100));
    const mail = sent[sent.length - 1]!;
    expect(mail.to).toBe(`joiner.home@dsar3-${run}.test`);
    const code = mail.subject.slice(0, 6);
    expect(code).toMatch(/^\d{6}$/);
    expect(mail.html).not.toMatch(new RegExp(`Dsarjoiner|${l.ref}`));
    // Negative: a second send at once is rate-limited.
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', version: r.version }).expect(429);
    const wrong = code === '000000' ? '111111' : '000000';
    expect((await api('officer', 'post', `/privacy/data-requests/${l.id}/code/check`).send({ code: wrong, version: r.version }).expect(400)).body.message).toMatch(/not right/);
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code/check`).send({ code, version: r.version }).expect(200);
    r = await rec(l.id);
    expect(r).toMatchObject({ status: 'collecting', identity: { method: 'code_to_registered_contact' }, identityCode: null });
    // Negative: the used code does nothing more.
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code/check`).send({ code, version: r.version }).expect(409);
    const a = await inOrg('A', (tx) => tx.auditLog.findMany({ where: { entityId: l.id, action: { in: ['privacy.request.identity_code_sent', 'privacy.request.identity_verified'] } }, orderBy: { createdAt: 'asc' } }));
    expect(a.map((x) => JSON.parse(x.metadataJson!))).toEqual([{ ref: l.ref, channel: 'email' }, { ref: l.ref, method: 'code_to_registered_contact' }]);
  });

  it('answer 3208 negative: an expired code is refused; no contact on record, an employee and a candidate get no code', async () => {
    const l = await log({ kind: 'correction', preboardingId: ids.joiner! });
    const v = (await rec(l.id)).version;
    const n = sent.length;
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code`).send({ to: 'email', version: v }).expect(200);
    for (let i = 0; i < 50 && sent.length === n; i++) await new Promise((ok) => setTimeout(ok, 100));
    const code = sent[sent.length - 1]!.subject.slice(0, 6);
    await otp.discard(`dsar:code:${org.A.id}:${l.id}`);
    await api('officer', 'post', `/privacy/data-requests/${l.id}/code/check`).send({ code, version: v }).expect(400);
    const quiet = await log({ kind: 'access', employeeId: ids.quiet! });
    expect((await rec(quiet.id)).identityCode).toEqual({ email: null, phone: null });
    expect((await api('officer', 'post', `/privacy/data-requests/${quiet.id}/code`).send({ to: 'email', version: (await rec(quiet.id)).version }).expect(409)).body.message).toMatch(/no email on record/);
    const emp = await log({ kind: 'access', employeeId: ids.emp2! });
    expect((await rec(emp.id)).identityCode).toBeNull();
    expect((await api('officer', 'post', `/privacy/data-requests/${emp.id}/code`).send({ to: 'email', version: (await rec(emp.id)).version }).expect(409)).body.message).toMatch(/signed in/);
    const cand = await log({ kind: 'access', candidateId: ids.cand! });
    await api('officer', 'post', `/privacy/data-requests/${cand.id}/code`).send({ to: 'email', version: (await rec(cand.id)).version }).expect(409);
  });

  it('negative: company B and a support session see nothing; a handler without the approve key never runs an erasure', async () => {
    const [any] = (await api('officer', 'get', '/privacy/data-requests').expect(200)).body.rows as { id: string }[];
    await api('adminB', 'get', `/privacy/data-requests/${any!.id}`).expect(404);
    await api('adminB', 'post', `/privacy/data-requests/${any!.id}/erase`).send({ version: 0 }).expect(404);
    await api('adminB', 'post', `/privacy/data-requests/${any!.id}/code`).send({ to: 'email', version: 0 }).expect(404);
    const support = { organizationId: org.A.id, isSuperAdmin: false, supportSessionId: randomUUID() } as TenantContext;
    expect(await tenantPrisma.forTenant(support, (tx) => tx.dataRequestItem.count())).toBe(0);
    await api('emp', 'post', `/privacy/data-requests/${any!.id}/erase`).send({ version: 0 }).expect(403);
    // The approver opens the list and the record (to decide), but works nothing.
    expect((await api('approver', 'get', '/privacy/data-requests').expect(200)).body.rows.length).toBeGreaterThan(0);
    expect((await rec(any!.id, 'approver')).id).toBe(any!.id);
    await api('approver', 'post', `/privacy/data-requests/${any!.id}/extend`).send({ reason: 'large_volume', version: 0 }).expect(403);
  });
});
