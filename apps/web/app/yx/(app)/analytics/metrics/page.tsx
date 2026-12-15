'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MetricCatalogueScreen, type MetricCatalogueView, type MetricDraftInput, type MetricPreview } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { loadState } from '../../../../../lib/yx-org';

// Analytics › Metric catalogue (ANL-07, report builder part 4): every governed metric the person may open; people who
// manage metrics add calculated ones from the standard metrics. The API checks every formula, key and second person.
export default function YxMetricCataloguePage() {
  const { accessToken } = useAuth();
  const auth = accessToken ?? undefined;
  const qc = useQueryClient();
  const cat = useQuery<MetricCatalogueView & { me: string | null }>({ queryKey: ['metrics', 'definitions'], queryFn: () => apiFetch('/metrics/definitions', {}, auth), enabled: Boolean(accessToken), retry: false });
  // Each change reloads the catalogue, the explorer and the builder (their metric lists follow what is published).
  const send = async <T,>(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<T> => {
    const r = (await apiFetch(`/metrics/definitions${path}`, { method, body: JSON.stringify(body) }, auth)) as T;
    await qc.invalidateQueries({ queryKey: ['metrics'] });
    await qc.invalidateQueries({ queryKey: ['reports'] });
    return r;
  };
  const draft = (d: MetricDraftInput) => ({ name: d.name, formula: d.formula, unit: d.unit, description: d.description, sensitivity: d.sensitivity, ...(d.ownerUserId ? { ownerUserId: d.ownerUserId } : {}) });
  return (
    <MetricCatalogueScreen
      live={{
        state: loadState(cat),
        onRetry: () => void cat.refetch(),
        catalogue: cat.data ?? null,
        me: cat.data?.me ?? null,
        onPreview: async (d) => (await apiFetch('/metrics/definitions/preview', { method: 'POST', body: JSON.stringify(d) }, auth)) as MetricPreview,
        onCreate: (d) => send('', 'POST', draft(d)),
        onUpdate: (id, version, d) => send(`/${id}`, 'PATCH', { ...draft(d), version }),
        onPublish: (id, version, note) => send<{ status: 'published' | 'waiting' }>(`/${id}/publish`, 'POST', { version, note }),
        onApprove: (id, version) => send(`/${id}/approve`, 'POST', { version }),
        onReject: (id, version, reason) => send(`/${id}/reject`, 'POST', { version, reason }),
        onRetire: (id, version) => send(`/${id}/retire`, 'POST', { version }),
      }}
    />
  );
}
