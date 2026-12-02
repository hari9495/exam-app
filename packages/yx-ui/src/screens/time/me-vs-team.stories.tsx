import type { Meta, StoryObj } from '@storybook/react-vite';
import { LeaveUsageChart, MeVsTeamStrip } from './me-vs-team';
import { SAMPLE_INSIGHTS } from './me-vs-team-samples';

// Tier 3 items 88 and 89: the quiet "me vs my team" strip (My attendance, My leave) and the year's leave by type.
const meta: Meta = { title: 'Screens/Time/Tier 3 · Me vs team and leave charts', parameters: { layout: 'padded' } };
export default meta;
type S = StoryObj;


export const HoursStrip: S = { name: 'Strip · hours a day (My attendance)', render: () => <MeVsTeamStrip label="Hours a day, last 30 days" unit="h" data={SAMPLE_INSIGHTS.compare!.hoursPerDay} /> };
export const LeaveStrip: S = { name: 'Strip · leave taken (My leave)', render: () => <MeVsTeamStrip label="Leave taken this year" unit="days" data={SAMPLE_INSIGHTS.compare!.leaveDays} /> };
export const SmallTeam: S = { name: 'Strip · team too small (no average)', render: () => <MeVsTeamStrip label="Leave taken this year" unit="days" data={{ me: 4, team: null, teamSize: 2 }} /> };
export const ChartManager: S = { name: 'Leave chart · a manager (You / Your team)', render: () => <LeaveUsageChart data={SAMPLE_INSIGHTS} /> };
export const ChartEmployee: S = { name: 'Leave chart · an employee', render: () => <LeaveUsageChart data={{ ...SAMPLE_INSIGHTS, usage: { ...SAMPLE_INSIGHTS.usage, team: null } }} /> };
export const ChartEmpty: S = { name: 'Leave chart · no leave yet', render: () => <LeaveUsageChart data={{ ...SAMPLE_INSIGHTS, usage: { me: { types: [], months: [] }, team: null } }} /> };
export const ChartAprilYear: S = { name: 'Leave chart · a leave year from April (2026-27)', render: () => <LeaveUsageChart data={{ ...SAMPLE_INSIGHTS, startMonth: 4, label: '2026-27' }} /> };
