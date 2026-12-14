import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { toCsv } from '../../account/scheduled-export.service';
import { todayIst } from '../../org-structure/org-validation';
import { dayRange, refOf } from './centre-rules';

// Proctoring part 5 (answers 3192, 3198, 3201; proctoring-design.md §2.2 C5): the company's test centres, each a room
// with internet (no centre server: 3198), and the people on its invigilator list (3192). The board shows one centre's
// day: its slots, who booked, their seat and desk check-in. Removing an invigilator or archiving a centre ends their
// portal sessions at once. Every change is audited (asmt.centre.*).

type Tx = Prisma.TransactionClient;

export interface CentreInput {
  name: string;
  address: string;
  rooms: number;
  seats: number;
  networkNotes?: string | null;
}

export interface BoardCandidate {
  bookingId: string;
  name: string;
  ref: string;
  seat: string | null;
  status: 'present' | 'late' | 'absent' | null;
  idCheck: 'seen' | 'admitted' | 'refused' | null;
  started: boolean;
}

export interface BoardSlot {
  id: string;
  test: string;
  startsAt: string;
  endsAt: string;
  seats: number;
  booked: number;
  candidates: BoardCandidate[];
}

/** One centre's slots on a day with their live bookings and check-ins (staff board and invigilator portal). */
export async function boardOf(tx: Tx, centreId: string, day: string): Promise<BoardSlot[]> {
  const { start, end } = dayRange(day);
  const slots = await tx.assessmentSlot.findMany({
    where: { centreId, cancelledAt: null, startsAt: { gte: start, lt: end } },
    orderBy: { startsAt: 'asc' },
    take: 50,
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      seats: true,
      booked: true,
      exam: { select: { title: true } },
      bookings: {
        where: { status: 'booked' },
        select: { id: true, invitationId: true, invitation: { select: { candidate: { select: { name: true } }, attempt: { select: { id: true } } } }, checkin: { select: { seat: true, status: true, idCheck: true } } },
      },
    },
  });
  return slots.map((s) => ({
    id: s.id,
    test: s.exam.title,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    seats: s.seats,
    booked: s.booked,
    candidates: s.bookings
      .map((b) => ({
        bookingId: b.id,
        name: b.invitation.candidate.name,
        ref: refOf(b.invitationId),
        seat: b.checkin?.seat ?? null,
        status: (b.checkin?.status ?? null) as BoardCandidate['status'],
        idCheck: (b.checkin?.idCheck ?? null) as BoardCandidate['idCheck'],
        started: Boolean(b.invitation.attempt),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

const clash = (e: unknown, msg: string): never => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException(msg);
  throw e;
};

function checked(dto: CentreInput) {
  const name = dto.name?.trim();
  const address = dto.address?.trim();
  if (!name) throw new BadRequestException('Give the centre a name.');
  if (!address) throw new BadRequestException('Give the address.');
  if (!Number.isInteger(dto.rooms) || dto.rooms < 1 || dto.rooms > 200) throw new BadRequestException('Rooms are a whole number from 1 to 200.');
  if (!Number.isInteger(dto.seats) || dto.seats < 1 || dto.seats > 5000) throw new BadRequestException('Seats are a whole number from 1 to 5,000.');
  return { name: name.slice(0, 120), address: address.slice(0, 500), rooms: dto.rooms, seats: dto.seats, networkNotes: dto.networkNotes?.trim().slice(0, 1000) || null };
}

@Injectable()
export class CentresService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** C5: the centres in use and their invigilator lists. */
  list(ctx: TenantContext, now = new Date()) {
    const { start, end } = dayRange(todayIst(now));
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const rows = await tx.testCentre.findMany({
        where: { archivedAt: null },
        orderBy: { name: 'asc' },
        take: 300,
        select: { id: true, name: true, address: true, rooms: true, seats: true, networkNotes: true, invigilators: { where: { removedAt: null }, orderBy: { name: 'asc' }, select: { id: true, name: true, email: true } }, _count: { select: { slots: { where: { cancelledAt: null, startsAt: { gte: start, lt: end } } } } } },
      });
      // slotsToday: the board opens on a centre that runs today.
      return { centres: rows.map(({ _count, ...c }) => ({ ...c, slotsToday: _count.slots })) };
    });
  }

  create(ctx: TenantContext, userId: string, dto: CentreInput) {
    const data = checked(dto);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const c = await tx.testCentre.create({ data: { organizationId: ctx.organizationId as string, ...data, createdBy: userId }, select: { id: true } }).catch((e) => clash(e, 'A centre with this name exists.'));
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.centre.created', entityType: 'test_centre', entityId: c.id, metadata: { name: data.name, seats: data.seats } });
      return c;
    });
  }

  update(ctx: TenantContext, userId: string, id: string, dto: CentreInput) {
    const data = checked(dto);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const c = await tx.testCentre.findFirst({ where: { id, archivedAt: null }, select: { id: true } });
      if (!c) throw new NotFoundException('This centre was not found.');
      // A slot ahead never has more seats than its centre.
      const over = await tx.assessmentSlot.findFirst({ where: { centreId: id, cancelledAt: null, endsAt: { gt: new Date() }, seats: { gt: data.seats } }, select: { seats: true } });
      if (over) throw new ConflictException(`A slot ahead at this centre has ${over.seats} seats. Lower that slot first.`);
      await tx.testCentre.update({ where: { id }, data }).catch((e) => clash(e, 'A centre with this name exists.'));
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.centre.updated', entityType: 'test_centre', entityId: id, metadata: { name: data.name, seats: data.seats } });
      return { id };
    });
  }

  /** Archive a centre with no slots ahead; its invigilators' sessions end. */
  archive(ctx: TenantContext, userId: string, id: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const c = await tx.testCentre.findFirst({ where: { id, archivedAt: null }, select: { id: true } });
      if (!c) throw new NotFoundException('This centre was not found.');
      const ahead = await tx.assessmentSlot.count({ where: { centreId: id, cancelledAt: null, endsAt: { gt: new Date() } } });
      if (ahead) throw new ConflictException(`${ahead} ${ahead === 1 ? 'slot is' : 'slots are'} still ahead at this centre. Move or cancel ${ahead === 1 ? 'it' : 'them'} first.`);
      await tx.testCentre.update({ where: { id }, data: { archivedAt: new Date() } });
      const people = await tx.centreInvigilator.findMany({ where: { centreId: id }, select: { id: true } });
      await tx.portalSession.updateMany({ where: { kind: 'invigilator', subjectId: { in: people.map((p) => p.id) }, revokedAt: null }, data: { revokedAt: new Date() } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.centre.archived', entityType: 'test_centre', entityId: id });
      return { archived: true };
    });
  }

  addInvigilator(ctx: TenantContext, userId: string, centreId: string, dto: { name: string; email: string }) {
    const name = dto.name?.trim().slice(0, 120);
    const email = dto.email?.trim().toLowerCase();
    if (!name) throw new BadRequestException('Give their name.');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('Give a valid email.');
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const c = await tx.testCentre.findFirst({ where: { id: centreId, archivedAt: null }, select: { id: true } });
      if (!c) throw new NotFoundException('This centre was not found.');
      // Already a company user: linked, never made staff for this (3192).
      const user = await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, organizationId: ctx.organizationId as string }, select: { id: true } });
      const row = await tx.centreInvigilator
        .create({ data: { organizationId: ctx.organizationId as string, centreId, name, email, userId: user?.id ?? null, createdBy: userId }, select: { id: true } })
        .catch((e) => clash(e, 'This email is already on the centre\'s list.'));
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.centre.invigilator_added', entityType: 'centre_invigilator', entityId: row.id, metadata: { centreId } });
      return row;
    });
  }

  removeInvigilator(ctx: TenantContext, userId: string, centreId: string, id: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const { count } = await tx.centreInvigilator.updateMany({ where: { id, centreId, removedAt: null }, data: { removedAt: new Date() } });
      if (!count) throw new NotFoundException('This invigilator was not found.');
      await tx.portalSession.updateMany({ where: { kind: 'invigilator', subjectId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.centre.invigilator_removed', entityType: 'centre_invigilator', entityId: id, metadata: { centreId } });
      return { removed: true };
    });
  }

  /** The board: one centre's day. */
  board(ctx: TenantContext, centreId: string, day: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const c = await tx.testCentre.findFirst({ where: { id: centreId }, select: { id: true, name: true, address: true } });
      if (!c) throw new NotFoundException('This centre was not found.');
      return { centre: c, day, slots: await boardOf(tx, centreId, day) };
    });
  }

  /** The seat plan as CSV (names, refs, seats, attendance and the ID check; no email). */
  async seatPlanCsv(ctx: TenantContext, centreId: string, day: string): Promise<string> {
    const { slots } = await this.board(ctx, centreId, day);
    const time = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
    const rows = slots.flatMap((s) => s.candidates.map((c) => ({ Slot: `${time(s.startsAt)} ${s.test}`, Seat: c.seat ?? '', Candidate: c.name, Ref: c.ref, Attendance: c.status ?? '', 'Photo ID': c.idCheck ?? '' })));
    return rows.length ? toCsv(rows) : 'Slot,Seat,Candidate,Ref,Attendance,Photo ID\r\n';
  }
}
