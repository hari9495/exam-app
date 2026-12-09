import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { markSteppedUp } from './fixtures/step-up';
import * as reportsDb from '../src/metrics/reports-db';
import { Queue } from 'bullmq';
import type Redis from 'ioredis';
import { KEEP_RUN_S, LEASE_S, REPORT_RUNS_QUEUE, companyLeases, personLeases, takeLease } from '../src/metrics/report-runs.queue';
import { SIGNED_OUT } from '../src/metrics/report-runs.worker.service';
import { ReportSnapshotsService, SNAP_BUSY } from '../src/metrics/snapshots';

// Report builder part 6 (report-builder-design.md §7): performance. Against the real database (forced RLS, the app
// role): (1) every source's date index exists; (2) past month-ends are read from report_snapshots, give the same
// numbers as the live rows, and a change to an employment deletes the days it touches; company B never sees A's;
// (3) the planner queues a large run (the person asks for its result; nobody else can) and refuses a huge one with the
// reason; (4) a run stopped by its statement timeout says the report is too large. Fixed months (January to March
// 2026): nothing depends on today's date.

jest.setTimeout(400_000);

describe('Report builder part 6: performance', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'hirer' | 'adminB';
  const token: Record<string, string> = {};
  let runs: Queue;
  const login = async (who: Who) =>
    (token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[who === 'adminB' ? 'B' : 'A'].slug, email: `${who}-${run}@rb6.test`, password: PASSWORD }).expect(200)).body.accessToken);
  const audits = (action: string) => tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, actorUserId: users.admin!, action } }));
  const waitFor = async (runId: string, who: Who = 'admin') => {
    let out: { state: string; result?: { groups: Group[] }; message?: string } = { state: 'running' };
    for (let i = 0; i < 120 && out.state === 'running'; i++) {
      await new Promise((r) => setTimeout(r, 500));
      out = (await api(who, 'get', `/analytics/reports/runs/${runId}`).expect(200)).body;
    }
    return out;
  };
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const people: Record<'ops' | 'sales', string[]> = { ops: [], sales: [] };
  const P = { from: '2026-01', to: '2026-03' };
  const DAYS = ['2026-01-31', '2026-02-28', '2026-03-31'];
  const api = (who: Who, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const plan = { v: 1, kind: 'grouped', source: 'people.employees', period: P, chart: 'table', measures: ['workforce.headcount'], groupBy: ['department'], columns: [], filters: null };
  const forget = (who: Who) => tenantPrisma.forTenant({ organizationId: who === 'adminB' ? org.B.id : org.A.id, isSuperAdmin: false }, (tx) => tx.analyticsShownSet.deleteMany({ where: { userId: users[who]! } }));
  const runPlan = async (who: Who = 'admin') => {
    await forget(who);
    return api(who, 'post', '/analytics/reports/run').send({ plan });
  };
  type Group = { names: string[]; hidden: boolean; values?: Record<string, number | null> };
  const heads = (body: { groups: Group[] }) => Object.fromEntries(body.groups.filter((g) => !g.hidden).map((g) => [g.names.join(' · '), g.values?.['workforce.headcount']]));
  const snapDays = async (k: 'A' | 'B') =>
    (
      await tenantPrisma.forTenant(SUPER, (tx) =>
        tx.$queryRaw<{ day: string; n: number }[]>`SELECT day::text AS day, count(*)::int AS n FROM report_snapshots WHERE organization_id = ${org[k].id}::uuid GROUP BY day ORDER BY day`,
      )
    ).map((r) => `${r.day}:${r.n}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    runs = app.get<Queue>(REPORT_RUNS_QUEUE, { strict: false });
    planId = (await prisma.plan.create({ data: { name: `rb6-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RB6 ${k} ${run}`, slug: `rb6-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      for (const [k, name] of [['ops', 'Operations'], ['sales', 'Sales']] as const) {
        const id = randomUUID();
        await tx.department.create({ data: { ...o, id, name, code: k.toUpperCase(), path: `/${id}/`, parentId: null } });
        ids[k] = id;
      }
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Associate', code: 'AS' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    ids.hirerRole = (
      await tenantPrisma.forTenant(asA(), (tx) =>
        tx.permissionProfile.create({
          data: { organizationId: org.A.id, name: `Hirer ${run}`, permissionsJson: JSON.stringify(['employee.profile.view', 'employee.change.manage', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage', 'employee.profile.edit', 'org.structure.view']) },
        }),
      )
    ).id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null],
      ['hirer', 'A', 'panel', ids.hirerRole],
      ['adminB', 'B', 'org_admin', null],
    ];
    for (const [who, k, role, permissionProfileId] of roster)
      users[who] = (
        await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) =>
          tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@rb6.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }),
        )
      ).id;
    for (const [who, k] of roster.map(([w, kk]) => [w, kk] as const))
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@rb6.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // 7 in Operations, 6 in Sales, all joined in June 2025.
    for (const [dept, n] of [['ops', 7], ['sales', 6]] as const)
      for (let i = 0; i < n; i++) {
        await markSteppedUp(tenantPrisma, token.hirer!);
        const res = await api('hirer', 'post', '/people/employees').send({
          legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', overrideReason: 'Migrated from the old system', joinedOn: '2025-06-01', givenName: `${dept}${i}`, familyName: run, workEmail: `${dept}${i}-${run}@rb6.test`,
          assignment: { locationId: ids.blr, departmentId: ids[dept], designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null },
          compensation: { currency: 'INR', annualCtc: '500000' },
        });
        if (res.status !== 201) throw new Error(`hire ${dept}${i}: ${res.status} ${JSON.stringify(res.body)}`);
        people[dept].push(res.body.id as string);
      }
  });

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        for (const k of ['A', 'B'] as const) await tx.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  afterEach(() => jest.restoreAllMocks());

  it('every source has its date index, and report_snapshots is under forced row security', async () => {
    const have = await prisma.$queryRaw<{ tablename: string; indexname: string }[]>`SELECT tablename, indexname FROM pg_indexes WHERE schemaname = current_schema()`;
    const missing = reportsDb.SOURCE_INDEXES.filter((s) => !have.some((h) => h.tablename === s.table && h.indexname === s.index));
    expect(missing).toEqual([]);
    const [rls] = await prisma.$queryRaw<{ on: boolean; forced: boolean }[]>`SELECT relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class WHERE relname = 'report_snapshots'`;
    expect(rls).toEqual({ on: true, forced: true });
  });

  it('past month-ends come from snapshots with the same numbers; a change deletes the days it touches', async () => {
    expect(await snapDays('A')).toEqual([]);
    const first = await runPlan();
    expect(first.status).toBe(200);
    expect(heads(first.body)).toEqual({ Operations: 7, Sales: 6 });
    // Built on demand by the run: one row per person and month-end.
    expect(await snapDays('A')).toEqual(DAYS.map((d) => `${d}:13`));
    const again = await runPlan();
    expect(heads(again.body)).toEqual({ Operations: 7, Sales: 6 });
    // One person in Operations left on 10 Feb 2026: February and March are built again, January is kept.
    const em = await tenantPrisma.forTenant(asA(), (tx) => tx.employment.findFirstOrThrow({ where: { organizationId: org.A.id, employeeId: people.ops[0]! } }));
    await tenantPrisma.forTenant(asA(), (tx) => tx.employment.update({ where: { id: em.id }, data: { exitedOn: new Date('2026-02-10T00:00:00Z') } }));
    expect(await snapDays('A')).toEqual(['2026-01-31:13']);
    const after = await runPlan();
    // Headcount over the period is the average of its month-ends: Operations (7 + 6 + 6) / 3.
    expect(heads(after.body)).toEqual({ Operations: 6.3, Sales: 6 });
    expect(await snapDays('A')).toEqual(['2026-01-31:13', '2026-02-28:12', '2026-03-31:12']);
    // A change that moves no date (the same exit date written again) keeps every day.
    await tenantPrisma.forTenant(asA(), (tx) => tx.employment.update({ where: { id: em.id }, data: { exitedOn: new Date('2026-02-10T00:00:00Z') } }));
    expect(await snapDays('A')).toEqual(['2026-01-31:13', '2026-02-28:12', '2026-03-31:12']);
  });

  it('company B never sees company A’s snapshots', async () => {
    const seen = await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) =>
      tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM report_snapshots WHERE organization_id = ${org.A.id}::uuid`,
    );
    expect(seen[0]!.n).toBe(0);
    const b = await runPlan('adminB');
    expect(b.status).toBe(200);
    expect(b.body.total).toEqual({ hidden: true });
    expect(await snapDays('B')).toEqual([]);
  });

  it('a run the planner says is large is queued; only the person who asked, from the same session, gets its result', async () => {
    const now = await runPlan();
    const queuedBefore = await audits('analytics.report.queued');
    jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
    const q = await runPlan();
    expect(q.status).toBe(200);
    expect(q.body).toEqual({ queued: true, runId: expect.any(String) });
    // Queueing is audited (outside the rolled-back run) and counts toward the hourly cap.
    expect(await audits('analytics.report.queued')).toBe(queuedBefore + 1);
    const out = await waitFor(q.body.runId);
    expect(out.state).toBe('ready');
    expect(heads(out.result!)).toEqual(heads(now.body));
    // Kept in Redis sealed: the stored outcome holds no figure or name in plain text.
    const job = await runs.getJob(q.body.runId);
    expect(job!.returnvalue).toEqual({ kind: 'ready', sealed: expect.any(String) });
    expect(JSON.stringify(job!.returnvalue)).not.toMatch(/Operations|groups/);
    // Anyone else (another person of the company, another company, the same person signed in again): no such run.
    await api('hirer', 'get', `/analytics/reports/runs/${q.body.runId}`).expect((r) => expect([403, 404]).toContain(r.status));
    await api('adminB', 'get', `/analytics/reports/runs/${q.body.runId}`).expect(404);
    await api('admin', 'get', `/analytics/reports/runs/${randomUUID()}`).expect(404);
    const first = token.admin!;
    await login('admin');
    await api('admin', 'get', `/analytics/reports/runs/${q.body.runId}`).expect(404);
    token.admin = first;
    // Past its keep time the result is gone, even if BullMQ has not removed it yet.
    await (await runs.client).hset(runs.toKey(q.body.runId), { finishedOn: String(Date.now() - KEEP_RUN_S * 1000 - 1000) });
    await api('admin', 'get', `/analytics/reports/runs/${q.body.runId}`).expect(404);
    expect(await runs.getJob(q.body.runId)).toBeUndefined();
    await login('admin');
  });

  it('a person has at most 2 large runs waiting or running; a third is refused', async () => {
    await runs.pause();
    const ids: string[] = [];
    try {
      for (let i = 0; i < 2; i++) {
        jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
        const q = await runPlan();
        expect(q.body).toEqual({ queued: true, runId: expect.any(String) });
        ids.push(q.body.runId);
      }
      jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
      const third = await runPlan();
      expect(third.status).toBe(429);
      expect(third.body.message).toMatch(/already have 2 large reports running/);
      // Another person of the company is not held by this person's runs.
      jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
      await forget('hirer');
      const other = await api('hirer', 'post', '/analytics/reports/run').send({ plan });
      expect([200, 403]).toContain(other.status);
      if (other.body?.runId) ids.push(other.body.runId);
    } finally {
      for (const id of ids) await (await runs.getJob(id))?.remove();
      // Removed by hand while waiting (no worker gave them back): their leases go with them.
      await (await runs.client).del(personLeases(org.A.id, users.admin!), personLeases(org.A.id, users.hirer!));
      await runs.resume();
    }
  });

  it('a run queued before the person was demoted (sessions revoked) never runs with the old rights', async () => {
    await runs.pause();
    let runId = '';
    try {
      jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
      runId = (await runPlan()).body.runId;
      expect(runId).toEqual(expect.any(String));
      // What a change of rights does (access.service: privileges_changed): the person's sessions end.
      await tenantPrisma.forTenant(asA(), (tx) => tx.session.updateMany({ where: { userId: users.admin!, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'privileges_changed' } }));
    } finally {
      await runs.resume();
    }
    let job = await runs.getJob(runId);
    for (let i = 0; i < 120 && !(await job!.isCompleted()); i++) {
      await new Promise((r) => setTimeout(r, 500));
      job = await runs.getJob(runId);
    }
    expect(job!.returnvalue).toEqual({ kind: 'refused', message: SIGNED_OUT });
    // The old token is refused outright; signed in again (a new session) the run is not theirs to fetch.
    await api('admin', 'get', `/analytics/reports/runs/${runId}`).expect(401);
    await login('admin');
    await api('admin', 'get', `/analytics/reports/runs/${runId}`).expect(404);
  });

  it('a run the planner says is huge is refused with the reason, and audited', async () => {
    jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('refuse');
    const r = await runPlan();
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/^This report is too large \(about [\d,]+ thousand rows\): narrow the period or the filters\.$/);
    const refused = await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, actorUserId: users.admin!, action: 'analytics.report.refused' } }));
    expect(refused).toBeGreaterThan(0);
  });

  // A 1 ms statement limit alone raced the run: on a fast database every statement finished inside it (CI 7703d3860).
  // The limit is set, then the run's next statement outlasts it, so the run is always stopped by the timeout (57014).
  // Callers only await it, so a plain promise stands in for the PrismaPromise.
  const tiny = (async (tx: Parameters<typeof reportsDb.limitStatements>[0]) => {
    await tx.$executeRawUnsafe('SET LOCAL statement_timeout = 1');
    return tx.$executeRawUnsafe('SELECT pg_sleep(0.05)');
  }) as unknown as typeof reportsDb.limitStatements;

  it('a run stopped by its statement timeout says the report is too large (builder and explorer)', async () => {
    jest.spyOn(reportsDb, 'limitStatements').mockImplementationOnce(tiny);
    const r = await runPlan();
    expect(r.status).toBe(400);
    expect(r.body.message).toBe(reportsDb.TOO_LARGE);
    const refusedBefore = await audits('analytics.metric.refused');
    jest.spyOn(reportsDb, 'limitStatements').mockImplementationOnce(tiny);
    const s = await api('admin', 'get', `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}&by=department`);
    expect(s.status).toBe(400);
    expect(s.body.message).toBe(reportsDb.TOO_LARGE);
    // The explorer's refusal is audited outside the rolled-back run (and counts toward the hourly cap); a run that
    // works adds none.
    expect(await audits('analytics.metric.refused')).toBe(refusedBefore + 1);
    await forget('admin');
    await api('admin', 'get', `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}&by=department`).expect(200);
    expect(await audits('analytics.metric.refused')).toBe(refusedBefore + 1);
    // Without the spy the same run works.
    expect((await runPlan()).status).toBe(200);
  });

  it('the stale-snapshot triggers run once per statement; a bulk change deletes from its earliest date', async () => {
    const trig = await prisma.$queryRaw<{ table: string; name: string; row: boolean }[]>`
      SELECT c.relname AS table, t.tgname AS name, (t.tgtype & 1) = 1 AS row FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE t.tgname LIKE 'report_snapshots_stale%' ORDER BY 1, 2`;
    expect(trig.map((t) => `${t.table}.${t.name}:${t.row ? 'row' : 'statement'}`)).toEqual(
      ['employee_assignments', 'employments'].flatMap((t) => ['del', 'ins', 'upd'].map((e) => `${t}.report_snapshots_stale_${e}:statement`)),
    );
    await runPlan();
    expect(await snapDays('A')).toEqual(['2026-01-31:13', '2026-02-28:12', '2026-03-31:12']);
    // One statement over every Sales person: exits on 20 Mar 2026: only March is stale.
    const sales = await tenantPrisma.forTenant(asA(), (tx) => tx.employment.findMany({ where: { organizationId: org.A.id, employeeId: { in: people.sales } }, select: { id: true } }));
    const n = await tenantPrisma.forTenant(asA(), (tx) => tx.employment.updateMany({ where: { id: { in: sales.map((x) => x.id) } }, data: { exitedOn: new Date('2026-03-20T00:00:00Z') } }));
    expect(n.count).toBe(6);
    expect(await snapDays('A')).toEqual(['2026-01-31:13', '2026-02-28:12']);
    // The same bulk statement again (no date changes): nothing is deleted.
    await runPlan();
    await tenantPrisma.forTenant(asA(), (tx) => tx.employment.updateMany({ where: { id: { in: sales.map((x) => x.id) } }, data: { exitedOn: new Date('2026-03-20T00:00:00Z') } }));
    expect(await snapDays('A')).toEqual(['2026-01-31:13', '2026-02-28:12', '2026-03-31:6']);
    // A bulk change to assignments (one statement) deletes from the earliest start it touches.
    // (Assignments are append-only for the app: superseding is its one update, and it is final, so from here on the
    // Sales people have no current assignment and count nowhere.)
    const sup = { organizationId: org.A.id, employeeId: { in: people.sales } };
    const live = await tenantPrisma.forTenant(asA(), (tx) => tx.employeeAssignment.findMany({ where: { ...sup, supersededAt: null }, select: { id: true, changeId: true } }));
    await tenantPrisma.forTenant(asA(), (tx) => tx.employeeAssignment.updateMany({ where: { id: { in: live.map((x) => x.id) } }, data: { supersededAt: new Date(), supersededByChangeId: live[0]!.changeId } }));
    expect(await snapDays('A')).toEqual([]);
    // Company B's snapshot days are never touched by company A's change.
    expect(await snapDays('B')).toEqual([]);
  });

  it('a system job writing outside the company context still clears stale days; no writer gains the super admin setting', async () => {
    await runPlan();
    expect((await snapDays('A')).length).toBe(3);
    const em = await tenantPrisma.forTenant(asA(), (tx) => tx.employment.findFirstOrThrow({ where: { organizationId: org.A.id, employeeId: people.ops[1]! } }));
    // A system job (no company context): the trigger still deletes, and the job's own setting is put back.
    const sys = await tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, async (tx) => {
      await tx.employment.update({ where: { id: em.id }, data: { exitedOn: new Date('2026-02-15T00:00:00Z') } });
      return (await tx.$queryRaw<{ v: string }[]>`SELECT current_setting('app.is_super_admin', true) AS v`)[0]!.v;
    });
    expect(sys).toBe('on');
    // (Operations' 7 only: the Sales assignments were superseded above.)
    expect(await snapDays('A')).toEqual(['2026-01-31:7']);
    // A company writer: after the trigger its own setting is back (never left on).
    const mine = await tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.employment.update({ where: { id: em.id }, data: { exitedOn: new Date('2026-01-15T00:00:00Z') } });
      return (await tx.$queryRaw<{ v: string | null }[]>`SELECT current_setting('app.is_super_admin', true) AS v`)[0]!.v;
    });
    expect(mine).not.toBe('on');
    expect(await snapDays('A')).toEqual([]);
  });

  it('a build holds the company snapshot lock: an HR change waits for it; another company does not', async () => {
    let released = 0;
    const build = tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('snap:' || ${org.A.id}::text))`;
      await new Promise((r) => setTimeout(r, 1500));
      released = Date.now();
    }, { timeout: 20_000 });
    await new Promise((r) => setTimeout(r, 300));
    const em = await tenantPrisma.forTenant(asA(), (tx) => tx.employment.findFirstOrThrow({ where: { organizationId: org.A.id, employeeId: people.ops[2]! } }));
    const changeB = Date.now();
    // Company B writes freely while A's build holds A's lock.
    await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtext('snap:' || ${org.B.id}::text))`);
    expect(released).toBe(0);
    expect(Date.now() - changeB).toBeLessThan(1000);
    await tenantPrisma.forTenant(asA(), (tx) => tx.employment.update({ where: { id: em.id }, data: { exitedOn: new Date('2026-01-20T00:00:00Z') } }), { timeout: 20_000 });
    // A's change finished only after the build released the lock.
    expect(released).toBeGreaterThan(0);
    await build;
  });

  it('nightly picks companies that run reports, queues one rebuild each on its own queue; a rebuild builds the days', async () => {
    const snaps = app.get(ReportSnapshotsService);
    const idle = await prisma.organization.create({ data: { name: `RB6 C ${run}`, slug: `rb6-c-${run}`, planId } });
    try {
      const picked = await snaps.companies();
      // A ran reports (analytics audit rows); a company with no reports, no analytics and no snapshots is skipped.
      expect(picked).toContain(org.A.id);
      expect(picked).not.toContain(idle.id);
    } finally {
      await prisma.organization.delete({ where: { id: idle.id } });
    }
    const add = jest.spyOn((snaps as unknown as { queue: Queue }).queue, 'addBulk').mockResolvedValue([]);
    const r = await snaps.nightly('2026-04-15');
    expect(r.companies).toBeGreaterThan(0);
    const jobs = add.mock.calls[0]![0];
    expect(jobs.find((j) => j.data.org === org.A.id)).toMatchObject({ name: 'rebuild', opts: { jobId: `snap-${org.A.id}-2026-04-15` } });
    // A rebuild (what the queue's worker runs): the last 12 month-ends before 15 Apr 2026, from scratch.
    const rows = await snaps.rebuild(org.A.id, '2026-04-15');
    expect(rows).toBeGreaterThan(0);
    const days = (await snapDays('A')).map((d) => d.slice(0, 10));
    // Everyone joined in June 2025: the first month-end with anyone on it.
    expect(days[0]).toBe('2025-06-30');
    expect(days[days.length - 1]).toBe('2026-03-31');
  });

  it('a lease left by a run whose process died stops counting after its time; the next run goes through', async () => {
    const redis = (await runs.client) as unknown as Redis;
    const key = companyLeases(org.A.id);
    const then = Date.now() - LEASE_S * 1000 - 1000;
    // Two runs "crashed" a lease-time ago, holding the company's whole share (nothing ever gives their leases back).
    expect(await takeLease(redis, key, 'crashed-1', 2, LEASE_S, then)).toBe(true);
    expect(await takeLease(redis, key, 'crashed-2', 2, LEASE_S, then)).toBe(true);
    // While they were live a third run had to wait.
    expect(await takeLease(redis, key, 'probe', 2, LEASE_S, then + 500)).toBe(false);
    jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
    const q = await runPlan();
    expect(q.body).toEqual({ queued: true, runId: expect.any(String) });
    expect((await waitFor(q.body.runId)).state).toBe('ready');
    // The dead leases were dropped and the finished run gave its own back.
    expect(await redis.zcard(key)).toBe(0);
    expect(await redis.zcard(personLeases(org.A.id, users.admin!))).toBe(0);
    // Two requests at once can never both take the last place (atomic in Redis).
    const race = personLeases(org.A.id, `race-${run}`);
    const got = await Promise.all([1, 2, 3, 4].map((i) => takeLease(redis, race, `r${i}`, 1, 60)));
    expect(got.filter(Boolean)).toHaveLength(1);
    await redis.del(race);
  });

  it('runs held in the request (export, explorer, preview) are sized as inline: refused above the queue limit; a refused preview is audited', async () => {
    const saved = (await api('admin', 'post', '/analytics/reports').send({ name: `Inline ${run}`, plan }).expect(201)).body as { id: string };
    const size = jest.spyOn(reportsDb, 'runSize');
    await forget('admin');
    // (Its status depends on the people left by now; what matters is how it was sized.)
    await api('admin', 'get', `/analytics/reports/${saved.id}/export?format=csv`);
    expect(size.mock.calls.map((c) => c[1])).toEqual(['inline']);
    size.mockClear();
    await forget('admin');
    await api('admin', 'get', `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}`).expect(200);
    expect(size.mock.calls.map((c) => c[1])).toEqual(['inline']);
    // An export the planner sizes just over the queue limit is refused with the reason (never held in the request).
    size.mockImplementationOnce(() => 'refuse');
    await forget('admin');
    const big = await api('admin', 'get', `/analytics/reports/${saved.id}/export?format=csv`);
    expect(big.status).toBe(400);
    expect(big.body.message).toMatch(/^This report is too large/);
    // The calculated-metric preview: refused (too slow) and audited like the explorer.
    const before = await audits('analytics.metric.refused');
    jest.spyOn(reportsDb, 'limitStatements').mockImplementationOnce(tiny);
    await forget('admin');
    const pre = await api('admin', 'post', '/metrics/definitions/preview').send({ formula: 'workforce.headcount × 2', unit: 'number' });
    expect(pre.status).toBe(400);
    expect(pre.body.message).toBe(reportsDb.TOO_LARGE);
    expect(await audits('analytics.metric.refused')).toBe(before + 1);
    // Without the spy the preview works and adds no refusal.
    await forget('admin');
    await api('admin', 'post', '/metrics/definitions/preview').send({ formula: 'workforce.headcount × 2', unit: 'number' }).expect(200);
    expect(await audits('analytics.metric.refused')).toBe(before + 1);
  });

  it('a busy company lock: the nightly rebuild skips the company at once, an on-demand build says try again', async () => {
    const snaps = app.get(ReportSnapshotsService);
    let release!: () => void;
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    // An HR writer holding the company's lock (shared, as the stale-snapshot triggers do).
    const holder = tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtext('snap:' || ${org.A.id}::text))`;
      locked();
      await new Promise<void>((r) => (release = r));
    }, { timeout: 90_000 });
    await isLocked;
    try {
      const t0 = Date.now();
      expect(await snaps.rebuild(org.A.id, '2026-04-15')).toBe(0);
      expect(Date.now() - t0).toBeLessThan(15_000);
      await tenantPrisma.forTenant(asA(), (tx) => tx.$executeRaw`DELETE FROM report_snapshots WHERE organization_id = ${org.A.id}::uuid`);
      await forget('admin');
      const t1 = Date.now();
      const r = await api('admin', 'post', '/analytics/reports/run').send({ plan });
      expect(r.status).toBe(503);
      expect(r.body.message).toBe(SNAP_BUSY);
      expect(Date.now() - t1).toBeLessThan(15_000);
    } finally {
      release();
      await holder;
    }
    // Free again: the run builds its days (outside its own transaction) and works.
    expect((await runPlan()).status).toBe(200);
    expect((await snapDays('A')).length).toBe(3);
  });
});
