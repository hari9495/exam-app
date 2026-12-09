'use client';

import { ProctoringSettingsScreen, PROCTORING_SETTING_KEYS, type LiveProctoringSettings } from '@yukthix/ui/assessments';
import { loadState, useOrg, useOrgWrite, useYxPermissions } from '../../../../../../lib/yx-org';
import { useAuth } from '../../../../../../lib/auth-context';

// Proctoring part 2 (PRC-12, answers 3189-3203): the company's proctoring defaults (the existing asmt.* settings) on one
// page. GET /org/settings reads them (the assessments settings key or HR's); PUT /org/settings saves each change
// (audited, within the registry's values); never while acting for someone else.
type Def = { label: string; values: string[]; labels?: Record<string, string>; default: string };
type Overview = { registry: Record<string, Def>; overrides: { key: string; scopeType: string; value: unknown }[] };

export default function YxProctoringSettingsPage() {
  const perms = useYxPermissions();
  const { impersonating, actingSuperAdmin } = useAuth();
  const settings = useOrg<Overview>('/settings');
  const write = useOrgWrite();
  const d = settings.data;
  const values: LiveProctoringSettings['values'] = {};
  const defs: LiveProctoringSettings['defs'] = {};
  for (const k of PROCTORING_SETTING_KEYS) {
    const def = d?.registry[k];
    if (!def) continue;
    const own = d!.overrides.find((o) => o.key === k && o.scopeType === 'tenant');
    values[k] = own ? String(own.value) : def.default;
    defs[k] = { label: def.label, options: def.values.map((v) => ({ value: v, label: def.labels?.[v] ?? v })) };
  }
  const canSave = (perms.has('assessments.settings.manage') || perms.has('org.settings.manage')) && !impersonating && !actingSuperAdmin;
  const state = loadState(settings);
  return (
    <ProctoringSettingsScreen
      live={{
        state: state === 'ready' ? 'ready' : state === 'loading' ? 'loading' : 'error',
        onRetry: () => void settings.refetch(),
        values,
        defs,
        onSave: canSave
          ? async (changes) => {
              for (const c of changes) await write('PUT', '/settings', { key: c.key, value: c.value, scopeType: 'tenant' });
            }
          : undefined,
      }}
    />
  );
}
