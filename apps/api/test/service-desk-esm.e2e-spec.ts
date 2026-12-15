process.env.SD_SCANNER = 'dev-fake';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { AutomationService } from '../src/rules-engine/automation.service';
import { ApprovalsEngine } from '../src/workflow/approvals-engine.service';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';
import { markSteppedUp } from './fixtures/step-up';

// M14 Service Desk phase 3b-2 batch 1 (SD-2.01 … SD-2.05, SD-2.12) and the shared P19 / P03 engines, end to end
// against the real database (forced RLS, the visibility policies, the app role) and Redis: the catalogue with forms,
// audiences and pinned versions; the cart; approvals with quorum, reminders, timeouts, delegation and no self-approval;
// fulfilment tasks for two teams that only their holders complete; cancel; ad-hoc approvals; automation rules with the
// trace, loop protection and limits; webhooks behind the SSRF guard; two companies kept apart.
describe('Service Desk 3b-2 batch 1: catalogue, approvals, automation', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let automation: AutomationService;
  let engine: ApprovalsEngine;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'agent' | 'lead' | 'deskAdmin' | 'hrAdmin' | 'boss' | 'mgr' | 'emp' | 'cco' | 'other' | 'empB';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'patch' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const ctxA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const system = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>, o = org.A.id) =>
    tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
      return fn(tx);
    });
  // The company calendar is India time (todayIst), so the test's "today" is too (UTC lags it after 6:30 pm UTC).
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const inbox = async (who: Who) => (await api(who, 'get', '/workflow/approvals/inbox').expect(200)).body as { taskId: string; requestId: string; title: string; summary: { label: string; value: string }[]; onBehalfOf: string | null }[];
  const decide = (who: Who, taskId: string, decision: 'approve' | 'reject', reason?: string) => api(who, 'post', `/workflow/approvals/tasks/${taskId}/decide`).send({ decision, ...(reason ? { reason } : {}) });
  /** Events are handled by the outbox dispatcher (this process or another API on the same database): wait for the run. */
  const runsOf = async (ruleId: string, until: (rows: { outcome: string; recordId: string }[]) => boolean) => {
    for (let i = 0; i < 40; i++) {
      await automation.dispatch();
      const rows = await system((tx) => tx.automationRun.findMany({ where: { ruleId }, orderBy: { at: 'asc' } }));
      if (until(rows)) return rows;
      await new Promise((r) => setTimeout(r, 500));
    }
    return system((tx) => tx.automationRun.findMany({ where: { ruleId }, orderBy: { at: 'asc' } }));
  };

  const LAPTOP_FORM = {
    sections: [
      {
        id: 's1',
        title: 'Your laptop',
        columns: 2,
        fields: [
          { key: 'model', type: 'choice', label: 'Model', required: true, options: [{ value: 'std', label: 'Standard' }, { value: 'dev', label: 'Developer', colour: 'purple' }] },
          { key: 'reason', type: 'textarea', label: 'Why the developer model?' },
          { key: 'cc', type: 'cost_centre', label: 'Cost centre', required: true },
          { key: 'budget_code', type: 'text', label: 'Budget code', sensitive: true },
        ],
      },
    ],
    rules: [{ id: 'r1', when: { id: 'w', join: 'and', items: [{ id: 'c', field: 'model', operator: 'is', value: 'dev' }] }, then: [{ action: 'show', field: 'reason' }, { action: 'require', field: 'reason' }] }],
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .overrideProvider(BlobStorageService)
      .useValue(createFakeBlobStorage())
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    automation = moduleRef.get(AutomationService);
    engine = moduleRef.get(ApprovalsEngine);

    planId = (await prisma.plan.create({ data: { name: `esm-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `ESM Org ${k}`, slug: `esm-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const profile = async (o: string, key: string) =>
      (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${key}-${run}-${randomUUID().slice(0, 4)}`, permissionsJson: JSON.stringify(ROLE_TEMPLATES.find((t) => t.key === key)!.permissions) } }))).id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['agent', 'A', 'panel', 'desk_agent'],
      ['lead', 'A', 'panel', 'desk_lead'],
      ['deskAdmin', 'A', 'panel', 'desk_admin'],
      ['hrAdmin', 'A', 'panel', 'hr_admin'],
      ['boss', 'A', 'panel', null],
      ['mgr', 'A', 'panel', null],
      ['emp', 'A', 'panel', null],
      ['cco', 'A', 'panel', null],
      ['other', 'A', 'panel', null],
      ['empB', 'B', 'panel', null],
    ];
    for (const [who, k, role, tpl] of roster) {
      const o = org[k].id;
      const permissionProfileId = tpl ? await profile(o, tpl) : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@esm-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@esm-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    // Company A's structure: one entity, two departments, a cost centre owned by cco.
    await tenantPrisma.forTenant(ctxA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'ESM Foods', shortName: `ESM-${run}`, isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      for (const code of ['ENG', 'OPS']) {
        const id = randomUUID();
        ids[`dept${code}`] = (await tx.department.create({ data: { ...o, id, name: code, code, path: `/${id}/` } })).id;
      }
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Engineer', code: 'ENGR' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      ids.cc = (await tx.costCentre.create({ data: { ...o, legalEntityId: ids.entity, name: 'Engineering', code: 'CC-ENG', ownerUserId: users.cco } })).id;
      ids.ccNoOwner = (await tx.costCentre.create({ data: { ...o, legalEntityId: ids.entity, name: 'Spare', code: 'CC-SPR' } })).id;
    });
    const hire = async (who: Who, manager: string | null, dept = ids.deptENG) =>
      (
        await api('adminA', 'post', '/people/employees')
          .send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: today, userId: users[who], workEmail: `${who}@esm-${run}.test`, assignment: { locationId: ids.blr, departmentId: dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } })
          .expect(201)
      ).body.id as string;
    ids.bossEmp = await hire('boss', null);
    ids.mgrEmp = await hire('mgr', ids.bossEmp);
    ids.empEmp = await hire('emp', ids.mgrEmp);
    ids.otherEmp = await hire('other', ids.mgrEmp, ids.deptOPS);
    ids.ccoEmp = await hire('cco', ids.bossEmp);

    ids.it = (await api('adminA', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
    ids.itB = (await api('adminB', 'post', '/desk/desks').send({ name: 'B IT', key: 'BIT', kind: 'it' }).expect(201)).body.id;
    // Since Helpdesk item 1 a new IT desk gets the IT starter items; this suite builds its own catalogue from nothing, so
    // the starter items are set aside (retired, renamed) before it starts.
    for (const [desk, o] of [[ids.it, org.A.id], [ids.itB, org.B.id]] as const)
      await system(async (tx) => {
        for (const i of await tx.sdCatalogItem.findMany({ where: { deskId: desk } })) await tx.sdCatalogItem.update({ where: { id: i.id }, data: { state: 'retired', name: `Starter ${i.name}` } });
      }, o);
    for (const [who, role] of [['agent', 'agent'], ['lead', 'lead'], ['deskAdmin', 'admin']] as const) await api('adminA', 'post', `/desk/desks/${ids.it}/members`).send({ userId: users[who], role }).expect(201);
    await system(async (tx) => {
      const g = await tx.sdGroup.findFirstOrThrow({ where: { deskId: ids.it } });
      ids.itTeam = g.id;
      await tx.sdGroupMember.create({ data: { organizationId: org.A.id, deskId: ids.it, groupId: g.id, userId: users.agent } });
      ids.adminTeam = (await tx.sdGroup.create({ data: { organizationId: org.A.id, deskId: ids.it, name: 'Admin team' } })).id;
      await tx.sdGroupMember.create({ data: { organizationId: org.A.id, deskId: ids.it, groupId: ids.adminTeam, userId: users.lead } });
      ids.catLaptop = (await tx.sdCategory.findFirstOrThrow({ where: { deskId: ids.it, name: 'Laptop and devices' } })).id;
    });
  }, 180_000);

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

  it('every new table has forced RLS and the tenant policy', async () => {
    const tables = ['rules', 'rule_versions', 'automation_runs', 'automation_webhooks', 'wf_requests', 'wf_tasks', 'wf_actions', 'wf_delegations', 'sd_questionnaires', 'sd_catalog_items', 'sd_catalog_item_versions', 'sd_order_guides', 'sd_request_items'];
    const rows = await prisma.$queryRaw<{ relname: string; forced: boolean; policy: boolean }[]>`
      SELECT c.relname, c.relforcerowsecurity AS forced, EXISTS (SELECT 1 FROM pg_policies p WHERE p.tablename = c.relname AND p.policyname = 'tenant_isolation') AS policy
      FROM pg_class c WHERE c.relname = ANY(${tables}::text[])`;
    expect(rows).toHaveLength(tables.length);
    for (const r of rows) expect(r).toMatchObject({ forced: true, policy: true });
  });

  // ------------------------------------------------------------------------------------------ catalogue (SD-2.01, SD-2.03)

  describe('catalogue', () => {
    it('only a desk admin with the key builds items; the engines check forms, approvers and plans', async () => {
      await api('agent', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'X' }).expect(403);
      await api('adminB', 'get', `/desk/catalog/admin/items?deskId=${ids.it}`).expect(404);
      const draft = {
        bodyHtml: '<p>A new laptop.</p><script>alert(1)</script>',
        form: LAPTOP_FORM,
        approval: [
          { name: 'Manager', approvers: [{ kind: 'manager' }], mode: 'any', remindAfterHours: 1, timeoutHours: 2, onTimeout: 'escalate' },
          { name: 'Cost-centre owner', approvers: [{ kind: 'cost_centre_owner', field: 'cc' }], mode: 'any' },
        ],
        fulfilment: [
          { title: 'Set up the laptop', groupId: ids.itTeam, olaHours: 16 },
          { title: 'Deliver it', groupId: ids.adminTeam, olaHours: 24 },
        ],
      };
      // A formula is data: a script is refused; so is a cost-centre owner read from a text answer.
      await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'Bad', draft: { form: { sections: [{ id: 's', columns: 1, fields: [{ key: 'f', type: 'formula', label: 'F', formula: 'require("fs")' }] }] } } }).expect(400);
      await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'Bad', draft: { ...draft, approval: [{ name: 'CC', approvers: [{ kind: 'cost_centre_owner', field: 'reason' }], mode: 'any' }] } }).expect(400);
      await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'Bad', draft: { ...draft, fulfilment: [{ title: 'X', groupId: randomUUID() }] } }).expect(400);
      const item = (await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'New laptop', categoryId: ids.catLaptop, cost: 85000, deliveryDays: 5, draft }).expect(201)).body;
      expect(item.draft.bodyHtml).not.toContain('script');
      ids.laptop = item.id;
      const pub = (await api('deskAdmin', 'post', `/desk/catalog/admin/items/${item.id}/publish`).send({ version: item.version }).expect(200)).body;
      expect(pub).toMatchObject({ state: 'published', currentVersion: 1 });
      // An item only the OPS department sees.
      const ops = (await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'Forklift badge', audience: { id: 'a', join: 'and', items: [{ id: 'c', field: 'requester.department', operator: 'is', value: ids.deptOPS }] }, draft: { fulfilment: [{ title: 'Print the badge', groupId: ids.itTeam }] } }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/catalog/admin/items/${ops.id}/publish`).send({ version: ops.version }).expect(200);
      ids.ops = ops.id;
    });

    it('requesters see only the items their profile matches; the item page carries the form', async () => {
      const emp = (await api('emp', 'get', '/desk/my/catalog').expect(200)).body;
      expect(emp.items.map((i: { name: string }) => i.name)).toEqual(['New laptop']);
      await api('emp', 'get', `/desk/my/catalog/items/${ids.ops}`).expect(404);
      expect((await api('other', 'get', '/desk/my/catalog').expect(200)).body.items.map((i: { name: string }) => i.name).sort()).toEqual(['Forklift badge', 'New laptop']);
      const page = (await api('emp', 'get', `/desk/my/catalog/items/${ids.laptop}`).expect(200)).body;
      expect(page).toMatchObject({ name: 'New laptop', version: 1, approvals: ['Manager', 'Cost-centre owner'] });
      // Company B sees nothing of company A.
      expect((await api('empB', 'get', '/desk/my/catalog').expect(200)).body.items).toEqual([]);
      await api('empB', 'get', `/desk/my/catalog/items/${ids.laptop}`).expect(404);
    });

    it('live-data pickers answer from the company only', async () => {
      const cc = (await api('emp', 'get', '/desk/my/pick/cost-centres?q=eng').expect(200)).body;
      expect(cc).toEqual([{ id: ids.cc, label: 'Engineering', detail: 'CC-ENG' }]);
      expect((await api('empB', 'get', '/desk/my/pick/cost-centres?q=eng').expect(200)).body).toEqual([]);
      expect((await api('emp', 'get', `/desk/my/pick/people?q=${encodeURIComponent('mgr')}`).expect(200)).body[0]).toMatchObject({ label: `mgr ${run}` });
      await api('emp', 'get', '/desk/my/pick/salaries').expect(400);
    });
  });

  // ------------------------------------------------------------------------------------------ order → approvals → tasks (SD-2.04, SD-2.05)

  describe('ordering and approvals', () => {
    it('checks the answers by form rules before anything is made', async () => {
      const bad = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'dev', cc: ids.cc } }] }).expect(400)).body;
      expect(bad.errors['0']).toEqual({ reason: 'Answer this question.' });
      await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: randomUUID() } }] }).expect(400);
      await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.ops, answers: {} }] }).expect(404);
    });

    it('manager then cost-centre owner; approvers see only the summary; nobody else decides; a reject needs a reason', async () => {
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'dev', reason: 'I build apps', cc: ids.cc, budget_code: 'SECRET-77' } }] }).expect(201)).body;
      ids.order1 = out.requests[0].ticketId;
      const mine = await inbox('mgr');
      expect(mine).toHaveLength(1);
      expect(mine[0].title).toBe(`New laptop for emp ${run}`);
      expect(JSON.stringify(mine[0].summary)).toContain('Engineering');
      expect(JSON.stringify(mine[0].summary)).not.toContain('SECRET-77');
      expect(await inbox('emp')).toEqual([]);
      await decide('emp', mine[0].taskId, 'approve').expect(404);
      await decide('cco', mine[0].taskId, 'approve').expect(404);
      await decide('mgr', mine[0].taskId, 'approve').expect(200);
      await decide('mgr', mine[0].taskId, 'approve').expect(409);
      const cco = await inbox('cco');
      expect(cco).toHaveLength(1);
      await decide('cco', cco[0].taskId, 'reject').expect(400);
      await decide('cco', cco[0].taskId, 'approve').expect(200);
      const req = (await api('emp', 'get', `/desk/my/requests/${ids.order1}`).expect(200)).body;
      expect(req.items[0]).toMatchObject({ stage: 'fulfilment', canCancel: false });
      expect(req.items[0].tracker.map((x: { state: string }) => x.state)).toEqual(['done', 'done', 'current', 'next']);
      // The requester's view leaves the sensitive answer out.
      expect(JSON.stringify(req.items[0].answers)).not.toContain('SECRET-77');
      expect(req.items[0].tasks.map((k: { title: string }) => k.title)).toEqual(['Set up the laptop', 'Deliver it']);
    });

    it('only the team a task is given to completes it; the last task delivers the item and resolves the request', async () => {
      const tasks = await system((tx) => tx.sdTask.findMany({ where: { ticketId: ids.order1 }, orderBy: { sortOrder: 'asc' } }));
      expect(tasks.map((k) => k.groupId)).toEqual([ids.itTeam, ids.adminTeam]);
      expect(tasks[0].dueAt!.getTime() - Date.now()).toBeGreaterThan(15 * 3_600_000);
      // The agent sees the Admin team's task but cannot complete it (US-G-054).
      await api('agent', 'patch', `/desk/tasks/${tasks[1].id}`).send({ version: tasks[1].version, state: 'done' }).expect(403);
      await api('lead', 'patch', `/desk/tasks/${tasks[1].id}`).send({ version: tasks[1].version, state: 'done' }).expect(200);
      await api('agent', 'patch', `/desk/tasks/${tasks[0].id}`).send({ version: tasks[0].version, state: 'done' }).expect(200);
      const req = (await api('emp', 'get', `/desk/my/requests/${ids.order1}`).expect(200)).body;
      expect(req.items[0].stage).toBe('delivered');
      expect(req.systemState).toBe('solved');
    });

    it('orders pin the version they were made from', async () => {
      const item = (await api('deskAdmin', 'get', `/desk/catalog/admin/items/${ids.laptop}`).expect(200)).body;
      const form = { ...LAPTOP_FORM, sections: [{ ...LAPTOP_FORM.sections[0], fields: [...LAPTOP_FORM.sections[0].fields, { key: 'bag', type: 'checkbox', label: 'Add a bag' }] }] };
      const upd = (await api('deskAdmin', 'patch', `/desk/catalog/admin/items/${ids.laptop}`).send({ version: item.version, draft: { ...item.draft, form } }).expect(200)).body;
      await api('deskAdmin', 'post', `/desk/catalog/admin/items/${ids.laptop}/publish`).send({ version: upd.version }).expect(200);
      const items = await system((tx) => tx.sdRequestItem.findMany({ where: { ticketId: ids.order1 } }));
      expect(items[0].itemVersion).toBe(1);
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc, bag: true } }] }).expect(201)).body;
      ids.order2 = out.requests[0].ticketId;
      expect((await system((tx) => tx.sdRequestItem.findFirstOrThrow({ where: { ticketId: ids.order2 } }))).itemVersion).toBe(2);
    });

    it('cancel before fulfilment withdraws the approval; after it starts, cancel is refused', async () => {
      expect((await inbox('mgr')).length).toBe(1);
      await api('other', 'post', `/desk/my/requests/${ids.order2}/cancel`).send({}).expect(404);
      expect((await api('emp', 'post', `/desk/my/requests/${ids.order2}/cancel`).send({ reason: 'Found a spare one' }).expect(200)).body).toEqual({ cancelled: 1 });
      expect(await inbox('mgr')).toEqual([]);
      const req = (await api('emp', 'get', `/desk/my/requests/${ids.order2}`).expect(200)).body;
      expect(req.items[0].stage).toBe('cancelled');
      expect(req.systemState).toBe('closed');
      await api('emp', 'post', `/desk/my/requests/${ids.order1}/cancel`).send({}).expect(409);
    });

    it('review fix: someone who only follows the request cannot cancel it', async () => {
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc } }] }).expect(201)).body;
      const ticketId = out.requests[0].ticketId;
      const otherPerson = (await system((tx) => tx.personRole.findFirstOrThrow({ where: { roleType: 'login', sourceId: users.other } }))).personId;
      await system((tx) => tx.sdTicketWatcher.create({ data: { organizationId: org.A.id, deskId: ids.it, ticketId, personId: otherPerson } }));
      const seen = (await api('other', 'get', `/desk/my/requests/${ticketId}`).expect(200)).body;
      expect(seen.items[0].canCancel).toBe(false);
      await api('other', 'post', `/desk/my/requests/${ticketId}/cancel`).send({}).expect(403);
      await api('emp', 'post', `/desk/my/requests/${ticketId}/cancel`).send({}).expect(200);
    });

    it('a requester never approves their own request; a step may allow it, and then it is logged as self-approval', async () => {
      const mk = async (name: string, selfApproval: 'never' | 'allowed') => {
        const it = (await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name, draft: { approval: [{ name: 'Named', approvers: [{ kind: 'users', userIds: [users.emp] }], mode: 'any', selfApproval }], fulfilment: [] } }).expect(201)).body;
        await api('deskAdmin', 'post', `/desk/catalog/admin/items/${it.id}/publish`).send({ version: it.version }).expect(200);
        return it.id as string;
      };
      const never = await mk('Self never', 'never');
      await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: never, answers: {} }] }).expect(201);
      // emp is taken out of the step; the desk's leads approve instead (fallback).
      expect(await inbox('emp')).toEqual([]);
      const lead = (await inbox('lead')).find((t) => t.title.startsWith('Self never'))!;
      expect(lead).toBeDefined();
      const allowed = await mk('Self allowed', 'allowed');
      await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: allowed, answers: {} }] }).expect(201);
      const own = (await inbox('emp')).find((t) => t.title.startsWith('Self allowed'))!;
      await decide('emp', own.taskId, 'approve').expect(200);
      const action = await system((tx) => tx.wfAction.findFirstOrThrow({ where: { actorUserId: users.emp, action: { in: ['approved', 'self_approved'] } } }));
      expect(action.action).toBe('self_approved');
      expect(await system((tx) => tx.auditLog.count({ where: { action: 'workflow.request.self_approved', actorUserId: users.emp } }))).toBe(1);
    });

    it('reminders, then escalation to the approver\'s manager when time runs out', async () => {
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc } }] }).expect(201)).body;
      ids.order3 = out.requests[0].ticketId;
      const t = (await inbox('mgr')).find((x) => x.title.startsWith('New laptop'))!;
      await engine.tick(new Date(Date.now() + 90 * 60_000));
      expect(await system((tx) => tx.wfAction.count({ where: { taskId: t.taskId, action: 'reminded' } }))).toBe(1);
      await engine.tick(new Date(Date.now() + 3 * 3_600_000));
      // The boss now holds the step too; either answer counts.
      const boss = (await inbox('boss')).find((x) => x.title.startsWith('New laptop'))!;
      expect(boss).toBeDefined();
      await decide('boss', boss.taskId, 'approve').expect(200);
      expect((await inbox('mgr')).find((x) => x.taskId === t.taskId)).toBeUndefined();
      expect((await inbox('cco')).some((x) => x.title.startsWith('New laptop'))).toBe(true);
    });

    it('auto-approve after a timeout only where the item allows it (never on high-risk ad-hoc approvals)', async () => {
      const it = (await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'Mouse', draft: { approval: [{ name: 'Manager', approvers: [{ kind: 'manager' }], mode: 'any', timeoutHours: 1, onTimeout: 'approve' }], fulfilment: [{ title: 'Hand over a mouse', groupId: ids.itTeam }] } }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/catalog/admin/items/${it.id}/publish`).send({ version: it.version }).expect(200);
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: it.id, answers: {} }] }).expect(201)).body;
      await engine.tick(new Date(Date.now() + 2 * 3_600_000));
      const req = (await api('emp', 'get', `/desk/my/requests/${out.requests[0].ticketId}`).expect(200)).body;
      expect(req.items[0].stage).toBe('fulfilment');
      expect(req.items[0].approval.log.map((l: { action: string }) => l.action)).toContain('auto_approved');
    });

    it('founder 9 Oct: an order above "Always needs a person to approve above" never auto-approves; it escalates', async () => {
      expect((await api('deskAdmin', 'get', '/desk/catalog/admin/settings').expect(200)).body).toEqual({ highValueAbove: 50000 });
      await api('agent', 'put', '/desk/catalog/admin/settings').send({ highValueAbove: 20000 }).expect(403);
      await api('deskAdmin', 'put', '/desk/catalog/admin/settings').send({ highValueAbove: -1 }).expect(400);
      await api('deskAdmin', 'put', '/desk/catalog/admin/settings').send({ highValueAbove: 20000 }).expect(200);
      expect(await system((tx) => tx.setting.findFirst({ where: { organizationId: org.A.id, key: 'desk.catalog.high_value_above', scopeType: 'tenant' }, select: { value: true } }))).toEqual({ value: 20000 });
      const it = (await api('deskAdmin', 'post', '/desk/catalog/admin/items').send({ deskId: ids.it, name: 'Monitor', cost: 15000, draft: { approval: [{ name: 'Manager', approvers: [{ kind: 'manager' }], mode: 'any', timeoutHours: 1, onTimeout: 'approve' }], fulfilment: [{ title: 'Hand over a monitor', groupId: ids.itTeam }] } }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/catalog/admin/items/${it.id}/publish`).send({ version: it.version }).expect(200);
      // Two monitors cost ₹30,000, above the ₹20,000 line: high risk.
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: it.id, answers: {}, quantity: 2 }] }).expect(201)).body;
      await engine.tick(new Date(Date.now() + 2 * 3_600_000));
      const req = (await api('emp', 'get', `/desk/my/requests/${out.requests[0].ticketId}`).expect(200)).body;
      expect(req.items[0].stage).toBe('approval');
      const r = await system((tx) => tx.wfRequest.findFirstOrThrow({ where: { title: `Monitor for emp ${run}` }, orderBy: { submittedAt: 'asc' }, select: { id: true, risk: true } }));
      expect(r.risk).toBe('high');
      const log = (await system((tx) => tx.wfAction.findMany({ where: { requestId: r.id } }))).map((a) => a.action);
      expect(log).toContain('escalated');
      expect(log).not.toContain('auto_approved');
      // One monitor (₹15,000) is under the line and still auto-approves as the item says.
      const one = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: it.id, answers: {} }] }).expect(201)).body;
      await engine.tick(new Date(Date.now() + 2 * 3_600_000));
      expect((await api('emp', 'get', `/desk/my/requests/${one.requests[0].ticketId}`).expect(200)).body.items[0].stage).toBe('fulfilment');
    });

    it('founder 9 Oct: no approver for a step, so the leads get it and the HR Admins get a notice (bell and email)', async () => {
      const send = app.get(EmailService).send as jest.Mock;
      send.mockClear();
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.ccNoOwner } }] }).expect(201)).body;
      const item = await system((tx) => tx.sdRequestItem.findFirstOrThrow({ where: { ticketId: out.requests[0].ticketId }, select: { approvalRequestId: true } }));
      const req = await system((tx) => tx.wfRequest.findFirstOrThrow({ where: { id: item.approvalRequestId! } }));
      expect((req.steps as { approverIds: string[] }[])[1].approverIds).toEqual([users.lead]);
      const bell = await system((tx) => tx.userNotification.findMany({ where: { recipientUserId: users.hrAdmin, type: 'workflow.approval.no_approver', entityId: req.id } }));
      expect(bell).toHaveLength(1);
      expect(bell[0].contextText).toContain('Cost-centre owner');
      expect(bell[0].contextText).toMatch(/so the desk's team leads got it\. Check the manager or cost-centre owner/);
      expect(send.mock.calls.some(([m]) => m.to === `hrAdmin@esm-${run}.test`)).toBe(true);
      await api('emp', 'post', `/desk/my/requests/${out.requests[0].ticketId}/cancel`).send({ reason: 'Test done' }).expect(200);
    });

    it('PLT-04 bulk decide checks each task on its own and reports each; team history shows decisions on requests I hold', async () => {
      const order = async () => (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc } }] }).expect(201)).body.requests[0].ticketId as string;
      const tickets = [await order(), await order()];
      const mine = (await api('mgr', 'get', '/workflow/approvals/inbox').expect(200)).body.filter((x: { title: string }) => x.title.startsWith('New laptop')) as { taskId: string; requestId: string }[];
      expect(mine).toHaveLength(2);
      const bulk = (who: Who, body: Record<string, unknown>) => api(who, 'post', '/workflow/approvals/tasks/decide').send(body);
      // Not approving needs a reason; no task is touched.
      await bulk('mgr', { taskIds: mine.map((t) => t.taskId), decision: 'reject' }).expect(400);
      // Someone else's tasks are refused one by one (as "not found"), never decided.
      expect((await bulk('other', { taskIds: [mine[0].taskId], decision: 'approve' }).expect(200)).body).toEqual({ results: [{ taskId: mine[0].taskId, ok: false, message: 'No such approval.' }] });
      const stranger = randomUUID();
      const res = (await bulk('mgr', { taskIds: [mine[0].taskId, stranger, mine[1].taskId, mine[0].taskId], decision: 'approve' }).expect(200)).body;
      expect(res.results).toEqual([
        { taskId: mine[0].taskId, ok: true, requestStatus: 'pending' },
        { taskId: stranger, ok: false, message: 'No such approval.' },
        { taskId: mine[1].taskId, ok: true, requestStatus: 'pending' },
      ]);
      // Decided already: said for each, not silently skipped.
      expect((await bulk('mgr', { taskIds: [mine[0].taskId], decision: 'approve' }).expect(200)).body.results[0]).toEqual({ taskId: mine[0].taskId, ok: false, message: 'This approval is already closed.' });
      await bulk('mgr', { taskIds: [], decision: 'approve' }).expect(400);
      await bulk('mgr', { taskIds: ['not-a-uuid'], decision: 'approve' }).expect(400);
      // The cost-centre owner says no to one; the manager sees that in Team history, with the reason.
      const cco = (await inbox('cco')).filter((x) => mine.some((t) => t.requestId === x.requestId)); // only this test's two orders; earlier tests leave others open
      expect(cco).toHaveLength(2);
      await decide('cco', cco[0].taskId, 'reject', 'Use the spare one').expect(200);
      type H = { requestId: string; decision: string; by: string; byMe: boolean; reason: string | null; requestStatus: string };
      const history = (await api('mgr', 'get', '/workflow/approvals/team-history').expect(200)).body as H[];
      const ours = history.filter((h) => mine.some((t) => t.requestId === h.requestId));
      expect(ours.filter((h) => h.byMe && h.decision === 'approved')).toHaveLength(2);
      expect(ours.find((h) => h.decision === 'rejected')).toMatchObject({ by: `cco ${run}`, byMe: false, reason: 'Use the spare one', requestStatus: 'rejected' });
      // The person who only asked, and someone who held no task, see none of it there.
      expect(((await api('emp', 'get', '/workflow/approvals/team-history').expect(200)).body as H[]).filter((h) => mine.some((t) => t.requestId === h.requestId))).toEqual([]);
      expect(((await api('other', 'get', '/workflow/approvals/team-history').expect(200)).body as H[]).filter((h) => mine.some((t) => t.requestId === h.requestId))).toEqual([]);
      expect((await api('empB', 'get', '/workflow/approvals/team-history').expect(200)).body).toEqual([]);
      for (const t of tickets) await api('emp', 'post', `/desk/my/requests/${t}/cancel`).send({ reason: 'Test done' });
    });

    // Answer 2503: bulk "Do not approve" with one reason every requester sees; the same 100 cap as bulk approve.
    it('PLT-04 bulk do not approve: one shared reason on each request; over 100 or no reason is refused; another approver cannot', async () => {
      const order = async () => (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc } }] }).expect(201)).body.requests[0].ticketId as string;
      const before = new Set((await inbox('mgr')).map((t) => t.taskId));
      const tickets = [await order(), await order()];
      const two = (await inbox('mgr')).filter((x) => !before.has(x.taskId));
      expect(two).toHaveLength(2);
      const bulk = (who: Who, body: Record<string, unknown>) => api(who, 'post', '/workflow/approvals/tasks/decide').send(body);
      await bulk('mgr', { taskIds: two.map((t) => t.taskId), decision: 'reject', reason: '   ' }).expect(400);
      await bulk('mgr', { taskIds: Array.from({ length: 101 }, () => randomUUID()), decision: 'reject', reason: 'Too many' }).expect(400);
      expect((await bulk('other', { taskIds: [two[0].taskId], decision: 'reject', reason: 'Not mine' }).expect(200)).body.results[0]).toMatchObject({ ok: false, message: 'No such approval.' });
      const res = (await bulk('mgr', { taskIds: two.map((t) => t.taskId), decision: 'reject', reason: 'Budget is frozen this quarter' }).expect(200)).body;
      expect(res.results).toEqual(two.map((t) => ({ taskId: t.taskId, ok: true, requestStatus: 'rejected' })));
      for (const t of two) {
        const log = await system((tx) => tx.wfAction.findFirstOrThrow({ where: { requestId: t.requestId, action: 'rejected' } }));
        expect(log.reason).toBe('Budget is frozen this quarter');
      }
      // Already decided: said for each, not decided twice.
      expect((await bulk('mgr', { taskIds: [two[0].taskId], decision: 'reject', reason: 'Again' }).expect(200)).body.results[0]).toMatchObject({ ok: false });
      for (const t of tickets) await api('emp', 'post', `/desk/my/requests/${t}/cancel`).send({ reason: 'Test done' });
    });

    it('delegation: by hand (open tasks move, "on behalf of" is kept) and from leave (to the manager)', async () => {
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc } }] }).expect(201)).body;
      await api('mgr', 'post', '/workflow/delegations').send({ delegateUserId: users.mgr, startsOn: today, endsOn: today }).expect(400);
      await api('mgr', 'post', '/workflow/delegations').send({ delegateUserId: users.other, startsOn: today, endsOn: today }).expect(201);
      const t = (await inbox('other')).find((x) => x.title.startsWith('New laptop'))!;
      expect(t.onBehalfOf).toBe(`mgr ${run}`);
      // Review fix: delegation never chains: what "other" holds for mgr stays with "other" when they delegate too.
      await api('other', 'post', '/workflow/delegations').send({ delegateUserId: users.boss, startsOn: today, endsOn: today }).expect(201);
      expect((await inbox('boss')).some((x) => x.taskId === t.taskId)).toBe(false);
      await decide('other', t.taskId, 'approve').expect(200);
      const log = (await api('emp', 'get', `/desk/my/requests/${out.requests[0].ticketId}`).expect(200)).body.items[0].approval.log;
      expect(log[0]).toMatchObject({ action: 'approved', by: `other ${run}`, onBehalfOf: `mgr ${run}` });
      // The leave seam: with no delegate chosen, the approver's own manager holds their tasks.
      const res = await tenantPrisma.forTenant(ctxA(), (tx) => engine.delegateForLeave(tx, ctxA(), users.cco, today, today));
      expect(res?.moved).toBeGreaterThan(0);
      expect((await inbox('boss')).some((x) => x.onBehalfOf === `cco ${run}`)).toBe(true);
    });

    it('ad-hoc approval on a ticket: all three must approve; the answer lands on the ticket', async () => {
      await api('emp', 'post', `/desk/tickets/${ids.order1}/approvals`).send({ userIds: [users.mgr], question: 'OK?' }).expect(403);
      const r = (await api('agent', 'post', `/desk/tickets/${ids.order1}/approvals`).send({ userIds: [users.mgr, users.other, users.boss], mode: 'all', question: 'Replace the old laptop too?' }).expect(201)).body;
      for (const who of ['mgr', 'other'] as const) {
        const t = (await inbox(who)).find((x) => x.title.includes('Replace the old laptop'))!;
        await decide(who, t.taskId, 'approve').expect(200);
      }
      expect((await system((tx) => tx.wfRequest.findFirstOrThrow({ where: { id: r.requestId } }))).status).toBe('pending');
      const last = (await inbox('boss')).find((x) => x.title.includes('Replace the old laptop'))!;
      await decide('boss', last.taskId, 'approve').expect(200);
      const view = (await api('agent', 'get', `/desk/tickets/${ids.order1}/request`).expect(200)).body;
      expect(view.approvals[0]).toMatchObject({ status: 'approved' });
      expect(await system((tx) => tx.sdTicketEvent.count({ where: { ticketId: ids.order1, kind: 'approval_decided' } }))).toBe(1);
    });

    it('company B cannot reach company A\'s approvals, even with the task id', async () => {
      const out = (await api('emp', 'post', '/desk/my/catalog/checkout').send({ items: [{ itemId: ids.laptop, answers: { model: 'std', cc: ids.cc } }] }).expect(201)).body;
      const t = (await inbox('boss')).concat(await inbox('mgr')).find((x) => x.title.startsWith('New laptop'))!;
      await decide('empB', t.taskId, 'approve').expect(404);
      await api('empB', 'get', `/workflow/approvals/requests/${(await system((tx) => tx.sdRequestItem.findFirstOrThrow({ where: { ticketId: out.requests[0].ticketId } }))).approvalRequestId}`).expect(404);
      const seen = await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.wfTask.count({ where: { id: t.taskId } }));
      expect(seen).toBe(0);
    });
  });

  // ------------------------------------------------------------------------------------------ automation (SD-2.12)

  describe('automation rules', () => {
    it('needs the rule key and the desk admin role; actions are checked against the desk', async () => {
      await api('agent', 'get', `/desk/rules?deskId=${ids.it}`).expect(403);
      await api('adminB', 'get', `/desk/rules?deskId=${ids.it}`).expect(404);
      const bad = { deskId: ids.it, name: 'X', trigger: { type: 'created' }, actions: [{ type: 'assign', groupId: randomUUID() }] };
      await api('deskAdmin', 'post', '/desk/rules').send(bad).expect(400);
      await api('deskAdmin', 'post', '/desk/rules').send({ ...bad, condition: { id: 'g', join: 'and', items: [{ id: 'c', field: 'constructor', operator: 'is', value: 'x' }] }, actions: [{ type: 'add_tag', tag: 'x' }] }).expect(400);
    });

    it('a rule runs on new tickets, changes them and leaves a trace', async () => {
      const rule = (await api('deskAdmin', 'post', '/desk/rules').send({ deskId: ids.it, name: 'Printers', trigger: { type: 'created' }, condition: { id: 'g', join: 'and', items: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'printer' }] }, actions: [{ type: 'add_tag', tag: 'printer' }, { type: 'assign', groupId: ids.adminTeam }] }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version, status: 'active' }).expect(200);
      const t = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, subject: `The printer jams ${run}`, description: 'Paper everywhere.' }).expect(201)).body;
      const runs = await runsOf(rule.id, (r) => r.some((x) => x.outcome === 'matched'));
      expect(runs.find((x) => x.outcome === 'matched')).toMatchObject({ recordId: t.id, trigger: 'created' });
      const ticket = await system((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t.id } }));
      expect(ticket.tags).toContain('printer');
      expect(ticket.groupId).toBe(ids.adminTeam);
      const trace = (await api('deskAdmin', 'get', `/desk/rules/${rule.id}/runs`).expect(200)).body;
      expect(trace.find((x: { ticketId: string }) => x.ticketId === t.id).trace[0]).toMatchObject({ field: 'subject', pass: true });
      // Dry run: which recent tickets it would change, changing nothing.
      const dry = (await api('deskAdmin', 'post', `/desk/rules/${rule.id}/dry-run`).expect(200)).body;
      expect(dry.matched).toBeGreaterThanOrEqual(1);
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version + 1, status: 'paused' }).expect(200);
    });

    it('loop protection: a rule that re-triggers itself stops after one pass', async () => {
      const rule = (await api('deskAdmin', 'post', '/desk/rules').send({ deskId: ids.it, name: 'Ping', trigger: { type: 'updated', fields: ['tags'] }, actions: [{ type: 'add_tag', tag: `again-${Date.now() % 1000}` }, { type: 'set_field', field: 'priority', value: 2 }] }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version, status: 'active' }).expect(200);
      const t = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, subject: `Loop ${run}`, description: 'Loop test.' }).expect(201)).body;
      const tk = await system((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t.id } }));
      await api('agent', 'patch', `/desk/tickets/${t.id}`).send({ version: tk.version, tags: ['first'] }).expect(200);
      // Only this ticket's runs (events of earlier tests may still arrive while the rule is on).
      const runs = (await runsOf(rule.id, (r) => r.some((x) => x.outcome === 'loop_stopped' && x.recordId === t.id))).filter((x) => x.recordId === t.id);
      expect(runs.filter((x) => x.outcome === 'matched')).toHaveLength(1);
      expect(runs.find((x) => x.outcome === 'loop_stopped')).toMatchObject({ depth: 1, error: expect.stringMatching(/already ran in this chain/) });
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version + 1, status: 'retired' }).expect(200);
    });

    it('a rule over its hourly limit pauses itself', async () => {
      const rule = (await api('deskAdmin', 'post', '/desk/rules').send({ deskId: ids.it, name: 'Limited', maxRunsPerHour: 1, trigger: { type: 'created' }, condition: { id: 'g', join: 'and', items: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'limit-me' }] }, actions: [{ type: 'add_tag', tag: 'limited' }] }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version, status: 'active' }).expect(200);
      // ITSM answer 2075: the app's own dispatcher (every 5 s) runs beside this test's dispatch(); two tickets raised
      // together could be handled at the same moment. So wait for the first ticket's run before raising the second.
      const first = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, subject: `limit-me 1 ${run}`, description: 'x' }).expect(201)).body;
      expect((await runsOf(rule.id, (r) => r.some((x) => x.outcome === 'matched' && x.recordId === first.id))).find((x) => x.outcome === 'matched')).toMatchObject({ recordId: first.id });
      const second = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, subject: `limit-me 2 ${run}`, description: 'x' }).expect(201)).body;
      const runs = await runsOf(rule.id, (r) => r.some((x) => x.outcome === 'limit_stopped' && x.recordId === second.id));
      expect(runs.map((x) => x.outcome).filter((o) => o !== 'not_matched')).toEqual(['matched', 'limit_stopped']);
      expect((await system((tx) => tx.rule.findFirstOrThrow({ where: { id: rule.id } }))).status).toBe('paused');
    });

    it('review fix: a rule never takes a sensitive ticket out of its category; dry runs and run lists never show it to a desk admin', async () => {
      const [secret, open] = await system(async (tx) => [
        (await tx.sdCategory.create({ data: { organizationId: org.A.id, deskId: ids.it, name: `Secret ${run}`, sensitive: true } })).id,
        (await tx.sdCategory.findFirstOrThrow({ where: { deskId: ids.it, sensitive: false, name: 'Other' } })).id,
      ]);
      const rule = (await api('deskAdmin', 'post', '/desk/rules').send({ deskId: ids.it, name: 'Declassify', trigger: { type: 'created' }, condition: { id: 'g', join: 'and', items: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'whistle' }] }, actions: [{ type: 'set_field', field: 'category', value: open }] }).expect(201)).body;
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version, status: 'active' }).expect(200);
      const t = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, categoryId: secret, subject: `whistle about my manager ${run}`, description: 'Private.' }).expect(201)).body;
      await runsOf(rule.id, (r) => r.some((x) => x.recordId === t.id && x.outcome === 'matched'));
      const after = await system((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t.id } }));
      expect(after).toMatchObject({ sensitive: true, categoryId: secret });
      // The desk admin (no right to sensitive tickets) learns nothing about it from the rule's screens.
      const runs = (await api('deskAdmin', 'get', `/desk/rules/${rule.id}/runs`).expect(200)).body;
      expect(runs.find((x: { ticketId: string | null; outcome: string }) => x.outcome === 'hidden')).toMatchObject({ ticketId: null, trace: [], actions: [] });
      expect(JSON.stringify(runs)).not.toContain(t.id);
      const dry = (await api('deskAdmin', 'post', `/desk/rules/${rule.id}/dry-run`).expect(200)).body;
      expect(dry.records.map((x: { recordId: string }) => x.recordId)).not.toContain(t.id);
      await api('deskAdmin', 'post', `/desk/rules/${rule.id}/status`).send({ version: rule.version + 1, status: 'retired' }).expect(200);
    });

    it('recipes install as drafts filled in with the desk', async () => {
      const r = (await api('deskAdmin', 'post', '/desk/recipes/urgent_tell_leads/install').send({ deskId: ids.it }).expect(201)).body;
      expect(r).toMatchObject({ status: 'draft', recipeKey: 'urgent_tell_leads' });
      await api('deskAdmin', 'post', '/desk/recipes/nope/install').send({ deskId: ids.it }).expect(404);
    });

    it('webhooks: public https only (the SSRF guard), a fresh second factor, and the integrations key to use one', async () => {
      await api('adminA', 'post', '/desk/automation-webhooks').send({ name: 'Ops', url: 'https://example.com/hook' }).expect(403);
      await markSteppedUp(tenantPrisma, token.adminA);
      for (const url of ['http://example.com/hook', 'https://127.0.0.1/hook', 'https://localhost/hook', 'https://[::1]/hook', 'https://10.0.0.5/x', 'https://user:pw@example.com/x', 'https://169.254.169.254/latest']) {
        await api('adminA', 'post', '/desk/automation-webhooks').send({ name: 'Bad', url }).expect(400);
      }
      await api('deskAdmin', 'get', '/desk/automation-webhooks').expect(403);
      // A desk admin without the integrations key cannot put a webhook into a rule.
      await api('deskAdmin', 'post', '/desk/rules').send({ deskId: ids.it, name: 'Hook', trigger: { type: 'created' }, actions: [{ type: 'webhook', webhookId: randomUUID() }] }).expect(400);
    });
  });

  // Batch F item 33 (answer 2573): a category answered by the requester's manager.
  describe('ask your manager', () => {
    it('routes to the manager; the manager answers and solves; never for confidential categories; with no manager the desk answers', async () => {
      const cat = (await api('deskAdmin', 'post', `/desk/desks/${ids.it}/categories`).send({ name: `Laptop policy ${run}`, answeredBy: 'manager' }).expect(201)).body.id as string;
      await api('agent', 'post', `/desk/desks/${ids.it}/categories`).send({ name: `Nope ${run}`, answeredBy: 'manager' }).expect(403);
      await api('deskAdmin', 'post', `/desk/desks/${ids.it}/categories`).send({ name: `Secret ask ${run}`, sensitive: true, answeredBy: 'manager' }).expect(400);
      await api('deskAdmin', 'post', `/desk/desks/${ids.it}/categories`).send({ name: `Bad ${run}`, answeredBy: 'boss' }).expect(400);
      // The help centre says who answers.
      const desks = (await api('emp', 'get', '/desk/my/desks').expect(200)).body as { id: string; categories: { id: string; answeredBy: string }[] }[];
      expect(desks.find((d) => d.id === ids.it)!.categories.find((c) => c.id === cat)!.answeredBy).toBe('manager');
      const send = app.get(EmailService).send as jest.Mock;
      send.mockClear();
      const t = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, categoryId: cat, subject: `Can I take my laptop home? ${run}`, description: '<p>For the <strong>weekend</strong>, said <span data-type="mention" data-id="x" data-label="Mgr">@Mgr</span>.</p><img src="/api/v1/x"><script>alert(1)</script>' }).expect(201)).body;
      expect(t.answeredBy).toBe('manager');
      // Answer 3328: formatted details; the limit counts the words; a plain-text client is still escaped.
      await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, categoryId: cat, subject: 'Too long', description: `<p>${'a'.repeat(20001)}</p>` }).expect(400);
      // Answer 2596: the manager gets an email with no details (no number, subject or name), only to the manager.
      const toMgr = () => send.mock.calls.map((c) => c[0] as { to: string; subject: string; html: string }).filter((m) => m.to === `mgr@esm-${run}.test`);
      for (let i = 0; i < 50 && !toMgr().length; i++) await new Promise((r) => setTimeout(r, 100));
      expect(toMgr()).toEqual([expect.objectContaining({ subject: 'You have a question from your team in YukthiX' })]);
      expect(toMgr()[0].html).not.toContain(t.number);
      expect(toMgr()[0].html).not.toContain('laptop');
      expect(send.mock.calls.filter((c) => (c[0] as { subject: string }).subject === 'You have a question from your team in YukthiX')).toHaveLength(1);
      expect((await system((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t.id } }))).answerUserId).toBe(users.mgr);
      // Only the manager sees it as a question; another manager, the person and another company get nothing.
      expect(((await api('mgr', 'get', '/desk/my/asked').expect(200)).body as { id: string }[]).map((x) => x.id)).toContain(t.id);
      for (const who of ['boss', 'emp', 'empB'] as const) {
        expect(((await api(who, 'get', '/desk/my/asked').expect(200)).body as { id: string }[]).map((x) => x.id)).not.toContain(t.id);
        await api(who, 'get', `/desk/my/asked/${t.id}`).expect(404);
        await api(who, 'post', `/desk/my/asked/${t.id}/answer`).send({ text: 'Yes' }).expect(404);
      }
      expect((await api('mgr', 'get', `/desk/my/asked/${t.id}`).expect(200)).body).toMatchObject({ number: t.number, done: false, messages: [{ fromMe: false, text: expect.stringContaining('For the weekend, said @Mgr.'), html: expect.stringContaining('For the <strong>weekend</strong>, said @Mgr.') }] });
      expect(JSON.stringify((await api('mgr', 'get', `/desk/my/asked/${t.id}`).expect(200)).body)).not.toMatch(/data-type=\\"mention|<img|script/);
      await api('mgr', 'post', `/desk/my/asked/${t.id}/answer`).send({ text: '<p><strong> </strong></p>' }).expect(400);
      await api('mgr', 'post', `/desk/my/asked/${t.id}/answer`).send({ text: '' }).expect(400);
      await api('mgr', 'post', `/desk/my/asked/${t.id}/answer`).send({ text: '<p>Yes, keep it <strong>locked in the boot</strong>. a < b</p>', solve: true }).expect(200);
      expect((await api('mgr', 'get', `/desk/my/asked/${t.id}`).expect(200)).body.messages[1]).toMatchObject({ fromMe: true, html: '<p>Yes, keep it <strong>locked in the boot</strong>. a &lt; b</p>' });
      const after = await system((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t.id } }));
      expect(after.systemState).toBe('solved');
      expect(after.firstResponseAt).not.toBeNull();
      await api('mgr', 'post', `/desk/my/asked/${t.id}/answer`).send({ text: 'Again' }).expect(409);
      const plain = (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.it, categoryId: cat, subject: `Plain ${run}`, description: 'Line one\n\nIs 2 < 3? & more' }).expect(201)).body;
      expect((await api('mgr', 'get', `/desk/my/asked/${plain.id}`).expect(200)).body.messages[0].html).toBe('<p>Line one</p><p>Is 2 &lt; 3? &amp; more</p>');
      // The person sees the manager's answer as a reply.
      expect(JSON.stringify((await api('emp', 'get', `/desk/my/tickets/${t.id}`).expect(200)).body)).toContain('locked in the boot');
      expect(await system((tx) => tx.auditLog.count({ where: { entityId: t.id, action: { in: ['desk.ticket.routed_to_manager', 'desk.ticket.manager_answered'] } } }))).toBe(2);
      // The boss has no manager: the desk answers.
      const u = (await api('boss', 'post', '/desk/my/tickets').send({ deskId: ids.it, categoryId: cat, subject: `Laptop home ${run}`, description: 'Same.' }).expect(201)).body;
      expect(u.answeredBy).toBe('desk');
      expect((await system((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: u.id } }))).answerUserId).toBeNull();
      // The database refuses a confidential category answered by a manager.
      await expect(system((tx) => tx.sdCategory.create({ data: { organizationId: org.A.id, deskId: ids.it, name: `Db ${run}`, sensitive: true, answeredBy: 'manager' } }))).rejects.toThrow();
    });
  });

  // Batch F GLPI 10 (answer 2574): a desk's set-up out of one company and into another, a dry run first.
  describe('desk set-up export and import', () => {
    type Item = { kind: string; name: string; outcome: string; note: string | null };
    it('exports rules, policies, categories and templates (never tickets); imports by name with a dry run; refuses others', async () => {
      await api('agent', 'get', `/desk/desks/${ids.it}/export`).expect(403);
      await api('adminB', 'get', `/desk/desks/${ids.it}/export`).expect((r) => expect([403, 404]).toContain(r.status));
      const file = (await api('deskAdmin', 'get', `/desk/desks/${ids.it}/export`).expect(200)).body;
      expect(file).toMatchObject({ format: 'yukthix-desk-setup', version: 1 });
      expect(Object.keys(file).sort()).toEqual(['categories', 'desk', 'exportedAt', 'format', 'rules', 'slaPolicies', 'templates', 'version']);
      expect(file.categories.some((c: { name: string; answeredBy: string }) => c.name === `Laptop policy ${run}` && c.answeredBy === 'manager')).toBe(true);
      expect(JSON.stringify(file)).not.toContain(org.A.id);
      // Bad files are refused.
      await api('adminB', 'post', `/desk/desks/${ids.itB}/import`).send({ file: { format: 'other' } }).expect(400);
      await api('adminB', 'post', `/desk/desks/${ids.itB}/import`).send({ file: { ...file, categories: Array.from({ length: 501 }, (_, i) => ({ name: `c${i}` })) } }).expect(400);
      await api('adminB', 'post', `/desk/desks/${ids.it}/import`).send({ file, dryRun: true }).expect((r) => expect([403, 404]).toContain(r.status));
      // Dry run: says what would happen, writes nothing.
      const before = await system((tx) => tx.sdCategory.count({ where: { deskId: ids.itB } }), org.B.id);
      const dry = (await api('adminB', 'post', `/desk/desks/${ids.itB}/import`).send({ file, dryRun: true }).expect(200)).body as { dryRun: boolean; items: Item[] };
      expect(dry.dryRun).toBe(true);
      expect(dry.items.find((x) => x.kind === 'category' && x.name === `Laptop policy ${run}`)!.outcome).toBe('add');
      expect(dry.items.filter((x) => x.outcome === 'skip').length).toBeGreaterThan(0);
      expect(await system((tx) => tx.sdCategory.count({ where: { deskId: ids.itB } }), org.B.id)).toBe(before);
      // Import: added by name; a rule naming the other company's records fails with a reason, the rest go on.
      const done = (await api('adminB', 'post', `/desk/desks/${ids.itB}/import`).send({ file }).expect(200)).body as { items: Item[] };
      expect(done.items.find((x) => x.kind === 'category' && x.name === `Laptop policy ${run}`)!.outcome).toBe('added');
      const cat = await system((tx) => tx.sdCategory.findFirstOrThrow({ where: { deskId: ids.itB, name: `Laptop policy ${run}` } }), org.B.id);
      expect(cat.answeredBy).toBe('manager');
      const rule = done.items.find((x) => x.kind === 'rule' && x.name === 'Declassify');
      if (rule) expect(rule.outcome).toBe('failed');
      expect(await system((tx) => tx.rule.count({ where: { scopeId: ids.itB, status: 'active' } }), org.B.id)).toBe(0);
      // Again: everything is already there.
      const again = (await api('adminB', 'post', `/desk/desks/${ids.itB}/import`).send({ file }).expect(200)).body as { items: Item[] };
      expect(again.items.filter((x) => x.outcome === 'added')).toEqual([]);
      expect(await system((tx) => tx.auditLog.count({ where: { entityId: ids.itB, action: 'desk.setup.imported' } }), org.B.id)).toBe(2);
      expect(await system((tx) => tx.auditLog.count({ where: { entityId: ids.it, action: 'desk.setup.exported' } }))).toBe(1);
    });
  });
});

