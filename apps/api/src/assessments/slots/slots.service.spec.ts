import { BadRequestException, ConflictException } from '@nestjs/common';
import { SlotsService, weekStart } from './slots.service';

// Proctoring part 4 (PRC-08): the slot calendar's rules. Seats and the race are covered against the database in
// test/prc-slots.e2e-spec.ts.
describe('SlotsService', () => {
  const now = new Date('2026-12-10T05:00:00Z');
  const tx = { assessmentSlot: { updateMany: jest.fn(), findUnique: jest.fn() }, exam: { findFirst: jest.fn() } };
  const prisma = { forTenant: jest.fn((_ctx: unknown, fn: (t: typeof tx) => unknown) => fn(tx)) };
  const email = { send: jest.fn() };
  const svc = new SlotsService(prisma as never, email as never);
  const ctx = { organizationId: 'o1', isSuperAdmin: false };
  beforeEach(() => jest.clearAllMocks());

  it('a week starts on its Monday (India dates); a bad date is refused', () => {
    expect(weekStart('2026-12-10')).toBe('2026-12-07');
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(() => weekStart('10/12/2026')).toThrow(BadRequestException);
  });

  it('negative: a slot in the past, ending before it starts, or with no seats is refused before any write', async () => {
    const base = { examId: 'e1', startsAt: '2026-12-11T04:30:00Z', endsAt: '2026-12-11T06:00:00Z', seats: 30 };
    await expect(svc.create(ctx, 'u1', { ...base, startsAt: '2026-12-09T04:30:00Z' }, now)).rejects.toThrow('A slot starts in the future.');
    await expect(svc.create(ctx, 'u1', { ...base, endsAt: base.startsAt }, now)).rejects.toThrow('A slot ends after it starts.');
    await expect(svc.create(ctx, 'u1', { ...base, seats: 0 }, now)).rejects.toThrow(BadRequestException);
    expect(prisma.forTenant).not.toHaveBeenCalled();
  });

  it('negative: seats never go below the booked count; the reason names it', async () => {
    tx.assessmentSlot.updateMany.mockResolvedValue({ count: 0 });
    tx.assessmentSlot.findUnique.mockResolvedValue({ id: 's1', examId: 'e1', seats: 40, booked: 32, startsAt: new Date('2026-12-11T04:30:00Z'), endsAt: new Date('2026-12-11T06:00:00Z'), cancelledAt: null });
    await expect(svc.setSeats(ctx, 'u1', 's1', 20, now)).rejects.toThrow(new ConflictException('32 seats are already booked. To go lower, move some bookings first.'));
    expect(tx.assessmentSlot.updateMany).toHaveBeenCalledWith({ where: { id: 's1', cancelledAt: null, endsAt: { gt: now }, booked: { lte: 20 } }, data: { seats: 20 } });
  });

  it('negative: cancelling or moving needs a message to the candidates', async () => {
    await expect(svc.cancel(ctx, 'u1', 's1', 'short', now)).rejects.toThrow('at least 10 characters');
    await expect(svc.move(ctx, 'u1', 's1', 's2', '  ', now)).rejects.toThrow('at least 10 characters');
    await expect(svc.move(ctx, 'u1', 's1', 's1', 'The hall is closed that day.', now)).rejects.toThrow('Choose a different slot.');
    expect(email.send).not.toHaveBeenCalled();
  });
});
