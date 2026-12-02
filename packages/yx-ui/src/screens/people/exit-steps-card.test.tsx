import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ExitStepsCard, type ExitSteps } from './exits';

// 3015: the leaver's clearance and assets to return on the desk resignation page, read only.
const STEPS: ExitSteps = {
  clearance: [
    { id: 'c1', department: 'it', title: 'Return the laptop', status: 'cleared', doneOn: '2026-10-20' },
    { id: 'c2', department: 'finance', title: 'Settle the travel advance', status: 'open', doneOn: null },
    { id: 'c3', department: 'admin', title: 'Parking pass', status: 'waived', doneOn: '2026-10-21' },
  ],
  assets: [{ id: 'a1', name: 'MacBook Air 13', tag: 'KF-LT-0231', category: 'Laptop' }],
};

describe('3015 ExitStepsCard', () => {
  it('each step with its team and status, how many are done, and the assets', () => {
    render(<ExitStepsCard steps={STEPS} />);
    expect(screen.getByText('Exit clearance: 2 of 3 done. Each team signs off its own step.')).toBeInTheDocument();
    const steps = screen.getByRole('table', { name: 'Exit clearance' });
    expect(within(steps).getByText('Finance')).toBeInTheDocument();
    expect(within(steps).getByText('Open')).toBeInTheDocument();
    expect(within(steps).getByText('Done 20 Oct 2026')).toBeInTheDocument();
    expect(within(steps).getByText('Not needed')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Assets to return' })).getByText('KF-LT-0231')).toBeInTheDocument();
  });

  it('negative: read only (no buttons or fields); nothing yet says so', () => {
    const { container, unmount } = render(<ExitStepsCard steps={STEPS} />);
    expect(container.querySelectorAll('button, input, textarea, select')).toHaveLength(0);
    unmount();
    render(<ExitStepsCard steps={{ clearance: [], assets: [] }} />);
    expect(screen.getByText('HR adds the clearance steps once your resignation is accepted.')).toBeInTheDocument();
    expect(screen.getByText('Nothing to return.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
