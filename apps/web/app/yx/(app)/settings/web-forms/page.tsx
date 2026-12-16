'use client';

import { WebFormsScreen, type WebFormEntryDetail, type WebFormEntryRow, type WebFormRow, type WebFormTarget } from '@yukthix/ui/frame';
import { API_BASE, apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { useWebForms, useWebFormsWrite } from '../../../../../lib/yx-web-forms';

type List = { on: boolean; forms: WebFormRow[]; targets: WebFormTarget[] };

// Settings › Web forms (answer 3332, PLT-67): public links and embeds that send entries for a custom object or a
// request type, and the entries waiting for review. The settings key (the API checks set-up company-wide).
export default function YxWebFormsPage() {
  const { accessToken } = useAuth();
  const q = useWebForms<List>('');
  const entries = useWebForms<{ entries: WebFormEntryRow[] }>('/entries?status=to_review');
  const write = useWebFormsWrite();
  const err = q.error as { status?: number } | null;
  const openFile = async (entryId: string, fileId: string) => {
    const res = await fetch(`${API_BASE}/web-forms/entries/${encodeURIComponent(entryId)}/files/${encodeURIComponent(fileId)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return;
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  return (
    <WebFormsScreen
      state={q.isError ? (err?.status === 403 ? 'no-access' : 'error') : q.data ? 'ready' : 'loading'}
      onRetry={() => void (q.refetch(), entries.refetch())}
      on={q.data?.on ?? true}
      forms={q.data?.forms ?? []}
      targets={q.data?.targets ?? []}
      origin={typeof window === 'undefined' ? '' : window.location.origin}
      entries={entries.data?.entries ?? []}
      entriesState={entries.isError ? 'error' : entries.data ? 'ready' : 'loading'}
      onSave={(id, input) => (id ? write(`/${encodeURIComponent(id)}`, 'PUT', input) : write('', 'POST', input))}
      onOpenEntry={(id) => apiFetch(`/web-forms/entries/${encodeURIComponent(id)}`, {}, accessToken ?? undefined) as Promise<WebFormEntryDetail>}
      onAccept={(id, personId) => write(`/entries/${encodeURIComponent(id)}/accept`, 'POST', personId ? { personId } : {})}
      onReject={(id, reason) => write(`/entries/${encodeURIComponent(id)}/reject`, 'POST', reason ? { reason } : {})}
      onOpenFile={(e, f) => void openFile(e, f)}
      onPickPerson={(q2) => apiFetch(`/custom-requests/on-behalf?q=${encodeURIComponent(q2)}`, {}, accessToken ?? undefined) as Promise<{ id: string; label: string; detail: string | null }[]>}
    />
  );
}
