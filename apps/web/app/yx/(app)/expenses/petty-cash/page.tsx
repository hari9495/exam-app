'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { EXP_LINKS, PettyCashScreen, type ExpenseCategory, type PettyCashBox, type PettyCashList } from '@yukthix/ui/expenses';
import { loadState, todayIst } from '../../../../../lib/yx-org';
import { useExp, useExpGet, useExpWrite, useReceiptOpen } from '../../../../../lib/yx-expenses';

// Expenses › Petty cash (answer 3303 (7), EXP-10): the boxes this person may see (finance: every box; a holder: their
// own); ?id= opens one. The API decides who may ask, approve (never the holder or the asker), spend and count.
function PettyCashPage() {
  const router = useRouter();
  const id = useSearchParams()?.get('id') ?? null;
  const list = useExp<PettyCashList>('/petty-cash');
  const base = id ? `/petty-cash/${encodeURIComponent(id)}` : '';
  const box = useExp<PettyCashBox>(id ? base : null);
  const categories = useExp<ExpenseCategory[]>('/categories', Boolean(box.data?.can.spend));
  const write = useExpWrite();
  const get = useExpGet();
  const open = useReceiptOpen();
  return (
    <PettyCashScreen
      live={{
        state: loadState(list),
        onRetry: () => void Promise.all([list.refetch(), id ? box.refetch() : null]),
        list: list.data ?? null,
        box: id ? (box.data ?? null) : null,
        boxState: id ? loadState(box) : 'ready',
        today: todayIst(),
        categories: (categories.data ?? []).filter((c) => c.kind === 'spend' && c.active).map((c) => ({ code: c.code, label: c.shownName ?? c.name })),
        onOpen: (next) => router.push(next ? `${EXP_LINKS.pettyCash}?id=${encodeURIComponent(next)}` : EXP_LINKS.pettyCash),
        onCreate: (name, holderEmployeeId) => write<{ id: string }>('POST', '/petty-cash', { name, holderEmployeeId }),
        onSearchPeople: (q) => get<{ id: string; name: string; code: string | null }[]>(`/cards/people?q=${encodeURIComponent(q)}`),
        onTopUp: (amount, note) => write('POST', `${base}/top-ups`, { amount, ...(note ? { note } : {}) }),
        onDecide: (entryId, decision) => write('POST', `${base}/top-ups/${encodeURIComponent(entryId)}/decide`, { decision }),
        onSpend: (file, input) => {
          const form = new FormData();
          form.append('file', file);
          for (const [k, v] of Object.entries(input)) form.append(k, v);
          return write('POST', `${base}/spends`, form);
        },
        onReconcile: (period, counted, reason) => write('POST', `${base}/reconcile`, { period, counted, ...(reason ? { reason } : {}) }),
        onBill: (entryId) => void open(`${base}/entries/${encodeURIComponent(entryId)}/bill`),
      }}
    />
  );
}

export default function YxPettyCashPage() {
  return (
    <Suspense>
      <PettyCashPage />
    </Suspense>
  );
}
