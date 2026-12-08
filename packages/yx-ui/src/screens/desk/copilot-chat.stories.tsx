// The floating copilot (founder 8 Dec 2026: "keep it as a chat bot"): a launcher at the bottom right of every app
// page and the chat window it opens, with the prepared cards in their compact size. Shown at 1278 x 635 over Home.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { PageHeader } from '../../components/shell';
import { ToastProvider } from '../../components/notify';
import { DesktopFrame } from '../_kit/frames';
import { Copilot, type CopilotProposalView, type CopilotState } from './copilot';
import { COPILOT_CARDS, COPILOT_STATE, chatWith } from './copilot-data';

const meta: Meta = { title: 'Screens/Help and onboarding/Copilot chat', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

function Page({ state, open: start = true }: { state: CopilotState; open?: boolean }) {
  const [open, setOpen] = useState(start);
  const later = async () => {
    throw new Error('Sample only.');
  };
  return (
    <ToastProvider>
      <DesktopFrame area="home" panelTitle="Home" panel={[{ items: [{ label: 'Home', active: true }, { label: 'Approvals' }, { label: 'Notifications' }] }]}>
        <PageHeader title="Good morning, Divya" description="Two things need you today." />
        <Copilot state={state} onAsk={later} onDelete={later} onProposal={later} window={{ open, onOpenChange: setOpen }} />
      </DesktopFrame>
    </ToastProvider>
  );
}

const withCard = (kind: keyof typeof COPILOT_CARDS, change: Partial<CopilotProposalView> = {}): CopilotState => ({
  ...COPILOT_STATE,
  remaining: { hour: 8, day: 120 },
  conversation: chatWith(COPILOT_CARDS[kind].ask, { ...COPILOT_CARDS[kind].card, ...change }),
});

export const Closed: S = { name: 'Copilot chat · closed (launcher)', render: () => <Page state={{ ...COPILOT_STATE, conversation: null }} open={false} /> };
export const OpenEmpty: S = { name: 'Copilot chat · open, new conversation', render: () => <Page state={{ ...COPILOT_STATE, remaining: { hour: 30, day: 150 }, conversation: null }} /> };
export const Leave: S = { name: 'Copilot chat · card · apply leave', render: () => <Page state={withCard('leave')} /> };
export const Withdraw: S = { name: 'Copilot chat · card · withdraw leave', render: () => <Page state={withCard('withdraw')} /> };
export const Fix: S = { name: 'Copilot chat · card · fix attendance', render: () => <Page state={withCard('fix')} /> };
export const Raise: S = { name: 'Copilot chat · card · raise a request', render: () => <Page state={withCard('raise')} /> };
export const Claim: S = { name: 'Copilot chat · card · draft expense claim', render: () => <Page state={withCard('claim')} /> };
export const Confirmed: S = { name: 'Copilot chat · confirmed', render: () => <Page state={withCard('leave', { status: 'confirmed', message: 'Leave request sent for approval.' })} /> };
export const Failed: S = { name: 'Copilot chat · not done (refused by the app)', render: () => <Page state={withCard('leave', { status: 'failed', reason: 'Not enough casual leave: 1 available, 2 asked.' })} /> };
export const Expired: S = { name: 'Copilot chat · expired', render: () => <Page state={withCard('raise', { status: 'expired' })} /> };
export const LimitsReached: S = { name: 'Copilot chat · questions used up this hour', render: () => <Page state={{ ...withCard('claim'), remaining: { hour: 0, day: 112 } }} /> };
