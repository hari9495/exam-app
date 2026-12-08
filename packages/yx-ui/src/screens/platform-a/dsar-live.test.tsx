import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveDsarScreen, type LiveDsar, type LiveDsarRecord } from './dsar-live';
import { MyDataScreen, type LiveMyData } from '../people/selfservice';

const ROW = { id: 'r1', ref: 'DSR-26-0001', kind: 'access', principal: 'Arjun Kulkarni', channel: 'me_privacy', receivedAt: '2026-11-02T05:00:00Z', dueOn: '2026-11-17', status: 'collecting', outcome: null, assignee: null };
const REC: LiveDsarRecord = { ...ROW, version: 1, note: 'Please send my data.', identity: { method: 'signed_in', by: null, at: '2026-11-02T05:00:00Z' }, extendedTo: null, refusalReason: null, canRefuse: false, items: [{ id: 'i1', module: 'people', action: 'include', state: 'todo', keptReason: null }], activity: [] };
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
    expect(onItem).toHaveBeenCalledWith('i1', 'blocked', 'Kept by law');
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
