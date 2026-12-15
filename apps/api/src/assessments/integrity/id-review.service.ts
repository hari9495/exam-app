import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';

// Proctoring part 3 (answers 3195, 3196, 3222; proctoring-design.md §3.3): the ID review queue. One reviewer clears a
// check; refusing needs a second, different reviewer -- proposed, then confirmed or sent back -- as integrity
// invalidation. Every step is audited (asmt.id_review.*). Nothing about the person's ID is stored: no document number,
// no face score, no photo (the phone check-in's photo, answer 3222, is transient and never reaches this row).

/**
 * Answer 3222: the phone check-in's ID photo is transient -- held outside this table while the check is open, shown to
 * the reviewer, and dropped the moment the check is decided (and on abandon or timeout, by its owner). The phone
 * check-in provides this under ID_PHOTOS; without it the queue shows no photo.
 */
export interface TransientIdPhotos {
  /** A short-lived link (or data URI) for an open check, or null. */
  get(ctx: TenantContext, reviewId: string): Promise<string | null>;
  drop(ctx: TenantContext, reviewId: string): Promise<void>;
}
export const ID_PHOTOS = Symbol('ID_PHOTOS');

/** Why a check is in the queue, by its source (the phone check-in adds its own). */
const SOURCE_REASON: Record<string, string> = { manual: 'Asked for a manual identity check', phone: 'Phone check-in: photo ID and selfie' };

export interface IdReviewView {
  id: string;
  source: string;
  candidate: string;
  test: string;
  reason: string;
  since: string;
  status: 'pending' | 'refusal_proposed';
  proposal: { by: string; reason: string; mine: boolean } | null;
  photo: string | null;
}

const OPEN = ['pending', 'refusal_proposed'];
const MIN_REASON = 10;
const reasonOf = (r: string | undefined) => {
  const t = (r ?? '').trim();
  if (t.length < MIN_REASON) throw new BadRequestException(`Give a reason of at least ${MIN_REASON} characters.`);
  return t;
};

@Injectable()
export class IdReviewService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    @Optional() @Inject(ID_PHOTOS) private readonly photos?: TransientIdPhotos,
  ) {}

  async queue(ctx: TenantContext, userId: string): Promise<IdReviewView[]> {
    const rows = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const rows = await tx.idReview.findMany({
        where: { status: { in: OPEN } },
        orderBy: { createdAt: 'asc' },
        take: 200,
        select: { id: true, source: true, status: true, createdAt: true, proposedBy: true, proposedReason: true, invitation: { select: { candidate: { select: { name: true } }, exam: { select: { title: true } } } } },
      });
      const ids = [...new Set(rows.map((r) => r.proposedBy).filter((x): x is string => Boolean(x)))];
      const users = ids.length ? await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } }) : [];
      const who = new Map(users.map((u) => [u.id, u.name?.trim() || u.email]));
      return rows.map((r) => ({
        id: r.id,
        candidate: r.invitation.candidate.name,
        test: r.invitation.exam.title,
        source: r.source,
        reason: SOURCE_REASON[r.source] ?? 'Identity check',
        since: r.createdAt.toISOString(),
        status: r.status as IdReviewView['status'],
        proposal: r.status === 'refusal_proposed' && r.proposedBy ? { by: who.get(r.proposedBy) ?? 'Someone', reason: r.proposedReason ?? '', mine: r.proposedBy === userId } : null,
        photo: null as string | null,
      }));
    });
    if (this.photos) for (const r of rows) r.photo = await this.photos.get(ctx, r.id);
    return rows;
  }

  /** One reviewer clears a pending check (a proposed refusal is for a second reviewer to confirm or send back). */
  async clear(ctx: TenantContext, userId: string, id: string, reason: string) {
    const why = reasonOf(reason);
    return this.step(ctx, id, 'pending', { status: 'cleared', clearedBy: userId, clearedAt: new Date(), reason: why }, (tx) =>
      AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.id_review.cleared', entityType: 'id_review', entityId: id, metadata: { reason: why } }),
    );
  }

  /** Answer 3221: a phone check whose photos can't be judged goes back to the candidate to take them again. */
  async askAgain(ctx: TenantContext, userId: string, id: string, reason: string) {
    const why = reasonOf(reason);
    const r = await this.tenantPrisma.forTenant(ctx, (tx) => tx.idReview.findUnique({ where: { id }, select: { source: true } }));
    if (!r) throw new NotFoundException('This ID check was not found.');
    if (r.source !== 'phone') throw new BadRequestException('Only a phone check-in can be asked again.');
    return this.step(ctx, id, 'pending', { status: 'retake', reason: why }, (tx) =>
      AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.id_review.asked_again', entityType: 'id_review', entityId: id, metadata: { reason: why } }),
    );
  }

  async proposeRefusal(ctx: TenantContext, userId: string, id: string, reason: string) {
    const why = reasonOf(reason);
    return this.step(ctx, id, 'pending', { status: 'refusal_proposed', proposedBy: userId, proposedAt: new Date(), proposedReason: why }, (tx) =>
      AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.id_review.refusal_proposed', entityType: 'id_review', entityId: id, metadata: { reason: why } }),
    );
  }

  async confirmRefusal(ctx: TenantContext, userId: string, id: string) {
    await this.notProposer(ctx, userId, id);
    return this.step(ctx, id, 'refusal_proposed', { status: 'refused', refusedBy: userId, refusedAt: new Date() }, (tx) =>
      AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.id_review.refusal_confirmed', entityType: 'id_review', entityId: id }),
    );
  }

  async sendBack(ctx: TenantContext, userId: string, id: string, reason: string) {
    const why = reasonOf(reason);
    await this.notProposer(ctx, userId, id);
    return this.step(ctx, id, 'refusal_proposed', { status: 'pending', proposedBy: null, proposedAt: null, proposedReason: null }, (tx) =>
      AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.id_review.refusal_sent_back', entityType: 'id_review', entityId: id, metadata: { reason: why } }),
    );
  }

  private async notProposer(ctx: TenantContext, userId: string, id: string) {
    const r = await this.tenantPrisma.forTenant(ctx, (tx) => tx.idReview.findUnique({ where: { id }, select: { proposedBy: true } }));
    if (!r) throw new NotFoundException('This ID check was not found.');
    if (r.proposedBy === userId) throw new ForbiddenException('A second, different reviewer decides a refusal you proposed.');
  }

  /** One conditional update: the check moves only from the expected state (two reviewers at once: one wins). */
  private async step(ctx: TenantContext, id: string, from: string, data: Prisma.IdReviewUpdateManyMutationInput, audit: (tx: Prisma.TransactionClient) => Promise<unknown>) {
    const out = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const { count } = await tx.idReview.updateMany({ where: { id, status: from }, data });
      if (!count) {
        if (!(await tx.idReview.count({ where: { id } }))) throw new NotFoundException('This ID check was not found.');
        throw new ConflictException('Someone already decided this ID check. Refresh the queue.');
      }
      await audit(tx);
      return { status: data.status as string };
    });
    // Answer 3222: a decided check keeps no photo (a proposal is not a decision; send back keeps it open).
    if (data.status === 'cleared' || data.status === 'refused' || data.status === 'retake') await this.photos?.drop(ctx, id);
    return out;
  }
}
