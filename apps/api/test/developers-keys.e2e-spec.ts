import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { bootAdminApp } from './dual-app';
import { EmailService } from '../src/email/email.service';
import { markSteppedUp } from './fixtures/step-up';

// Platform tools group 7 part 1 (PLT-15 Developers), against the real database: named API keys are shown once and kept
// only as a hash; a key carries only what its maker holds; rotate and revoke stop the old key at once; every change asks
// for the security key, is refused while acting for someone else and is audited; another company sees nothing; a key
// reads only within its scopes; the webhook replay is for failed deliveries only.
describe('PLT-15: company API keys and the webhook replay', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  const token: Record<string, string> = {};
  const users: Record<string, string> = {};
  const org: Record<'A' | 'B', string> = { A: '', B: '' };
  let planId = '';
  const api = (who: string, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const withKey = (key: string, path: string) => request(server()).get(`/api/v1${path}`).set('Authorization', `Bearer ${key}`);
  const sup = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(SUPER, fn);
  type Made = { id: string; key: string; prefix: string };

  beforeAll(async () => {
    app = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }));
    prisma = app.get(PrismaService);
    tenantPrisma = app.get(TenantPrismaService);
    const passwordHash = await argon2.hash(PASSWORD);
    planId = (await prisma.plan.create({ data: { name: `devk-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const slugs: Record<'A' | 'B', string> = { A: `devka-${run}`, B: `devkb-${run}` };
    for (const k of ['A', 'B'] as const) org[k] = (await prisma.organization.create({ data: { name: `DevK ${k} ${run}`, slug: slugs[k], planId } })).id;
    // it: Integrations and the exam key only (no candidate key); itCold: no security key yet; panel: no integration key.
    const people: [string, 'A' | 'B', string, boolean, string[]?][] = [
      ['admin', 'A', 'org_admin', true],
      ['it', 'A', 'panel', true, ['integration.manage', 'exam:manage']],
      ['itCold', 'A', 'panel', false, ['integration.manage', 'exam:manage']],
      ['panel', 'A', 'panel', true],
      ['adminB', 'B', 'org_admin', true],
    ];
    for (const [who, k, role, stepped, keys] of people) {
      const email = `${who}-${run}@devk.test`;
      const permissionProfileId = keys ? (await tenantPrisma.forTenant({ organizationId: org[k], isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: org[k], name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k], isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k], email, name: who, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: slugs[k], email, password: PASSWORD }).expect(200)).body.accessToken;
      if (stepped) await markSteppedUp(tenantPrisma, token[who]!);
    }
  }, 120_000);

  afterAll(async () => {
    await sup(async (tx) => {
      const u = Object.values(users);
      await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
      await tx.session.deleteMany({ where: { userId: { in: u } } });
      await tx.organization.deleteMany({ where: { id: { in: [org.A, org.B] } } });
      await tx.user.deleteMany({ where: { id: { in: u } } });
    }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('shown once, kept as a hash and prefix only; listed without the secret; audited', async () => {
    const made = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: '  Exams export  ', scopes: ['exams.read'], days: 90 }).expect(201)).body as Made;
    expect(made.key).toMatch(/^yx_live_[A-Za-z0-9_-]{43}$/);
    expect(made.prefix).toBe(made.key.slice(0, 14));
    const row = await sup((tx) => tx.apiKey.findUniqueOrThrow({ where: { id: made.id } }));
    expect(row).toMatchObject({ name: 'Exams export', keyHash: createHash('sha256').update(made.key).digest('hex'), scopes: ['exams.read'] });
    expect(JSON.stringify(row)).not.toContain(made.key);
    const list = (await api('admin', 'get', '/organizations/integrations/api-keys').expect(200)).body as { keys: { id: string; status: string }[] };
    expect(list.keys.find((k) => k.id === made.id)).toMatchObject({ status: 'active' });
    expect(JSON.stringify(list)).not.toContain(made.key);
    expect(await sup((tx) => tx.auditLog.count({ where: { action: 'integration.api_key.created', entityId: made.id, actorUserId: users.admin } }))).toBe(1);
  });

  it('a key reads only within its scopes, for its own company', async () => {
    const made = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Exams only', scopes: ['exams.read'], days: 30 }).expect(201)).body as Made;
    await withKey(made.key, '/public/exams').expect(200);
    expect((await withKey(made.key, '/public/candidates').expect(403)).body.message).toMatch(/candidates.read/);
    await withKey(`${made.key}x`, '/public/exams').expect(401);
    expect((await sup((tx) => tx.apiKey.findUniqueOrThrow({ where: { id: made.id } }))).lastUsedAt).not.toBeNull();
  });

  it('least privilege: a key never carries more than its maker holds', async () => {
    const r = await api('it', 'post', '/organizations/integrations/api-keys').send({ name: 'Candidates sync', scopes: ['candidates.read'], days: 30 }).expect(403);
    expect(r.body.message).toMatch(/more than you hold: candidates.read/);
    await api('it', 'post', '/organizations/integrations/api-keys').send({ name: 'Exam results', scopes: ['exams.read', 'invitations.read'], days: 30 }).expect(201);
  });

  it('refuses a bad key request: no scope, an unknown scope, a key for ever, no name', async () => {
    for (const body of [
      { name: 'x1', scopes: [], days: 30 },
      { name: 'x2', scopes: ['payroll-write'], days: 30 },
      { name: 'x3', scopes: ['exams.read'], days: 0 },
      { name: 'x4', scopes: ['exams.read'], days: 3650 },
      { name: ' ', scopes: ['exams.read'], days: 30 },
    ])
      await api('admin', 'post', '/organizations/integrations/api-keys').send(body).expect(400);
  });

  it('rotate: the new key works at once and the old one stops; revoke stops a key; both audited and final', async () => {
    const old = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Rotating', scopes: ['exams.read'], days: 180 }).expect(201)).body as Made;
    const next = (await api('admin', 'post', `/organizations/integrations/api-keys/${old.id}/rotate`).expect(201)).body as Made;
    expect(next.key).not.toBe(old.key);
    await withKey(old.key, '/public/exams').expect(401);
    await withKey(next.key, '/public/exams').expect(200);
    expect(await sup((tx) => tx.apiKey.findUniqueOrThrow({ where: { id: next.id } }))).toMatchObject({ rotatedFrom: old.id, name: 'Rotating', scopes: ['exams.read'] });
    await api('admin', 'post', `/organizations/integrations/api-keys/${old.id}/rotate`).expect(409);
    await api('admin', 'post', `/organizations/integrations/api-keys/${next.id}/revoke`).expect(201);
    await withKey(next.key, '/public/exams').expect(401);
    await api('admin', 'post', `/organizations/integrations/api-keys/${next.id}/revoke`).expect(409);
    expect(await sup((tx) => tx.auditLog.count({ where: { action: { in: ['integration.api_key.rotated', 'integration.api_key.revoked'] }, actorUserId: users.admin, entityId: { in: [next.id] } } }))).toBe(2);
    // The database refuses to bring a revoked key back or change its scopes.
    await expect(sup((tx) => tx.apiKey.update({ where: { id: next.id }, data: { revokedAt: null } }))).rejects.toThrow(/stays revoked/);
    await expect(sup((tx) => tx.apiKey.update({ where: { id: old.id }, data: { scopes: ['candidates.read'] } }))).rejects.toThrow(/never changes/);
  });

  it('an expired key is refused', async () => {
    const made = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Short', scopes: ['exams.read'], days: 30 }).expect(201)).body as Made;
    // Made a year ago for 30 days (the table refuses a changed last day, so make the row as it would stand then).
    const k2 = `yx_live_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '').slice(0, 11)}`;
    await sup((tx) => tx.apiKey.create({ data: { organizationId: org.A, name: 'Old one', prefix: k2.slice(0, 14), keyHash: createHash('sha256').update(k2).digest('hex'), scopes: ['exams.read'], expiresAt: new Date(Date.now() - 86_400_000) } }));
    await withKey(k2, '/public/exams').expect(401);
    await withKey(made.key, '/public/exams').expect(200);
  });

  it('negative: no Integrations key, no security key, acting for someone, or another company', async () => {
    await api('panel', 'get', '/organizations/integrations/api-keys').expect(403);
    await api('panel', 'post', '/organizations/integrations/api-keys').send({ name: 'Nope', scopes: ['exams.read'], days: 30 }).expect(403);
    expect((await api('itCold', 'post', '/organizations/integrations/api-keys').send({ name: 'Cold', scopes: ['exams.read'], days: 30 }).expect(403)).body.code).toBe('STEP_UP_REQUIRED');
    const mine = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Company A', scopes: ['exams.read'], days: 30 }).expect(201)).body as Made;
    const listB = (await api('adminB', 'get', '/organizations/integrations/api-keys').expect(200)).body as { keys: { id: string }[] };
    expect(listB.keys.some((k) => k.id === mine.id)).toBe(false);
    await api('adminB', 'post', `/organizations/integrations/api-keys/${mine.id}/revoke`).expect(404);
    await api('adminB', 'post', `/organizations/integrations/api-keys/${mine.id}/rotate`).expect(404);
    await withKey(mine.key, '/public/exams').expect(200);
  });

  it('webhook replay: only a failed delivery of this company, audited; a test needs an address', async () => {
    await api('admin', 'post', '/organizations/integrations/webhook/test').expect(409);
    const [failed, ok] = await sup(async (tx) => [
      await tx.webhookDelivery.create({ data: { organizationId: org.A, eventType: 'invitation.created', payloadJson: '{}', status: 'failed' } }),
      await tx.webhookDelivery.create({ data: { organizationId: org.A, eventType: 'invitation.created', payloadJson: '{}', status: 'delivered' } }),
    ]);
    await api('admin', 'post', `/organizations/integrations/webhook-deliveries/${failed.id}/replay`).expect(409); // no address yet
    await sup((tx) => tx.organization.update({ where: { id: org.A }, data: { webhookUrl: 'https://example.com/hooks/devk' } }));
    await api('admin', 'post', `/organizations/integrations/webhook-deliveries/${ok.id}/replay`).expect(409);
    await api('adminB', 'post', `/organizations/integrations/webhook-deliveries/${failed.id}/replay`).expect(404);
    await api('panel', 'post', `/organizations/integrations/webhook-deliveries/${failed.id}/replay`).expect(403);
    await api('admin', 'post', `/organizations/integrations/webhook-deliveries/${failed.id}/replay`).expect(201);
    expect((await sup((tx) => tx.webhookDelivery.findUniqueOrThrow({ where: { id: failed.id } }))).status).not.toBe('failed');
    expect(await sup((tx) => tx.auditLog.count({ where: { action: 'integration.webhook.replayed', entityId: failed.id, actorUserId: users.admin } }))).toBe(1);
  });
});
