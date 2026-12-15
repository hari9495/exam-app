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

// DSAR part 2 (PLT-27) against the real database (forced RLS): a checklist row per module holding the person's data and
// the answer read from each; requests about a former employee, a pre-boarding hire and a candidate (documents checked,
// scope by their legal entity, candidates company-wide only, the officer hands over the answer of those with no sign-in);
// a correction records what was corrected per module, sealed. Positive and negative in each block.
describe('Data requests (DSAR part 2)', () => {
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

    planId = (await prisma.plan.create({ data: { name: `dsar2-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `DSAR2 Org ${k}`, slug: `dsar2-${k.toLowerCase()}-${run}`, planId } });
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
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@dsar2-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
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
      // Employees: emp (entity 1), emp2 (entity 2), the officer (entity 1) and one who left in 2024 (entity 1, no sign-in).
      for (const [key, entity, userId] of [['emp', '1', users.emp], ['emp2', '2', users.emp2], ['off', '1', users.officer], ['gone', '1', null]] as const) {
        const p = await tx.person.create({ data: { ...o, givenName: `Dsar${key}`, familyName: run } });
        const e = await tx.employee.create({ data: { ...o, personId: p.id, givenName: `Dsar${key}`, familyName: run, userId } });
        const job = await tx.employment.create({ data: { ...o, employeeId: e.id, legalEntityId: ids[`entity${entity}`], employeeCode: `${key}-${run}`, codeScopeKey: ids[`entity${entity}`], joinedOn: day('2020-01-06'), ...(key === 'gone' ? { exitedOn: day('2024-03-31') } : {}) } });
        const join = await tx.employeeChange.create({ data: { ...o, employeeId: e.id, employmentId: job.id, changeType: 'join', effectiveDate: day('2020-01-06'), status: 'effective', appliedAt: new Date(), payload: {}, reason: 'join' } });
        await tx.employeeAssignment.create({ data: { ...o, legalEntityId: ids[`entity${entity}`], employeeId: e.id, employmentId: job.id, validFrom: day('2020-01-06'), locationId: loc[entity], departmentId: dept.id, designationId: desig.id, employmentTypeId: etype.id, changeId: join.id } });
        ids[key] = e.id;
        ids[`${key}Person`] = p.id;
      }
      // Leave: two requests for emp, one for the former employee.
      const lt = await tx.leaveType.create({ data: { ...o, code: `DSCL${run.slice(0, 4)}`, name: 'Casual leave', kind: 'casual' } });
      for (const [emp, from] of [['emp', '2025-02-03'], ['emp', '2025-06-09'], ['gone', '2023-08-14']] as const)
        await tx.leaveRequest.create({ data: { ...o, employeeId: ids[emp]!, leaveTypeId: lt.id, fromOn: day(from), toOn: day(from), days: 1, status: 'approved' } });
      // A pre-boarding hire for entity 2 who has not joined, and a candidate in Hire.
      const pp = await tx.person.create({ data: { ...o, givenName: 'Dsarjoiner', familyName: run } });
      ids.joiner = (await tx.preboarding.create({ data: { ...o, personId: pp.id, source: 'direct', joiningOn: day('2027-01-04'), legalEntityId: ids.entity2!, locationId: loc['2']!, hrOwnerUserId: users.adminA, status: 'invited' } })).id;
      ids.cand = (await tx.candidate.create({ data: { ...o, email: `cand@dsar2-${run}.test`, name: `Dsarcand ${run}` } })).id;
      // A plant officer: the privacy officer's key over legal entity 2 only.
      const profile = (await tx.user.findFirstOrThrow({ where: { id: users.officer }, select: { permissionProfileId: true } })).permissionProfileId!;
      await tx.roleGrant.create({ data: { ...o, userId: users.plant, permissionProfileId: profile, scopeType: 'legal_entity', legalEntityId: ids.entity2, validFrom: day('2020-01-01'), status: 'active', reason: 'Plant privacy officer' } });
    });
    for (const [who, k] of Object.entries({ adminA: 'A', adminB: 'B', officer: 'A', approver: 'A', plant: 'A', emp: 'A', emp2: 'A' }) as [Who, 'A' | 'B'][]) {
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@dsar2-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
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

  const rec = async (id: string) => (await api('officer', 'get', `/privacy/data-requests/${id}`).expect(200)).body;
  const itemOf = (r: { items: { id: string; module: string; records: number | null; corrected: string | null }[] }, m: string) => r.items.find((i) => i.module === m)!;
  /** The officer finishes every row: done, except the ones given as kept (with a reason). */
  const finish = async (id: string, kept: string[] = [], corrected?: string) => {
    for (const i of (await rec(id)).items as { id: string; module: string; action: string }[]) {
      const r = await rec(id);
      const body = kept.includes(i.module) ? { state: 'blocked', keptReason: 'Kept by law' } : { state: 'done', ...(i.action === 'correct' ? { corrected: corrected ?? 'Fixed' } : {}) };
      await api('officer', 'post', `/privacy/data-requests/${id}/items/${i.id}`).send({ ...body, version: r.version }).expect(200);
    }
    await api('officer', 'post', `/privacy/data-requests/${id}/ready`).send({ version: (await rec(id)).version }).expect(200);
  };

  it('switch on', async () => {
    await api('adminA', 'put', '/org/settings').send({ key: 'privacy.dsar.enabled', scopeType: 'tenant', value: 'on' }).expect(200);
  });

  it('YX-SEC-36: access, signed in: a row per module holding data with its count; the answer holds each module marked done', async () => {
    const asked = (await api('emp', 'post', '/people/me/data-requests').send({ kind: 'access' }).expect(201)).body;
    const r = await rec(asked.id);
    expect(r.principalKind).toBe('employee');
    // Modules with nothing on file get no row (payroll, expenses, assets, help desk, no Ask YukthiX conversations).
    expect(r.items.map((i: { module: string }) => i.module).sort()).toEqual(['leave', 'people']);
    expect(itemOf(r, 'leave')).toMatchObject({ action: 'include', records: 2, state: 'todo' });
    expect(r.canDownloadAnswer).toBe(false);
    await finish(asked.id);
    const answer = JSON.parse((await api('emp', 'get', `/people/me/data-requests/${asked.id}/answer`).buffer(true).expect(200)).text);
    expect(answer).toMatchObject({ request: asked.ref, name: `Dsaremp ${run}`, notIncluded: [] });
    expect(answer.leave).toEqual([expect.objectContaining({ type: 'Casual leave', from: '2025-02-03' }), expect.objectContaining({ from: '2025-06-09' })]);
    // Negative: the officer does not download an employee's answer; they download it signed in.
    expect((await api('officer', 'get', `/privacy/data-requests/${asked.id}/answer`).expect(409)).body.message).toMatch(/Me › Privacy/);
  });

  it('a former employee: logged, documents checked, a kept module is left out with its reason; the officer hands over the answer', async () => {
    const logged = (await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.gone }).expect(201)).body;
    expect(logged.notified).toBe(false);
    let r = await rec(logged.id);
    expect(r).toMatchObject({ principalKind: 'former_employee', status: 'verifying_identity', principal: `Dsargone ${run}` });
    expect(itemOf(r, 'leave').records).toBe(1);
    // No sign-in, so Ask YukthiX history is not a row (nothing to collect by hand either).
    expect(r.items.some((i: { module: string }) => i.module === 'assistant')).toBe(false);
    await api('officer', 'get', `/privacy/data-requests/${logged.id}/answer`).expect(404);
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/identity`).send({ version: r.version }).expect(200);
    await finish(logged.id, ['leave']);
    r = await rec(logged.id);
    expect(r.canDownloadAnswer).toBe(true);
    const answer = JSON.parse((await api('officer', 'get', `/privacy/data-requests/${logged.id}/answer`).buffer(true).expect(200)).text);
    expect(answer.people).toMatchObject({ name: `Dsargone ${run}` });
    expect(answer.leave).toBeUndefined();
    expect(answer.notIncluded).toEqual([{ module: 'leave', why: 'Kept by law' }]);
    const pdf = await api('officer', 'get', `/privacy/data-requests/${logged.id}/answer?format=pdf`).buffer(true).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['cache-control']).toBe('no-store');
    const actions = (await inOrg('A', (tx) => tx.auditLog.findMany({ where: { entityType: 'data_request', entityId: logged.id } }))).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['privacy.request.identity_verified', 'privacy.request.answer_downloaded']));
    // Negative: the plant officer (entity 2) does not reach someone who worked for entity 1.
    await api('plant', 'get', `/privacy/data-requests/${logged.id}/answer`).expect(404);
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.gone }).expect(404);
  });

  it('a pre-boarding hire: found and logged by the officer of their legal entity; exactly one person per request', async () => {
    const found = (await api('plant', 'get', '/privacy/data-requests/people?q=Dsarjoiner').expect(200)).body;
    expect(found).toEqual([{ id: ids.joiner, name: `Dsarjoiner ${run}`, kind: 'offer' }]);
    const logged = (await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', preboardingId: ids.joiner }).expect(201)).body;
    const r = (await api('plant', 'get', `/privacy/data-requests/${logged.id}`).expect(200)).body;
    expect(r).toMatchObject({ principalKind: 'offer', principal: `Dsarjoiner ${run}` });
    expect(r.items.map((i: { module: string }) => i.module).sort()).toEqual(['people', 'preboarding']);
    expect(await req(logged.id)).toMatchObject({ preboardingId: ids.joiner, employeeId: null, legalEntityId: ids.entity2 });
    // Negative: none, or two at once, is refused; an unknown id is not found.
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access' }).expect(400);
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', preboardingId: ids.joiner, employeeId: ids.emp2 }).expect(400);
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', preboardingId: randomUUID() }).expect(404);
  });

  it('a candidate: company-wide holders only; one Hire row; the answer is Hire\'s own export', async () => {
    // Negative: the plant officer neither finds nor logs a candidate.
    expect((await api('plant', 'get', '/privacy/data-requests/people?q=Dsarcand').expect(200)).body).toEqual([]);
    await api('plant', 'post', '/privacy/data-requests').send({ kind: 'access', candidateId: ids.cand }).expect(404);
    expect((await api('officer', 'get', '/privacy/data-requests/people?q=Dsarcand').expect(200)).body).toEqual([{ id: ids.cand, name: `Dsarcand ${run}`, kind: 'candidate' }]);
    const logged = (await api('officer', 'post', '/privacy/data-requests').send({ kind: 'access', candidateId: ids.cand }).expect(201)).body;
    let r = await rec(logged.id);
    expect(r).toMatchObject({ principalKind: 'candidate', principal: `Dsarcand ${run}` });
    expect(r.items).toEqual([expect.objectContaining({ module: 'hiring', records: 1 })]);
    expect((await api('plant', 'get', '/privacy/data-requests').expect(200)).body.rows.some((x: { id: string }) => x.id === logged.id)).toBe(false);
    await api('officer', 'post', `/privacy/data-requests/${logged.id}/identity`).send({ version: r.version }).expect(200);
    await finish(logged.id);
    r = await rec(logged.id);
    expect(r.canDownloadAnswer).toBe(false);
    expect((await api('officer', 'get', `/privacy/data-requests/${logged.id}/answer`).expect(409)).body.message).toMatch(/Hire/);
  });

  it('YX-SEC-36: correction: each row records what was corrected, sealed; the person reads the corrections in their answer', async () => {
    const asked = (await api('emp', 'post', '/people/me/data-requests').send({ kind: 'correction', note: 'My leave on 9 Jun 2025 was half a day.' }).expect(201)).body;
    let r = await rec(asked.id);
    expect(r.items.every((i: { action: string }) => i.action === 'correct')).toBe(true);
    const leave = itemOf(r, 'leave');
    // Negative: done needs what was corrected.
    expect((await api('officer', 'post', `/privacy/data-requests/${asked.id}/items/${leave.id}`).send({ state: 'done', version: r.version }).expect(400)).body.message).toMatch(/what was corrected/);
    await api('officer', 'post', `/privacy/data-requests/${asked.id}/items/${leave.id}`).send({ state: 'done', corrected: 'Leave on 9 Jun 2025 changed to half a day', version: r.version }).expect(200);
    r = await rec(asked.id);
    expect(itemOf(r, 'leave').corrected).toBe('Leave on 9 Jun 2025 changed to half a day');
    const row = await inOrg('A', (tx) => tx.dataRequestItem.findUniqueOrThrow({ where: { id: leave.id } }));
    expect(row.correctedSealed).not.toContain('half a day');
    await api('officer', 'post', `/privacy/data-requests/${asked.id}/items/${itemOf(r, 'people').id}`).send({ state: 'blocked', keptReason: 'The profile is correct as it stands', version: r.version }).expect(200);
    await api('officer', 'post', `/privacy/data-requests/${asked.id}/ready`).send({ version: (await rec(asked.id)).version }).expect(200);
    expect((await api('emp', 'get', '/people/me/data-requests').expect(200)).body.requests.find((x: { id: string }) => x.id === asked.id)).toMatchObject({ canDownload: true });
    const answer = JSON.parse((await api('emp', 'get', `/people/me/data-requests/${asked.id}/answer`).buffer(true).expect(200)).text);
    expect(answer.corrections).toEqual(
      expect.arrayContaining([
        { module: 'leave', result: 'Corrected', what: 'Leave on 9 Jun 2025 changed to half a day', why: null },
        { module: 'people', result: 'Not corrected', what: null, why: 'The profile is correct as it stands' },
      ]),
    );
    // Negative: someone else can't read it.
    await api('emp2', 'get', `/people/me/data-requests/${asked.id}/answer`).expect(404);
  });

  it('negative: another company sees none of it', async () => {
    expect((await api('adminB', 'get', '/privacy/data-requests').expect(200)).body.rows).toEqual([]);
    expect((await api('adminB', 'get', '/privacy/data-requests/people?q=Dsar').expect(200)).body).toEqual([]);
    await api('adminB', 'post', '/privacy/data-requests').send({ kind: 'access', candidateId: ids.cand }).expect(409);
    await api('adminB', 'put', '/org/settings').send({ key: 'privacy.dsar.enabled', scopeType: 'tenant', value: 'on' }).expect(200);
    await api('adminB', 'post', '/privacy/data-requests').send({ kind: 'access', candidateId: ids.cand }).expect(404);
    await api('adminB', 'post', '/privacy/data-requests').send({ kind: 'access', employeeId: ids.emp }).expect(404);
  });
});
