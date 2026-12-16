import type { Meta, StoryObj } from '@storybook/react-vite';
import { AskAnalyticsScreen } from '../analytics';
import { askLive } from '../dashboards-samples';
import { METRIC_SERIES } from '../metric-explorer-samples';

const meta: Meta<typeof AskAnalyticsScreen> = { title: 'Screens/Analytics/ANL-09 · Ask analytics', component: AskAnalyticsScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof AskAnalyticsScreen>;

export const Answer: S = { name: 'Governed answer with definition' };
export const Refused: S = { name: 'Refused: no salary access', args: { variant: 'refused' } };
export const Generating: S = { args: { variant: 'generating' } };
export const Empty: S = { name: 'First question', args: { variant: 'empty' } };
// Answers 3315 (2) and 3316 (2): the answer gives last year's figure and the written findings.
export const LiveLastYearAndFindings: S = {
  name: 'Live · answer with last year and findings (3315 (2), 3316 (2))',
  args: { live: askLive({ turns: [{ id: 't1', question: 'Attrition in Q1 against last year?', answer: { kind: 'answer', byLabel: 'Department', series: { ...METRIC_SERIES, lastYear: { hidden: false, size: 236, value: 13.6 }, findings: ['Sales is highest at 15.7 %; Operations is lowest at 4.1 %.', 'Down 0.8 points on the same period last year (13.6 %).'] } } }] }) },
};
