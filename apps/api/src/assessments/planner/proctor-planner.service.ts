import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { companySetting } from '../asmt-rules';
import { PROCTOR_KEYS, reviewerIds } from '../integrity/integrity-review.service';
import { weekStart } from '../slots/slots.service';
import { RATIO_KEY, missedStart, needFor, needsProctors } from './planner-rules';

// Proctoring part 6 (PRC-14; answers 3231, 3232): the company's own proctors on shift against its online slots for a
// week. A slot at a centre has invigilators; a slot of an Open test is not watched. No YukthiX proctor pool (3232).

export interface PlannerSlot {
  id: string;
  examId: string;
  test: string;
  startsAt: string;
  endsAt: string;
  seats: number;
  booked: number;
  /** The centre's name when the slot is at one (invigilators, no online proctors). */
  centre: string | null;
  needsProctors: boolean;
  need: number;
  shifts: { id: string; userId: string; name: string }[];
  missedStart: boolean;
}

export interface PlannerWeek {
  from: string;
  ratio: number;
  proctors: { id: string; name: string }[];
  slots: PlannerSlot[];
}

const DAY_MS = 86_400_000;
const IST = '+05:30';

@Injectable()
export class ProctorPlannerService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async week(ctx: TenantContext, day: string, now = new Date()): Promise<PlannerWeek> {
    const from = weekStart(day);
    const start = new Date(`${from}T00:00:00${IST}`);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    const org = ctx.organizationId as string;
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const ratio = Number(await companySetting(tx, org, RATIO_KEY));
      const slots = await tx.assessmentSlot.findMany({
        where: { startsAt: { gte: start, lt: end }, cancelledAt: null },
        orderBy: { startsAt: 'asc' },
        take: 500,
        select: { id: true, examId: true, centreId: true, startsAt: true, endsAt: true, seats: true, booked: true, exam: { select: { title: true, enableAntiCheating: true } }, centre: { select: { name: true } }, shifts: { where: { removedAt: null }, select: { id: true, userId: true } } },
      });
      const proctorIds = await reviewerIds(tx, org, PROCTOR_KEYS);
      const ids = [...new Set([...proctorIds, ...slots.flatMap((s) => s.shifts.map((x) => x.userId))])];
      const users = ids.length ? await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } }) : [];
      const nameOf = new Map(users.map((u) => [u.id, u.name?.trim() || u.email]));
      const examIds = [...new Set(slots.filter((s) => s.shifts.length).map((s) => s.examId))];
      const opened = examIds.length
        ? await tx.auditLog.findMany({ where: { action: 'asmt.live_console.opened', entityType: 'exam', entityId: { in: examIds }, createdAt: { gte: new Date(start.getTime() - DAY_MS), lt: new Date(end.getTime() + DAY_MS) } }, select: { actorUserId: true, entityId: true, createdAt: true }, take: 5000 })
        : [];
      return {
        from,
        ratio,
        proctors: proctorIds.map((id) => ({ id, name: nameOf.get(id) ?? '' })).sort((a, b) => a.name.localeCompare(b.name)),
        slots: slots.map((s) => {
          const needs = needsProctors({ centreId: s.centreId, proctored: s.exam.enableAntiCheating });
          const rostered = s.shifts.map((x) => x.userId);
          return {
            id: s.id,
            examId: s.examId,
            test: s.exam.title,
            startsAt: s.startsAt.toISOString(),
            endsAt: s.endsAt.toISOString(),
            seats: s.seats,
            booked: s.booked,
            centre: s.centre?.name ?? null,
            needsProctors: needs,
            need: needs ? needFor(s.booked, ratio) : 0,
            shifts: s.shifts.map((x) => ({ id: x.id, userId: x.userId, name: nameOf.get(x.userId) ?? '' })).sort((a, b) => a.name.localeCompare(b.name)),
            missedStart: needs && missedStart(s.startsAt, rostered, opened.filter((o) => o.entityId === s.examId).map((o) => ({ userId: o.actorUserId, at: o.createdAt })), now),
          };
        }),
      };
    });
  }

  async addShift(ctx: TenantContext, userId: string, slotId: string, proctorId: string, now = new Date()): Promise<{ id: string }> {
    const org = ctx.organizationId as string;
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const slot = await tx.assessmentSlot.findFirst({ where: { id: slotId, cancelledAt: null }, select: { id: true, centreId: true, endsAt: true, exam: { select: { enableAntiCheating: true } } } });
      if (!slot) throw new NotFoundException('Slot not found');
      if (!needsProctors({ centreId: slot.centreId, proctored: slot.exam.enableAntiCheating })) throw new BadRequestException('This slot needs no online proctors: it is at a centre, or its test is Open.');
      if (slot.endsAt <= now) throw new ConflictException('This slot has ended.');
      if (!(await reviewerIds(tx, org, PROCTOR_KEYS)).includes(proctorId)) throw new BadRequestException('Choose someone who may proctor.');
      try {
        const s = await tx.proctorShift.create({ data: { organizationId: org, slotId, userId: proctorId, createdBy: userId }, select: { id: true } });
        await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.proctor_shift.added', entityType: 'assessment_slot', entityId: slotId, metadata: { shiftId: s.id, proctorId } });
        return s;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('This person is already on this slot.');
        throw e;
      }
    });
  }

  async removeShift(ctx: TenantContext, userId: string, id: string): Promise<void> {
    await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const s = await tx.proctorShift.findFirst({ where: { id, removedAt: null }, select: { slotId: true, userId: true } });
      if (!s) throw new NotFoundException('Shift not found');
      await tx.proctorShift.update({ where: { id }, data: { removedAt: new Date(), removedBy: userId } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.proctor_shift.removed', entityType: 'assessment_slot', entityId: s.slotId, metadata: { shiftId: id, proctorId: s.userId } });
    });
  }
}
