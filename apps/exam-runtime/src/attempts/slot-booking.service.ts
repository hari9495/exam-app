import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantPrismaService } from '@exam-platform/shared';
import { CandidateSession } from '../candidate-auth/current-candidate.decorator';
import { runnerSetting } from './runner-settings';

// Proctoring part 4 (answers 3191, 3197, 3202; proctoring-design.md §3.6, PRC-21): the candidate books a slot of their
// test, or changes it within the company's limits (asmt.slot_changes, asmt.slot_change_hours). A seat is taken with one
// conditional update (booked < seats): two candidates on the last seat, one gets it and the other sees the free slots.
// A change frees the old seat in the same transaction. A test with slots is started only in the booked slot.

export interface CandidateSlot {
  id: string;
  startsAt: string;
  endsAt: string;
  place: string | null;
  left: number;
}

export interface CandidateSlots {
  /** The test has slots: the candidate books one before starting. */
  uses: boolean;
  booked: { slotId: string; startsAt: string; endsAt: string; place: string | null } | null;
  /** Slots still to come (full ones with left 0). */
  slots: CandidateSlot[];
  changesLeft: number;
  maxChanges: number;
  cutoffHours: number;
}

type Tx = Prisma.TransactionClient;
const HOUR_MS = 3_600_000;

@Injectable()
export class SlotBookingService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  private async me(invitationId: string) {
    const inv = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.invitation.findUnique({ where: { id: invitationId }, select: { id: true, organizationId: true, examId: true, status: true, expiresAt: true, attempt: { select: { id: true } } } }),
    );
    if (!inv?.organizationId) throw new UnauthorizedException('Invalid candidate session');
    return inv as typeof inv & { organizationId: string };
  }

  async view(session: CandidateSession, now = new Date()): Promise<CandidateSlots> {
    const me = await this.me(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId: me.organizationId, isSuperAdmin: false }, (tx) => this.viewIn(tx, me, now));
  }

  private async viewIn(tx: Tx, me: { id: string; organizationId: string; examId: string }, now: Date): Promise<CandidateSlots> {
    const [slots, live, maxChanges, cutoffHours] = await Promise.all([
      tx.assessmentSlot.findMany({ where: { examId: me.examId, cancelledAt: null, startsAt: { gt: now } }, orderBy: { startsAt: 'asc' }, take: 60, select: { id: true, startsAt: true, endsAt: true, place: true, seats: true, booked: true, centre: { select: { name: true, address: true } } } }),
      liveBooking(tx, me.id),
      runnerSetting(tx, me.organizationId, 'asmt.slot_changes'),
      runnerSetting(tx, me.organizationId, 'asmt.slot_change_hours'),
    ]);
    const uses = slots.length > 0 || live !== null || (await tx.assessmentSlot.count({ where: { examId: me.examId, cancelledAt: null } })) > 0;
    return {
      uses,
      booked: live ? { slotId: live.slotId, startsAt: live.slot.startsAt.toISOString(), endsAt: live.slot.endsAt.toISOString(), place: placeOf(live.slot) } : null,
      slots: slots.map((s) => ({ id: s.id, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), place: placeOf(s), left: Math.max(0, s.seats - s.booked) })),
      changesLeft: Math.max(0, maxChanges - (live?.changes ?? 0)),
      maxChanges,
      cutoffHours,
    };
  }

  /** Book a slot, or change the booked one for it. */
  async book(session: CandidateSession, slotId: string, now = new Date()): Promise<CandidateSlots> {
    const me = await this.me(session.invitationId);
    if (me.attempt) throw new ConflictException('You have started this test, so the slot can no longer change.');
    if (me.status !== 'invited' || me.expiresAt < now) throw new BadRequestException('This invitation is not open.');
    const tenant = { organizationId: me.organizationId, isSuperAdmin: false };
    // Two requests at once for the same invitation (a double click): the unique booking indexes let one through.
    const clash = (e: unknown) => {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Your booking just changed. Reload the page.');
      throw e;
    };
    return this.tenantPrisma.forTenant(tenant, async (tx) => {
      const slot = await tx.assessmentSlot.findFirst({ where: { id: slotId, examId: me.examId }, select: { id: true, startsAt: true, cancelledAt: true } });
      if (!slot || slot.cancelledAt) throw new NotFoundException('This slot is not available.');
      if (slot.startsAt <= now) throw new BadRequestException('This slot has already started. Choose a later one.');
      const live = await liveBooking(tx, me.id);
      if (live?.slotId === slot.id) return this.viewIn(tx, me, now);
      if (live) {
        const [max, cutoff] = await Promise.all([runnerSetting(tx, me.organizationId, 'asmt.slot_changes'), runnerSetting(tx, me.organizationId, 'asmt.slot_change_hours')]);
        if (live.changes >= max) throw new BadRequestException(max === 0 ? 'This test does not allow changing your slot.' : `You have already changed your slot ${max} ${max === 1 ? 'time' : 'times'}, the most this test allows.`);
        if (live.slot.startsAt.getTime() - now.getTime() < cutoff * HOUR_MS) throw new BadRequestException(`Changing your slot closes ${cutoff} hours before it starts.`);
      }
      // The seat, in one statement: zero rows means the slot filled up.
      const took = await tx.$executeRaw`UPDATE "assessment_slots" SET "booked" = "booked" + 1 WHERE "id" = ${slot.id}::uuid AND "cancelled_at" IS NULL AND "booked" < "seats"`;
      if (!took) throw new ConflictException({ code: 'SLOT_FULL', message: 'That slot just filled up. Choose another one.' });
      const changes = live ? live.changes + 1 : 0;
      if (live) {
        // Only while still the live booking: a change at the same moment wins or this does.
        const { count } = await tx.slotBooking.updateMany({ where: { id: live.id, status: 'booked' }, data: { status: 'changed', endedAt: now } });
        if (!count) throw new ConflictException('Your booking just changed. Reload the page.');
        await tx.$executeRaw`UPDATE "assessment_slots" SET "booked" = "booked" - 1 WHERE "id" = ${live.slotId}::uuid AND "booked" > 0`;
      }
      // A row from an earlier booking of this slot (since changed, moved or cancelled) is booked again.
      await tx.slotBooking.upsert({
        where: { slotId_invitationId: { slotId: slot.id, invitationId: me.id } },
        create: { organizationId: me.organizationId, slotId: slot.id, invitationId: me.id, changes },
        update: { status: 'booked', changes, createdAt: now, endedAt: null },
      }).catch(clash);
      await AuditService.recordIn(tx, tenant, { actorUserId: null, action: live ? 'asmt.slot.changed' : 'asmt.slot.booked', entityType: 'invitation', entityId: me.id, metadata: { slotId: slot.id, ...(live ? { fromSlotId: live.slotId } : {}) } });
      return this.viewIn(tx, me, now);
    });
  }
}

function liveBooking(tx: Tx, invitationId: string) {
  return tx.slotBooking.findFirst({ where: { invitationId, status: 'booked' }, select: { id: true, slotId: true, changes: true, slot: { select: { startsAt: true, endsAt: true, place: true, centre: { select: { name: true, address: true } } } } } });
}

/**
 * Starting a test that has slots: only with a booking, from the slot's start until its end. Null when the start may go
 * ahead (the test has no slots, or now is in the booked slot); otherwise why not.
 */
export async function slotStartBlock(tx: Tx, examId: string, invitationId: string, now: Date): Promise<string | null> {
  const live = await liveBooking(tx, invitationId);
  if (!live) {
    const any = await tx.assessmentSlot.count({ where: { examId, cancelledAt: null } });
    return any ? 'Book a slot for this test first.' : null;
  }
  if (now < live.slot.startsAt) return 'Your slot has not started yet. Come back at the booked time.';
  if (now > live.slot.endsAt) return 'Your booked slot has ended. Contact the recruiter if you still want to take the test.';
  return null;
}

/** Part 5: a slot at a centre shows the centre and its address to the candidate. */
const placeOf = (s: { place: string | null; centre: { name: string; address: string } | null }) => (s.centre ? `${s.centre.name}, ${s.centre.address}` : s.place);
