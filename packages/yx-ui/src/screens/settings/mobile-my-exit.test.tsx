import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MobileMyExitScreen, type LiveMobileMyExit, type MyExitSummary } from './mobile-me';

// 2994: My exit on a phone, live and read only.
const EXIT: NonNullable<MyExitSummary['exit']> = {
  status: 'accepted',
  submittedOn: '2026-08-31',
  lastDay: '2026-10-30',
  interview: 'sent',
  clearance: [
    { id: 'c1', department: 'it', title: 'Return the laptop', status: 'cleared', doneOn: '2026-09-25' },
    { id: 'c2', department: 'finance', title: 'Settle the travel advance', status: 'open', doneOn: null },
  ],
  assets: [{ id: 'a1', name: 'MacBook Air 13', tag: 'KF-LT-0231', category: 'Laptop' }],
};
const liveOf = (over: Partial<LiveMobileMyExit> = {}): LiveMobileMyExit => ({ state: 'ready', onRetry: vi.fn(), data: { today: '2026-09-29', exit: EXIT }, resignationHref: '/yx/me/resignation', interviewHref: '/yx/me/exit-interview', onNavigate: vi.fn(), ...over });

describe('2994 My exit (phone, live)', () => {
  it('shows the status, days left, clearance done and open, and the assets to return', async () => {
    const u = userEvent.setup();
    const live = liveOf();
    render(<MobileMyExitScreen live={live} />);
    expect(screen.getByText('Resignation accepted')).toBeInTheDocument();
    expect(screen.getByText('Last working day 30 Oct 2026 · 31 days left')).toBeInTheDocument();
    expect(screen.getByText('Exit clearance · 1 of 2 done')).toBeInTheDocument();
    const clearance = screen.getByRole('list', { name: 'Exit clearance' });
    expect(within(clearance).getByText('Finance · waiting')).toBeInTheDocument();
    expect(within(clearance).getByText('IT · done 25 Sep 2026')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Assets to return' })).getByText('Laptop · KF-LT-0231')).toBeInTheDocument();
    await u.click(screen.getByText('Exit interview'));
    expect(live.onNavigate).toHaveBeenCalledWith('/yx/me/exit-interview');
  });

  it('negative: nothing can be changed here: no inputs or action buttons in the clearance and assets', () => {
    render(<MobileMyExitScreen live={liveOf()} />);
    for (const name of ['Exit clearance', 'Assets to return']) {
      const list = screen.getByRole('list', { name });
      expect(within(list).queryAllByRole('button')).toHaveLength(0);
      expect(within(list).queryAllByRole('textbox')).toHaveLength(0);
    }
  });

  it('negative: not resigned, no record, and a load failure', () => {
    const { unmount } = render(<MobileMyExitScreen live={liveOf({ data: { today: '2026-09-29', exit: null } })} />);
    expect(screen.getByText('You have not resigned.')).toBeInTheDocument();
    unmount();
    const r = render(<MobileMyExitScreen live={liveOf({ state: 'no-record', data: null })} />);
    expect(screen.getByText('You have no employee record here.')).toBeInTheDocument();
    r.unmount();
    render(<MobileMyExitScreen live={liveOf({ state: 'error', data: null })} />);
    expect(screen.getByText("We couldn't load your exit.")).toBeInTheDocument();
  });
});
