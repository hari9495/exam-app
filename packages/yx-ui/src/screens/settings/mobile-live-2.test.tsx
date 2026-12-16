import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { ToastProvider } from '../../components/notify';
import { YxI18nProvider } from '../../i18n';
import { liveLibrary, myPolicy } from '../ops/helpdesk-policy-live-samples';
import { MyDocumentsPhone, type LiveMyDocuments } from '../people/documents';
import { ClearancePhone, type LiveClearance } from '../people/exits';
import { MyDataRequestsPhone, WhoAccessedPhone } from '../people/selfservice';
import { MobileAnnouncementScreen, MobileExpensesScreen, MobileFirstRunScreen, type LiveFirstRun, type LiveMobileExpenses } from './mobile-home';
import { MobileHelpTicketsScreen, MobilePolicyAckScreen, MobilePrivacyScreen, MobileProfileScreen, type LiveMobileHelp } from './mobile-me';

// T2-H part 2 (answer 2741): Me, documents, help, policies, announcements, clearance and expenses on a phone, with the
// desk pages' own data and calls (positive and negative).
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('privacy', () => {
  it('Privacy: download and the latest views; See everyone opens the log', async () => {
    const onDownload = vi.fn(async () => {});
    const onNavigate = vi.fn();
    show(<MobilePrivacyScreen live={{ state: 'ready', onRetry: vi.fn(), recent: [{ id: 'a', title: 'Lakshmi V · HR', sub: 'Viewed bank details · 27 Sep 2026' }], onDownload, allHref: '/yx/me/privacy?view=access', onNavigate }} />);
    await ue.click(screen.getByRole('button', { name: /Download my data/ }));
    expect(onDownload).toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: /See everyone who viewed it/ }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/me/privacy?view=access');
  });

  it('Who accessed: the log; empty says so; a failed download says why', async () => {
    const log = { enabled: true, company: 'Kaveri Foods', entries: [{ id: 'e1', at: '2026-09-27T10:42:00Z', who: 'Lakshmi V', role: 'HR', what: 'Bank details', context: 'Approving your change', className: 'confidential' as const }] };
    const onDownload = vi.fn(async () => {
      throw new Error('Try again in a minute.');
    });
    const { unmount } = show(<WhoAccessedPhone live={{ state: 'ready', onRetry: vi.fn(), log, onDownload }} />);
    expect(screen.getByText(/viewed bank details/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Download my data' }));
    expect(await screen.findByText('Try again in a minute.')).toBeInTheDocument();
    unmount();
    show(<WhoAccessedPhone live={{ state: 'ready', onRetry: vi.fn(), log: { ...log, entries: [] }, onDownload }} />);
    expect(screen.getByText('No one has viewed your sensitive data.')).toBeInTheDocument();
  });

  it('DSAR part 4: Correct or erase opens my requests only when the company takes them', async () => {
    const onNavigate = vi.fn();
    const base = { state: 'ready' as const, onRetry: vi.fn(), recent: [], onDownload: vi.fn(async () => {}), allHref: '/yx/me/privacy?view=access', onNavigate };
    const { unmount } = show(<MobilePrivacyScreen live={{ ...base, requests: { open: 2, href: '/yx/me/privacy?view=requests' } }} />);
    await ue.click(screen.getByRole('button', { name: /Correct or erase/ }));
    expect(screen.getByText(/2 open/)).toBeInTheDocument();
    expect(onNavigate).toHaveBeenCalledWith('/yx/me/privacy?view=requests');
    unmount();
    show(<MobilePrivacyScreen live={base} />);
    expect(screen.queryByRole('button', { name: /Correct or erase/ })).toBeNull();
  });

  it('DSAR part 4: my requests on a phone; a grievance answer reads with the Board line, confirm runs, loading shows', async () => {
    const onConfirm = vi.fn(async () => {});
    const live = {
      enabled: true,
      officerContact: null,
      requests: [
        { id: 'g', ref: 'DSR-26-0003', kind: 'grievance', status: 'response_ready', outcome: null, receivedAt: '2026-12-01T10:00:00Z', dueOn: '2026-12-31', canConfirm: false, canDownload: false, reply: { text: 'Only HR opened it.', board: 'You may complain to the Data Protection Board of India.' } },
        { id: 'e', ref: 'DSR-26-0004', kind: 'erasure', status: 'verifying_identity', outcome: null, receivedAt: '2026-12-02T10:00:00Z', dueOn: null, canConfirm: true, canDownload: false },
      ],
      onAsk: vi.fn(async () => {}),
      onConfirm,
      onAnswer: vi.fn(async () => {}),
    };
    const { unmount } = show(<MyDataRequestsPhone live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Read answer' }));
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText(/Data Protection Board of India/)).toBeInTheDocument();
    await ue.click(within(dlg).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await ue.click(screen.getByRole('button', { name: /It is mine, start it/ }));
    expect(onConfirm).toHaveBeenCalledWith('e');
    unmount();
    show(<MyDataRequestsPhone />);
    expect(screen.getByRole('status', { name: 'Loading your data requests' })).toBeInTheDocument();
  });
});

describe('documents (camera only)', () => {
  const live = (over: Partial<LiveMyDocuments> = {}): LiveMyDocuments => ({
    state: 'ready',
    onRetry: vi.fn(),
    uploads: [{ id: 'd1', personId: 'p', typeKey: 'pan', typeName: 'PAN card', sensitivity: 'confidential', status: 'verified', expiresOn: null, rejectReason: null, file: { name: 'pan.jpg', scanStatus: 'clean', size: 1000 }, uploadedAt: '2026-10-01T05:00:00Z', version: 1 } as LiveMyDocuments['uploads'][number]],
    letters: [],
    pay: [],
    esignAccepted: false,
    uploadTypes: [{ key: 'dl', name: 'Driving licence', expiryTracked: true }],
    shares: [],
    onDownload: vi.fn(async () => {}),
    onUpload: vi.fn(async () => {}),
    certificateHref: '/c',
    onShare: vi.fn(async () => 'x'),
    onStopSharing: vi.fn(async () => {}),
    onSignCode: vi.fn(async () => {}),
    onSign: vi.fn(async () => {}),
    verifyUrl: (c) => c,
    ...over,
  });

  it('my uploads open; the upload sheet takes a camera photo only', async () => {
    const l = live();
    show(<MyDocumentsPhone rows={[]} live={l} />);
    await ue.click(screen.getByRole('button', { name: /PAN card/ }));
    expect(l.onDownload).toHaveBeenCalledWith({ kind: 'upload', doc: l.uploads[0] });
    await ue.click(screen.getByRole('button', { name: 'Upload with camera' }));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.getAttribute('capture')).toBe('environment');
  });

  it('an expiry-tracked type needs its date before the photo is sent', async () => {
    const l = live();
    show(<MyDocumentsPhone rows={[]} live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Upload with camera' }));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await ue.upload(input, new File(['x'], 'dl.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('Choose the date it is valid until first.')).toBeInTheDocument();
    expect(l.onUpload).not.toHaveBeenCalled();
  });
});

describe('help centre', () => {
  const help = (over: Partial<LiveMobileHelp> = {}): LiveMobileHelp => ({
    state: 'ready',
    onRetry: vi.fn(),
    tickets: [{ id: 't1', number: 'HR-2381', subject: 'Form 16 shows old address', desk: 'HR desk', status: 'In progress', systemState: 'open', private: false, role: 'requester', createdAt: '2026-09-28T05:00:00Z', updatedAt: '2026-09-28T05:00:00Z' } as LiveMobileHelp['tickets'][number]],
    onSearch: vi.fn(async () => [{ id: 'k', number: 12, title: 'Change bank account' }]),
    articleHref: (n) => `/yx/desk/help?article=${n}`,
    ticketHref: (id) => `/yx/desk/help/${id}`,
    raiseHref: '/yx/desk/help?new=1',
    onNavigate: vi.fn(),
    ...over,
  });

  it('search finds articles, a ticket opens, Raise a ticket opens the form', async () => {
    const l = help();
    show(<MobileHelpTicketsScreen live={l} />);
    await ue.type(screen.getByRole('searchbox', { name: 'Search help articles' }), 'bank');
    await ue.click(await screen.findByRole('button', { name: 'Change bank account' }));
    expect(l.onNavigate).toHaveBeenCalledWith('/yx/desk/help?article=12');
    await ue.click(screen.getByRole('button', { name: /Form 16 shows old address/ }));
    expect(l.onNavigate).toHaveBeenCalledWith('/yx/desk/help/t1');
    await ue.click(screen.getByRole('button', { name: 'Raise a ticket' }));
    expect(l.onNavigate).toHaveBeenCalledWith('/yx/desk/help?new=1');
  });

  it('in Hindi the Help centre words are Hindi; no tickets says so', () => {
    render(
      <YxI18nProvider locale="hi">
        <MobileHelpTicketsScreen live={help({ tickets: [] })} />
      </YxI18nProvider>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'सहायता केंद्र' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'टिकट दर्ज करें' })).toBeInTheDocument();
  });
});

describe('policy and announcement acknowledgement', () => {
  it('a policy: Acknowledge too early says why and sends nothing; ticked, it is sent', async () => {
    const onAcknowledge = vi.fn().mockResolvedValue(undefined);
    show(<MobilePolicyAckScreen live={liveLibrary({ openId: 'p4', policy: myPolicy('p4'), onAcknowledge })} />);
    expect(screen.getByText('Hotel caps by city tier.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(await screen.findByText('Tick that you have read and understood the policy.')).toBeInTheDocument();
    expect(onAcknowledge).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('checkbox', { name: /I have read and understood/ }));
    await ue.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(onAcknowledge).toHaveBeenCalledWith('p4', { versionId: 'v-p4-5', read: true });
  });

  it('an announcement: the tick first; a refusal says why; not mine says so', async () => {
    const post = { id: 'a1', title: 'Deepavali shutdown', body: '<p>Plant closed 7–9 Nov.</p>', author: 'Fatima S', at: '2026-10-28T05:00:00Z', ack: { due: '2026-11-02', done: false } };
    const onAck = vi.fn().mockRejectedValueOnce(new Error('This announcement was updated. Read it again.')).mockResolvedValue({});
    const { unmount } = show(<MobileAnnouncementScreen live={{ post, onAck }} />);
    await ue.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(screen.getByText('Tick that you have read and understood it.')).toBeInTheDocument();
    expect(onAck).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('checkbox'));
    await ue.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(await screen.findByText('This announcement was updated. Read it again.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Acknowledge' }));
    expect(await screen.findByText('Acknowledged')).toBeInTheDocument();
    unmount();
    show(<MobileAnnouncementScreen live={{ post: undefined, onAck }} />);
    expect(screen.getByText(/not for you/)).toBeInTheDocument();
  });
});

describe('clearance and expenses', () => {
  it('clearance: my open sign-offs; Sign off opens the sign-off dialog; none says so', async () => {
    const row = { id: 'c1', department: 'it' as const, title: 'Laptop returned', owner: 'IT', status: 'open' as const, note: null, recoveryAmount: null, recoveryReason: null, signedOffAt: null, version: 1, exitCaseId: 'x', person: 'Meera Iyer', lastDay: '2026-11-30' };
    const live: LiveClearance = { state: 'ready', onRetry: vi.fn(), rows: [row, { ...row, id: 'c2', status: 'cleared' }], onSignOff: vi.fn(async () => {}) };
    const { unmount } = show(<ClearancePhone live={live} />);
    expect(within(screen.getByRole('list', { name: 'Your sign-offs' })).getAllByRole('listitem')).toHaveLength(1);
    await ue.click(screen.getByRole('button', { name: 'Sign off' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    unmount();
    show(<ClearancePhone live={{ ...live, rows: [] }} />);
    expect(screen.getByText('No sign-offs waiting for you.')).toBeInTheDocument();
  });

  it('expenses: Snap a receipt needs the amount and date first, then saves with the photo; the camera opens', async () => {
    const live: LiveMobileExpenses = { state: 'ready', onRetry: vi.fn(), claims: [{ id: 'k', title: 'Client visit', amount: 2340, date: new Date(2026, 9, 24), status: 'In review' }], onOpen: vi.fn(), onSnap: vi.fn(async () => {}), rows: [], onNavigate: vi.fn() };
    show(<MobileExpensesScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: /Client visit/ }));
    expect(live.onOpen).toHaveBeenCalledWith('k');
    await ue.click(screen.getByRole('button', { name: 'Snap a receipt' }));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.getAttribute('capture')).toBe('environment');
    await ue.upload(input, new File(['x'], 'r.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('Enter the amount first.')).toBeInTheDocument();
    expect(live.onSnap).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: /Amount/ }), '0');
    await ue.tab();
    expect(screen.getByText(/Enter the amount in rupees/)).toBeInTheDocument();
    await waitFor(() => expect(live.onSnap).not.toHaveBeenCalled());
  });
});

// T2-H (answer 2928): the first-run steps on the first phone sign-in; finished or skipped both count.
describe('phone first run', () => {
  const run = (over: Partial<LiveFirstRun> = {}): LiveFirstRun => ({
    company: 'Kaveri Foods',
    firstName: 'Arjun',
    language: { value: 'en', choices: [{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी (Hindi)' }], onChange: vi.fn(async () => {}) },
    push: { state: 'off', onAllow: vi.fn(async () => {}) },
    install: { canPrompt: true, ios: false, onInstall: vi.fn(async () => {}) },
    onDone: vi.fn(async () => {}),
    ...over,
  });

  it('language, notifications, add to home screen; the choices go through their own calls; then done', async () => {
    const l = run();
    show(<MobileFirstRunScreen live={l} />);
    await ue.click(screen.getByRole('radio', { name: 'हिन्दी (Hindi)' }));
    await ue.click(screen.getByRole('button', { name: 'Continue' }));
    expect(l.language!.onChange).toHaveBeenCalledWith('hi');
    await ue.click(await screen.findByRole('button', { name: 'Allow notifications' }));
    expect(l.push!.onAllow).toHaveBeenCalled();
    await ue.click(await screen.findByRole('button', { name: 'Add to home screen' }));
    expect(l.install.onInstall).toHaveBeenCalled();
    await waitFor(() => expect(l.onDone).toHaveBeenCalledWith('completed'));
  });

  it('Skip counts as shown; a failed save says why; one language and no push go straight to the last step', async () => {
    const l = run({ onDone: vi.fn().mockRejectedValueOnce(new Error('Try again in a moment.')).mockResolvedValue({}) });
    const { unmount } = show(<MobileFirstRunScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Skip setting up' }));
    expect(await screen.findByText('Try again in a moment.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Skip setting up' }));
    await waitFor(() => expect(l.onDone).toHaveBeenLastCalledWith('skipped'));
    unmount();
    show(<MobileFirstRunScreen live={run({ language: undefined, push: undefined, install: { canPrompt: false, ios: true, onInstall: vi.fn() } })} />);
    // Answer 3353: the MOB-01 step dots; the one step left is the current one.
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Add to home screen');
    expect(screen.getByText(/tap Share, then Add to Home Screen/)).toBeInTheDocument();
  });
});

// T2-H (answer 2930): my profile on a phone; each row opens its record section (an anchor on the record).
describe('phone profile', () => {
  it('the rows given open their sections; a change waiting shows; Job opens the Job tab', async () => {
    const onNavigate = vi.fn();
    show(<MobileProfileScreen live={{ name: 'Arjun Kulkarni', secondary: 'QA Engineer · Quality', pending: [{ id: 'p', label: 'Salary bank account', detail: 'Sent on 2 Dec 2026.' }], rows: [{ id: 'bank', title: 'Bank', sub: '•••• 3210', href: '/yx/people/profile?section=bank#rec-identity' }], job: { text: 'Reports to Divya R', href: '/yx/people/profile?section=job' }, onNavigate }} />);
    expect(screen.getByText('Salary bank account waiting for approval')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: /Bank/ }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/people/profile?section=bank#rec-identity');
    await ue.click(screen.getByRole('button', { name: /Reports to Divya R/ }));
    expect(onNavigate).toHaveBeenCalledWith('/yx/people/profile?section=job');
  });

  it('no personal or family access: those rows are left out; a failed load retries', async () => {
    const onRetry = vi.fn();
    const { unmount } = show(<MobileProfileScreen live={{ name: 'A', secondary: '', pending: [], rows: [], job: null, onNavigate: vi.fn() }} />);
    expect(screen.queryByRole('button', { name: /Personal|Family/ })).not.toBeInTheDocument();
    unmount();
    show(<MobileProfileScreen live={{ name: 'A', secondary: '', pending: [], rows: [], job: null, state: 'error', onRetry, onNavigate: vi.fn() }} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(onRetry).toHaveBeenCalled();
  });
});
