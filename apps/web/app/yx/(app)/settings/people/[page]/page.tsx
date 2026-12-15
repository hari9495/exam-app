'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { PEOPLE_SETTINGS, SETTINGS_GROUPS, withApprovalPolicies } from '@yukthix/ui/hiring';
import { AssetCategoryDrawer, assetSettingsPage, type AssetCategoryRow, ExitInterviewFormDrawer, exitInterviewFormPage, EXIT_INTERVIEW_FORM_KEY, type ExitInterviewForms } from '@yukthix/ui/frame';
import { useLife, useLifeWrite } from '../../../../../../lib/yx-lifecycle';
import { APPROVAL_POLICIES, useApprovalPolicies } from '../../../../../../lib/yx-approval-policies';
import { DATA_REQUESTS } from '../../../../../../lib/yx-nav';
import { useQuery } from '@tanstack/react-query';
import { ErasureCard, type ErasureReport } from '@yukthix/ui/org';
import { apiFetch } from '../../../../../../lib/api-client';
import { useAuth } from '../../../../../../lib/auth-context';
import { useYxPermissions } from '../../../../../../lib/yx-org';
import { RegistrySettingsPage } from '../../../../../../lib/yx-registry-settings';

// Settings › People & Access pages (S-4, answer 1323; S-7, answers 1321, 1561: 2.1, 2.2, 2.3, 2.5, 2.6 and 2.9 too): 2.7 Exit & lifecycle policies and 2.10 Audit & data retention with
// the company's settings that had no screen. HR's settings key changes them (the audit log's length needs the access key
// too). Their other settings are still on Company rules and Access and privacy, linked from the page (S-7 moves them).
const PAGES = Object.keys(PEOPLE_SETTINGS);
const SCREENS: Record<string, string> = { 'PLT-04': '/yx/approvals' };
// S-6 (answer 1330): 2.4's drawn link opens the approval policy editor.
const LINKS: Record<string, string> = { 'approval.policy_editor': APPROVAL_POLICIES, 'privacy.dsar.requests': DATA_REQUESTS };
const canEdit = (has: (k: string) => boolean) => has('org.settings.manage');
const EXIT_PAGE = 'exit-and-lifecycle-policies';
const ASSETS = SETTINGS_GROUPS.flatMap((g) => g.pages).find((p) => p.id === '2.8')!;

export default function YxPeopleSettingsPage() {
  const { page } = useParams<{ page: string }>();
  const policies = useApprovalPolicies(page === 'approvals');
  // S-7: 2.2 keeps Access and privacy's Special data erasure report (company-wide settings managers; a 403 hides it).
  const { accessToken } = useAuth();
  const perms = useYxPermissions();
  // IT assets part 1 (answer 2712): 2.8 lists the company's asset categories; HR's company-wide settings key changes them.
  const cats = useLife<{ canEdit: boolean; rows: AssetCategoryRow[] }>(page === 'assets' ? '/lifecycle/asset-categories' : null);
  const write = useLifeWrite();
  const [open, setOpen] = useState<number | 'new' | null>(null);
  // Answer 3308 (3): 2.7 lists the exit interview form's versions; company-wide HR (lifecycle.exit.manage) publishes the next.
  const exitHr = perms.has('lifecycle.exit.manage');
  const forms = useLife<ExitInterviewForms>(page === EXIT_PAGE && exitHr ? '/lifecycle/exit-interview-forms' : null);
  const [editingForm, setEditingForm] = useState(false);
  const editCats = Boolean(cats.data?.canEdit);
  const current = typeof open === 'number' ? (cats.data?.rows[open] ?? null) : null;
  const erasure = useQuery<ErasureReport>({ queryKey: ['yx', 'org', 'people-privacy-erasure'], queryFn: () => apiFetch('/people/privacy-erasure', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && page === 'directory-and-privacy' && perms.has('org.settings.manage'), retry: false });
  return (
    <>
      <RegistrySettingsPage
        slug={page}
        pageIds={PAGES}
        links={LINKS}
        screens={SCREENS}
        canEdit={canEdit}
        decorate={page === 'approvals' && policies.data ? (p) => withApprovalPolicies(p, policies.data!) : page === 'assets' && cats.data ? (p) => assetSettingsPage(p, ASSETS, cats.data!.rows, editCats) : page === EXIT_PAGE && forms.data ? (p) => exitInterviewFormPage(p, forms.data!, true) : undefined}
        extra={page === 'directory-and-privacy' && erasure.data ? <ErasureCard report={erasure.data} /> : undefined}
        listEditors={page === 'assets' && editCats ? { 'asset.categories': setOpen } : page === EXIT_PAGE && forms.data ? { [EXIT_INTERVIEW_FORM_KEY]: () => setEditingForm(true) } : undefined}
      />
      {editingForm && forms.data && (
        <ExitInterviewFormDrawer
          data={forms.data}
          onClose={() => setEditingForm(false)}
          onPublish={async (x) => {
            await write('POST', '/lifecycle/exit-interview-forms', x);
            await forms.refetch();
          }}
        />
      )}
      {open !== null && (
        <AssetCategoryDrawer
          key={current?.id ?? 'new'}
          initial={current}
          onClose={() => setOpen(null)}
          onSave={(x) => (current ? write('PUT', `/lifecycle/asset-categories/${encodeURIComponent(current.id)}`, { ...x, version: current.version }) : write('POST', '/lifecycle/asset-categories', x))}
          onRetire={current ? () => write('POST', `/lifecycle/asset-categories/${encodeURIComponent(current.id)}/retire`) : undefined}
        />
      )}
    </>
  );
}
