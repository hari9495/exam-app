import { ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { AuditService, type TenantContext } from '@exam-platform/shared';
import { IdReviewService, type TransientIdPhotos } from './id-review.service';

// Proctoring part 3: the two-person refusal, the reason rule, one decision wins, and answer 3222's transient photo
// (shown while open, dropped on clear or refusal, kept through a proposal).
describe('IdReviewService', () => {
  const ctx = { organizationId: 'org-1', isSuperAdmin: false } as TenantContext;
  const setup = (row: { status: string; proposedBy?: string | null }, updated = 1) => {
    const tx = {
      idReview: {
        updateMany: jest.fn().mockResolvedValue({ count: updated }),
        count: jest.fn().mockResolvedValue(1),
        findUnique: jest.fn().mockResolvedValue({ proposedBy: row.proposedBy ?? null }),
        findMany: jest.fn().mockResolvedValue([{ id: 'r1', source: 'manual', status: row.status, createdAt: new Date('2026-12-09T05:30:00Z'), proposedBy: row.proposedBy ?? null, proposedReason: 'Face did not match', invitation: { candidate: { name: 'Asha' }, exam: { title: 'Java' } } }]),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'u1', name: 'Priya', email: 'p@x' }]) },
    };
    const prisma = { forTenant: jest.fn((_c: unknown, fn: (t: typeof tx) => unknown) => fn(tx)) };
    const photos: TransientIdPhotos = { get: jest.fn().mockResolvedValue('data:image/png;base64,AA'), drop: jest.fn().mockResolvedValue(undefined) };
    jest.spyOn(AuditService, 'recordIn').mockResolvedValue(undefined as never);
    return { tx, photos, svc: new IdReviewService(prisma as never, photos) };
  };

  it('clears with a reason, audits it and drops the transient photo', async () => {
    const { svc, tx, photos } = setup({ status: 'pending' });
    await expect(svc.clear(ctx, 'u1', 'r1', '  Matched the admit card  ')).resolves.toEqual({ status: 'cleared' });
    expect(tx.idReview.updateMany).toHaveBeenCalledWith({ where: { id: 'r1', status: 'pending' }, data: expect.objectContaining({ status: 'cleared', clearedBy: 'u1', reason: 'Matched the admit card' }) });
    expect(AuditService.recordIn).toHaveBeenCalledWith(tx, ctx, expect.objectContaining({ action: 'asmt.id_review.cleared', entityId: 'r1' }));
    expect(photos.drop).toHaveBeenCalledWith(ctx, 'r1');
  });

  it('a proposal keeps the photo; a second person confirms and the photo goes', async () => {
    const { svc, photos } = setup({ status: 'refusal_proposed', proposedBy: 'u1' });
    await svc.proposeRefusal(ctx, 'u1', 'r1', 'Face did not match the card');
    expect(photos.drop).not.toHaveBeenCalled();
    await expect(svc.confirmRefusal(ctx, 'u2', 'r1')).resolves.toEqual({ status: 'refused' });
    expect(photos.drop).toHaveBeenCalledWith(ctx, 'r1');
  });

  it('negative: the proposer cannot confirm or send back; a short reason is refused; a decided check conflicts', async () => {
    const { svc, photos } = setup({ status: 'refusal_proposed', proposedBy: 'u1' });
    await expect(svc.confirmRefusal(ctx, 'u1', 'r1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.sendBack(ctx, 'u1', 'r1', 'Ask for a video check')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.clear(ctx, 'u2', 'r1', 'too short')).rejects.toBeInstanceOf(BadRequestException);
    const done = setup({ status: 'cleared' }, 0);
    await expect(done.svc.clear(ctx, 'u2', 'r1', 'Matched the admit card')).rejects.toBeInstanceOf(ConflictException);
    expect(photos.drop).not.toHaveBeenCalled();
  });

  it('the queue shows the reason by source, the proposal (mine or not) and the open photo', async () => {
    const { svc } = setup({ status: 'refusal_proposed', proposedBy: 'u1' });
    const [r] = await svc.queue(ctx, 'u1');
    expect(r).toMatchObject({ reason: 'Asked for a manual identity check', proposal: { by: 'Priya', mine: true }, photo: 'data:image/png;base64,AA' });
    expect((await svc.queue(ctx, 'u2'))[0]!.proposal!.mine).toBe(false);
  });

  // Answer 3221: ask again is for phone check-ins only; the photo goes and the candidate takes new ones.
  it('asks a phone check again: retake, audited, photo dropped; negative: a manual check, a short reason, a missing one', async () => {
    const { svc, tx, photos } = setup({ status: 'pending' });
    tx.idReview.findUnique.mockResolvedValue({ source: 'phone', proposedBy: null });
    await expect(svc.askAgain(ctx, 'u1', 'r1', 'The ID photo is too dark')).resolves.toEqual({ status: 'retake' });
    expect(tx.idReview.updateMany).toHaveBeenCalledWith({ where: { id: 'r1', status: 'pending' }, data: expect.objectContaining({ status: 'retake' }) });
    expect(AuditService.recordIn).toHaveBeenCalledWith(tx, ctx, expect.objectContaining({ action: 'asmt.id_review.asked_again' }));
    expect(photos.drop).toHaveBeenCalledWith(ctx, 'r1');
    await expect(svc.askAgain(ctx, 'u1', 'r1', 'short')).rejects.toBeInstanceOf(BadRequestException);
    tx.idReview.findUnique.mockResolvedValue({ source: 'manual', proposedBy: null });
    await expect(svc.askAgain(ctx, 'u1', 'r1', 'The ID photo is too dark')).rejects.toBeInstanceOf(BadRequestException);
    tx.idReview.findUnique.mockResolvedValue(null);
    await expect(svc.askAgain(ctx, 'u1', 'r1', 'The ID photo is too dark')).rejects.toThrow('not found');
  });
});
