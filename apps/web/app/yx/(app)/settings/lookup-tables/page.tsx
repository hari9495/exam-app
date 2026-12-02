'use client';

import { useRouter } from 'next/navigation';
import { LookupTablesScreen, type LookupTableRow } from '@yukthix/ui/frame';
import { rulesState, useRules, useRulesWrite } from '../../../../../lib/yx-rules-admin';

// Settings › Lookup tables (PLT-34, platform tools group 3 part 2): company tables that validation rules read, such as
// per diem by location, each row dated. For System admins (org.settings.manage), checked again on the server.
export default function YxLookupTablesPage() {
  const router = useRouter();
  const q = useRules<{ tables: LookupTableRow[]; keyFields: { value: string; label: string }[] }>('/lookup-tables');
  const write = useRulesWrite();
  const state = rulesState(q);
  return (
    <LookupTablesScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        tables: q.data?.tables ?? [],
        keyFields: q.data?.keyFields ?? [],
        onOpen: (id) => router.push(`/yx/settings/lookup-tables/${encodeURIComponent(id)}`),
        onCreate: (input) => write<{ id: string }>('/lookup-tables', 'POST', input),
      }}
    />
  );
}
