import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// 3044 (PLT-31, Time › Policies) against the real database (forced RLS, the app role): the data the policies page reads.
// The company settings (values for the whole company and for places, dated ones), the newest change of each key
// (history `latest`), changes waiting for a second person; read by HR's settings key and HR's leave admins, never by an
// employee; another company sees none of it.

jest.setTimeout(300_000);

describe('3044: Time & Leave policy points', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'admin2' | 'leaveAdmin' | 'emp' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const KEYS = 'leave.year_start_month,roster.max_daily_hours,roster.max_weekly_hours,leave.notice_days.default';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `pp-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `PP Org ${k}`, slug: `pp-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const leaveProfile = await tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `pp-leave-${run}`, permissionsJson: JSON.stringify(['leave.settings.manage']) } }));
    for (const [who, k, role] of [['admin', 'A', 'org_admin'], ['admin2', 'A', 'org_admin'], ['leaveAdmin', 'A', 'panel'], ['emp', 'A', 'panel'], ['adminB', 'B', 'org_admin']] as [Who, 'A' | 'B', string][]) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@pp-${run}.test`, name: `${who} ${run}`, passwordHash, role, ...(who === 'leaveAdmin' ? { permissionProfileId: leaveProfile.id } : {}) } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@pp-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, async (tx) => {
      ids.entity = (await tx.legalEntity.create({ data: { organizationId: org.A.id, name: `PP Foods ${run}`, shortName: `PP-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { organizationId: org.A.id, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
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

  it('the page data: values for the company and a place, and the newest change of each key (latest)', async () => {
    await api('admin', 'put', '/org/settings').send({ key: 'leave.year_start_month', scopeType: 'tenant', value: '4' }).expect(200);
    await api('admin', 'put', '/org/settings').send({ key: 'roster.max_daily_hours', scopeType: 'location', scopeId: ids.loc, value: '8' }).expect(200);
    await api('admin2', 'put', '/org/settings').send({ key: 'leave.year_start_month', scopeType: 'tenant', value: '1' }).expect(200);
    const s = (await api('admin', 'get', '/org/settings').expect(200)).body;
    const mine = s.overrides.filter((o: { key: string }) => ['leave.year_start_month', 'roster.max_daily_hours'].includes(o.key));
    expect(mine).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'leave.year_start_month', scopeType: 'tenant', value: '1' }),
        expect.objectContaining({ key: 'roster.max_daily_hours', scopeType: 'location', scopeId: ids.loc, value: '8' }),
      ]),
    );
    const latest = (await api('admin', 'get', `/org/settings/history?keys=${KEYS}&latest=1`).expect(200)).body;
    // One row a key, the newest: admin2 changed the leave year last; keys never changed have none.
    expect(latest.map((r: { key: string; by: string }) => [r.key, r.by]).sort()).toEqual([
      ['leave.year_start_month', `admin2 ${run}`],
      ['roster.max_daily_hours', `admin ${run}`],
    ]);
    // Without `latest`, every change (both changes of the leave year).
    const all = (await api('admin', 'get', `/org/settings/history?keys=${KEYS}`).expect(200)).body;
    expect(all.filter((r: { key: string }) => r.key === 'leave.year_start_month')).toHaveLength(2);
  });

  it('scope: HR\'s leave admins read it; an employee does not; another company sees none of it', async () => {
    await api('leaveAdmin', 'get', '/org/settings').expect(200);
    expect((await api('leaveAdmin', 'get', `/org/settings/history?keys=${KEYS}&latest=1`).expect(200)).body).toHaveLength(2);
    await api('emp', 'get', '/org/settings').expect(403);
    await api('emp', 'get', `/org/settings/history?keys=${KEYS}&latest=1`).expect(403);
    const b = (await api('adminB', 'get', '/org/settings').expect(200)).body;
    expect(b.overrides.some((o: { scopeId: string }) => o.scopeId === ids.loc)).toBe(false);
    expect(b.overrides.some((o: { key: string }) => o.key === 'leave.year_start_month')).toBe(false);
    expect((await api('adminB', 'get', `/org/settings/history?keys=${KEYS}&latest=1`).expect(200)).body).toEqual([]);
  });

  it('negative: a bad latest value, an unknown key and too many keys are refused', async () => {
    await api('admin', 'get', `/org/settings/history?keys=${KEYS}&latest=yes`).expect(400);
    await api('admin', 'get', '/org/settings/history?keys=leave.not_a_setting&latest=1').expect(400);
    const many = Array.from({ length: 301 }, (_, i) => `k${i}`).join(',');
    await api('admin', 'get', `/org/settings/history?keys=${many}&latest=1`).expect(400);
  });
});
