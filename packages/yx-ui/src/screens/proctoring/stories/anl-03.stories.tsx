import type { Meta, StoryObj } from '@storybook/react-vite';
import { DashboardBuilderScreen } from '../analytics';
import { builderLive, dashWidget } from '../dashboards-samples';
import { METRIC_CATALOGUE, METRIC_SERIES } from '../metric-explorer-samples';

const meta: Meta<typeof DashboardBuilderScreen> = { title: 'Screens/Analytics/ANL-03 · Dashboard builder', component: DashboardBuilderScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof DashboardBuilderScreen>;

export const PickMetric: S = { name: 'Widget wizard 1: metric', args: { step: 'metric' } };
export const LockedMetric: S = { name: 'Widget wizard 1: salary metrics locked', args: { step: 'metric', noSalaryAccess: true } };
export const PickDimension: S = { name: 'Widget wizard 2: dimension', args: { step: 'dimension' } };
export const PickPeriod: S = { name: 'Widget wizard 3: period', args: { step: 'period' } };
export const PickChart: S = { name: 'Widget wizard 4: chart' };
export const Grid: S = { name: 'Editing grid', args: { wizard: false } };
export const Share: S = { name: 'Share dialog', args: { wizard: false, share: true } };
// Answers 3315 (2) and 3316 (2): a tile beside the same period last year, and bars with their written findings.
const FOUND = { ...METRIC_SERIES, findings: ['Sales is highest at 15.7 %; Operations is lowest at 4.1 %.'] };
export const LiveLastYearAndFindings: S = {
  name: 'Live · last year on a tile, findings under bars (3315 (2), 3316 (2))',
  args: {
    live: builderLive({
      widgets: [
        dashWidget({ series: { state: 'ready', data: FOUND } }),
        dashWidget({ id: 'w2', metric: 'workforce.headcount', chart: 'number', compare: true, series: { state: 'ready', data: { ...METRIC_SERIES, metric: METRIC_CATALOGUE.metrics[0]!, total: { hidden: false, size: 241.5, value: 248 }, lastYear: { hidden: false, size: 236, value: 236 } } } }),
      ],
    }),
  },
};
