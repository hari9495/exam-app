'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { EMAIL_LINK_SAVE_FAILED, UnsubscribeScreen, type LiveUnsubscribe } from '@yukthix/ui/assessments';
import { API_BASE } from '../../../../lib/api-client';

// The unsubscribe link in every candidate email. No account; the token is the key. W-020 (answer 3213): the kit's
// UnsubscribeScreen.
interface UnsubscribeState {
  optedOut: boolean;
  orgName: string;
  /** Answer 561: they ticked "Message me on WhatsApp about jobs"; withdrawable here. */
  whatsappOptedIn?: boolean;
}

export default function UnsubscribePage() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<UnsubscribeState | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState<'email' | 'whatsapp' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/public/unsubscribe/${token}`)
      .then((res) => {
        if (!res.ok) throw new Error('not ok');
        return res.json();
      })
      .then((data: UnsubscribeState) => !cancelled && setState(data))
      .catch(() => !cancelled && setInvalid(true));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function save(what: 'email' | 'whatsapp', run: () => Promise<Partial<UnsubscribeState>>) {
    if (sending.current) return; // one change at a time: a second click while saving sends nothing
    sending.current = true;
    setSaving(what);
    setError(null);
    try {
      const next = await run();
      setState((prev) => (prev ? { ...prev, ...next } : prev));
    } catch {
      setError(EMAIL_LINK_SAVE_FAILED);
    } finally {
      sending.current = false;
      setSaving(null);
    }
  }

  const post = async (path: string, body?: object) => {
    const res = await fetch(`${API_BASE}/public/unsubscribe/${token}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error('not ok');
    return res;
  };

  const live: LiveUnsubscribe = invalid
    ? { state: 'invalid' }
    : !state
      ? { state: 'loading' }
      : {
          state: 'ready',
          orgName: state.orgName,
          optedOut: state.optedOut,
          whatsappOptedIn: state.whatsappOptedIn ?? null,
          saving,
          error,
          onToggleEmail: () => void save('email', async () => ({ optedOut: ((await (await post('', { optedOut: !state.optedOut })).json()) as { optedOut: boolean }).optedOut })),
          onStopWhatsapp: () => void save('whatsapp', async () => (await post('/whatsapp'), { whatsappOptedIn: false })),
        };
  return <UnsubscribeScreen live={live} />;
}
