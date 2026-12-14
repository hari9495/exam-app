import type { Meta, StoryObj } from '@storybook/react-vite';
import { InvigilatorAppScreen } from '../delivery';

const meta: Meta<typeof InvigilatorAppScreen> = { title: 'Screens/Proctoring/PRC-30 · Invigilator app', component: InvigilatorAppScreen, parameters: { layout: 'fullscreen' }, globals: { viewport: { value: 'mobile2', isRotated: false } } };
export default meta;
type S = StoryObj<typeof InvigilatorAppScreen>;

export const RollCall: S = { name: 'Roll call, ID check and incident · phone' };
export const Ended: S = { name: 'Session ended · phone', args: { view: 'ended' } };
