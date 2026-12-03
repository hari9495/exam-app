'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { PoliciesPageScreen, policyPoints, type PolicyPointRow } from '@yukthix/ui/frame';
import { TIME_SETTINGS, type PendingSettingChange, type RegistryDef } from '@yukthix/ui/hiring';
import { todayIst, useOrg, useYxPermissions } from '../../../../../lib/yx-org';
import { SETTINGS_HOME, TIME_SETTINGS_PAGES } from '../../../../../lib/yx-nav';

// Time › Policies (PLT-31, answer 3044): every Time & Leave setting that decides a result, with the value in force today,
// where it differs, starter or customised, the last change and what waits. A row opens the settings page that changes
// it (its own checks: keys, legal limits, the second person, audit). Read with the keys that read the company settings.
type Overview = { registry: Record<string, RegistryDef>; pending?: PendingSettingChange[]; overrides: { key: string; scopeType: string; scopeId: string; validFrom: string | null; value: unknown }[] };
type Named = { id: string; name: string }[];
type Change = { key: string; by: string; at: string };
const PLACE: Record<string, (name: string) => string> = { legal_entity: (n) => n, location: (n) => `${n} (location)`, department: (n) => `${n} (department)`, employment_type: (n) => `${n} (employment type)`, grade: (n) => `Grade ${n}`, designation: (n) => `${n} (designation)` };
const KEYS = [...new Set(Object.values(TIME_SETTINGS).flatMap((p) => p.settings.map((s) => s.key)))].sort();

export default function YxTimePoliciesPage() {
  const router = useRouter();
  const perms = useYxPermissions();
  // HR's settings key and HR's leave admins (the keys that change these points); the API checks its own read keys too.
  const canRead = perms.has('org.settings.manage') || perms.has('leave.settings.manage');
  const settings = useOrg<Overview>('/settings', canRead);
  const history = useOrg<Change[]>(`/settings/history?keys=${encodeURIComponent(KEYS.join(','))}&latest=1`, canRead);
  const entities = useOrg<Named>('/legal-entities', canRead);
  const locations = useOrg<Named>('/locations', canRead);
  const departments = useOrg<Named>('/masters/departments', canRead);
  const types = useOrg<Named>('/masters/employment-types', canRead);
  const grades = useOrg<Named>('/masters/grades', canRead);
  const rows = useMemo<PolicyPointRow[]>(() => {
    if (!settings.data) return [];
    const placeNames: Record<string, string> = {};
    for (const [type, list] of [['legal_entity', entities.data], ['location', locations.data], ['department', departments.data], ['employment_type', types.data], ['grade', grades.data]] as const) for (const r of list ?? []) placeNames[`${type}:${r.id}`] = PLACE[type]!(r.name);
    return policyPoints({
      registry: settings.data.registry,
      overrides: settings.data.overrides,
      placeNames,
      history: history.data ?? [],
      pending: settings.data.pending ?? [],
      pages: TIME_SETTINGS_PAGES.map(([id, title, slug]) => ({ id, title, href: `${SETTINGS_HOME}/time/${slug}` })),
      today: todayIst(),
    });
  }, [settings.data, history.data, entities.data, locations.data, departments.data, types.data, grades.data]);
  const err = settings.error as { status?: number } | null;
  return (
    <PoliciesPageScreen
      live={{
        state: !canRead || err?.status === 403 ? 'no-access' : settings.isError ? 'error' : settings.data ? 'ready' : 'loading',
        onRetry: () => void settings.refetch(),
        rows,
        onOpen: (href) => router.push(href),
        ...(perms.has('org.settings.manage') ? { onLookupTables: () => router.push('/yx/settings/lookup-tables') } : {}),
      }}
    />
  );
}
