import { ID_PHOTO_MAX_MS, PhoneCheckinPhotosService } from './phone-checkin-photos.service';

// Answer 3222: the phone check-in's ID photo is transient; the selfie and room photos follow asmt.retention.
const NOW = new Date('2026-12-10T06:00:00Z');
const row = (id: string, extra: Record<string, unknown> = {}) => ({ id, organizationId: 'org-1', idFrontPath: `${id}-f`, idBackPath: `${id}-b`, selfiePath: `${id}-s`, roomPaths: [`${id}-r1`], ...extra });

function setup(found: { timedOut?: unknown[]; oldId?: unknown[]; kept?: unknown[]; byReview?: unknown[] } = {}) {
  const findMany = jest.fn(async (a: { where: Record<string, unknown> }) => {
    if ('idReviewId' in a.where) return found.byReview ?? [];
    if ('status' in a.where) return found.timedOut ?? [];
    if ('createdAt' in a.where && 'OR' in a.where && JSON.stringify(a.where).includes('selfiePath')) return found.kept ?? [];
    return found.oldId ?? [];
  });
  const tx = { phoneCheckin: { findMany, findFirst: jest.fn().mockResolvedValue({ idFrontPath: 'front' }), updateMany: jest.fn() }, setting: { findMany: jest.fn().mockResolvedValue([{ organizationId: 'org-1', value: '30d' }]) } };
  const prisma = { forTenant: jest.fn((_c: unknown, fn: (t: typeof tx) => unknown) => fn(tx)) };
  const blob = { deleteByUrl: jest.fn().mockResolvedValue('deleted'), signIfOurs: jest.fn(async (v: string) => `${v}?signed`), downloadToBuffer: jest.fn().mockResolvedValue(Buffer.from('jpg')) };
  return { svc: new PhoneCheckinPhotosService(prisma as never, blob as never), tx, blob };
}

describe('PhoneCheckinPhotosService', () => {
  const ctx = { organizationId: 'org-1', isSuperAdmin: false };

  it('the reviewer sees a short-lived link to the ID front; the decision deletes the ID photos, not the selfie', async () => {
    const { svc, tx, blob } = setup({ byReview: [row('a')] });
    await expect(svc.get(ctx, 'rev-1')).resolves.toBe('front?signed');
    // Dev (no blob store): the folder copy is read through the API as a data URI, never linked.
    tx.phoneCheckin.findFirst.mockResolvedValueOnce({ idFrontPath: 'local-blob:phone-checkin/x/id_front-1.jpg' });
    await expect(svc.get(ctx, 'rev-1')).resolves.toBe(`data:image/jpeg;base64,${Buffer.from('jpg').toString('base64')}`);
    // Negative: an unreadable photo shows none, it does not fail the queue.
    tx.phoneCheckin.findFirst.mockResolvedValueOnce({ idFrontPath: 'local-blob:gone.jpg' });
    blob.downloadToBuffer.mockRejectedValueOnce(new Error('ENOENT'));
    await expect(svc.get(ctx, 'rev-1')).resolves.toBeNull();
    await svc.drop(ctx, 'rev-1');
    expect(tx.phoneCheckin.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['a'] } }, data: { idFrontPath: null, idBackPath: null } });
    expect(blob.deleteByUrl.mock.calls.map((c) => c[0]).sort()).toEqual(['a-b', 'a-f']);
  });

  it('a timed-out check-in loses every photo; an old ID photo goes even undecided; past retention the selfie and room go', async () => {
    const old = new Date(NOW.getTime() - 40 * 86_400_000);
    const { svc, blob } = setup({ timedOut: [row('t')], oldId: [row('o', { selfiePath: null, roomPaths: [] })], kept: [row('k', { idFrontPath: null, idBackPath: null, createdAt: old })] });
    await expect(svc.sweep(NOW)).resolves.toBe(3);
    expect(blob.deleteByUrl.mock.calls.map((c) => c[0]).sort()).toEqual(['k-r1', 'k-s', 'o-b', 'o-f', 't-b', 't-f', 't-r1', 't-s']);
    expect(ID_PHOTO_MAX_MS).toBe(48 * 3_600_000);
  });

  it('negative: inside retention the selfie stays; a failed blob delete does not stop the sweep', async () => {
    const recent = new Date(NOW.getTime() - 5 * 86_400_000);
    const { svc, blob } = setup({ timedOut: [row('t')], kept: [row('k', { createdAt: recent })] });
    blob.deleteByUrl.mockRejectedValueOnce(new Error('network'));
    await expect(svc.sweep(NOW)).resolves.toBe(1);
    expect(blob.deleteByUrl.mock.calls.map((c) => c[0])).not.toContain('k-s');
  });
});
