import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

// API glue for DSAR part 1 (Settings › Data requests): the officer's list and record under /privacy/data-requests.

export function usePrivacy<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({
    queryKey: ['yx', 'privacy', path],
    queryFn: () => apiFetch(`/privacy${path}`, {}, accessToken ?? undefined),
    enabled: Boolean(accessToken) && path !== null,
    retry: false,
  });
}

/** Calls the privacy API and refreshes every privacy query (and Me › Privacy's own requests). */
export function usePrivacyWrite() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return async <T = unknown>(path: string, body?: unknown): Promise<T> => {
    const result = await apiFetch(`/privacy${path}`, { method: 'POST', body: JSON.stringify(body ?? {}) }, accessToken ?? undefined);
    await queryClient.invalidateQueries({ queryKey: ['yx', 'privacy'] });
    void queryClient.invalidateQueries({ queryKey: ['yx', 'people'] });
    return result as T;
  };
}
