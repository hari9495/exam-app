'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { ToastProvider } from '@yukthix/ui';
import { PortalSignInScreen } from '@yukthix/ui/hiring';
import { InvigilatorAppScreen, type InvigilatorDay, type LiveInvigilatorPortal } from '@yukthix/ui/assessments';
import { apiFetch } from '../../../lib/api-client';
import { otpSignIn, usePortalTenant } from '../../../lib/yx-portal';

// Proctoring part 5 (PRC-30; answers 3176, 3192): the invigilator portal. A person on a centre's list signs in with a
// one-time code to their email on a day the centre has slots; the session (this tab only) sees that centre's slots
// today: roll call, seat, the photo ID check and incidents. A call answered 401 part-way shows "sign in again".
export default function InvigilatorPortalPage() {
  const { org } = useParams<{ org: string }>();
  const tenant = usePortalTenant(org);
  const base = `/public/invigilator-portal/${encodeURIComponent(org)}`;
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<InvigilatorDay | null>(null);
  const [state, setState] = useState<LiveInvigilatorPortal['state']>('loading');
  const call = async <T,>(path: string, t: string, body?: unknown): Promise<T> => {
    try {
      return (await apiFetch(`${base}${path}`, { ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), headers: { 'X-Invigilator-Portal': t } })) as T;
    } catch (e) {
      if ((e as { status?: number }).status === 401) setState('ended');
      throw e;
    }
  };
  const load = async (t: string) => {
    try {
      setData(await call<InvigilatorDay>('/me', t));
      setState('ready');
    } catch (e) {
      if ((e as { status?: number }).status !== 401) setState('error');
    }
  };
  // After a change the day reloads, so the roll call shows what was saved.
  const act = async (path: string, body: unknown) => {
    await call(path, token!, body);
    await load(token!);
  };
  if (!token)
    return (
      <ToastProvider>
      <PortalSignInScreen
        tenant={tenant}
        portal="Invigilator portal"
        footer={{ privacy: 'Privacy notice for test centre invigilators' }}
        signIn={{
          title: 'Sign in to the invigilator portal',
          intro: 'Use the email the company added to the test centre. We send you a one-time code.',
          live: otpSignIn(base, async (t) => {
            setToken(t);
            setState('loading');
            await load(t);
          }),
        }}
      />
      </ToastProvider>
    );
  return (
    <ToastProvider>
      <InvigilatorAppScreen
        live={{
          state,
          onRetry: () => void load(token),
          data,
          onMark: (id, p) => act(`/bookings/${id}/mark`, p),
          onIdCheck: (id, result, reason) => act(`/bookings/${id}/id-check`, { result, ...(reason ? { reason } : {}) }),
          onIncident: (id, p) => act(`/bookings/${id}/incident`, p),
          onSignOut: () => {
            if (state !== 'ended') void call('/sign-out', token, {}).catch(() => undefined);
            setToken(null);
            setData(null);
          },
        }}
      />
    </ToastProvider>
  );
}
