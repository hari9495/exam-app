'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AskAnalyticsScreen, type AskAnswer, type AskTurn } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { loadState } from '../../../../../lib/yx-org';

// Analytics › Ask (ANL-09, answer 3336): a question answered only from a governed metric the person may open, run with
// their own access. Without YukthiX's AI provider the page says Ask needs it. The conversation stays on this page.
export default function YxAskAnalyticsPage() {
  const { accessToken } = useAuth();
  const on = useQuery<{ on: boolean }>({ queryKey: ['analytics', 'ask'], queryFn: () => apiFetch('/analytics/ask', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const state = loadState(on);
  const settle = (id: string, answer: AskAnswer) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, answer } : t)));
  return (
    <AskAnalyticsScreen
      live={{
        state: state === 'ready' && !on.data?.on ? 'off' : state,
        onRetry: () => void on.refetch(),
        turns,
        metricHref: (key) => `/yx/analytics/explorer?metric=${encodeURIComponent(key)}`,
        onAsk: async (question) => {
          const id = `t${Date.now()}`;
          setTurns((ts) => [...ts, { id, question, answer: null }]);
          try {
            const r = (await apiFetch('/analytics/ask', { method: 'POST', body: JSON.stringify({ question }) }, accessToken ?? undefined)) as ({ on: false } | ({ on: true } & AskAnswer));
            if (!r.on) return void on.refetch();
            settle(id, r);
          } catch (e) {
            settle(id, { kind: 'error', message: (e as Error).message || 'Something went wrong while answering. Try again.' });
          }
        },
      }}
    />
  );
}
