'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { MetricExplorerScreen, type MetricCatalogue, type MetricSeriesView } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { loadState, todayIst } from '../../../../../lib/yx-org';
import { attritionPeriods } from '../../../../../lib/yx-attrition';

// Analytics › Metric explorer (ANL-04, report builder part 1): every governed metric the person may open, split by an
// allowed dimension. The API cuts each figure to the person's scope, applies field access and hides small groups.
export default function YxMetricExplorerPage() {
  const { accessToken } = useAuth();
  const periods = useMemo(() => attritionPeriods(todayIst()), []);
  const [period, setPeriod] = useState(periods[0]!.value);
  // A dashboard widget's "Open in the explorer" names its metric (answer 3336).
  const [chosen, setMetric] = useState<string | null>(useSearchParams().get('metric'));
  const [by, setBy] = useState('department');
  // Answer 3315 (2): the same period last year is shown beside the figures unless the person turns it off.
  const [compare, setCompare] = useState(true);
  const cat = useQuery<MetricCatalogue>({ queryKey: ['metrics', 'catalogue'], queryFn: () => apiFetch('/metrics', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const metric = chosen ?? cat.data?.metrics[0]?.key ?? null;
  const [from, to] = period.split('|') as [string, string];
  const q = new URLSearchParams({ metric: metric ?? '', from, to, by, compare: compare ? 'last_year' : 'none' }).toString();
  const series = useQuery<MetricSeriesView>({ queryKey: ['metrics', 'series', q], queryFn: () => apiFetch(`/metrics/series?${q}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && metric), retry: false });
  const err = series.error as (Error & { status?: number }) | null;
  return (
    <MetricExplorerScreen
      metrics={{
        state: loadState(cat),
        onRetry: () => void cat.refetch(),
        catalogue: cat.data ?? null,
        metric,
        // Answer 3317: a split only some figures have falls back to department when the metric changes.
        onMetric: (k) => {
          setMetric(k);
          const d = cat.data?.dims.find((x) => x.key === by);
          if (d?.metrics && !d.metrics.includes(k)) setBy('department');
        },
        by,
        onBy: setBy,
        periods,
        period,
        onPeriod: setPeriod,
        compare,
        onCompare: setCompare,
        // A split the person may not use (field access) is refused with its reason: shown as such, not as an error.
        series: series.isError ? (err?.status === 400 ? { state: 'refused', data: null, message: err.message } : { state: 'error', data: null }) : series.data ? { state: 'ready', data: series.data } : { state: 'loading', data: null },
        onRetrySeries: () => void series.refetch(),
      }}
    />
  );
}
