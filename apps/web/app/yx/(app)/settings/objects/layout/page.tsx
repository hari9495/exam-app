'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutBuilderScreen, type LiveLayoutBuilder } from '@yukthix/ui/frame';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { useObjects, useObjectsWrite } from '../../../../../../lib/yx-objects';

type Layouts = { object: { key: string; label: string; pluralLabel: string }; fields: { key: string; label: string; required?: boolean }[]; desk: NonNullable<LiveLayoutBuilder['layouts']>['desk']; phone: NonNullable<LiveLayoutBuilder['layouts']>['phone'] };

// Settings › Customisation › Custom objects › Page layout (item 103 part 2, PLT-23 live): an object's desk and phone
// layouts. The API checks every field is placed once and a required field is never hidden or locked.
export default function YxObjectLayoutPage() {
  const router = useRouter();
  const key = useSearchParams()?.get('key') ?? '';
  const q = useObjects<Layouts>(key ? `/${encodeURIComponent(key)}/layouts` : null);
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
        onSave: (device, sections, version) => write(`/${encodeURIComponent(key)}/layouts/${device}`, 'PUT', { sections, version }),
        onBack: () => router.push(`/yx/settings/objects?key=${encodeURIComponent(key)}`),
      }}
    />
  );
}
