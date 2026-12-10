import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { IdReviewQueueScreen } from './live';
import type { LiveIdReview, LiveIdReviewItem } from './id-review-live';

const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const ITEM: LiveIdReviewItem = { id: 'r1', candidate: 'Sanjay Chatterjee', test: 'Java L2', reason: 'Asked for a manual identity check', since: '2026-12-09T05:30:00.000Z', status: 'pending' };
const live = (o: Partial<LiveIdReview> = {}): LiveIdReview => ({
  state: 'ready',
  onRetry: () => undefined,
  items: [ITEM],
  onClear: vi.fn().mockResolvedValue(undefined),
  onPropose: vi.fn().mockResolvedValue(undefined),
  onConfirm: vi.fn().mockResolvedValue(undefined),
  onSendBack: vi.fn().mockResolvedValue(undefined),
  ...o,
});
const REASON = 'Matched the admit card on video';

describe('PRC-24 ID review queue (live, part 3)', () => {
  it('one reviewer clears a check with a reason', async () => {
    const l = live();
    wrap(<IdReviewQueueScreen live={l} />);
    const box = screen.getByRole('region', { name: 'ID check for Sanjay Chatterjee' });
    expect(within(box).getByText('Who checked, when, and the decision. ID photos and numbers are never kept.')).toBeTruthy();
    await userEvent.type(within(box).getByRole('textbox'), REASON);
    await userEvent.click(within(box).getByRole('button', { name: 'Clear identity' }));
    expect(l.onClear).toHaveBeenCalledWith('r1', REASON);
    expect((await screen.findAllByText('Identity cleared')).length).toBeGreaterThan(0);
  });

  it('negative: no reason, no decision; the proposer cannot confirm their own refusal', async () => {
    const { unmount } = wrap(<IdReviewQueueScreen live={live()} />);
    expect(screen.getByRole('button', { name: 'Clear identity' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Propose refusal' })).toBeDisabled();
    unmount();
    wrap(<IdReviewQueueScreen live={live({ items: [{ ...ITEM, status: 'refusal_proposed', proposal: { by: 'You', reason: 'Face did not match the photo', mine: true } }] })} />);
    expect(screen.getByText(/A second reviewer must confirm/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm refusal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear identity' })).toBeNull();
  });

  it('a second reviewer confirms or sends back a proposed refusal', async () => {
    const l = live({ items: [{ ...ITEM, status: 'refusal_proposed', proposal: { by: 'Divya', reason: 'Face did not match the photo', mine: false } }] });
    wrap(<IdReviewQueueScreen live={l} />);
    expect(screen.getByRole('button', { name: 'Send back' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm refusal' }));
    expect(l.onConfirm).toHaveBeenCalledWith('r1');
  });

  it('answer 3222: an open check shows the transient photo; none means no picture at all', () => {
    const { container, unmount } = wrap(<IdReviewQueueScreen live={live()} />);
    expect(container.querySelector('img')).toBeNull();
    unmount();
    wrap(<IdReviewQueueScreen live={live({ items: [{ ...ITEM, photo: 'data:image/png;base64,AAAA' }] })} />);
    expect(screen.getByRole('img', { name: 'ID photo (deleted when you decide)' })).toBeTruthy();
  });

  it('answer 3221: a phone check-in may be asked again with a reason', async () => {
    const onAskAgain = vi.fn().mockResolvedValue(undefined);
    wrap(<IdReviewQueueScreen live={live({ items: [{ ...ITEM, source: 'phone', reason: 'Phone check-in: photo ID and selfie' }], onAskAgain })} />);
    const box = screen.getByRole('region', { name: 'ID check for Sanjay Chatterjee' });
    await userEvent.type(within(box).getByRole('textbox'), 'The ID photo is too dark to read');
    await userEvent.click(within(box).getByRole('button', { name: 'Ask again' }));
    expect(onAskAgain).toHaveBeenCalledWith('r1', 'The ID photo is too dark to read');
  });

  it('negative: a manual check is never asked again (no photos to retake)', () => {
    wrap(<IdReviewQueueScreen live={live({ onAskAgain: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: 'Ask again' })).toBeNull();
  });

  it('negative: view only without the decide key; empty and error states', () => {
    const { unmount } = wrap(<IdReviewQueueScreen live={live({ onClear: undefined, onPropose: undefined, onConfirm: undefined, onSendBack: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Clear identity' })).toBeNull();
    unmount();
    const r = wrap(<IdReviewQueueScreen live={live({ items: [] })} />);
    expect(screen.getByText('No identity checks waiting.')).toBeTruthy();
    r.unmount();
    wrap(<IdReviewQueueScreen live={live({ state: 'error' })} />);
    expect(screen.getByText("We couldn't load the ID review queue.")).toBeTruthy();
  });
});
