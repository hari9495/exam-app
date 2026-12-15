import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { bootAdminApp } from './dual-app';
import { EmailService } from '../src/email/email.service';
import { markSteppedUp } from './fixtures/step-up';
import { giveStaffRoles } from './fixtures/staff-roles';

// W-021 against the real database (forced RLS, app role): YX-SECOPS-05 vulnerability SLAs, YX-SECOPS-09 sub-processors
// announced 30 days ahead to every company's System Admins, YX-SEC-28 versioned legal documents with re-acceptance on a
// material change. Positive and negative.
describe('W-021: security registers and legal acceptance (YX-SECOPS-05, YX-SECOPS-09, YX-SEC-28)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  const token: Record<string, string> = {};
  const users: Record<string, string> = {};
  let orgA = '';
  let planId = '';
  const made = { vulns: [] as string[], subs: [] as string[], docs: [] as string[] };
  const api = (who: string, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who] ?? who}`);
  const dayIn = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  beforeAll(async () => {
    app = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }));
    prisma = app.get(PrismaService);
    tenantPrisma = app.get(TenantPrismaService);
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['staff', 'staffNoKey']) {
      const email = `${who.toLowerCase()}-${run}@platform.test`;
      users[who] = (await tenantPrisma.forTenant(SUPER, (tx) => tx.user.create({ data: { email, name: `Staff ${who}`, passwordHash, role: 'super_admin', organizationId: null } }))).id;
      await giveStaffRoles(users[who]!, who === 'staffNoKey' ? ['rules_editor'] : undefined);
      token[who] = (await request(server()).post('/api/v1/auth/platform/login').send({ email, password: PASSWORD }).expect(200)).body.accessToken;
      await markSteppedUp(tenantPrisma, token[who]!);
    }
    planId = (await prisma.plan.create({ data: { name: `w021-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const slug = `w021-a-${run}`;
    orgA = (await prisma.organization.create({ data: { name: `W021 A ${run}`, slug, planId } })).id;
    for (const who of ['adminA', 'empA']) {
      const email = `${who.toLowerCase()}-${run}@w021.test`;
      users[who] = (await tenantPrisma.forTenant({ organizationId: orgA, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: orgA, email, name: who, passwordHash, role: who === 'adminA' ? 'org_admin' : 'employee' } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: slug, email, password: PASSWORD }).expect(200)).body.accessToken;
    }
  }, 180_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        await tx.platformVulnerability.deleteMany({ where: { id: { in: made.vulns } } });
        await tx.platformSubProcessor.deleteMany({ where: { id: { in: made.subs } } });
        const ids = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: ids } } });
        await tx.session.deleteMany({ where: { userId: { in: ids } } });
      })
      .catch((e) => console.warn('cleanup', e));
    // The company goes with its acceptances (cascade); YukthiX documents published here stay (versions never change).
    await prisma.organization.delete({ where: { id: orgA } }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('YX-SECOPS-05: a recorded vulnerability gets its SLA fix-by time; closing needs a reason to accept; companies and keyless staff are refused', async () => {
    const v = (await api('staff', 'post', '/platform/security/vulnerabilities').send({ title: `Outdated library ${run}`, severity: 'critical', source: 'scan' }).expect(201)).body;
    made.vulns.push(v.id);
    expect(new Date(v.dueAt).getTime() - new Date(v.triagedAt).getTime()).toBe(72 * 3_600_000);
    await api('staff', 'post', '/platform/security/vulnerabilities').send({ title: 'x', severity: 'urgent', source: 'scan' }).expect(400);
    await api('staff', 'post', `/platform/security/vulnerabilities/${v.id}/close`).send({ status: 'accepted', note: 'meh' }).expect(400);
    expect((await api('staff', 'post', `/platform/security/vulnerabilities/${v.id}/close`).send({ status: 'fixed' }).expect(200)).body.status).toBe('fixed');
    await api('staff', 'post', `/platform/security/vulnerabilities/${v.id}/close`).send({ status: 'fixed' }).expect(409);
    await api('adminA', 'get', '/platform/security/vulnerabilities').expect(403);
    await api('staffNoKey', 'get', '/platform/security/vulnerabilities').expect(403);
  });

  it('YX-SECOPS-09: a sub-processor is announced at least 30 days ahead, the System Admins are told, and it is on the public list', async () => {
    const dto = { name: `Mailer ${run}`, purpose: 'Email delivery', location: 'India', dataCategories: 'work email addresses', assessedOn: dayIn(-5), effectiveOn: dayIn(10) };
    expect((await api('staff', 'post', '/platform/security/sub-processors').send(dto).expect(400)).body.message).toMatch(/30 days ahead/);
    const s = (await api('staff', 'post', '/platform/security/sub-processors').send({ ...dto, effectiveOn: dayIn(31) }).expect(201)).body;
    made.subs.push(s.id);
    await api('staff', 'post', '/platform/security/sub-processors').send({ ...dto, effectiveOn: dayIn(40) }).expect(409);
    const told = await tenantPrisma.forTenant({ organizationId: orgA, isSuperAdmin: false }, (tx) => tx.userNotification.findMany({ where: { recipientUserId: { in: [users.adminA!, users.empA!] }, entityId: s.id } }));
    expect(told.map((n) => n.recipientUserId)).toEqual([users.adminA]);
    const list = (await request(server()).get('/api/v1/public/sub-processors').expect(200)).body as { name: string; status: string }[];
    expect(list.find((r) => r.name === dto.name)).toMatchObject({ status: 'announced' });
    await api('adminA', 'post', '/platform/security/sub-processors').send({ ...dto, name: `Other ${run}`, effectiveOn: dayIn(31) }).expect(403);
  });

  it('YX-SEC-28: a person accepts the current terms; a material new version asks again, a non-material one only shows a banner', async () => {
    const pending = async (who: string) => (await api(who, 'get', '/legal/pending').expect(200)).body as { id: string; kind: string; required: boolean; banner: boolean; placeholder: boolean; action: string }[];
    const terms = (await pending('empA')).find((d) => d.kind === 'terms')!;
    expect(terms).toMatchObject({ required: true, action: 'accepted' });
    await api('empA', 'post', `/legal/documents/${terms.id}/accept`).expect(200);
    expect((await pending('empA')).some((d) => d.kind === 'terms')).toBe(false);
    // Append-only: recorded with the IP as a hash, audited; the app cannot change or delete it.
    const row = await tenantPrisma.forTenant({ organizationId: orgA, isSuperAdmin: false }, (tx) => tx.legalAcceptance.findFirstOrThrow({ where: { userId: users.empA, documentId: terms.id } }));
    expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
    await expect(tenantPrisma.forTenant({ organizationId: orgA, isSuperAdmin: false }, (tx) => tx.legalAcceptance.deleteMany({ where: { id: row.id } }))).rejects.toThrow();
    // A non-material version: a banner only.
    const v2 = (await api('staff', 'post', '/platform/legal-documents').send({ kind: 'terms', title: `Terms ${run}`, body: 'PLACEHOLDER: a small wording change for the test run.', material: false }).expect(201)).body;
    expect((await pending('empA')).find((d) => d.kind === 'terms')).toMatchObject({ id: v2.id, required: false, banner: true });
    // Accepting an old version once a newer one is out is refused.
    await api('adminA', 'post', `/legal/documents/${terms.id}/accept`).expect(409);
    // A material version: everyone accepts again before going on.
    const v3 = (await api('staff', 'post', '/platform/legal-documents').send({ kind: 'terms', title: `Terms ${run}`, body: 'PLACEHOLDER: a material change for the test run.', material: true }).expect(201)).body;
    expect((await pending('empA')).find((d) => d.kind === 'terms')).toMatchObject({ id: v3.id, required: true });
    // Only staff with the key publish.
    await api('adminA', 'post', '/platform/legal-documents').send({ kind: 'terms', title: 'Mine', body: 'Company A tries to publish YukthiX terms.', material: true }).expect(403);
    await api('staffNoKey', 'post', '/platform/legal-documents').send({ kind: 'terms', title: 'Mine', body: 'A rules editor tries to publish YukthiX terms.', material: true }).expect(403);
    await api('empA', 'post', `/legal/documents/${randomUUID()}/accept`).expect(404);
  });
});
