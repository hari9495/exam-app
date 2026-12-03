'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQueries } from '@tanstack/react-query';
import { WorkflowVersionsScreen, type FlowLayout, type ServerDefinition, type WorkflowRecord } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../../../lib/api-client';
import { useAuth } from '../../../../../../../lib/auth-context';
import { rulesState } from '../../../../../../../lib/yx-rules-admin';
import { useWorkflows, useWorkflowsWrite } from '../../../../../../../lib/yx-workflows';

type Version = { definition: ServerDefinition; layout: FlowLayout };

// Settings › Workflows › a workflow › Versions (PLT-58): every published version, compare two, use one as the draft.
export default function YxWorkflowVersionsPage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const { accessToken } = useAuth();
  const path = id ? `/${encodeURIComponent(id)}` : null;
  const q = useWorkflows<WorkflowRecord>(path);
  const write = useWorkflowsWrite();
  // The last 10 versions are loaded for the compare.
  const numbers = (q.data?.versions ?? []).slice(0, 10).map((v) => v.version);
  const defs = useQueries({ queries: numbers.map((n) => ({ queryKey: ['workflows', `${path}/versions/${n}`], queryFn: () => apiFetch(`/workflows${path}/versions/${n}`, {}, accessToken ?? undefined) as Promise<Version>, enabled: Boolean(accessToken && path) })) });
  return (
    <WorkflowVersionsScreen
      live={{
        state: rulesState(q),
        onRetry: () => void q.refetch(),
        data: q.data ?? null,
        versions: Object.fromEntries(numbers.map((n, i) => [n, defs[i]?.data])),
        onRollback: (from, version) => write(`${path}/rollback`, 'POST', { from, version }),
        onStudio: () => router.push(`/yx/settings/workflows/${encodeURIComponent(id)}`),
      }}
    />
  );
}
