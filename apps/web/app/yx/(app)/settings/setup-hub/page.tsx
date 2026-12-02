'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { QuickStartPanel, SetupHubScreen, type ModuleCard } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { loadState } from '../../../../../lib/yx-org';

type Area = Omit<ModuleCard, 'checks'> & { checks: (ModuleCard['checks'][number] & { href: string })[] };

// PLT-39: the quick-start lanes this person skipped. A convenience on this browser only, never a company setting.
const SKIPPED = 'yx-setup-quickstart-skipped';
const readSkipped = (): string[] => {
  try {
    const v = JSON.parse(window.localStorage.getItem(SKIPPED) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

// Settings › Set-up hub (PLT-08, answer 952): how much of each area is set up, from what each area already knows. Each
// check opens its set-up page. The API checks Company rules (org.settings.manage) and reads only this company.
// PLT-39: the drawn Quick start (QuickStartPanel with `live`) under the header, one lane per area on the same checks.
export default function YxSetupHubPage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const hub = useQuery<Area[]>({ queryKey: ['yx', 'setup-hub'], queryFn: () => apiFetch('/help/setup-hub', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const areas = hub.data ?? [];
  const [skipped, setSkipped] = useState<string[]>(() => (typeof window === 'undefined' ? [] : readSkipped()));
  const open = (areaId: string, checkId: string) => {
    const href = areas.find((a) => a.id === areaId)?.checks.find((c) => c.id === checkId)?.href;
    if (href) router.push(href);
  };
  const skip = (areaId: string, on: boolean) => {
    const next = on ? [...new Set([...skipped, areaId])] : skipped.filter((x) => x !== areaId);
    setSkipped(next);
    try {
      window.localStorage.setItem(SKIPPED, JSON.stringify(next));
    } catch {
      // Storage blocked: the lane stays skipped until the page reloads.
    }
  };
  return (
    <SetupHubScreen
      modules={areas}
      live={{
        state: loadState(hub),
        onRetry: () => void hub.refetch(),
        onStart: open,
        quickStart: <QuickStartPanel live={{ areas: areas.map((a) => ({ id: a.id, name: a.name, checks: a.checks.map((c) => ({ id: c.id, label: c.label, done: Boolean(c.done) })) })), skipped, onStart: open, onSkip: skip }} />,
      }}
    />
  );
}
