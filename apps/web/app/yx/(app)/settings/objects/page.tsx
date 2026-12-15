'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { ObjectBuilderScreen } from '@yukthix/ui/frame';
import { useAuth } from '../../../../../lib/auth-context';
import { decodeJwtPayload } from '../../../../../lib/jwt';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { toDefinition, toDraft, useObjects, useObjectsWrite, type ApiObject } from '../../../../../lib/yx-objects';

// Settings › Customisation › Custom objects (item 103 part 1, PLT-22 live): the company's objects, each a draft until
// published (the API checks the definition and the limits again on publish).
export default function YxObjectsPage() {
  const router = useRouter();
  const { role, impersonating, actingSuperAdmin, accessToken } = useAuth();
  const me = accessToken ? ((decodeJwtPayload(accessToken)?.sub as string | undefined) ?? null) : null;
  const all = useObjects<(ApiObject & { status: string })[]>('');
  const key = useSearchParams()?.get('key') ?? all.data?.[0]?.key ?? null;
  const one = useObjects<ApiObject>(key ? `/${encodeURIComponent(key)}` : null);
  const write = useObjectsWrite();
  const open = (k: string) => router.push(`/yx/settings/objects?key=${encodeURIComponent(k)}`);
  const state = all.isError ? rulesState(all) : !all.data ? 'loading' : key && !one.data ? (one.isError ? rulesState(one) : 'loading') : 'ready';
  return (
    <ObjectBuilderScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void (all.refetch(), one.refetch()),
        objects: (all.data ?? []).map((o) => ({ key: o.key, label: o.label, status: o.status })),
        data: one.data ? toDraft(one.data) : null,
        onOpen: open,
        onCreate: async (input) => {
          await write('', 'POST', input);
          open(input.key);
        },
        onSave: (d) => write(`/${encodeURIComponent(d.key)}/draft`, 'PUT', { label: d.label, pluralLabel: d.pluralLabel, scopeModel: d.scopeModel, personField: d.personField, titleField: d.titleField, selfService: d.selfService, retentionMonths: d.retentionMonths ?? 0, retentionFrom: d.retentionMonths ? d.retentionFrom : null, definition: toDefinition(d), version: one.data?.version ?? d.version }),
        onPublish: () => write(`/${encodeURIComponent(key!)}/publish`, 'POST'),
        onOpenRecords: () => router.push(`/yx/objects/${encodeURIComponent(key!)}`),
        // Answer 3137: only a System Admin in their own session may switch the webhook (the API checks it too).
        onWebhook: role === 'org_admin' && !impersonating && !actingSuperAdmin ? (on) => write(`/${encodeURIComponent(key!)}/webhook`, 'PUT', { on }) : undefined,
        // Part 5: a publish someone asked for waits for another System Admin; values copied between fields; a stopped job run again.
        me,
        onCopyValues: (input) => write(`/${encodeURIComponent(key!)}/copy-values`, 'POST', input),
        onRetryJob: (id) => write(`/${encodeURIComponent(key!)}/jobs/${encodeURIComponent(id)}/retry`, 'POST'),
        onOpenLayout: () => router.push(`/yx/settings/objects/layout?key=${encodeURIComponent(key!)}`),
        incoming: (one.data as (ApiObject & { incoming?: { key: string; label: string; field: string }[] }) | undefined)?.incoming,
        // PLT-22 starters: a new draft object, then its fields (the API checks the draft as any other).
        onUseStarter: async (st) => {
          const made = await write<ApiObject>('', 'POST', { key: st.key, label: st.label, pluralLabel: st.pluralLabel, scopeModel: st.scopeModel });
          await write(`/${encodeURIComponent(st.key)}/draft`, 'PUT', { label: st.label, pluralLabel: st.pluralLabel, scopeModel: st.scopeModel, personField: st.personField, titleField: st.titleField, selfService: false, definition: toDefinition({ ...toDraft(made), fields: st.fields }), version: made.version });
          open(st.key);
        },
      }}
    />
  );
}
