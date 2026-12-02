'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FeatureRequestsScreen, type LiveFeatureRequests } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';

const KEY = ['yx', 'help', 'feature-requests'];

// Helpdesk › Feature requests (PLT-51): the drawn screen with `live`. The person's own requests to YukthiX and where each
// stands, and Raise a request (the same staff list as from Ask YukthiX). The API serves only one's own, in one's own session.
export default function YxFeatureRequestsPage() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  const q = useQuery<LiveFeatureRequests['requests']>({ queryKey: KEY, queryFn: () => apiFetch('/help/assistant/feature-requests', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  return (
    <FeatureRequestsScreen
      live={{
        state: q.isError ? 'error' : q.isSuccess ? 'ready' : 'loading',
        onRetry: () => void q.refetch(),
        requests: q.data ?? [],
        onRaise: async (input) => {
          await apiFetch('/help/assistant/feature-requests', { method: 'POST', body: JSON.stringify(input) }, accessToken ?? undefined);
          await qc.invalidateQueries({ queryKey: KEY });
        },
      }}
    />
  );
}
