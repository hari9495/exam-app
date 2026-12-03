'use client';

import { useRouter } from 'next/navigation';
import { AutomationsScreen, type AutomationRow } from '@yukthix/ui/frame';
import { rulesState, useRules, useRulesWrite } from '../../../../../lib/yx-rules-admin';

// Settings › Automations (PLT-35, platform tools group 3 part 1): every module's automations on the shared P19 engine,
// for System admins (org.settings.manage); each module edits its own (Desk set-up › Rules).
export default function YxAutomationsPage() {
  const router = useRouter();
  const q = useRules<{ items: AutomationRow[]; runsToday: number }>('/automations');
  const write = useRulesWrite();
  const state = rulesState(q);
  return (
    <AutomationsScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        items: q.data?.items ?? [],
        runsToday: q.data?.runsToday ?? 0,
        onOpen: (id) => router.push(`/yx/settings/automations/${encodeURIComponent(id)}`),
        onStatus: async (rows, status) => {
          for (const r of rows) await write(`/automations/${encodeURIComponent(r.id)}/status`, 'POST', { status, version: r.version }, false);
          await q.refetch();
        },
      }}
    />
  );
}
