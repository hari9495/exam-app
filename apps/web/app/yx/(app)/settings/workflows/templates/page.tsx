'use client';

import { useRouter } from 'next/navigation';
import { TemplateGalleryScreen, type LiveTemplates, type WorkflowRecordType } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { useWorkflows, useWorkflowsWrite } from '../../../../../../lib/yx-workflows';

// Settings › Workflows › Template gallery (PLT-56): a template installs as a checked draft for one desk.
export default function YxWorkflowTemplatesPage() {
  const router = useRouter();
  const q = useWorkflows<{ recordTypes: WorkflowRecordType[]; templates: LiveTemplates['templates'] }>('/record-types');
  const write = useWorkflowsWrite();
  const state = rulesState(q);
  return (
    <TemplateGalleryScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        templates: q.data?.templates ?? [],
        recordTypes: q.data?.recordTypes ?? [],
        onInstall: (key, input) => write<{ id: string }>(`/templates/${encodeURIComponent(key)}/install`, 'POST', input),
        onOpen: (id) => router.push(`/yx/settings/workflows/${encodeURIComponent(id)}`),
        onBack: () => router.push('/yx/settings/workflows'),
      }}
    />
  );
}
