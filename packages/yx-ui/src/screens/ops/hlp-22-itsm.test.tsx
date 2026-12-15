import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { ProblemRecordScreen, type LiveProblemRecord } from './hlp-22-itsm';

// Answer 3328: a problem's workaround is written in the editor (formatting only): positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const setRich = async (el: HTMLElement, html: string) => {
  await waitFor(() => expect((el as unknown as { editor?: unknown }).editor).toBeTruthy());
  await act(() => {
    (el as unknown as { editor: { commands: { setContent: (h: string, o: { emitUpdate: boolean }) => void } } }).editor.commands.setContent(html, { emitUpdate: true });
  });
};

const live = (p: Partial<LiveProblemRecord> = {}): LiveProblemRecord => ({
  version: 1,
  closingReply: '',
  article: null,
  banner: false,
  spaces: [],
  changes: [],
  can: { work: true, close: true, publicArticle: false },
  onLink: vi.fn(),
  onSave: vi.fn(),
  onKnownError: vi.fn().mockResolvedValue({}),
  onFix: vi.fn(),
  onRaiseChange: vi.fn(),
  onClose: vi.fn(),
  onBack: vi.fn(),
  ...p,
});

const PROBLEM = { id: 'p2', number: 'PRB-5', title: 'VPN disconnects on Fridays', state: 'investigating' as const, incidents: 4, owner: 'Farah Khan', openedOn: new Date(2026, 8, 22), cause: null };

describe('problem workaround (rich text)', () => {
  it('a formatted workaround is sent as written; under 10 or over 4,000 characters of words is refused', async () => {
    const l = live();
    render(<ToastProvider><ProblemRecordScreen problem={PROBLEM} incidents={[]} workaround="" live={l} /></ToastProvider>);
    const box = screen.getByRole('textbox', { name: /What people can do until it is fixed/ });
    await setRich(box, '<p><strong>Short</strong></p>');
    await ue.click(screen.getByRole('button', { name: 'Mark as known error' }));
    expect(l.onKnownError).not.toHaveBeenCalled();
    expect(screen.getAllByText('Say what people can do until it is fixed (at least 10 characters).').length).toBeGreaterThan(0);
    await setRich(box, `<p>${'x'.repeat(4001)}</p>`);
    await ue.click(screen.getByRole('button', { name: 'Mark as known error' }));
    expect(l.onKnownError).not.toHaveBeenCalled();
    expect(screen.getAllByText('Keep the workaround to 4,000 characters.').length).toBeGreaterThan(0);
    await setRich(box, '<p>Reconnect the VPN from <strong>Settings</strong>.</p>');
    await ue.click(screen.getByRole('button', { name: 'Mark as known error' }));
    await waitFor(() => expect(l.onKnownError).toHaveBeenCalledWith(expect.objectContaining({ workaround: '<p>Reconnect the VPN from <strong>Settings</strong>.</p>' })));
  });

  it('a plain workaround saved before shows its words and is sent unchanged', async () => {
    const l = live();
    render(<ToastProvider><ProblemRecordScreen problem={PROBLEM} incidents={[]} knownError workaround="Restart the VPN client after 6 pm." live={l} /></ToastProvider>);
    expect(screen.getByRole('textbox', { name: /What people can do until it is fixed/ })).toHaveTextContent('Restart the VPN client after 6 pm.');
    await ue.click(screen.getByRole('button', { name: 'Save the workaround' }));
    await waitFor(() => expect(l.onKnownError).toHaveBeenCalledWith(expect.objectContaining({ workaround: 'Restart the VPN client after 6 pm.' })));
  });
});
