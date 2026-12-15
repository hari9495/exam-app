import type { Meta, StoryObj } from '@storybook/react-vite';
import { TestCentresScreen } from '../delivery';

const meta: Meta<typeof TestCentresScreen> = { title: 'Screens/Proctoring/Extra · Test centre console', component: TestCentresScreen, parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj<typeof TestCentresScreen>;

export const Board: S = { name: 'Check-in board' };
export const NoCentres: S = { name: 'No centres yet', args: { state: 'empty' } };
export const Loading: S = { name: 'Loading', args: { state: 'loading' } };
export const LoadFailed: S = { name: 'Could not load', args: { state: 'error' } };
