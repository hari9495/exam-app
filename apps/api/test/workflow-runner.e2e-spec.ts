import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { AutomationService } from '../src/rules-engine/automation.service';
import { WorkflowRunner } from '../src/workflows/runner.service';

// Workflow runner part 2 (3062, 3071) against the real database (forced RLS, the app role) and Redis, with the app's own
// scheduled jobs running beside the test: runs start from business events (the runner's own outbox marker), move one
// step at a time through the ledger, keep a trace, act through the module's actions (audited), wait and resume, stop at
// the limits, fail with the reason; a move delivered twice or by two workers runs once; switch on, pause, switch off;
// the run log; the dry run changes nothing; retention; another company and people without the key are refused.

jest.setTimeout(300_000);

describe('Workflow runner part 2: runs', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let runner: WorkflowRunner;
  let engine: AutomationService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'adminB';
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
  const group = (items: Record<string, unknown>[]) => ({ id: 'all', join: 'and', items });
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

  /** A published, switched-on workflow on the IT desk. */
  const workflow = async (name: string, definition: unknown, on = true) => {
    const id = (await api('admin', 'post', '/workflows').send({ name, recordType: 'desk.ticket', scopeId: ids.desk }).expect(201)).body.id as string;
    const saved = (await api('admin', 'put', `/workflows/${id}`).send({ name, definition, version: 1 }).expect(200)).body;
    expect(saved.problems).toEqual([]);
    await api('admin', 'post', `/workflows/${id}/publish`).send({ version: 2 }).expect(200);
    if (on) await api('admin', 'post', `/workflows/${id}/status`).send({ status: 'active', version: 3 }).expect(200);
    return id;
  };
  const ticket = async (subject: string) => (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.desk, subject: `${subject} ${run}`, description: 'Workflow test.' }).expect(201)).body.id as string;
  const runsOf = (workflowId: string) => sys((tx) => tx.workflowRun.findMany({ where: { workflowId }, orderBy: { startedAt: 'asc' } }));
  /** Moves every pending or claimed move of company A (as the queue would), until none is left or the run settles. */
  const drive = async (until: () => Promise<boolean>) => {
    for (let i = 0; i < 40; i++) {
      await runner.dispatch();
      const moves = await sys((tx) => tx.workflowMove.findMany({ where: { status: { in: ['pending', 'claimed'] } } }));
      for (const m of moves) await runner.runMove(org.A.id, m.id);
      if (await until()) return;
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  const settled = (workflowId: string, n = 1) => async () => (await runsOf(workflowId)).filter((r) => ['done', 'failed', 'stopped', 'cancelled', 'waiting'].includes(r.status)).length >= n;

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
    engine = moduleRef.get(AutomationService);
    planId = (await prisma.plan.create({ data: { name: `wf2-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `WF2 Org ${k}`, slug: `wf2-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [
      ['admin', 'A', 'org_admin'],
      ['emp', 'A', 'panel'],
      ['adminB', 'B', 'org_admin'],
    ];
    for (const [who, k, role] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@wf2-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@wf2-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await sys(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'WF2 Foods', shortName: `WF2-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'Emp', familyName: run, joinedOn: today, userId: users.emp, workEmail: `emp@wf2-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201);
    ids.desk = (await api('admin', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
    ids.deskB = (await api('adminB', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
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

  it('switching on: only a published workflow, never with steps the runner does not run; the key and the company', async () => {
    const draft = (await api('admin', 'post', '/workflows').send({ name: 'Never published', recordType: 'desk.ticket', scopeId: ids.desk }).expect(201)).body.id;
    expect((await api('admin', 'post', `/workflows/${draft}/status`).send({ status: 'active', version: 1 }).expect(409)).body.message).toMatch(/Publish a version first/);
    const appr = await workflow('With an approval', { trigger: { type: 'created' }, start: 'ok', steps: [{ id: 'ok', kind: 'approval', title: 'Lead approves', next: 'tag', rejected: null }, { id: 'tag', kind: 'action', action: { type: 'add_tag', tag: 'ok' }, next: null }] }, false);
    await api('admin', 'post', `/workflows/${appr}/status`).send({ status: 'paused', version: 3 }).expect(409); // only an "on" workflow pauses
    await api('emp', 'post', `/workflows/${appr}/status`).send({ status: 'active', version: 3 }).expect(403);
    await api('adminB', 'post', `/workflows/${appr}/status`).send({ status: 'active', version: 3 }).expect(404);
    // Part 3: approval steps run now, so it switches on; it is switched off again so it starts nothing in later tests.
    await api('admin', 'post', `/workflows/${appr}/status`).send({ status: 'active', version: 3 }).expect(200);
    await api('admin', 'post', `/workflows/${appr}/status`).send({ status: 'off', version: 4 }).expect(200);
    await api('emp', 'post', `/workflows/${appr}/dry-run`).expect(403);
    await api('adminB', 'post', `/workflows/${appr}/dry-run`).expect(404);
    await api('admin', 'post', `/workflows/${appr}/status`).send({ status: 'sideways', version: 3 }).expect(400);
  });

  it('a run starts from the event, moves step by step, acts through the module (audited) and keeps a trace', async () => {
    ids.wf = await workflow('Printer tickets', {
      trigger: { type: 'created' },
      start: 'is_printer',
      steps: [
        { id: 'is_printer', kind: 'condition', title: 'About printers', when: group([{ id: 'c1', field: 'subject', operator: 'contains', value: 'printer' }]), then: 'urgent', else: null },
        { id: 'urgent', kind: 'action', title: 'Priority 2', action: { type: 'set_field', field: 'priority', value: 2 }, next: 'tag' },
        { id: 'tag', kind: 'action', title: 'Tag it', action: { type: 'add_tag', tag: 'printer' }, next: null },
      ],
    });
    ids.t1 = await ticket('The printer jams');
    ids.t2 = await ticket('Mouse broken');
    await drive(settled(ids.wf, 2));
    const runs = await runsOf(ids.wf);
    const r1 = runs.find((r) => r.recordId === ids.t1)!;
    const r2 = runs.find((r) => r.recordId === ids.t2)!;
    expect(r1).toMatchObject({ status: 'done', trigger: 'created', version: 1, moves: 3 });
    expect(r2).toMatchObject({ status: 'done', moves: 1 }); // the condition said No: the run ends
    const t = await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: ids.t1 } }));
    expect(t.priority).toBe(2);
    expect(t.tags).toContain('printer');
    const steps = await sys((tx) => tx.workflowRunStep.findMany({ where: { runId: r1.id }, orderBy: { startedAt: 'asc' } }));
    expect(steps.map((s) => [s.stepId, s.status, s.result])).toEqual([
      ['is_printer', 'done', 'Yes'],
      ['urgent', 'done', 'priority set'],
      ['tag', 'done', 'Tag "printer" added'],
    ]);
    expect(steps[0].trace).toEqual([expect.objectContaining({ field: 'subject', pass: true })]);
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.step_done' } }))).toBe(2);
    // The run log and the run.
    const log = (await api('admin', 'get', '/rules/runs').expect(200)).body;
    const row = log.runs.find((x: { id: string }) => x.id === r1.id);
    expect(row).toMatchObject({ workflow: 'Printer tickets', version: 'v1', status: 'Done', trigger: 'created' });
    const detail = (await api('admin', 'get', `/rules/runs/${r1.id}`).expect(200)).body;
    expect(detail.steps.map((s: { type: string }) => s.type)).toEqual(['About printers', 'Priority 2', 'Tag it']);
    expect(detail.retry).toBe(false);
    expect(detail.why.length).toBeGreaterThan(0);
    await api('adminB', 'get', `/rules/runs/${r1.id}`).expect(404);
    expect((await api('adminB', 'get', '/rules/runs').expect(200)).body.runs.find((x: { id: string }) => x.id === r1.id)).toBeUndefined();
    // One open run per workflow and record: the same event again starts nothing new.
    const h = engine.handler('desk.ticket');
    expect(await runner.startFor(org.A.id, h, ids.t1, 'created', [], { id: randomUUID(), depth: 3, fired: [] }, null)).toBe(0); // chain too deep
    expect(await runner.startFor(org.A.id, h, ids.t1, 'created', [], { id: randomUUID(), depth: 0, fired: [`wf:${ids.wf}`] }, null)).toBe(0); // already ran in this chain
  });

  it('exactly once: a move delivered twice, or taken by two workers at once, runs its step once', async () => {
    const t = await ticket('Printer toner');
    let move = null as null | { id: string; runId: string };
    for (let i = 0; i < 40 && !move; i++) {
      await runner.dispatch();
      const r = (await runsOf(ids.wf)).find((x) => x.recordId === t);
      if (r) move = await sys((tx) => tx.workflowMove.findFirst({ where: { runId: r.id, stepId: 'is_printer' } }));
      if (!move) await new Promise((res) => setTimeout(res, 300));
    }
    expect(move).not.toBeNull();
    await Promise.all([runner.runMove(org.A.id, move!.id), runner.runMove(org.A.id, move!.id), runner.runMove(org.A.id, move!.id)]);
    await runner.runMove(org.A.id, move!.id);
    expect(await sys((tx) => tx.workflowRunStep.count({ where: { runId: move!.runId, stepId: 'is_printer' } }))).toBe(1);
    // The next move was written once, and runs once whoever takes it.
    const next = await sys((tx) => tx.workflowMove.findMany({ where: { runId: move!.runId, stepId: 'urgent' } }));
    expect(next).toHaveLength(1);
    await Promise.all([runner.runMove(org.A.id, next[0].id), runner.runMove(org.A.id, next[0].id)]);
    await drive(async () => (await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: move!.runId } }))).status === 'done');
    expect(await sys((tx) => tx.workflowRunStep.count({ where: { runId: move!.runId } }))).toBe(3);
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.step_done', metadataJson: { contains: move!.runId } } }))).toBe(2);
    // Company B cannot take company A's move.
    await runner.runMove(org.B.id, next[0].id);
    expect(await sys((tx) => tx.workflowMove.count({ where: { organizationId: org.B.id } }), org.B.id)).toBe(0);
  });

  it('wait and resume: a wait parks the run; the timer sweep resumes it at the next step', async () => {
    ids.wfWait = await workflow('Remind later', {
      trigger: { type: 'created' },
      start: 'first',
      steps: [
        { id: 'first', kind: 'action', action: { type: 'add_tag', tag: 'seen' }, next: 'later' },
        { id: 'later', kind: 'wait', title: 'Wait 4 hours', for: { hours: 4 }, next: 'second' },
        { id: 'second', kind: 'action', action: { type: 'add_tag', tag: 'reminded' }, next: null },
      ],
    });
    const t = await ticket('Remind me');
    await drive(async () => (await runsOf(ids.wfWait)).some((r) => r.recordId === t && r.status === 'waiting'));
    const r = (await runsOf(ids.wfWait)).find((x) => x.recordId === t)!;
    expect(r.status).toBe('waiting');
    const wait = await sys((tx) => tx.workflowWait.findFirstOrThrow({ where: { runId: r.id } }));
    expect(wait).toMatchObject({ kind: 'timer', status: 'open' });
    expect(Math.round((wait.resumeAt!.getTime() - Date.now()) / 3_600_000)).toBe(4);
    await runner.timers(new Date(Date.now() - 60_000)); // not due yet
    expect((await sys((tx) => tx.workflowWait.findUniqueOrThrow({ where: { id: wait.id } }))).status).toBe('open');
    expect(await runner.timers(new Date(Date.now() + 5 * 3_600_000))).toBeGreaterThanOrEqual(1);
    expect(await runner.timers(new Date(Date.now() + 5 * 3_600_000))).toBe(0); // once
    await drive(async () => (await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r.id } }))).status === 'done');
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t } }))).tags).toEqual(expect.arrayContaining(['seen', 'reminded']));
    expect((await api('admin', 'get', '/rules/runs?status=Waiting').expect(200)).body.runs.find((x: { id: string }) => x.id === r.id)).toBeUndefined();
  });

  it('limits at run time: 50 moves and the deadline stop a run with the reason; the owners are told', async () => {
    const t = await ticket('Printer limits');
    let r = null as null | { id: string };
    for (let i = 0; i < 40 && !r; i++) {
      await runner.dispatch();
      r = (await runsOf(ids.wf)).find((x) => x.recordId === t) ?? null;
      if (!r) await new Promise((res) => setTimeout(res, 300));
    }
    await sys((tx) => tx.workflowRun.update({ where: { id: r!.id }, data: { moves: 50 } }));
    const m = await sys((tx) => tx.workflowMove.findFirstOrThrow({ where: { runId: r!.id } }));
    await runner.runMove(org.A.id, m.id);
    expect(await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r!.id } }))).toMatchObject({ status: 'stopped', error: expect.stringMatching(/50 moves/) });
    expect((await sys((tx) => tx.sdTicket.findFirstOrThrow({ where: { id: t } }))).tags).not.toContain('printer');
    // The deadline.
    const t2 = await ticket('Printer deadline');
    let r2 = null as null | { id: string };
    for (let i = 0; i < 40 && !r2; i++) {
      await runner.dispatch();
      r2 = (await runsOf(ids.wf)).find((x) => x.recordId === t2) ?? null;
      if (!r2) await new Promise((res) => setTimeout(res, 300));
    }
    await sys((tx) => tx.workflowRun.update({ where: { id: r2!.id }, data: { deadlineAt: new Date(Date.now() - 1000) } }));
    const m2 = await sys((tx) => tx.workflowMove.findFirstOrThrow({ where: { runId: r2!.id } }));
    await runner.runMove(org.A.id, m2.id);
    expect(await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r2!.id } }))).toMatchObject({ status: 'stopped', error: expect.stringMatching(/90 days/) });
    expect(await sys((tx) => tx.userNotification.count({ where: { recipientUserId: users.admin, type: 'workflow.run_failed' } }))).toBeGreaterThanOrEqual(2);
  });

  it('a failure rolls the step back and stops the run with the reason (no Retry); a redelivery does nothing', async () => {
    const t = await ticket('Printer failure');
    let r = null as null | { id: string };
    for (let i = 0; i < 40 && !r; i++) {
      await runner.dispatch();
      r = (await runsOf(ids.wf)).find((x) => x.recordId === t) ?? null;
      if (!r) await new Promise((res) => setTimeout(res, 300));
    }
    // A move pointing at a step the version does not have (as a broken definition would).
    const bad = await sys((tx) => tx.workflowMove.create({ data: { organizationId: org.A.id, runId: r!.id, stepId: 'missing' } }));
    await sys((tx) => tx.workflowMove.updateMany({ where: { runId: r!.id, NOT: { id: bad.id } }, data: { status: 'done' } }));
    await runner.runMove(org.A.id, bad.id);
    const failed = await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r!.id } }));
    expect(failed).toMatchObject({ status: 'failed', error: expect.stringMatching(/"missing" is not in version 1/) });
    expect(await sys((tx) => tx.workflowRunStep.findFirstOrThrow({ where: { runId: r!.id, stepId: 'missing' } }))).toMatchObject({ status: 'failed' });
    await runner.runMove(org.A.id, bad.id);
    expect(await sys((tx) => tx.workflowRunStep.count({ where: { runId: r!.id, stepId: 'missing' } }))).toBe(1);
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.run_failed' } }))).toBe(1);
    const detail = (await api('admin', 'get', `/rules/runs/${r!.id}`).expect(200)).body;
    expect(detail).toMatchObject({ status: 'Failed', retry: false });
  });

  it('pause parks the next move; resume goes on; switch off cancels open runs', async () => {
    const t = await ticket('Printer paused');
    let r = null as null | { id: string };
    for (let i = 0; i < 40 && !r; i++) {
      await runner.dispatch();
      r = (await runsOf(ids.wf)).find((x) => x.recordId === t) ?? null;
      if (!r) await new Promise((res) => setTimeout(res, 300));
    }
    let v = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body.version;
    await api('admin', 'post', `/workflows/${ids.wf}/status`).send({ status: 'paused', version: v }).expect(200);
    const m = await sys((tx) => tx.workflowMove.findFirstOrThrow({ where: { runId: r!.id } }));
    await runner.runMove(org.A.id, m.id);
    expect(await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r!.id } }))).toMatchObject({ status: 'paused', moves: 0 });
    expect((await sys((tx) => tx.workflowMove.findUniqueOrThrow({ where: { id: m.id } }))).status).toBe('parked');
    // A new ticket while paused starts nothing.
    const quiet = await ticket('Printer while paused');
    await runner.dispatch();
    expect((await runsOf(ids.wf)).find((x) => x.recordId === quiet)).toBeUndefined();
    await api('admin', 'post', `/workflows/${ids.wf}/status`).send({ status: 'active', version: v + 1 }).expect(200);
    await drive(async () => (await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r!.id } }))).status === 'done');
    expect((await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r!.id } }))).status).toBe('done');
    // Switch off: an open run is cancelled.
    const t3 = await ticket('Printer switched off');
    let r3 = null as null | { id: string };
    for (let i = 0; i < 40 && !r3; i++) {
      await runner.dispatch();
      r3 = (await runsOf(ids.wf)).find((x) => x.recordId === t3) ?? null;
      if (!r3) await new Promise((res) => setTimeout(res, 300));
    }
    v = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body.version;
    await api('admin', 'post', `/workflows/${ids.wf}/status`).send({ status: 'off', version: v }).expect(200);
    const off = await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r3!.id } }));
    if (off.status !== 'done') expect(off).toMatchObject({ status: 'cancelled', error: 'The workflow was switched off.' });
    expect(await sys((tx) => tx.workflowMove.count({ where: { runId: r3!.id, status: { in: ['pending', 'claimed', 'parked'] } } }))).toBe(0);
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.status_changed' } }))).toBe(4);
  });

  it('the dry run walks the draft over recent tickets and changes nothing', async () => {
    // Earlier tests' runs can still be finishing in the background (a live workflow tags "seen"); wait until
    // nothing changes for a moment before the snapshot, so the check below is about the dry run only.
    const snap = () => sys((tx) => Promise.all([tx.workflowRun.count(), tx.sdTicket.findMany({ select: { id: true, priority: true, tags: true, version: true }, orderBy: { id: 'asc' } }), tx.auditLog.count({ where: { action: 'workflow.step_done' } })]));
    // First wait until the runner has read every event and finished every move (its relay runs every 2 s, so
    // "nothing changed for a moment" alone could pass before it starts on CI).
    for (let i = 0; i < 120; i++) {
      const [events, moves] = await sys((tx) => Promise.all([tx.eventOutbox.count({ where: { organizationId: org.A.id, workflowAt: null } }), tx.workflowMove.count({ where: { organizationId: org.A.id, doneAt: null } })]));
      if (events === 0 && moves === 0) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    let before = await snap();
    for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 500)); const again = await snap(); if (JSON.stringify(again) === JSON.stringify(before)) break; before = again; }
    const dry = (await api('admin', 'post', `/workflows/${ids.wf}/dry-run`).expect(200)).body;
    expect(dry.checked).toBeGreaterThanOrEqual(3);
    const printer = dry.records.find((x: { steps: { outcome: string }[] }) => x.steps[0]?.outcome === 'Yes');
    expect(printer.steps.map((s: { outcome: string }) => s.outcome)).toEqual(['Yes', 'Would set field', 'Would add tag']);
    expect(dry.records.find((x: { steps: { outcome: string }[] }) => x.steps[0]?.outcome === 'No').steps).toHaveLength(1);
    const after = await sys((tx) => Promise.all([tx.workflowRun.count(), tx.sdTicket.findMany({ select: { id: true, priority: true, tags: true, version: true }, orderBy: { id: 'asc' } }), tx.auditLog.count({ where: { action: 'workflow.step_done' } })]));
    expect(after).toEqual(before);
    // An unfinished draft cannot be dry-run.
    const v = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body.version;
    await api('admin', 'put', `/workflows/${ids.wf}`).send({ name: 'Printer tickets', definition: { trigger: null, start: null, steps: [] }, version: v }).expect(200);
    await api('admin', 'post', `/workflows/${ids.wf}/dry-run`).expect(400);
  });

  it('retention keeps finished runs 30 days; another company never sees or moves them', async () => {
    const done = (await runsOf(ids.wf)).find((r) => r.status === 'done')!;
    await sys((tx) => tx.workflowRun.update({ where: { id: done.id }, data: { finishedAt: new Date('2026-01-01T00:00:00Z') } }));
    expect(await runner.retention(new Date('2026-03-01T00:00:00Z'))).toBeGreaterThanOrEqual(1);
    expect(await sys((tx) => tx.workflowRun.count({ where: { id: done.id } }))).toBe(0);
    expect(await sys((tx) => tx.workflowRunStep.count({ where: { runId: done.id } }))).toBe(0);
    expect(await sys((tx) => tx.workflowRun.count(), org.B.id)).toBe(0);
    const aRun = (await runsOf(ids.wfWait))[0].id;
    await expect(sys((tx) => tx.workflowMove.create({ data: { organizationId: org.A.id, runId: aRun, stepId: 'second' } }), org.B.id)).rejects.toThrow();
  });
});
