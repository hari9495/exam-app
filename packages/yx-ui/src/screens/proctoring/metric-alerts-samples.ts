import type { LiveMetricAlerts, MetricAlertRow } from './metric-alerts-live';

// Answers 3316 (1), 3317 (4): sample metric alerts for the stories and tests.
const noop = async () => undefined;
export const ALERT_ROWS: MetricAlertRow[] = [
  { id: 'a1', name: 'Attrition over 2 %', metric: 'workforce.attrition_rate', metricName: 'Attrition rate', period: 'last_1', operator: 'above', threshold: 2, checkDay: 'daily', checkHour: 8, onlyIfChanged: true, active: true, when: 'last month, checked every day at 08:00', nextCheckAt: '2026-12-17T02:30:00.000Z', subscribed: true, lastAlertedAt: '2026-12-01T02:30:00.000Z', subscribers: 4 },
  { id: 'a2', name: 'Headcount below plan for the southern region warehouses and depots', metric: 'workforce.headcount', metricName: 'Headcount', period: 'last_3', operator: 'below', threshold: 240, checkDay: 'mon', checkHour: 9, onlyIfChanged: false, active: false, when: 'the last three months, checked on Mondays at 09:00', nextCheckAt: '2026-12-21T03:30:00.000Z', subscribed: false, lastAlertedAt: null, subscribers: 0 },
];
export const metricAlertsLive = (over: Partial<LiveMetricAlerts> = {}): LiveMetricAlerts => ({
  state: 'ready',
  onRetry: () => undefined,
  enabled: true,
  canManage: true,
  metrics: [
    { key: 'workforce.headcount', name: 'Headcount', unit: 'people' },
    { key: 'workforce.attrition_rate', name: 'Attrition rate', unit: 'percent' },
  ],
  rules: ALERT_ROWS,
  people: [
    { id: 'u1', name: 'Divya Menon' },
    { id: 'u2', name: 'Arjun Rao' },
  ],
  settingsHref: '#settings',
  onSave: noop,
  onEnd: noop,
  onFollow: noop,
  ...over,
});
