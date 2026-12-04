'use client';

import { useParams, useRouter } from 'next/navigation';
import { RunDetailScreen, type LiveRunDetail } from '@yukthix/ui/frame';
import { rulesState, useRules } from '../../../../../../../lib/yx-rules-admin';
import { useRequestTypesWrite } from '../../../../../../../lib/yx-request-types';
import { useWorkflowsWrite } from '../../../../../../../lib/yx-workflows';

// Settings › Run log › one run (PLT-60): what the automation did and why each condition passed; a private record's values
// are never shown. Read only, except Retry: a failed effect of an approved company request, or a failed workflow step
// (workflow runner part 4), each only when safe to run again (the API checks it again).
export default function YxRunPage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const q = useRules<NonNullable<LiveRunDetail['run']>>(id ? `/runs/${encodeURIComponent(id)}` : null);
  const write = useRequestTypesWrite();
  const writeWf = useWorkflowsWrite();
  const retry = async () => {
    const out = (q.data as { retryKind?: string } | undefined)?.retryKind === 'workflow' ? (await writeWf(`/jobs/${encodeURIComponent(id)}/retry`), { status: 'queued' }) : await write<{ status: string }>(`/effects/${encodeURIComponent(id)}/retry`);
    await q.refetch();
    return out;
  };
  return (
    <RunDetailScreen
      run={{ id, workflow: '', version: '', status: 'Done', started: new Date(0), startedBy: '', steps: 0, records: 0 }}
      steps={[]}
      trace={[]}
      live={{ state: rulesState(q), onRetry: () => void q.refetch(), onBack: () => router.push('/yx/settings/automations/runs'), run: q.data ?? null, onRetryEffect: q.data?.retry ? retry : undefined }}
    />
  );
}
