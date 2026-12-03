import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

// Platform tools group 1 (Settings › Request types, PLT-24): the company's own request types (/request-types,
// org.settings.manage; every call is checked again on the server).
export function useRequestTypes<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['request-types', path], queryFn: () => apiFetch(`/request-types${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path !== null), retry: false });
}

export function useRequestTypesWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' = 'POST', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/request-types${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: ['request-types'] });
    return out;
  };
}
