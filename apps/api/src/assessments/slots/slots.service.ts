import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../../email/email.service';
import { escapeHtml } from '../../notifications/notification-email-render';
import { companySetting } from '../asmt-rules';
import { RATIO_KEY, needFor, needsProctors } from '../planner/planner-rules';

// Proctoring part 4 (answers 3197, 3201, 3202; proctoring-design.md §3.6, PRC-08): the company's slot calendar. A slot
// is a test at a time, online or at a named place, with a number of seats. Seats are taken and given back only by
// conditional updates, so the count never passes the seats (and a database check holds it too). Cancelling or moving a
// slot tells its candidates by email, with the company's message. Every change is audited (asmt.slot.*).

export interface SlotView {
  id: string;
  examId: string;
  test: string;
  place: string | null;
  /** Part 5: the centre the slot is at (place then shows its name). */
  centreId: string | null;
  startsAt: string;
  endsAt: string;
  seats: number;
  booked: number;
  /** Part 6: an online, watched slot with fewer proctors on shift than its booked candidates need. */
  shortOfProctors: boolean;
}

export interface SlotWeek {
  from: string;
  tests: { id: string; title: string }[];
  centres: { id: string; name: string; seats: number }[];
  slots: SlotView[];
}

export interface NewSlot {
  examId: string;
  startsAt: string;
  endsAt: string;
  place?: string | null;
  centreId?: string | null;
  seats: number;
}

const DAY_MS = 86_400_000;
const IST = '+05:30';
const MIN_MESSAGE = 10;

/** The Monday on or before a date (YYYY-MM-DD, India time). */
export function weekStart(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00${IST}`))) throw new BadRequestException('Give the week as a date (YYYY-MM-DD).');
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

const when = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d) + ' IST';

@Injectable()
export class SlotsService {
  private readonly logger = new Logger(SlotsService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly email: EmailService,
  ) {}

  /** PRC-08: the week's slots (cancelled ones left out) and the tests a slot can be added for. */
  async week(ctx: TenantContext, day: string): Promise<SlotWeek> {
    const from = weekStart(day);
    const start = new Date(`${from}T00:00:00${IST}`);
    const end = new Date(start.getTime() + 7 * DAY_MS);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const [slots, tests, centres, ratio] = await Promise.all([
        tx.assessmentSlot.findMany({
          where: { startsAt: { gte: start, lt: end }, cancelledAt: null },
          orderBy: { startsAt: 'asc' },
          take: 500,
          select: { id: true, examId: true, place: true, centreId: true, startsAt: true, endsAt: true, seats: true, booked: true, exam: { select: { title: true, enableAntiCheating: true } }, centre: { select: { name: true } }, _count: { select: { shifts: { where: { removedAt: null } } } } },
        }),
        tx.exam.findMany({ where: { status: { not: 'archived' } }, orderBy: { title: 'asc' }, take: 300, select: { id: true, title: true } }),
        tx.testCentre.findMany({ where: { archivedAt: null }, orderBy: { name: 'asc' }, take: 300, select: { id: true, name: true, seats: true } }),
        companySetting(tx, ctx.organizationId as string, RATIO_KEY).then(Number),
      ]);
      return {
        from,
        tests,
        centres,
        slots: slots.map((s) => ({ id: s.id, examId: s.examId, test: s.exam.title, place: s.centre?.name ?? s.place, centreId: s.centreId, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), seats: s.seats, booked: s.booked, shortOfProctors: needsProctors({ centreId: s.centreId, proctored: s.exam.enableAntiCheating }) && s._count.shifts < needFor(s.booked, ratio) })),
      };
    });
  }

  async create(ctx: TenantContext, userId: string, dto: NewSlot, now = new Date()): Promise<{ id: string }> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new BadRequestException('Give the start and end times.');
    if (startsAt <= now) throw new BadRequestException('A slot starts in the future.');
    if (endsAt <= startsAt) throw new BadRequestException('A slot ends after it starts.');
    if (!Number.isInteger(dto.seats) || dto.seats < 1 || dto.seats > 5000) throw new BadRequestException('Seats are a whole number from 1 to 5,000.');
    const centreId = dto.centreId ?? null;
    const place = centreId ? null : dto.place?.trim() || null;
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const exam = await tx.exam.findFirst({ where: { id: dto.examId, status: { not: 'archived' } }, select: { id: true } });
      if (!exam) throw new NotFoundException('This test was not found.');
      if (centreId) {
        const centre = await tx.testCentre.findFirst({ where: { id: centreId, archivedAt: null }, select: { seats: true } });
        if (!centre) throw new NotFoundException('This centre was not found.');
        if (dto.seats > centre.seats) throw new BadRequestException(`This centre has ${centre.seats} seats, so a slot there has at most ${centre.seats}.`);
      }
      const slot = await tx.assessmentSlot.create({ data: { organizationId: ctx.organizationId as string, examId: exam.id, place, centreId, startsAt, endsAt, seats: dto.seats, createdBy: userId }, select: { id: true } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.slot.created', entityType: 'assessment_slot', entityId: slot.id, metadata: { examId: exam.id, startsAt: startsAt.toISOString(), seats: dto.seats, place, centreId } });
      return slot;
    });
  }

  /** Change the seats; never below the seats already booked (one conditional update). */
  async setSeats(ctx: TenantContext, userId: string, id: string, seats: number, now = new Date()) {
    if (!Number.isInteger(seats) || seats < 1 || seats > 5000) throw new BadRequestException('Seats are a whole number from 1 to 5,000.');
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const { count } = await tx.assessmentSlot.updateMany({ where: { id, cancelledAt: null, endsAt: { gt: now }, booked: { lte: seats } }, data: { seats } });
      if (!count) {
        const s = await this.openSlot(tx, id, now);
        throw new ConflictException(`${s.booked} seats are already booked. To go lower, move some bookings first.`);
      }
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.slot.seats_changed', entityType: 'assessment_slot', entityId: id, metadata: { seats } });
      return { seats };
    });
  }

  /** Cancel a slot: its bookings end and its candidates are told, with the company's message, to book again. */
  async cancel(ctx: TenantContext, userId: string, id: string, message: string, now = new Date()) {
    const text = messageOf(message);
    const told = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const { count } = await tx.assessmentSlot.updateMany({ where: { id, cancelledAt: null, endsAt: { gt: now } }, data: { cancelledAt: now, cancelledBy: userId, booked: 0 } });
      if (!count) await this.openSlot(tx, id, now);
      const people = await this.liveBookings(tx, id);
      await tx.slotBooking.updateMany({ where: { slotId: id, status: 'booked' }, data: { status: 'cancelled', endedAt: now } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.slot.cancelled', entityType: 'assessment_slot', entityId: id, metadata: { bookings: people.length, message: text } });
      return people;
    });
    await this.tell(ctx, told, (p) => ({
      subject: `Your ${p.test} slot was cancelled`,
      body: `Your slot for <strong>${escapeHtml(p.test)}</strong> on ${when(p.startsAt)} was cancelled.<br><br>${escapeHtml(text)}<br><br>Open the invitation link we sent you to book another slot.`,
    }));
    return { cancelled: true, told: told.length };
  }

  /** Move every booking of a slot to another slot of the same test with room for all of them, in one transaction. */
  async move(ctx: TenantContext, userId: string, id: string, toSlotId: string, message: string, now = new Date()) {
    const text = messageOf(message);
    if (id === toSlotId) throw new BadRequestException('Choose a different slot.');
    const moved = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const from = await this.openSlot(tx, id, now);
      const to = await this.openSlot(tx, toSlotId, now);
      if (to.examId !== from.examId) throw new BadRequestException('Bookings move only to a slot of the same test.');
      const live = await tx.slotBooking.findMany({ where: { slotId: id, status: 'booked' }, select: { id: true, invitationId: true, changes: true } });
      if (!live.length) throw new BadRequestException('This slot has no bookings to move.');
      const n = live.length;
      // The seats are taken on the new slot first, all or none.
      const took = await tx.$executeRaw`UPDATE "assessment_slots" SET "booked" = "booked" + ${n} WHERE "id" = ${toSlotId}::uuid AND "cancelled_at" IS NULL AND "booked" + ${n} <= "seats"`;
      if (!took) throw new ConflictException(`The other slot has ${to.seats - to.booked} free seats; ${n} are needed.`);
      await tx.$executeRaw`UPDATE "assessment_slots" SET "booked" = "booked" - ${n} WHERE "id" = ${id}::uuid`;
      await tx.slotBooking.updateMany({ where: { id: { in: live.map((b) => b.id) } }, data: { status: 'moved', endedAt: now } });
      for (const b of live) {
        // A move by the company does not count against the candidate's own changes.
        await tx.slotBooking.upsert({
          where: { slotId_invitationId: { slotId: toSlotId, invitationId: b.invitationId } },
          create: { organizationId: ctx.organizationId as string, slotId: toSlotId, invitationId: b.invitationId, changes: b.changes },
          update: { status: 'booked', changes: b.changes, createdAt: now, endedAt: null },
        });
      }
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.slot.bookings_moved', entityType: 'assessment_slot', entityId: id, metadata: { toSlotId, bookings: n, message: text } });
      const people = await this.liveBookings(tx, toSlotId, live.map((b) => b.invitationId));
      return { people, from: from.startsAt };
    });
    await this.tell(ctx, moved.people, (p) => ({
      subject: `Your ${p.test} slot has changed`,
      body: `Your slot for <strong>${escapeHtml(p.test)}</strong> moved from ${when(moved.from)} to <strong>${when(p.startsAt)}</strong>.<br><br>${escapeHtml(text)}<br><br>Use the invitation link we sent you at the new time.`,
    }));
    return { moved: moved.people.length };
  }

  private async openSlot(tx: Prisma.TransactionClient, id: string, now: Date) {
    const s = await tx.assessmentSlot.findUnique({ where: { id }, select: { id: true, examId: true, seats: true, booked: true, startsAt: true, endsAt: true, cancelledAt: true } });
    if (!s) throw new NotFoundException('This slot was not found.');
    if (s.cancelledAt) throw new ConflictException('This slot was cancelled.');
    if (s.endsAt <= now) throw new ConflictException('This slot has ended.');
    return s;
  }

  private async liveBookings(tx: Prisma.TransactionClient, slotId: string, invitationIds?: string[]) {
    const rows = await tx.slotBooking.findMany({
      where: { slotId, status: 'booked', ...(invitationIds ? { invitationId: { in: invitationIds } } : {}) },
      select: { slot: { select: { startsAt: true, exam: { select: { title: true } } } }, invitation: { select: { candidate: { select: { name: true, email: true } } } } },
    });
    return rows.map((r) => ({ name: r.invitation.candidate.name, email: r.invitation.candidate.email, test: r.slot.exam.title, startsAt: r.slot.startsAt }));
  }

  /** Emails after the change is saved; a failed email is logged and never undoes the change. */
  private async tell(ctx: TenantContext, people: { name: string; email: string; test: string; startsAt: Date }[], text: (p: { test: string; startsAt: Date }) => { subject: string; body: string }) {
    for (const p of people) {
      const t = text(p);
      try {
        await this.email.send({ to: p.email, subject: t.subject, html: `<p>Dear ${escapeHtml(p.name)},</p><p>${t.body}</p>`, organizationId: ctx.organizationId ?? undefined });
      } catch (e) {
        this.logger.warn(`Slot email not sent: ${(e as Error).message}`);
      }
    }
  }
}

function messageOf(m: string | undefined): string {
  const t = (m ?? '').trim();
  if (t.length < MIN_MESSAGE) throw new BadRequestException(`Write a message to the candidates of at least ${MIN_MESSAGE} characters.`);
  if (t.length > 1000) throw new BadRequestException('Keep the message under 1,000 characters.');
  return t;
}
