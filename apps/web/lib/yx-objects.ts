import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ObjectDraft, ObjectFieldDraft } from '@yukthix/ui/frame';
import { apiFetch, apiFetchBlob } from './api-client';
import { useAuth } from './auth-context';
import { saveBlob } from './yx-pay';

// Item 103 part 1 (custom objects): definitions (/objects, System admins) and records (/objects/:key/records: who
// sees which record and each field's value are decided on the server).
export function useObjects<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['objects', path], queryFn: () => apiFetch(`/objects${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path !== null), retry: false });
}

export function useObjectsWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' = 'POST', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/objects${path}`, { method, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: ['objects'] });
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
  status: ObjectDraft['status'];
  publishedVersion: number | null;
  version: number;
  draft: { sections?: { fields?: (ObjectFieldDraft & { options?: { value: string; label: string }[] })[] }[] };
}
export const toDraft = (o: ApiObject): ObjectDraft => ({
  key: o.key,
  label: o.label,
  pluralLabel: o.pluralLabel,
  scopeModel: o.scopeModel,
  personField: o.personField,
  titleField: o.titleField,
  selfService: o.selfService,
  status: o.status,
  publishedVersion: o.publishedVersion,
  version: o.version,
  fields: (o.draft.sections ?? []).flatMap((s) => s.fields ?? []).map((f) => ({ ...f, dataClass: f.dataClass ?? 'internal' })),
});
export const toDefinition = (d: ObjectDraft) => ({
  sections: [{ id: 'main', columns: 1, fields: d.fields.map((f) => ({ key: f.key, type: f.type, label: f.label, ...(f.required ? { required: true } : {}), dataClass: f.dataClass, ...(f.statutory ? { statutory: true } : {}), ...(f.unique ? { unique: true } : {}), ...(f.indexed ? { indexed: true } : {}), ...(f.options?.length ? { options: f.options } : {}), ...(f.type === 'record' && f.relation ? { relation: f.relation } : {}) })) }],
  rules: [],
});
