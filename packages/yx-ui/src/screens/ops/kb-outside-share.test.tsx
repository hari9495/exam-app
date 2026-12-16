import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { OutsideShareCard, SharedItemScreen, type LiveOutsideShare } from './kb-outside-share';

// Answer 3310 (1): outside links.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const live = (over: Partial<LiveOutsideShare> = {}): LiveOutsideShare => ({
  maxDays: 7,
  links: [{ id: 'l1', gate: 'password', email: null, expiresAt: '2026-12-23T10:00:00Z', opens: 1, lastOpenedAt: null, createdAt: '2026-12-16T08:00:00Z', mine: true }],
  onCreate: vi.fn(async () => ({ url: 'https://x.test/yx/share/o/t', expiresAt: '2026-12-23T10:00:00Z' })),
  onStop: vi.fn(async () => undefined),
  ...over,
});
const GATE = { title: 'Fire exits', expiresAt: '2026-12-23T10:00:00Z' };

describe('share outside', () => {
  it('a writer makes a 7-day password link (30 days is not offered above the company maximum), sees it once, and stops a link', async () => {
    const s = live();
    show(<OutsideShareCard share={s} what="article" />);
    await ue.click(screen.getByRole('button', { name: 'Stop sharing' }));
    expect(s.onStop).toHaveBeenCalledWith('l1');
    await ue.click(screen.getByRole('button', { name: 'Share outside' }));
    expect(screen.queryByRole('radio', { name: '30 days' })).not.toBeInTheDocument();
    await ue.type(screen.getByLabelText(/^Password/), 'long-enough-pass');
    await ue.click(screen.getByRole('button', { name: 'Make link' }));
    expect(s.onCreate).toHaveBeenCalledWith({ days: 7, password: 'long-enough-pass' });
    expect(await screen.findByDisplayValue('https://x.test/yx/share/o/t')).toBeInTheDocument();
  });

  it('negative: a short password and a bad email are refused before sending; a server refusal shows', async () => {
    const s = live({ onCreate: vi.fn(async () => Promise.reject(new Error('Sharing outside the company is turned off in Help settings.'))) });
    show(<OutsideShareCard share={s} what="policy" />);
    await ue.click(screen.getByRole('button', { name: 'Share outside' }));
    await ue.type(screen.getByLabelText(/^Password/), 'short');
    await ue.click(screen.getByRole('button', { name: 'Make link' }));
    expect(screen.getByText('Use 10 to 128 characters')).toBeInTheDocument();
    await ue.click(screen.getByRole('radio', { name: 'A code by email' }));
    await ue.type(screen.getByLabelText(/^Their email/), 'nobody');
    await ue.click(screen.getByRole('button', { name: 'Make link' }));
    expect(screen.getByText('Enter the email address of the person you share with')).toBeInTheDocument();
    expect(s.onCreate).not.toHaveBeenCalled();
    await ue.clear(screen.getByLabelText(/^Their email/));
    await ue.type(screen.getByLabelText(/^Their email/), 'a@outside.test');
    await ue.click(screen.getByRole('button', { name: 'Make link' }));
    expect(await screen.findByText('Sharing outside the company is turned off in Help settings.')).toBeInTheDocument();
  });

  it('the outsider opens with an emailed code; a wrong code and an expired link say so', async () => {
    const onCode = vi.fn(async () => undefined);
    const onOpen = vi.fn(async (p: { code?: string }) => {
      if (p.code !== '123456') throw new Error('That code is not right or has expired. Ask for a new one.');
      return { title: 'Fire exits', kind: 'article' as const, expiresAt: GATE.expiresAt, bodyHtml: '<p>Use the stairs.</p>' };
    });
    const { unmount } = show(<SharedItemScreen state="ready" view={{ ...GATE, gate: 'email', email: 'a••@x.test' }} onCode={onCode} onOpen={onOpen} />);
    await ue.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(onCode).toHaveBeenCalled();
    await ue.type(screen.getByLabelText(/^Code/), '12');
    await ue.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByText('Enter the 6-digit code')).toBeInTheDocument();
    await ue.type(screen.getByLabelText(/^Code/), '3450');
    await ue.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('That code is not right or has expired. Ask for a new one.')).toBeInTheDocument();
    await ue.clear(screen.getByLabelText(/^Code/));
    await ue.type(screen.getByLabelText(/^Code/), '123456');
    await ue.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('Use the stairs.')).toBeInTheDocument();
    unmount();
    show(<SharedItemScreen state="not-found" view={null} onCode={onCode} onOpen={onOpen} />);
    expect(screen.getByText('This link has expired or was stopped.')).toBeInTheDocument();
  });
});
