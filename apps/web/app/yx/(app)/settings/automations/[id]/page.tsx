'use client';

import { useParams, useRouter } from 'next/navigation';
import { AutomationDetailScreen, type AutomationDryRun, type AutomationRecord } from '@yukthix/ui/frame';
import { rulesState, useRules, useRulesWrite } from '../../../../../../lib/yx-rules-admin';

// Settings › Automations › one automation (PLT-35 record): read-only condition, run log, failures, dry run, pause or
// resume (the version guards against two people changing it at once).
export default function YxAutomationPage() {
  const id = String(useParams()?.id ?? '');
  const router = useRouter();
  const q = useRules<AutomationRecord>(id ? `/automations/${encodeURIComponent(id)}` : null);
  const write = useRulesWrite();
  return (
    <AutomationDetailScreen
      live={{
        state: rulesState(q),
        onRetry: () => void q.refetch(),
        data: q.data ?? null,
        onDryRun: () => write<AutomationDryRun>(`/automations/${encodeURIComponent(id)}/dry-run`, 'POST', undefined, false),
        onStatus: (status) => write(`/automations/${encodeURIComponent(id)}/status`, 'POST', { status, version: q.data?.version ?? 0 }),
        onBack: () => router.push('/yx/settings/automations'),
      }}
    />
  );
}
