import type { ReactElement } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { SavedScreen, SaveToggle, type LiveSaved } from './learn-saved-live';

const wrap = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const item = { kind: 'policy' as const, id: 'p1', title: 'POL-004 · Work from home', href: '/yx/desk/policies?policy=p1', savedAt: '2026-12-14T09:30:00Z' };
const live = (over: Partial<LiveSaved> = {}): LiveSaved => ({ state: 'ready', items: [item], onOpen: vi.fn(), onUnsave: vi.fn(async () => undefined), ...over });

describe('answer 3310 (4): Saved', () => {
  it('lists saved items; a row opens the item and Remove unsaves it with a toast', async () => {
    const l = live();
    wrap(<SavedScreen live={l} />);
    await userEvent.click(screen.getByText('POL-004 · Work from home'));
    expect(l.onOpen).toHaveBeenCalledWith(item);
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(l.onUnsave).toHaveBeenCalledWith(item);
    expect((await screen.findAllByText('Removed from Saved.'))[0]).toBeTruthy();
  });
  it('negative: nothing saved shows how to save; a load failure offers Try again', async () => {
    const { unmount } = wrap(<SavedScreen live={live({ items: [] })} />);
    expect(screen.getByText('Nothing saved yet')).toBeTruthy();
    unmount();
    const onRetry = vi.fn();
    wrap(<SavedScreen live={live({ state: 'error', onRetry })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
  });
  it('the toggle shows its state; a failed save says so and keeps the state', async () => {
    const onChange = vi.fn(async () => undefined);
    const { rerender } = wrap(<SaveToggle saved={false} onChange={onChange} />);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(btn);
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<ToastProvider><SaveToggle saved onChange={vi.fn(async () => { throw new Error('x'); })} /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Saved' }));
    await waitFor(() => expect(screen.getAllByText('Couldn’t remove it. Try again.')[0]).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Saved' }).getAttribute('aria-pressed')).toBe('true');
  });
});
