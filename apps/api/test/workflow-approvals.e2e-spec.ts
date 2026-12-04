import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { WorkflowRunner } from '../src/workflows/runner.service';

// Workflow runner part 3 (3062, 3071) against the real database (forced RLS, the app role) and Redis, with the app's own
// scheduled jobs running beside the test: approval steps through the 'workflow.<id>' approval policy (the policy editor
// and "Try it", maker != checker, refused when nobody can approve, the approver sees no private values), the decision
// resuming the run exactly once (approved, not approved, expired), waits for an event and their time-outs (the event
// once), switching off withdrawing an open approval; another company and people without the key refused.

jest.setTimeout(300_000);

describe('Workflow runner part 3: approvals and waits for events', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let runner: WorkflowRunner;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'approver' | 'approver2' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type TxOf = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const sys = <T>(fn: (tx: TxOf) => Promise<T>, o = org.A.id) =>
    tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
      return fn(tx);
    });
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

  const workflow = async (name: string, definition: unknown) => {
    const id = (await api('admin', 'post', '/workflows').send({ name, recordType: 'desk.ticket', scopeId: ids.desk }).expect(201)).body.id as string;
    expect((await api('admin', 'put', `/workflows/${id}`).send({ name, definition, version: 1 }).expect(200)).body.problems).toEqual([]);
    await api('admin', 'post', `/workflows/${id}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'post', `/workflows/${id}/status`).send({ status: 'active', version: 3 }).expect(200);
    return id;
  };
  const ticket = async (subject: string) => (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.desk, subject: `${subject} ${run}`, description: 'Workflow approval test.' }).expect(201)).body.id as string;
  const runOf = async (workflowId: string, recordId: string) => sys((tx) => tx.workflowRun.findFirst({ where: { workflowId, recordId } }));
  /** Moves pending moves of company A (as the queue would) until `until` holds. */
  const drive = async (until: () => Promise<boolean>) => {
    for (let i = 0; i < 40; i++) {
      // The app's own workers move the same runs: a crossed transaction is retried, as the queue would.
      await runner.dispatch().catch(() => undefined);
      for (const m of await sys((tx) => tx.workflowMove.findMany({ where: { status: { in: ['pending', 'claimed'] } } }))) await runner.runMove(org.A.id, m.id).catch(() => undefined);
      if (await until()) return;
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  const statusIs = (workflowId: string, recordId: string, status: string) => async () => (await runOf(workflowId, recordId))?.status === status;
  const taskOf = async (who: Who, requestId: string) => sys((tx) => tx.wfTask.findFirst({ where: { requestId, assigneeUserId: users[who], status: 'open' } }));
  const decide = (who: Who, taskId: string, decision: 'approve' | 'reject') => api(who, 'post', `/workflow/approvals/tasks/${taskId}/decide`).send({ decision, ...(decision === 'reject' ? { reason: 'Not this time' } : {}) });

  const APPROVAL = {
    trigger: { type: 'created' },
    start: 'ask',
    steps: [
      { id: 'ask', kind: 'approval', title: 'Lead approves', expiresDays: 2, next: 'yes', rejected: 'no' },
      { id: 'yes', kind: 'action', action: { type: 'add_tag', tag: 'approved' }, next: null },
      { id: 'no', kind: 'action', action: { type: 'add_tag', tag: 'not-approved' }, next: null },
    ],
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
    runner = moduleRef.get(WorkflowRunner);
    planId = (await prisma.plan.create({ data: { name: `wf3-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `WF3 Org ${k}`, slug: `wf3-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [
      ['admin', 'A', 'org_admin'],
      ['emp', 'A', 'panel'],
      ['approver', 'A', 'panel'],
      ['approver2', 'A', 'panel'],
      ['adminB', 'B', 'org_admin'],
    ];
    for (const [who, k, role] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@wf3-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@wf3-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await sys(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'WF3 Foods', shortName: `WF3-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    for (const who of ['emp', 'approver', 'approver2'] as const)
      await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: today, userId: users[who], workEmail: `${who}@wf3-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201);
    ids.desk = (await api('admin', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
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

  it('the policy route: the workflow is in the policy editor, its policy saves and "Try it" shows the route; the key and the company', async () => {
    ids.wf = await workflow('Laptop approvals', APPROVAL);
    const key = `workflow.${ids.wf}`;
    const list = (await api('admin', 'get', '/workflow/policies').expect(200)).body;
    const t = list.types.find((x: { key: string }) => x.key === key);
    expect(t).toMatchObject({ group: 'Workflow approvals', label: 'Laptop approvals', builtIn: expect.stringMatching(/starter route/) });
    await api('emp', 'put', `/workflow/policies/${key}`).send({ version: 0, steps: [{ name: 'Lead', approver: 'users', mode: 'any', userIds: [users.approver] }] }).expect(403);
    await api('admin', 'put', `/workflow/policies/${key}`).send({ version: 0, steps: [{ name: 'Lead', approver: 'users', mode: 'any', userIds: [users.approver, users.emp] }] }).expect(200);
    const tried = (await api('admin', 'post', `/workflow/policies/${key}/try`).send({ values: {} }).expect(200)).body;
    expect(JSON.stringify(tried)).toContain('Lead');
    // Another company: not its workflow.
    await api('adminB', 'put', `/workflow/policies/${key}`).send({ version: 0, steps: [{ name: 'X', approver: 'users', mode: 'any', userIds: [users.adminB] }] }).expect((r) => expect([400, 404]).toContain(r.status));
    expect((await api('adminB', 'get', '/workflow/policies').expect(200)).body.types.find((x: { key: string }) => x.key === key)).toBeUndefined();
    const studio = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body;
    expect(studio.approval).toMatchObject({ policyKey: key, starter: false, words: 'Lead' });
  });

  it('approved: the step asks, the approver sees no private values, maker != checker; the decision resumes the run once', async () => {
    const t = await ticket('Need a laptop');
    await drive(statusIs(ids.wf, t, 'waiting'));
    const r = (await runOf(ids.wf, t))!;
    expect(r.status).toBe('waiting');
    const wait = await sys((tx) => tx.workflowWait.findFirstOrThrow({ where: { runId: r.id } }));
    expect(wait).toMatchObject({ kind: 'approval', status: 'open' });
    expect(Math.round((wait.resumeAt!.getTime() - Date.now()) / 86_400_000)).toBe(2);
    const req = await sys((tx) => tx.wfRequest.findFirstOrThrow({ where: { id: wait.wfRequestId! } }));
    expect(req).toMatchObject({ requestType: `workflow.${ids.wf}`, subjectType: 'workflow_run', subjectId: r.id, status: 'pending', requesterUserId: users.emp });
    expect(req.title).toMatch(/^Lead approves: IT-/);
    expect(JSON.stringify(req.summary)).not.toMatch(/Need a laptop/); // the ticket's number, never its words
    // The person the ticket is about never approves it (maker != checker), even when named in the policy.
    const own = await taskOf('emp', req.id);
    if (own) expect((await decide('emp', own.id, 'approve')).status).toBe(403);
    const task = (await taskOf('approver', req.id))!;
    await api('adminB', 'post', `/workflow/approvals/tasks/${task.id}/decide`).send({ decision: 'approve' }).expect((x) => expect([403, 404]).toContain(x.status));
    await decide('approver', task.id, 'approve').expect(200);
    // The decision resumed the run in its own transaction: the next move is waiting for the queue.
    expect(await sys((tx) => tx.workflowWait.findUniqueOrThrow({ where: { id: wait.id } }))).toMatchObject({ status: 'resumed' });
    await drive(statusIs(ids.wf, t, 'done'));
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t } }))).tags).toEqual(expect.arrayContaining(['approved'])); // other live workflows of this spec may tag it too
    // Exactly once: the same decision again is refused, and the handler run again does nothing.
    expect((await decide('approver', task.id, 'approve')).status).toBeGreaterThanOrEqual(400);
    await sys((tx) => runner.decided(tx, req, 'rejected'));
    expect(await sys((tx) => tx.workflowRunStep.count({ where: { runId: r.id } }))).toBe(2);
    expect(await sys((tx) => tx.workflowMove.count({ where: { runId: r.id, stepId: 'no' } }))).toBe(0);
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.approval_decided' } }))).toBe(1);
    // The approver's decision is audited once (the engine also audits the request's outcome, with no actor).
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: req.id, action: 'workflow.request.approved', actorUserId: users.approver } }))).toBe(1);
    const detail = (await api('admin', 'get', `/rules/runs/${r.id}`).expect(200)).body;
    expect(detail.steps.map((s: { result: string }) => s.result)).toEqual(['Approved', 'Tag "approved" added']);
  });

  it('not approved takes the rejected step; expired is withdrawn and takes it too; a late decision is refused', async () => {
    const t = await ticket('Want a monitor');
    await drive(statusIs(ids.wf, t, 'waiting'));
    const w1 = await sys(async (tx) => tx.workflowWait.findFirstOrThrow({ where: { runId: (await runOf(ids.wf, t))!.id } }));
    await decide('approver', (await taskOf('approver', w1.wfRequestId!))!.id, 'reject').expect(200);
    await drive(statusIs(ids.wf, t, 'done'));
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t } }))).tags).toEqual(expect.arrayContaining(['not-approved']));
    // Expiry: nobody decides within 2 days.
    const t2 = await ticket('Want a keyboard');
    await drive(statusIs(ids.wf, t2, 'waiting'));
    const r2 = (await runOf(ids.wf, t2))!;
    const w2 = await sys((tx) => tx.workflowWait.findFirstOrThrow({ where: { runId: r2.id } }));
    const task2 = (await taskOf('approver', w2.wfRequestId!))!;
    await runner.timers(new Date(Date.now() + 86_400_000)); // a day: not yet
    expect((await sys((tx) => tx.workflowWait.findUniqueOrThrow({ where: { id: w2.id } }))).status).toBe('open');
    expect(await runner.timers(new Date(Date.now() + 3 * 86_400_000))).toBeGreaterThanOrEqual(1);
    expect(await sys((tx) => tx.workflowWait.findUniqueOrThrow({ where: { id: w2.id } }))).toMatchObject({ status: 'timed_out' });
    expect(await sys((tx) => tx.wfRequest.findUniqueOrThrow({ where: { id: w2.wfRequestId! } }))).toMatchObject({ status: 'withdrawn' });
    expect((await decide('approver', task2.id, 'approve')).status).toBeGreaterThanOrEqual(400);
    await drive(statusIs(ids.wf, t2, 'done'));
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t2 } }))).tags).toEqual(expect.arrayContaining(['not-approved']));
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.approval_expired' } }))).toBe(1);
  });

  it('an approval step nobody can approve is refused: the run fails with the reason', async () => {
    // No saved policy: the starter route (the reporting manager, then HR); the person has neither.
    ids.wfNone = await workflow('Nobody approves', { ...APPROVAL, steps: APPROVAL.steps.map((s) => (s.id === 'ask' ? { ...s, expiresDays: null } : s)) });
    const t = await ticket('Nobody can approve');
    await drive(async () => ['failed', 'done'].includes((await runOf(ids.wfNone, t))?.status ?? ''));
    const r = (await runOf(ids.wfNone, t))!;
    expect(r).toMatchObject({ status: 'failed', error: expect.stringMatching(/No one can approve/) });
    expect(await sys((tx) => tx.wfRequest.count({ where: { subjectId: r.id } }))).toBe(0);
  });

  it('waits for an event: the first matching event resumes the run once; no event in time takes the time-out step', async () => {
    ids.wfEvent = await workflow('Wait for an owner', {
      trigger: { type: 'created' },
      start: 'owner',
      steps: [
        { id: 'owner', kind: 'wait_for', event: 'assigned', within: 4, next: 'got', timeout: 'none' },
        { id: 'got', kind: 'action', action: { type: 'add_tag', tag: 'owned' }, next: null },
        { id: 'none', kind: 'action', action: { type: 'add_tag', tag: 'no-owner' }, next: null },
      ],
    });
    const t = await ticket('Who takes it');
    await drive(statusIs(ids.wfEvent, t, 'waiting'));
    const r = (await runOf(ids.wfEvent, t))!;
    expect(await sys((tx) => tx.workflowWait.findFirstOrThrow({ where: { runId: r.id } }))).toMatchObject({ kind: 'event', eventKey: `desk.ticket:${t}:assigned`, status: 'open' });
    // Another record's event, and another trigger on this record, resume nothing.
    const other = await ticket('Someone else');
    expect(await runner.eventArrived(org.A.id, `desk.ticket:${other}:assigned`)).toBe(0);
    expect(await runner.eventArrived(org.A.id, `desk.ticket:${t}:updated`)).toBe(0);
    // The ticket is assigned (its event through the outbox); the same event twice resumes once.
    await sys((tx) => tx.eventOutbox.create({ data: { organizationId: org.A.id, eventType: 'helpdesk.ticket.assigned', payload: { ticketId: t } } }));
    await drive(statusIs(ids.wfEvent, t, 'done'));
    expect(await runner.eventArrived(org.A.id, `desk.ticket:${t}:assigned`)).toBe(0);
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t } }))).tags).toEqual(expect.arrayContaining(['owned']));
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t } }))).tags).not.toContain('no-owner');
    // No event within 4 hours: the time-out step.
    await drive(statusIs(ids.wfEvent, other, 'waiting'));
    expect(await runner.timers(new Date(Date.now() + 5 * 3_600_000))).toBeGreaterThanOrEqual(1);
    await drive(statusIs(ids.wfEvent, other, 'done'));
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: other } }))).tags).toEqual(expect.arrayContaining(['no-owner']));
    expect(await sys(async (tx) => tx.workflowRunStep.findFirstOrThrow({ where: { runId: (await runOf(ids.wfEvent, other))!.id, stepId: 'owner' } }))).toMatchObject({ status: 'done', result: 'Timed out' });
  });

  it('switching off withdraws the open approval; another company sees none of it', async () => {
    const t = await ticket('Switch off while asking');
    await drive(statusIs(ids.wf, t, 'waiting'));
    const r = (await runOf(ids.wf, t))!;
    const w = await sys((tx) => tx.workflowWait.findFirstOrThrow({ where: { runId: r.id } }));
    const v = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body.version;
    await api('admin', 'post', `/workflows/${ids.wf}/status`).send({ status: 'off', version: v }).expect(200);
    expect(await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r.id } }))).toMatchObject({ status: 'cancelled' });
    expect(await sys((tx) => tx.wfRequest.findUniqueOrThrow({ where: { id: w.wfRequestId! } }))).toMatchObject({ status: 'withdrawn' });
    expect(await sys((tx) => tx.wfTask.count({ where: { requestId: w.wfRequestId!, status: 'open' } }))).toBe(0);
    expect(await sys((tx) => tx.wfRequest.count({ where: { requestType: { startsWith: 'workflow.' } } }), org.B.id)).toBe(0);
    expect(await sys((tx) => tx.workflowWait.count(), org.B.id)).toBe(0);
    expect((await api('adminB', 'get', '/workflow/approvals/inbox').expect(200)).body).toEqual([]);
  });
});
