process.env.SD_SCANNER = 'none';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { markSteppedUp } from './fixtures/step-up';
import * as reportsDb from '../src/metrics/reports-db';

// Report builder part 5: each published custom object that is not restricted is a report source. Its view key opens the
// report screens; every record goes through the object's scope; only Public and Internal fields are figures or
// groupings, and only when field access lets the viewer read them on every record; small groups show no number.
// Against the real database (forced RLS, the app role). Positive and negative each.
jest.setTimeout(400_000);

describe('Report builder part 5: custom object sources', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'adminB' | 'hrAll' | 'hrChennai' | 'noKey';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const MAY = { from: '2026-05', to: '2026-05' };
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asA(), fn);
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
  const define = async (who: 'admin' | 'adminB', key: string, settings: Record<string, unknown>, fields: unknown[]) => {
    await api(who, 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, ...settings }).expect(201);
    const o = (await api(who, 'get', `/objects/${key}`).expect(200)).body;
    await api(who, 'put', `/objects/${key}/draft`).send({ label: key, pluralLabel: `${key}s`, ...settings, definition: { sections: [{ id: 's1', columns: 1, fields }], rules: [] }, version: o.version }).expect(200);
    const res = await api(who, 'post', `/objects/${key}/publish`);
    if (res.status !== 200) throw new Error(`publish ${key}: ${res.status} ${JSON.stringify(res.body)}`);
  };
  const forget = (who: Who) => tenantPrisma.forTenant({ organizationId: who === 'adminB' ? org.B.id : org.A.id, isSuperAdmin: false }, (tx) => tx.analyticsShownSet.deleteMany({ where: { userId: users[who]! } }));
  const plan = (p: Record<string, unknown>) => ({ v: 1, kind: 'grouped', period: MAY, chart: 'table', groupBy: [], source: 'object:asset', measures: ['object.asset.records', 'object.asset.sum.cost'], ...p });
  const runPlan = async (who: Who, p: Record<string, unknown>, expect = 200) => {
    await forget(who);
    const r = await api(who, 'post', '/analytics/reports/run').send({ plan: plan(p) });
    if (r.status !== expect) throw new Error(`${who}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  };
  type Group = { names: string[]; hidden: boolean; values?: Record<string, number | null> };
  const groups = (body: { groups: Group[] }) => Object.fromEntries(body.groups.filter((g) => !g.hidden).map((g) => [g.names.join(' · '), g.values]));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rpo-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RPO ${k} ${run}`, slug: `rpo-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      ids.maa = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Chennai', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
    });
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['adminB', 'B', 'org_admin'], ['hrAll', 'A', 'panel'], ['hrChennai', 'A', 'panel'], ['noKey', 'A', 'panel']];
    for (const [who, k, role] of roster) users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@rpo.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    const login = async (who: Who, k: 'A' | 'B' = 'A') => (token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@rpo.test`, password: PASSWORD }).expect(200)).body.accessToken);
    await login('admin');
    await login('adminB', 'B');
    const kinds = [{ value: 'laptop', label: 'Laptop' }, { value: 'phone', label: 'Phone' }];
    await define('admin', 'asset', { scopeModel: 'entity', titleField: 'tag' }, [
      f('tag', { required: true }),
      f('site', { type: 'location', required: true }),
      { key: 'kind', type: 'choice', label: 'Kind', options: kinds },
      f('cost', { type: 'number' }),
      f('band', { type: 'choice', label: 'Band', dataClass: 'confidential', options: kinds }),
      f('allowance', { type: 'number', dataClass: 'personal' }),
    ]);
    await define('admin', 'vault', { scopeModel: 'restricted', titleField: 'name' }, [f('name', { required: true })]);
    const grant = async (who: Who, keys: string[], scope: { scopeType: string; locationId?: string }) => {
      const role = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${who} ${keys[0]} ${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
      await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users[who]!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', ...scope } }));
      return role;
    };
    ids.hrAllRole = await grant('hrAll', ['obj.asset.view', 'obj.asset.create', 'obj.vault.view', 'analytics.reports.build'], { scopeType: 'tenant' });
    await grant('hrChennai', ['obj.asset.view'], { scopeType: 'location', locationId: ids.maa });
    await grant('hrChennai', ['analytics.reports.build'], { scopeType: 'tenant' });
    for (const who of ['hrAll', 'hrChennai', 'noKey'] as Who[]) await login(who);
    // Bengaluru: 5 laptops at 1000 and 2 phones at 300; Chennai: 2 laptops at 1000. All added in May 2026.
    const add = async (site: string, kind: string, cost: number, i: number) =>
      (await api('hrAll', 'post', '/objects/asset/records').send({ values: { tag: `T${i}-${run}`, site, kind, cost, band: kind, allowance: 77777 } }).expect(201)).body.id as string;
    const made: string[] = [];
    let i = 0;
    for (const [site, kind, cost, n] of [[ids.blr, 'laptop', 1000, 5], [ids.blr, 'phone', 300, 2], [ids.maa, 'laptop', 1000, 2]] as const)
      for (let k = 0; k < n; k++) made.push(await add(site, kind, cost, i++));
    await inA((tx) => tx.$executeRawUnsafe(`UPDATE custom_records SET created_at = '2026-05-10T06:00:00Z' WHERE id IN (${made.map((x) => `'${x}'`).join(',')})`));
    await api('adminB', 'post', '/objects').send({ key: 'other', label: 'other', pluralLabel: 'others', scopeModel: 'entity' }).expect(201);
  }, 400_000);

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

  it('the object view key opens the builder with that object only; restricted objects and other fields are never offered', async () => {
    const cat = (await api('hrAll', 'get', '/analytics/reports/builder').expect(200)).body;
    expect(cat.sources.map((s: { key: string }) => s.key)).toEqual(['object:asset']);
    const s = cat.sources[0];
    expect(s.measures.map((m: { key: string }) => m.key).sort()).toEqual(['object.asset.records', 'object.asset.sum.cost']);
    expect(s.rows).toBe(false);
    const cols = s.columns.map((c: { key: string }) => c.key);
    expect(cols).toContain('objf:asset.kind');
    expect(cols).not.toContain('objf:asset.band'); // Confidential
    expect(JSON.stringify(cat)).not.toContain('allowance'); // Personal
    expect(JSON.stringify(cat)).not.toContain('77777');
    // Negative: no report key and no object key: no report screens; another company never sees A's object.
    await api('noKey', 'get', '/analytics/reports/builder').expect(403);
    expect((await api('adminB', 'get', '/analytics/reports/builder').expect(200)).body.sources.map((x: { key: string }) => x.key)).not.toContain('object:asset');
  });

  it('figures through the object scope; small groups show no number; grouping by a choice field', async () => {
    const all = await runPlan('hrAll', {});
    expect(all.total.values).toEqual({ 'object.asset.records': 9, 'object.asset.sum.cost': 7600 });
    const g = groups(await runPlan('hrAll', { groupBy: ['objf:asset.kind'] }));
    expect(g.Phone).toBeUndefined(); // 2 records: under the minimum
    expect(JSON.stringify(g)).not.toContain('600');
    // Chennai's scope: 2 records, under the minimum: no number.
    const maa = await runPlan('hrChennai', {});
    expect(maa.total.hidden).toBe(true);
    expect(JSON.stringify(maa)).not.toContain('2000');
    // The System Admin reads every object company-wide.
    expect((await runPlan('admin', {})).total.values).toEqual({ 'object.asset.records': 9, 'object.asset.sum.cost': 7600 });
  });

  it('part 6 review: an object source is sized from its records before its month-ends are built; a huge one is refused', async () => {
    const size = jest.spyOn(reportsDb, 'runSize');
    try {
      await runPlan('hrAll', { measures: ['object.asset.records'] });
      // 9 records in scope, each once on May's one month-end: at least 9 + 9 rows, sized on screen (not queued).
      expect(size).toHaveBeenCalledTimes(1);
      expect(size.mock.calls[0]![0]).toBeGreaterThanOrEqual(18);
      expect(size.mock.calls[0]![1]).toBe('screen');
      size.mockReturnValueOnce('refuse');
      expect((await runPlan('hrAll', { measures: ['object.asset.records'] }, 400)).message).toMatch(/^This report is too large \(about [\d,]+ thousand rows\)/);
    } finally {
      size.mockRestore();
    }
  });

  it('negative: Personal or Confidential fields, a restricted object, another company, rows', async () => {
    await runPlan('hrAll', { groupBy: ['objf:asset.band'] }, 400);
    await runPlan('hrAll', { groupBy: ['objf:asset.allowance'] }, 400);
    await runPlan('hrAll', { measures: ['object.asset.sum.allowance'] }, 400);
    await runPlan('hrAll', { source: 'object:vault', measures: ['object.vault.records'] }, 400);
    await runPlan('adminB', {}, 400);
    await runPlan('hrAll', { kind: 'detail', measures: [], columns: ['entity'] }, 403);
  });

  it('field access: a field hidden from the viewer cannot be a grouping or a figure', async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    for (const field of ['kind', 'cost'])
      expect((await api('admin', 'post', '/access/field-access/changes').send({ field: `obj:asset.${field}`, audience: `role:${ids.hrAllRole}`, level: 'hidden', reach: 'own', reason: 'Stores only.' }).expect(201)).body.status).toBe('applied');
    expect((await runPlan('hrAll', { measures: ['object.asset.records'], groupBy: ['objf:asset.kind'] }, 400)).message).toMatch(/can't use Kind in a report/);
    expect((await runPlan('hrAll', {}, 400)).message).toMatch(/can't use cost in a report/);
    // The record count without those fields still runs.
    expect((await runPlan('hrAll', { measures: ['object.asset.records'] })).total.values).toEqual({ 'object.asset.records': 9 });
  });
});
