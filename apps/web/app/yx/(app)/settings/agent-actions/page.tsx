'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AgentActionsLogScreen, type AgentAction } from '@yukthix/ui/desk';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { useYxPermissions } from '../../../../../lib/yx-org';

const PAGE_SIZE = 25;
/** The person's own day, from its first to its last moment, as the API's ISO range. */
const dayStart = (d: string) => new Date(`${d}T00:00:00`).toISOString();
const dayEnd = (d: string) => new Date(`${d}T23:59:59.999`).toISOString();

// PLT-48 (Copilot part 2): every action the copilot prepared, who confirmed it and what happened; audit.view reads it.
// Item 9: a page at a time, and the Date filter asked of the API.
export default function YxAgentActionsPage() {
  const { accessToken } = useAuth();
  const perms = useYxPermissions();
  const [page, setPage] = useState(1);
  const [dates, setDates] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), ...(dates.from ? { from: dayStart(dates.from) } : {}), ...(dates.to ? { to: dayEnd(dates.to) } : {}) });
  const q = useQuery<{ total: number; page: number; pageSize: number; rows: (Omit<AgentAction, 'at'> & { at: string })[] }>({
    queryKey: ['copilot', 'actions', page, dates.from, dates.to],
    queryFn: () => apiFetch(`/copilot/actions?${query}`, {}, accessToken ?? undefined),
    enabled: Boolean(accessToken),
    placeholderData: keepPreviousData,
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
      paging={q.data ? { page: q.data.page, pageSize: q.data.pageSize, total: q.data.total, onPage: setPage } : undefined}
      onDates={(range) => {
        setDates(range);
        setPage(1);
      }}
    />
  );
}
