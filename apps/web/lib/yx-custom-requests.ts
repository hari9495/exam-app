import { useQuery } from '@tanstack/react-query';
import { apiFetch, apiFetchBlob } from './api-client';
import { useAuth } from './auth-context';

// Platform tools group 1 part 2: raising and reading the company's own request types (/custom-requests; every call is
// checked again on the server: who may raise a type for whom, and who reads which answers).
export interface CustomRequestTypeOption {
  id: string;
  name: string;
  description: string | null;
  version: number;
  mobile: boolean;
  forSelf: boolean;
  forOthers: boolean;
}

export function useCustomRequestTypes(enabled = true) {
  const { accessToken } = useAuth();
  return useQuery<{ types: CustomRequestTypeOption[] }>({ queryKey: ['custom-requests', 'types'], queryFn: () => apiFetch('/custom-requests/types', {}, accessToken ?? undefined), enabled: Boolean(accessToken && enabled), retry: false, staleTime: 60_000 });
}

export function useCustomRequest<T>(path: string | null) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['custom-requests', path], queryFn: () => apiFetch(`/custom-requests${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && path), retry: false });
}

/** Calls for the request sheet: pickers, uploads (the upload pipeline) and sending. */
export function useCustomRequestCalls() {
  const { accessToken } = useAuth();
  const token = accessToken ?? undefined;
  return {
    pick: (kind: string, q: string) =>
      apiFetch(kind === 'on-behalf' ? `/custom-requests/on-behalf?q=${encodeURIComponent(q)}` : `/custom-requests/pick?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(q)}`, {}, token) as Promise<{ id: string; label: string; detail: string | null }[]>,
    upload: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiFetch('/custom-requests/files', { method: 'POST', body }, token) as Promise<{ id: string; name: string }>;
    },
    submit: (input: { typeId: string; version: number; answers: Record<string, unknown>; personId: string | null }) => apiFetch('/custom-requests', { method: 'POST', body: JSON.stringify(input) }, token),
    openFile: async (id: string, fileId: string) => {
      const { blob, filename } = await apiFetchBlob(`/custom-requests/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`, {}, token);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename ?? 'file';
      a.click();
      URL.revokeObjectURL(a.href);
    },
  };
}
