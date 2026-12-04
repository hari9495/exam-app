import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { JobsErrorsScreen } from './growth-screens';
import type { LiveErrorRow, LiveJobsErrors } from './jobs-live';

// Workflow runner part 4: PLT-38 Jobs & errors, live.
const JOB_ROWS: LiveErrorRow[] = [
  { id: 'r1', kind: 'Automation', source: 'Workflow: Lead approves', record: 'IT-1001', error: 'No one can approve the step "Reporting manager".', attempts: 1, nextRetry: null, owner: 'Lakshmi Venkatesan', ageHours: 2, retry: true, noRetry: null, skip: true, runId: 'r1' },
  { id: 'r2', kind: 'Automation', source: 'Workflow: Tell the leads', record: null, error: 'It failed.', attempts: 1, nextRetry: null, owner: null, ageHours: 5, retry: false, noRetry: 'This step is not safe to run twice (for example, it sends a message), so it is not retried.', skip: true, runId: 'r2' },
  { id: 'r3', kind: 'Automation', source: 'Workflow: Printer tickets', record: 'IT-1003', error: 'A step failed. It is tried again by itself.', attempts: 2, nextRetry: '2026-12-04T05:10:00Z', owner: null, ageHours: 0, retry: false, noRetry: null, skip: false, runId: 'r3' },
];
const liveOf = (over: Partial<LiveJobsErrors> = {}): LiveJobsErrors => ({ state: 'ready', onRetry: vi.fn(), rows: JOB_ROWS, onRetryJob: vi.fn().mockResolvedValue(undefined), onSkip: vi.fn().mockResolvedValue(undefined), onOpenRun: vi.fn(), ...over });

describe('Jobs & errors (live, PLT-38)', () => {
  it('lists failures with the reason, never a private record; Retry where offered; Retry all retryable; Skip with a reason; open the run', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = liveOf();
    render(<JobsErrorsScreen live={live} />);
    expect(screen.getByText('3 open · 1 can be retried')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Jobs and errors' });
    expect(within(table).getByText('Not shown')).toBeInTheDocument();
    expect(within(table).getByText(/not safe to run twice/)).toBeInTheDocument();
    // Not safe to repeat or waiting for its own retry: no Retry button (the reason says why).
    expect(screen.queryByRole('button', { name: 'Retry Workflow: Tell the leads' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry Workflow: Printer tickets' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skip Workflow: Printer tickets' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Retry Workflow: Lead approves' }));
    await waitFor(() => expect(live.onRetryJob).toHaveBeenCalledWith('r1'));
    await u.click(screen.getByRole('button', { name: 'Retry all retryable' }));
    await waitFor(() => expect(live.onRetryJob).toHaveBeenCalledTimes(2));
    await u.click(screen.getByRole('button', { name: 'Skip Workflow: Tell the leads' }));
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Skip with reason' }));
    expect(within(dialog).getByText(/Say why, in at least 5 characters/)).toBeInTheDocument();
    expect(live.onSkip).not.toHaveBeenCalled();
    await u.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'Fixed by hand');
    await u.click(within(dialog).getByRole('button', { name: 'Skip with reason' }));
    await waitFor(() => expect(live.onSkip).toHaveBeenCalledWith('r2', 'Fixed by hand'));
    await u.click(screen.getByRole('button', { name: 'More actions for Workflow: Lead approves' }));
    await u.click(await screen.findByRole('menuitem', { name: 'Open the run' }));
    expect(live.onOpenRun).toHaveBeenCalledWith('r1');
  });

  it('negative: a refused retry says why; nothing retryable disables Retry all; no failures; no access', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r = render(<JobsErrorsScreen live={liveOf({ onRetryJob: vi.fn().mockRejectedValue(new Error('Only a failed run is retried. Reload the list.')) })} />);
    await u.click(screen.getByRole('button', { name: 'Retry Workflow: Lead approves' }));
    expect(await screen.findByText('Only a failed run is retried. Reload the list.')).toBeInTheDocument();
    r.unmount();
    const none = render(<JobsErrorsScreen live={liveOf({ rows: JOB_ROWS.filter((x) => !x.retry) })} />);
    expect(screen.getByRole('button', { name: 'Retry all retryable' })).toBeDisabled();
    none.unmount();
    const empty = render(<JobsErrorsScreen live={liveOf({ rows: [] })} />);
    expect(screen.getByText('No failures. Everything ran.')).toBeInTheDocument();
    empty.unmount();
    render(<JobsErrorsScreen live={liveOf({ state: 'no-access' })} />);
    expect(screen.queryByRole('table')).toBeNull();
  });
});
