import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// Platform tools group 3 (Settings 1.8 Policies, rules & automations) against the real database (forced RLS, the app
// role): the company-wide rules API for System admins (org.settings.manage).
//  part 1  PLT-35 automations: every module's automations with 30 days of runs and failures, the record with its
//          run log, a dry run that changes nothing, pause and resume (versioned, audited); others 403, another
//          company 404.

jest.setTimeout(300_000);

describe('Platform tools group 3: rules admin', () => {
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
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rla-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RLA Org ${k}`, slug: `rla-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['admin', 'emp', 'adminB'] as Who[]) {
      const k = who === 'adminB' ? 'B' : 'A';
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@rla-${run}.test`, name: `${who} ${run}`, passwordHash, role: who === 'emp' ? 'panel' : 'org_admin' } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@rla-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    // A Service Desk automation (draft) with a week of runs: 3 done, 1 failed, 2 skipped.
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const rule = await tx.rule.create({ data: { ...o, ownerModule: 'desk', recordType: 'desk.ticket', scopeId: randomUUID(), name: `Assign laptop tickets ${run}`, status: 'active', createdBy: users.admin } });
      ids.rule = rule.id;
      await tx.ruleVersion.create({ data: { ...o, ruleId: rule.id, version: 1, trigger: { type: 'created' }, condition: { id: 'g0', join: 'and', items: [] }, actions: [{ type: 'add_tag', tag: 'laptop' }], createdBy: users.admin } });
      const at = (h: number) => new Date(Date.now() - h * 3_600_000);
      for (const [outcome, h] of [['matched', 1], ['matched', 5], ['matched', 30], ['failed', 2], ['not_matched', 3], ['not_matched', 4]] as const) {
        await tx.automationRun.create({ data: { ...o, ruleId: rule.id, ruleVersion: 1, recordType: 'desk.ticket', recordId: randomUUID(), trigger: 'created', chainId: randomUUID(), outcome, at: at(h), ...(outcome === 'failed' ? { error: 'The team no longer exists.' } : {}) } });
      }
    });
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

  // ------------------------------------------------------------------------------------------ part 1

  it('PLT-35: the list across modules with 30 days of runs and failures; a failure in 7 days shows Failing', async () => {
    const body = (await api('admin', 'get', '/rules/automations').expect(200)).body;
    const a = body.items.find((x: { id: string }) => x.id === ids.rule);
    expect(a).toMatchObject({ name: `Assign laptop tickets ${run}`, module: 'Service Desk', trigger: 'A ticket is raised', status: 'Failing', runs30: 3, failures: 1, owner: `admin ${run}`, version: 1 });
    expect(a.lastRun).toEqual(expect.any(String));
    expect(body.runsToday).toEqual(expect.any(Number));
  });

  it('PLT-35: the record (read-only condition, run log), a dry run that changes nothing, pause and resume', async () => {
    const d = (await api('admin', 'get', `/rules/automations/${ids.rule}`).expect(200)).body;
    expect(d).toMatchObject({ id: ids.rule, status: 'active', trigger: 'A ticket is raised', actions: ['add_tag'], owner: `admin ${run}` });
    expect(d.runs).toHaveLength(6);
    // A run on a ticket that is not there (or private) shows that it ran, never the record.
    expect(d.runs.every((r: { record: string | null }) => r.record === null)).toBe(true);
    expect(d.runs.find((r: { outcome: string }) => r.outcome === 'failed').error).toBe('The team no longer exists.');
    const before = await inA((tx) => tx.automationRun.count({ where: { ruleId: ids.rule } }));
    const dry = (await api('admin', 'post', `/rules/automations/${ids.rule}/dry-run`).expect(200)).body;
    expect(dry).toEqual({ checked: 0, matched: 0, records: [] });
    expect(await inA((tx) => tx.automationRun.count({ where: { ruleId: ids.rule } }))).toBe(before);
    expect((await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'paused', version: 1 }).expect(200)).body).toMatchObject({ status: 'paused', version: 2 });
    // A stale version is refused; resume with the new one.
    await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'active', version: 1 }).expect(409);
    await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'active', version: 2 }).expect(200);
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { entityType: 'rule', entityId: ids.rule }, orderBy: { createdAt: 'asc' } }));
    expect(audits.map((x) => x.action)).toEqual(['rule.paused', 'rule.active']);
  });

  it('negative PLT-35: no settings key 403; another company and an unknown id 404; a bad status 400', async () => {
    await api('emp', 'get', '/rules/automations').expect(403);
    await api('emp', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'paused', version: 3 }).expect(403);
    expect((await api('adminB', 'get', '/rules/automations').expect(200)).body.items).toEqual([]);
    await api('adminB', 'get', `/rules/automations/${ids.rule}`).expect(404);
    await api('adminB', 'post', `/rules/automations/${ids.rule}/dry-run`).expect(404);
    await api('admin', 'get', `/rules/automations/${randomUUID()}`).expect(404);
    await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'retired', version: 3 }).expect(400);
  });
});
