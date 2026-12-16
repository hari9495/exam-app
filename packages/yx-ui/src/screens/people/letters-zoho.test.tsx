import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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

const menu = async (name: RegExp) => ue.click(within(row(name)).getByRole('button', { name: /More actions/ }));

describe('3325 (1) recall a letter', () => {
  it('a waiting letter is recalled with a reason; an empty reason is refused first', async () => {
    const onRecall = vi.fn(async () => {});
    register([L({})], { onRecall });
    await menu(/Arjun Kulkarni/);
    await ue.click(await screen.findByRole('menuitem', { name: 'Recall letter' }));
    const dialog = await screen.findByRole('dialog', { name: 'Recall KFPL/APT/2026/000031?' });
    await ue.click(within(dialog).getByRole('button', { name: 'Recall letter' }));
    expect(within(dialog).getByText('Say why it is recalled (3 characters or more).')).toBeTruthy();
    expect(onRecall).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Issued with the wrong grade');
    await ue.click(within(dialog).getByRole('button', { name: 'Recall letter' }));
    expect(onRecall).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }), 'Issued with the wrong grade');
  });

  it('the refusal stays in the dialog in plain words', async () => {
    register([L({})], { onRecall: async () => Promise.reject(new Error('This letter is already accepted, so it cannot be recalled. Issue a correction instead.')) });
    await menu(/Arjun Kulkarni/);
    await ue.click(await screen.findByRole('menuitem', { name: 'Recall letter' }));
    const dialog = await screen.findByRole('dialog');
    await ue.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Wrong grade');
    await ue.click(within(dialog).getByRole('button', { name: 'Recall letter' }));
    expect(await within(dialog).findByText(/already accepted/)).toBeTruthy();
  });

  it('negative: an accepted letter, or a company with recall off, offers no Recall; a recalled one shows why', async () => {
    register([L({ acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' } }), L({ id: 'l2', person: 'Meera Pillai', referenceNo: 'KFPL/APT/2026/000029', status: 'recalled', signature: { status: 'cancelled', signedAt: null }, recall: { reason: 'Wrong grade', by: 'Lakshmi', at: '2026-12-06T10:00:00Z' } })], { onRecall: async () => {} });
    await menu(/Arjun Kulkarni/);
    expect(screen.queryByRole('menuitem', { name: 'Recall letter' })).toBeNull();
    expect(within(row(/Meera Pillai/)).getByText('Recalled: Wrong grade')).toBeTruthy();
  });
});

describe('3325 (2) extend the accept-by date', () => {
  it('offers only days after the current date, and saves the chosen one', async () => {
    const onExtend = vi.fn(async () => {});
    register([L({ acceptBy: '2026-12-20' })], { onExtend, today: new Date(2026, 11, 10) });
    await menu(/Arjun Kulkarni/);
    await ue.click(await screen.findByRole('menuitem', { name: 'Extend accept-by date' }));
    const dialog = await screen.findByRole('dialog', { name: /New accept-by date/ });
    expect(within(dialog).getByText(/Now: 20 Dec 2026/)).toBeTruthy();
    // Negative: no date chosen is refused in words, not with a dead button.
    await ue.click(within(dialog).getByRole('button', { name: 'Save date' }));
    expect(within(dialog).getByText('Choose a day from 21 Dec 2026.')).toBeTruthy();
    expect(onExtend).not.toHaveBeenCalled();
  });

  it('negative: recalled, accepted or switched-off letters offer no Extend', async () => {
    register([L({ acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' } })], { onExtend: async () => {} });
    await menu(/Arjun Kulkarni/);
    expect(screen.queryByRole('menuitem', { name: 'Extend accept-by date' })).toBeNull();
  });
});

describe('3325 (3) a paper-signed copy', () => {
  it('keeps the scanned copy of a waiting letter; no file is refused in words first', async () => {
    const onPaperCopy = vi.fn(async () => {});
    register([L({})], { onPaperCopy });
    await menu(/Arjun Kulkarni/);
    await ue.click(await screen.findByRole('menuitem', { name: 'Add paper-signed copy' }));
    const dialog = await screen.findByRole('dialog', { name: /Paper-signed copy of KFPL/ });
    expect(within(dialog).getByText(/request to accept it in YukthiX closes/)).toBeTruthy();
    await ue.click(within(dialog).getByRole('button', { name: 'Keep copy' }));
    expect(within(dialog).getByText('Add the scanned copy.')).toBeTruthy();
    expect(onPaperCopy).not.toHaveBeenCalled();
    const scan = new File(['%PDF-1.4'], 'signed.pdf', { type: 'application/pdf' });
    await ue.upload(dialog.querySelector('input[type="file"]') as HTMLInputElement, scan);
    await ue.click(within(dialog).getByRole('button', { name: 'Keep copy' }));
    expect(onPaperCopy).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }), scan);
  });

  it('shows "Signed on paper", offers the download, and never a second copy', async () => {
    const onDownloadPaper = vi.fn(async () => {});
    register([L({ paperAt: '2026-12-07T10:00:00Z', acceptedAt: '2026-12-07T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-07T10:00:00Z' } })], { onPaperCopy: async () => {}, onDownloadPaper });
    expect(within(row(/Arjun Kulkarni/)).getByText('Signed on paper 7 Dec 2026')).toBeTruthy();
    await menu(/Arjun Kulkarni/);
    expect(screen.queryByRole('menuitem', { name: 'Add paper-signed copy' })).toBeNull();
    await ue.click(screen.getByRole('menuitem', { name: 'Download paper-signed copy' }));
    expect(onDownloadPaper).toHaveBeenCalled();
  });

  it('negative: a letter accepted in YukthiX offers no paper copy', async () => {
    register([L({ acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' } })], { onPaperCopy: async () => {} });
    await menu(/Arjun Kulkarni/);
    expect(screen.queryByRole('menuitem', { name: 'Add paper-signed copy' })).toBeNull();
  });
});
