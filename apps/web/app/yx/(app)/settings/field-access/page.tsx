'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FieldAccessScreen, type FieldAccessCell, type FieldAccessField, type FieldAccessRole, type FieldChange, type FieldHistoryRow } from '@yukthix/ui/access';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { useCurrentUser } from '../../../../../lib/hooks/useCurrentUser';
import { loadState } from '../../../../../lib/yx-org';

type Raw = {
  fields: FieldAccessField[];
  audiences: FieldAccessRole[];
  caps: { field: string; audience: string; level: FieldAccessCell['level']; reach: FieldAccessCell['reach'] }[];
  pending: Change[];
  history: Change[];
};
type Change = { id: string; field: string; audience: string; from: FieldAccessCell; to: FieldAccessCell; reason: string; status: string; raisedBy: string; raisedById: string; raisedAt: string; decidedBy: string | null; decidedAt: string | null };
const KEY = ['yx', 'access', 'field-access'];
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// Settings › People & Access › Field access (item 106, answers 3038, 3060, 3061): the drawn screen with `live`. The
// company caps how far each role sees each field of the employee record; a cap only narrows what keys open. Closing
// applies at once; opening waits for a second person (own session, security key). The API checks every rule again.
export default function YxFieldAccessPage() {
  const { accessToken, impersonating, actingSuperAdmin } = useAuth();
  const me = useCurrentUser();
  const qc = useQueryClient();
  const q = useQuery<Raw>({ queryKey: KEY, queryFn: () => apiFetch('/access/field-access', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const call = async <T,>(path: string, body?: unknown) => {
    const out = (await apiFetch(`/access/field-access${path}`, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: KEY });
    return out;
  };
  const d = q.data;
  const cells: Record<string, Record<string, FieldAccessCell>> = {};
  for (const c of d?.caps ?? []) (cells[c.field] ??= {})[c.audience] = { level: c.level, reach: c.reach };
  const people = (aud: string) => d?.audiences.find((a) => a.id === aud)?.people ?? 0;
  const pending: FieldChange[] = (d?.pending ?? []).map((c) => ({ id: c.id, field: c.field, role: c.audience, from: c.from, to: c.to, reason: c.reason, raisedBy: c.raisedBy, raisedById: c.raisedById, raisedAt: when(c.raisedAt), gains: people(c.audience), loses: 0 }));
  const history: FieldHistoryRow[] = (d?.history ?? []).map((c) => ({
    id: c.id,
    at: when(c.decidedAt ?? c.raisedAt),
    field: c.field,
    role: c.audience,
    from: c.from,
    to: c.to,
    by: c.raisedBy,
    approvedBy: c.status === 'sent_back' ? `Sent back by ${c.decidedBy ?? ''}` : c.decidedBy && c.decidedBy !== c.raisedBy ? c.decidedBy : null,
  }));
  const st = loadState(q);
  return (
    <FieldAccessScreen
      fields={d?.fields ?? []}
      roles={d?.audiences ?? []}
      cells={cells}
      pending={pending}
      history={history}
      meId={me.data?.id ?? ''}
      live={{
        state: st === 'ready' ? 'ready' : st === 'loading' ? 'loading' : st === 'no-access' ? 'no-access' : 'error',
        onRetry: () => void q.refetch(),
        canEdit: !impersonating && !actingSuperAdmin,
        onPreview: (field, audience, to) => apiFetch('/access/field-access/preview', { method: 'POST', body: JSON.stringify({ field, audience, ...to }) }, accessToken ?? undefined) as Promise<{ gains: number; loses: number; names: string[] }>,
        onAsk: (field, audience, to, reason) => call<{ status: 'pending' | 'applied' }>('/changes', { field, audience, ...to, reason }),
        onApprove: (id) => call(`/changes/${encodeURIComponent(id)}/approve`),
        onSendBack: (id, note) => call(`/changes/${encodeURIComponent(id)}/send-back`, { note }),
      }}
    />
  );
}
