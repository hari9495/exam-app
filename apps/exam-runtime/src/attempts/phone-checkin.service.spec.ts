import { BadRequestException, ConflictException, ForbiddenException, GoneException } from '@nestjs/common';
import { secretHash } from '@exam-platform/shared';
import { PhoneCheckinService, assertIdCheckCleared, readPhoto } from './phone-checkin.service';

// Answers 3221, 3222: the phone check-in's rules, with the database stubbed (the e2e runs them against the real one).
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64')}`;
const KEY = 'k'.repeat(43);
const future = () => new Date(Date.now() + 60_000);

function setup(over: { row?: Record<string, unknown>; idCheck?: string | null; review?: { status: string } | null; updated?: number } = {}) {
  const row = { id: 'pc-1', organizationId: 'org-1', invitationId: 'inv-1', status: 'opened', keyHash: secretHash(KEY), expiresAt: future(), idFrontPath: 'f', idBackPath: 'b', selfiePath: 's', roomPaths: ['r1', 'r2', 'r3', 'r4'], invitation: { exam: { idCheck: over.idCheck === undefined ? 'person' : over.idCheck }, candidate: { name: 'Asha' } }, ...over.row };
  const tx = {
    phoneCheckin: { findUnique: jest.fn().mockResolvedValue(row), updateMany: jest.fn().mockResolvedValue({ count: over.updated ?? 1 }), findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    idReview: { create: jest.fn().mockResolvedValue({ id: 'rev-1' }), findFirst: jest.fn().mockResolvedValue(over.review ?? null) },
    setting: { findFirst: jest.fn().mockResolvedValue(null) },
    organization: { findUnique: jest.fn().mockResolvedValue({ name: 'Kaveri' }) },
  };
  const tenantPrisma = { forTenant: jest.fn((_ctx: unknown, fn: (t: typeof tx) => unknown) => fn(tx)) };
  const blob = { upload: jest.fn(async (p: string) => `blob://${p}`), deleteByUrl: jest.fn().mockResolvedValue('deleted') };
  const audit = { record: jest.fn() };
  const svc = new PhoneCheckinService(tenantPrisma as never, blob as never, audit as never);
  return { svc, tx, blob };
}

describe('PhoneCheckinService (answers 3221, 3222)', () => {
  it('reads a JPEG; negative: anything else dressed as one is refused', () => {
    expect(readPhoto(JPEG).type).toBe('image/jpeg');
    expect(() => readPhoto(`data:image/jpeg;base64,${Buffer.from('<svg/>').toString('base64')}`)).toThrow(BadRequestException);
    expect(() => readPhoto('not a photo')).toThrow(BadRequestException);
  });

  it('the code opens once: the key is stored only as its hash; negative: a used or expired code is gone', async () => {
    const { svc, tx } = setup({ row: { status: 'waiting', expiresAt: future() } });
    const opened = await svc.open('t'.repeat(43));
    expect(opened).toMatchObject({ checkinId: 'pc-1', candidateName: 'Asha', companyName: 'Kaveri' });
    expect(tx.phoneCheckin.updateMany.mock.calls[0][0]).toMatchObject({ where: { status: 'waiting', openedAt: null }, data: { keyHash: secretHash(opened.key) } });
    tx.phoneCheckin.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(svc.open('t'.repeat(43))).rejects.toThrow(GoneException);
    tx.phoneCheckin.findUnique.mockResolvedValueOnce({ id: 'pc-1', expiresAt: new Date(Date.now() - 1) });
    await expect(svc.open('t'.repeat(43))).rejects.toThrow(GoneException);
    await expect(svc.open('short')).rejects.toThrow(GoneException);
  });

  it("negative: another check-in's key is refused (403); an expired check-in is gone (410)", async () => {
    await expect(setup().svc.upload('pc-1', 'x'.repeat(43), 'selfie', undefined, JPEG)).rejects.toThrow(ForbiddenException);
    await expect(setup({ row: { expiresAt: new Date(Date.now() - 1) } }).svc.upload('pc-1', KEY, 'selfie', undefined, JPEG)).rejects.toThrow(GoneException);
    await expect(setup({ row: { status: 'abandoned' } }).svc.finish('pc-1', KEY)).rejects.toThrow(GoneException);
  });

  it('a retaken photo replaces the old one and deletes it', async () => {
    const { svc, blob } = setup();
    await svc.upload('pc-1', KEY, 'id_front', undefined, JPEG);
    expect(blob.deleteByUrl).toHaveBeenCalledWith('f');
    await expect(svc.upload('pc-1', KEY, 'room', 7, JPEG)).rejects.toThrow(BadRequestException);
  });

  it('finish sends it to the ID review queue (source phone); negative: not before every photo is taken', async () => {
    const { svc, tx, blob } = setup();
    await svc.finish('pc-1', KEY);
    expect(tx.idReview.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ source: 'phone' }) }));
    expect(blob.deleteByUrl).not.toHaveBeenCalled();
    await expect(setup({ row: { roomPaths: ['r1'] } }).svc.finish('pc-1', KEY)).rejects.toThrow(BadRequestException);
  });

  it('with no ID check any more the ID photos are deleted at once, never queued', async () => {
    const { svc, tx, blob } = setup({ idCheck: 'off' });
    await svc.finish('pc-1', KEY);
    expect(tx.idReview.create).not.toHaveBeenCalled();
    expect(blob.deleteByUrl.mock.calls.map((c) => c[0]).sort()).toEqual(['b', 'f']);
  });

  it('negative: a second open check is refused while one is pending', async () => {
    const { svc, tx } = setup();
    tx.idReview.create.mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
    await expect(svc.finish('pc-1', KEY)).rejects.toThrow(ConflictException);
  });

  it('required mode blocks the start until cleared; person and off modes never block', async () => {
    const check = (idCheck: string, review: { status: string } | null) => {
      const { tx } = setup({ idCheck, review });
      return assertIdCheckCleared(tx as never, 'org-1', 'inv-1', idCheck);
    };
    await expect(check('required', null)).rejects.toMatchObject({ response: { code: 'ID_CHECK_REQUIRED' } });
    await expect(check('required', { status: 'pending' })).rejects.toThrow(ForbiddenException);
    await expect(check('required', { status: 'cleared' })).resolves.toBeUndefined();
    await expect(check('person', null)).resolves.toBeUndefined();
    await expect(check('off', null)).resolves.toBeUndefined();
  });
});
