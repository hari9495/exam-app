import type { Meta, StoryObj } from '@storybook/react-vite';
import { LiveMetricAlertsScreen } from '../metric-alerts-live';
import { metricAlertsLive } from '../metric-alerts-samples';

// Answers 3316 (1) and 3317 (4): metric alerts (HR sets a level; each follower is checked with their own access).
const meta: Meta<typeof LiveMetricAlertsScreen> = { title: 'Screens/Analytics/ANL-10 · Metric alerts', component: LiveMetricAlertsScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof LiveMetricAlertsScreen>;

export const LiveHr: S = { name: 'Live · HR sets and follows alerts', args: { live: metricAlertsLive() } };
export const LiveFollower: S = { name: 'Live · a person follows the alerts they can see', args: { live: metricAlertsLive({ canManage: false, rules: metricAlertsLive().rules.map(({ subscribers: _s, ...r }) => r) }) } };
export const LiveOff: S = { name: 'Live · alerts turned off', args: { live: metricAlertsLive({ enabled: false }) } };
export const LiveEmpty: S = { name: 'Live · no alerts yet', args: { live: metricAlertsLive({ rules: [] }) } };
export const LiveLoading: S = { name: 'Live · loading', args: { live: metricAlertsLive({ state: 'loading' }) } };
export const LiveError: S = { name: 'Live · could not load', args: { live: metricAlertsLive({ state: 'error' }) } };
export const LiveNew: S = {
  name: 'Live · new alert dialog',
  args: { live: metricAlertsLive() },
  play: async ({ canvasElement }) => {
    [...canvasElement.querySelectorAll('button')].find((b) => b.textContent?.includes('New alert'))?.click();
  },
};
