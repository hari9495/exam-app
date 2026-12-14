'use client';

import { useState } from 'react';
import { TestCentresScreen, type BoardSlot, type LiveCentre } from '@yukthix/ui/assessments';
import { useApi, useApiWrite } from '../../../../../../lib/yx-hiring';
import { loadState, useYxPermissions } from '../../../../../../lib/yx-org';
import { useAuth } from '../../../../../../lib/auth-context';
import { apiFetchBlob } from '../../../../../../lib/api-client';
import { saveBlob } from '../../../../../../lib/yx-pay';

// Proctoring part 5 (C5; answers 3192, 3198): test centres. The people who manage tests add centres and their
// invigilators (by email), and watch one centre's day on the check-in board; the seat plan downloads as CSV.
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default function YxTestCentresPage() {
  const perms = useYxPermissions();
  const { accessToken, impersonating, actingSuperAdmin } = useAuth();
  const [picked, setPicked] = useState<string | null>(null);
  const [day, setDay] = useState(todayIst);
  const q = useApi<{ centres: LiveCentre[] }>('/asmt/centres');
  const centres = q.data?.centres ?? [];
  const centreId = (centres.find((c) => c.id === picked) ?? centres.find((c) => c.slotsToday) ?? centres[0])?.id ?? null;
  const board = useApi<{ slots: BoardSlot[] }>(centreId ? `/asmt/centres/${centreId}/board?day=${day}` : null);
  const write = useApiWrite();
  const can = (perms.has('asmt.test.manage') || perms.has('exam:manage')) && !impersonating && !actingSuperAdmin;
  const post = (path: string, body?: unknown) => write('POST', path, body).then(() => undefined);
  return (
    <TestCentresScreen
      live={{
        state: loadState(q),
        onRetry: () => void (q.refetch(), board.refetch()),
        centres,
        centreId,
        onCentre: setPicked,
        day,
        onDay: (step) => setDay((d) => addDays(d, step)),
        board: { state: board.isError ? 'error' : board.data ? 'ready' : 'loading', slots: board.data?.slots ?? [] },
        onDownload: async () => {
          if (!centreId) return;
          const { blob } = await apiFetchBlob(`/asmt/centres/${centreId}/seat-plan.csv?day=${day}`, {}, accessToken ?? undefined);
          saveBlob(blob, `seat-plan-${day}.csv`);
        },
        ...(can
          ? {
              onAdd: async (c) => {
                const r = await write<{ id: string }>('POST', '/asmt/centres', c);
                setPicked(r.id);
              },
              onEdit: (id, c) => post(`/asmt/centres/${id}`, c),
              onArchive: (id) => post(`/asmt/centres/${id}/archive`),
              onAddInvigilator: (id, p) => post(`/asmt/centres/${id}/invigilators`, p),
              onRemoveInvigilator: (id, personId) => post(`/asmt/centres/${id}/invigilators/${personId}/remove`),
            }
          : {}),
      }}
    />
  );
}
