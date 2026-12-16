// Answer 3347 (phone app): the bridge to the YukthiX store app. The app is a Capacitor shell that loads this web app
// from our own origin; inside it `window.Capacitor` is present and our DeviceKey plugin answers (only pages of our own
// origin: the plugin checks). In a normal browser nothing here does anything.

/** What the app's own DeviceKey plugin offers (apps/mobile/*: Android Keystore / iOS Secure Enclave). */
export interface DeviceKeyPlugin {
  /** The P-256 public key (base64 SPKI), made in the chip on first use; with its attestation for `challenge`. */
  publicKey(opts: { challenge: string }): Promise<{ publicKey: string; attestationKind: 'play' | 'appattest' | 'dev'; attestation: string }>;
  /** A DER signature (base64) by the phone key. */
  sign(opts: { message: string }): Promise<{ signature: string }>;
  /** The refresh proof: the plugin reads the HttpOnly refresh cookie itself (it never reaches this page) and signs its hash and the time. */
  refreshProof(): Promise<{ signature: string; ts: number } | { signature: null }>;
  /** The phone's elapsed-time clock (since it started) and that start's id, for the offline clock check. */
  clock(): Promise<{ elapsedMs: number; bootId: string; mock?: boolean }>;
  /** This install's id (stable until the app is reinstalled). */
  installId(): Promise<{ installId: string }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, unknown>;
}

const cap = (): CapacitorGlobal | null => (typeof window === 'undefined' ? null : ((window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor ?? null));

/** Inside the store app (not a browser). */
export const isNativeApp = () => Boolean(cap()?.isNativePlatform?.());

export const nativePlatform = (): 'android' | 'ios' | 'web' => {
  const p = cap()?.getPlatform?.();
  return p === 'android' || p === 'ios' ? p : 'web';
};

export function devicePlugin(): DeviceKeyPlugin | null {
  if (!isNativeApp()) return null;
  return (cap()?.Plugins?.DeviceKey as DeviceKeyPlugin | undefined) ?? null;
}

/** Same message the API checks (apps/api/src/time/device-key.ts punchMessage): keep the two in step. */
export interface PunchFacts {
  installId: string;
  clientRef: string;
  kind: string;
  punchedAt: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  wifi?: string;
  elapsedMs?: number;
  bootId?: string;
  mock?: boolean;
  prev?: string | null;
  signals?: string[];
}
export const punchMessage = (p: PunchFacts) =>
  JSON.stringify(['yx-punch-v1', p.installId, p.clientRef, p.kind, p.punchedAt, p.lat ?? null, p.lng ?? null, p.accuracyM ?? null, p.wifi ?? null, p.elapsedMs ?? null, p.bootId ?? null, p.mock ?? false, p.prev ?? null, p.signals?.length ? [...p.signals].sort().join(',') : null]);

/** The chain head after a punch: SHA-256 (hex) of what was signed. */
export async function headAfter(message: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Headers for /auth/refresh: a session tied to the phone key refreshes only with the phone's signature. */
export async function refreshProofHeaders(): Promise<Record<string, string>> {
  const plugin = devicePlugin();
  if (!plugin) return {};
  try {
    const proof = await plugin.refreshProof();
    return proof.signature ? { 'x-device-proof': proof.signature, 'x-device-proof-time': String(proof.ts) } : {};
  } catch {
    return {}; // the refresh is then refused for a bound session, and the person signs in again
  }
}

/** Opens a link that is not ours in the phone's browser (the app's WebView only shows our own origin). */
export function openOutside(url: string) {
  const browser = cap()?.Plugins?.Browser as { open?: (o: { url: string }) => Promise<void> } | undefined;
  if (isNativeApp() && browser?.open) void browser.open({ url });
  else window.open(url, '_blank', 'noopener,noreferrer');
}
