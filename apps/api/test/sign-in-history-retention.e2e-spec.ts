import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { SignInHistoryRetentionService } from '../src/auth/sign-in-history-retention.service';
import { markSteppedUp } from './fixtures/step-up';

// W-013 F-2, against the real database (forced RLS): ended sessions and login_events past the company's
// auth.sign_in_history.keep_days (365 by default, never less) are deleted nightly, each company in its own context,
// in batches, with the counts audited. Live sessions never go; the app itself still may not delete login_events.
describe('W-013 F-2: sign-in history retention', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let retention: SignInHistoryRetentionService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const runId = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  const DAY = 86_400_000;
  const ago = (days: number) => new Date(Date.now() - days * DAY);

  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Record<string, string> = {};
  const token: Record<string, string> = {};
  type Who = 'adminA' | 'adminB' | 'bea';
  const api = (who: Who, method: 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const ctx = (k: 'A' | 'B') => ({ organizationId: org[k].id, isSuperAdmin: false });
  const email = (who: string) => `${who}-${runId}@signinhist.test`;
  const tag = (s: string) => `${s}-${runId}`;

  /** An ended (revoked) or live session for `who`, last seen / revoked `days` ago. */
  const session = (k: 'A' | 'B', who: Who, days: number, live = false) =>
    tenantPrisma.forTenant(ctx(k), (tx) =>
      tx.session.create({
        data: {
          organizationId: org[k].id, userId: users[who]!, method: 'password', idleTimeoutSeconds: 1800, userAgent: tag(`d${days}${live ? 'live' : ''}`),
          createdAt: ago(days + 1), lastSeenAt: ago(days), idleExpiresAt: live ? ago(-1) : ago(days), absoluteExpiresAt: live ? ago(-1) : ago(days),
          revokedAt: live ? null : ago(days), revokedReason: live ? null : 'signed_out',
        },
      }),
    ).then((s) => s.id);
  const event = (k: 'A' | 'B' | null, days: number, label: string) =>
    tenantPrisma.forTenant(k ? ctx(k) : SUPER, (tx) =>
      tx.loginEvent.create({ data: { organizationId: k ? org[k].id : null, identifier: tag(label), result: 'failed', method: 'password', createdAt: ago(days) } }),
    );
  const sessionsLeft = (k: 'A' | 'B') =>
    tenantPrisma.forTenant(SUPER, (tx) => tx.session.findMany({ where: { organizationId: org[k].id, userAgent: { endsWith: `-${runId}` } }, select: { userAgent: true } })).then((r) => r.map((s) => s.userAgent!.replace(`-${runId}`, '')).sort());
  const eventsLeft = (k: 'A' | 'B' | null) =>
    tenantPrisma.forTenant(SUPER, (tx) => tx.loginEvent.findMany({ where: { organizationId: k ? org[k].id : null, identifier: { endsWith: `-${runId}` } }, select: { identifier: true } })).then((r) => r.map((e) => e.identifier!.replace(`-${runId}`, '')).sort());
  const audits = (k: 'A' | 'B') => tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org[k].id, action: 'auth.sign_in_history.purged' } }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn().mockResolvedValue({ success: true }) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    retention = moduleRef.get(SignInHistoryRetentionService);

    planId = (await prisma.plan.create({ data: { name: `signinhist-plan-${runId}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Org ${k}`, slug: `signinhist-${k.toLowerCase()}-${runId}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [['adminA', 'A', 'org_admin'], ['adminB', 'B', 'org_admin'], ['bea', 'B', 'panel']];
    for (const [name, k, role] of roster) {
      users[name] = (await tenantPrisma.forTenant(ctx(k), (tx) => tx.user.create({ data: { organizationId: org[k].id, email: email(name), name, passwordHash, role } }))).id;
      token[name] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: email(name), password: PASSWORD }).expect(200)).body.accessToken;
    }
    await session('A', 'adminA', 400);
    await session('A', 'adminA', 300);
    await session('A', 'adminA', 400, true);
    await event('A', 400, 'a400');
    await event('A', 300, 'a300');
    await session('B', 'bea', 400);
    await event('B', 400, 'b400');
  }, 240_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        await tx.refreshToken.deleteMany({ where: { userId: { in: Object.values(users) } } });
        await tx.session.deleteMany({ where: { userId: { in: Object.values(users) } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: Object.values(users) } } });
      })
      .catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('negative: the app itself may not delete the sign-in log; the purge refuses under a year or an unbounded batch', async () => {
    await expect(tenantPrisma.forTenant(ctx('A'), (tx) => tx.loginEvent.deleteMany({ where: { organizationId: org.A.id } }))).rejects.toThrow();
    await expect(tenantPrisma.forTenant(ctx('A'), (tx) => tx.$queryRaw`SELECT * FROM purge_sign_in_history(364, 100)`)).rejects.toThrow(/at least 365 days/);
    await expect(tenantPrisma.forTenant(ctx('A'), (tx) => tx.$queryRaw`SELECT * FROM purge_sign_in_history(365, 0)`)).rejects.toThrow(/1 to 10000 rows/);
    expect(await eventsLeft('A')).toEqual(['a300', 'a400']);
  });

  it("by default (365 days) the 400-day-old ended session and log row go in batches; 300 days and the live session stay; audited; company B untouched", async () => {
    await event('A', 401, 'a401'); // two old log rows, so a batch of 1 needs more than one round
    expect(await retention.prune([org.A.id], 1)).toBe(3);
    expect(await sessionsLeft('A')).toEqual(['d300', 'd400live']);
    expect(await eventsLeft('A')).toEqual(['a300']);
    expect(await sessionsLeft('B')).toEqual(['d400']);
    expect(await eventsLeft('B')).toEqual(['b400']);
    const [a] = await audits('A');
    expect(JSON.parse(a!.metadataJson!)).toMatchObject({ sessions: 1, events: 2, days: 365 });
    // A rerun deletes nothing and audits nothing more.
    expect(await retention.prune([org.A.id])).toBe(0);
    expect(await audits('A')).toHaveLength(1);
  });

  it('a company keeping two years keeps its 400-day-old rows; only the access admin sets it; under a year is refused', async () => {
    await markSteppedUp(tenantPrisma, token.adminB!);
    expect((await api('bea', 'put', '/org/settings').send({ key: 'auth.sign_in_history.keep_days', scopeType: 'tenant', value: '730' })).status).toBe(403);
    await api('adminB', 'put', '/org/settings').send({ key: 'auth.sign_in_history.keep_days', scopeType: 'tenant', value: '180' }).expect(400);
    await api('adminB', 'put', '/org/settings').send({ key: 'auth.sign_in_history.keep_days', scopeType: 'tenant', value: '730' }).expect(200);
    expect(await retention.prune([org.B.id])).toBe(0);
    expect(await sessionsLeft('B')).toEqual(['d400']);
    expect(await eventsLeft('B')).toEqual(['b400']);
    expect(await audits('B')).toHaveLength(0);
  });

  it("the platform's own rows (no company) are purged in the platform context only, never a company's", async () => {
    await event(null, 400, 'p400');
    await event('A', 402, 'a402');
    await tenantPrisma.forTenant(SUPER, (tx) => tx.$queryRaw`SELECT * FROM purge_sign_in_history(365, 10000)`);
    expect(await eventsLeft(null)).toEqual([]);
    expect(await eventsLeft('A')).toEqual(['a300', 'a402']);
  });
});
