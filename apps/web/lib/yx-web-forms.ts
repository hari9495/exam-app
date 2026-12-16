import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicWebForm, PublicWebFormSend } from '@yukthix/ui/frame';
import { API_BASE, apiFetch } from './api-client';
import { useAuth } from './auth-context';
import { fileToBase64 } from './yx-careers';

// Answer 3332 (2): web forms. Set-up and review need the settings key (the API checks it again); the public form is
// fetched without a session (credentials omitted) and gets only the form's own words.
export function useWebForms<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['web-forms', path], queryFn: () => apiFetch(`/web-forms${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path !== null), retry: false });
}

export function useWebFormsWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/web-forms${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: ['web-forms'] });
    return out;
  };
}

export type PublicFormLoad = { state: 'ready'; form: PublicWebForm & { renderToken: string } } | { state: 'closed' | 'not-found' | 'error'; form: null };

export async function loadPublicForm(org: string, token: string): Promise<PublicFormLoad> {
  try {
    const res = await fetch(`${API_BASE}/public/web-forms/${encodeURIComponent(org)}/${encodeURIComponent(token)}`, { cache: 'no-store', credentials: 'omit' });
    if (res.ok) return { state: 'ready', form: await res.json() };
    return { state: res.status === 410 ? 'closed' : res.status === 404 || res.status === 400 ? 'not-found' : 'error', form: null };
  } catch {
    return { state: 'error', form: null };
  }
}

/** Sends one entry; field errors come back for the form, anything else as a plain message. */
export async function sendPublicForm(org: string, token: string, renderToken: string, x: PublicWebFormSend): Promise<{ errors?: Record<string, string> }> {
  const files = await Promise.all(Object.entries(x.files).filter(([ref]) => Object.values(x.answers).includes(ref)).map(async ([ref, f]) => ({ ref, name: f.name, data: await fileToBase64(f) })));
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/public/web-forms/${encodeURIComponent(org)}/${encodeURIComponent(token)}`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: x.answers, consent: x.consent, renderToken, files, ...(x.website ? { website: x.website } : {}) }) });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }
  if (res.ok) return {};
  const data = (await res.json().catch(() => null)) as { message?: unknown; errors?: Record<string, string> } | null;
  if (res.status === 400 && data?.errors) return { errors: data.errors };
  if (res.status === 429) throw new Error(typeof data?.message === 'string' ? data.message : 'Too many tries in a short time. Wait a minute and try again.');
  if ([400, 404, 410].includes(res.status) && typeof data?.message === 'string') throw new Error(data.message);
  throw new Error('Something went wrong on our side. Try again in a minute.');
}
