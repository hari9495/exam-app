'use client';

import { useRouter } from 'next/navigation';
import { JobsErrorsScreen, type LiveErrorRow } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { useWorkflows, useWorkflowsWrite } from '../../../../../lib/yx-workflows';

// Settings › Jobs & errors (PLT-38, workflow runner part 4): everything of the company that failed in the background,
// with Retry only where it is safe to run again and Skip with a reason, for System admins (the API checks it again).
export default function YxJobsPage() {
  const router = useRouter();
  const q = useWorkflows<{ rows: LiveErrorRow[] }>('/jobs');
  const write = useWorkflowsWrite();
  const state = rulesState(q);
  return (
    <JobsErrorsScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        rows: q.data?.rows ?? [],
        onRetryJob: (id) => write(`/jobs/${encodeURIComponent(id)}/retry`, 'POST'),
        onSkip: (id, reason) => write(`/jobs/${encodeURIComponent(id)}/skip`, 'POST', { reason }),
        onOpenRun: (runId) => router.push(`/yx/settings/automations/runs/${encodeURIComponent(runId)}`),
      }}
    />
  );
}
