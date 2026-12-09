import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveDsarScreen, type LiveDsar, type LiveDsarRecord } from './dsar-live';
import { MyDataScreen, type LiveMyData } from '../people/selfservice';

const ROW = { id: 'r1', ref: 'DSR-26-0001', kind: 'access', principal: 'Arjun Kulkarni', channel: 'me_privacy', receivedAt: '2026-11-02T05:00:00Z', dueOn: '2026-11-17', status: 'collecting', outcome: null, assignee: null, principalKind: 'employee' };
const REC: LiveDsarRecord = { ...ROW, version: 1, note: 'Please send my data.', identity: { method: 'signed_in', by: null, at: '2026-11-02T05:00:00Z' }, extendedTo: null, refusalReason: null, canRefuse: false, items: [{ id: 'i1', module: 'people', action: 'include', state: 'todo', keptReason: null, records: 1, corrected: null }], activity: [], canDownloadAnswer: false };
const live = (over: Partial<LiveDsar> = {}): LiveDsar => ({ state: 'ready', onRetry: () => {}, enabled: true, today: '2026-11-10', rows: [ROW], onOpen: () => {}, ...over });

describe('DSAR part 1 (PLT-27) live', () => {
  it('lists requests and opens one; logging is offered only when switched on', async () => {
    const u = userEvent.setup();
    const onOpen = vi.fn();
    const { unmount } = render(<LiveDsarScreen view="list" live={live({ onOpen, onLog: async () => {} })} />);
    await u.click(screen.getByText('DSR-26-0001'));
    expect(onOpen).toHaveBeenCalledWith('r1');
    expect(screen.getByRole('button', { name: 'Log a request' })).toBeInTheDocument();
    unmount();
    render(<LiveDsarScreen view="list" live={live({ enabled: false, onLog: async () => {} })} />);
    expect(screen.getByText('Data requests are switched off')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log a request' })).not.toBeInTheDocument();
  });

  it('shows no access without the key', () => {
    render(<LiveDsarScreen view="list" live={live({ state: 'no-access' })} />);
    expect(screen.getByText(/Privacy Officer template/)).toBeInTheDocument();
  });

  it('record: a kept item needs a reason; refuse only for the second person', async () => {
    const u = userEvent.setup();
    const onItem = vi.fn(async () => {});
    const { unmount } = render(<LiveDsarScreen view="record" live={live({ record: REC, onItem, onRefuse: async () => {}, onReady: async () => {} })} />);
    expect(screen.queryByRole('button', { name: 'Refuse' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark answer ready' })).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Start/ }));
    const dialog = await screen.findByRole('dialog');
    await u.click(within(dialog).getByRole('radio', { name: 'Kept or blocked' }));
    await u.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onItem).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Say why it is kept or cannot be done.')).toBeInTheDocument();
    await u.type(within(dialog).getByRole('textbox'), 'Kept by law');
    await u.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onItem).toHaveBeenCalledWith('i1', 'blocked', 'Kept by law', undefined);
    unmount();
    render(<LiveDsarScreen view="record" live={live({ record: { ...REC, canRefuse: true }, onRefuse: async () => {} })} />);
    expect(screen.getByRole('button', { name: 'Refuse' })).toBeInTheDocument();
  });

  it('a logged request waits for identity: no due date, Documents checked offered', () => {
    render(<LiveDsarScreen view="record" live={live({ record: { ...REC, channel: 'logged_by_officer', status: 'verifying_identity', dueOn: null, identity: null }, onIdentity: async () => {} })} />);
    expect(screen.getByText('When identity is verified')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Documents checked' })).toBeInTheDocument();
  });
});

describe('DSAR part 2 (PLT-27) live', () => {
  const MODS = [
    { id: 'm1', module: 'leave', action: 'include', state: 'todo', keptReason: null, records: 3, corrected: null },
    { id: 'm2', module: 'assistant', action: 'include', state: 'todo', keptReason: null, records: null, corrected: null },
  ];

  it('one row per module with what was found; by hand when it cannot be counted', () => {
    render(<LiveDsarScreen view="record" live={live({ record: { ...REC, items: MODS } })} />);
    expect(screen.getByText('Leave requests')).toBeInTheDocument();
    expect(screen.getByText('3 records found')).toBeInTheDocument();
    expect(screen.getByText('Ask YukthiX history')).toBeInTheDocument();
    expect(screen.getByText('Collected by hand')).toBeInTheDocument();
  });

  it('a correction row needs what was corrected before it is done', async () => {
    const u = userEvent.setup();
    const onItem = vi.fn(async () => {});
    const fix = { ...REC, kind: 'correction', items: [{ ...MODS[0]!, action: 'correct' }] };
    render(<LiveDsarScreen view="record" live={live({ record: fix, onItem })} />);
    await u.click(screen.getByRole('button', { name: /Start/ }));
    const dialog = await screen.findByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onItem).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Say what was corrected.')).toBeInTheDocument();
    await u.type(within(dialog).getByRole('textbox'), 'Leave on 3 Nov 2026 was half a day, not a full day');
    await u.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(onItem).toHaveBeenCalledWith('m1', 'done', undefined, 'Leave on 3 Nov 2026 was half a day, not a full day');
  });

  it('a former employee: identity by documents, and the officer downloads the answer only when allowed', async () => {
    const u = userEvent.setup();
    const onDownloadAnswer = vi.fn(async () => {});
    const gone = { ...REC, principalKind: 'former_employee', status: 'response_ready', identity: null };
    const { unmount } = render(<LiveDsarScreen view="record" live={live({ record: { ...gone, canDownloadAnswer: true }, onDownloadAnswer })} />);
    expect(screen.getByText(/Former employee/)).toBeInTheDocument();
    expect(screen.getByText('Check their documents')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Download answer' }));
    expect(onDownloadAnswer).toHaveBeenCalledWith('pdf');
    unmount();
    render(<LiveDsarScreen view="record" live={live({ record: gone, onDownloadAnswer })} />);
    expect(screen.queryByRole('button', { name: 'Download answer' })).not.toBeInTheDocument();
  });
});

describe('DSAR part 3 (PLT-27) live', () => {
  const ERASE = [
    { id: 'e1', module: 'people', action: 'erase', state: 'todo', keptReason: null, records: 1, corrected: null, step: 'erase' as const, plan: 'Aadhaar number; name and job record kept for pay and tax records.' },
    { id: 'e2', module: 'leave', action: 'erase', state: 'todo', keptReason: null, records: 1, corrected: null, step: 'keep' as const, plan: 'Kept by law until 2032-03-31: Statutory registers.' },
    { id: 'e3', module: 'learning', action: 'erase', state: 'todo', keptReason: null, records: null, corrected: null, step: 'by_hand' as const, plan: null },
  ];
  const GONE: LiveDsarRecord = { ...REC, kind: 'erasure', principalKind: 'former_employee', assignee: 'Lakshmi', items: ERASE, erasure: { hold: null, canRun: true } };

  it('the second person runs the erasure after typing the reference; the log says what goes and what is kept until when', async () => {
    const u = userEvent.setup();
    const onErase = vi.fn(async () => {});
    render(<LiveDsarScreen view="record" live={live({ record: GONE, onErase, onItem: async () => {} })} />);
    expect(screen.getByText('Run erasure: Aadhaar number; name and job record kept for pay and tax records.')).toBeInTheDocument();
    const log = screen.getByRole('table', { name: 'Erasure log' });
    expect(within(log).getByText('Kept by law until 2032-03-31: Statutory registers.')).toBeInTheDocument();
    expect(within(log).getByText('To keep')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Run erasure' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Erase data for Arjun Kulkarni?')).toBeInTheDocument();
    expect(within(dialog).getByText(/Erases 1 data group\./)).toBeInTheDocument();
    // Negative: nothing runs until the reference is typed exactly.
    expect(within(dialog).getByRole('button', { name: 'Erase data' })).toBeDisabled();
    await u.type(within(dialog).getByRole('textbox'), 'DSR-26-0001');
    await u.click(within(dialog).getByRole('button', { name: 'Erase data' }));
    expect(onErase).toHaveBeenCalledTimes(1);
  });

  it('negative: the handler gets no Run erasure; a Run erasure row is not marked by hand; a legal hold says so', async () => {
    const u = userEvent.setup();
    const onItem = vi.fn(async () => {});
    const { unmount } = render(<LiveDsarScreen view="record" live={live({ record: { ...GONE, erasure: { hold: null, canRun: false } }, onErase: async () => {}, onItem })} />);
    expect(screen.queryByRole('button', { name: 'Run erasure' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /Start People/ }));
    expect(screen.getByText('Run erasure does this one')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // A by-hand row still opens the item dialog.
    await u.click(screen.getByRole('button', { name: /Start Learning/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    unmount();
    render(<LiveDsarScreen view="record" live={live({ record: { ...GONE, erasure: { hold: 'CASE-26-004', canRun: false } }, onErase: async () => {} })} />);
    expect(screen.getByText(/Case CASE-26-004: nothing can be erased/)).toBeInTheDocument();
  });

  it('answer 3208: a code to the contact on record, then the code read back; no code field before it is sent', async () => {
    const u = userEvent.setup();
    const onSendCode = vi.fn(async () => 'g•••@mail.test');
    const onCheckCode = vi.fn(async () => {});
    const waiting = { ...GONE, kind: 'access', status: 'verifying_identity', identity: null, dueOn: null, erasure: null, identityCode: { email: 'g•••@mail.test', phone: null } };
    render(<LiveDsarScreen view="record" live={live({ record: waiting, onSendCode, onCheckCode, onIdentity: async () => {} })} />);
    expect(screen.getByText('Send a code to their contact, or check documents')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Send a code' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Send to: Email g•••@mail.test')).toBeInTheDocument();
    expect(within(dialog).queryByText('Code they read to you')).not.toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Send code' }));
    expect(onSendCode).toHaveBeenCalledWith('email');
    // Negative: confirming without six digits says what is missing.
    await u.click(within(dialog).getByRole('button', { name: 'Confirm identity' }));
    expect(onCheckCode).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Enter the 6-digit code they read to you.')).toBeInTheDocument();
    await u.type(within(dialog).getByLabelText(/Code they read to you/), '482913');
    await u.click(within(dialog).getByRole('button', { name: 'Confirm identity' }));
    expect(onCheckCode).toHaveBeenCalledWith('482913');
  });

  it('negative: no contact on record (or an employee) gets no code button', () => {
    render(<LiveDsarScreen view="record" live={live({ record: { ...GONE, status: 'verifying_identity', identity: null, identityCode: { email: null, phone: null } }, onSendCode: async () => '', onCheckCode: async () => {} })} />);
    expect(screen.queryByRole('button', { name: 'Send a code' })).not.toBeInTheDocument();
    expect(screen.getByText('Check their documents')).toBeInTheDocument();
  });
});

describe('Me › Privacy › My requests', () => {
  const base: LiveMyData = { state: 'ready', onRetry: () => {}, log: { enabled: true, company: 'Kaveri Textiles', entries: [] } as unknown as LiveMyData['log'], onDownload: async () => {} };
  const reqs = { enabled: true, officerContact: 'privacy@example.test', requests: [{ id: 'q1', ref: 'DSR-26-0002', kind: 'access', status: 'response_ready', outcome: null, receivedAt: '2026-11-02T05:00:00Z', dueOn: '2026-11-17', canConfirm: false, canDownload: true }], onAsk: vi.fn(async () => {}), onConfirm: vi.fn(async () => {}), onAnswer: vi.fn(async () => {}) };

  it('asks for a choice before sending, and downloads a ready answer', async () => {
    const u = userEvent.setup();
    render(<MyDataScreen tab="requests" live={{ ...base, requests: reqs }} />);
    await u.click(screen.getByRole('button', { name: /Download answer/ }));
    expect(reqs.onAnswer).toHaveBeenCalledWith('q1', 'pdf');
    await u.click(screen.getByRole('button', { name: 'Make a data request' }));
    const dialog = await screen.findByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: /Send/ }));
    expect(reqs.onAsk).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Choose what you are asking for.')).toBeInTheDocument();
  });

  it('switched off: the officer contact, no request button', () => {
    render(<MyDataScreen tab="requests" live={{ ...base, requests: { ...reqs, enabled: false, requests: [] } }} />);
    expect(screen.getByText(/privacy@example.test/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make a data request' })).not.toBeInTheDocument();
  });
});
