import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { WorkflowLedger } from '../src/workflows/ledger';

// Workflow runner part 1 (3062, 3071) against the real database (forced RLS, the app role): definitions checked by one
// parser (shape, limits, no loop, no script step; a draft may be unfinished, Publish may not), frozen versions,
// rollback, templates; the run ledger's limits (moves, deadline, waits, open runs, chain depth) and exactly-once step
// rows; another company, people without the settings key and a limited admin refused; every write audited.

jest.setTimeout(300_000);

describe('Workflow runner part 1: definitions, versions and the run ledger', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let ledger: WorkflowLedger;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'locAdmin' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type TxOf = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inA = <T>(fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const inB = <T>(fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, fn);
  const group = (items: Record<string, unknown>[]) => ({ id: 'all', join: 'and', items });
  const notify = (message: string) => ({ type: 'notify', to: 'leads', message });
  const DEF = {
    trigger: { type: 'updated', fields: ['priority'] },
    start: 'urgent',
    steps: [
      { id: 'urgent', kind: 'condition', title: 'Priority 1', when: group([{ id: 'c1', field: 'priority', operator: 'is', value: 1 }]), then: 'tell', else: null },
      { id: 'tell', kind: 'action', title: 'Tell the leads', action: notify('Urgent ticket.'), next: 'wait' },
      { id: 'wait', kind: 'wait', for: { hours: 4 }, next: 'again' },
      { id: 'again', kind: 'action', action: notify('Still urgent.'), next: null },
    ],
  };
  const chain = (n: number) => ({ trigger: { type: 'created' }, start: 's1', steps: Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, kind: 'action', action: notify(`Step ${i + 1}`), next: i + 1 < n ? `s${i + 2}` : null })) });
  const put = (who: Who, id: string, version: number, definition: unknown, name = 'Urgent follow-up') => api(who, 'put', `/workflows/${id}`).send({ name, definition, version });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    ledger = moduleRef.get(WorkflowLedger);
    planId = (await prisma.plan.create({ data: { name: `wf1-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `WF1 Org ${k}`, slug: `wf1-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [
      ['admin', 'A', 'org_admin'],
      ['emp', 'A', 'panel'],
      ['locAdmin', 'A', 'panel'],
      ['adminB', 'B', 'org_admin'],
    ];
    for (const [who, k, role] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@wf1-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    }
    // A settings admin for one location only: workflows are company-wide, so not enough.
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const ent = await tx.legalEntity.create({ data: { ...o, name: 'WF1 Foods', shortName: `WF1-${run}`, isDefault: true } });
      const loc = await tx.location.create({ data: { ...o, legalEntityId: ent.id, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } });
      const p = await tx.permissionProfile.create({ data: { ...o, name: `wf1-loc-${run}`, permissionsJson: JSON.stringify(['org.settings.manage']) } });
      await tx.roleGrant.create({ data: { ...o, userId: users.locAdmin!, permissionProfileId: p.id, scopeType: 'location', locationId: loc.id, validFrom: new Date('2020-01-01T00:00:00Z'), status: 'active', reason: 'Hosur settings', grantedBy: users.admin } });
    });
    for (const [who, k] of roster.map(([w, k]) => [w, k] as const)) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@wf1-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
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

  it('who may: the settings key for the whole company only; never another company', async () => {
    const rt = (await api('admin', 'get', '/workflows/record-types').expect(200)).body;
    const desk = rt.recordTypes.find((x: { key: string }) => x.key === 'desk.ticket');
    expect(desk.label).toBe('Service Desk ticket');
    expect(desk.scopes.map((s: { id: string }) => s.id)).toEqual([ids.desk]);
    expect(rt.limits).toMatchObject({ steps: 25, moves: 50, waitHoursMax: 720 });
    expect(rt.templates.length).toBeGreaterThanOrEqual(3);
    for (const who of ['emp', 'locAdmin'] as const) {
      await api(who, 'get', '/workflows').expect(403);
      await api(who, 'get', '/workflows/record-types').expect(403);
      await api(who, 'post', '/workflows').send({ name: 'Mine', recordType: 'desk.ticket', scopeId: ids.desk }).expect(403);
    }
    // Another company's desk, an unknown record type, a duplicate name.
    await api('admin', 'post', '/workflows').send({ name: 'Wrong desk', recordType: 'desk.ticket', scopeId: ids.deskB }).expect(400);
    await api('admin', 'post', '/workflows').send({ name: 'Nothing', recordType: 'payroll.secret', scopeId: ids.desk }).expect(400);
    ids.wf = (await api('admin', 'post', '/workflows').send({ name: 'Urgent follow-up', recordType: 'desk.ticket', scopeId: ids.desk }).expect(201)).body.id;
    await api('admin', 'post', '/workflows').send({ name: 'urgent FOLLOW-up', recordType: 'desk.ticket', scopeId: ids.desk }).expect(409);
    // Company B sees none of it.
    await api('adminB', 'get', `/workflows/${ids.wf}`).expect(404);
    await put('adminB', ids.wf, 1, DEF).expect(404);
    await api('adminB', 'post', `/workflows/${ids.wf}/publish`).send({ version: 1 }).expect(404);
    expect((await api('adminB', 'get', '/workflows').expect(200)).body.workflows).toHaveLength(0);
    expect(await inB((tx) => tx.workflow.count())).toBe(0);
    await api('emp', 'get', `/workflows/${ids.wf}`).expect(403);
  });

  it('a draft may be unfinished, but never unbounded: limits, loops and the script step refused', async () => {
    const bad = async (definition: unknown, msg: RegExp) => expect((await put('admin', ids.wf, 1, definition).expect(400)).body.message).toMatch(msg);
    await bad({ ...DEF, steps: [...DEF.steps, { id: 'code', kind: 'script', source: 'process.exit()' }] }, /no script step/);
    await bad({ ...DEF, steps: [...DEF.steps, { id: 'hook', kind: 'http', url: 'http://169.254.169.254' }] }, /Nothing else/);
    await bad(chain(26), /up to 25 steps/);
    await bad({ ...DEF, steps: DEF.steps.map((s) => (s.id === 'again' ? { ...s, next: 'urgent' } : s)) }, /cannot loop/);
    await bad({ ...DEF, steps: DEF.steps.map((s) => (s.id === 'tell' ? { ...s, next: 'tell' } : s)) }, /goes to itself/);
    await bad({ ...DEF, steps: DEF.steps.map((s) => (s.id === 'wait' ? { ...s, for: { hours: 0 } } : s)) }, /1 hour to 30 days/);
    await bad({ ...DEF, steps: DEF.steps.map((s) => (s.id === 'wait' ? { ...s, for: { hours: 721 } } : s)) }, /1 hour to 30 days/);
    await bad({ ...DEF, steps: [...DEF.steps, { id: 'ev', kind: 'wait_for', event: 'assigned', within: 0, next: null, timeout: null }] }, /time-out/);
    await bad({ ...DEF, steps: [...DEF.steps, { id: 'ev', kind: 'wait_for', event: 'idle', within: 4, next: null, timeout: null }] }, /event to wait for/);
    await bad({ ...DEF, steps: DEF.steps.map((s) => (s.id === 'tell' ? { ...s, next: 'nowhere' } : s)) }, /does not exist/);
    await bad({ ...DEF, steps: [...DEF.steps, { ...DEF.steps[1] }] }, /Two steps have the id/);
    await bad({ ...DEF, trigger: { type: 'payroll.run' } }, /from the list/);
    await bad({ ...DEF, steps: DEF.steps.map((s) => (s.id === 'urgent' ? { ...s, when: group([{ id: 'c1', field: 'salary', operator: 'gt', value: 1 }]) } : s)) }, /Step "urgent"/);
    await bad({ ...DEF, extra: true }, /unknown part/);
    // Unfinished: saved, with what is missing (no trigger, a bad action, a loose step).
    const draft = { trigger: null, start: 'tell', steps: [{ id: 'tell', kind: 'action', action: { type: 'notify', to: 'everyone', message: 'x' }, next: null }, { id: 'loose', kind: 'end', outcome: 'done' }] };
    const saved = (await put('admin', ids.wf, 1, draft).expect(200)).body;
    expect(saved.problems.join(' ')).toMatch(/trigger/);
    expect(saved.problems.join(' ')).toMatch(/not connected/);
    await api('admin', 'post', `/workflows/${ids.wf}/publish`).send({ version: 2 }).expect(400);
    expect(await inA((tx) => tx.workflowVersion.count({ where: { workflowId: ids.wf } }))).toBe(0);
    // 25 steps in a row is the edge: allowed.
    const edge = (await put('admin', ids.wf, 2, chain(25)).expect(200)).body;
    expect(edge.problems).toEqual([]);
  });

  it('publish freezes a version; a new version leaves the old one as it was; rollback makes it the draft again', async () => {
    let v = (await put('admin', ids.wf, 3, DEF).expect(200)).body.version;
    // A bad action stops Publish (strict), with the module's own words.
    await put('admin', ids.wf, v, { ...DEF, steps: DEF.steps.map((s) => (s.id === 'tell' ? { ...s, action: { type: 'notify', to: 'everyone', message: 'x' } } : s)) }).expect(200);
    v += 1;
    expect((await api('admin', 'post', `/workflows/${ids.wf}/publish`).send({ version: v }).expect(400)).body.message).toMatch(/Step "tell": Choose who gets the message/);
    v = (await put('admin', ids.wf, v, DEF).expect(200)).body.version;
    const p1 = (await api('admin', 'post', `/workflows/${ids.wf}/publish`).send({ version: v, note: 'First' }).expect(200)).body;
    expect(p1.publishedVersion).toBe(1);
    await api('admin', 'post', `/workflows/${ids.wf}/publish`).send({ version: v }).expect(409); // stale
    let got = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body;
    expect(got).toMatchObject({ status: 'draft', publishedVersion: 1, changed: false, problems: [] });
    expect(got.schema.recipients.map((r: { value: string }) => r.value)).toContain('leads');
    // The version is frozen in the database.
    await expect(inA((tx) => tx.workflowVersion.updateMany({ where: { workflowId: ids.wf, version: 1 }, data: { note: 'changed' } }))).rejects.toThrow(/cannot change/);
    v = (await put('admin', ids.wf, p1.version, { ...DEF, steps: DEF.steps.slice(0, 2).map((s) => (s.id === 'tell' ? { ...s, next: null } : s)) }).expect(200)).body.version;
    expect((await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body.changed).toBe(true);
    const p2 = (await api('admin', 'post', `/workflows/${ids.wf}/publish`).send({ version: v }).expect(200)).body;
    expect(p2.publishedVersion).toBe(2);
    const v1 = (await api('admin', 'get', `/workflows/${ids.wf}/versions/1`).expect(200)).body;
    expect(v1.definition.steps).toHaveLength(4);
    expect(v1.note).toBe('First');
    await api('admin', 'get', `/workflows/${ids.wf}/versions/9`).expect(404);
    const rb = (await api('admin', 'post', `/workflows/${ids.wf}/rollback`).send({ version: p2.version, from: 1 }).expect(200)).body;
    got = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body;
    expect(got.definition.steps).toHaveLength(4);
    expect(got.publishedVersion).toBe(2);
    ids.wfVersion = String(rb.version);
    const actions = (await inA((tx) => tx.auditLog.findMany({ where: { entityId: ids.wf }, select: { action: true } }))).map((a) => a.action);
    for (const a of ['workflow.created', 'workflow.draft_saved', 'workflow.version_published', 'workflow.rolled_back']) expect(actions).toContain(a);
    expect(got.versions.map((x: { version: number }) => x.version)).toEqual([2, 1]);
  });

  it('templates install as checked drafts on one desk and publish', async () => {
    const t = (await api('admin', 'post', '/workflows/templates/urgent_follow_up/install').send({ scopeId: ids.desk }).expect(201)).body;
    const got = (await api('admin', 'get', `/workflows/${t.id}`).expect(200)).body;
    expect(got.problems).toEqual([]);
    expect(got.definition.steps.map((s: { kind: string }) => s.kind)).toEqual(['condition', 'action', 'wait', 'condition', 'action']);
    await api('admin', 'post', `/workflows/${t.id}/publish`).send({ version: 1 }).expect(200);
    for (const key of ['vip_priority', 'idle_nudge']) await api('admin', 'post', `/workflows/templates/${key}/install`).send({ scopeId: ids.desk }).expect(201);
    await api('admin', 'post', '/workflows/templates/nope/install').send({ scopeId: ids.desk }).expect(404);
    await api('admin', 'post', '/workflows/templates/vip_priority/install').send({ scopeId: ids.deskB, name: 'VIP elsewhere' }).expect(400);
    await api('emp', 'post', '/workflows/templates/vip_priority/install').send({ scopeId: ids.desk, name: 'VIP mine' }).expect(403);
    ids.tpl = t.id;
  });

  it('the run ledger: a run starts only when switched on; a step runs once per key, even twice at once', async () => {
    const start = (x: Partial<Parameters<WorkflowLedger['start']>[2]> = {}, wf = ids.tpl) => inA((tx) => ledger.start(tx, org.A.id, { workflowId: wf, recordId: randomUUID(), trigger: 'updated', ...x }));
    await expect(start()).rejects.toThrow(/not switched on/); // part 1 never switches one on: the runner is part 2
    await inA((tx) => tx.workflow.update({ where: { id: ids.tpl }, data: { status: 'active' } }));
    await expect(start({ depth: 4 })).rejects.toThrow(/depth 3/);
    const r = await start();
    expect(r).toMatchObject({ status: 'queued', version: 1, moves: 0 });
    expect(r.deadlineAt.getTime() - r.startedAt.getTime()).toBe(90 * 86_400_000);
    const first = await inA((tx) => ledger.beginStep(tx, org.A.id, r.id, 'is_urgent'));
    expect(first).toMatchObject({ ok: true, key: `${r.id}:is_urgent:0`, move: 1 });
    // A redelivery of the same move: nothing.
    expect(await inA((tx) => ledger.beginStep(tx, org.A.id, r.id, 'is_urgent'))).toEqual({ ok: false, why: 'already_done' });
    // Two deliveries of the next move at once: one runs.
    const both = await Promise.all([inA((tx) => ledger.beginStep(tx, org.A.id, r.id, 'tell_leads')), inA((tx) => ledger.beginStep(tx, org.A.id, r.id, 'tell_leads'))]);
    expect(both.filter((x) => x.ok)).toHaveLength(1);
    expect(await inA((tx) => tx.workflowRunStep.count({ where: { runId: r.id, stepId: 'tell_leads' } }))).toBe(1);
    // A move whose transaction rolls back leaves no row: its redelivery runs once.
    await expect(
      inA(async (tx) => {
        await ledger.beginStep(tx, org.A.id, r.id, 'wait_4h');
        throw new Error('crash before commit');
      }),
    ).rejects.toThrow('crash');
    expect(await inA((tx) => tx.workflowRunStep.count({ where: { runId: r.id, stepId: 'wait_4h' } }))).toBe(0);
    const again = await inA((tx) => ledger.beginStep(tx, org.A.id, r.id, 'wait_4h'));
    expect(again.ok).toBe(true);
    // A Retry is a new attempt with its own key.
    expect(await inA((tx) => ledger.beginStep(tx, org.A.id, r.id, 'tell_leads', 1))).toMatchObject({ ok: true, key: `${r.id}:tell_leads:1` });
    await inA((tx) => ledger.finishStep(tx, org.A.id, (again as { stepRowId: string }).stepRowId, { status: 'waiting', result: 'Waiting 4 hours' }));
    // Company B cannot move company A's run, even with its ids.
    expect(await inB((tx) => ledger.beginStep(tx, org.B.id, r.id, 'still_open'))).toEqual({ ok: false, why: 'not_running' });
    expect(await inB((tx) => tx.workflowRun.count())).toBe(0);
    ids.run = r.id;
  });

  it('the ledger limits: waits 1 hour to 30 days and one at a time; 50 moves; the deadline; open runs', async () => {
    const wait = (w: Parameters<WorkflowLedger['openWait']>[4]) => inA((tx) => ledger.openWait(tx, org.A.id, ids.run, 'wait_4h', w));
    await expect(wait({ kind: 'timer', hours: 0 })).rejects.toThrow(/1 hour to 30 days/);
    await expect(wait({ kind: 'timer', hours: 721 })).rejects.toThrow(/1 hour to 30 days/);
    await expect(wait({ kind: 'event', eventKey: 'helpdesk.ticket.updated:x', hours: 0 })).rejects.toThrow(/1 hour to 30 days/);
    const w = await wait({ kind: 'timer', hours: 4 });
    expect(w.status).toBe('open');
    expect(await inA((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: ids.run } }))).toMatchObject({ status: 'waiting' });
    await expect(wait({ kind: 'timer', hours: 4 })).rejects.toThrow(/Only a running run/);
    // A waiting run does not move until it is resumed (part 3).
    expect(await inA((tx) => ledger.beginStep(tx, org.A.id, ids.run, 'still_open'))).toEqual({ ok: false, why: 'not_running' });
    // 50 moves: the next one stops the run (and cancels its wait).
    await inA(async (tx) => {
      await tx.workflowWait.updateMany({ where: { runId: ids.run }, data: { status: 'resumed' } });
      await tx.workflowRun.update({ where: { id: ids.run }, data: { status: 'running', moves: 50 } });
    });
    expect(await inA((tx) => ledger.beginStep(tx, org.A.id, ids.run, 'still_open'))).toEqual({ ok: false, why: 'stopped' });
    expect(await inA((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: ids.run } }))).toMatchObject({ status: 'stopped', error: expect.stringMatching(/50 moves/) });
    // The database refuses more than 50 moves even if code tried.
    await expect(inA((tx) => tx.workflowRun.update({ where: { id: ids.run }, data: { moves: 51 } }))).rejects.toThrow();
    // The deadline: a run started 91 days ago stops at its next move (dates fixed, never today's).
    const old = await inA((tx) => ledger.start(tx, org.A.id, { workflowId: ids.tpl, recordId: randomUUID(), trigger: 'updated', now: new Date('2026-01-01T00:00:00Z') }));
    expect(await inA((tx) => ledger.beginStep(tx, org.A.id, old.id, 'is_urgent', 0, new Date('2026-04-02T00:00:00Z')))).toEqual({ ok: false, why: 'stopped' });
    expect(await inA((tx) => tx.workflowRun.findUniqueOrThrow({ where: { id: old.id } }))).toMatchObject({ status: 'stopped', error: expect.stringMatching(/90 days/) });
    // A wait that would end after the deadline is refused.
    const late = await inA((tx) => ledger.start(tx, org.A.id, { workflowId: ids.tpl, recordId: randomUUID(), trigger: 'updated', now: new Date('2026-01-01T00:00:00Z') }));
    await inA((tx) => ledger.beginStep(tx, org.A.id, late.id, 'is_urgent', 0, new Date('2026-03-31T12:00:00Z')));
    await expect(inA((tx) => ledger.openWait(tx, org.A.id, late.id, 'wait_4h', { kind: 'timer', hours: 48 }, new Date('2026-03-31T12:00:00Z')))).rejects.toThrow(/time limit/);
    // Open runs per workflow: 1,000.
    const open = await inA((tx) => tx.workflowRun.count({ where: { workflowId: ids.tpl, status: { in: ['queued', 'running', 'waiting', 'retry_wait', 'paused'] } } }));
    await inA((tx) => tx.workflowRun.createMany({ data: Array.from({ length: 1000 - open }, () => ({ organizationId: org.A.id, workflowId: ids.tpl, version: 1, recordType: 'desk.ticket', recordId: randomUUID(), trigger: 'updated', chainId: randomUUID(), status: 'queued', deadlineAt: new Date('2030-01-01T00:00:00Z') })) }));
    await expect(inA((tx) => ledger.start(tx, org.A.id, { workflowId: ids.tpl, recordId: randomUUID(), trigger: 'updated' }))).rejects.toThrow(/1000 runs open/);
  });

  it('retire: no further changes; the single-step automations are untouched', async () => {
    const before = await inA((tx) => tx.rule.count());
    const w = (await api('admin', 'get', `/workflows/${ids.wf}`).expect(200)).body;
    await api('admin', 'post', `/workflows/${ids.wf}/retire`).send({ version: w.version }).expect(200);
    await put('admin', ids.wf, w.version + 1, DEF).expect(409);
    await api('admin', 'post', `/workflows/${ids.wf}/retire`).send({ version: w.version + 1 }).expect(409);
    expect((await api('admin', 'get', '/workflows').expect(200)).body.workflows.find((x: { id: string }) => x.id === ids.wf).status).toBe('retired');
    expect(await inA((tx) => tx.rule.count())).toBe(before);
    expect(await inA((tx) => tx.auditLog.count({ where: { entityId: ids.wf, action: 'workflow.status_changed' } }))).toBe(1);
  });
});
