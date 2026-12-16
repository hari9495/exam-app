import type { Meta, StoryObj } from '@storybook/react-vite';
import { MetricExplorerScreen } from '../analytics';
import { METRIC_SERIES, metricsLive } from '../metric-explorer-samples';

const meta: Meta<typeof MetricExplorerScreen> = { title: 'Screens/Analytics/ANL-04 · Metric explorer', component: MetricExplorerScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof MetricExplorerScreen>;

export const Breakdown: S = {};
export const Trend: S = { args: { view: 'trend' } };
export const Table: S = { args: { view: 'table' } };
export const Suppressed: S = { name: 'Small groups suppressed', args: { suppressed: true } };
export const Loading: S = { args: { loading: true } };

// T2-G 47 (answer 2747): live for headcount and attrition (months, the company's totals and the split).
const VIEW = {
  from: '2025-11',
  to: '2026-10',
  by: 'department' as const,
  minGroup: 5,
  months: ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'].map((month, i) => ({ month, headcount: 236 + i })),
  total: { avgHeadcount: 241.5, exits: 31, voluntary: 24, involuntary: 5, notRecorded: 2, rate: 12.8, voluntaryRate: 9.9 },
  groups: [
    { id: 'd1', name: 'Engineering', hidden: false as const, avgHeadcount: 64, exits: 9, voluntary: 8, involuntary: 1, notRecorded: 0, rate: 14.1, voluntaryRate: 12.5 },
    { id: 'd2', name: 'Operations', hidden: false as const, avgHeadcount: 88, exits: 14, voluntary: 10, involuntary: 3, notRecorded: 1, rate: 15.9, voluntaryRate: 11.4 },
    { id: 'd3', name: 'Quality', hidden: false as const, avgHeadcount: 26, exits: 3, voluntary: 2, involuntary: 1, notRecorded: 0, rate: 11.5, voluntaryRate: 7.7 },
    { id: 'd4', name: 'People', hidden: true as const },
  ],
};
const LIVE = { state: 'ready' as const, onRetry: () => {}, data: VIEW, by: 'department' as const, onBy: () => {}, periods: [{ value: '2025-11|2026-10', label: 'Last 12 months' }], period: '2025-11|2026-10', onPeriod: () => {}, onExport: () => new Promise<void>((r) => setTimeout(r, 400)) };
export const LiveAttrition: S = { name: 'Live · headcount and attrition (T2-G 47)', args: { live: LIVE } };
export const LiveAttritionLoading: S = { name: 'Live · headcount and attrition · loading', args: { live: { ...LIVE, state: 'loading', data: null } } };
export const LiveAttritionNoAccess: S = { name: 'Live · headcount and attrition · no access', args: { live: { ...LIVE, state: 'no-access', data: null } } };

// Report builder part 1: live for every governed metric (scope, field access and small groups applied by the API).
export const LiveMetrics: S = { name: 'Live · every metric (report builder part 1)', args: { metrics: metricsLive() } };
export const LiveMetricsTooFew: S = { name: 'Live · fewer than 5 people in the result', args: { metrics: metricsLive({ series: { state: 'ready', data: { ...METRIC_SERIES, total: { hidden: true }, groups: [], scope: { people: null, companyWide: false } } } }) } };
export const LiveMetricsRefused: S = { name: 'Live · a split refused by field access', args: { metrics: metricsLive({ by: 'gender', series: { state: 'refused', data: null, message: "You can't split by Gender: it is hidden or masked for some people in your scope." } }) } };
// Answer 3315 (2): the same period last year beside the figure and each group, with the change.
const WITH_LAST_YEAR = { ...METRIC_SERIES, findings: ['Sales is highest at 15.7 %; Operations is lowest at 4.1 %.', 'Down 0.8 points on the same period last year (13.6 %).'], lastYear: { hidden: false as const, size: 236, value: 13.6 }, groups: METRIC_SERIES.groups.map((g, i) => (g.hidden ? g : { ...g, lastYear: i === 0 ? null : (g.value ?? 0) + 1.2 })) };
export const LiveLastYear: S = { name: 'Live · beside the same period last year (3315 (2))', args: { metrics: metricsLive({ compare: true, series: { state: 'ready', data: WITH_LAST_YEAR } }) } };
export const LiveLastYearTable: S = { name: 'Live · last year in the table, one group not shown then', args: { metrics: metricsLive({ compare: true, series: { state: 'ready', data: WITH_LAST_YEAR } }) }, play: async ({ canvasElement }) => {
  const b = [...canvasElement.querySelectorAll('button')].find((x) => x.textContent === 'Table');
  b?.click();
} };
export const LiveLastYearHidden: S = { name: 'Live · last year under the minimum', args: { metrics: metricsLive({ compare: true, series: { state: 'ready', data: { ...METRIC_SERIES, lastYear: { hidden: true } } } }) } };
export const LiveLastYearDropped: S = { name: 'Live · last year left out to keep the view', args: { metrics: metricsLive({ compare: true, series: { state: 'ready', data: { ...METRIC_SERIES, compareNote: 'Last year not shown: groups too small to compare safely.' } } }) } };
