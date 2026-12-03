'use client';

import { useParams, useRouter } from 'next/navigation';
import { RequestTypeBuilderScreen, type RequestTypeRecord } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { useRequestTypes, useRequestTypesWrite } from '../../../../../../lib/yx-request-types';

// Settings › Request types › one type (PLT-24 builder): the form on the shared forms builder (checked on the server), who
// raises it and its risk; the approval route is its approval policy (Settings › Approval policies); the effect (part 1:
// kept as a record). Save keeps a draft; Publish freezes the next version.
export default function YxRequestTypePage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const q = useRequestTypes<RequestTypeRecord>(id ? `/${encodeURIComponent(id)}` : null);
  const write = useRequestTypesWrite();
  const path = `/${encodeURIComponent(id)}`;
  return (
    <RequestTypeBuilderScreen
      live={{
        state: rulesState(q),
        onRetry: () => void q.refetch(),
        data: q.data ?? null,
        onSave: (draft, version) => write<{ version: number }>(path, 'PUT', { ...draft, version }),
        onPublish: (version) => write(`${path}/publish`, 'POST', { version }),
        onRetire: (version) => write(`${path}/retire`, 'POST', { version }),
        onOpenPolicy: () => router.push(`/yx/settings/approval-policies?type=${encodeURIComponent(q.data?.route.policyKey ?? '')}`),
        onBack: () => router.push('/yx/settings/request-types'),
      }}
    />
  );
}
