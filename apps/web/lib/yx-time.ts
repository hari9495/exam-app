import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@yukthix/ui';
import type { LiveSheetFiles, LoadState, Pin, SheetFile } from '@yukthix/ui/time';
import { apiFetch, apiFetchBlob } from './api-client';
import { useAuth } from './auth-context';

// API glue for Time and leave (/time/*, M02 step 4 batch 1). The screens in @yukthix/ui/time stay presentational;
// every call is checked again on the server (own records, the manager's team, HR scope, the set-up key).

/** One GET under /time, cached under ['time', path]. */
export function useTime<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['time', path], queryFn: () => apiFetch(`/time${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path), retry: false });
}

/**
 * Calls the time API and refreshes every time query (and the approvals inbox, which leave requests land in).
 * `done`: the toast that says it worked (founder rule: success after an action is a toast).
 */
export function useTimeWrite() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' = 'POST', body?: unknown, refresh = true, done?: string): Promise<T> => {
    const result = await apiFetch(`/time${path}`, { method, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) }, accessToken ?? undefined);
    if (refresh) {
      await queryClient.invalidateQueries({ queryKey: ['time'] });
      await queryClient.invalidateQueries({ queryKey: ['workflow'] });
    }
    if (done) toast({ tone: 'success', title: done });
    return result as T;
  };
}

/** A GET that is not cached (previews, day cards, ledgers). */
export function useTimeRead() {
  const { accessToken } = useAuth();
  return <T,>(path: string) => apiFetch(`/time${path}`, {}, accessToken ?? undefined) as Promise<T>;
}

export function timeState(...qs: { isError: boolean; error: unknown; data: unknown }[]): LoadState {
  const err = qs.find((q) => q.isError)?.error as { status?: number; code?: string } | undefined;
  // No employee record (or no job today) for "my" pages: say so plainly; retrying never helps.
  if (err?.code === 'NO_EMPLOYEE_RECORD') return 'no-record';
  if (err) return err.status === 403 && err.code !== 'MFA_REQUIRED' ? 'no-access' : 'error';
  return qs.every((q) => q.data !== undefined) ? 'ready' : 'loading';
}

/** One location read from the browser; `high` asks for GPS, which on a laptop can take the whole timeout. */
const readLocation = (high: boolean, timeout: number) =>
  new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: high, timeout, maximumAge: high ? 30_000 : 300_000 }));

/** Rough enough to trust for a geofence without asking for GPS (metres). */
const GOOD_ENOUGH_M = 100;
/** A browser that did not answer is not asked again for this long, so the next punch (a break) is instant. */
const QUIET_AFTER_FAIL_MS = 10 * 60_000;
let failedAt = 0;
const NOT_FOUND = 'Your location could not be found. Move near a window or outdoors and try again.';
const TURNED_OFF = 'Location is turned off for YukthiX in this browser. Allow it in the address bar, or check in from the office network.';

/**
 * The browser's location for a punch (YX-AT-23): the pin, or the plain reason it is missing. Without a pin the punch
 * still goes through and the server checks the office network. Founder, 21 Oct: Clock in and breaks took ~10 s because
 * the browser never answered; now a quick network fix (3 s at most, reused 5 min), GPS only on a phone when that fix is
 * too rough, and a browser that did not answer is left alone for 10 minutes.
 */
export async function browserLocation(): Promise<{ pin: Pin | null; problem?: string }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return { pin: null, problem: 'This browser cannot share your location. You can still check in from the office network.' };
  if (Date.now() - failedAt < QUIET_AFTER_FAIL_MS) return { pin: null, problem: NOT_FOUND };
  const state = await navigator.permissions?.query({ name: 'geolocation' }).then((r) => r.state, () => undefined);
  if (state === 'denied') return { pin: null, problem: TURNED_OFF };
  const pin = (p: GeolocationPosition): Pin => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) });
  const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  let quick: GeolocationPosition | null = null;
  try {
    quick = await readLocation(false, 3_000);
    // A laptop has no GPS to improve on the network fix, so only a phone or tablet waits for it.
    if (quick.coords.accuracy <= GOOD_ENOUGH_M || !phone) return { pin: pin(quick) };
  } catch (e) {
    if ((e as GeolocationPositionError).code === 1) return { pin: null, problem: TURNED_OFF };
    if (!phone) {
      failedAt = Date.now();
      return { pin: null, problem: NOT_FOUND };
    }
  }
  try {
    return { pin: pin(await readLocation(true, 8_000)) };
  } catch {
    if (quick) return { pin: pin(quick) };
    failedAt = Date.now();
    return { pin: null, problem: NOT_FOUND };
  }
}

/** For tests: forget a past failure. */
export const resetLocationMemory = () => {
  failedAt = 0;
};

/** Today in India time (yyyy-mm-dd). */
export const todayIndia = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Downloads a file from the time API (registers) with the person's token, as the browser's own download. */
export function useTimeDownload() {
  const { accessToken } = useAuth();
  return async (path: string, fallbackName: string) => {
    const { blob, filename } = await apiFetchBlob(`/time${path}`, {}, accessToken ?? undefined);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename ?? fallbackName;
    a.click();
    URL.revokeObjectURL(url);
  };
}

/** Tier 3 item 94: files on my timesheet week (the card keeps its own list, so unsaved hours on the grid stay). */
export function useSheetFiles(): LiveSheetFiles {
  const { accessToken } = useAuth();
  const download = useTimeDownload();
  const at = (sheetId: string) => `/time/me/timesheet/${encodeURIComponent(sheetId)}/files`;
  return {
    onAdd: (sheetId, file) => {
      const body = new FormData();
      body.append('file', file);
      return apiFetch(at(sheetId), { method: 'POST', body }, accessToken ?? undefined) as Promise<{ files: SheetFile[] }>;
    },
    onRemove: (sheetId, fileId) => apiFetch(`${at(sheetId)}/${encodeURIComponent(fileId)}`, { method: 'DELETE' }, accessToken ?? undefined) as Promise<{ files: SheetFile[] }>,
    onOpen: (sheetId, f) => download(`/me/timesheet/${encodeURIComponent(sheetId)}/files/${encodeURIComponent(f.id)}`, f.name),
  };
}

/** The Monday of a date's week (yyyy-mm-dd). */
export const mondayOf = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** The month before this one in India time (yyyy-mm). */
export const lastMonth = () => {
  const d = new Date(`${todayIndia().slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

/**
 * Calls another API area from a Time page (a late correction under /payroll, an approval task under /workflow) and
 * refreshes the time queries and the approvals inbox, like useTimeWrite.
 */
export function useOtherWrite() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return async <T = unknown>(path: string, body?: unknown, done?: string): Promise<T> => {
    const result = await apiFetch(path, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined);
    await queryClient.invalidateQueries({ queryKey: ['time'] });
    await queryClient.invalidateQueries({ queryKey: ['workflow'] });
    if (done) toast({ tone: 'success', title: done });
    return result as T;
  };
}
