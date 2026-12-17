'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { SharedItemScreen, type ShareGateView, type SharedItem } from '@yukthix/ui/frame';
import { API_BASE } from '../../../../../lib/api-client';

// Answer 3310 (1): someone outside the company opens a shared article or policy (no sign-in). The API re-checks the link,
// its expiry and "Stop sharing" on every call; fetched without a session (credentials omitted).
const base = (org: string, token: string) => `${API_BASE}/public/kb-shares/${encodeURIComponent(org)}/${encodeURIComponent(token)}`;

async function send<T>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as { message?: unknown } | null;
  if (res.ok) return data as T;
  const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
  throw new Error(typeof msg === 'string' ? msg : 'Something went wrong on our side. Try again in a minute.');
}

export default function YxSharePage() {
  const { org, token } = useParams<{ org: string; token: string }>();
  const [state, setState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  const [view, setView] = useState<ShareGateView | null>(null);
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(base(org, token), { cache: 'no-store', credentials: 'omit' });
        if (!res.ok) return setState(res.status === 404 || res.status === 400 ? 'not-found' : 'error');
        setView((await res.json()) as ShareGateView);
        setState('ready');
      } catch {
        setState('error');
      }
    })();
  }, [org, token]);
  return <SharedItemScreen state={state} view={view} onCode={() => send(`${base(org, token)}/code`)} onOpen={(proof) => send<SharedItem>(`${base(org, token)}/open`, proof)} />;
}
