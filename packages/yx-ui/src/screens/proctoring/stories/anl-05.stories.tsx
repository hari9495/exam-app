import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReportBuilderScreen } from '../analytics';
import { DETAIL_RESULT, GROUPED_RESULT, reportBuilderLive } from '../report-builder-samples';

const meta: Meta<typeof ReportBuilderScreen> = { title: 'Screens/Analytics/ANL-05 · Report builder', component: ReportBuilderScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof ReportBuilderScreen>;

export const Grouped: S = { name: 'Grouped by department, locked columns' };
export const WithChart: S = { name: 'Chart on', args: { chartOn: true } };
export const Ungrouped: S = { args: { grouped: false } };
export const Empty: S = { name: 'No rows match', args: { empty: true } };

// Report builder part 2: live (scope, field access and small groups applied by the API).
export const LiveGrouped: S = { name: 'Live · figures by department (report builder part 2)', args: { live: reportBuilderLive() } };
export const LiveBars: S = { name: 'Live · bars', args: { live: reportBuilderLive({ plan: { ...reportBuilderLive().plan, chart: 'bar' } }) } };
export const LiveRows: S = { name: 'Live · rows with Not shown cells', args: { live: reportBuilderLive({ plan: { ...reportBuilderLive().plan, kind: 'detail', measures: [], groupBy: [], columns: ['employee', 'department', 'gender', 'custom:band'], filters: null }, result: { state: 'ready', data: DETAIL_RESULT } }) } };
export const LiveTooFew: S = { name: 'Live · fewer than 5 people', args: { live: reportBuilderLive({ result: { state: 'ready', data: { ...GROUPED_RESULT, total: { hidden: true }, groups: [], scope: { companyWide: false, people: null } } } }) } };
export const LiveRefused: S = { name: 'Live · a group refused by field access', args: { live: reportBuilderLive({ result: { state: 'refused', data: null, message: "You can't group by Gender: it is hidden or masked for some people in your scope." } }) } };
// Report builder part 6: a large run queued by the planner, and one refused as too large.
export const LiveQueued: S = { name: 'Live · a large report running in the background (part 6)', args: { live: reportBuilderLive({ result: { state: 'loading', data: null, queued: true } }) } };
export const LiveTooLarge: S = { name: 'Live · too large to run (part 6)', args: { live: reportBuilderLive({ result: { state: 'refused', data: null, message: 'This report is too large (about 24 million rows): narrow the period or the filters.' } }) } };
export const LiveShared: S = { name: 'Live · a report shared with me (run only)', args: { live: reportBuilderLive({ catalogue: { ...reportBuilderLive().catalogue!, can: { build: false, share: false } }, saved: { id: 'x', name: 'Headcount by department', mine: false, sharedRoleIds: [], sensitivity: 'Internal', newerDefinition: false } }) } };
// Answer 3315 (2): each figure beside the same period last year.
const LY_RESULT = { ...GROUPED_RESULT, findings: ['Operations is the largest department: 160.3 of 241.5 (66 %).', 'Up 11.3 on the same period last year (230.2).'], lastYear: { hidden: false as const, size: 230.2, values: { 'workforce.headcount': 230.2 } }, groups: GROUPED_RESULT.groups.map((g, i) => (g.hidden ? g : { ...g, lastYear: i === 0 ? { 'workforce.headcount': 151 } : null })) };
export const LiveLastYear: S = { name: 'Live · beside the same period last year (3315 (2))', args: { live: reportBuilderLive({ plan: { ...reportBuilderLive().plan, compare: 'last_year' }, result: { state: 'ready', data: LY_RESULT } }) } };
export const LiveLastYearFigure: S = { name: 'Live · one figure beside last year', args: { live: reportBuilderLive({ plan: { ...reportBuilderLive().plan, chart: 'figure', groupBy: [], compare: 'last_year' }, result: { state: 'ready', data: { ...LY_RESULT, groupBy: [], groups: [] } } }) } };
