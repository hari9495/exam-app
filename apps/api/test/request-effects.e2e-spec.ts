import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { RequestEffectsService } from '../src/request-types/request-effects.service';

// Platform tools group 1 part 3 (effects of an approved company request) against the real database (forced RLS, the app
// role): only the allow-listed kinds with their checked settings (a desk task, a document asked for, a pay input for
// Payroll); each runs once per request and effect (a second run or decision never repeats it); a pay input is a draft in
// Payroll's list for the request's month, never paid automatically; a failure shows on the request and in the run log
// and leaves the request approved; Retry only for a kind safe to repeat; Sensitive answers never reach a payload;
// another company and people without the settings key are refused.

jest.setTimeout(300_000);

describe('Platform tools group 1 part 3: request effects', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'approver' | 'adminB' | 'empB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const inB = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, fn);
  // one_time_pays is behind the payroll pay guard as well: the test opens it to company A's entity.
  const sup = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) =>
    inA(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.pay_entities', ${`{${ids.entityA}}`}, true)`;
      return fn(tx);
    });
  const Y = new Date().getUTCFullYear() + 1; // a month no test company has locked
  const FORM = {
    sections: [
      {
        id: 's1',
        title: 'The claim',
        columns: 1,
        fields: [
          { key: 'amount', type: 'number', label: 'Amount', required: true, min: 1, max: 100000 },
          { key: 'month', type: 'date', label: 'For the month of' },
          { key: 'site', type: 'text', label: 'Site', required: true },
          { key: 'medical', type: 'textarea', label: 'Medical note', sensitive: true },
          { key: 'secret_amount', type: 'number', label: 'Private amount', sensitive: true },
        ],
      },
    ],
    rules: [],
  };
  const SETTINGS = { risk: 'normal', raisedBy: 'self', mobile: true, attachments: false, form: FORM };
  const effectsAll = () => [
    { kind: 'desk_request', itemId: ids.item },
    { kind: 'document_request', typeKey: ids.docType },
    { kind: 'pay_input', componentCode: 'site_allow', amountField: 'amount', monthField: 'month' },
  ];
  const tasksOf = (who: Who) => inA((tx) => tx.wfTask.findMany({ where: { assigneeUserId: users[who], status: 'open' }, orderBy: { createdAt: 'asc' } }));
  const decide = async (decision: 'approve' | 'reject' = 'approve') => {
    const [t] = await tasksOf('approver');
    expect(t).toBeDefined();
    await api('approver', 'post', `/workflow/approvals/tasks/${t.id}/decide`).send({ decision, ...(decision === 'reject' ? { reason: 'Not this month' } : {}) }).expect(200);
  };
  const raise = async (typeId: string, version: number, amount: number) =>
    (await api('emp', 'post', '/custom-requests').send({ typeId, version, answers: { amount, month: `${Y}-03-15`, site: 'Hosur plant', medical: 'Asthma inhaler note', secret_amount: 99 } }).expect(201)).body as { id: string; requestId: string };
  const typeWith = async (name: string, effects: unknown[]) => {
    const id = (await api('admin', 'post', '/request-types').send({ name }).expect(201)).body.id as string;
    await api('admin', 'put', `/request-types/${id}`).send({ name, ...SETTINGS, effects, version: 1 }).expect(200);
    await api('admin', 'post', `/request-types/${id}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'put', `/workflow/policies/custom.${id}`).send({ version: 0, steps: [{ name: 'Site head', approver: 'users', mode: 'any', userIds: [users.approver] }] }).expect(200);
    return id;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rfx-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RFX Org ${k}`, slug: `rfx-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [
      ['admin', 'A', 'org_admin'],
      ['emp', 'A', 'panel'],
      ['approver', 'A', 'panel'],
      ['adminB', 'B', 'org_admin'],
      ['empB', 'B', 'panel'],
    ];
    for (const [who, k, role] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@rfx-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@rfx-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    for (const k of ['A', 'B'] as const) {
      await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, async (tx) => {
        const o = { organizationId: org[k].id };
        ids[`entity${k}`] = (await tx.legalEntity.create({ data: { ...o, name: `RFX Foods ${k}`, shortName: `RFX${k}-${run}`, isDefault: true } })).id;
        ids[`blr${k}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name: 'Bengaluru office', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
        const deptId = randomUUID();
        ids[`dept${k}`] = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
        ids[`desig${k}`] = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
        ids[`perm${k}`] = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
        await tx.payComponent.create({ data: { ...o, code: 'site_allow', name: 'Site allowance', kind: 'earning' } });
      });
    }
    const hire = async (admin: 'admin' | 'adminB', who: Who, k: 'A' | 'B') =>
      (
        await api(admin, 'post', '/people/employees')
          .send({ legalEntityId: ids[`entity${k}`], status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before this year (test data)', givenName: who, familyName: run, joinedOn: `${Y - 3}-06-01`, userId: users[who], workEmail: `${who}@rfx-${run}.test`, assignment: { locationId: ids[`blr${k}`], departmentId: ids[`dept${k}`], designationId: ids[`desig${k}`], employmentTypeId: ids[`perm${k}`], managerEmployeeId: null } })
          .expect(201)
      ).body.id as string;
    ids.empEmp = await hire('admin', 'emp', 'A');
    ids.approverEmp = await hire('admin', 'approver', 'A');
    ids.empBEmp = await hire('adminB', 'empB', 'B');
    ids.empPerson = await inA(async (tx) => (await tx.employee.findFirstOrThrow({ where: { id: ids.empEmp }, select: { personId: true } })).personId);
    // A published desk item in each company (the facilities desk fulfils it).
    for (const [who, k] of [['admin', 'A'], ['adminB', 'B']] as const) {
      const desk = (await api(who, 'post', '/desk/desks').send({ name: 'Facilities', key: 'FAC', kind: 'facilities' }).expect(201)).body.id as string;
      const item = (await api(who, 'post', '/desk/catalog/admin/items').send({ deskId: desk, name: 'Site pass', draft: {} }).expect(201)).body;
      await api(who, 'post', `/desk/catalog/admin/items/${item.id}/publish`).send({ version: item.version }).expect(200);
      ids[k === 'A' ? 'item' : 'itemB'] = item.id;
    }
    ids.docType = await inA(async (tx) => (await tx.documentType.findFirstOrThrow({ where: { organizationId: null, active: true }, orderBy: { key: 'asc' } })).key);
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('setting effects: only the allow-list, with checked settings; Sensitive amounts and other companies refused; no settings key, no change', async () => {
    const id = (await api('admin', 'post', '/request-types').send({ name: 'Site allowance claim' }).expect(201)).body.id as string;
    ids.type = id;
    const put = (who: Who, effects: unknown[], version = 1) => api(who, 'put', `/request-types/${id}`).send({ name: 'Site allowance claim', ...SETTINGS, effects, version });
    // Not on the allow-list: free code, a webhook, an unknown kind.
    for (const bad of [{ kind: 'code', source: 'process.exit()' }, { kind: 'webhook', url: 'https://example.test/x' }, { kind: 'pay_now', amount: 5 }]) {
      const r = await put('admin', [bad]).expect(400);
      expect(r.body.message).toMatch(/Nothing else/);
    }
    // Settings that point at the wrong thing.
    await put('admin', [{ kind: 'pay_input', componentCode: 'site_allow', amountField: 'secret_amount', monthField: null }]).expect(400);
    await put('admin', [{ kind: 'pay_input', componentCode: 'site_allow', amountField: 'site', monthField: null }]).expect(400);
    await put('admin', [{ kind: 'pay_input', componentCode: 'site_allow', amountField: 'amount', monthField: 'medical' }]).expect(400);
    await put('admin', [{ kind: 'pay_input', componentCode: 'no_such', amountField: 'amount', monthField: null }]).expect(400);
    await put('admin', [{ kind: 'document_request', typeKey: 'no_such_type' }]).expect(400);
    await put('admin', [{ kind: 'desk_request', itemId: ids.itemB }]).expect(400); // another company's item
    await put('admin', [...effectsAll(), effectsAll()[1]]).expect(400); // four
    // A person without the settings key changes nothing.
    await put('emp', effectsAll()).expect(403);
    await put('admin', effectsAll()).expect(200);
    const got = (await api('admin', 'get', `/request-types/${id}`).expect(200)).body;
    expect(got.effects.map((e: { kind: string }) => e.kind)).toEqual(['desk_request', 'document_request', 'pay_input']);
    expect(got.effectOptions.deskItems.map((x: { value: string }) => x.value)).toContain(ids.item);
    expect(got.effectOptions.deskItems.map((x: { value: string }) => x.value)).not.toContain(ids.itemB);
    expect(got.effectOptions.payComponents.map((x: { value: string }) => x.value)).toContain('site_allow');
    expect(got.changed).toBe(true);
    await api('admin', 'post', `/request-types/${id}/publish`).send({ version: 2 }).expect(200);
    const v1 = await inA((tx) => tx.requestTypeVersion.findFirstOrThrow({ where: { typeId: id, version: 1 } }));
    expect((v1.settings as { effects: unknown[] }).effects).toHaveLength(3); // frozen with the version
    await api('admin', 'put', `/workflow/policies/custom.${id}`).send({ version: 0, steps: [{ name: 'Site head', approver: 'users', mode: 'any', userIds: [users.approver] }] }).expect(200);
    const audit = await inA((tx) => tx.auditLog.findMany({ where: { entityId: id, action: { in: ['request_type.draft_saved', 'request_type.published'] } } }));
    expect(audit.some((a) => (a.metadataJson ?? '').includes('pay_input'))).toBe(true);
  });

  it('approved: each effect runs once; the pay input waits for Payroll in the right month; no Sensitive answer in a payload', async () => {
    const r = await raise(ids.type, 1, 1500);
    ids.req1 = r.id;
    expect(await inA((tx) => tx.customRequestEffect.count({ where: { requestId: r.id } }))).toBe(0); // nothing before the decision
    await decide('approve');
    const effects = await inA((tx) => tx.customRequestEffect.findMany({ where: { requestId: r.id }, orderBy: { effectIndex: 'asc' } }));
    expect(effects.map((e) => [e.kind, e.status, e.attempts])).toEqual([
      ['desk_request', 'done', 1],
      ['document_request', 'done', 1],
      ['pay_input', 'done', 1],
    ]);
    // The pay input: a draft in Payroll's list (never paid automatically), the request's month, linked to the request.
    const pay = await sup((tx) => tx.oneTimePay.findFirstOrThrow({ where: { id: effects[2].linkId! } }));
    expect(pay).toMatchObject({ status: 'draft', source: 'request', sourceRef: `cr:${r.id}:2`, componentCode: 'site_allow', runId: null, employeeId: ids.empEmp });
    expect(pay.amount.toFixed(2)).toBe('1500.00');
    expect(pay.periodStart.toISOString().slice(0, 7)).toBe(`${Y}-03`);
    expect(pay.reason).not.toMatch(/Asthma|99/);
    // The document is asked of the person.
    const doc = await inA((tx) => tx.document.findFirstOrThrow({ where: { id: effects[1].linkId! } }));
    expect(doc).toMatchObject({ personId: ids.empPerson, typeKey: ids.docType, status: 'requested' });
    // The desk task: for the person, tagged, with the open answers only.
    const ticket = await inA((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: effects[0].linkId! } }));
    expect(ticket.tags).toContain('request');
    const body = [ticket.subject, ...(await inA((tx) => tx.sdTicketMessage.findMany({ where: { ticketId: ticket.id }, select: { bodyHtml: true, bodyText: true } }))).flatMap((m) => [m.bodyHtml, m.bodyText])].join(' ');
    expect(body).toContain('Hosur plant');
    expect(body).not.toContain('Asthma');
    // Audited per effect, inside the company.
    expect(await inA((tx) => tx.auditLog.count({ where: { entityId: r.id, action: 'custom_request.effect.done' } }))).toBe(3);
    // The request record shows what the approval did.
    const rec = (await api('emp', 'get', `/custom-requests/${r.id}`).expect(200)).body;
    expect(rec.status).toBe('approved');
    expect(rec.effectFailed).toBe(false);
    expect(rec.effects.map((e: { status: string; retry: boolean }) => [e.status, e.retry])).toEqual([
      ['done', false],
      ['done', false],
      ['done', false],
    ]);
  });

  it('twice: queuing and running again, or deciding again, never repeats an effect', async () => {
    const svc = app.get(RequestEffectsService);
    await tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, (tx) => svc.queue(tx, org.A.id, ids.req1));
    await svc.runQueued(org.A.id, ids.req1);
    await Promise.all([svc.runQueued(org.A.id, ids.req1), svc.runQueued(org.A.id, ids.req1)]);
    expect(await inA((tx) => tx.customRequestEffect.count({ where: { requestId: ids.req1 } }))).toBe(3);
    expect(await inA((tx) => tx.customRequestEffect.count({ where: { requestId: ids.req1, attempts: 1 } }))).toBe(3);
    expect(await sup((tx) => tx.oneTimePay.count({ where: { source: 'request', sourceRef: { startsWith: `cr:${ids.req1}:` } } }))).toBe(1);
    expect(await inA((tx) => tx.sdTicket.count({ where: { tags: { has: 'request' } } }))).toBe(1);
    // The request is decided: a second decision is refused by the engine.
    const wf = await inA((tx) => tx.wfRequest.findFirstOrThrow({ where: { subjectId: ids.req1 } }));
    expect(wf.status).toBe('approved');
    // A done effect is not retried either.
    const done = await inA((tx) => tx.customRequestEffect.findFirstOrThrow({ where: { requestId: ids.req1, kind: 'pay_input' } }));
    await api('admin', 'post', `/request-types/effects/${done.id}/retry`).expect(409);
  });

  it('failed: shows on the request and in the run log, the request stays approved; Retry only for a kind safe to repeat', async () => {
    // The pay component is switched off and the desk item retired after publishing: those two effects fail.
    await inA(async (tx) => {
      await tx.payComponent.updateMany({ where: { code: 'site_allow' }, data: { status: 'retired' } });
      await tx.sdCatalogItem.update({ where: { id: ids.item }, data: { state: 'retired' } });
    });
    const r = await raise(ids.type, 1, 700);
    ids.req2 = r.id;
    await decide('approve');
    const effects = await inA((tx) => tx.customRequestEffect.findMany({ where: { requestId: r.id }, orderBy: { effectIndex: 'asc' } }));
    expect(effects.map((e) => [e.kind, e.status])).toEqual([
      ['desk_request', 'failed'],
      ['document_request', 'done'],
      ['pay_input', 'failed'],
    ]);
    expect(effects[2].error).toMatch(/site_allow/);
    expect(effects[0].error).toMatch(/not published/);
    expect(await inA((tx) => tx.wfRequest.findFirstOrThrow({ where: { subjectId: r.id } }))).toMatchObject({ status: 'approved' });
    expect(await inA((tx) => tx.auditLog.count({ where: { entityId: r.id, action: 'custom_request.effect.failed' } }))).toBe(2);
    // The record: approved, effect failed; Retry only for the admin and the pay input (safe to repeat).
    const asEmp = (await api('emp', 'get', `/custom-requests/${r.id}`).expect(200)).body;
    expect(asEmp.status).toBe('approved');
    expect(asEmp.effectFailed).toBe(true);
    expect(asEmp.effects.some((e: { retry: boolean }) => e.retry)).toBe(false);
    // The run log: both failures, with the type's name; the request itself is not shown.
    const log = (await api('admin', 'get', '/rules/runs').expect(200)).body;
    const failedRuns = log.runs.filter((x: { status: string; workflow: string }) => x.status === 'Failed' && x.workflow.startsWith('Site allowance claim'));
    expect(failedRuns).toHaveLength(2);
    expect(failedRuns.every((x: { record: string | null }) => x.record === null)).toBe(true);
    const payRun = (await api('admin', 'get', `/rules/runs/${effects[2].id}`).expect(200)).body;
    expect(payRun).toMatchObject({ status: 'Failed', retry: true });
    expect((await api('admin', 'get', `/rules/runs/${effects[0].id}`).expect(200)).body.retry).toBe(false);
    // Not safe to repeat: the desk task is never retried.
    const deskRetry = await api('admin', 'post', `/request-types/effects/${effects[0].id}/retry`).expect(409);
    expect(deskRetry.body.message).toMatch(/not safe to run twice/);
    // No settings key, or another company: refused.
    await api('emp', 'post', `/request-types/effects/${effects[2].id}/retry`).expect(403);
    await api('adminB', 'post', `/request-types/effects/${effects[2].id}/retry`).expect(404);
    await api('adminB', 'get', `/rules/runs/${effects[2].id}`).expect(404);
    expect((await api('adminB', 'get', '/rules/runs').expect(200)).body.runs).toHaveLength(0);
    // Still failing: stays failed with its reason, audited again.
    const again = (await api('admin', 'post', `/request-types/effects/${effects[2].id}/retry`).expect(200)).body;
    expect(again).toMatchObject({ status: 'failed', attempts: 2, retry: true });
    // Fixed: the retry runs it, once.
    await inA((tx) => tx.payComponent.updateMany({ where: { code: 'site_allow' }, data: { status: 'active' } }));
    const fixed = (await api('admin', 'post', `/request-types/effects/${effects[2].id}/retry`).expect(200)).body;
    expect(fixed).toMatchObject({ status: 'done', attempts: 3, retry: false });
    expect(await sup((tx) => tx.oneTimePay.count({ where: { source: 'request', sourceRef: `cr:${r.id}:2` } }))).toBe(1);
    await api('admin', 'post', `/request-types/effects/${effects[2].id}/retry`).expect(409);
    expect(await inA((tx) => tx.auditLog.count({ where: { entityId: r.id, action: 'custom_request.effect.retried' } }))).toBe(2); // the refused ones are not runs
    const asAdmin = (await api('admin', 'get', `/custom-requests/${r.id}`).expect(200)).body;
    expect(asAdmin.effects.map((e: { status: string; retry: boolean }) => [e.status, e.retry])).toEqual([
      ['failed', false],
      ['done', false],
      ['done', false],
    ]);
    await inA((tx) => tx.sdCatalogItem.update({ where: { id: ids.item }, data: { state: 'published' } }));
  });

  it('rejected or record-only: nothing runs; another company sees none of it', async () => {
    const r = await raise(ids.type, 1, 300);
    await decide('reject');
    expect(await inA((tx) => tx.customRequestEffect.count({ where: { requestId: r.id } }))).toBe(0);
    const plain = await typeWith('Locker key', []);
    const p = (await api('emp', 'post', '/custom-requests').send({ typeId: plain, version: 1, answers: { amount: 5, site: 'Hosur plant' } }).expect(201)).body;
    await decide('approve');
    expect(await inA((tx) => tx.customRequestEffect.count({ where: { requestId: p.id } }))).toBe(0);
    expect((await api('emp', 'get', `/custom-requests/${p.id}`).expect(200)).body.effects).toEqual([]);
    // RLS: company B reads no effect row, and cannot write one for company A.
    expect(await inB((tx) => tx.customRequestEffect.count())).toBe(0);
    await expect(inB((tx) => tx.customRequestEffect.create({ data: { organizationId: org.A.id, requestId: ids.req1, version: 1, effectIndex: 0, kind: 'pay_input' } }))).rejects.toThrow();
  });
});
