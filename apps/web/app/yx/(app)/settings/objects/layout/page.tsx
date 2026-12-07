'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutBuilderScreen, type LayoutPreview, type LiveLayoutBuilder } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { useObjects, useObjectsWrite } from '../../../../../../lib/yx-objects';

type Layouts = { object: { key: string; label: string; pluralLabel: string }; fields: { key: string; label: string; required?: boolean }[]; form: LiveLayoutBuilder['form']; roles: NonNullable<LiveLayoutBuilder['roles']>; desk: NonNullable<LiveLayoutBuilder['layouts']>['desk']; phone: NonNullable<LiveLayoutBuilder['layouts']>['phone'] };

// Settings › Customisation › Custom objects › Page layout (item 103 part 2, PLT-23 live): an object's desk and phone
// layouts, the default or one role's (part 3), with show / hide / require / lock rules and "Preview as role". The API
// checks every field is placed once, a required field is never hidden or locked, and field access still applies.
export default function YxObjectLayoutPage() {
  const router = useRouter();
  const params = useSearchParams();
  const key = params?.get('key') ?? '';
  const role = params?.get('role') || null;
  const k = encodeURIComponent(key);
  const q = useObjects<Layouts>(key ? `/${k}/layouts${role ? `?role=${encodeURIComponent(role)}` : ''}` : null);
  const write = useObjectsWrite();
  const state = !key ? 'error' : rulesState(q);
  return (
    <LayoutBuilderScreen
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void q.refetch(),
        object: q.data?.object ?? null,
        fields: q.data?.fields ?? [],
        layouts: q.data ? { desk: q.data.desk, phone: q.data.phone } : null,
        form: q.data?.form,
        roles: q.data?.roles,
        roleId: role,
        onRole: (id) => router.replace(`/yx/settings/objects/layout?key=${k}${id ? `&role=${encodeURIComponent(id)}` : ''}`),
        onSave: (device, sections, version, rules) => write(`/${k}/layouts/${device}`, 'PUT', { sections, version, rules, ...(role ? { roleId: role } : {}) }),
        onReset: role ? (device) => write(`/${k}/layouts/${device}?role=${encodeURIComponent(role)}`, 'DELETE') : undefined,
        onPreview: (id, device) => write<LayoutPreview>(`/${k}/layouts-preview?role=${encodeURIComponent(id)}&device=${device}`, 'GET'),
        onBack: () => router.push(`/yx/settings/objects?key=${k}`),
      }}
    />
  );
}
