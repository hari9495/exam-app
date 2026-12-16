import { webcrypto } from 'node:crypto';
import { enqueue, isNetworkError, queued, resetChain, signPunch, syncQueue } from './punch-queue';
import { headAfter, punchMessage } from './native';
import { NetworkError } from './http-error-message';

// A small stand-in for the SQLite plugin: the queue and meta tables as maps, matched on the statements punch-queue uses.
function fakeSqlite() {
  const queue = new Map<string, { kind: string; punched_at: string; item: string; seq: number }>();
  const meta = new Map<string, string>();
  let secret = false;
  return {
    queue,
    meta,
    isSecretStored: jest.fn(async () => ({ result: secret })),
    setEncryptionSecret: jest.fn(async () => void (secret = true)),
    createConnection: jest.fn(async () => undefined),
    open: jest.fn(async () => undefined),
    isDBOpen: jest.fn(async () => ({ result: false })),
    execute: jest.fn(async () => undefined),
    run: jest.fn(async ({ statement, values }: { statement: string; values: unknown[] }) => {
      if (statement.startsWith('INSERT OR REPLACE INTO meta')) meta.set(String(values[0]), String(values[1]));
      else if (statement.startsWith('DELETE FROM meta')) meta.delete(String(values[0]));
      else if (statement.startsWith('INSERT OR IGNORE INTO queue')) {
        if (!queue.has(String(values[0]))) queue.set(String(values[0]), { kind: String(values[1]), punched_at: String(values[2]), item: String(values[3]), seq: queue.size + 1 });
      } else if (statement.startsWith('DELETE FROM queue')) queue.delete(String(values[0]));
      else throw new Error(`unexpected: ${statement}`);
    }),
    query: jest.fn(async ({ statement, values }: { statement: string; values: unknown[] }) => {
      if (statement.startsWith('SELECT v FROM meta')) return { values: meta.has(String(values[0])) ? [{ v: meta.get(String(values[0])) }] : [] };
      if (statement.startsWith('SELECT client_ref')) return { values: [...queue.entries()].sort((a, b) => a[1].seq - b[1].seq).map(([client_ref, r]) => ({ client_ref, ...r })) };
      throw new Error(`unexpected: ${statement}`);
    }),
  };
}

type W = { Capacitor?: unknown };
let db: ReturnType<typeof fakeSqlite>;
const sign = jest.fn(async ({ message }: { message: string }) => ({ signature: `sig:${message.length}` }));

beforeAll(() => Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true }));
beforeEach(() => {
  db = fakeSqlite();
  (window as unknown as W).Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      CapacitorSQLite: db,
      DeviceKey: { sign, installId: async () => ({ installId: 'install-1' }), clock: async () => ({ elapsedMs: 5000, bootId: 'boot-1' }) },
    },
  };
});
afterEach(() => delete (window as unknown as W).Capacitor);

describe('signed check-in queue (answer 3347)', () => {
  it('chains each punch to the one before, as the API does, and starts again after a new key', async () => {
    const a = await signPunch('in', { lat: 12.9, lng: 77.6, accuracyM: 14.6 });
    expect(a.prev).toBeUndefined();
    expect(a.accuracyM).toBe(15);
    const first = punchMessage({ installId: 'install-1', ...a, prev: null });
    const b = await signPunch('out', null);
    expect(b.prev).toBe(await headAfter(first));
    expect(db.setEncryptionSecret).toHaveBeenCalledTimes(1); // the queue is encrypted, with one secret per phone
    await resetChain();
    expect((await signPunch('in', null)).prev).toBeUndefined();
  });

  it('keeps offline punches in order and removes only the ones the server answered', async () => {
    const a = await signPunch('in', null);
    const b = await signPunch('out', null);
    await enqueue(a);
    await enqueue(b);
    await enqueue(a); // the same punch twice is kept once
    expect((await queued()).map((q) => q.clientRef)).toEqual([a.clientRef, b.clientRef]);
    const post = jest.fn(async () => ({ results: [{ clientRef: a.clientRef, ok: true as const, accepted: true, message: 'Checked in' }, { clientRef: b.clientRef, ok: false as const, status: 409, message: 'Out of order' }] }));
    const out = await syncQueue(post);
    expect(post).toHaveBeenCalledWith({ installId: 'install-1', nowElapsedMs: 5000, nowBootId: 'boot-1', items: [a, b] });
    expect(out).toEqual([
      { clientRef: a.clientRef, ok: true, accepted: true, message: 'Checked in' },
      { clientRef: b.clientRef, ok: false, message: 'Out of order' },
    ]);
    expect((await queued()).map((q) => q.clientRef)).toEqual([b.clientRef]);
  });

  it('negative: nothing is removed when the network fails, and nothing is sent when the queue is empty', async () => {
    await enqueue(await signPunch('in', null));
    await expect(syncQueue(async () => Promise.reject(new NetworkError()))).rejects.toBeInstanceOf(TypeError);
    expect(await queued()).toHaveLength(1);
    db.queue.clear();
    const post = jest.fn();
    expect(await syncQueue(post)).toEqual([]);
    expect(post).not.toHaveBeenCalled();
  });

  it('negative: an answer from the server is not a network error; outside the app there is no queue', async () => {
    expect(isNetworkError(new NetworkError())).toBe(true);
    expect(isNetworkError(new Error('Forbidden'))).toBe(false);
    delete (window as unknown as W).Capacitor;
    await expect(signPunch('in', null)).rejects.toThrow('YukthiX app');
  });
});
