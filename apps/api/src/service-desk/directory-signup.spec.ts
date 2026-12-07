import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { assertHuman } from '../auth/bot-challenge';
import { AuditService } from '@exam-platform/shared';
import { DirectoryService } from './directory.service';

jest.mock('../auth/bot-challenge', () => ({ assertHuman: jest.fn() }));

const dto = { company: 'Kaveri Foods', slug: 'kaveri-foods', name: 'Lakshmi', email: 'lakshmi@kaveri.test' };

function setup() {
  const tx = { organization: { update: jest.fn() }, organizationProduct: { create: jest.fn() } };
  const tenantPrisma = { forTenant: jest.fn((_ctx, fn) => fn(tx)) };
  const organizations = { create: jest.fn().mockResolvedValue({ id: 'org-1' }) };
  const svc = new DirectoryService(tenantPrisma as never, {} as never, organizations as never);
  return { svc, tx, organizations };
}

describe('DirectoryService.signUp', () => {
  let recordIn: jest.SpyInstance;
  beforeEach(() => {
    jest.mocked(assertHuman).mockReset().mockResolvedValue(undefined);
    recordIn = jest.spyOn(AuditService, 'recordIn').mockResolvedValue(undefined as never);
  });
  afterEach(() => recordIn.mockRestore());

  it('the website trial starts YukthiX HR in a 30-day trial', async () => {
    const { svc, tx, organizations } = setup();
    const out = await svc.signUp(dto, '1.2.3.4', 'hrms');
    expect(organizations.create).toHaveBeenCalledWith(expect.anything(), null, { name: 'Kaveri Foods', slug: 'kaveri-foods', adminEmail: 'lakshmi@kaveri.test', adminName: 'Lakshmi' });
    expect(tx.organizationProduct.create).toHaveBeenCalledWith({ data: { organizationId: 'org-1', productCode: 'hrms' } });
    expect(tx.organization.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ lifecycle: 'trial' }) }));
    expect(recordIn).toHaveBeenCalledWith(tx, expect.anything(), expect.objectContaining({ action: 'company.signed_up', metadata: expect.objectContaining({ products: ['hrms'] }) }));
    const days = (out.trialEndsAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(28);
    expect(days).toBeLessThan(31.5);
  });

  it('the Service Desk sign-up is unchanged by default', async () => {
    const { svc, tx } = setup();
    await svc.signUp(dto, null);
    expect(tx.organizationProduct.create).toHaveBeenCalledWith({ data: { organizationId: 'org-1', productCode: 'service_desk' } });
    expect(recordIn).toHaveBeenCalledWith(tx, expect.anything(), expect.objectContaining({ action: 'desk.company.signed_up' }));
  });

  it('refuses a reserved company code before creating anything', async () => {
    const { svc, organizations } = setup();
    await expect(svc.signUp({ ...dto, slug: 'admin' }, null, 'hrms')).rejects.toBeInstanceOf(ConflictException);
    expect(organizations.create).not.toHaveBeenCalled();
  });

  it('refuses when the bot check fails, before creating anything', async () => {
    jest.mocked(assertHuman).mockRejectedValue(new UnauthorizedException('bot'));
    const { svc, organizations } = setup();
    await expect(svc.signUp(dto, null, 'hrms')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(organizations.create).not.toHaveBeenCalled();
  });
});
