'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { LetterCosignScreen, type CosignView } from '@yukthix/ui/frame';
import { API_BASE } from '../../../../../lib/api-client';

// Answer 3327: an extra signer's page, opened from their email link (no sign-in). They see only that one letter; the
// token in the link is checked by the API inside the company's own data. Fetched without a session (credentials omitted).
const base = (org: string, token: string) => `${API_BASE}/public/letters/sign/${encodeURIComponent(org)}/${encodeURIComponent(token)}`;

async function send(url: string, body?: unknown) {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as { message?: unknown } | null;
  if (res.ok) return data;
  const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
  throw new Error(typeof msg === 'string' ? msg : 'Something went wrong on our side. Try again in a minute.');
}

export default function YxLetterCosignPage() {
  const { org, token } = useParams<{ org: string; token: string }>();
  const [state, setState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  const [view, setView] = useState<CosignView | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    void (async () => {
      try {
        const res = await fetch(base(org, token), { cache: 'no-store', credentials: 'omit' });
        if (!res.ok) return setState(res.status === 404 || res.status === 400 ? 'not-found' : 'error');
        const v = (await res.json()) as CosignView;
        setView(v);
        setState('ready');
        if (v.status !== 'open') return;
        const f = await fetch(`${base(org, token)}/file`, { cache: 'no-store', credentials: 'omit' });
        if (f.ok) setFileUrl((url = URL.createObjectURL(await f.blob())));
      } catch {
        setState('error');
      }
    })();
    return () => void (url && URL.revokeObjectURL(url));
  }, [org, token]);
  return (
    <LetterCosignScreen
      state={state}
      view={view}
      fileUrl={fileUrl}
      onCode={() => send(`${base(org, token)}/code`)}
      onSign={(code) => send(`${base(org, token)}/sign`, { code, accept: true })}
      onDecline={(reason) => send(`${base(org, token)}/decline`, { reason })}
    />
  );
}
