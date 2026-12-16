'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiFetchBlob } from './api-client';
import { useAuth } from './auth-context';
import { saveBlob } from './yx-pay';

// Learning (the core): reads under /learning, writes that refresh every Learning read, and files (certificates,
// the audit export, a course's PDFs and videos).

export function useLearning<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['learning', path], queryFn: () => apiFetch(`/learning${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path), retry: false });
}

export function useLearningWrite() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return async <T = unknown>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> => {
    const result = await apiFetch(`/learning${path}`, { method, ...(body === undefined ? {} : body instanceof FormData ? { body } : { body: JSON.stringify(body) }) }, accessToken ?? undefined);
    await queryClient.invalidateQueries({ queryKey: ['learning'] });
    return result as T;
  };
}

/** Answer 3310 (4): the Save toggle's state and action for one kind (help article, policy, course). */
export function useSaved(kind: 'article' | 'policy' | 'course') {
  const saved = useLearning<{ kind: string; id: string }[]>('/saved');
  const write = useLearningWrite();
  const ids = new Set((saved.data ?? []).filter((i) => i.kind === kind).map((i) => i.id));
  return { isSaved: (id: string) => ids.has(id), onSave: (id: string, on: boolean) => write('PUT', '/saved', { kind, refId: id, saved: on }) };
}

/** Answer 3310 (1): outside links to one published article or policy, for the people who write them (null: off or no item). */
export function useOutsideShare(kind: 'article' | 'policy', refId: string | null, canShare: boolean) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const tok = accessToken ?? undefined;
  const settings = useQuery<{ on: boolean; maxDays: number }>({ queryKey: ['outside-shares', 'settings'], queryFn: () => apiFetch('/desk/outside-shares/settings', {}, tok), enabled: Boolean(accessToken && canShare), retry: false });
  const on = Boolean(refId && settings.data?.on);
  type Link = { id: string; gate: 'password' | 'email'; email: string | null; expiresAt: string; opens: number; lastOpenedAt: string | null; createdAt: string; mine: boolean };
  const links = useQuery<Link[]>({ queryKey: ['outside-shares', kind, refId], queryFn: () => apiFetch(`/desk/outside-shares?kind=${kind}&refId=${encodeURIComponent(refId!)}`, {}, tok), enabled: Boolean(accessToken && on), retry: false });
  if (!on || !settings.data) return null;
  const again = () => queryClient.invalidateQueries({ queryKey: ['outside-shares', kind, refId] });
  return {
    maxDays: settings.data.maxDays,
    links: links.data ?? null,
    onCreate: async (input: { days: 1 | 7 | 30; password?: string; email?: string }) => {
      const made = (await apiFetch('/desk/outside-shares', { method: 'POST', body: JSON.stringify({ kind, refId, ...input }) }, tok)) as { path: string; expiresAt: string };
      await again();
      return { url: `${window.location.origin}${made.path}`, expiresAt: made.expiresAt };
    },
    onStop: async (id: string) => {
      await apiFetch(`/desk/outside-shares/${encodeURIComponent(id)}/stop`, { method: 'POST' }, tok);
      await again();
    },
  };
}

/** Answer 3310 (8): the company's shared tags (names, with how many items each tags). */
export function useCompanyTags(enabled = true) {
  const { accessToken } = useAuth();
  return useQuery<{ id: string; name: string; items: number }[]>({ queryKey: ['tags'], queryFn: () => apiFetch('/content-tags', {}, accessToken ?? undefined), enabled: Boolean(accessToken && enabled), retry: false });
}

/** Answer 3310 (8): one item's tags as the kit's tags editor takes them (null while loading or with no item). */
export function useItemTags(kind: 'article' | 'course' | 'policy' | 'document', refId: string | null, canEdit: boolean) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const all = useCompanyTags(Boolean(refId) && canEdit);
  const mine = useQuery<string[]>({ queryKey: ['tags', kind, refId], queryFn: () => apiFetch(`/content-tags/of?kind=${kind}&refId=${encodeURIComponent(refId!)}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && refId), retry: false });
  if (!refId || !mine.data) return null;
  return {
    value: mine.data,
    suggestions: (all.data ?? []).map((t) => t.name),
    ...(canEdit
      ? {
          onSave: async (names: string[]) => {
            await apiFetch('/content-tags/of', { method: 'PUT', body: JSON.stringify({ kind, refId, names }) }, accessToken ?? undefined);
            await queryClient.invalidateQueries({ queryKey: ['tags'] });
          },
        }
      : {}),
  };
}

export function useLearningFiles() {
  const { accessToken } = useAuth();
  const fetchBlob = (path: string) => apiFetchBlob(`/learning${path}`, {}, accessToken ?? undefined);
  return {
    /** Saves the file under its own name. */
    download: async (path: string, fallback: string) => {
      const { blob, filename } = await fetchBlob(path);
      saveBlob(blob, filename ?? fallback);
    },
    /** Opens a course file (PDF or video) in a new tab; the API serves it sandboxed. */
    open: async (path: string) => {
      const tab = window.open('', '_blank');
      const { blob } = await fetchBlob(path);
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  };
}

/** 3306 (5): a skill level as JSON, or as a form when a file goes with it (the evidence for a higher level). */
export function skillBody(fields: Record<string, string | number>, file?: File | null): Record<string, string | number> | FormData {
  if (!file) return fields;
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  form.append('file', file);
  return form;
}
