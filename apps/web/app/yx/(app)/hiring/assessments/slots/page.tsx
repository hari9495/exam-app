'use client';

import { useState } from 'react';
import { SlotCalendarScreen, type LiveSlot } from '@yukthix/ui/assessments';
import { useApi, useApiWrite } from '../../../../../../lib/yx-hiring';
import { loadState, useYxPermissions } from '../../../../../../lib/yx-org';
import { useAuth } from '../../../../../../lib/auth-context';

// Proctoring part 4 (PRC-08; answer 3197): the slot calendar. The people who manage tests add slots, change their
// seats, and move or cancel them with a message the candidates get by email. Times are India time.
const mondayOf = (d: Date) => {
  const ist = new Date(d.getTime() + 330 * 60_000);
  ist.setUTCDate(ist.getUTCDate() - ((ist.getUTCDay() + 6) % 7));
  return ist.toISOString().slice(0, 10);
};
const addWeeks = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 7 * 86_400_000).toISOString().slice(0, 10);

export default function YxSlotCalendarPage() {
  const perms = useYxPermissions();
  const { impersonating, actingSuperAdmin } = useAuth();
  const [from, setFrom] = useState(() => mondayOf(new Date()));
  const q = useApi<{ from: string; tests: { id: string; title: string }[]; centres: { id: string; name: string; seats: number }[]; slots: LiveSlot[] }>(`/asmt/slots?from=${from}`);
  const write = useApiWrite();
  const can = (perms.has('asmt.test.manage') || perms.has('exam:manage')) && !impersonating && !actingSuperAdmin;
  const post = (path: string, body: unknown) => write('POST', path, body).then(() => undefined);
  return (
    <SlotCalendarScreen
      live={{
        state: loadState(q),
        onRetry: () => void q.refetch(),
        from,
        tests: q.data?.tests ?? [],
        centres: q.data?.centres ?? [],
        slots: q.data?.slots ?? [],
        onWeek: (step) => setFrom((f) => addWeeks(f, step)),
        ...(can
          ? {
              onAdd: (s) => post('/asmt/slots', s),
              onSeats: (id, seats) => post(`/asmt/slots/${id}/seats`, { seats }),
              onMove: (id, toSlotId, message) => post(`/asmt/slots/${id}/move`, { toSlotId, message }),
              onCancel: (id, message) => post(`/asmt/slots/${id}/cancel`, { message }),
            }
          : {}),
      }}
    />
  );
}
