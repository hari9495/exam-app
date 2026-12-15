import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ASK_CLIENT } from '../src/help/assistant/assistant-client';
import { markSteppedUp } from './fixtures/step-up';

// Answer 3336 (ANL-01 Analytics home, ANL-03 Dashboard builder) against the real database (forced RLS, the app role).
// A dashboard holds widget queries, never figures. Positive: save, list, open, change, share with a person or a role
// who holds every widget's key, set it as a role's home. Negative: a metric the maker lacks, a bad widget, sharing with
// someone who lacks a key, adding a metric a viewer lacks after sharing, a viewer changing or sharing it, stale
// versions, no metric key at all, another company, and acting for someone.

jest.setTimeout(300_000);

// Ask analytics (ANL-09) with a stand-in AI provider: each test sets what the "model" picks; no network call is made.
let nextPick: (() => unknown) | null = null;
const askCalls: { system: string; tools: { name: string; input_schema: { properties: Record<string, { enum?: string[] }> } }[] }[] = [];
const stubClient = {
  create: jest.fn(async (params: { system: string; tools: never[] }) => {
    askCalls.push(params);
    const pick = nextPick?.();
    return { content: pick ? [pick] : [] };
  }),
};
const tool = (name: string, input: Record<string, unknown>) => () => ({ type: 'tool_use', id: 't1', name, input });

describe('Analytics dashboards (answer 3336)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'analyst' | 'analyst2' | 'leaveOnly' | 'emp' | 'adminB';
  const token: Record<string, string> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: string, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who] ?? who}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const w = (id: string, metric: string, chart = 'bar') => ({ id, metric, by: 'department', period: 'last_12', compare: false, chart });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).overrideProvider(ASK_CLIENT).useValue(stubClient).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `dash-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `Dash ${k} ${run}`, slug: `dash-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const profile = async (name: string, keys: string[]) => (await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name, permissionsJson: JSON.stringify(keys) } }))).id;
    ids.analystRole = await profile(`Analyst ${run}`, ['people.analytics.view']);
    ids.leaveRole = await profile(`Leave viewer ${run}`, ['leave.view']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null],
      ['analyst', 'A', 'panel', ids.analystRole],
      ['analyst2', 'A', 'panel', ids.analystRole],
      ['leaveOnly', 'A', 'panel', ids.leaveRole],
      ['emp', 'A', 'panel', null],
      ['adminB', 'B', 'org_admin', null],
    ];
    for (const [who, k, role, permissionProfileId] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@dash.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
    }
    for (const [who, k] of roster.map(([x, kk]) => [x, kk] as const)) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@dash.test`, password: PASSWORD }).expect(200)).body.accessToken as string;
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('positive: save, list, open and change a dashboard (queries only, audited)', async () => {
    const made = (await api('admin', 'post', '/analytics/dashboards').send({ name: 'People overview', widgets: [w('w1', 'workforce.headcount'), w('w2', 'leave.days_taken', 'trend')] }).expect(201)).body as { id: string; version: number };
    ids.board = made.id;
    const list = (await api('admin', 'get', '/analytics/dashboards').expect(200)).body as { mine: { id: string; name: string; widgets: number }[]; shared: unknown[] };
    expect(list.mine).toEqual([expect.objectContaining({ id: made.id, name: 'People overview', widgets: 2 })]);
    expect(list.shared).toEqual([]);
    const got = (await api('admin', 'get', `/analytics/dashboards/${made.id}`).expect(200)).body;
    expect(got).toMatchObject({ mine: true, version: 1, widgets: [{ id: 'w1', metric: 'workforce.headcount', locked: false }, { id: 'w2', chart: 'trend', locked: false }], sharing: { people: [], roles: [] } });
    // The row holds the query, never a figure.
    const row = await tenantPrisma.forTenant(asA(), (tx) => tx.analyticsDashboard.findFirstOrThrow({ where: { id: made.id } }));
    expect(JSON.stringify(row.widgets)).not.toMatch(/value|total|groups/);
    const changed = (await api('admin', 'put', `/analytics/dashboards/${made.id}`).send({ version: 1, name: 'People at a glance', filters: { period: 'last_6' } }).expect(200)).body;
    expect(changed).toEqual({ id: made.id, version: 2 });
    expect(await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, entityId: made.id, action: { in: ['analytics.dashboard.created', 'analytics.dashboard.changed'] } } }))).toBe(2);
  });

  it('negative: a metric the maker does not hold, an unknown metric, a bad widget, too many widgets, a stale version', async () => {
    expect((await api('analyst', 'post', '/analytics/dashboards').send({ name: 'Pay', widgets: [w('w1', 'pay.gross')] }).expect(403)).body.message).toMatch(/do not hold/);
    expect((await api('analyst', 'post', '/analytics/dashboards').send({ name: 'X', widgets: [w('w1', 'workforce.nothing')] }).expect(400)).body.message).toMatch(/from the catalogue/);
    await api('analyst', 'post', '/analytics/dashboards').send({ name: 'X', widgets: [{ ...w('w1', 'workforce.headcount'), chart: 'pie' }] }).expect(400);
    await api('analyst', 'post', '/analytics/dashboards').send({ name: 'X', widgets: [w('w1', 'workforce.headcount'), w('w1', 'workforce.exits')] }).expect(400);
    await api('analyst', 'post', '/analytics/dashboards').send({ name: 'X', widgets: Array.from({ length: 25 }, (_, i) => w(`w${i}`, 'workforce.headcount')) }).expect(400);
    await api('analyst', 'post', '/analytics/dashboards').send({ name: 'X', filters: { entity: randomUUID(), location: randomUUID() } }).expect(400);
    await api('analyst', 'post', '/analytics/dashboards').send({ name: '' }).expect(400);
    await api('admin', 'put', `/analytics/dashboards/${ids.board}`).send({ version: 1, name: 'Old' }).expect(409);
  });

  it('negative: no metric key at all, another company, acting for someone', async () => {
    await api('emp', 'get', '/analytics/dashboards').expect(403);
    await api('emp', 'post', '/analytics/dashboards').send({ name: 'Mine' }).expect(403);
    await api('adminB', 'get', `/analytics/dashboards/${ids.board}`).expect(404);
    await api('adminB', 'put', `/analytics/dashboards/${ids.board}`).send({ version: 2, name: 'Taken' }).expect(404);
    await api('adminB', 'delete', `/analytics/dashboards/${ids.board}`).expect(404);
    expect(((await api('adminB', 'get', '/analytics/dashboards').expect(200)).body as { mine: unknown[] }).mine).toEqual([]);
    await markSteppedUp(tenantPrisma, token.admin!);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.analyst}`).expect(200)).body.accessToken as string;
    await api(acting, 'get', '/analytics/dashboards').expect(403);
  });

  it('sharing: only with people and roles holding every widget key; a viewer opens it, but cannot change, share or remove it', async () => {
    const share = (body: object, expect = 200) => api('admin', 'put', `/analytics/dashboards/${ids.board}/sharing`).send({ version: 2, userIds: [], roleIds: [], ...body }).expect(expect);
    // Leave is on the board and the analyst lacks the leave key.
    expect((await share({ userIds: [users.analyst] }, 400)).body.message).toMatch(/cannot see every metric/);
    expect((await share({ roleIds: [ids.analystRole] }, 400)).body.message).toMatch(/role cannot see every metric/);
    expect((await share({ userIds: [users.adminB] }, 400)).body.message).toMatch(/from the list/);
    expect((await share({ roleIds: [ids.analystRole], homeRoleIds: [ids.leaveRole] }, 400)).body.message).toMatch(/home dashboard/);
    const opts0 = (await api('admin', 'get', `/analytics/dashboards/${ids.board}/share-options?q=analyst`).expect(200)).body as { roles: { id: string }[]; people: { id: string }[] };
    expect(opts0.people).toEqual([]);
    expect(opts0.roles.map((r) => r.id)).not.toContain(ids.analystRole);
    // Drop the leave widget: now the analysts may receive it.
    await api('admin', 'put', `/analytics/dashboards/${ids.board}`).send({ version: 2, widgets: [w('w1', 'workforce.headcount')] }).expect(200);
    const opts = (await api('admin', 'get', `/analytics/dashboards/${ids.board}/share-options?q=analyst`).expect(200)).body as { roles: { id: string }[]; people: { id: string }[] };
    expect(opts.roles.map((r) => r.id)).toContain(ids.analystRole);
    expect(opts.roles.map((r) => r.id)).not.toContain(ids.leaveRole);
    expect(opts.people.map((p) => p.id).sort()).toEqual([users.analyst, users.analyst2].sort());
    await api('admin', 'put', `/analytics/dashboards/${ids.board}/sharing`).send({ version: 3, userIds: [users.analyst], roleIds: [ids.analystRole], homeRoleIds: [ids.analystRole] }).expect(200);
    const theirs = (await api('analyst2', 'get', '/analytics/dashboards').expect(200)).body as { mine: unknown[]; shared: { id: string; home: boolean; owner: string }[] };
    expect(theirs.shared).toEqual([expect.objectContaining({ id: ids.board, home: true, owner: `admin ${run}` })]);
    const opened = (await api('analyst', 'get', `/analytics/dashboards/${ids.board}`).expect(200)).body;
    expect(opened).toMatchObject({ mine: false, home: true, sharing: null, widgets: [{ metric: 'workforce.headcount', locked: false }] });
    expect((await api('analyst', 'put', `/analytics/dashboards/${ids.board}`).send({ version: 4, name: 'Mine now' }).expect(403)).body.message).toMatch(/Only the person who made/);
    await api('analyst', 'put', `/analytics/dashboards/${ids.board}/sharing`).send({ version: 4, userIds: [], roleIds: [] }).expect(403);
    await api('analyst', 'delete', `/analytics/dashboards/${ids.board}`).expect(403);
    // Not shared with: the leave viewer does not even learn it exists.
    await api('leaveOnly', 'get', `/analytics/dashboards/${ids.board}`).expect(404);
    // Adding a metric a viewer lacks, once shared, is refused.
    expect((await api('admin', 'put', `/analytics/dashboards/${ids.board}`).send({ version: 4, widgets: [w('w1', 'workforce.headcount'), w('w2', 'leave.days_taken')] }).expect(400)).body.message).toMatch(/cannot see every metric/);
    expect(await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, entityId: ids.board, action: 'analytics.dashboard.shared' } }))).toBe(1);
  });

  it('a widget whose key a viewer lost comes back locked, with no figure; the owner removes the dashboard', async () => {
    // analyst2 moves to the leave role after the share (they lose people analytics).
    await tenantPrisma.forTenant(asA(), (tx) => tx.user.update({ where: { id: users.analyst2! }, data: { permissionProfileId: ids.leaveRole } }));
    const t = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `analyst2-${run}@dash.test`, password: PASSWORD }).expect(200)).body.accessToken as string;
    // analyst2 is no longer in the shared role, so it is gone for them.
    await api(t, 'get', `/analytics/dashboards/${ids.board}`).expect(404);
    await tenantPrisma.forTenant(asA(), (tx) => tx.analyticsDashboard.update({ where: { id: ids.board }, data: { sharedUserIds: [users.analyst!, users.analyst2!] } }));
    expect((await api(t, 'get', `/analytics/dashboards/${ids.board}`).expect(200)).body.widgets).toEqual([expect.objectContaining({ metric: 'workforce.headcount', locked: true })]);
    await api('admin', 'delete', `/analytics/dashboards/${ids.board}`).expect(200);
    await api('analyst', 'get', `/analytics/dashboards/${ids.board}`).expect(404);
  });
  describe('Ask analytics (ANL-09)', () => {
    const ask = (who: string, question: string, expect = 200) => api(who, 'post', '/analytics/ask').send({ question }).expect(expect);
    const pick = (metric: string, by = 'department') => tool('run_metric', { metric, by, from: '2026-01', to: '2026-03', compare: 'none' });

    it('positive: the pick runs through the metric layer as the asker, the same figures as the explorer, audited', async () => {
      expect((await api('admin', 'get', '/analytics/ask').expect(200)).body).toEqual({ on: true });
      nextPick = pick('workforce.headcount');
      const r = (await ask('admin', 'How many people did we have in Q1?')).body;
      expect(r).toMatchObject({ on: true, kind: 'answer', byLabel: expect.any(String), series: { metric: { key: 'workforce.headcount' }, from: '2026-01', to: '2026-03' } });
      const direct = (await api('admin', 'get', '/metrics/series?metric=workforce.headcount&by=department&from=2026-01&to=2026-03&compare=none').expect(200)).body;
      expect(r.series.total).toEqual(direct.total);
      expect(await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'analytics.ask.asked' } }))).toBe(1);
      // The model was offered only names and keys: no figure, no person.
      expect(askCalls.at(-1)!.system).not.toMatch(/admin |@dash\.test/);
    });

    it('negative: the model is offered only the asker\'s metrics; a pick outside them is never run; no access is refused in words', async () => {
      nextPick = pick('pay.gross');
      const r = (await ask('analyst', 'What is our payroll cost?')).body;
      expect(r).toMatchObject({ kind: 'refused', reason: 'unclear' });
      const offered = askCalls.at(-1)!.tools.find((t) => t.name === 'run_metric')!.input_schema.properties.metric!.enum!;
      expect(offered).toContain('workforce.headcount');
      expect(offered).not.toContain('pay.gross');
      expect(askCalls.at(-1)!.system).toMatch(/may NOT open:[\s\S]*pay\.gross/);
      nextPick = tool('cannot_answer', { reason: 'no_access', needs: 'pay.gross' });
      expect((await ask('analyst', 'What is our payroll cost?')).body).toMatchObject({ kind: 'refused', reason: 'no_access', message: expect.stringMatching(/salary data/) });
      nextPick = tool('run_metric', { metric: 'workforce.headcount', by: 'department', from: '2020-01', to: '2026-03', compare: 'none' });
      expect((await ask('analyst', 'Headcount since 2020?')).body).toMatchObject({ kind: 'refused', reason: 'unclear' });
    });

    it('company isolation: another company gets its own figures only', async () => {
      nextPick = pick('workforce.headcount');
      const r = (await ask('adminB', 'Headcount in Q1?')).body;
      const own = (await api('adminB', 'get', '/metrics/series?metric=workforce.headcount&by=department&from=2026-01&to=2026-03&compare=none').expect(200)).body;
      expect(r.series.total).toEqual(own.total);
      expect(r.series.scope).toEqual(own.scope);
      expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.auditLog.count({ where: { organizationId: org.B.id, action: 'analytics.ask.asked' } }))).toBe(1);
    });

    it('negative: a provider failure gives the question back; no metric key; a bad question', async () => {
      const used = async () => (await tenantPrisma.forTenant(asA(), (tx) => tx.assistantDailyCount.findFirst({ where: { userId: users.admin! } })))?.questions ?? 0;
      const before = await used();
      nextPick = () => {
        throw new Error('overloaded');
      };
      expect((await ask('admin', 'Headcount?')).body).toMatchObject({ on: true, kind: 'error' });
      expect(await used()).toBe(before);
      await ask('emp', 'Headcount?', 403);
      await ask('admin', 'hi', 400);
      await api('admin', 'post', '/analytics/ask').send({ question: 'x'.repeat(501) }).expect(400);
    });
  });
});
