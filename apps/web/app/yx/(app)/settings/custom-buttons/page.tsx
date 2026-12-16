'use client';

import { useRouter } from 'next/navigation';
import { CustomButtonsScreen, type CustomButton } from '@yukthix/ui/frame';
import { useCustomButtons, useCustomButtonsWrite } from '../../../../../lib/yx-custom-buttons';

type List = { on: boolean; buttons: CustomButton[]; workflows: { id: string; name: string; recordType: string }[]; profiles: { id: string; name: string }[] };

// Settings › Custom buttons (answer 3332, PLT-66): buttons on record pages that start a switched-on manual workflow,
// for System admins (the settings key for the whole company; the API checks it again).
export default function YxCustomButtonsPage() {
  const router = useRouter();
  const q = useCustomButtons<List>('');
  const write = useCustomButtonsWrite();
  const err = q.error as { status?: number } | null;
  return (
    <CustomButtonsScreen
      state={q.isError ? (err?.status === 403 ? 'no-access' : 'error') : q.data ? 'ready' : 'loading'}
      onRetry={() => void q.refetch()}
      on={q.data?.on ?? true}
      buttons={q.data?.buttons ?? []}
      workflows={q.data?.workflows ?? []}
      profiles={q.data?.profiles ?? []}
      onSave={(id, input) => (id ? write(`/${encodeURIComponent(id)}`, 'PUT', input) : write('', 'POST', input))}
      onRemove={(id) => write(`/${encodeURIComponent(id)}`, 'DELETE')}
      onOpenWorkflows={() => router.push('/yx/settings/workflows')}
    />
  );
}
