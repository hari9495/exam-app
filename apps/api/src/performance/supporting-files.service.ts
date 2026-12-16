import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import type { ScopeUser } from '../access/scope';
import { FilesService } from '../documents/files.service';
import { PerformanceGoalsService } from './goals.service';
import { PerformanceReviewsService } from './reviews.service';

const MIME = ['application/pdf', 'image/jpeg', 'image/png'] as const;
const MAX_FILES = 5;

/**
 * Answer 3306 (7): supporting files on a goal check-in (its author adds them) and on a self-review answer (the person,
 * while their self review is open). Off unless the company turns perf.review.attachments on. Who may read one is who
 * may read the goal or the self review (the goal and review services decide; anyone else 404). Adds and reads audited.
 */
@Injectable()
export class PerformanceSupportingFilesService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
    private readonly goals: PerformanceGoalsService,
    private readonly reviews: PerformanceReviewsService,
  ) {}

  private async store(ctx: TenantContext, kind: 'checkin' | 'self_review', refId: string, itemId: string | null, file: Express.Multer.File | undefined, check: (tx: Tx, c: CompanyContext) => Promise<void>) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a file to attach.');
    const fileId = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if ((await settingFor(tx, c, 'perf.review.attachments', { legalEntityId: '' })) !== 'on') throw new ConflictException('Your company does not take supporting files here.');
      await check(tx, c);
      if ((await tx.perfSupportingFile.count({ where: { organizationId: c.organizationId, kind, refId, itemId } })) >= MAX_FILES) throw new ConflictException(`Up to ${MAX_FILES} files go with each one.`);
      const stored = await this.files.storeIn(tx, c, { area: 'perf-support', name: file.originalname, data: file.buffer, allowedMime: MIME, maxMb: 10, via: 'self' });
      await tx.perfSupportingFile.create({ data: { organizationId: c.organizationId, kind, refId, itemId, fileId: stored.id, createdBy: c.userId ?? null } });
      await audit(tx, c, 'perf.supporting_file.added', kind === 'checkin' ? 'goal_checkin' : 'review', refId, { fileId: stored.id, itemId, sha256: stored.sha256 });
      return stored.id;
    });
    void this.files.scan(ctx.organizationId!, fileId).catch(() => undefined);
    return fileId;
  }

  /** A file on my check-in (the check-in's author only, while the goal is open to me). */
  async addToCheckin(ctx: TenantContext, user: ScopeUser, goalId: string, checkinId: string, file?: Express.Multer.File) {
    await this.goals.get(ctx, user, goalId); // 404 when the goal is not mine to see
    await this.store(ctx, 'checkin', checkinId, null, file, async (tx, c) => {
      const k = await tx.goalCheckin.findFirst({ where: { organizationId: c.organizationId, id: checkinId, goalId } });
      if (!k) throw new NotFoundException('No such check-in.');
      if (!c.userId || k.byUserId !== c.userId) throw new ForbiddenException('Only the person who checked in adds files to it.');
    });
    return this.goals.get(ctx, user, goalId);
  }

  /** A file on an answer of my self review (a goal or question of the review), while I may still change it. */
  async addToSelfReview(ctx: TenantContext, user: ScopeUser, reviewId: string, itemId: string, file?: Express.Multer.File) {
    const r = await this.reviews.get(ctx, user, reviewId);
    if (!r.can.self) throw new ForbiddenException('Files go with your own self review while it is open.');
    // Goal answers only: the period's goals and the questions of the goals section.
    const items = new Set([...r.goals.map((g) => g.id), ...r.template.sections.filter((s) => s.kind === 'goals').flatMap((s) => s.questions.map((q) => q.id))]);
    if (!items.has(itemId)) throw new BadRequestException('Choose a goal or question of this review.');
    await this.store(ctx, 'self_review', reviewId, itemId, file, async () => undefined);
    return this.reviews.get(ctx, user, reviewId);
  }

  /**
   * The uploader removes their own file while the check-in's goal is active or the self review is still theirs to
   * change; anyone else 404, a submitted or locked one 409. Audited; the link and file rows go through the owner's
   * erase function and the stored bytes are purged after the commit.
   */
  async remove(ctx: TenantContext, user: ScopeUser, id: string) {
    const row = await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.perfSupportingFile.findFirst({ where: { organizationId: c.organizationId, id, createdBy: c.userId ?? '00000000-0000-0000-0000-000000000000' } }));
    if (!row) throw new NotFoundException('No such file.');
    if (row.kind === 'checkin') {
      const k = await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.goalCheckin.findFirst({ where: { organizationId: c.organizationId, id: row.refId }, select: { goalId: true } }));
      if (!k) throw new NotFoundException('No such file.');
      if ((await this.goals.get(ctx, user, k.goalId)).status !== 'active') throw new ConflictException('The goal is closed, so its files stay.');
    } else if (!(await this.reviews.get(ctx, user, row.refId)).can.self) throw new ConflictException('Your self review is submitted, so its files stay.');
    const ref = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const out = await tx.$queryRaw<{ ref: string | null }[]>`SELECT erase_perf_supporting_file(${c.organizationId}::uuid, ${id}::uuid, ${c.userId}::uuid) AS ref`;
      if (!out[0]?.ref) throw new NotFoundException('No such file.');
      await audit(tx, c, 'perf.supporting_file.removed', row.kind === 'checkin' ? 'goal_checkin' : 'review', row.refId, { fileId: row.fileId, itemId: row.itemId });
      return out[0].ref;
    });
    await this.files.drop(ref);
  }

  /** Download: whoever may see the goal (check-in) or the self review; anyone else 404. Clean files only. */
  async download(ctx: TenantContext, user: ScopeUser, id: string) {
    const row = await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.perfSupportingFile.findFirst({ where: { organizationId: c.organizationId, id } }));
    if (!row) throw new NotFoundException('No such file.');
    if (row.kind === 'checkin') {
      const goalId = await inCompany(this.tenantPrisma, ctx, async (tx, c) => (await tx.goalCheckin.findFirst({ where: { organizationId: c.organizationId, id: row.refId }, select: { goalId: true } }))?.goalId);
      if (!goalId) throw new NotFoundException('No such file.');
      await this.goals.get(ctx, user, goalId);
    } else if (!(await this.reviews.get(ctx, user, row.refId)).selfFiles.some((f) => f.id === id)) throw new NotFoundException('No such file.');
    const f = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const file = await tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: row.fileId } });
      if (file.scanStatus !== 'clean') throw new ConflictException('The file is still being checked. Try again in a minute.');
      await audit(tx, c, 'perf.supporting_file.downloaded', row.kind === 'checkin' ? 'goal_checkin' : 'review', row.refId, { fileId: row.fileId });
      return file;
    });
    return { file: await this.files.bytes(f), name: f.fileName, contentType: f.mime };
  }
}
