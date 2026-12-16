// Answer 3347 / 3353: the store app's bundled offline check-in (server.errorPath), shown when our origin cannot be
// reached. It is the approved kit screen (MobileOfflineCheckInScreen) on the same signed, encrypted queue the web app
// sends from when it is back (apps/web/lib/punch-queue.ts). Built into www/ by offline/build.mjs.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider, useToast } from '@yukthix/ui';
import { MobileOfflineCheckInScreen, type QueuedPunch } from '@yukthix/ui/frame';
import '@yukthix/ui/styles.css';
import { enqueue, queued, signPunch } from '../../web/lib/punch-queue';

declare const YX_APP_ORIGIN: string;
// shortcut: the company's offline limit (attendance.offline_max_hours) is not known offline, so the screen uses the
// longest (72 h); the server applies the real one when the punch is sent.
const MAX_HOURS = 72;

type Geo = { getCurrentPosition(o: { enableHighAccuracy: boolean; timeout: number }): Promise<{ coords: { latitude: number; longitude: number; accuracy: number } }> };
const geo = () => (window as unknown as { Capacitor?: { Plugins?: { Geolocation?: Geo } } }).Capacitor?.Plugins?.Geolocation;

async function pin() {
  try {
    const p = await geo()!.getCurrentPosition({ enableHighAccuracy: true, timeout: 10_000 });
    return { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy };
  } catch {
    return null; // the server decides what a punch without a location means
  }
}

function OfflineCheckIn() {
  const { toast } = useToast();
  const [queue, setQueue] = useState<QueuedPunch[]>([]);
  const now = new Date();
  const load = async () =>
    setQueue((await queued()).map((q) => ({ id: q.clientRef, kind: q.kind === 'out' ? 'out' : 'in', at: new Date(q.punchedAt), tooOld: Date.now() - Date.parse(q.punchedAt) > MAX_HOURS * 3_600_000 })));
  useEffect(() => {
    void load().catch(() => toast({ tone: 'danger', title: 'Saved check-ins could not be read' }));
    // Back online: open the app again; it sends what is waiting.
    const back = () => window.location.replace(`${YX_APP_ORIGIN}/yx/time`);
    window.addEventListener('online', back);
    // The tab bar and other app links open the app (they fail back here while still offline).
    const link = (e: MouseEvent) => {
      const href = (e.target as HTMLElement).closest?.('a[href]')?.getAttribute('href');
      if (href?.startsWith('/') && !href.startsWith('//')) {
        e.preventDefault();
        window.location.assign(`${YX_APP_ORIGIN}${href}`);
      }
    };
    document.addEventListener('click', link, true);
    return () => {
      window.removeEventListener('online', back);
      document.removeEventListener('click', link, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onPunch = async (kind: 'in' | 'out') => {
    try {
      await enqueue(await signPunch(kind, await pin()));
      await load();
      toast({ tone: 'success', title: kind === 'in' ? 'Check-in saved on this phone' : 'Check-out saved on this phone' });
    } catch (e) {
      toast({ tone: 'danger', title: 'Not saved', description: e instanceof Error ? e.message : 'Try again.' });
    }
  };
  return <MobileOfflineCheckInScreen queue={queue} maxHours={MAX_HOURS} now={now} onPunch={(k) => void onPunch(k)} />;
}

createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <OfflineCheckIn />
  </ToastProvider>,
);
