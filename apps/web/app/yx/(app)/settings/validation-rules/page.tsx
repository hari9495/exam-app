'use client';

import { useState } from 'react';
import { ValidationRuleDrawer, ValidationRulesScreen, type ValidationRuleInput, type ValidationRuleRecord, type ValidationRuleRow } from '@yukthix/ui/frame';
import { rulesState, useRules, useRulesWrite } from '../../../../../lib/yx-rules-admin';

// Settings › Validation rules (PLT-36, platform tools group 3 part 2): checks on a new employee when HR adds one. Block
// stops the save (HR may override with a reason, audited); Warn lets it through. For System admins (org.settings.manage).
export default function YxValidationRulesPage() {
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const q = useRules<{ rules: ValidationRuleRow[]; fields: ValidationRuleRecord['fields'] }>('/validation');
  const one = useRules<ValidationRuleRecord>(open && open !== 'new' ? `/validation/${encodeURIComponent(open)}` : null);
  const write = useRulesWrite();
  const state = rulesState(q);
  const live = {
    state: state === 'not-found' ? ('error' as const) : state,
    onRetry: () => void q.refetch(),
    rules: q.data?.rules ?? [],
    fields: q.data?.fields ?? [],
    open,
    onOpen: setOpen,
    record: one.data && one.data.id === open ? one.data : null,
    onSave: (id: string | null, input: ValidationRuleInput, version: number | null) => (id ? write(`/validation/${encodeURIComponent(id)}`, 'PUT', { ...input, version }) : write('/validation', 'POST', input)),
    onStatus: (id: string, status: 'active' | 'paused', version: number) => write(`/validation/${encodeURIComponent(id)}/status`, 'POST', { status, version }),
  };
  // The designed rule drawer (PLT-36 record) opens over the list.
  return open ? <ValidationRuleDrawer live={live} /> : <ValidationRulesScreen live={live} />;
}
