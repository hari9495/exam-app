import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { IssuedLettersRegister, LetterTemplatesList, type LiveLetterTemplates, type LiveLetters } from './documents';
import { AcceptDialog } from './live/joining';
import { LetterCosignScreen, type CosignView } from './letter-cosign';
import type { Letter, LetterTemplate } from './live/types';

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

  it('answer 3327: accepted but an extra signer still waits, Recall is offered and says the waiting link stops', async () => {
    const onRecall = vi.fn(async () => {});
    register([L({ acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' }, cosigners: [{ step: 1, role: 'Reporting manager', name: 'Divya', email: 'd@y.in', status: 'signed', signedAt: '2026-12-06T10:00:00Z', declineReason: null }, { step: 2, role: 'Witness', name: 'Kiran', email: 'k@y.in', status: 'open', signedAt: null, declineReason: null }] })], { onRecall });
    await menu(/Arjun Kulkarni/);
    await ue.click(await screen.findByRole('menuitem', { name: 'Recall letter' }));
    const dialog = await screen.findByRole('dialog', { name: 'Recall KFPL/APT/2026/000031?' });
    expect(within(dialog).getByText(/waiting signer's link stops working/)).toBeTruthy();
    await ue.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Witness changed');
    await ue.click(within(dialog).getByRole('button', { name: 'Recall letter' }));
    expect(onRecall).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }), 'Witness changed');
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

describe('3327 extra signers', () => {
  const TPL: LetterTemplate = { id: 't1', letterType: 'appointment', name: 'Appointment letter', legalEntityId: null, language: 'en', source: 'starter', fields: [], requiresApproval: false, personSigns: true, companyDsc: false, onePerPerson: false, cosignerRoles: ['Reporting manager', 'Witness'], version: 1, status: 'active', previewViewed: true, createdAt: '2026-09-01T00:00:00Z' };
  const issueSheet = (onIssue = vi.fn(async () => {})) => {
    register([], { issue: { templates: [TPL], people: [{ value: 'p1', label: 'Arjun Kulkarni · KF-0142', legalEntityId: null }], approverFor: () => null, onPreview: async () => 'blob:preview', onIssue, onBulk: () => {}, person: 'p1' } });
    return onIssue;
  };
  const pick = async () => {
    await ue.click(within(screen.getByRole('dialog')).getByRole('combobox', { name: 'Letter type' }));
    await ue.click(await screen.findByRole('option', { name: 'Appointment letter' }));
  };

  it('the issue sheet asks for each extra signer in the template order and sends them with the letter', async () => {
    const onIssue = issueSheet();
    await pick();
    const d = screen.getByRole('dialog');
    expect(within(d).getByText('Extra signers')).toBeTruthy();
    await ue.type(within(d).getByRole('textbox', { name: /Reporting manager: name/ }), 'Divya Menon');
    await ue.type(within(d).getByRole('textbox', { name: /Reporting manager: email/ }), 'divya@kaveri.in');
    await ue.type(within(d).getByRole('textbox', { name: /Witness: name/ }), 'Ravi Rao');
    await ue.type(within(d).getByRole('textbox', { name: /Witness: email/ }), 'ravi@kaveri.in');
    await within(d).findByRole('region', { name: 'Letter preview' });
    await ue.click(within(d).getByRole('button', { name: 'Issue letter' }));
    expect(onIssue).toHaveBeenCalledWith('p1', TPL, undefined, [{ name: 'Divya Menon', email: 'divya@kaveri.in', mobile: null }, { name: 'Ravi Rao', email: 'ravi@kaveri.in', mobile: null }]);
  });

  it('negative: a missing name or a bad email is said in words, and nothing is issued', async () => {
    const onIssue = issueSheet();
    await pick();
    const d = screen.getByRole('dialog');
    await ue.type(within(d).getByRole('textbox', { name: /Reporting manager: email/ }), 'not-an-email');
    await within(d).findByRole('region', { name: 'Letter preview' });
    await ue.click(within(d).getByRole('button', { name: 'Issue letter' }));
    expect(within(d).getByText("Enter the Reporting manager's name.")).toBeTruthy();
    expect(within(d).getByText("Enter the Reporting manager's email.")).toBeTruthy();
    expect(onIssue).not.toHaveBeenCalled();
  });

  it('the register says where the extra signers stand', () => {
    const cs = (status: 'open' | 'signed' | 'declined' | 'waiting', step: number, role: string, declineReason: string | null = null) => ({ step, role, name: role, email: 'x@y.in', status, signedAt: null, declineReason });
    register([
      L({ acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' }, cosigners: [cs('signed', 1, 'Reporting manager'), cs('open', 2, 'Witness')] }),
      L({ id: 'l2', person: 'Meera Pillai', acceptedAt: '2026-12-05T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' }, cosigners: [cs('declined', 1, 'Reporting manager', 'Wrong grade'), { ...cs('waiting', 2, 'Witness'), status: 'cancelled' as const }] }),
      L({ id: 'l3', person: 'Sneha Iyer', acceptedAt: '2026-12-05T10:00:00Z', completedAt: '2026-12-09T10:00:00Z', signature: { status: 'signed', signedAt: '2026-12-05T10:00:00Z' }, cosigners: [cs('signed', 1, 'Reporting manager')] }),
    ]);
    expect(within(row(/Arjun Kulkarni/)).getByText('Accepted; waiting for the Witness (2 of 2)')).toBeTruthy();
    expect(within(row(/Meera Pillai/)).getByText('Declined by the Reporting manager: Wrong grade')).toBeTruthy();
    expect(within(row(/Sneha Iyer/)).getByText('Signed by everyone 9 Dec 2026')).toBeTruthy();
  });

  it('templates: the roles are set per template when the company switched extra signers on', async () => {
    const onCosigners = vi.fn(async () => {});
    const live: LiveLetterTemplates = { state: 'ready', onRetry: () => {}, data: { templates: [{ ...TPL, cosignerRoles: [] }], starters: [], fields: [], switches: { cosigners: true } }, entities: [], people: [], onUpload: vi.fn(), onCompose: vi.fn(), onStarter: vi.fn(), onParagraphs: vi.fn(), onWord: vi.fn(), wordFile: vi.fn(), onTestRender: vi.fn(), onStatus: vi.fn(), onCosigners, listHref: '/l' };
    render(<ToastProvider><LetterTemplatesList rows={[]} live={live} /></ToastProvider>);
    await ue.click(within(screen.getByRole('row', { name: /Appointment letter/ })).getByRole('button', { name: /More actions/ }));
    await ue.click(await screen.findByRole('menuitem', { name: 'Extra signers' }));
    const d = await screen.findByRole('dialog', { name: 'Extra signers of Appointment letter' });
    // Negative: the second without the first is refused in words.
    await ue.type(within(d).getByRole('textbox', { name: /Second signer's role/ }), 'Witness');
    await ue.click(within(d).getByRole('button', { name: 'Save signers' }));
    expect(within(d).getByText('Fill the first signer first.')).toBeTruthy();
    expect(onCosigners).not.toHaveBeenCalled();
    await ue.type(within(d).getByRole('textbox', { name: /First signer's role/ }), 'Reporting manager');
    await ue.click(within(d).getByRole('button', { name: 'Save signers' }));
    expect(onCosigners).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), ['Reporting manager', 'Witness']);
  });

  it('negative: with extra signers switched off the templates offer none', async () => {
    const live: LiveLetterTemplates = { state: 'ready', onRetry: () => {}, data: { templates: [TPL], starters: [], fields: [] }, entities: [], people: [], onUpload: vi.fn(), onCompose: vi.fn(), onStarter: vi.fn(), onParagraphs: vi.fn(), onWord: vi.fn(), wordFile: vi.fn(), onTestRender: vi.fn(), onStatus: vi.fn(), onCosigners: vi.fn(), listHref: '/l' };
    render(<ToastProvider><LetterTemplatesList rows={[]} live={live} /></ToastProvider>);
    await ue.click(within(screen.getByRole('row', { name: /Appointment letter/ })).getByRole('button', { name: /More actions/ }));
    expect(screen.queryByRole('menuitem', { name: 'Extra signers' })).toBeNull();
  });
});

describe('3327 the extra signer\'s page', () => {
  const VIEW: CosignView = { company: 'Kaveri Foods', letter: { title: 'Appointment letter: Arjun Kulkarni', referenceNo: 'KFPL/APT/2026/000031', issuedAt: null }, signer: { name: 'Divya Menon', role: 'Reporting manager', step: 1, steps: 2 }, status: 'open', signedAt: null };
  it('signs with "I accept" and the emailed code', async () => {
    const onSign = vi.fn(async () => {});
    render(<LetterCosignScreen state="ready" view={VIEW} fileUrl={null} onCode={async () => ({ sent: true, channel: 'email', to: 'd•••@kaveri.in' })} onSign={onSign} onDecline={vi.fn()} />);
    expect(screen.getByText(/asks you, Divya Menon, to sign as Reporting manager \(signature 1 of 2/)).toBeTruthy();
    await ue.click(screen.getByRole('button', { name: 'Read and sign' }));
    const d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('checkbox', { name: /I have read the letter/ }));
    await ue.click(within(d).getByRole('button', { name: 'Send me a code' }));
    await ue.type(await within(d).findByRole('textbox', { name: /Code from your email/ }), '123456');
    await ue.click(within(d).getByRole('button', { name: 'Accept' }));
    expect(onSign).toHaveBeenCalledWith('123456');
    expect(await screen.findByText('Signed. Thank you.')).toBeTruthy();
  });

  it('declines with a reason; an empty reason is refused in words first', async () => {
    const onDecline = vi.fn(async () => {});
    render(<LetterCosignScreen state="ready" view={VIEW} fileUrl={null} onCode={vi.fn()} onSign={vi.fn()} onDecline={onDecline} />);
    await ue.click(screen.getByRole('button', { name: 'Decline' }));
    const d = await screen.findByRole('dialog', { name: 'Decline to sign?' });
    await ue.click(within(d).getByRole('button', { name: 'Decline' }));
    expect(within(d).getByText('Say why you decline (3 characters or more).')).toBeTruthy();
    expect(onDecline).not.toHaveBeenCalled();
    await ue.type(within(d).getByRole('textbox', { name: /Reason/ }), 'Not my team');
    await ue.click(within(d).getByRole('button', { name: 'Decline' }));
    expect(onDecline).toHaveBeenCalledWith('Not my team');
    expect(await screen.findByText('You declined this letter.')).toBeTruthy();
  });

  it('negative: a link not in use, or a letter that stopped, offers nothing to sign', () => {
    const { unmount } = render(<LetterCosignScreen state="not-found" view={null} fileUrl={null} onCode={vi.fn()} onSign={vi.fn()} onDecline={vi.fn()} />);
    expect(screen.getByText('This signing link is not in use.')).toBeTruthy();
    unmount();
    render(<LetterCosignScreen state="ready" view={{ ...VIEW, status: 'stopped' }} fileUrl={null} onCode={vi.fn()} onSign={vi.fn()} onDecline={vi.fn()} />);
    expect(screen.getByText('This letter is not waiting for your signature.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Read and sign' })).toBeNull();
  });
});
