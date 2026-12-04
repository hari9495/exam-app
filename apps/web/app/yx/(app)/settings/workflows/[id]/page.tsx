'use client';

import { useParams, useRouter } from 'next/navigation';
import { WorkflowStudioScreen, type WorkflowDryRun, type WorkflowRecord } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { useWorkflows, useWorkflowsWrite } from '../../../../../../lib/yx-workflows';

// Settings › Workflows › a workflow (PLT-55 studio): the draft on the canvas, Save draft, Publish the next version;
// switch on, pause, switch off and a dry run (workflow runner part 2).
export default function YxWorkflowStudioPage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const path = id ? `/${encodeURIComponent(id)}` : null;
  const q = useWorkflows<WorkflowRecord>(path);
  const write = useWorkflowsWrite();
  return (
    <WorkflowStudioScreen
      live={{
        state: rulesState(q),
        onRetry: () => void q.refetch(),
        data: q.data ?? null,
        onSave: (input, version) => write<{ version: number; problems: string[] }>(path!, 'PUT', { ...input, version }),
        onPublish: (version, note) => write(`${path}/publish`, 'POST', { version, ...(note ? { note } : {}) }),
        onRetire: (version) => write(`${path}/retire`, 'POST', { version }),
        onStatus: (status, version) => write(`${path}/status`, 'POST', { status, version }),
        onDryRun: () => write<WorkflowDryRun>(`${path}/dry-run`, 'POST'),
        onRunLog: () => router.push('/yx/settings/automations/runs'),
        onOpenPolicy: () => router.push(`/yx/settings/approval-policies?type=${encodeURIComponent(`workflow.${id}`)}`),
        onVersions: () => router.push(`/yx/settings/workflows/${encodeURIComponent(id)}/versions`),
        onBack: () => router.push('/yx/settings/workflows'),
      }}
    />
  );
}
