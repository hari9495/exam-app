import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { AiApiKeyResolverService, AiNotConfiguredError, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// Workflow runner part 5 (PLT-62; workflow-runner-design.md §8) against the real database (forced RLS, the app role).
// No real AI: a fake provider behind the real AiApiKeyResolverService seam, so the real AiInvocationService (the
// company's credit limit, the spend recorded) runs. The assistant drafts a workflow from the admin's words; its answer
// goes through the same strict parseWorkflow as Publish; a valid one is saved as a DRAFT only (never published or
// switched on); the prompt carries the record type's schema and the words, never records or people; every request is
// audited with the credits used; no credits, another company and no permission are refused.

jest.setTimeout(300_000);

describe('Workflow runner part 5: AI build', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'approver' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const fake: { configured: boolean; prompts: string[]; answer: () => unknown } = { configured: true, prompts: [], answer: () => ({}) };
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type TxOf = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inA = <T>(fn: (tx: TxOf) => Promise<T>, o = org.A.id) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const group = (items: Record<string, unknown>[]) => ({ id: 'all', join: 'and', items });
  const VALID = {
    trigger: { type: 'created' },
    start: 'urgent',
    steps: [
      { id: 'urgent', kind: 'condition', title: 'Priority is 1', when: group([{ id: 'c1', field: 'priority', operator: 'is', value: 1 }]), then: 'tell', else: null },
      { id: 'tell', kind: 'action', title: 'Tell the leads', action: { type: 'notify', to: 'leads', message: 'An urgent ticket came in.' }, next: 'tag' },
      { id: 'tag', kind: 'action', title: 'Tag it', action: { type: 'add_tag', tag: 'urgent' }, next: null },
    ],
  };
  const answer = (definition: unknown, name = 'Urgent tickets: tell the leads') => () => ({ name, explanation: 'When an urgent ticket comes in, the desk leads hear and it is tagged.', definition });
  const draft = (who: Who, description: string, extra: Record<string, unknown> = {}) => api(who, 'post', '/workflows/ai-draft').send({ recordType: 'desk.ticket', scopeId: ids.desk, description, ...extra });
  const credits = () => inA((tx) => tx.aiCreditUsage.count({ where: { organizationId: org.A.id, source: 'workflow_ai_build' } }));
  const audits = (action: string) => inA((tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action }, orderBy: { createdAt: 'asc' } }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .overrideProvider(AiApiKeyResolverService)
      .useValue({
        resolve: async () => {
          if (!fake.configured) throw new AiNotConfiguredError('no key');
          return { ping: async () => undefined, generateStructured: async (r: { prompt: string }) => (fake.prompts.push(r.prompt), fake.answer()) };
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `wf5-plan-${run}`, candidateLimit: 1, aiCreditLimit: 100, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `WF5 Org ${k}`, slug: `wf5-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [
      ['admin', 'A', 'org_admin'],
      ['emp', 'A', 'panel'],
      ['approver', 'A', 'panel'],
      ['adminB', 'B', 'org_admin'],
    ];
    for (const [who, k, role] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@wf5-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@wf5-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'WF5 Foods', shortName: `WF5-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'Meenakshi', familyName: `Sundaram${run}`, joinedOn: today, userId: users.emp, workEmail: `emp@wf5-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201);
    ids.desk = (await api('admin', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
    // A private record of the company: its words must never reach the AI.
    await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.desk, subject: `Salary slip wrong ${run}`, description: 'My net pay is short by 4,200.' }).expect(201);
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

  it('a valid draft is saved as a draft only, from the schema and the words (no records), metered and audited', async () => {
    fake.answer = answer(VALID);
    const words = 'When an urgent ticket is raised, tell the desk leads and tag it urgent.';
    const out = (await draft('admin', words).expect(201)).body as { id: string; name: string; explanation: string; steps: number; credits: number };
    expect(out).toMatchObject({ name: 'Urgent tickets: tell the leads', steps: 3, credits: 1 });
    // Never published or switched on: a draft with no version, nothing running.
    const w = (await api('admin', 'get', `/workflows/${out.id}`).expect(200)).body;
    expect(w).toMatchObject({ status: 'draft', publishedVersion: null, problems: [] });
    expect(w.definition.steps.map((s: { id: string }) => s.id)).toEqual(['urgent', 'tell', 'tag']);
    expect(await inA((tx) => tx.workflowVersion.count({ where: { workflowId: out.id } }))).toBe(0);
    // The prompt: the record type's triggers and fields and the words as data; no ticket, person or email.
    const prompt = fake.prompts.at(-1)!;
    expect(prompt).toContain('A ticket is raised');
    expect(prompt).toContain('"key":"priority"');
    expect(prompt).toContain(`<<<DESCRIPTION\n${words}\nDESCRIPTION>>>`);
    for (const secret of [`Salary slip wrong ${run}`, 'net pay', 'Meenakshi', `@wf5-${run}.test`]) expect(prompt).not.toContain(secret);
    // Metered against the company's AI credits, and audited (who, the credits; never the words).
    expect(await credits()).toBe(1);
    const a = await audits('workflow.ai_drafted');
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ actorUserId: users.admin, entityId: out.id });
    expect(JSON.parse(a[0].metadataJson ?? '{}')).toMatchObject({ credits: 1, published: false, steps: 3 });
    expect(a[0].metadataJson).not.toContain('urgent ticket is raised');
    // The same name again: a second draft gets its own name.
    expect((await draft('admin', words).expect(201)).body.name).toBe('Urgent tickets: tell the leads (2)');
    // The person publishes it themselves (the usual checks), not the assistant.
    await api('admin', 'post', `/workflows/${out.id}/publish`).send({ version: w.version }).expect(200);
    ids.drafted = out.id;
  });

  it('negative: a draft that breaks a limit, a script step, a loop or another record type is refused with the reason; credits still counted, nothing saved', async () => {
    const before = await inA((tx) => tx.workflow.count({ where: { organizationId: org.A.id } }));
    const used = await credits();
    const many = { trigger: { type: 'created' }, start: 's0', steps: Array.from({ length: 26 }, (_, i) => ({ id: `s${i}`, kind: 'action', title: `Tag ${i}`, action: { type: 'add_tag', tag: `t${i}` }, next: i < 25 ? `s${i + 1}` : null })) };
    const cases: [unknown, RegExp][] = [
      [many, /up to 25 steps/],
      [{ trigger: { type: 'created' }, start: 'run', steps: [{ id: 'run', kind: 'script', title: 'Run code', code: 'process.exit(1)', next: null }] }, /no script step/],
      [{ ...VALID, steps: [VALID.steps[0], { ...VALID.steps[1], next: 'urgent' }] }, /cannot loop/],
      [{ ...VALID, trigger: { type: 'leave_applied' } }, /starts the workflow/],
    ];
    for (const [def, why] of cases) {
      fake.answer = answer(def, 'A refused draft');
      const res = await draft('admin', 'A workflow the assistant gets wrong on purpose.').expect(400);
      expect(res.body.message).toMatch(/^The assistant's draft was refused: /);
      expect(res.body.message).toMatch(why);
    }
    // Not a workflow at all (untrusted output): refused, never evaluated.
    fake.answer = () => ({ name: 'x', explanation: 'y', definition: 'eval("1")' });
    expect((await draft('admin', 'Something odd from the assistant.').expect(400)).body.message).toMatch(/did not send a workflow/);
    expect(await inA((tx) => tx.workflow.count({ where: { organizationId: org.A.id } }))).toBe(before);
    expect(await credits()).toBe(used + cases.length + 1); // the AI was asked each time
    const refused = await audits('workflow.ai_draft_refused');
    expect(refused).toHaveLength(cases.length + 1);
    expect(JSON.parse(refused[0].metadataJson ?? '{}')).toMatchObject({ credits: 1, reason: expect.stringMatching(/up to 25 steps/) });
  });

  it('negative: personal data in the words, AI off or not set up, and no credits left are refused before the AI is asked', async () => {
    const asked = fake.prompts.length;
    const used = await credits();
    fake.answer = answer(VALID);
    await draft('admin', 'Tell ravi@example.com when a ticket is raised.').expect(400);
    await draft('admin', 'Call 98450 12345 when a ticket is raised please.').expect(400);
    expect((await draft('admin', `When Meenakshi Sundaram${run} raises a ticket, tag it.`).expect(400)).body.message).toMatch(/names out/);
    await draft('admin', 'Too short').expect(400);
    // The company switched it off.
    await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'workflow.ai_build', value: 'off' } }));
    expect((await draft('admin', 'When a ticket is raised, tag it as new.').expect(409)).body.message).toMatch(/switched off/);
    await inA((tx) => tx.setting.deleteMany({ where: { organizationId: org.A.id, key: 'workflow.ai_build' } }));
    // No AI set up.
    fake.configured = false;
    expect((await draft('admin', 'When a ticket is raised, tag it as new.').expect(400)).body.message).toMatch(/AI is not configured/);
    fake.configured = true;
    expect(fake.prompts.length).toBe(asked);
    // No credits left this month: refused (402), nothing spent, audited.
    await prisma.plan.update({ where: { id: planId }, data: { aiCreditLimit: used } });
    expect((await draft('admin', 'When a ticket is raised, tag it as new.').expect(402)).body).toMatchObject({ error: 'quota_exceeded', dimension: 'ai_credits' });
    await prisma.plan.update({ where: { id: planId }, data: { aiCreditLimit: 100 } });
    expect(fake.prompts.length).toBe(asked);
    expect(await credits()).toBe(used);
    const failed = await audits('workflow.ai_draft_failed');
    expect(failed.map((x) => JSON.parse(x.metadataJson ?? '{}').outcome)).toEqual(expect.arrayContaining(['refused 400', 'refused 402']));
    expect(failed.every((x) => x.actorUserId === users.admin)).toBe(true);
  });

  it('negative: another company and people without the settings key are refused', async () => {
    const asked = fake.prompts.length;
    fake.answer = answer(VALID);
    await draft('emp', 'When a ticket is raised, tag it as new.').expect(403);
    await draft('approver', 'When a ticket is raised, tag it as new.').expect(403);
    // Another company cannot draft for A's desk, and does not see A's drafts.
    expect((await draft('adminB', 'When a ticket is raised, tag it as new.').expect(400)).body.message).toMatch(/Choose which/);
    expect(fake.prompts.length).toBe(asked);
    await api('adminB', 'get', `/workflows/${ids.drafted}`).expect(404);
    expect((await api('adminB', 'get', '/workflows').expect(200)).body.workflows).toEqual([]);
    expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.aiCreditUsage.count({ where: { source: 'workflow_ai_build' } }))).toBe(0);
    expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.auditLog.count({ where: { action: { startsWith: 'workflow.ai_' } } }))).toBe(0);
  });
});
