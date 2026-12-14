import { BadRequestException } from '@nestjs/common';
import { CapacityPlanService } from './capacity-plan.service';
import { missedStart, needFor, needsProctors, planProblems, planWaves, wavesOf } from './planner-rules';
import { ProctorPlannerService } from './proctor-planner.service';

// Proctoring part 6: the planner and capacity rules. Company scope, the support alert and session creation are covered
// against the database in test/prc-planner.e2e-spec.ts.
describe('planner rules', () => {
  it('one proctor per ratio booked, rounded up; none when nobody booked', () => {
    expect(needFor(36, 12)).toBe(3);
    expect(needFor(37, 12)).toBe(4);
    expect(needFor(0, 12)).toBe(0);
  });

  it('only online slots of watched tests need proctors', () => {
    expect(needsProctors({ centreId: null, proctored: true })).toBe(true);
    expect(needsProctors({ centreId: 'c1', proctored: true })).toBe(false);
    expect(needsProctors({ centreId: null, proctored: false })).toBe(false);
  });

  it('a missed start: on shift, 10 minutes gone, nobody rostered opened the console', () => {
    const start = new Date('2026-12-10T08:30:00Z');
    const at = (m: number) => new Date(start.getTime() + m * 60_000);
    expect(missedStart(start, ['p1'], [], at(11))).toBe(true);
    expect(missedStart(start, ['p1'], [], at(9))).toBe(false);
    expect(missedStart(start, [], [], at(30))).toBe(false);
    expect(missedStart(start, ['p1'], [{ userId: 'p1', at: at(-5) }], at(30))).toBe(false);
    // negative: someone not on shift, or opening too late, does not count
    expect(missedStart(start, ['p1'], [{ userId: 'x', at: at(1) }], at(30))).toBe(true);
    expect(missedStart(start, ['p1'], [{ userId: 'p1', at: at(12) }], at(30))).toBe(true);
  });

  it('waves: full waves then the rest, each a gap after the last', () => {
    expect(planWaves(3600, 1200)).toEqual([1200, 1200, 1200]);
    expect(planWaves(2500, 1000)).toEqual([1000, 1000, 500]);
    const w = wavesOf({ expected: 2500, perWave: 1000, gapMinutes: 90, firstWaveAt: new Date('2026-12-20T03:30:00Z') });
    expect(w.map((x) => x.startsAt.toISOString())).toEqual(['2026-12-20T03:30:00.000Z', '2026-12-20T05:00:00.000Z', '2026-12-20T06:30:00.000Z']);
    expect(w[0]!.endsAt.toISOString()).toBe(w[1]!.startsAt.toISOString());
  });

  it('negative: plan fields in range, a wave no bigger than the drive, a known gap, a start time', () => {
    const ok = { expected: 3600, perWave: 1200, gapMinutes: 90, firstWaveAt: '2026-12-20T09:00:00+05:30' };
    expect(planProblems(ok)).toEqual({});
    expect(planProblems({ ...ok, expected: 0 }).expected).toBeTruthy();
    expect(planProblems({ ...ok, perWave: 4000 }).perWave).toBe('A wave cannot be bigger than the expected candidates.');
    expect(planProblems({ ...ok, gapMinutes: 45 }).gapMinutes).toBe('Choose 60, 90 or 120 minutes.');
    expect(planProblems({ ...ok, firstWaveAt: '' }).firstWaveAt).toBeTruthy();
  });
});

describe('ProctorPlannerService', () => {
  const tx = { assessmentSlot: { findFirst: jest.fn() }, proctorShift: { create: jest.fn() } };
  const prisma = { forTenant: jest.fn((_c: unknown, fn: (t: typeof tx) => unknown) => fn(tx)) };
  const svc = new ProctorPlannerService(prisma as never);
  const ctx = { organizationId: 'o1', isSuperAdmin: false };
  beforeEach(() => jest.clearAllMocks());

  it('negative: another company\'s or a cancelled slot is not found', async () => {
    tx.assessmentSlot.findFirst.mockResolvedValue(null);
    await expect(svc.addShift(ctx, 'u1', 's1', 'p1')).rejects.toThrow('Slot not found');
  });

  it('negative: a centre slot or an Open test takes no online proctor; an ended slot is refused', async () => {
    const later = new Date(Date.now() + 3_600_000);
    tx.assessmentSlot.findFirst.mockResolvedValue({ id: 's1', centreId: 'c1', endsAt: later, exam: { enableAntiCheating: true } });
    await expect(svc.addShift(ctx, 'u1', 's1', 'p1')).rejects.toThrow(BadRequestException);
    tx.assessmentSlot.findFirst.mockResolvedValue({ id: 's1', centreId: null, endsAt: new Date(Date.now() - 1000), exam: { enableAntiCheating: true } });
    await expect(svc.addShift(ctx, 'u1', 's1', 'p1')).rejects.toThrow('This slot has ended.');
    expect(tx.proctorShift.create).not.toHaveBeenCalled();
  });
});

describe('CapacityPlanService', () => {
  const prisma = { forTenant: jest.fn() };
  const svc = new CapacityPlanService(prisma as never, { send: jest.fn() } as never);
  const ctx = { organizationId: 'o1', isSuperAdmin: false };

  it('negative: a bad plan is refused with field messages before anything is read or written', async () => {
    await expect(svc.save(ctx, 'u1', 'g1', { expected: 100, perWave: 500, gapMinutes: 90, firstWaveAt: '2026-12-20T09:00:00+05:30' })).rejects.toMatchObject({ response: { code: 'FIELD_ERRORS', errors: { perWave: 'A wave cannot be bigger than the expected candidates.' } } });
    expect(prisma.forTenant).not.toHaveBeenCalled();
  });
});
