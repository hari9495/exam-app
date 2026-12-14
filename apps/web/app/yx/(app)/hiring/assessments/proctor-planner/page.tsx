'use client';

import { useState } from 'react';
import { ProctorPlannerScreen, type PlannerSlot } from '@yukthix/ui/assessments';
import { useApi, useApiWrite } from '../../../../../../lib/yx-hiring';
import { loadState, useYxPermissions } from '../../../../../../lib/yx-org';
import { useAuth } from '../../../../../../lib/auth-context';

// Proctoring part 6 (PRC-14; answers 3231, 3232): the proctor planner. The company's own proctors on shift against its
// online slots for a week. The people who manage tests put proctors on shift; proctors may look.
const mondayOf = (d: Date) => {
  const ist = new Date(d.getTime() + 330 * 60_000);
  ist.setUTCDate(ist.getUTCDate() - ((ist.getUTCDay() + 6) % 7));
  return ist.toISOString().slice(0, 10);
};
const addWeeks = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 7 * 86_400_000).toISOString().slice(0, 10);

export default function YxProctorPlannerPage() {
  const perms = useYxPermissions();
  const { impersonating, actingSuperAdmin } = useAuth();
  const [from, setFrom] = useState(() => mondayOf(new Date()));
  const q = useApi<{ from: string; ratio: number; proctors: { id: string; name: string }[]; slots: PlannerSlot[] }>(`/asmt/proctor-planner?from=${from}`);
  const write = useApiWrite();
  const can = (perms.has('asmt.test.manage') || perms.has('exam:manage')) && !impersonating && !actingSuperAdmin;
  return (
    <ProctorPlannerScreen
      live={{
        state: loadState(q),
        onRetry: () => void q.refetch(),
        from,
        onWeek: (step) => setFrom((f) => addWeeks(f, step)),
        ratio: q.data?.ratio ?? 12,
        proctors: q.data?.proctors ?? [],
        slots: q.data?.slots ?? [],
        ...(can
          ? {
              onAddShift: async (slotId, proctorId) => {
                await write('POST', '/asmt/proctor-planner/shifts', { slotId, userId: proctorId });
              },
              onRemoveShift: async (shiftId) => {
                await write('POST', `/asmt/proctor-planner/shifts/${shiftId}/remove`);
              },
            }
          : {}),
      }}
    />
  );
}
