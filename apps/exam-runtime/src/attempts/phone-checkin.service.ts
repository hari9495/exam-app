import { BadRequestException, ConflictException, ForbiddenException, GoneException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { AuditService, BlobStorageService, PHONE_CHECKIN_TTL_MS, PHONE_ROOM_PHOTOS, TenantPrismaService, evidenceType, idCheckMode, photosToDrop, secretHash, type IdCheckMode } from '@exam-platform/shared';
import { CandidateSession } from '../candidate-auth/current-candidate.decorator';

// Phone check-in (answers 3221, 3222). The laptop asks for a QR code: a random token (only its hash is stored), single
// use, bound to this invitation, working for 15 minutes. The phone's browser opens it once and gets its own key for the
// uploads: a selfie, the ID front and back, and 4 room photos, then "put the phone away". With an ID check the finished
// check-in waits in the ID review queue (source 'phone'); in required mode the test does not start until it is cleared.
// The ID photos are transient (dropped on the decision, abandon and timeout); nothing about the ID is kept but the
// review's "checked by X at T".

export type PhotoKind = 'selfie' | 'id_front' | 'id_back' | 'room';
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const SYSTEM = { organizationId: null, isSuperAdmin: true };

export interface PhoneCheckinStatus {
  mode: IdCheckMode;
  /** The latest check-in: waiting for the phone, opened on it, done; null when none is open or done. */
  checkin: { status: 'waiting' | 'opened' | 'done'; expiresAt: string } | null;
  /** The phone check's review: a proposed refusal still reads 'pending'. */
  review: 'pending' | 'cleared' | 'refused' | 'retake' | null;
  /** Required mode: the test starts only once the check is cleared. */
  blocksStart: boolean;
}

const reviewState = (s: string | undefined): PhoneCheckinStatus['review'] =>
  s === undefined ? null : s === 'cleared' || s === 'refused' || s === 'retake' ? s : 'pending';

/** Decodes an uploaded photo: a JPEG or PNG by its first bytes, at most 5 MB. */
export function readPhoto(dataUri: unknown): { buf: Buffer; type: 'image/jpeg' | 'image/png' } {
  const m = typeof dataUri === 'string' ? /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(dataUri) : null;
  if (!m) throw new BadRequestException('The photo could not be read. Take it again.');
  const buf = Buffer.from(m[1]!, 'base64');
  if (buf.length === 0 || buf.length > PHOTO_MAX_BYTES) throw new BadRequestException('The photo is empty or larger than 5 MB. Take it again.');
  const type = evidenceType(buf);
  if (type !== 'image/jpeg' && type !== 'image/png') throw new BadRequestException('The photo could not be read. Take it again.');
  return { buf, type };
}

const sameSecret = (secret: string, hash: string | null) => {
  if (!hash) return false;
  const a = Buffer.from(secretHash(secret), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
};

@Injectable()
export class PhoneCheckinService {
  private readonly logger = new Logger(PhoneCheckinService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly blobStorage: BlobStorageService,
    private readonly audit: AuditService,
  ) {}

  private async invitationOf(invitationId: string) {
    const inv = await this.tenantPrisma.forTenant(SYSTEM, (tx) =>
      tx.invitation.findUnique({ where: { id: invitationId }, select: { id: true, organizationId: true, exam: { select: { idCheck: true } }, attempt: { select: { id: true } } } }),
    );
    if (!inv?.organizationId) throw new UnauthorizedException('Invalid candidate session');
    return inv as typeof inv & { organizationId: string };
  }

  private ctx(organizationId: string) {
    return { organizationId, isSuperAdmin: false };
  }

  /** The laptop's view: the mode, the latest check-in and its review. */
  async status(session: CandidateSession): Promise<PhoneCheckinStatus> {
    const inv = await this.invitationOf(session.invitationId);
    return this.tenantPrisma.forTenant(this.ctx(inv.organizationId), (tx) => statusOf(tx, inv.organizationId, inv.id, inv.exam.idCheck));
  }

  /** A new QR code. Any open one for this invitation is abandoned and its photos deleted. */
  async begin(session: CandidateSession): Promise<{ token: string; expiresAt: string }> {
    const inv = await this.invitationOf(session.invitationId);
    if (inv.attempt) throw new ConflictException('Your test has started. The ID check is done before the test.');
    const ctx = this.ctx(inv.organizationId);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + PHONE_CHECKIN_TTL_MS);
    const open = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const now = await statusOf(tx, inv.organizationId, inv.id, inv.exam.idCheck);
      if (now.mode === 'off') throw new BadRequestException('This test has no ID check.');
      if (now.review === 'pending') throw new ConflictException('A person is checking your ID. You will see the answer here.');
      if (now.review === 'cleared') throw new ConflictException('Your ID check is approved. You can start the test.');
      if (now.review === 'refused') throw new ConflictException('Your ID check was refused. Contact the person who invited you.');
      const stale = await tx.phoneCheckin.findMany({ where: { invitationId: inv.id, status: { in: ['waiting', 'opened'] } }, select: { id: true, idFrontPath: true, idBackPath: true, selfiePath: true, roomPaths: true } });
      if (stale.length) await tx.phoneCheckin.updateMany({ where: { id: { in: stale.map((s) => s.id) } }, data: { status: 'abandoned', ...photosToDrop(stale[0]!, 'all').data } });
      await tx.phoneCheckin.create({ data: { organizationId: inv.organizationId, invitationId: inv.id, tokenHash: secretHash(token), expiresAt } });
      return stale;
    });
    await this.deleteAll(open.flatMap((s) => photosToDrop(s, 'all').paths));
    return { token, expiresAt: expiresAt.toISOString() };
  }

  /** The phone opens the code once: it gets the check-in's id and its own key for the uploads. */
  async open(token: string): Promise<{ checkinId: string; key: string; expiresAt: string; candidateName: string; companyName: string }> {
    const gone = new GoneException('This code has expired or was already used. Make a new one on your laptop.');
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw gone;
    const row = await this.tenantPrisma.forTenant(SYSTEM, (tx) => tx.phoneCheckin.findUnique({ where: { tokenHash: secretHash(token) }, select: { id: true, organizationId: true, invitationId: true, expiresAt: true, invitation: { select: { candidate: { select: { name: true } } } } } }));
    if (!row || row.expiresAt <= new Date()) throw gone;
    const key = randomBytes(32).toString('base64url');
    // Single use: only the first open moves it from waiting (two phones at once: one wins).
    const { count } = await this.tenantPrisma.forTenant(this.ctx(row.organizationId), (tx) =>
      tx.phoneCheckin.updateMany({ where: { id: row.id, status: 'waiting', openedAt: null }, data: { status: 'opened', openedAt: new Date(), keyHash: secretHash(key) } }),
    );
    if (!count) throw gone;
    await this.audit.record(this.ctx(row.organizationId), { actorUserId: null, action: 'asmt.phone_checkin.opened', entityType: 'invitation', entityId: row.invitationId });
    const company = await this.tenantPrisma.forTenant(SYSTEM, (tx) => tx.organization.findUnique({ where: { id: row.organizationId }, select: { name: true } }));
    return { checkinId: row.id, key, expiresAt: row.expiresAt.toISOString(), candidateName: row.invitation.candidate.name, companyName: company?.name ?? '' };
  }

  /** The open check-in the phone's key belongs to; another check-in's key, a used-up or an expired one is refused. */
  private async opened(checkinId: string, key: string) {
    const row = await this.tenantPrisma.forTenant(SYSTEM, (tx) =>
      tx.phoneCheckin.findUnique({ where: { id: checkinId }, select: { id: true, organizationId: true, invitationId: true, status: true, keyHash: true, expiresAt: true, idFrontPath: true, idBackPath: true, selfiePath: true, roomPaths: true, invitation: { select: { exam: { select: { idCheck: true } } } } } }),
    );
    if (!row || typeof key !== 'string' || !sameSecret(key, row.keyHash)) throw new ForbiddenException('This phone is not paired with this check-in. Scan the code on your laptop again.');
    if (row.status !== 'opened') throw new GoneException('This check-in is finished or was replaced. Scan the new code on your laptop.');
    if (row.expiresAt <= new Date()) throw new GoneException('This code has expired. Make a new one on your laptop.');
    return row;
  }

  /** One photo from the phone. A retake replaces the earlier photo of that kind (the room: photo 1 to 4). */
  async upload(checkinId: string, key: string, kind: PhotoKind, index: number | undefined, dataUri: string): Promise<{ room: number }> {
    const row = await this.opened(checkinId, key);
    const photo = readPhoto(dataUri);
    if (kind === 'room' && (index === undefined || index < 0 || index >= PHONE_ROOM_PHOTOS)) throw new BadRequestException('Room photos are numbered 1 to 4.');
    const path = await this.blobStorage.upload(`phone-checkin/${row.organizationId}/${row.id}/${kind}-${randomUUID()}.${photo.type === 'image/png' ? 'png' : 'jpg'}`, photo.buf, photo.type);
    const rooms = [...row.roomPaths];
    let old: string | null | undefined;
    if (kind === 'room') {
      old = rooms[index!];
      rooms[index!] = path;
    } else old = kind === 'selfie' ? row.selfiePath : kind === 'id_front' ? row.idFrontPath : row.idBackPath;
    const data: Prisma.PhoneCheckinUpdateManyMutationInput =
      kind === 'room' ? { roomPaths: rooms.filter(Boolean) } : kind === 'selfie' ? { selfiePath: path } : kind === 'id_front' ? { idFrontPath: path } : { idBackPath: path };
    const { count } = await this.tenantPrisma.forTenant(this.ctx(row.organizationId), (tx) => tx.phoneCheckin.updateMany({ where: { id: row.id, status: 'opened' }, data }));
    if (!count) {
      await this.deleteAll([path]);
      throw new GoneException('This check-in is finished or was replaced. Scan the new code on your laptop.');
    }
    if (old) await this.deleteAll([old]);
    return { room: rooms.filter(Boolean).length };
  }

  /** All photos taken: the check-in is done; with an ID check it waits in the ID review queue. */
  async finish(checkinId: string, key: string): Promise<{ done: true }> {
    const row = await this.opened(checkinId, key);
    if (!row.selfiePath || !row.idFrontPath || !row.idBackPath || row.roomPaths.length < PHONE_ROOM_PHOTOS)
      throw new BadRequestException('Take the selfie, both sides of your ID and 4 room photos first.');
    const ctx = this.ctx(row.organizationId);
    const reviewed = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const mode = await idCheckMode(tx, row.organizationId, row.invitation.exam.idCheck);
      const review = mode === 'off' ? null : await tx.idReview.create({ data: { organizationId: row.organizationId, invitationId: row.invitationId, source: 'phone' }, select: { id: true } });
      const { count } = await tx.phoneCheckin.updateMany({ where: { id: row.id, status: 'opened' }, data: { status: 'done', doneAt: new Date(), idReviewId: review?.id ?? null, ...(review ? {} : photosToDrop(row, 'id').data) } });
      if (!count) throw new GoneException('This check-in is finished or was replaced.');
      return Boolean(review);
    }).catch((e: unknown) => {
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException('A person is already checking your ID.');
      throw e;
    });
    // No ID check any more (the company turned it off meanwhile): the ID photos go now.
    if (!reviewed) await this.deleteAll(photosToDrop(row, 'id').paths);
    await this.audit.record(ctx, { actorUserId: null, action: 'asmt.phone_checkin.done', entityType: 'invitation', entityId: row.invitationId });
    return { done: true };
  }

  private async deleteAll(paths: string[]) {
    for (const p of paths)
      await this.blobStorage.deleteByUrl(p).catch((e: unknown) => this.logger.warn(`Phone check-in photo not deleted: ${(e as Error).message}`));
  }
}

export async function statusOf(tx: Prisma.TransactionClient, organizationId: string, invitationId: string, examIdCheck: string | null): Promise<PhoneCheckinStatus> {
  const mode = await idCheckMode(tx, organizationId, examIdCheck);
  if (mode === 'off') return { mode, checkin: null, review: null, blocksStart: false };
  const [checkin, review] = await Promise.all([
    tx.phoneCheckin.findFirst({ where: { invitationId, status: { in: ['waiting', 'opened', 'done'] } }, orderBy: { createdAt: 'desc' }, select: { status: true, expiresAt: true } }),
    tx.idReview.findFirst({ where: { invitationId, source: 'phone' }, orderBy: { createdAt: 'desc' }, select: { status: true } }),
  ]);
  const state = reviewState(review?.status);
  // Asked again: the earlier done check-in no longer counts; a new code is needed.
  const live = checkin && (checkin.status === 'done' ? state !== 'retake' : checkin.expiresAt > new Date()) ? checkin : null;
  return {
    mode,
    checkin: live ? { status: live.status as 'waiting' | 'opened' | 'done', expiresAt: live.expiresAt.toISOString() } : null,
    review: state,
    blocksStart: mode === 'required' && state !== 'cleared',
  };
}

/** Required mode: the start is refused until a person cleared the phone check. */
export async function assertIdCheckCleared(tx: Prisma.TransactionClient, organizationId: string, invitationId: string, examIdCheck: string | null): Promise<void> {
  const s = await statusOf(tx, organizationId, invitationId, examIdCheck);
  if (s.blocksStart) throw new ForbiddenException({ code: 'ID_CHECK_REQUIRED', message: 'This test starts once a person has approved your ID check.' });
}

