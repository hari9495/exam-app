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

// Workflow runner part 4 (3062, 3063, 3071; PLT-38) against the real database (forced RLS, the app role) and Redis, with
// the app's own scheduled jobs running beside the test: Jobs & errors lists what failed with the reason and no private
// values; a failed step safe to repeat is retried by itself with backoff (1 minute, 10 minutes, 1 hour) within the
// run's retry budget, and by hand only while it has attempts left, each a new attempt with its own key (an effect is
// never doubled), audited; a step not safe to repeat is never retried; Skip with a reason; another company and people
// without the key refused.

jest.setTimeout(300_000);

describe('Workflow runner part 4: jobs and errors, retries', () => {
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
  type Who = 'admin' | 'emp' | 'approver' | 'adminB';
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
  const ASK = {
    trigger: { type: 'created' },
    start: 'ask',
    steps: [
      { id: 'ask', kind: 'approval', title: 'Lead approves', expiresDays: null, next: 'tag', rejected: null },
      { id: 'tag', kind: 'action', action: { type: 'add_tag', tag: 'approved' }, next: null },
    ],
  };
  const workflow = async (name: string, definition: unknown) => {
    const id = (await api('admin', 'post', '/workflows').send({ name, recordType: 'desk.ticket', scopeId: ids.desk }).expect(201)).body.id as string;
    await api('admin', 'put', `/workflows/${id}`).send({ name, definition, version: 1 }).expect(200);
    await api('admin', 'post', `/workflows/${id}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'post', `/workflows/${id}/status`).send({ status: 'active', version: 3 }).expect(200);
    return id;
  };
  const ticket = async (subject: string) => (await api('emp', 'post', '/desk/my/tickets').send({ deskId: ids.desk, subject: `${subject} ${run}`, description: 'Jobs test.' }).expect(201)).body.id as string;
  const runOf = (workflowId: string, recordId: string) => sys((tx) => tx.workflowRun.findFirst({ where: { workflowId, recordId } }));
  /** The queue drained for company A: no event waiting for the runner and no move left to do. */
  const drained = async () => (await sys((tx) => tx.eventOutbox.count({ where: { workflowAt: null } }))) === 0 && (await sys((tx) => tx.workflowMove.count({ where: { doneAt: null, status: { in: ['pending', 'claimed'] }, dueAt: { lte: new Date() } } }))) === 0;
  /** Moves company A's due moves (as the queue would) until `until` holds and the queue has drained (capped at 60 s). */
  const drive = async (until: () => Promise<boolean>) => {
    const end = Date.now() + 60_000;
    while (Date.now() < end) {
      await runner.dispatch().catch(() => undefined);
      for (const m of await sys((tx) => tx.workflowMove.findMany({ where: { status: { in: ['pending', 'claimed'] }, dueAt: { lte: new Date() } } }))) await runner.runMove(org.A.id, m.id).catch(() => undefined);
      if ((await until()) && (await drained())) return;
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  /** Runs the run's next retry move now (as if its time had come). */
  const runRetryNow = async (runId: string) => {
    const m = await sys((tx) => tx.workflowMove.findFirstOrThrow({ where: { runId, doneAt: null, status: { in: ['pending', 'claimed'] } }, orderBy: { attempt: 'desc' } }));
    await runner.runMove(org.A.id, m.id);
    return m;
  };
  const jobs = async (who: Who = 'admin') => (await api(who, 'get', '/workflows/jobs').expect(200)).body.rows as { id: string; source: string; record: string | null; error: string; attempts: number; nextRetry: string | null; retry: boolean; noRetry: string | null; skip: boolean }[];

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
    planId = (await prisma.plan.create({ data: { name: `wf4-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `WF4 Org ${k}`, slug: `wf4-${k.toLowerCase()}-${run}`, planId } });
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
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@wf4-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@wf4-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await sys(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'WF4 Foods', shortName: `WF4-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    for (const who of ['emp', 'approver'] as const)
      await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: today, userId: users[who], workEmail: `${who}@wf4-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201);
    ids.desk = (await api('admin', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
    // No saved policy and nobody above the person: the approval step fails (NO_APPROVER), and it is safe to repeat.
    ids.wf = await workflow('Lead approves', ASK);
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

  it('a step safe to repeat retries by itself with backoff, within the budget, then stops with no Retry left', async () => {
    const t = await ticket('Backoff');
    await drive(async () => (await runOf(ids.wf, t))?.status === 'retry_wait');
    let r = (await runOf(ids.wf, t))!;
    expect(r).toMatchObject({ status: 'retry_wait', retriesLeft: 2, error: expect.stringMatching(/No one can approve/) });
    const gaps: number[] = [Math.round((r.nextRetryAt!.getTime() - Date.now()) / 60_000)];
    // The list: waiting for its automatic retry, no Retry button meanwhile, the reason in words.
    const row = (await jobs()).find((x) => x.id === r.id)!;
    expect(row).toMatchObject({ retry: false, skip: false, attempts: 1, source: 'Workflow: Lead approves' });
    expect(row.nextRetry).not.toBeNull();
    for (const left of [1, 0]) {
      await runRetryNow(r.id);
      r = (await runOf(ids.wf, t))!;
      expect(r).toMatchObject({ status: 'retry_wait', retriesLeft: left });
      gaps.push(Math.round((r.nextRetryAt!.getTime() - Date.now()) / 60_000));
    }
    expect(gaps).toEqual([1, 10, 60]); // backoff: 1 minute, 10 minutes, 1 hour
    await runRetryNow(r.id);
    r = (await runOf(ids.wf, t))!;
    expect(r).toMatchObject({ status: 'failed', retriesLeft: 0 });
    // Four attempts, four keys; no request made (each failed attempt rolled back).
    expect((await sys((tx) => tx.workflowRunStep.findMany({ where: { runId: r.id }, orderBy: { attempt: 'asc' } }))).map((s) => [s.attempt, s.status])).toEqual([
      [0, 'failed'],
      [1, 'failed'],
      [2, 'failed'],
      [3, 'failed'],
    ]);
    expect(await sys((tx) => tx.wfRequest.count({ where: { subjectId: r.id } }))).toBe(0);
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.step_retry_scheduled', metadataJson: { contains: r.id } } }))).toBe(3);
    const done = (await jobs()).find((x) => x.id === r.id)!;
    expect(done).toMatchObject({ retry: false, attempts: 4, noRetry: expect.stringMatching(/tried 4 times/) });
    await api('admin', 'post', `/workflows/jobs/${r.id}/retry`).expect(409);
    ids.exhausted = r.id;
  });

  it('Retry by hand: a new attempt with its own key, once even when pressed twice at once; audited; the effect is not doubled', async () => {
    const t = await ticket('Retry by hand');
    await drive(async () => (await runOf(ids.wf, t))?.status === 'retry_wait');
    const r0 = (await runOf(ids.wf, t))!;
    // Out of automatic retries: it fails at once and waits for a person.
    await sys((tx) => tx.workflowRun.update({ where: { id: r0.id }, data: { retriesLeft: 0 } }));
    await runRetryNow(r0.id);
    expect(await runOf(ids.wf, t)).toMatchObject({ status: 'failed' });
    expect((await jobs()).find((x) => x.id === r0.id)).toMatchObject({ retry: true, skip: true });
    expect((await api('admin', 'get', `/rules/runs/${r0.id}`).expect(200)).body).toMatchObject({ status: 'Failed', retry: true, retryKind: 'workflow' });
    // Somebody to approve now: the company saves the workflow's policy.
    await api('admin', 'put', `/workflow/policies/workflow.${ids.wf}`).send({ version: 0, steps: [{ name: 'IT lead', approver: 'users', mode: 'any', userIds: [users.approver] }] }).expect(200);
    const both = await Promise.all([api('admin', 'post', `/workflows/jobs/${r0.id}/retry`), api('admin', 'post', `/workflows/jobs/${r0.id}/retry`)]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    await drive(async () => (await runOf(ids.wf, t))?.status === 'waiting');
    const r = (await runOf(ids.wf, t))!;
    expect(r.status).toBe('waiting');
    const steps = await sys((tx) => tx.workflowRunStep.findMany({ where: { runId: r.id, stepId: 'ask' }, orderBy: { attempt: 'asc' } }));
    expect(steps.map((s) => s.idempotencyKey)).toEqual(steps.map((s) => `${r.id}:ask:${s.attempt}`));
    expect(steps.at(-1)).toMatchObject({ status: 'waiting' });
    expect(await sys((tx) => tx.wfRequest.count({ where: { subjectId: r.id } }))).toBe(1); // one request, however often it was tried
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.step_retried', actorUserId: users.admin } }))).toBe(1);
    expect((await jobs()).find((x) => x.id === r.id)).toBeUndefined();
  });

  it('a step not safe to repeat is never retried; Skip takes a failed run off the list with a reason', async () => {
    const t = await ticket('Not safe');
    await drive(async () => ['waiting', 'retry_wait', 'failed'].includes((await runOf(ids.wf, t))?.status ?? ''));
    const r = (await runOf(ids.wf, t))!;
    // A broken move (a step the version does not have): not known to be safe, so the run fails with no Retry.
    await sys(async (tx) => {
      await tx.workflowMove.updateMany({ where: { runId: r.id }, data: { status: 'done', doneAt: new Date() } });
      await tx.workflowRun.update({ where: { id: r.id }, data: { status: 'running' } });
    });
    const bad = await sys((tx) => tx.workflowMove.create({ data: { organizationId: org.A.id, runId: r.id, stepId: 'missing' } }));
    await runner.runMove(org.A.id, bad.id);
    expect(await runOf(ids.wf, t)).toMatchObject({ status: 'failed', retriesLeft: 3 });
    const row = (await jobs()).find((x) => x.id === r.id)!;
    expect(row).toMatchObject({ retry: false, noRetry: expect.stringMatching(/not safe to run twice/), skip: true });
    expect((await api('admin', 'post', `/workflows/jobs/${r.id}/retry`).expect(409)).body.message).toMatch(/not safe to run twice/);
    // Skip: a reason is required; then it leaves the list (the run log keeps it), once.
    await api('admin', 'post', `/workflows/jobs/${r.id}/skip`).send({ reason: 'x' }).expect(400);
    await api('admin', 'post', `/workflows/jobs/${r.id}/skip`).send({ reason: 'Fixed by hand on the ticket' }).expect(200);
    expect((await jobs()).find((x) => x.id === r.id)).toBeUndefined();
    await api('admin', 'post', `/workflows/jobs/${r.id}/skip`).send({ reason: 'Fixed by hand again' }).expect(409);
    expect(await sys((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: r.id } }))).toMatchObject({ dismissReason: 'Fixed by hand on the ticket', dismissedBy: users.admin });
    expect(await sys((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.run_skipped' } }))).toBe(1);
    expect((await api('admin', 'get', `/rules/runs/${r.id}`).expect(200)).body.status).toBe('Failed');
    // A run that is not failed or stopped cannot be skipped.
    const waiting = (await sys((tx) => tx.workflowRun.findFirstOrThrow({ where: { workflowId: ids.wf, status: 'waiting' } }))).id;
    await api('admin', 'post', `/workflows/jobs/${waiting}/skip`).send({ reason: 'Not this one' }).expect(409);
  });

  it('the key and the company: people without the settings key and another company are refused', async () => {
    await api('emp', 'get', '/workflows/jobs').expect(403);
    await api('approver', 'post', `/workflows/jobs/${ids.exhausted}/retry`).expect(403);
    await api('adminB', 'post', `/workflows/jobs/${ids.exhausted}/retry`).expect(404);
    await api('adminB', 'post', `/workflows/jobs/${ids.exhausted}/skip`).send({ reason: 'Not mine at all' }).expect(404);
    await api('adminB', 'post', '/workflows/jobs/job:999999/retry').expect(404);
    expect(await jobs('adminB')).toEqual([]);
    await api('admin', 'post', '/workflows/jobs/not-a-run/retry').expect(404);
    // A private record's name never shows (desk tickets marked sensitive).
    const t = await ticket('Private one');
    await sys((tx) => tx.sdTicket.update({ where: { id: t }, data: { sensitive: true } }));
    await drive(async () => ['retry_wait', 'waiting', 'failed'].includes((await runOf(ids.wf, t))?.status ?? ''));
    const r = (await runOf(ids.wf, t))!;
    await sys((tx) => tx.workflowRun.update({ where: { id: r.id }, data: { status: 'failed', error: 'A test failure.', finishedAt: new Date() } }));
    expect((await jobs()).find((x) => x.id === r.id)?.record ?? null).toBeNull();
  });
});
