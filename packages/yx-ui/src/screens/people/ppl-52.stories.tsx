import type { Meta, StoryObj } from '@storybook/react-vite';
import { CalendarLinkScreen } from './calendar-link';

const meta: Meta = { title: 'Screens/People/PPL-52 · Calendar link', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;
const phone = { globals: { viewport: { value: 'mobile2', isRotated: false } } };

export const None: S = { name: 'Employee · no link yet', render: () => <CalendarLinkScreen /> };
export const Made: S = { name: 'Employee · just made (shown once, copy)', render: () => <CalendarLinkScreen sample="made" /> };
export const On: S = { name: 'Employee · link on (new link, turn off)', render: () => <CalendarLinkScreen sample="on" /> };
export const CompanyOff: S = { name: 'Company turned calendar links off', render: () => <CalendarLinkScreen sample="company-off" /> };
export const Phone: S = { name: '· phone', ...phone, render: () => <CalendarLinkScreen phone sample="on" /> };
