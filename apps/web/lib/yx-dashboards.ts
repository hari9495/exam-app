'use client';

// Answer 3336 (ANL-01, ANL-03): analytics dashboards. Each widget is a governed-metric query run through /metrics/series
// as the viewer, so its figures are always cut to the viewer's own access.
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DashPeriod, DashSeries, DashWidgetQuery, MetricSeriesView } from '@yukthix/ui/frame';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';
import { todayIst } from './yx-org';

const back = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
};

/** A period as months "from" and "to": the last 6 or 12 complete months, or the Indian financial year so far. */
export function periodMonths(p: DashPeriod, today = todayIst()): { from: string; to: string } {
  const now = today.slice(0, 7);
  const last = back(now, 1);
  if (p === 'last_6') return { from: back(last, 5), to: last };
  if (p === 'last_12') return { from: back(last, 11), to: last };
  const [y, m] = now.split('-').map(Number) as [number, number];
  return { from: `${m >= 4 ? y : y - 1}-04`, to: now };
}

export interface DashFilters {
  entity: string | null;
  location: string | null;
  period: DashPeriod | null;
}

/** The /metrics/series query for a widget under the dashboard's filters. */
export function seriesQuery(w: DashWidgetQuery, f: DashFilters, today?: string) {
  const { from, to } = periodMonths(f.period ?? w.period, today);
  const where = f.entity ? `entity:${f.entity}` : f.location ? `location:${f.location}` : null;
  return new URLSearchParams({ metric: w.metric, by: w.by, from, to, compare: w.compare ? 'last_year' : 'none', ...(where ? { where } : {}) }).toString();
}

/** Starter dashboards: offered only when the person holds every metric on them (never sample figures). */
export const DASH_TEMPLATES: { id: string; label: string; widgets: DashWidgetQuery[] }[] = [
  {
    id: 'hr',
    label: 'HR',
    widgets: [
      { metric: 'workforce.headcount', by: 'department', period: 'last_12', compare: false, chart: 'number' },
      { metric: 'workforce.attrition_rate', by: 'department', period: 'last_12', compare: true, chart: 'trend' },
      { metric: 'workforce.exits', by: 'department', period: 'last_12', compare: false, chart: 'bar' },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll and finance',
    widgets: [
      { metric: 'pay.employer_cost', by: 'department', period: 'fy', compare: true, chart: 'trend' },
      { metric: 'pay.average_gross', by: 'department', period: 'fy', compare: false, chart: 'bar' },
      { metric: 'expense.approved_amount', by: 'department', period: 'fy', compare: false, chart: 'table' },
    ],
  },
  {
    id: 'manager',
    label: 'Manager',
    widgets: [
      { metric: 'time.absent_days', by: 'department', period: 'last_6', compare: false, chart: 'trend' },
      { metric: 'time.late_days', by: 'department', period: 'last_6', compare: false, chart: 'bar' },
      { metric: 'leave.days_taken', by: 'department', period: 'last_6', compare: true, chart: 'trend' },
    ],
  },
  {
    id: 'ld',
    label: 'L&D',
    widgets: [
      { metric: 'learning.enrolments', by: 'department', period: 'fy', compare: false, chart: 'number' },
      { metric: 'learning.completion_rate', by: 'department', period: 'fy', compare: true, chart: 'trend' },
      { metric: 'learning.completions', by: 'department', period: 'fy', compare: false, chart: 'bar' },
    ],
  },
  {
    id: 'helpdesk',
    label: 'Helpdesk lead',
    widgets: [
      { metric: 'desk.tickets_created', by: 'department', period: 'last_6', compare: false, chart: 'trend' },
      { metric: 'desk.solved_rate', by: 'department', period: 'last_6', compare: true, chart: 'trend' },
      { metric: 'desk.first_response_hours', by: 'department', period: 'last_6', compare: false, chart: 'bar' },
    ],
  },
  {
    id: 'performance',
    label: 'Performance',
    widgets: [
      { metric: 'perf.reviews_released', by: 'department', period: 'fy', compare: false, chart: 'number' },
      { metric: 'perf.average_score', by: 'department', period: 'fy', compare: false, chart: 'bar' },
    ],
  },
];

export const templatesFor = (held: ReadonlySet<string>) => DASH_TEMPLATES.filter((t) => t.widgets.every((w) => held.has(w.metric)));

/** One series per widget, run as the viewer; a 400 is the API's refusal of a split (shown with its reason). */
export function useWidgetSeries(widgets: (DashWidgetQuery & { locked?: boolean })[], f: DashFilters) {
  const { accessToken } = useAuth();
  const results = useQueries({
    queries: widgets.map((w) => {
      const q = seriesQuery(w, f);
      return { queryKey: ['metrics', 'series', q], queryFn: () => apiFetch(`/metrics/series?${q}`, {}, accessToken ?? undefined) as Promise<MetricSeriesView>, enabled: Boolean(accessToken) && !w.locked, retry: false };
    }),
  });
  return results.map((r) => ({ series: toSeries(r), onRetry: () => void r.refetch() }));
}

export function toSeries(r: { isError: boolean; error: unknown; data?: MetricSeriesView }): DashSeries {
  const err = r.error as (Error & { status?: number }) | null;
  if (r.isError) return err?.status === 400 ? { state: 'refused', data: null, message: err.message } : { state: 'error', data: null };
  return r.data ? { state: 'ready', data: r.data } : { state: 'loading', data: null };
}

export function useDashboardWrite() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return async <T>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<T> => {
    const out = (await apiFetch(`/analytics/dashboards${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, accessToken ?? undefined)) as T;
    await qc.invalidateQueries({ queryKey: ['analytics', 'dashboards'] });
    return out;
  };
}

export function useDashboards<T>(path: string, enabled = true) {
  const { accessToken } = useAuth();
  return useQuery<T>({ queryKey: ['analytics', 'dashboards', path], queryFn: () => apiFetch(`/analytics/dashboards${path}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken) && enabled, retry: false });
}
