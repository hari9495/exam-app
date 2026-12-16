'use client';

// Answer 3347: the store app's own steps in the web app it loads: linking this phone for check-in (with its key) and the
// biometric app lock. In a browser none of this runs.
import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useToast } from '@yukthix/ui';
import { MobileAppLockScreen, type DeviceLinkState, type LiveDeviceLink } from '@yukthix/ui/frame';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';
import { devicePlugin, isNativeApp, nativePlatform } from './native';
import { useTimeWrite } from './yx-time';
import { enqueue, isNetworkError, nowClock, resetChain, signPunch, syncQueue } from './punch-queue';

interface MyDevices {
  binding: 'on' | 'off';
  appLock?: { on: boolean; minutes: number };
  thisPhone?: { status: DeviceLinkState; keyBound: boolean };
}

const modelName = () => (nativePlatform() === 'ios' ? 'iPhone' : 'Android phone');

/** Binds the phone's key (a challenge, the key made in the chip, its proof of holding it). */
async function bindKey(installId: string, token?: string) {
  const plugin = devicePlugin()!;
  const { challenge } = await apiFetch('/time/devices/me/key/challenge', { method: 'POST', body: JSON.stringify({ installId }) }, token);
  const key = await plugin.publicKey({ challenge });
  const { signature } = await plugin.sign({ message: `yx-bind-v1.${challenge}` });
  await apiFetch('/time/devices/me/key', { method: 'POST', body: JSON.stringify({ installId, ...key, challenge, proof: signature }) }, token);
  await resetChain(); // a new key starts a new chain on both sides
}

/** This install's id, once the app has given it (null in a browser). */
function useInstallId() {
  const [installId, setInstallId] = useState<string | null>(null);
  useEffect(() => {
    void devicePlugin()?.installId().then((r) => setInstallId(r.installId)).catch(() => setInstallId(null));
  }, []);
  return installId;
}

/** GET time/devices/me for this phone (shared by the hooks below; one request). */
function useMyPhone() {
  const { accessToken } = useAuth();
  const token = accessToken ?? undefined;
  const installId = useInstallId();
  const key = ['time', 'devices', 'me', installId];
  const me = useQuery<MyDevices>({ queryKey: key, queryFn: () => apiFetch(`/time/devices/me?installId=${encodeURIComponent(installId!)}`, {}, token), enabled: Boolean(token && installId), retry: false });
  return { installId, token, key, me };
}

/** The company's app-lock setting, once known (the lock starts on before it loads). */
export const useAppLockSetting = () => useMyPhone().me.data?.appLock;

/** True when this phone's key is bound: its check-ins are then signed (and queued when offline). */
export const useSignedPunches = () => {
  const here = useMyPhone().me.data?.thisPhone;
  return here?.status === 'approved' && here.keyBound;
};

/** This phone's check-in link in the store app; undefined in a browser or while loading. */
export function useStoreAppDevice(): LiveDeviceLink | undefined {
  const qc = useQueryClient();
  const { installId, token, key, me } = useMyPhone();
  const here = me.data?.thisPhone;
  // Approved (by HR, or at once with phone binding off) but its key not bound yet: bind it now.
  useEffect(() => {
    if (installId && here?.status === 'approved' && !here.keyBound) void bindKey(installId, token).then(() => qc.invalidateQueries({ queryKey: key })).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installId, here?.status, here?.keyBound]);
  if (!installId || !me.data || !here) return undefined;
  const restricted = me.data.binding === 'on';
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  return {
    state: here.status,
    restricted,
    model: modelName(),
    onLink: async () => {
      // Phone binding off: the phone is linked by binding its key; on: HR approves the request first.
      if (restricted) await apiFetch('/time/devices/me/bind', { method: 'POST', body: JSON.stringify({ installId, model: modelName() }) }, token);
      else await bindKey(installId, token);
      await refresh();
    },
    onWithdraw: async () => {
      await apiFetch('/time/devices/me/bind/withdraw', { method: 'POST', body: JSON.stringify({}) }, token);
      await refresh();
    },
  };
}

const UNLOCKED = 'yx-app-unlocked';
const HIDDEN_AT = 'yx-app-hidden-at';
type BiometricPlugin = { checkBiometry?: () => Promise<{ isAvailable: boolean }>; authenticate?: (o: { reason: string }) => Promise<void> };
const biometric = () => (isNativeApp() ? ((window as unknown as { Capacitor?: { Plugins?: Record<string, unknown> } }).Capacitor?.Plugins?.BiometricAuth as BiometricPlugin | undefined) : undefined);

/** Locked again when the app comes back after more than `minutes` away (attendance.app_lock_minutes). */
export const lockOnReturn = (hiddenAt: number | null, now: number, minutes: number) => hiddenAt !== null && now - hiddenAt > minutes * 60_000;

/**
 * Answer 3347 (2): the store app opens locked until the phone's fingerprint or face check passes (the BiometricAuth
 * plugin; checked on the phone, nothing sent to us), and locks again on return after the company's timeout
 * (attendance.app_biometric, attendance.app_lock_minutes, default on and 5 minutes). The lock never looks at the
 * address, so a deep link or a notification tap opens behind it. A phone with no biometric set up is not locked.
 */
export function useAppLock(setting?: { on: boolean; minutes: number }) {
  const plugin = biometric();
  const [locked, setLocked] = useState(() => Boolean(plugin?.authenticate) && window.sessionStorage.getItem(UNLOCKED) !== '1');
  const minutes = setting?.minutes ?? 5;
  useEffect(() => {
    if (!plugin?.authenticate) return;
    if (setting && !setting.on) return setLocked(false);
    void plugin.checkBiometry?.().then((b) => !b.isAvailable && setLocked(false)).catch(() => undefined);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') return window.sessionStorage.setItem(HIDDEN_AT, String(Date.now()));
      const at = Number(window.sessionStorage.getItem(HIDDEN_AT)) || null;
      if (lockOnReturn(at, Date.now(), minutes)) {
        window.sessionStorage.removeItem(UNLOCKED);
        setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setting?.on, minutes]);
  const onUnlock = async () => {
    try {
      await plugin!.authenticate!({ reason: 'Unlock YukthiX' });
      window.sessionStorage.setItem(UNLOCKED, '1');
      setLocked(false);
      return true;
    } catch {
      return false;
    }
  };
  return { locked, onUnlock };
}

/** Shows the lock screen instead of the page while locked (whatever the address). */
export function AppLockGate({ setting, company, onSignOut, children }: { setting?: { on: boolean; minutes: number }; company: string; onSignOut: () => Promise<unknown>; children: ReactNode }) {
  const lock = useAppLock(setting);
  if (lock.locked) return <MobileAppLockScreen live={{ company, onUnlock: lock.onUnlock, onSignOut }} />;
  return <>{children}</>;
}

const LINK_LATER = 'yx-link-later';
/** "Skip for now" on the "This phone" step: asked again on the next app run, not on every page. */
export const linkLater = () => typeof window !== 'undefined' && window.sessionStorage.getItem(LINK_LATER) === '1';
export const setLinkLater = () => window.sessionStorage.setItem(LINK_LATER, '1');

type PunchKindLive = 'in' | 'out' | 'break_start' | 'break_end';
type PinLive = { lat: number; lng: number; accuracyM: number };
type PunchAnswer = { accepted: boolean; duplicate: boolean; kind: PunchKindLive; message: string; verdict: string; distanceM: number | null };

/**
 * Answer 3347 (b): a bound phone's check-in, signed and chained. Sent at once; when the network is gone it is kept on
 * the phone (encrypted queue) and sent on reconnect. A phone reported lost opens "This phone". Null until the phone's
 * key is bound (the web check-in is used until then).
 */
export function useSignedPunch(): ((kind: PunchKindLive, pin: PinLive | null) => Promise<PunchAnswer>) | null {
  const { token } = useMyPhone();
  const bound = useSignedPunches();
  const router = useRouter();
  if (!bound) return null;
  return async (kind, pin) => {
    const item = await signPunch(kind, pin);
    try {
      const r = await apiFetch('/time/devices/me/punch', { method: 'POST', body: JSON.stringify({ ...item, ...(await nowClock()) }) }, token);
      return r as PunchAnswer;
    } catch (e) {
      if (isNetworkError(e)) {
        await enqueue(item);
        return { accepted: true, duplicate: false, kind, message: 'Saved on this phone. It is sent when you are back online.', verdict: 'queued', distanceM: null };
      }
      if ((e as { code?: string }).code === 'PHONE_LOST') router.push('/yx/time/this-phone');
      throw e;
    }
  };
}

/** Sends the phone's waiting check-ins when the app opens, comes back, or the network returns. */
export function useQueueSync() {
  const { token } = useMyPhone();
  const bound = useSignedPunches();
  const qc = useQueryClient();
  const { toast } = useToast();
  useEffect(() => {
    if (!bound) return;
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      try {
        const out = await syncQueue((body) => apiFetch('/time/devices/me/sync', { method: 'POST', body: JSON.stringify(body) }, token));
        if (!out.length) return;
        const sent = out.filter((o) => o.ok && o.accepted).length;
        const refused = out.filter((o) => !(o.ok && o.accepted));
        if (sent) toast({ tone: 'success', title: sent === 1 ? 'Your saved check-in was sent' : `Your ${sent} saved check-ins were sent` });
        if (refused.length) toast({ tone: 'error', title: refused.length === 1 ? 'A saved check-in was not accepted' : `${refused.length} saved check-ins were not accepted`, description: refused[0]!.message });
        await qc.invalidateQueries({ queryKey: ['time'] });
      } catch {
        // still offline: try again on the next reconnect
      } finally {
        running = false;
      }
    };
    void run();
    const onVisible = () => document.visibilityState === 'visible' && void run();
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bound, token]);
}

/** The check-in used by Home and Time: signed by the phone once its key is bound (not for work from home), else the web check-in. */
export function usePunch() {
  const write = useTimeWrite();
  const signed = useSignedPunch();
  const qc = useQueryClient();
  return (kind: PunchKindLive, pin: PinLive | null, opts?: { wfh?: boolean }): Promise<PunchAnswer> =>
    signed && !opts?.wfh
      ? signed(kind, pin).then(async (r) => {
          await qc.invalidateQueries({ queryKey: ['time'] });
          return r;
        })
      : write<PunchAnswer>('/me/punch', 'POST', { kind, ...(pin ?? {}), ...(opts?.wfh ? { wfh: true } : {}) });
}

/** Time › This phone: how this phone stands (undefined in a browser or while loading). */
export function useThisPhone() {
  const here = useStoreAppDevice();
  return here ? { state: here.state, restricted: here.restricted, model: here.model, sub: here.restricted ? 'Check-in only from the phone HR approved' : 'Check in with your location' } : undefined;
}
