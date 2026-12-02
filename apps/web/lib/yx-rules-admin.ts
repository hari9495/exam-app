import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

// Platform tools group 3 (Settings 1.8 Policies, rules & automations): the company-wide rules API (/rules/*,
// org.settings.manage; every call is checked again on the server).
export function useRules<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['rules', path], queryFn: () => apiFetch(`/rules${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path), retry: false });
}

export function useRulesWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' | 'DELETE' = 'POST', body?: unknown, refresh = true): Promise<T> => {
    const out = (await apiFetch(`/rules${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    if (refresh) await qc.invalidateQueries({ queryKey: ['rules'] });
    return out;
  };
}

/** The page's load state from a query (403: the person lacks the key; 404: not found). */
export function rulesState(q: { isError: boolean; error: unknown; data: unknown }): 'ready' | 'loading' | 'error' | 'no-access' | 'not-found' {
  if (q.isError) {
    const status = (q.error as { status?: number } | null)?.status;
    return status === 403 ? 'no-access' : status === 404 ? 'not-found' : 'error';
  }
  return q.data ? 'ready' : 'loading';
}
