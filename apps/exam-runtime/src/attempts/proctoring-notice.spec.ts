import { Prisma } from '@prisma/client';
import { consentHash, proctoringNotice } from './proctoring-consent';

// Security review (8 Dec 2026): many candidates start at once. A fake table with the (organization, purpose, version)
// unique key, where each short transaction yields first, so parallel starts race the way they do on PostgreSQL.
function fakeNotices() {
  const rows: { id: string; organizationId: string; purpose: string; version: number; text: string }[] = [];
  // The company lock: one maker at a time (a promise chain), released when the transaction's callback ends.
  let lock: Promise<void> = Promise.resolve();
  const tx = {
    consentNotice: {
      findFirst: async ({ where }: { where: { organizationId: string; purpose: string; text?: string } }) => {
        const hit = rows.filter((r) => r.organizationId === where.organizationId && r.purpose === where.purpose && (where.text === undefined || r.text === where.text));
        return hit.sort((a, b) => b.version - a.version)[0] ?? null;
      },
      create: async ({ data }: { data: { organizationId: string; purpose: string; version: number; text: string } }) => {
        await new Promise((r) => setImmediate(r));
        if (rows.some((r) => r.organizationId === data.organizationId && r.purpose === data.purpose && r.version === data.version)) {
          throw new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' });
        }
        const row = { id: `n${rows.length + 1}`, ...data };
        rows.push(row);
        return { id: row.id, version: row.version };
      },
    },
  } as unknown as Prisma.TransactionClient;
  const run = async <T>(fn: (t: Prisma.TransactionClient) => Promise<T>) => {
    await new Promise((r) => setImmediate(r));
    let release = () => {};
    const locked = { ...tx, $executeRaw: async () => {
      const before = lock;
      lock = new Promise<void>((r) => (release = r));
      await before;
      return 1;
    } } as unknown as Prisma.TransactionClient;
    try {
      return await fn(locked);
    } finally {
      release();
    }
  };
  return { rows, run };
}

describe('proctoringNotice', () => {
  it('20 starts at once with the same text all get one shared notice', async () => {
    const { rows, run } = fakeNotices();
    const got = await Promise.all(Array.from({ length: 20 }, () => proctoringNotice(run, 'org-1', 'Camera: on')));
    expect(rows).toHaveLength(1);
    expect(new Set(got.map((n) => n.id))).toEqual(new Set([rows[0]!.id]));
  });

  it('two different texts give two notices, and starting again adds no version', async () => {
    const { rows, run } = fakeNotices();
    await Promise.all([...Array(5)].flatMap(() => [proctoringNotice(run, 'org-1', 'A'), proctoringNotice(run, 'org-1', 'B')]));
    await proctoringNotice(run, 'org-1', 'A');
    await proctoringNotice(run, 'org-1', 'B');
    expect(rows.map((r) => r.text).sort()).toEqual(['A', 'B']);
    expect(rows.map((r) => r.version).sort()).toEqual([1, 2]);
  });

  it('does not swallow errors other than a clash', async () => {
    const run = async () => {
      throw new Error('database down');
    };
    await expect(proctoringNotice(run as never, 'org-1', 'A')).rejects.toThrow('database down');
  });

  it('the fingerprint changes with the text', () => {
    expect(consentHash('a')).toMatch(/^[0-9a-f]{64}$/);
    expect(consentHash('a')).not.toBe(consentHash('b'));
  });
});
