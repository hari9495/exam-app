'use client';

import { useRouter } from 'next/navigation';
import { RequestTypesScreen, type RequestTypeRow } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { useRequestTypes, useRequestTypesWrite } from '../../../../../lib/yx-request-types';

// Settings › Request types (PLT-24, platform tools group 1 part 1): the company's own request types for System admins
// (org.settings.manage). A row opens the builder.
export default function YxRequestTypesPage() {
  const router = useRouter();
  const q = useRequestTypes<{ types: RequestTypeRow[]; used: number; limit: number }>('');
  const write = useRequestTypesWrite();
  const state = rulesState(q);
  return (
    <RequestTypesScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        rows: q.data?.types ?? [],
        used: q.data?.used ?? 0,
        limit: q.data?.limit ?? 50,
        onOpen: (id) => router.push(`/yx/settings/request-types/${encodeURIComponent(id)}`),
        onCreate: (input) => write<{ id: string }>('', 'POST', input),
      }}
    />
  );
}
