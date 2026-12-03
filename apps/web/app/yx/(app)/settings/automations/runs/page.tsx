'use client';

import { useRouter } from 'next/navigation';
import { RunLogScreen, type LiveRunRow } from '@yukthix/ui/frame';
import { useAuth } from '../../../../../../lib/auth-context';
import { rulesState, useRules, useRulesWrite } from '../../../../../../lib/yx-rules-admin';

type Data = { runs: LiveRunRow[]; workflows: { id: string; name: string; on: boolean; version: number }[]; limit: number };

// Settings › Run log (PLT-59, platform tools group 4): every automation run of the company on the shared engine, a kill
// switch per automation and Pause all, for System admins (org.settings.manage; the API checks it again).
export default function YxRunLogPage() {
  const router = useRouter();
  const { impersonating, actingSuperAdmin } = useAuth();
  const q = useRules<Data>('/runs');
  const write = useRulesWrite();
  const state = rulesState(q);
  return (
    <RunLogScreen
      runs={[]}
      workflows={[]}
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        canEdit: !impersonating && !actingSuperAdmin,
        runs: q.data?.runs ?? [],
        workflows: q.data?.workflows ?? [],
        limit: q.data?.limit ?? 500,
        onOpen: (id) => router.push(`/yx/settings/automations/runs/${encodeURIComponent(id)}`),
        onToggle: (id, on) => write(`/automations/${encodeURIComponent(id)}/status`, 'POST', { status: on ? 'active' : 'paused', version: q.data?.workflows.find((w) => w.id === id)?.version ?? 0 }),
        onPauseAll: () => write<{ paused: number }>('/automations/pause-all', 'POST'),
      }}
    />
  );
}
