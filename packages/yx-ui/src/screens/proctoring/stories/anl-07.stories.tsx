import type { Meta, StoryObj } from '@storybook/react-vite';
import { MetricCatalogueScreen } from '../analytics';
import { CALC_WAITING, CATALOGUE, catalogueLive } from '../metric-catalogue-samples';

const meta: Meta<typeof MetricCatalogueScreen> = { title: 'Screens/Analytics/ANL-07 · Metric catalogue', component: MetricCatalogueScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof MetricCatalogueScreen>;

export const Definition: S = { name: 'Definition, owner, changelog' };
export const CalculatedMetric: S = { name: 'Calculated-metric builder', args: { builder: true } };
export const ReadOnly: S = { name: 'All users (read-only)', args: { persona: 'Employee', selected: 'workforce.headcount' } };
export const Live: S = { name: 'Live · catalogue and calculated metrics (report builder part 4)', args: { live: catalogueLive() } };
export const LiveWaiting: S = { name: 'Live · Confidential change waits for a second person', args: { live: catalogueLive({ catalogue: { ...CATALOGUE, metrics: [CALC_WAITING] } }) } };
