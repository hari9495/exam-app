'use client';

import { useParams } from 'next/navigation';
import { CapacityPlannerScreen, type CapacityPlanView } from '@yukthix/ui/assessments';
import { useApi, useApiWrite } from '../../../../../../../../lib/yx-hiring';
import { loadState, useYxPermissions } from '../../../../../../../../lib/yx-org';
import { useAuth } from '../../../../../../../../lib/auth-context';

// Proctoring part 6 (PRC-09; answer 3231): a drive's capacity plan. No approval and nothing blocked: the threshold and
// the reserved capacity per wave are YukthiX platform settings, shown read-only; a plan above the threshold alerts
// YukthiX support when saved. The people who manage tests save the plan and create the sessions from its waves.
export default function YxDriveCapacityPage() {
  const { id } = useParams<{ id: string }>();
  const perms = useYxPermissions();
  const { impersonating, actingSuperAdmin } = useAuth();
  const q = useApi<CapacityPlanView>(`/asmt/drives/${id}/capacity`);
  const write = useApiWrite();
  const can = (perms.has('asmt.test.manage') || perms.has('exam:manage')) && !impersonating && !actingSuperAdmin;
  const err = q.error as { status?: number } | null;
  const d = q.data;
  return (
    <CapacityPlannerScreen
      live={{
        state: err?.status === 404 ? 'not-found' : loadState(q),
        onRetry: () => void q.refetch(),
        drive: d?.drive ?? { id, name: 'Drive' },
        plan: d?.plan ?? null,
        limits: d?.limits ?? { threshold: 1000, waveCapacity: 1500 },
        sessions: d?.sessions ?? 0,
        staffing: d?.staffing ?? { slots: 0, short: 0 },
        ...(can
          ? {
              onSave: async (p) => {
                await write('PUT', `/asmt/drives/${id}/capacity`, p);
                await q.refetch();
              },
              onCreateSessions: async () => {
                const r = await write<{ created: number }>('POST', `/asmt/drives/${id}/capacity/sessions`);
                await q.refetch();
                return r.created;
              },
            }
          : {}),
      }}
    />
  );
}
