'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { CustomObjectScreen, type LiveObjectField, type LiveObjectRecord } from '@yukthix/ui/frame';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { useObjects, useObjectsWrite } from '../../../../../lib/yx-objects';

type Page = { canCreate: boolean; object: { key: string; label: string; pluralLabel: string }; fields: (LiveObjectField & { options?: { value: string; label: string }[] })[]; form: { sections: { fields: { key: string; required?: boolean; options?: { value: string; label: string }[] }[] }[] }; rows: LiveObjectRecord[]; total: number };
type One = { record: LiveObjectRecord; canDelete: boolean };

// People › More › <object> (item 103 part 1, PLT-26 live): the records the viewer reaches (the object's scope) with each
// field as field access lets them see it (hidden fields are not sent; masked ones are cut on the server).
export default function YxObjectRecordsPage() {
  const key = String(useParams()?.key ?? '');
  const router = useRouter();
  const id = useSearchParams()?.get('id') ?? null;
  const { accessToken } = useAuth();
  const base = `/${encodeURIComponent(key)}/records`;
  const list = useObjects<Page>(base);
  const one = useObjects<One>(id ? `${base}/${encodeURIComponent(id)}` : null);
  const write = useObjectsWrite();
  const people = useQuery<{ rows: { id: string; name: string }[] }>({ queryKey: ['objects', 'people'], queryFn: () => apiFetch('/people/workforce', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const form = list.data?.form.sections.flatMap((s) => s.fields) ?? [];
  const fields = (list.data?.fields ?? []).map((f) => ({ ...f, required: form.find((x) => x.key === f.key)?.required, options: form.find((x) => x.key === f.key)?.options }));
  const go = (rid: string | null) => router.push(rid ? `/yx/objects/${encodeURIComponent(key)}?id=${encodeURIComponent(rid)}` : `/yx/objects/${encodeURIComponent(key)}`);
  const state = rulesState(list);
  return (
    <CustomObjectScreen
      view="list"
      rows={[]}
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void list.refetch(),
        object: list.data?.object ?? null,
        fields,
        rows: list.data?.rows ?? [],
        total: list.data?.total ?? 0,
        canCreate: Boolean(list.data?.canCreate),
        picks: { person: (people.data?.rows ?? []).map((p) => ({ value: p.id, label: p.name })) },
        open: one.data ? { ...one.data.record, canDelete: one.data.canDelete } : null,
        onOpen: go,
        onCreate: (values) => write(base, 'POST', { values }),
        onUpdate: (rid, values, version) => write(`${base}/${encodeURIComponent(rid)}`, 'PUT', { values, version }),
        onDelete: (rid) => write(`${base}/${encodeURIComponent(rid)}/delete`, 'POST'),
      }}
    />
  );
}
