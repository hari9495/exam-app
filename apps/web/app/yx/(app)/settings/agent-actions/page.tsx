'use client';

import { useQuery } from '@tanstack/react-query';
import { AgentActionsLogScreen, type AgentAction } from '@yukthix/ui/desk';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { useYxPermissions } from '../../../../../lib/yx-org';

// PLT-48 (Copilot part 2): every action the copilot prepared, who confirmed it and what happened; audit.view reads it.
export default function YxAgentActionsPage() {
  const { accessToken } = useAuth();
  const perms = useYxPermissions();
  const q = useQuery<{ rows: (Omit<AgentAction, 'at'> & { at: string })[] }>({
    queryKey: ['copilot', 'actions'],
    queryFn: () => apiFetch('/copilot/actions', {}, accessToken ?? undefined),
    enabled: Boolean(accessToken),
    retry: false,
  });
  return (
    <AgentActionsLogScreen
      live
      persona={perms.has('org.settings.manage') ? 'SA' : 'Aud'}
      // The API refuses (403) anyone without the whole company's audit log: say so, not "did not load".
      state={(q.error as { status?: number } | null)?.status === 403 ? 'no-access' : q.isError ? 'error' : q.data ? 'ready' : 'loading'}
      onRetry={() => void q.refetch()}
      rows={(q.data?.rows ?? []).map((r) => ({ ...r, at: new Date(r.at) }))}
    />
  );
}
