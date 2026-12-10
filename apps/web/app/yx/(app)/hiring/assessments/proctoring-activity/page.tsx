'use client';

import { useState } from 'react';
import { CompanyAuditScreen } from '@yukthix/ui/assessments';
import type { LiveAuditEntry } from '@yukthix/ui/hiring';
import { useYxPermissions } from '../../../../../../lib/yx-org';
import { payState, usePay, usePayDownload } from '../../../../../../lib/yx-pay';

// Proctoring part 2 (PRC-15, answer 3199): the company's own proctoring actions -- the company audit log's Proctoring
// area (GET /payroll/audit?area=proctoring: audit.view, the same scope and masking as the audit log), newest first.
export default function YxProctoringActivityPage() {
  const perms = useYxPermissions();
  const [before, setBefore] = useState<string | undefined>(undefined);
  const page = usePay<{ entries: LiveAuditEntry[]; next: string | null }>(`/audit?area=proctoring${before ? `&before=${before}` : ''}`);
  const download = usePayDownload();
  const state = payState(page);
  return (
    <CompanyAuditScreen
      live={{
        state: state === 'ready' ? 'ready' : state === 'loading' ? 'loading' : 'error',
        onRetry: () => void page.refetch(),
        entries: page.data?.entries ?? [],
        onMore: page.data?.next ? () => setBefore(page.data!.next!) : undefined,
        onExport: perms.has('audit.export') ? () => download('/payroll/audit/export?area=proctoring', 'proctoring-activity.csv') : undefined,
      }}
    />
  );
}
