import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

// Workflow runner part 1 (Settings › Workflows): the company's multi-step workflows (/workflows, org.settings.manage
// for the whole company; every call is checked again on the server).
export function useWorkflows<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['workflows', path], queryFn: () => apiFetch(`/workflows${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path !== null), retry: false });
}

export function useWorkflowsWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' = 'POST', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/workflows${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: ['workflows'] });
    return out;
  };
}
