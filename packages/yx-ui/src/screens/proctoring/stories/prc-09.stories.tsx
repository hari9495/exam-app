import type { Meta, StoryObj } from '@storybook/react-vite';
import { CapacityPlannerScreen } from '../delivery';

const meta: Meta<typeof CapacityPlannerScreen> = { title: 'Screens/Proctoring/PRC-09 · Drive capacity planner', component: CapacityPlannerScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof CapacityPlannerScreen>;

export const Draft: S = { name: 'Plan, 3 waves' };
export const OverCapacity: S = { name: 'Wave over capacity (shown, not blocked)', args: { perWave: 1800 } };
export const NoPlan: S = { name: 'No plan yet', args: { state: 'empty' } };
export const Loading: S = { name: 'Loading', args: { state: 'loading' } };
