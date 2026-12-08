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

  it('a run the planner says is large is queued; only the person who asked gets its result', async () => {
    const now = await runPlan();
    jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('queue');
    const q = await runPlan();
    expect(q.status).toBe(200);
    expect(q.body).toEqual({ queued: true, runId: expect.any(String) });
    let out: { state: string; result?: { groups: Group[] }; message?: string } = { state: 'running' };
    for (let i = 0; i < 120 && out.state === 'running'; i++) {
      await new Promise((r) => setTimeout(r, 500));
      out = (await api('admin', 'get', `/analytics/reports/runs/${q.body.runId}`).expect(200)).body;
    }
    expect(out.state).toBe('ready');
    expect(heads(out.result!)).toEqual(heads(now.body));
    // Anyone else (another person of the company, another company): no such run.
    await api('hirer', 'get', `/analytics/reports/runs/${q.body.runId}`).expect((r) => expect([403, 404]).toContain(r.status));
    await api('adminB', 'get', `/analytics/reports/runs/${q.body.runId}`).expect(404);
    await api('admin', 'get', `/analytics/reports/runs/${randomUUID()}`).expect(404);
  });

  it('a run the planner says is huge is refused with the reason, and audited', async () => {
    jest.spyOn(reportsDb, 'runSize').mockReturnValueOnce('refuse');
    const r = await runPlan();
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/^This report is too large \(about \d+ million rows\): narrow the period or the filters\.$/);
    const refused = await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, actorUserId: users.admin!, action: 'analytics.report.refused' } }));
    expect(refused).toBeGreaterThan(0);
  });

  it('a run stopped by its statement timeout says the report is too large (builder and explorer)', async () => {
    const tiny = (tx: Parameters<typeof reportsDb.limitStatements>[0]) => tx.$executeRawUnsafe('SET LOCAL statement_timeout = 1');
    jest.spyOn(reportsDb, 'limitStatements').mockImplementationOnce(tiny);
    const r = await runPlan();
    expect(r.status).toBe(400);
    expect(r.body.message).toBe(reportsDb.TOO_LARGE);
    jest.spyOn(reportsDb, 'limitStatements').mockImplementationOnce(tiny);
    const s = await api('admin', 'get', `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}&by=department`);
    expect(s.status).toBe(400);
    expect(s.body.message).toBe(reportsDb.TOO_LARGE);
    // Without the spy the same run works.
    expect((await runPlan()).status).toBe(200);
  });
});
