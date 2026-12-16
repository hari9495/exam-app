import type { Meta, StoryObj } from '@storybook/react-vite';
import { CustomButtonBar, CustomButtonsScreen, type CustomButton } from './custom-buttons-screens';
import { DesktopFrame } from '../_kit/frames';

// PLT-66 · Custom buttons (answer 3332): Settings › Custom buttons, and the buttons on a record page.
const meta: Meta = { title: 'Screens/Platform/PLT-66 · Custom buttons', parameters: { layout: 'padded' } };
export default meta;
type Story = StoryObj;

const profiles = [
  { id: 'p1', name: 'HR Business Partner' },
  { id: 'p2', name: 'Payroll Admin' },
  { id: 'p3', name: 'Employee' },
];
const workflows = [
  { id: 'w1', name: 'Send to the payroll partner', recordType: 'Person' },
  { id: 'w2', name: 'Escalate to the vendor', recordType: 'Service Desk ticket' },
];
const buttons: CustomButton[] = [
  { id: 'b1', label: 'Send to payroll partner', workflowId: 'w1', workflow: 'Send to the payroll partner', recordType: 'Person', profileIds: ['p1', 'p2'], confirmText: 'Send this person to the payroll partner?', active: true, version: 1 },
  { id: 'b2', label: 'Escalate to vendor', workflowId: 'w2', workflow: 'Escalate to the vendor', recordType: 'Service Desk ticket', profileIds: ['p1'], confirmText: null, active: false, version: 3 },
];
const wait = async () => undefined;

export const List: Story = { render: () => <CustomButtonsScreen on buttons={buttons} workflows={workflows} profiles={profiles} onSave={wait} onRemove={wait} /> };
// Rule 1278 x 635 (CI page-fit): in the app frame, with many buttons and both notes, the list scrolls inside; the page does not.
export const InTheAppManyButtons: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <DesktopFrame area="settings" panelTitle="Settings" panel={[{ items: [{ label: 'Custom buttons', active: true }] }]}>
      <CustomButtonsScreen on={false} buttons={Array.from({ length: 24 }, (_, i) => ({ ...buttons[i % 2], id: `b${i}`, label: `${buttons[i % 2].label} ${i + 1}` }))} workflows={[]} profiles={profiles} onSave={wait} onOpenWorkflows={() => undefined} />
    </DesktopFrame>
  ),
};
export const SwitchedOff: Story = { render: () => <CustomButtonsScreen on={false} buttons={buttons} workflows={workflows} profiles={profiles} onSave={wait} /> };
export const Empty: Story = { render: () => <CustomButtonsScreen on buttons={[]} workflows={workflows} profiles={profiles} onSave={wait} /> };
export const NoManualWorkflow: Story = { render: () => <CustomButtonsScreen on buttons={[]} workflows={[]} profiles={profiles} onSave={wait} onOpenWorkflows={() => undefined} /> };
export const Loading: Story = { render: () => <CustomButtonsScreen state="loading" on buttons={[]} workflows={[]} profiles={[]} /> };
export const LoadError: Story = { render: () => <CustomButtonsScreen state="error" on buttons={[]} workflows={[]} profiles={[]} onRetry={() => undefined} /> };
export const NoAccess: Story = { render: () => <CustomButtonsScreen state="no-access" on buttons={[]} workflows={[]} profiles={[]} /> };
export const OnARecord: Story = {
  render: () => (
    <CustomButtonBar
      buttons={[
        { id: 'b1', label: 'Send to payroll partner', confirmText: 'Send this person to the payroll partner?' },
        { id: 'b3', label: 'Ask for a laptop', confirmText: null },
      ]}
      onPress={wait}
    />
  ),
};
