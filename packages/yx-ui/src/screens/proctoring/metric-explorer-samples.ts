import type { LiveMetrics, MetricCatalogue, MetricSeriesView } from './metric-explorer-live';

// Report builder part 1: sample data for the live Metric explorer (stories and tests).
export const METRIC_CATALOGUE: MetricCatalogue = {
  minGroup: 5,
  metrics: [
    { key: 'workforce.headcount', name: 'Headcount', domain: 'Workforce', definition: 'People employed on the last day of each month; over a period, the average of those month-end counts.', formula: 'average(people employed on each month-end day)', unit: 'people', version: 1, sensitivity: 'Internal', owner: 'YukthiX' },
    { key: 'workforce.attrition_rate', name: 'Attrition rate', domain: 'Workforce', definition: 'Exits in the period as a share of the average month-end headcount.', formula: 'exits ÷ average month-end headcount × 100', unit: 'percent', version: 1, sensitivity: 'Internal', owner: 'YukthiX' },
    { key: 'time.absent_days', name: 'Absent days', domain: 'Time', definition: 'Working days marked absent in the period.', formula: 'count(attendance days marked absent)', unit: 'days', version: 1, sensitivity: 'Internal', owner: 'YukthiX' },
  ],
  dims: [
    { key: 'department', label: 'Department', governed: false },
    { key: 'location', label: 'Location', governed: false },
    { key: 'gender', label: 'Gender', governed: true },
  ],
};

export const METRIC_SERIES: MetricSeriesView = {
  metric: METRIC_CATALOGUE.metrics[1]!,
  from: '2026-01',
  to: '2026-03',
  by: 'department',
  minGroup: 5,
  scope: { people: 241.5, companyWide: true },
  total: { hidden: false, size: 241.5, value: 12.8 },
  months: [
    { month: '2026-01', value: 4.1, hidden: false },
    { month: '2026-02', value: 4.6, hidden: false },
    { month: '2026-03', value: 4.1, hidden: false },
  ],
  compare: [
    { month: '2025-01', value: 4.4, hidden: false },
    { month: '2025-02', value: 4.9, hidden: false },
    { month: '2025-03', value: 4.3, hidden: false },
  ],
  groups: [
    { id: 'd1', name: 'Engineering', hidden: false, size: 64, value: 14.1 },
    { id: 'd2', name: 'Operations', hidden: false, size: 88, value: 15.9 },
    { id: 'd3', name: 'Quality', hidden: true },
    { id: 'd4', name: 'People', hidden: true },
  ],
};

export const metricsLive = (over: Partial<LiveMetrics> = {}): LiveMetrics => ({
  state: 'ready',
  onRetry: () => {},
  catalogue: METRIC_CATALOGUE,
  metric: 'workforce.attrition_rate',
  onMetric: () => {},
  by: 'department',
  onBy: () => {},
  periods: [{ value: '2026-01|2026-03', label: 'January to March 2026' }],
  period: '2026-01|2026-03',
  onPeriod: () => {},
  compare: true,
  onCompare: () => {},
  series: { state: 'ready', data: METRIC_SERIES },
  onRetrySeries: () => {},
  ...over,
});
