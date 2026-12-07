'use client';

import { useRouter } from 'next/navigation';
import { LiveWorkflowsScreen, type WorkflowRecordType, type WorkflowRow } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { useWorkflows, useWorkflowsWrite } from '../../../../../lib/yx-workflows';

type List = { workflows: WorkflowRow[]; used: number; limit: number };

// Settings › Workflows (workflow runner part 1): the company's multi-step workflows, drafts and versions, for System
// admins (the settings key for the whole company; the API checks it again).
export default function YxWorkflowsPage() {
  const router = useRouter();
  const q = useWorkflows<List>('');
  const types = useWorkflows<{ recordTypes: WorkflowRecordType[] }>('/record-types');
  const write = useWorkflowsWrite();
  const state = rulesState(q);
  return (
    <LiveWorkflowsScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        rows: q.data?.workflows ?? [],
        used: q.data?.used ?? 0,
        limit: q.data?.limit ?? 100,
        recordTypes: types.data?.recordTypes ?? [],
        onOpen: (id) => router.push(`/yx/settings/workflows/${encodeURIComponent(id)}`),
        onCreate: (input) => write<{ id: string }>('', 'POST', input),
        onTemplates: () => router.push('/yx/settings/workflows/templates'),
        onDraftWithAi: () => router.push('/yx/settings/workflows/ai'),
      }}
    />
  );
}
