'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { PackagesScreen, type LivePackage, type LivePackages } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../../lib/api-client';
import { useAuth } from '../../../../../../lib/auth-context';
import { decodeJwtPayload } from '../../../../../../lib/jwt';
import { rulesState } from '../../../../../../lib/yx-rules-admin';
import { saveBlob } from '../../../../../../lib/yx-pay';
import { useObjects } from '../../../../../../lib/yx-objects';

type Row = Omit<LivePackages['rows'][number], 'created'> & { created: string };
type One = Omit<LivePackage, 'created'> & { created: string };

// Item 103 part 6 (PLT-25): packages of object definitions (never records); a second System Admin promotes one.
export default function YxObjectPackagesPage() {
  const router = useRouter();
  const id = useSearchParams()?.get('id') ?? null;
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  const me = accessToken ? ((decodeJwtPayload(accessToken)?.sub as string | undefined) ?? null) : null;
  const call = <T,>(path: string, method = 'GET', body?: unknown) => apiFetch(`/object-packages${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined) as Promise<T>;
  const list = useQuery<Row[]>({ queryKey: ['object-packages'], queryFn: () => call<Row[]>(''), enabled: Boolean(accessToken), retry: false });
  const one = useQuery<One>({ queryKey: ['object-packages', id], queryFn: () => call<One>(`/${encodeURIComponent(id!)}`), enabled: Boolean(accessToken && id), retry: false });
  const objects = useObjects<{ key: string; label: string; status: string }[]>('');
  const act = async (path: string, body?: unknown) => {
    const out = await call(path, 'POST', body);
    await qc.invalidateQueries({ queryKey: ['object-packages'] });
    await qc.invalidateQueries({ queryKey: ['objects'] });
    return out;
  };
  const state = rulesState(list);
  return (
    <PackagesScreen
      rows={[]}
      live={{
        state: state === 'not-found' ? 'error' : state,
        onRetry: () => void list.refetch(),
        rows: (list.data ?? []).map((r) => ({ ...r, created: new Date(r.created) })),
        me,
        open: one.data ? { ...one.data, created: new Date(one.data.created) } : null,
        onOpen: (pid) => router.push(pid ? `/yx/settings/objects/packages?id=${encodeURIComponent(pid)}` : '/yx/settings/objects/packages'),
        objects: (objects.data ?? []).filter((o) => o.status !== 'retired').map((o) => ({ key: o.key, label: o.label })),
        onExport: async (input) => {
          const bundle = await call<unknown>('/export', 'POST', input);
          saveBlob(new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }), `${input.name.replace(/[^A-Za-z0-9._-]+/g, '-')}-${input.version}.json`);
        },
        onAdd: async (file) => {
          let bundle: unknown;
          try {
            bundle = JSON.parse(await file.text());
          } catch {
            throw new Error('This file is not a package (it is not JSON).');
          }
          const out = await act('', { bundle });
          const pid = (out as { id?: string }).id;
          if (pid) router.push(`/yx/settings/objects/packages?id=${encodeURIComponent(pid)}`);
          return out;
        },
        onRequest: (pid) => act(`/${encodeURIComponent(pid)}/request`),
        onPromote: (pid) => act(`/${encodeURIComponent(pid)}/promote`),
        onDecline: (pid) => act(`/${encodeURIComponent(pid)}/decline`),
      }}
    />
  );
}
