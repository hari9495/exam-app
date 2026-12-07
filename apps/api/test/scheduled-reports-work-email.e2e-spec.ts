import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { bootAdminApp } from './dual-app';
import { EmailService } from '../src/email/email.service';
import { ScheduledReportsService } from '../src/scheduled-reports/scheduled-reports.service';

// Security review 3106: the weekly hiring digest goes only to the work email of each recipient's employee record (a
// login's own email may be personal). A recipient without one is skipped; with nobody left, nothing is sent or stamped.
describe('Weekly hiring digest: work emails only', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const run = randomUUID().slice(0, 8);
  const sent: { to: string; subject: string }[] = [];
  const org: Record<string, string> = {};
  const users: Record<string, string> = {};
  let planId = '';
  const inOrg = <T>(o: string, fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);

  beforeAll(async () => {
    app = await bootAdminApp((b) => b.overrideProvider(EmailService).useValue({ send: jest.fn(async (m: { to: string; subject: string }) => { sent.push(m); return { success: true }; }) }));
    prisma = app.get(PrismaService);
    tenantPrisma = app.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `swe-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B']) {
      org[k] = (await prisma.organization.create({ data: { name: `SWE ${k} ${run}`, slug: `swe-${k.toLowerCase()}-${run}`, planId } })).id;
      for (const who of ['hr', 'mgr']) {
        users[`${who}${k}`] = (await inOrg(org[k]!, (tx) => tx.user.create({ data: { organizationId: org[k]!, email: `${who}-${k.toLowerCase()}-${run}@personal.test`, name: `${who} ${k}`, passwordHash: 'x', role: 'org_admin' } }))).id;
      }
    }
    // Company A: hr has an employee record with a work email; mgr has none. Company B: nobody has one.
    await inOrg(org.A!, async (tx) => {
      const person = await tx.person.create({ data: { organizationId: org.A!, givenName: `hr${run}` } });
      await tx.employee.create({ data: { organizationId: org.A!, personId: person.id, givenName: 'hr', userId: users.hrA, workEmail: `hr@swe-${run}.work` } });
    });
    for (const k of ['A', 'B']) {
      await prisma.organization.update({ where: { id: org[k]! }, data: { scheduledReportEnabled: true, scheduledReportRecipientsJson: JSON.stringify([users[`hr${k}`], users[`mgr${k}`]]) } });
    }
  }, 180_000);

  afterAll(async () => {
    for (const k of ['A', 'B']) await prisma.organization.update({ where: { id: org[k]! }, data: { scheduledReportEnabled: false } }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('sends to the work email only, skips a recipient without one, and sends nothing when no one has one', async () => {
    await app.get(ScheduledReportsService).sweep(new Date());
    const toA = sent.filter((m) => m.subject === `Weekly hiring digest — SWE A ${run}`).map((m) => m.to);
    expect(toA).toEqual([`hr@swe-${run}.work`]);
    expect(sent.some((m) => m.to.endsWith('@personal.test'))).toBe(false);
    // Negative: company B has no one with a work email: no digest, and the week is not stamped (it retries).
    expect(sent.filter((m) => m.subject === `Weekly hiring digest — SWE B ${run}`)).toEqual([]);
    const [a, b] = await Promise.all(['A', 'B'].map((k) => prisma.organization.findUniqueOrThrow({ where: { id: org[k]! }, select: { scheduledReportLastSentAt: true } })));
    expect(a!.scheduledReportLastSentAt).not.toBeNull();
    expect(b!.scheduledReportLastSentAt).toBeNull();
  });
});
