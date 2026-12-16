import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { RecordButton } from '@yukthix/ui/frame';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

// Answer 3332: custom buttons. The admin list (org.settings.manage) and the buttons on one record page (the API keeps
// only the caller's roles' buttons, on a record they can open, and checks every press again).
export function useCustomButtons<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['custom-buttons', path], queryFn: () => apiFetch(`/custom-buttons${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path !== null), retry: false });
}

export function useCustomButtonsWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T = unknown>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/custom-buttons${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: ['custom-buttons'] });
    return out;
  };
}

/** The bar's props for one record, or undefined while loading or when there are none. */
export function useRecordButtons(recordType: 'person' | 'desk.ticket' | 'object_record', recordId: string | null) {
  const q = useCustomButtons<{ buttons: RecordButton[] }>(recordId ? `/for-record?recordType=${encodeURIComponent(recordType)}&recordId=${encodeURIComponent(recordId)}` : null);
  const write = useCustomButtonsWrite();
  const buttons = q.data?.buttons ?? [];
  return buttons.length ? { buttons, onPress: (id: string) => write(`/${encodeURIComponent(id)}/press`, 'POST', { recordId }) } : undefined;
}
