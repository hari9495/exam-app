import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { bootAdminApp } from './dual-app';
import { EmailService } from '../src/email/email.service';
import { markSteppedUp } from './fixtures/step-up';

// Proctoring part 2 (PRC-12, PRC-15; answers 3189-3203), against the real database (forced RLS, app role): the
// proctoring settings page saves the company's asmt.* settings with the assessments settings key only, within the
// registry's values; the company audit view's Proctoring area lists the company's own proctoring actions, never
// another company's, and needs audit.view.
describe('Proctoring settings and the proctoring audit view', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  const token: Record<string, string> = {};
  const users: Record<string, string> = {};
  const org: Record<string, string> = {};
  let planId = '';
  const api = (who: string, method: 'get' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const put = (who: string, key: string, value: string) => api(who, 'put', '/org/settings').send({ key, value, scopeType: 'tenant' });
  type Entry = { action: string; actor: string };

  beforeAll(async () => {
    app = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }));
    prisma = app.get(PrismaService);
    tenantPrisma = app.get(TenantPrismaService);
    const passwordHash = await argon2.hash(PASSWORD);
    planId = (await prisma.plan.create({ data: { name: `prc2-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B']) {
      const slug = `prc2-${k.toLowerCase()}-${run}`;
      org[k] = (await prisma.organization.create({ data: { name: `PRC2 ${k} ${run}`, slug, planId } })).id;
      const at = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org[k]!, isSuperAdmin: false }, fn);
      // owner: the assessments settings key; writer: tests only; auditor: audit.view only.
      const people: [string, string[]][] = [['owner', ['assessments.settings.manage']], ['writer', ['asmt.test.manage']], ['auditor', ['audit.view']]];
      for (const [who, keys] of people) {
        const permissionProfileId = (await at((tx) => tx.permissionProfile.create({ data: { organizationId: org[k]!, name: `${who}-${k}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
        const email = `${who}-${k.toLowerCase()}-${run}@prc2.test`;
        const id = `${who}${k}`;
        users[id] = (await at((tx) => tx.user.create({ data: { organizationId: org[k]!, email, name: `${who} ${k} ${run}`, passwordHash, role: 'panel', permissionProfileId } }))).id;
        token[id] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: slug, email, password: PASSWORD }).expect(200)).body.accessToken;
        await markSteppedUp(tenantPrisma, token[id]!);
      }
      // A proctoring action and an unrelated one in each company.
      await at(async (tx) => {
        await tx.auditLog.create({ data: { organizationId: org[k]!, actorUserId: users[`owner${k}`]!, actorName: `owner ${k} ${run}`, action: 'asmt.evidence.viewed', entityType: 'attempt', entityId: randomUUID() } });
        await tx.auditLog.create({ data: { organizationId: org[k]!, actorUserId: users[`owner${k}`]!, actorName: `owner ${k} ${run}`, action: 'attempt.paused', entityType: 'attempt', entityId: randomUUID() } });
        await tx.auditLog.create({ data: { organizationId: org[k]!, actorUserId: users[`owner${k}`]!, actorName: `owner ${k} ${run}`, action: 'expense.claim_submitted', entityType: 'expense' } });
        // The system settling an attempt is not a proctoring action.
        await tx.auditLog.create({ data: { organizationId: org[k]!, action: 'attempt.settled', entityType: 'attempt', entityId: randomUUID() } });
      });
    }
  }, 180_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
      })
      .catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  describe('PRC-12 proctoring settings', () => {
    it('the assessments settings key reads and saves the company default mode and keep time', async () => {
      await put('ownerA', 'asmt.proctor_mode', 'record').expect(200);
      await put('ownerA', 'asmt.retention', '90').expect(200);
      const overrides = (await api('ownerA', 'get', '/org/settings').expect(200)).body.overrides as { key: string; scopeType: string; value: unknown }[];
      const company = Object.fromEntries(overrides.filter((o) => o.scopeType === 'tenant').map((o) => [o.key, String(o.value)]));
      expect(company['asmt.proctor_mode']).toBe('record');
      expect(company['asmt.retention']).toBe('90');
    });

    it('negative: a value outside the registry is refused; a test writer without the key cannot save', async () => {
      await put('ownerA', 'asmt.proctor_mode', 'live').expect(400);
      await put('ownerA', 'asmt.retention', '7').expect(400);
      await put('writerA', 'asmt.proctor_mode', 'open').expect(403);
      await api('writerA', 'get', '/org/settings').expect(403);
    });

    it('company B keeps its own default', async () => {
      const overrides = (await api('ownerB', 'get', '/org/settings').expect(200)).body.overrides as { key: string; scopeType: string }[];
      expect(overrides.some((o) => o.key === 'asmt.proctor_mode')).toBe(false);
    });
  });

  describe('PRC-15 the proctoring audit view', () => {
    it("lists only the company's own proctoring actions", async () => {
      const a = (await api('auditorA', 'get', '/payroll/audit?area=proctoring').expect(200)).body.entries as Entry[];
      expect(a.map((e) => e.action)).toEqual(expect.arrayContaining(['asmt.evidence.viewed', 'attempt.paused']));
      expect(a.every((e) => /^(asmt|attempt|accommodation)\./.test(e.action))).toBe(true);
      expect(a.some((e) => e.action === 'attempt.settled')).toBe(false);
      expect(a.some((e) => e.actor === `owner B ${run}`)).toBe(false);
    });

    it('negative: company B never sees A; no audit.view, no list; an unknown area is refused', async () => {
      const b = (await api('auditorB', 'get', '/payroll/audit?area=proctoring').expect(200)).body.entries as Entry[];
      expect(b.length).toBeGreaterThanOrEqual(2);
      expect(b.some((e) => e.actor === `owner A ${run}`)).toBe(false);
      await api('ownerA', 'get', '/payroll/audit?area=proctoring').expect(403);
      await api('writerA', 'get', '/payroll/audit?area=proctoring').expect(403);
      await api('auditorA', 'get', '/payroll/audit?area=proctors').expect(400);
    });
  });
});
