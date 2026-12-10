import { Injectable, Logger } from '@nestjs/common';
import { BlobStorageService, LOCAL_BLOB_PREFIX, TenantContext, TenantPrismaService, photosToDrop } from '@exam-platform/shared';
import { RETENTION_MIN_DAYS, pastRetention, retentionByCompany, retentionCutoff } from '../assessments/asmt-rules';
import type { TransientIdPhotos } from '../assessments/integrity/id-review.service';

// Phone check-in (answers 3221, 3222): the ID review queue's photo, and the phone photos' sweeps.
// - The reviewer sees the ID front through a short-lived link while the check is open; the decision drops the ID photos.
// - A check-in not finished in time (timeout) or replaced (abandon) loses every photo.
// - A finished check-in's ID photos never outlive ID_PHOTO_MAX_MS, decided or not; the selfie and room photos follow the
//   company's asmt.retention.
export const ID_PHOTO_MAX_MS = 48 * 3_600_000;
const LINK_TTL_MS = 5 * 60_000;
const SYSTEM = { organizationId: null, isSuperAdmin: true };
const PHOTOS = { id: true, organizationId: true, idFrontPath: true, idBackPath: true, selfiePath: true, roomPaths: true } as const;

@Injectable()
export class PhoneCheckinPhotosService implements TransientIdPhotos {
  private readonly logger = new Logger(PhoneCheckinPhotosService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly blobStorage: BlobStorageService,
  ) {}

  async get(ctx: TenantContext, reviewId: string): Promise<string | null> {
    const row = await this.tenantPrisma.forTenant(ctx, (tx) => tx.phoneCheckin.findFirst({ where: { idReviewId: reviewId, idFrontPath: { not: null } }, select: { idFrontPath: true } }));
    const ref = row?.idFrontPath;
    if (!ref) return null;
    try {
      // A laptop with no blob store keeps files in a folder: they are read through the API, never linked (dev only).
      if (ref.startsWith(LOCAL_BLOB_PREFIX)) return `data:image/${ref.endsWith('.png') ? 'png' : 'jpeg'};base64,${(await this.blobStorage.downloadToBuffer(ref)).toString('base64')}`;
      return (await this.blobStorage.signIfOurs(ref, LINK_TTL_MS)) as string;
    } catch (e) {
      // One unreadable photo must not take the whole queue down: that check shows no photo.
      this.logger.warn(`ID photo not readable for review ${reviewId}: ${(e as Error).message}`);
      return null;
    }
  }

  /** The check is decided (cleared, refused, or asked again): its ID photos go. */
  async drop(ctx: TenantContext, reviewId: string): Promise<void> {
    const rows = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const rows = await tx.phoneCheckin.findMany({ where: { idReviewId: reviewId }, select: PHOTOS });
      if (rows.length) await tx.phoneCheckin.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { idFrontPath: null, idBackPath: null } });
      return rows;
    });
    await this.deleteAll(rows.flatMap((r) => photosToDrop(r, 'id').paths));
  }

  /** Every few minutes: timed-out check-ins, ID photos past their cap, and selfie and room photos past retention. */
  async sweep(now: Date = new Date()): Promise<number> {
    try {
      const [timedOut, oldId, days, kept] = await this.tenantPrisma.forTenant(SYSTEM, async (tx) => {
        const timedOut = await tx.phoneCheckin.findMany({ where: { status: { in: ['waiting', 'opened'] }, expiresAt: { lte: now } }, select: PHOTOS, take: 500 });
        if (timedOut.length) await tx.phoneCheckin.updateMany({ where: { id: { in: timedOut.map((r) => r.id) } }, data: { status: 'abandoned', idFrontPath: null, idBackPath: null, selfiePath: null, roomPaths: [] } });
        const oldId = await tx.phoneCheckin.findMany({ where: { OR: [{ idFrontPath: { not: null } }, { idBackPath: { not: null } }], createdAt: { lte: new Date(now.getTime() - ID_PHOTO_MAX_MS) } }, select: PHOTOS, take: 500 });
        if (oldId.length) await tx.phoneCheckin.updateMany({ where: { id: { in: oldId.map((r) => r.id) } }, data: { idFrontPath: null, idBackPath: null } });
        const days = await retentionByCompany(tx);
        const kept = await tx.phoneCheckin.findMany({ where: { OR: [{ selfiePath: { not: null } }, { roomPaths: { isEmpty: false } }], createdAt: { lt: retentionCutoff(now, RETENTION_MIN_DAYS) } }, select: { ...PHOTOS, createdAt: true }, take: 500 });
        return [timedOut, oldId, days, kept] as const;
      });
      const expired = kept.filter((r) => pastRetention(r.createdAt, r.organizationId, days, now));
      if (expired.length)
        await this.tenantPrisma.forTenant(SYSTEM, (tx) => tx.phoneCheckin.updateMany({ where: { id: { in: expired.map((r) => r.id) } }, data: { selfiePath: null, roomPaths: [] } }));
      await this.deleteAll([
        ...timedOut.flatMap((r) => photosToDrop(r, 'all').paths),
        ...oldId.flatMap((r) => photosToDrop(r, 'id').paths),
        ...expired.flatMap((r) => [...(r.selfiePath ? [r.selfiePath] : []), ...r.roomPaths]),
      ]);
      return timedOut.length + oldId.length + expired.length;
    } catch (error) {
      this.logger.warn(`Phone check-in sweep failed: ${error instanceof Error ? error.message : String(error)}`);
      return 0;
    }
  }

  // A failed blob delete must not keep the row's paths: the reference is cleared either way.
  private async deleteAll(paths: string[]) {
    for (const p of paths) await this.blobStorage.deleteByUrl(p).catch((e: unknown) => this.logger.warn(`Phone check-in photo not deleted: ${(e as Error).message}`));
  }
}
