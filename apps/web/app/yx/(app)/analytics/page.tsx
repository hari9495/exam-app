'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { AnalyticsHomeScreen, type DashCard, type LiveReportRow, type MetricCatalogue } from '@yukthix/ui/frame';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@yukthix/ui';
import { apiFetch } from '../../../../lib/api-client';
import { useAuth } from '../../../../lib/auth-context';
import { useLibrary } from '../../../../lib/yx-library';
import { loadState } from '../../../../lib/yx-org';
import { templatesFor, useDashboardWrite, useDashboards } from '../../../../lib/yx-dashboards';

// Analytics › Dashboards (ANL-01, answer 3336): my dashboards, those shared with me, starter templates made only from
// metrics I hold, and the report library's questions. Every figure opens with the viewer's own access.
export default function YxAnalyticsHomePage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const list = useDashboards<{ mine: DashCard[]; shared: DashCard[] }>('');
  const cat = useQuery<MetricCatalogue>({ queryKey: ['metrics', 'catalogue'], queryFn: () => apiFetch('/metrics', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const reports = useLibrary<LiveReportRow[]>('/reports');
  const write = useDashboardWrite();
  const { toast } = useToast();
  const held = useMemo(() => new Set((cat.data?.metrics ?? []).map((m) => m.key)), [cat.data]);
  const templates = templatesFor(held);
  const questions = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of reports.data ?? []) n.set(r.question, (n.get(r.question) ?? 0) + 1);
    return [...n].map(([question, count]) => ({ question, reports: count }));
  }, [reports.data]);
  return (
    <AnalyticsHomeScreen
      live={{
        state: loadState(list, cat),
        onRetry: () => void Promise.all([list.refetch(), cat.refetch()]),
        mine: list.data?.mine ?? [],
        shared: list.data?.shared ?? [],
        templates: templates.map((t) => ({ id: t.id, label: t.label, widgets: t.widgets.length })),
        questions,
        onOpen: (id) => router.push(`/yx/analytics/dashboards/${id}`),
        onNew: () => router.push('/yx/analytics/dashboards/new'),
        onTemplate: async (id, how) => {
          if (how === 'open') return router.push(`/yx/analytics/dashboards/new?template=${id}`);
          const t = templates.find((x) => x.id === id)!;
          try {
            const made = await write<{ id: string }>('', 'POST', { name: `${t.label} dashboard`, widgets: t.widgets.map((w, i) => ({ ...w, id: `w${i + 1}` })) });
            toast({ tone: 'success', title: `${t.label} dashboard saved as your own.` });
            router.push(`/yx/analytics/dashboards/${made.id}`);
          } catch (e) {
            toast({ tone: 'error', title: (e as Error).message || 'The template could not be cloned.' });
          }
        },
        onExplorer: () => router.push('/yx/analytics/explorer'),
        onAsk: () => router.push('/yx/analytics/ask'),
        onQuestion: () => router.push('/yx/analytics/reports'),
      }}
    />
  );
}
