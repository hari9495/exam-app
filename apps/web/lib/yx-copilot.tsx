'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Copilot, type CopilotProposalView, type CopilotState } from '@yukthix/ui/desk';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

/**
 * Copilot part 1 for the Help drawer's Copilot tab, beside Ask YukthiX. Left out (null) while the company has it off or
 * its AI provider is not approved (Settings › AI says why), for people outside a customer company and while acting for
 * someone else (the API answers 403).
 */
export function useCopilot(open: boolean) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const q = useQuery<CopilotState>({ queryKey: ['copilot'], queryFn: () => apiFetch('/copilot', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && open, retry: false });
  if (!q.data?.on) return null;
  const call = <T,>(path: string, method: 'POST' | 'DELETE', body?: unknown) => apiFetch(`/copilot${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined) as Promise<T>;
  return (
    <Copilot
      state={q.data}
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
}
