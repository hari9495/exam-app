import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { LetterCosignScreen, type CosignView } from './letter-cosign';

// Answer 3327: the page an extra signer opens from their email link (no sign-in). They see only this one letter.
const meta: Meta = { title: 'Screens/People/PPL-28 · Extra signer (public link)', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const VIEW: CosignView = {
  company: 'Kaveri Foods Pvt Ltd',
  letter: { title: 'Appointment letter: Arjun Kulkarni', referenceNo: 'KFPL/APT/2026/000031', issuedAt: '2026-12-01T09:30:00Z' },
  signer: { name: 'Divya Menon', role: 'Reporting manager', step: 1, steps: 2 },
  status: 'open',
  signedAt: null,
};
const noop = async () => ({ sent: true, channel: 'email', to: 'd•••@kaveri.in' });

export const ReadAndSign: S = {
  name: 'Read the letter, then sign or decline',
  render: () => <LetterCosignScreen state="ready" view={VIEW} fileUrl={null} onCode={noop} onSign={noop} onDecline={noop} />,
};

export const SignDialog: S = {
  name: 'Sign with "I accept" and an email code',
  render: () => <LetterCosignScreen state="ready" view={VIEW} fileUrl={null} onCode={noop} onSign={noop} onDecline={noop} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Read and sign' }));
  },
};

export const DeclineDialog: S = {
  name: 'Decline with a reason',
  render: () => <LetterCosignScreen state="ready" view={VIEW} fileUrl={null} onCode={noop} onSign={noop} onDecline={noop} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Decline' }));
  },
};

export const Signed: S = {
  name: 'Already signed',
  render: () => <LetterCosignScreen state="ready" view={{ ...VIEW, status: 'signed', signedAt: '2026-12-08T10:00:00Z' }} fileUrl={null} onCode={noop} onSign={noop} onDecline={noop} />,
};

export const Stopped: S = {
  name: 'Not waiting (recalled, or an earlier signer declined)',
  render: () => <LetterCosignScreen state="ready" view={{ ...VIEW, status: 'stopped' }} fileUrl={null} onCode={noop} onSign={noop} onDecline={noop} />,
};

export const NotFound: S = {
  name: 'A link not in use',
  render: () => <LetterCosignScreen state="not-found" view={null} fileUrl={null} onCode={noop} onSign={noop} onDecline={noop} />,
};
