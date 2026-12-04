'use client';

import { useParams, useRouter } from 'next/navigation';
import { LiveCustomRequestRecordView, type CustomRequestRecord } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../../lib/yx-rules-admin';
import { useCustomRequest, useCustomRequestCalls } from '../../../../../../../lib/yx-custom-requests';
import { useRequestTypesWrite } from '../../../../../../../lib/yx-request-types';

// My requests › a company request (platform tools group 1 part 2): its answers as this reader may see them (P02: the
// Sensitive ones only to the person, the one who raised it and those who may see personal data); 404 for anyone else.
// Part 3: what the approval did; a System admin retries a failed effect that is safe to run again (the server checks).
export default function YxCustomRequestPage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const q = useCustomRequest<CustomRequestRecord>(id ? `/${encodeURIComponent(id)}` : null);
  const calls = useCustomRequestCalls();
  const write = useRequestTypesWrite();
  const state = rulesState(q);
  return (
    <LiveCustomRequestRecordView
      live={{
        state: state === 'no-access' ? 'not-found' : state,
        onRetry: () => void q.refetch(),
        data: q.data ?? null,
        onOpenFile: (fileId) => void calls.openFile(id, fileId),
        onRetryEffect: async (effectId) => {
          const out = await write<{ status: string }>(`/effects/${encodeURIComponent(effectId)}/retry`);
          await q.refetch();
          return out;
        },
        onBack: () => router.push('/yx/me/requests'),
      }}
    />
  );
}
