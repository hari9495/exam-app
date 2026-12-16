// Answer 3347 / 3353: the store app's signed check-ins. Each punch is signed by the phone key and chained to the one
// before (the API checks both). Online it is sent at once; when the network is gone it waits in an encrypted SQLite
// queue on the phone (the bundled offline page uses the same queue) and is sent in order when the app is back online.
// Framework-free so the offline page can use it too. In a browser none of this runs.
import { devicePlugin, headAfter, punchMessage, type PunchFacts } from './native';

export type QueueKind = 'in' | 'out' | 'break_start' | 'break_end';

/** A signed punch, ready to send (the body of one sync item). */
export interface SignedItem {
  kind: QueueKind;
  clientRef: string;
  punchedAt: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  elapsedMs: number;
  bootId: string;
  mock: boolean;
  prev?: string;
  sig: string;
}

export interface QueuedRow {
  clientRef: string;
  kind: QueueKind;
  punchedAt: string;
  item: SignedItem;
}

interface SqlitePlugin {
  isSecretStored(): Promise<{ result?: boolean }>;
  setEncryptionSecret(o: { passphrase: string }): Promise<void>;
  createConnection(o: { database: string; version: number; encrypted: boolean; mode: string; readonly: boolean }): Promise<void>;
  open(o: { database: string }): Promise<void>;
  isDBOpen(o: { database: string }): Promise<{ result?: boolean }>;
  execute(o: { database: string; statements: string }): Promise<unknown>;
  run(o: { database: string; statement: string; values: unknown[] }): Promise<unknown>;
  query(o: { database: string; statement: string; values: unknown[] }): Promise<{ values?: Record<string, unknown>[] }>;
}

const DB = 'yx_punches';
const sqlite = (): SqlitePlugin | null =>
  typeof window === 'undefined' ? null : (((window as unknown as { Capacitor?: { Plugins?: Record<string, unknown> } }).Capacitor?.Plugins?.CapacitorSQLite as SqlitePlugin | undefined) ?? null);

let ready: Promise<SqlitePlugin> | null = null;
let readyFor: SqlitePlugin | null = null;
/** Opens the queue (SQLCipher; the passphrase is made once on this phone and kept by the plugin in the Keystore). */
function db(): Promise<SqlitePlugin> {
  const s = sqlite();
  if (!s) return Promise.reject(new Error('The check-in queue needs the YukthiX app.'));
  if (readyFor !== s) ready = null;
  readyFor = s;
  ready ??= (async () => {
    if (!(await s.isSecretStored()).result) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      await s.setEncryptionSecret({ passphrase: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') });
    }
    if (!(await s.isDBOpen({ database: DB }).catch(() => ({ result: false }))).result) {
      await s.createConnection({ database: DB, version: 1, encrypted: true, mode: 'secret', readonly: false }).catch(() => undefined); // already made this run
      await s.open({ database: DB });
    }
    await s.execute({
      database: DB,
      statements:
        'CREATE TABLE IF NOT EXISTS queue (client_ref TEXT PRIMARY KEY, kind TEXT NOT NULL, punched_at TEXT NOT NULL, item TEXT NOT NULL, seq INTEGER NOT NULL);' +
        'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);',
    });
    return s;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

const getMeta = async (k: string) => ((await (await db()).query({ database: DB, statement: 'SELECT v FROM meta WHERE k = ?', values: [k] })).values?.[0]?.v as string | undefined) ?? null;
const setMeta = async (k: string, v: string) => void (await (await db()).run({ database: DB, statement: 'INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', values: [k, v] }));

/** Signs a new punch now and moves this phone's chain on (the server moves its copy the same way when it gets it). */
export async function signPunch(kind: QueueKind, pin: { lat: number; lng: number; accuracyM: number } | null): Promise<SignedItem> {
  const plugin = devicePlugin();
  if (!plugin) throw new Error('Signed check-in needs the YukthiX app.');
  const [{ installId }, clock, prev] = await Promise.all([plugin.installId(), plugin.clock(), getMeta('head')]);
  const facts: PunchFacts = {
    installId,
    clientRef: crypto.randomUUID(),
    kind,
    punchedAt: new Date().toISOString(),
    ...(pin ? { lat: pin.lat, lng: pin.lng, accuracyM: Math.round(pin.accuracyM) } : {}),
    elapsedMs: clock.elapsedMs,
    bootId: clock.bootId,
    mock: Boolean(clock.mock),
    prev,
  };
  const message = punchMessage(facts);
  const { signature } = await plugin.sign({ message });
  await setMeta('head', await headAfter(message));
  const { installId: _drop, prev: p, ...rest } = facts;
  return { ...(rest as Omit<SignedItem, 'sig' | 'prev'>), ...(p ? { prev: p } : {}), sig: signature };
}

/** Starts the chain again after the phone key is (re)bound: the server's chain starts empty too. */
export const resetChain = async () => void (await (await db()).run({ database: DB, statement: 'DELETE FROM meta WHERE k = ?', values: ['head'] }));

export async function enqueue(item: SignedItem): Promise<void> {
  const s = await db();
  await s.run({ database: DB, statement: 'INSERT OR IGNORE INTO queue (client_ref, kind, punched_at, item, seq) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM queue))', values: [item.clientRef, item.kind, item.punchedAt, JSON.stringify(item)] });
}

export async function queued(): Promise<QueuedRow[]> {
  const rows = (await (await db()).query({ database: DB, statement: 'SELECT client_ref, kind, punched_at, item FROM queue ORDER BY seq', values: [] })).values ?? [];
  return rows.map((r) => ({ clientRef: String(r.client_ref), kind: r.kind as QueueKind, punchedAt: String(r.punched_at), item: JSON.parse(String(r.item)) as SignedItem }));
}

/** The phone's clock now, for the server's offline clock check. */
export async function nowClock(): Promise<{ installId: string; nowElapsedMs: number; nowBootId: string }> {
  const plugin = devicePlugin()!;
  const [{ installId }, clock] = await Promise.all([plugin.installId(), plugin.clock()]);
  return { installId, nowElapsedMs: clock.elapsedMs, nowBootId: clock.bootId };
}

export type SyncOutcome = { clientRef: string; ok: boolean; accepted?: boolean; message: string };

/**
 * Sends everything waiting, in order, and removes each punch the server answered (accepted, refused as too old, or a
 * repeat): those are settled. A punch the server could not take (bad signature, out of order: 4xx) stays for HR to see
 * in the app; nothing is removed when the network fails.
 */
export async function syncQueue(post: (body: unknown) => Promise<{ results: ({ clientRef: string; ok: true; accepted: boolean; message: string } | { clientRef: string; ok: false; status: number; message: string })[] }>): Promise<SyncOutcome[]> {
  const rows = await queued();
  if (!rows.length) return [];
  const { results } = await post({ ...(await nowClock()), items: rows.map((r) => r.item) });
  const s = await db();
  for (const r of results) if (r.ok) await s.run({ database: DB, statement: 'DELETE FROM queue WHERE client_ref = ?', values: [r.clientRef] });
  return results.map((r) => ({ clientRef: r.clientRef, ok: r.ok, ...(r.ok ? { accepted: r.accepted } : {}), message: r.message }));
}

/** A fetch that never reached the server (offline, DNS, TLS): the punch waits in the queue instead. */
export const isNetworkError = (e: unknown) => e instanceof TypeError;
