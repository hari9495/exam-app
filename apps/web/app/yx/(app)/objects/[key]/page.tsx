'use client';

import { useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CustomObjectScreen, type RecordImportResult, type LiveLayoutSection, type LiveObjectField, type LiveObjectRecord, type LiveObjectRecords } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { rulesState } from '../../../../../lib/yx-rules-admin';
import { usePhone } from '../../../../../lib/yx-phone';
import { useObjects, useObjectsDownload, useObjectsWrite } from '../../../../../lib/yx-objects';
import { useRecordButtons } from '../../../../../lib/yx-custom-buttons';

type Layouts = Record<'desk' | 'phone', { sections: LiveLayoutSection[]; rules?: LiveObjectRecords['layoutRules'] }>;
type Page = { canCreate: boolean; canRestore?: boolean; unlocked?: boolean; object: { key: string; label: string; pluralLabel: string }; fields: (LiveObjectField & { options?: { value: string; label: string }[] })[]; form: { sections: { fields: { key: string; required?: boolean; options?: { value: string; label: string }[] }[] }[] }; rows: LiveObjectRecord[]; total: number; layouts?: Layouts };
type View = NonNullable<LiveObjectRecords['views']>[number];
type One = { record: LiveObjectRecord; canDelete: boolean; related?: LiveObjectRecords['related']; activity?: LiveObjectRecords['activity']; history?: LiveObjectRecords['history'] };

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
  // Part 3 (PLT-26): the API searches titles and filters one field; a saved view sets both, the sort and the columns.
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<{ field: string; value: string } | null>(null);
  const [viewId, setViewId] = useState('all');
  const views = useObjects<View[]>(`${base}/views`);
  const chosen = views.data?.find((v) => v.id === viewId);
  const qs = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(filter ? { filterField: filter.field, filterValue: filter.value } : {}),
    ...(chosen?.query.sort ? { sort: chosen.query.sort, dir: chosen.query.dir ?? 'desc' } : {}),
  }).toString();
  const list = useObjects<Page>(`${base}${qs ? `?${qs}` : ''}`, true);
  const one = useObjects<One>(id ? `${base}/${encodeURIComponent(id)}` : null);
  // Answer 3332: the custom buttons this person sees on the open record.
  const customButtons = useRecordButtons('object_record', one.data ? id : null);
  const write = useObjectsWrite();
  const download = useObjectsDownload();
  const people = useQuery<{ rows: { id: string; name: string }[] }>({ queryKey: ['objects', 'people'], queryFn: () => apiFetch('/people/workforce', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const form = list.data?.form.sections.flatMap((s) => s.fields) ?? [];
  const fields = (list.data?.fields ?? []).map((f) => ({ ...f, required: form.find((x) => x.key === f.key)?.required, options: form.find((x) => x.key === f.key)?.options }));
  // Part 3: link, place and cost centre fields search the API, 20 a page (only records the viewer sees).
  const onPick = (field: string, q: string, page: number) => apiFetch(`/objects${base}/pick?field=${encodeURIComponent(field)}&q=${encodeURIComponent(q)}&page=${page}`, {}, accessToken ?? undefined) as Promise<{ options: { value: string; label: string }[]; more: boolean }>;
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
        },
        onPick,
        layout: list.data?.layouts?.[phone ? 'phone' : 'desk'].sections,
        layoutRules: list.data?.layouts?.[phone ? 'phone' : 'desk'].rules,
        phone: Boolean(phone),
        open: one.data ? { ...one.data.record, canDelete: one.data.canDelete } : null,
        ...(customButtons ? { customButtons } : {}),
        related: one.data?.related,
        activity: one.data?.activity,
        history: one.data?.history,
        onOpen: (rid) => router.push(href(key, rid)),
        onOpenLinked: (k, rid) => router.push(href(k, rid)),
        onCreate: (values) => write(base, 'POST', { values }),
        onUpdate: (rid, values, version) => write(`${base}/${encodeURIComponent(rid)}`, 'PUT', { values, version }),
        onDelete: (rid) => write(`${base}/${encodeURIComponent(rid)}/delete`, 'POST'),
        deleted: list.data?.canRestore ? { load: () => write(`${base}/deleted`, 'GET'), onRestore: (rid) => write(`${base}/${encodeURIComponent(rid)}/restore`, 'POST') } : undefined,
        onUpload: (file) => {
          const body = new FormData();
          body.append('file', file);
          return write<{ id: string; name: string }>(`/${encodeURIComponent(key)}/files`, 'POST', body);
        },
        onOpenFile: (rid, field) => download(`${base}/${encodeURIComponent(rid)}/files/${encodeURIComponent(field)}`, 'file'),
        onExport: () => download(`${base}/export${qs ? `?${qs}` : ''}`, `${key}.csv`),
        onSearch: setSearch,
        onFilter: setFilter,
        views: views.data,
        view: viewId,
        onView: (v) => {
          const q = views.data?.find((x) => x.id === v)?.query;
          setViewId(v);
          setSearch(q?.search ?? '');
          setFilter(q?.filterField ? { field: q.filterField, value: q.filterValue ?? '' } : null);
        },
        onSaveView: async (name, shared, columns) => {
          const v = await write<View>(`${base}/views`, 'POST', { name, shared, query: { ...(search ? { search } : {}), ...(filter ? { filterField: filter.field, filterValue: filter.value } : {}), columns } });
          setViewId(v.id);
          return v;
        },
        onImport: (file, dryRun) => {
          const body = new FormData();
          body.append('file', file);
          return write<RecordImportResult>(`${base}/import?dryRun=${dryRun}`, 'POST', body);
        },
      }}
    />
  );
}
