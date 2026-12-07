'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CustomObjectScreen, type LiveLayoutSection, type LiveObjectField, type LiveObjectRecord, type LiveObjectRecords } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { usePhone } from '../../../../../lib/yx-phone';
import { useObjects, useObjectsDownload, useObjectsWrite } from '../../../../../lib/yx-objects';

type Layouts = Record<'desk' | 'phone', { sections: LiveLayoutSection[] }>;
type Page = { canCreate: boolean; unlocked?: boolean; object: { key: string; label: string; pluralLabel: string }; fields: (LiveObjectField & { options?: { value: string; label: string }[] })[]; form: { sections: { fields: { key: string; required?: boolean; options?: { value: string; label: string }[] }[] }[] }; rows: LiveObjectRecord[]; total: number; layouts?: Layouts };
type One = { record: LiveObjectRecord; canDelete: boolean; related?: LiveObjectRecords['related']; activity?: LiveObjectRecords['activity'] };

// People › More › <object> (item 103, PLT-26 live): the records the viewer reaches (the object's scope) with each field
// as field access lets them see it (hidden fields are not sent; masked ones are cut on the server). Part 2: the saved
// page layout for the device, links to other objects' records, files, related lists, activity and the CSV export.
export default function YxObjectRecordsPage() {
  const key = String(useParams()?.key ?? '');
  const router = useRouter();
  const id = useSearchParams()?.get('id') ?? null;
  const phone = usePhone();
  const { accessToken } = useAuth();
  const base = `/${encodeURIComponent(key)}/records`;
  const list = useObjects<Page>(base);
  const one = useObjects<One>(id ? `${base}/${encodeURIComponent(id)}` : null);
  const write = useObjectsWrite();
  const download = useObjectsDownload();
  const people = useQuery<{ rows: { id: string; name: string }[] }>({ queryKey: ['objects', 'people'], queryFn: () => apiFetch('/people/workforce', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  // shortcut: the first 20 places and cost centres (the request forms' picker); a search picker in part 3.
  const pick = (kind: string) => ({ queryKey: ['objects', 'pick', kind], queryFn: () => apiFetch(`/custom-requests/pick?kind=${kind}`, {}, accessToken ?? undefined) as Promise<{ id: string; label: string }[]>, enabled: Boolean(accessToken), retry: false });
  const [places, centres] = useQueries({ queries: [pick('locations'), pick('cost-centres')] });
  const form = list.data?.form.sections.flatMap((s) => s.fields) ?? [];
  const fields = (list.data?.fields ?? []).map((f) => ({ ...f, required: form.find((x) => x.key === f.key)?.required, options: form.find((x) => x.key === f.key)?.options }));
  // shortcut: a link field picks from the first page of the other object's records the viewer may open; a search picker when objects grow past it.
  const targets = [...new Set(fields.filter((f) => f.type === 'record' && f.relation).map((f) => f.relation!.to))];
  const picks = useQueries({
    queries: targets.map((t) => ({ queryKey: ['objects', `/${t}/records`], queryFn: () => apiFetch(`/objects/${encodeURIComponent(t)}/records`, {}, accessToken ?? undefined) as Promise<Page>, enabled: Boolean(accessToken), retry: false })),
  });
  const recordPicks = Object.fromEntries(targets.map((t, i) => [t, (picks[i]?.data?.rows ?? []).map((r) => ({ value: r.id, label: r.title ?? r.id.slice(0, 8) }))]));
  const href = (k: string, rid: string | null) => (rid ? `/yx/objects/${encodeURIComponent(k)}?id=${encodeURIComponent(rid)}` : `/yx/objects/${encodeURIComponent(k)}`);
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
        unlocked: Boolean(list.data?.unlocked),
        picks: {
          person: (people.data?.rows ?? []).map((p) => ({ value: p.id, label: p.name })),
          location: (places.data ?? []).map((p) => ({ value: p.id, label: p.label })),
          cost_centre: (centres.data ?? []).map((p) => ({ value: p.id, label: p.label })),
        },
        recordPicks,
        layout: list.data?.layouts?.[phone ? 'phone' : 'desk'].sections,
        phone: Boolean(phone),
        open: one.data ? { ...one.data.record, canDelete: one.data.canDelete } : null,
        related: one.data?.related,
        activity: one.data?.activity,
        onOpen: (rid) => router.push(href(key, rid)),
        onOpenLinked: (k, rid) => router.push(href(k, rid)),
        onCreate: (values) => write(base, 'POST', { values }),
        onUpdate: (rid, values, version) => write(`${base}/${encodeURIComponent(rid)}`, 'PUT', { values, version }),
        onDelete: (rid) => write(`${base}/${encodeURIComponent(rid)}/delete`, 'POST'),
        onUpload: (file) => {
          const body = new FormData();
          body.append('file', file);
          return write<{ id: string; name: string }>(`/${encodeURIComponent(key)}/files`, 'POST', body);
        },
        onOpenFile: (rid, field) => download(`${base}/${encodeURIComponent(rid)}/files/${encodeURIComponent(field)}`, 'file'),
        onExport: () => download(`${base}/export`, `${key}.csv`),
      }}
    />
  );
}
