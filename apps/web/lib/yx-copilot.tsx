'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { AskYukthixOpen, Copilot, type CopilotPlanView, type CopilotProposalView, type CopilotState } from '@yukthix/ui/desk';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

/**
 * Ask YukthiX (founder 8 Dec 2026: one bot): its state and calls, shared by the floating window and the Help drawer's
 * tab. How-to answers come from YukthiX help, so their thumbs and feature requests go to help's own endpoints (its staff
 * review, answer 2132; the feature request hand-off, answer 2105). Never asked while acting for someone (the API answers
 * 403 then anyway, and to YukthiX staff).
 */
function useCopilotQuery(enabled: boolean, channel: 'web' | 'phone') {
  const { accessToken, actingSuperAdmin, impersonating } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const own = !actingSuperAdmin && !impersonating;
  const q = useQuery<CopilotState>({ queryKey: ['copilot'], queryFn: () => apiFetch('/copilot', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && own && enabled, retry: false });
  const call = <T,>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown) => apiFetch(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined) as Promise<T>;
  const copilot = (state: CopilotState, window?: { open: boolean; onOpenChange: (open: boolean) => void }) => (
    <Copilot
      state={state}
      window={window}
      // Part 3: the phone's chat (the Help drawer under 768px) is the Mobile channel in the agent actions log.
      onAsk={(question, conversationId) => call('/copilot/ask', 'POST', { question, channel, ...(conversationId ? { conversationId } : {}) })}
      // Part 2: the person's own Confirm, Cancel or Edit of a prepared action (the API runs it as them, once).
      onProposal={(id, how) => call<CopilotProposalView>(`/copilot/proposals/${encodeURIComponent(id)}/${how}`, 'POST')}
      // Part 4: the person's own approval, cancel or Undo of a whole plan (run as them, in order, once).
      onPlan={(id, how) => call<CopilotPlanView>(`/copilot/plans/${encodeURIComponent(id)}/${how}`, 'POST')}
      onOpen={(href) => router.push(href)}
      onFeedback={(id, value) => call(`/help/assistant/answers/${encodeURIComponent(id)}/feedback`, 'PUT', { value })}
      onFeatureRequest={(id, title) => call(`/help/assistant/conversations/${encodeURIComponent(id)}/feature-request`, 'POST', { title })}
      onDelete={async (id) => {
        await call(`/copilot/conversations/${encodeURIComponent(id)}`, 'DELETE');
        await queryClient.invalidateQueries({ queryKey: ['copilot'] });
      }}
    />
  );
  return { on: Boolean(q.data?.on), q, copilot };
}

/**
 * The floating Ask YukthiX window and its launcher, on every app page at desk widths (the kit hides both under 768px,
 * where the Help drawer's tab holds the chat). Left out while it is off for the person, for staff and while acting.
 */
export function useAskYukthixWindow(phone: boolean | null) {
  const [open, setOpen] = useState(false);
  const { on, q, copilot } = useCopilotQuery(phone === false, 'web');
  return { on, open: () => setOpen(true), window: on && phone === false ? copilot(q.data!, { open, onOpenChange: setOpen }) : null };
}

/**
 * The Help drawer's Ask YukthiX tab: on desk widths a button that opens the window (one chat, not two); under 768px the
 * chat itself. Null (no tab) while it is off for the person, for staff and while acting.
 */
export function useAskYukthixTab(open: boolean, phone: boolean | null, openWindow: () => void) {
  const { on, q, copilot } = useCopilotQuery(open, phone ? 'phone' : 'web');
  if (!on || phone === null) return null;
  return phone ? copilot(q.data!) : <AskYukthixOpen onOpen={openWindow} />;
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
