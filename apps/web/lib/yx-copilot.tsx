'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Copilot, type CopilotProposalView, type CopilotState } from '@yukthix/ui/desk';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

/** The copilot's state and calls, shared by the Help drawer's tab and the Copilot page (PLT-47 web). */
function useCopilotQuery(enabled: boolean) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const q = useQuery<CopilotState>({ queryKey: ['copilot'], queryFn: () => apiFetch('/copilot', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && enabled, retry: false });
  const call = <T,>(path: string, method: 'POST' | 'DELETE', body?: unknown) => apiFetch(`/copilot${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined) as Promise<T>;
  const copilot = (state: CopilotState | null, loadError?: string | null) => (
    <Copilot
      state={state}
      loadError={loadError}
      onAsk={(question, conversationId) => call('/ask', 'POST', { question, ...(conversationId ? { conversationId } : {}) })}
      // Part 2: the person's own Confirm, Cancel or Edit of a prepared action (the API runs it as them, once).
      onProposal={(id, how) => call<CopilotProposalView>(`/proposals/${encodeURIComponent(id)}/${how}`, 'POST')}
      onOpen={(href) => router.push(href)}
      onDelete={async (id) => {
        await call(`/conversations/${encodeURIComponent(id)}`, 'DELETE');
        await queryClient.invalidateQueries({ queryKey: ['copilot'] });
      }}
    />
  );
  return { q, copilot };
}

/**
 * Copilot part 1 for the Help drawer's Copilot tab, beside Ask YukthiX. Left out (null) while the company has it off or
 * its AI provider is not approved (Settings › AI says why), for people outside a customer company and while acting for
 * someone else (the API answers 403).
 */
export function useCopilot(open: boolean) {
  const { q, copilot } = useCopilotQuery(open);
  if (!q.data?.on) return null;
  return copilot(q.data);
}

/** PLT-47 web: the Copilot page shows the chat even when off (it says why) and a load error in words. */
export function useCopilotPage() {
  const { q, copilot } = useCopilotQuery(true);
  const err = q.error as { status?: number; message?: string } | null;
  return copilot(q.data ?? null, err ? (err.status === 403 ? 'The copilot is for people in a customer company, in their own session.' : 'Try again in a moment.') : null);
}

/**
 * Copilot part 2 Edit: a page opened from a card (?copilot=<id>) reads the card's values from the API (the person's
 * own card, only once sent to the app) to fill its form. Null when not opened from a card or not this tool.
 */
export function useCopilotDraft<T = Record<string, unknown>>(...tools: string[]): { tool: string; payload: T } | null {
  const { accessToken } = useAuth();
  const params = useSearchParams();
  // Read once: the page may tidy its address afterwards.
  const [id] = useState(() => {
    const v = params?.get('copilot') ?? null;
    return v && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
  });
  const q = useQuery<{ tool: string; payload: T }>({ queryKey: ['copilot', 'draft', id], queryFn: () => apiFetch(`/copilot/proposals/${encodeURIComponent(id!)}/draft`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && id), retry: false, staleTime: Infinity });
  return q.data && tools.includes(q.data.tool) ? q.data : null;
}
