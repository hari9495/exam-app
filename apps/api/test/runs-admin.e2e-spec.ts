import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { MAX_DEPTH } from '../src/rules-engine/automation.service';
import { RUN_LOG_LIMIT } from '../src/rules-admin/runs-admin.service';

// Platform tools group 4 (PLT-59 run log, PLT-60 run detail) against the real database (forced RLS, the app role): the
// company's automation runs for System admins; a check that did not match is not a run; the engine's limits (loop and
// hourly) show as Stopped; a private record never shows; pause all pauses each active automation (audited); others 403,
// another company 404 or nothing; pause all only in one's own session.
jest.setTimeout(300_000);

describe('Platform tools group 4: run log and run detail', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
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
  const api = (who: Who, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inOrg = <T>(k: 'A' | 'B', fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, fn);
  type Row = { id: string; ruleId: string; status: string; record: string | null; error: string | null; workflow: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rlog-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RLog Org ${k}`, slug: `rlog-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['admin', 'emp', 'adminB'] as Who[]) {
      const k = who === 'adminB' ? 'B' : 'A';
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@rlog-${run}.test`, name: `${who} ${run}`, passwordHash, role: who === 'emp' ? 'panel' : 'org_admin' } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@rlog-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    // Company A: two Service Desk automations with runs of every outcome; company B: one with a run.
    const seed = async (k: 'A' | 'B', name: string, outcomes: [string, number, string?][]) =>
      inOrg(k, async (tx) => {
        const o = { organizationId: org[k].id };
        const rule = await tx.rule.create({ data: { ...o, ownerModule: 'desk', recordType: 'desk.ticket', scopeId: randomUUID(), name, status: 'active', createdBy: users[k === 'A' ? 'admin' : 'adminB'] } });
        await tx.ruleVersion.create({ data: { ...o, ruleId: rule.id, version: 1, trigger: { type: 'created' }, condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'priority', operator: 'is', value: 'high' }] }, actions: [{ type: 'add_tag', tag: 'laptop' }] } });
        for (const [outcome, h, error] of outcomes)
          await tx.automationRun.create({ data: { ...o, ruleId: rule.id, ruleVersion: 1, recordType: 'desk.ticket', recordId: randomUUID(), trigger: 'created', chainId: randomUUID(), outcome, at: new Date(Date.now() - h * 3_600_000), trace: [{ id: 'c1', field: 'priority', label: 'Priority', operator: 'is', expected: 'high', actual: 'high', pass: true }], actions: outcome === 'matched' ? [{ type: 'add_tag', result: 'Tag laptop added' }] : [], ...(error ? { error } : {}) } });
        return rule.id;
      });
    ids.ruleA = await seed('A', `Tag laptop tickets ${run}`, [['matched', 1], ['failed', 2, 'The team no longer exists.'], ['not_matched', 3], ['loop_stopped', 4, `Stopped: rules changed this record ${MAX_DEPTH} times in a row`], ['limit_stopped', 5, 'Stopped: this rule reached its hourly limit'], ['matched', 24 * 40]]);
    ids.ruleA2 = await seed('A', `Escalate VIP ${run}`, [['matched', 6]]);
    ids.ruleB = await seed('B', `B rule ${run}`, [['matched', 1]]);
    ids.runB = (await inOrg('B', (tx) => tx.automationRun.findFirstOrThrow({ where: { ruleId: ids.ruleB } }))).id;
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('the run log: 30 days, newest first, no "did not match" checks; the engine limits show as Stopped', async () => {
    const body = (await api('admin', 'get', '/rules/runs').expect(200)).body as { runs: Row[]; workflows: { id: string; on: boolean }[]; limit: number };
    expect(body.limit).toBe(RUN_LOG_LIMIT);
    const mine = body.runs.filter((r) => r.ruleId === ids.ruleA);
    expect(mine.map((r) => r.status)).toEqual(['Done', 'Failed', 'Stopped', 'Stopped']);
    expect(mine.find((r) => r.status === 'Failed')?.error).toBe('The team no longer exists.');
    expect(mine.some((r) => r.error?.includes(`${MAX_DEPTH} times in a row`))).toBe(true);
    expect(body.runs.every((r) => r.record === null)).toBe(true); // tickets not there (or private): it ran, never the record
    expect(body.runs.some((r) => r.ruleId === ids.ruleB)).toBe(false);
    expect(body.workflows.map((w) => w.id)).toEqual(expect.arrayContaining([ids.ruleA, ids.ruleA2]));
    const failed = (await api('admin', 'get', '/rules/runs?status=Failed').expect(200)).body.runs as Row[];
    expect(failed.every((r) => r.status === 'Failed')).toBe(true);
    expect((await api('admin', 'get', `/rules/runs?ruleId=${ids.ruleA2}`).expect(200)).body.runs).toHaveLength(1);
    // Running and Waiting are the multi-step workflow runs' states (workflow runner part 2); anything else is refused.
    await api('admin', 'get', '/rules/runs?status=Running').expect(200);
    await api('admin', 'get', '/rules/runs?status=Sideways').expect(400);
  });

  it('a run: its steps and why, without the values of a record the reader cannot open', async () => {
    const id = ((await api('admin', 'get', `/rules/runs?ruleId=${ids.ruleA}&status=Done`).expect(200)).body.runs as Row[])[0]!.id;
    const d = (await api('admin', 'get', `/rules/runs/${id}`).expect(200)).body;
    expect(d).toMatchObject({ id, status: 'Done', workflow: `Tag laptop tickets ${run}`, version: 'v1', record: null, steps: [{ type: 'add_tag', result: 'Tag laptop added' }] });
    expect(d.why[0].text).toMatch(/^Priority is high: yes\.$/i);
    // A check that did not match is not a run.
    const nm = await inOrg('A', (tx) => tx.automationRun.findFirstOrThrow({ where: { ruleId: ids.ruleA, outcome: 'not_matched' } }));
    await api('admin', 'get', `/rules/runs/${nm.id}`).expect(404);
  });

  it('negative: no permission, another company', async () => {
    await api('emp', 'get', '/rules/runs').expect(403);
    await api('emp', 'post', '/rules/automations/pause-all').expect(403);
    await api('admin', 'get', `/rules/runs/${ids.runB}`).expect(404);
    expect(((await api('adminB', 'get', '/rules/runs').expect(200)).body.runs as Row[]).every((r) => r.ruleId === ids.ruleB)).toBe(true);
  });

  it('pause all pauses each active automation of this company only, each audited; nothing runs a record', async () => {
    const runsBefore = await inOrg('A', (tx) => tx.automationRun.count());
    expect((await api('admin', 'post', '/rules/automations/pause-all').expect(200)).body).toEqual({ paused: 2 });
    const statuses = await inOrg('A', (tx) => tx.rule.findMany({ where: { id: { in: [ids.ruleA, ids.ruleA2] } }, select: { status: true } }));
    expect(statuses.every((s) => s.status === 'paused')).toBe(true);
    expect(await inOrg('A', (tx) => tx.auditLog.count({ where: { action: 'rule.paused', entityId: { in: [ids.ruleA, ids.ruleA2] }, actorUserId: users.admin } }))).toBe(2);
    expect((await inOrg('B', (tx) => tx.rule.findUniqueOrThrow({ where: { id: ids.ruleB } }))).status).toBe('active');
    expect(await inOrg('A', (tx) => tx.automationRun.count())).toBe(runsBefore);
    expect((await api('admin', 'post', '/rules/automations/pause-all').expect(200)).body).toEqual({ paused: 0 });
    expect(((await api('admin', 'get', '/rules/runs').expect(200)).body.workflows as { on: boolean }[]).every((w) => !w.on)).toBe(true);
  });
});
