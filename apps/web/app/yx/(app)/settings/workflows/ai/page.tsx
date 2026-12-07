'use client';

import { useRouter } from 'next/navigation';
import { AiBuildPanelScreen, type WorkflowRecord, type WorkflowRecordType } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../../lib/api-client';
import { useAuth } from '../../../../../../lib/auth-context';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { useWorkflows, useWorkflowsWrite } from '../../../../../../lib/yx-workflows';

// Settings › Workflows › Draft with AI (PLT-62, workflow runner part 5): the assistant drafts a workflow from the admin's
// words with the company's AI credits; it is saved as a draft only, and the admin reviews and publishes it in the studio.
export default function YxWorkflowAiPage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const types = useWorkflows<{ recordTypes: WorkflowRecordType[] }>('/record-types');
  const write = useWorkflowsWrite();
  const state = rulesState(types);
  return (
    <AiBuildPanelScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void types.refetch(),
        recordTypes: types.data?.recordTypes ?? [],
        onDraft: async (input) => {
          try {
            const out = await write<{ id: string; explanation: string }>('/ai-draft', 'POST', input);
            const draft = (await apiFetch(`/workflows/${encodeURIComponent(out.id)}`, {}, accessToken ?? undefined)) as WorkflowRecord;
            return { draft, explanation: out.explanation };
          } catch (e) {
            // No AI credits left this month (402): say so in words.
            if ((e as { status?: number }).status === 402) throw new Error('Your company has used its AI credits for this month. Build it on the canvas or from a template, or ask your System Admin about credits.');
            throw e;
          }
        },
        onOpen: (id) => router.push(`/yx/settings/workflows/${encodeURIComponent(id)}`),
        onBack: () => router.push('/yx/settings/workflows'),
      }}
    />
  );
}
