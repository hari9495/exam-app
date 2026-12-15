'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@yukthix/ui';
import { ExitCasesList } from '@yukthix/ui/frame';
import { RecordResignationDialog, StartExitDialog, type ExitRow, type IrOverview } from '@yukthix/ui/lifecycle';
import { usePeople } from '../../../../../lib/yx-people';
import { todayIst, useYxPermissions, loadState } from '../../../../../lib/yx-org';
import { useJoinerPlaces, useLife, useLifeWrite } from '../../../../../lib/yx-lifecycle';
import { useScopeParams, withParams } from '../../../../../lib/yx-shell';
import { exitRows } from '../../../../../lib/yx-exits';

// People › Exit cases (PPL-19, design audit step 3; design §10): open resignations and company exits in scope with their
// stage and F&F due day; HR starts company exits here. The API decides who sees which case.
export default function YxExitsPage() {
  const sp = useScopeParams();
  const router = useRouter();
  const { toast } = useToast();
  const perms = useYxPermissions();
  const canStart = perms.has('lifecycle.exit.manage');
  const data = useLife<{ today: string; rows: ExitRow[]; record?: { reasons: string[] } | null; deathConfirm?: boolean }>(withParams('/lifecycle/exits?status=all', sp.entity));
  const record = data.data?.record ?? null;
  // Answer 3308 (6): the letter is uploaded as the person's document first, so the employee's person id is needed.
  const staff = usePeople<{ id: string; personId: string }[]>(record ? '/employees' : null);
  const [recording, setRecording] = useState(false);
  const places = useJoinerPlaces(canStart);
  const write = useLifeWrite();
  const ir = useLife<IrOverview>(canStart ? '/lifecycle/ir-permissions' : null);
  const [starting, setStarting] = useState(false);
  const today = data.data?.today ?? todayIst();
  const open = (caseId: string) => router.push(`/yx/people/exits/${encodeURIComponent(caseId)}`);
  return (
    <ExitCasesList
      rows={exitRows(data.data?.rows ?? [])}
      persona={perms.has('employee.profile.view') || perms.has('lifecycle.exit.view') || canStart ? 'hr' : 'mgr'}
      today={new Date(`${today}T00:00:00`)}
      live={{
        state: loadState(data),
        onRetry: () => void data.refetch(),
        onOpen: open,
        ...(canStart ? { onStart: () => setStarting(true) } : {}),
        ...(record ? { onRecord: () => setRecording(true) } : {}),
        children: starting ? (
          <StartExitDialog
            people={places.managers}
            permissions={(ir.data?.requests ?? []).filter((r) => r.kind !== 'layoff' && r.status !== 'refused').map((r) => ({ value: r.id, label: `${r.kind} applied ${r.appliedOn} (${r.status})` }))}
            today={today}
            deathConfirm={data.data?.deathConfirm ?? false}
            onClose={() => setStarting(false)}
            onStart={async (x) => {
              const k = await write<{ id: string }>('POST', '/lifecycle/exits', x);
              toast({ tone: 'success', title: `Exit started for ${places.managers.find((m) => m.value === x.employeeId)?.label.split(',')[0] ?? 'the employee'}` });
              open(k.id);
              return k;
            }}
          />
        ) : recording && record ? (
          <RecordResignationDialog
            people={places.managers}
            reasons={record.reasons}
            today={today}
            onClose={() => setRecording(false)}
            onRecord={async (x, letter) => {
              const personId = staff.data?.find((p) => p.id === x.employeeId)?.personId;
              if (!personId) throw new Error('This person could not be found. Reload the page.');
              const form = new FormData();
              form.append('file', letter);
              const doc = await write<{ id: string }>('POST', `/documents/people/${encodeURIComponent(personId)}/resignation_letter`, form);
              const k = await write<{ id: string }>('POST', '/lifecycle/exits/recorded-resignation', { ...x, documentId: doc.id });
              toast({ tone: 'success', title: `Resignation recorded for ${places.managers.find((m) => m.value === x.employeeId)?.label.split(',')[0] ?? 'the employee'}` });
              open(k.id);
            }}
          />
        ) : null,
      }}
    />
  );
}
