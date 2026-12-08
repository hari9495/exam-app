import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ObjectDraft, ObjectFieldDraft } from '@yukthix/ui/frame';
import { apiFetch, apiFetchBlob } from './api-client';
import { useAuth } from './auth-context';
import { saveBlob } from './yx-pay';

// Item 103 part 1 (custom objects): definitions (/objects, System admins) and records (/objects/:key/records: who
// sees which record and each field's value are decided on the server).
/** `keep`: show the last answer while a new search or filter loads (the list keeps its search box). */
export function useObjects<T>(path: string | null, keep = false) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['objects', path], queryFn: () => apiFetch(`/objects${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path !== null), retry: false, ...(keep ? { placeholderData: keepPreviousData } : {}) });
}

export function useObjectsWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' | 'DELETE' | 'GET' = 'POST', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/objects${path}`, { method, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    // A read on demand (the layout preview) changes nothing, so nothing is fetched again.
    if (method !== 'GET') await qc.invalidateQueries({ queryKey: ['objects'] });
    return out;
  };
}

/** Part 2: a record's file or a list's CSV, saved in the browser (the API checks scope, field access and the scan). */
export function useObjectsDownload() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async (path: string, fallback: string) => {
    const { blob, filename } = await apiFetchBlob(`/objects${path}`, {}, accessToken ?? undefined);
    saveBlob(blob, filename ?? fallback);
    await qc.invalidateQueries({ queryKey: ['objects'] });
  };
}

/** The API's object (its draft in the forms engine's shape) as the builder's draft, and back. */
export interface ApiObject {
  key: string;
  label: string;
  pluralLabel: string;
  scopeModel: ObjectDraft['scopeModel'];
  personField: string | null;
  titleField: string | null;
  selfService: boolean;
  sendWebhooks?: boolean;
  status: ObjectDraft['status'];
  publishedVersion: number | null;
  version: number;
  draft: { sections?: { fields?: (ObjectFieldDraft & { options?: { value: string; label: string }[] })[] }[] };
  /** Part 5: a new scope model, person or title field waiting for Publish (shown in the draft). */
  pendingSettings?: Pick<ObjectDraft, 'scopeModel' | 'personField' | 'titleField'> | null;
  archivedFields?: ObjectDraft['archivedFields'];
  pendingPublish?: ObjectDraft['pendingPublish'];
  retentionMonths?: number;
  retentionFrom?: string | null;
  jobs?: ObjectDraft['jobs'];
}
export const toDraft = (o: ApiObject): ObjectDraft => ({
  key: o.key,
  label: o.label,
  pluralLabel: o.pluralLabel,
  scopeModel: o.pendingSettings?.scopeModel ?? o.scopeModel,
  personField: o.pendingSettings ? o.pendingSettings.personField : o.personField,
  titleField: o.pendingSettings ? o.pendingSettings.titleField : o.titleField,
  selfService: o.selfService,
  sendWebhooks: o.sendWebhooks,
  status: o.status,
  publishedVersion: o.publishedVersion,
  version: o.version,
  archivedFields: o.archivedFields,
  pendingPublish: o.pendingPublish,
  retentionMonths: o.retentionMonths,
  retentionFrom: o.retentionFrom,
  jobs: o.jobs,
  fields: (o.draft.sections ?? []).flatMap((s) => s.fields ?? []).map((f) => ({ ...f, dataClass: f.dataClass ?? 'internal' })),
});
export const toDefinition = (d: ObjectDraft) => ({
  sections: [{ id: 'main', columns: 1, fields: d.fields.map((f) => ({ key: f.key, type: f.type, label: f.label, ...(f.required ? { required: true } : {}), dataClass: f.dataClass, ...(f.statutory ? { statutory: true } : {}), ...(f.unique ? { unique: true } : {}), ...(f.indexed ? { indexed: true } : {}), ...(f.options?.length ? { options: f.options } : {}), ...(f.type === 'record' && f.relation ? { relation: f.relation } : {}) })) }],
  rules: [],
});
