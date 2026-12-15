import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { CentresService } from './centres.service';
import { InvigilatorPortalService } from './invigilator-portal.service';
import { dayRange, idDecision, refOf } from './centre-rules';

// Proctoring part 5: the centre and invigilator rules. Scope (another centre, day, company, a removed invigilator) is
// covered against the database in test/prc-centres.e2e-spec.ts.
describe('centre rules', () => {
  it('a day is the India day; a bad date is refused', () => {
    const { start, end } = dayRange('2026-12-10');
    expect(start.toISOString()).toBe('2026-12-09T18:30:00.000Z');
    expect(end.getTime() - start.getTime()).toBe(86_400_000);
    expect(() => dayRange('10-12-2026')).toThrow(BadRequestException);
  });

  it('the booking reference is short, upper case and stable', () => {
    expect(refOf('3f2a9c1e-0000-4000-8000-000000000000')).toBe('3F2A9C1E');
  });

  it('ID seen needs no reason; admitting or refusing needs one of 10+ characters', () => {
    expect(idDecision('seen', 'ignored')).toEqual({ idCheck: 'seen', idReason: null });
    expect(idDecision('admitted', '  Photo is old, face matches.  ')).toEqual({ idCheck: 'admitted', idReason: 'Photo is old, face matches.' });
    expect(() => idDecision('refused', 'no')).toThrow('Write the reason, at least 10 characters.');
    expect(() => idDecision('maybe')).toThrow(BadRequestException);
  });
});

describe('CentresService', () => {
  const prisma = { forTenant: jest.fn() };
  const svc = new CentresService(prisma as never);
  const ctx = { organizationId: 'o1', isSuperAdmin: false };
  beforeEach(() => jest.clearAllMocks());

  it('negative: a centre needs a name, an address, rooms and seats in range; nothing is written', async () => {
    const base = { name: 'Pune Hall', address: 'FC Road, Pune', rooms: 2, seats: 40 };
    expect(() => svc.create(ctx, 'u1', { ...base, name: '  ' })).toThrow('Give the centre a name.');
    expect(() => svc.create(ctx, 'u1', { ...base, address: '' })).toThrow('Give the address.');
    expect(() => svc.create(ctx, 'u1', { ...base, rooms: 0 })).toThrow('Rooms are a whole number from 1 to 200.');
    expect(() => svc.create(ctx, 'u1', { ...base, seats: 5001 })).toThrow('Seats are a whole number from 1 to 5,000.');
    expect(prisma.forTenant).not.toHaveBeenCalled();
  });

  it('negative: an invigilator needs a name and a valid email', () => {
    expect(() => svc.addInvigilator(ctx, 'u1', 'c1', { name: '', email: 'a@b.in' })).toThrow('Give their name.');
    expect(() => svc.addInvigilator(ctx, 'u1', 'c1', { name: 'Ravi', email: 'not-an-email' })).toThrow('Give a valid email.');
    expect(prisma.forTenant).not.toHaveBeenCalled();
  });
});

describe('InvigilatorPortalService', () => {
  const tx = {
    organization: { findUnique: jest.fn().mockResolvedValue({ id: 'o1' }) },
    centreInvigilator: { findMany: jest.fn() },
    assessmentSlot: { findFirst: jest.fn() },
    portalSession: { findFirst: jest.fn() },
  };
  const prisma = { forTenant: jest.fn((_c: unknown, fn: (t: typeof tx) => unknown) => fn(tx)) };
  const otp = { reserveSend: jest.fn(), issue: jest.fn().mockResolvedValue('123456'), deliver: jest.fn(), check: jest.fn() };
  const svc = new InvigilatorPortalService(prisma as never, otp as never);
  const now = new Date('2026-12-10T05:00:00Z');
  beforeEach(() => jest.clearAllMocks());

  it('a code goes only to someone on a list with slots today, but the answer is always "sent"', async () => {
    tx.centreInvigilator.findMany.mockResolvedValue([]);
    await expect(svc.code('acme', 'stranger@x.in', '1.2.3.4', now)).resolves.toEqual({ sent: true });
    expect(otp.deliver).not.toHaveBeenCalled();

    tx.centreInvigilator.findMany.mockResolvedValue([{ id: 'i1', centreId: 'c1', name: 'Ravi', userId: null }]);
    tx.assessmentSlot.findFirst.mockResolvedValue(null);
    await expect(svc.code('acme', 'ravi@x.in', '1.2.3.4', now)).resolves.toEqual({ sent: true });
    expect(otp.deliver).not.toHaveBeenCalled();

    tx.assessmentSlot.findFirst.mockResolvedValue({ endsAt: new Date('2026-12-10T08:00:00Z') });
    await expect(svc.code('acme', ' Ravi@X.in ', '1.2.3.4', now)).resolves.toEqual({ sent: true });
    expect(otp.reserveSend).toHaveBeenLastCalledWith('invigilator-portal:o1:ravi@x.in', '1.2.3.4');
    expect(otp.deliver).toHaveBeenCalledWith('email', 'ravi@x.in', '123456', 'sign_in', 'o1', { userId: '' });
  });

  it('negative: a wrong code, a missing token or an unknown token is 401', async () => {
    otp.check.mockResolvedValue(null);
    await expect(svc.verify('acme', 'ravi@x.in', '000000', now)).rejects.toThrow(UnauthorizedException);
    await expect(svc.me('acme', undefined)).rejects.toThrow('Sign in again.');
    tx.portalSession.findFirst.mockResolvedValue(null);
    await expect(svc.me('acme', 'forged')).rejects.toThrow('Sign in again.');
  });

  it('negative: an incident needs a known type and a note of 10+ characters before anything is read', async () => {
    await expect(svc.incident('acme', 't', 'b1', { type: 'aliens', note: 'Saw something odd here.' })).rejects.toThrow('Choose what happened.');
    await expect(svc.incident('acme', 't', 'b1', { type: 'device', note: 'phone' })).rejects.toThrow('at least 10 characters');
    expect(prisma.forTenant).not.toHaveBeenCalled();
  });
});
