import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { KbEditorScreen } from './helpdesk';
import { liveKb } from './helpdesk-kb-live-samples';

// Answer 3310 (5) and (6): the space's activity counts in the header, and the article list as CSV.
const ue = userEvent.setup({ pointerEventsCheck: 0 });

describe('knowledge activity and export', () => {
  it('shows the counts (nobody named) and Export CSV downloads', async () => {
    const onExport = vi.fn(async () => undefined);
    render(<ToastProvider><KbEditorScreen live={liveKb({ onExport, activity: { days: 90, views: 120, searches: 40, solved: 6, helpful: 9, notHelpful: 2 } })} /></ToastProvider>);
    expect(screen.getByText(/last 90 days: 120 views, 40 searches, 6 solved, 9 helpful, 2 not helpful/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(onExport).toHaveBeenCalled();
  });

  it('negative: without the export there is no button; a failed export says why', async () => {
    const { unmount } = render(<ToastProvider><KbEditorScreen live={liveKb()} /></ToastProvider>);
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
    unmount();
    render(<ToastProvider><KbEditorScreen live={liveKb({ onExport: vi.fn(async () => { throw new Error('You cannot export this list.'); }) })} /></ToastProvider>);
    await ue.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect((await screen.findAllByText('You cannot export this list.'))[0]).toBeInTheDocument();
  });
});
