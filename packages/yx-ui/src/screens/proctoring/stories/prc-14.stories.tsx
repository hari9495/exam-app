import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProctorPlannerScreen } from '../live';

const meta: Meta<typeof ProctorPlannerScreen> = { title: 'Screens/Proctoring/PRC-14 · Proctor planner', component: ProctorPlannerScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof ProctorPlannerScreen>;

export const OwnStaff: S = { name: 'Own staff, a missed start' };
export const NoSlots: S = { name: 'No slots this week', args: { state: 'empty' } };
export const Loading: S = { name: 'Loading', args: { state: 'loading' } };
export const LoadFailed: S = { name: 'Could not load', args: { state: 'error' } };
