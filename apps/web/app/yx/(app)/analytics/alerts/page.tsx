'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LiveMetricAlertsScreen, type LiveMetricAlerts, type MetricAlertInput } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';

type Data = Pick<LiveMetricAlerts, 'enabled' | 'canManage' | 'metrics' | 'rules' | 'people'>;

// Analytics › Metric alerts (answers 3316 (1), 3317 (4)): HR sets a level on a governed metric; people who see the
// metric follow it. The API checks every follower with their own access when the alert is due.
export default function YxMetricAlertsPage() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  const data = useQuery<Data>({ queryKey: ['analytics', 'alerts'], queryFn: () => apiFetch('/analytics/alerts', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const call = async (path: string, method: 'POST' | 'PUT' | 'DELETE', body?: object) => {
    await apiFetch(`/analytics/alerts${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }, accessToken ?? undefined);
    await qc.invalidateQueries({ queryKey: ['analytics', 'alerts'] });
  };
  return (
    <LiveMetricAlertsScreen
      live={{
        state: data.isError ? 'error' : data.data ? 'ready' : 'loading',
        onRetry: () => void data.refetch(),
        enabled: data.data?.enabled ?? false,
        canManage: data.data?.canManage ?? false,
        metrics: data.data?.metrics ?? [],
        rules: data.data?.rules ?? [],
        people: data.data?.people ?? [],
        settingsHref: '/yx/settings/people/directory-and-privacy',
        onSave: (input: MetricAlertInput, id?: string) => (id ? call(`/${encodeURIComponent(id)}`, 'PUT', input) : call('', 'POST', input)),
        onEnd: (id) => call(`/${encodeURIComponent(id)}`, 'DELETE'),
        onFollow: (id, follow) => call(`/${encodeURIComponent(id)}/subscription`, follow ? 'POST' : 'DELETE'),
      }}
    />
  );
}
