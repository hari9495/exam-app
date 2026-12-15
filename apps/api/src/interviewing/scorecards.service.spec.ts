import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { TenantContext } from '@exam-platform/shared';
import { ScorecardsService } from './scorecards.service';

// Answer 3328: the scorecard summary is rich text, cleaned on save; its pictures open only for readers of that scorecard.
describe('ScorecardsService rich summary', () => {
  const ORG = 'aaaaaaaa-0000-4000-8000-000000000001';
  const ME = 'b0000000-0000-4000-8000-000000000001';
  const PEER = 'b0000000-0000-4000-8000-000000000002';
  const IV = 'c0000000-0000-4000-8000-000000000001';
  const FILE = '1c7a6d2f-3e4b-4c6d-9e0f-1a2b3c4d5e6f';
  const PEER_FILE = '5abe016d-7c8f-4a01-9234-5e6f708192a3';
  const ctx = { organizationId: ORG, userId: ME, role: 'employee' } as TenantContext;
  const me = { userId: ME, role: 'employee', organizationId: ORG };
  const img = (id: string) => `<img src="/api/v1/interviews/${IV}/files/${id}" data-file-id="${id}" alt="board">`;

  function setup(cards: { id: string; panelistUserId: string; status: string; summary: string | null }[] = [], files: { id: string; area: string; uploadedBy: string | null }[] = []) {
    const update = jest.fn().mockResolvedValue({});
    const tx = {
      interview: { findFirst: jest.fn().mockResolvedValue({ id: IV, status: 'scheduled', panelists: [{ userId: ME }, { userId: PEER }], pipelineEntry: { job: { hiringManagerId: null, scorecardTemplateId: 't1' } }, scorecardTemplateId: 't1' }) },
      scorecardTemplate: { findFirst: jest.fn().mockResolvedValue({ id: 't1', scaleMax: 5, passBar: 3, items: [{ id: 'i1', label: 'Skill', weight: 1 }] }) },
      scorecard: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'card-1' }), update, findMany: jest.fn().mockResolvedValue(cards.map((c) => ({ ...c, ratings: [] }))) },
      scorecardRating: { upsert: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      file: { findMany: jest.fn().mockResolvedValue(files), findFirstOrThrow: jest.fn().mockImplementation(({ where }) => Promise.resolve({ id: where.id, fileName: 'x.png', mime: 'image/png' })) },
    };
    const tenantPrisma = { forTenant: jest.fn((_c, fn) => fn(tx)) };
    const prisma = {};
    const svc = new ScorecardsService(tenantPrisma as never, prisma as never, {} as never);
    jest.spyOn(svc, 'isRecruiter').mockResolvedValue(false);
    return { svc, update, tx };
  }

  it('saves a cleaned summary, keeping the panellist own picture and dropping mentions and scripts', async () => {
    const { svc, update } = setup([], [{ id: FILE, area: 'rich-text', uploadedBy: ME }]);
    await svc.save(ctx, IV, me, { ratings: [], summary: `<p><b>Hire</b> <span data-type="mention" data-id="${PEER}" data-label="Ravi">@Ravi</span><script>x</script></p><p>${img(FILE)}</p>` }, false);
    const summary = update.mock.calls[0][0].data.summary as string;
    expect(summary).toContain('<b>Hire</b> @Ravi');
    expect(summary).not.toContain('data-type="mention"');
    expect(summary).not.toContain('script');
    expect(summary).toContain(`data-file-id="${FILE}"`);
  });

  it('stores an empty-once-cleaned summary as nothing and refuses over 8,000 characters', async () => {
    const { svc, update } = setup();
    await svc.save(ctx, IV, me, { ratings: [], summary: '<p><script>x</script></p>' }, false);
    expect(update.mock.calls[0][0].data.summary).toBeNull();
    await expect(svc.save(ctx, IV, me, { ratings: [], summary: `<p>${'a'.repeat(8001)}</p>` }, false)).rejects.toThrow(BadRequestException);
  });

  it("opens a picture only from a scorecard the viewer may read: not a peer's draft, not an unknown file", async () => {
    const { svc } = setup([
      { id: 'mine', panelistUserId: ME, status: 'draft', summary: `<p>${img(FILE)}</p>` },
      { id: 'peer', panelistUserId: PEER, status: 'draft', summary: `<p>${img(PEER_FILE)}</p>` },
    ]);
    await expect(svc.fileOf(ctx, IV, me, FILE)).resolves.toEqual(expect.objectContaining({ id: FILE }));
    await expect(svc.fileOf(ctx, IV, me, PEER_FILE)).rejects.toThrow(NotFoundException);
    await expect(svc.fileOf(ctx, IV, me, 'd0000000-0000-4000-8000-000000000009')).rejects.toThrow(NotFoundException);
  });
});
