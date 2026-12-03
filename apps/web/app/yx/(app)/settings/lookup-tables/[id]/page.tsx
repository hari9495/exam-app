'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { LookupTableScreen } from '@yukthix/ui/hiring';
import { ImpactPreviewDrawer, type LiveImpact, type LookupTableRecord } from '@yukthix/ui/frame';
import { rulesState, useRules, useRulesWrite } from '../../../../../../lib/yx-rules-admin';

type RowInput = { keyId: string; key: string; value: string; validFrom: string };

// Settings › Lookup tables › one table (PLT-34 record): dated rows (a new row ends the open one for the same key the
// day before), the validation rules that read it, and its history. A new row first opens its impact preview (PLT-33:
// who holds the key then, old and new value, only people the reader may see) with the notice of change when it lowers
// a value (PLT-44); the row is added from there.
export default function YxLookupTablePage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const q = useRules<LookupTableRecord>(id ? `/lookup-tables/${encodeURIComponent(id)}` : null);
  const write = useRulesWrite();
  const [row, setRow] = useState<RowInput | null>(null);
  const [impact, setImpact] = useState<{ state: LiveImpact['state']; data: LiveImpact['data'] }>({ state: 'loading', data: null });
  const path = `/lookup-tables/${encodeURIComponent(id)}`;
  const run = useCallback(
    (r: RowInput) => {
      setImpact({ state: 'loading', data: null });
      write<NonNullable<LiveImpact['data']>>(`${path}/impact`, 'POST', { keyId: r.keyId, value: r.value, validFrom: r.validFrom }, false).then(
        (data) => setImpact({ state: 'ready', data }),
        () => setImpact({ state: 'error', data: null }),
      );
    },
    [path, write],
  );
  useEffect(() => {
    if (row) run(row);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per new row
  }, [row]);
  return (
    <>
      <LookupTableScreen
        lookup={{
          state: rulesState(q),
          onRetry: () => void q.refetch(),
          data: q.data ?? null,
          onPreview: setRow,
          onBack: () => router.push('/yx/settings/lookup-tables'),
        }}
      />
      {row && (
        <ImpactPreviewDrawer
          live={{
            ...impact,
            onRetry: () => run(row),
            change: `${q.data?.name ?? 'Lookup table'} · ${row.key}: ${row.value} from ${row.validFrom}`,
            effective: row.validFrom,
            confirmLabel: 'Add row',
            onConfirm: (notice) => write(`${path}/rows`, 'POST', { keyId: row.keyId, value: row.value, validFrom: row.validFrom, ...notice }),
            onClose: () => setRow(null),
          }}
        />
      )}
    </>
  );
}
