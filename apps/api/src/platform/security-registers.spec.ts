import { BadRequestException, ConflictException } from '@nestjs/common';
import { SecurityRegistersService } from './security-registers.service';
import { earliestEffective, vulnDueAt, vulnOverdue } from './security-registers.rules';

// W-021: YX-SECOPS-05 (vulnerability SLAs) and YX-SECOPS-09 (sub-processors, 30 days' notice). Positive and negative.
describe('YX-SECOPS-05 vulnerability SLAs', () => {
  const t = new Date('2026-12-01T10:00:00Z');
  it('Critical 72 h, High 14 days, Medium 45 days, Low 90 days from triage', () => {
    expect(vulnDueAt('critical', t).toISOString()).toBe('2026-12-04T10:00:00.000Z');
    expect(vulnDueAt('high', t).toISOString()).toBe('2026-12-15T10:00:00.000Z');
    expect(vulnDueAt('medium', t).toISOString()).toBe('2027-01-15T10:00:00.000Z');
    expect(vulnDueAt('low', t).toISOString()).toBe('2027-03-01T10:00:00.000Z');
  });
  it('overdue only while open and past the fix-by time', () => {
    const dueAt = vulnDueAt('critical', t);
    expect(vulnOverdue({ status: 'open', dueAt }, new Date('2026-12-05T00:00:00Z'))).toBe(true);
    expect(vulnOverdue({ status: 'open', dueAt }, new Date('2026-12-03T00:00:00Z'))).toBe(false);
    expect(vulnOverdue({ status: 'fixed', dueAt }, new Date('2026-12-05T00:00:00Z'))).toBe(false);
  });
});

describe('SecurityRegistersService', () => {
  const now = new Date('2026-12-11T06:00:00Z');
  let tx: Record<string, Record<string, jest.Mock>>;
  let notifications: { notifySystem: jest.Mock };
  let svc: SecurityRegistersService;
  beforeEach(() => {
    tx = {
      platformVulnerability: { create: jest.fn(async ({ data }) => ({ id: 'v1', ...data })), findUnique: jest.fn(), update: jest.fn(async ({ data }) => data) },
      platformSubProcessor: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn(async ({ data }) => ({ id: 's1', ...data })), findUnique: jest.fn(), update: jest.fn(async ({ data }) => ({ id: 's1', name: 'Mailer', purpose: 'Email', ...data })) },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'a1', organizationId: 'o1' }]) },
      auditLog: { create: jest.fn() },
    };
    notifications = { notifySystem: jest.fn().mockResolvedValue(undefined) };
    svc = new SecurityRegistersService({ forTenant: jest.fn((_c, fn) => fn(tx)) } as never, notifications as never);
  });

  it('a recorded vulnerability gets the fix-by time of its severity', async () => {
    const v = await svc.recordVulnerability('staff1', { title: 'Outdated TLS library', severity: 'high', source: 'scan' }, now);
    expect(v.dueAt.toISOString()).toBe('2026-12-25T06:00:00.000Z');
  });

  it('negative: accepting a risk needs a reason; a closed one cannot be closed again', async () => {
    await expect(svc.closeVulnerability('staff1', 'v1', { status: 'accepted', note: 'no' }, now)).rejects.toThrow(BadRequestException);
    tx.platformVulnerability.findUnique.mockResolvedValue({ id: 'v1', status: 'fixed', dueAt: now });
    await expect(svc.closeVulnerability('staff1', 'v1', { status: 'fixed' }, now)).rejects.toThrow(ConflictException);
  });

  it('a sub-processor starting 30 days on is announced to every company with System Admins', async () => {
    expect(earliestEffective(now)).toBe('2027-01-10');
    await svc.addSubProcessor('staff1', { name: 'Mailer', purpose: 'Email delivery', location: 'India', dataCategories: 'work email addresses', assessedOn: '2026-12-01', effectiveOn: '2027-01-10' }, now);
    expect(tx.platformSubProcessor.create.mock.calls[0][0].data.nextReviewOn.toISOString().slice(0, 10)).toBe('2027-11-30');
    expect(notifications.notifySystem).toHaveBeenCalledTimes(1);
    expect(notifications.notifySystem.mock.calls[0][1]).toEqual(['a1']);
  });

  it('negative: less than 30 days ahead, an assessment in the future, or a duplicate is refused, and nobody is told', async () => {
    const dto = { name: 'Mailer', purpose: 'Email delivery', location: 'India', dataCategories: 'work email addresses', assessedOn: '2026-12-01', effectiveOn: '2027-01-09' };
    await expect(svc.addSubProcessor('staff1', dto, now)).rejects.toThrow(/earliest start is 2027-01-10/);
    await expect(svc.addSubProcessor('staff1', { ...dto, effectiveOn: '2027-02-01', assessedOn: '2026-12-20' }, now)).rejects.toThrow(BadRequestException);
    tx.platformSubProcessor.findFirst.mockResolvedValue({ id: 'old' });
    await expect(svc.addSubProcessor('staff1', { ...dto, effectiveOn: '2027-02-01' }, now)).rejects.toThrow(ConflictException);
    expect(notifications.notifySystem).not.toHaveBeenCalled();
  });

  it('taking one off is announced 30 days ahead too; the public list shows it as leaving', async () => {
    await expect(svc.removeSubProcessor('staff1', 's1', '2026-12-20', now)).rejects.toThrow(/earliest end/);
    tx.platformSubProcessor.findUnique.mockResolvedValue({ id: 's1', name: 'Mailer', purpose: 'Email', removedOn: null });
    await svc.removeSubProcessor('staff1', 's1', '2027-01-15', now);
    expect(notifications.notifySystem).toHaveBeenCalledTimes(1);
    tx.platformSubProcessor.findMany = jest.fn().mockResolvedValue([
      { id: 's1', name: 'Mailer', purpose: 'Email', location: 'India', dataCategories: 'emails', effectiveOn: new Date('2026-01-01'), removedOn: new Date('2027-01-15'), nextReviewOn: new Date('2027-06-01') },
      { id: 's2', name: 'Storage', purpose: 'Files', location: 'India', dataCategories: 'documents', effectiveOn: new Date('2027-01-20'), removedOn: null, nextReviewOn: new Date('2027-06-01') },
    ]);
    expect((await svc.subProcessors(now)).map((r) => r.status)).toEqual(['leaving', 'announced']);
  });
});
