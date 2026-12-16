import { createHash, createHmac, createPublicKey, timingSafeEqual, verify, type KeyObject } from 'node:crypto';

// Answer 3347 (phone app, part b): the phone's own key. At binding the app makes a P-256 key that never leaves the
// phone's chip (Android Keystore / iOS Secure Enclave) and sends its public half. Every punch the app makes, online or
// offline, is signed and chained to the one before, so an offline queue cannot be edited, reordered or have a punch
// taken out without the server seeing it; a copied app cannot sign at all.

/** The public key as the app sends it (base64 SPKI DER); only P-256 is taken. */
export function publicKeyOf(spkiB64: string): KeyObject | null {
  try {
    const key = createPublicKey({ key: Buffer.from(spkiB64, 'base64'), format: 'der', type: 'spki' });
    return key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1' ? key : null;
  } catch {
    return null;
  }
}

/** What the app signs for one punch: every fact the server keeps, and the head of the chain before it. */
export interface SignedPunchFacts {
  installId: string;
  clientRef: string;
  kind: string;
  punchedAt: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  wifi?: string;
  /** Milliseconds since the phone started (a clock the person cannot set) when the punch was taken. */
  elapsedMs?: number;
  bootId?: string;
  /** Android: the location came from a mock-location app. */
  mock?: boolean;
  /** The chain head before this punch (null for the first punch after binding). */
  prev?: string | null;
  /** What the app saw about the phone (INTEGRITY_SIGNALS), signed with the punch so it cannot be taken off. */
  signals?: string[];
}

export const INTEGRITY_SIGNALS = ['root', 'jailbreak', 'emulator', 'debugger', 'hooking'] as const;

export const punchMessage = (p: SignedPunchFacts) =>
  JSON.stringify(['yx-punch-v1', p.installId, p.clientRef, p.kind, p.punchedAt, p.lat ?? null, p.lng ?? null, p.accuracyM ?? null, p.wifi ?? null, p.elapsedMs ?? null, p.bootId ?? null, p.mock ?? false, p.prev ?? null, p.signals?.length ? [...p.signals].sort().join(',') : null]);

/** The chain head after a punch: the SHA-256 of what was signed. */
export const headAfter = (message: string) => createHash('sha256').update(message).digest('hex');

/** An ECDSA P-256 / SHA-256 signature in DER, as both Keystore and the Secure Enclave make it. */
export function signatureOk(key: KeyObject, message: string, sigB64: string): boolean {
  try {
    return verify('sha256', Buffer.from(message), { key, dsaEncoding: 'der' }, Buffer.from(sigB64, 'base64'));
  } catch {
    return false;
  }
}

/** A refresh from a phone-bound session proves the phone: it signs the token's hash and the time (seconds). */
export const refreshProofMessage = (refreshToken: string, ts: number) => `yx-refresh-v1.${createHash('sha256').update(refreshToken).digest('hex')}.${ts}`;
export const REFRESH_PROOF_WINDOW_S = 120;

/** The binding challenge: stateless (time and an HMAC with the server key), good for 5 minutes, for this person only. */
export const CHALLENGE_MS = 5 * 60_000;
export function challengeFor(secret: string, subject: string, now = Date.now()): string {
  const ts = String(now);
  return `${ts}.${createHmac('sha256', secret).update(`yx-bind-v1.${subject}.${ts}`).digest('base64url')}`;
}
export function challengeOk(secret: string, subject: string, challenge: string, now = Date.now()): boolean {
  const [ts, mac] = challenge.split('.');
  if (!ts || !mac || !/^\d{13}$/.test(ts) || now - Number(ts) > CHALLENGE_MS || Number(ts) - now > 60_000) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`yx-bind-v1.${subject}.${ts}`).digest('base64url'));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

/**
 * The offline clock check. `elapsedMs` (taken with the punch) and the phone's elapsed time when it synced, both since
 * the same start of the phone (same bootId), give how long ago the punch really was; a phone clock set back or forward
 * shows as a gap. Another bootId (the phone restarted) means the time cannot be checked.
 */
export function clockFlag(p: { punchedAt: string; elapsedMs?: number; bootId?: string }, sync: { nowElapsedMs?: number; bootId?: string }, now = Date.now(), toleranceMs = 5 * 60_000): 'clock_moved' | 'time_unchecked' | null {
  if (p.elapsedMs === undefined || !p.bootId || sync.nowElapsedMs === undefined || !sync.bootId) return 'time_unchecked';
  if (p.bootId !== sync.bootId) return 'time_unchecked';
  const real = now - (sync.nowElapsedMs - p.elapsedMs);
  return Math.abs(real - Date.parse(p.punchedAt)) > toleranceMs ? 'clock_moved' : null;
}

/**
 * Answer 3347 (4): the development attestation (emulators cannot pass Play Integrity or App Attest) is never possible
 * in production. The API refuses to start with it switched on there.
 */
export function devAttestationOn(env: NodeJS.ProcessEnv = process.env): boolean {
  const on = env.PHONE_DEV_ATTESTATION === 'on';
  if (on && env.NODE_ENV === 'production') throw new Error('PHONE_DEV_ATTESTATION=on is refused when NODE_ENV=production: development attestation is for emulators only.');
  return on;
}

/** Attestation is asked again once a day per phone, at refresh (decided 16 Dec). */
export const ATTEST_EVERY_MS = 24 * 3_600_000;

/**
 * Whether an attestation passes. shortcut: only the development kind is checked today (emulators, behind
 * PHONE_DEV_ATTESTATION); Play Integrity and App Attest answer 'unavailable' until the founder's Google Cloud project
 * and Apple team id exist, and the caller refuses them (never trusted unchecked).
 */
export function attestationResult(kind: string | undefined, devOn: boolean): 'ok' | 'refused' | 'unavailable' {
  if (kind === 'dev') return devOn ? 'ok' : 'refused';
  if (kind === 'play' || kind === 'appattest') return 'unavailable';
  return 'refused';
}
