import type { LiveAskAnalytics } from './ask-analytics-live';
import type { LiveAnalyticsHome, LiveDashboardBuilder, LiveDashWidget } from './dashboards-live';
import { METRIC_CATALOGUE, METRIC_SERIES } from './metric-explorer-samples';

// Answer 3336: sample data for the live Analytics home, Dashboard builder and Ask (stories and tests).
const noop = () => {};
export const homeLive = (over: Partial<LiveAnalyticsHome> = {}): LiveAnalyticsHome => ({
  state: 'ready',
  onRetry: noop,
  mine: [{ id: 'd1', name: 'Hosur plant weekly', widgets: 3, sharedWith: 0, owner: 'You', home: false, updatedAt: '2026-09-26T05:00:00Z' }],
  shared: [{ id: 'd2', name: 'Leadership monthly', widgets: 4, sharedWith: 2, owner: 'Lakshmi Venkatesan', home: true, updatedAt: '2026-09-20T05:00:00Z' }],
  templates: [{ id: 'hr', label: 'HR', widgets: 3 }],
  questions: [{ question: 'Who is leaving?', reports: 2 }],
  onOpen: noop,
  onNew: noop,
  onTemplate: noop,
  onExplorer: noop,
  onAsk: noop,
  onQuestion: noop,
  ...over,
});

export const dashWidget = (over: Partial<LiveDashWidget> = {}): LiveDashWidget => ({
  id: 'w1',
  metric: 'workforce.attrition_rate',
  by: 'department',
  period: 'last_6',
  compare: false,
  chart: 'bar',
  locked: false,
  series: { state: 'ready', data: METRIC_SERIES },
  onRetry: noop,
  drillHref: '/yx/analytics/explorer?metric=workforce.attrition_rate',
  ...over,
});

export const builderLive = (over: Partial<LiveDashboardBuilder> = {}): LiveDashboardBuilder => ({
  state: 'ready',
  onRetry: noop,
  name: 'Hosur plant weekly',
  description: 'Your dashboard · editing',
  editable: true,
  unsaved: false,
  dirty: false,
  saving: false,
  catalogue: METRIC_CATALOGUE,
  widgets: [dashWidget(), dashWidget({ id: 'w2', metric: 'workforce.headcount', chart: 'number', series: { state: 'ready', data: { ...METRIC_SERIES, metric: METRIC_CATALOGUE.metrics[0]!, total: { hidden: false, size: 241.5, value: 248 } } } })],
  onArrange: noop,
  onAdd: noop,
  preview: null,
  onDraft: noop,
  wizardOpen: false,
  onWizard: noop,
  filters: { entity: null, location: null, period: null },
  entities: [{ value: 'e1', label: 'Kaveri Foods' }],
  locations: [{ value: 'l1', label: 'Hosur plant' }],
  onFilters: noop,
  onSave: noop,
  share: { current: [], homeRoleIds: [], options: [{ value: 'r:pm', label: 'Plant managers' }, { value: 'u:k1', label: 'Karthik Subramanian' }], onSearch: noop, onSave: noop },
  ...over,
});

export const askLive = (over: Partial<LiveAskAnalytics> = {}): LiveAskAnalytics => ({
  state: 'ready',
  onRetry: noop,
  turns: [{ id: 't1', question: 'What was attrition in Q1?', answer: { kind: 'answer', byLabel: 'Department', series: METRIC_SERIES } }],
  onAsk: noop,
  metricHref: (k) => `/yx/analytics/explorer?metric=${k}`,
  ...over,
});
