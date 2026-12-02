import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AssetAcknowledgePhone, type LiveAssetAcknowledge } from './assets';

// T2-H part 4: Me › My assets on a phone, the same acknowledge call (positive and negative).
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const row = { assignmentId: 'a1', name: 'Inspection tablet', category: 'Tablet', tag: 'KF-TAB-0044', serial: 'SN-1', issuedOn: '2026-09-22', condition: 'New', acknowledgedAt: null };
const live = (o: Partial<LiveAssetAcknowledge> = {}): LiveAssetAcknowledge => ({ state: 'ready', onRetry: vi.fn(), rows: [row], onAcknowledge: vi.fn(async () => {}), reportHref: '/yx/desk/help?new=1', ...o });

describe('AssetAcknowledgePhone (live)', () => {
  it('Acknowledge receipt calls the acknowledge API; an acknowledged one says when', async () => {
    const l = live();
    const { unmount } = render(<AssetAcknowledgePhone live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Acknowledge receipt' }));
    expect(l.onAcknowledge).toHaveBeenCalledWith(row);
    expect(screen.getByRole('link', { name: 'Report a problem' })).toHaveAttribute('href', '/yx/desk/help?new=1');
    unmount();
    render(<AssetAcknowledgePhone live={live({ rows: [{ ...row, acknowledgedAt: '2026-09-29T04:12:00Z' }] })} />);
    expect(screen.queryByRole('button', { name: 'Acknowledge receipt' })).not.toBeInTheDocument();
    expect(screen.getByText(/Acknowledged on 29 Sep 2026/)).toBeInTheDocument();
  });

  it('a refusal says why; nothing issued says so; a failed load retries', async () => {
    const onAcknowledge = vi.fn(async () => {
      throw new Error('This asset was taken back.');
    });
    const { unmount } = render(<AssetAcknowledgePhone live={live({ onAcknowledge })} />);
    await ue.click(screen.getByRole('button', { name: 'Acknowledge receipt' }));
    expect(await screen.findByText('This asset was taken back.')).toBeInTheDocument();
    unmount();
    const { unmount: u2 } = render(<AssetAcknowledgePhone live={live({ rows: [] })} />);
    expect(screen.getByText('No assets issued to you.')).toBeInTheDocument();
    u2();
    const onRetry = vi.fn();
    render(<AssetAcknowledgePhone live={live({ state: 'error', rows: null, onRetry })} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(onRetry).toHaveBeenCalled();
  });
});
