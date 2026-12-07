import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AppModule } from '../src/app.module';
import { AuditService, PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { TemplateSyncService } from '../src/access/template-sync.service';
import { PayAuditService } from '../src/payroll/audit.service';

// The audit chain (YX-AUD-02): each row takes the next chain_seq of its company. The last-row lookup must see every row
// of the chain, also rows the writer cannot read (a row whose company link was cleared), or two rows get the same
// chain_seq and audit_logs_chain_idx throws the new one away. Role template sync must also leave deleted companies alone.
describe('Audit chain: no chain_seq clash', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId: string;
  const orgs: string[] = [];
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const write = (org: string, action: string) =>
    tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => AuditService.recordIn(tx, { organizationId: org, isSuperAdmin: false }, { actorUserId: null, action, entityType: 'test', entityId: org }));
  const chain = (org: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { chainKey: org }, orderBy: { chainSeq: 'asc' }, select: { chainSeq: true, action: true, organizationId: true } }));
  const newOrg = async (name: string) => {
    const o = await prisma.organization.create({ data: { name, slug: `${name.toLowerCase().replace(/\W+/g, '-')}-${randomUUID()}`, planId } });
    orgs.push(o.id);
    return o.id;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `chain-plan-${randomUUID()}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
  });

  afterAll(async () => {
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      await tx.permissionProfile.deleteMany({ where: { organizationId: { in: orgs } } });
      await tx.organization.deleteMany({ where: { id: { in: orgs } } });
    });
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('rows the writer cannot read still count: the lookup sees them, so no number is taken twice', async () => {
    const org = await newOrg('Chain hidden');
    await write(org, 'test.chain.one');
    await write(org, 'test.chain.two');
    expect((await app.get(PayAuditService).verifyChain(org)).result).toBe('ok');
    // The company goes: its rows lose their company link (ON DELETE SET NULL), so no company context can read them,
    // but they stay in its chain. A late write for it must be refused for the missing company (foreign key), not
    // because the hidden lookup took chain_seq 1 again (audit_logs_chain_idx).
    await tenantPrisma.forTenant(SUPER, (tx) => tx.organization.delete({ where: { id: org } }));
    const err = await write(org, 'test.chain.late').then(() => null, (e: Error) => e.message);
    expect(err).toMatch(/Foreign key constraint/i);
    expect(err).not.toMatch(/Unique constraint/i);
    expect((await chain(org)).map((r) => [Number(r.chainSeq), r.organizationId])).toEqual([
      [1, null],
      [2, null],
    ]);
  });

  it('two companies writing in turn never share or skip a number', async () => {
    const a = await newOrg('Chain A');
    const b = await newOrg('Chain B');
    await Promise.all([1, 2, 3, 4].flatMap((i) => [write(a, `test.chain.a${i}`), write(b, `test.chain.b${i}`)]));
    for (const org of [a, b]) {
      expect((await chain(org)).map((r) => Number(r.chainSeq))).toEqual([1, 2, 3, 4]);
      expect((await app.get(PayAuditService).verifyChain(org)).result).toBe('ok');
    }
  });

  it('role template sync leaves a deleted company alone (no audit write, no error)', async () => {
    const org = await newOrg('Chain deleted');
    await write(org, 'test.chain.before');
    // A role still following the HR Admin template, a few keys behind it.
    await tenantPrisma.forTenant(SUPER, (tx) =>
      tx.permissionProfile.create({ data: { organizationId: org, name: `Old HR Admin ${randomUUID()}`, permissionsJson: JSON.stringify(['employee.profile.view']), templateChecked: true, templateKey: 'hr_admin', templateSet: JSON.stringify(['employee.profile.view']) } }),
    );
    // The company goes; its roles stay behind (no foreign key) and its audit rows lose their company link.
    await tenantPrisma.forTenant(SUPER, (tx) => tx.organization.delete({ where: { id: org } }));
    await expect(app.get(TemplateSyncService).syncOrg(org)).resolves.toBe(0);
    expect((await chain(org)).map((r) => [Number(r.chainSeq), r.organizationId])).toEqual([[1, null]]);
  });
});
