import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { IssuedLettersRegister, type LiveLetters } from './documents';
import { AcceptDialog } from './live/joining';
import type { Letter } from './live/types';

// PPL-28 after the Zoho Sign hands-on (answers 3318, 3325, 3327), live with the API's shapes.

const ue = userEvent.setup({ pointerEventsCheck: 0 });
const L = (over: Partial<Letter>): Letter => ({ id: 'l1', title: 'Appointment letter: Arjun Kulkarni', letterType: 'appointment', personId: 'p1', person: 'Arjun Kulkarni', referenceNo: 'KFPL/APT/2026/000031', verifyCode: 'Q7K2M9', status: 'issued', renderError: null, issuedAt: '2026-12-01T09:30:00Z', personSigns: true, acceptedAt: null, acceptBy: '2026-12-15', overdue: false, signature: { status: 'open', signedAt: null }, supersededById: null, ...over });
const register = (rows: Letter[], over: Partial<LiveLetters> = {}) => {
  const live: LiveLetters = { state: 'ready', onRetry: () => {}, rows, verifyUrl: (c) => c, onDownload: () => {}, ...over };
  render(
    <ToastProvider>
      <IssuedLettersRegister rows={[]} live={live} />
    </ToastProvider>,
  );
  return live;
};
const row = (name: RegExp) => screen.getByRole('row', { name });

describe('3318 (1) accept-by date', () => {
  it('shows the accept-by date of a waiting letter, and Overdue once it has passed', () => {
    register([L({}), L({ id: 'l2', person: 'Meera Pillai', referenceNo: 'KFPL/APT/2026/000029', acceptBy: '2026-12-10', overdue: true })]);
    expect(within(row(/Arjun Kulkarni/)).getByText('15 Dec 2026')).toBeTruthy();
    expect(within(row(/Arjun Kulkarni/)).getByText('Issued')).toBeTruthy();
    expect(within(row(/Meera Pillai/)).getByText('Overdue')).toBeTruthy();
  });

  it('negative: an accepted letter shows no accept-by date and is not overdue; a letter without a date shows none', () => {
    register([L({ acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' } }), L({ id: 'l2', person: 'Meera Pillai', referenceNo: 'KFPL/APT/2026/000029', acceptBy: null })]);
    expect(within(row(/Arjun Kulkarni/)).queryByText('15 Dec 2026')).toBeNull();
    expect(within(row(/Arjun Kulkarni/)).queryByText('Overdue')).toBeNull();
    expect(within(row(/Meera Pillai/)).queryByText('Overdue')).toBeNull();
  });
});

describe('3318 (2) the acceptance code by text message', () => {
  const dialog = (via: { channel: string; to: string }) => {
    const onCode = async () => ({ sent: true, ...via });
    render(<AcceptDialog letter={L({})} disclosureNeeded={false} onClose={() => {}} onCode={onCode} onSign={async () => {}} />);
  };
  it('says the code went to the phone, and where', async () => {
    dialog({ channel: 'sms', to: '••••••3210' });
    await ue.click(screen.getByRole('button', { name: 'Send me a code' }));
    expect(await screen.findByText('Code from your text message')).toBeTruthy();
    expect(screen.getByText('Sent to ••••••3210.')).toBeTruthy();
  });
  it('negative: by email it says email, never a phone', async () => {
    dialog({ channel: 'email', to: 'm•••@kaveri.in' });
    await ue.click(screen.getByRole('button', { name: 'Send me a code' }));
    expect(await screen.findByText('Code from your email')).toBeTruthy();
    expect(screen.queryByText(/text message/)).toBeNull();
  });
});
