import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CandidateAppScreen } from './candidate';
import { livePortal } from './delivery-live-samples';
import { LIVE_RESULT } from './runner-live-samples';

// Answer 3336 (PRC-31): the candidate app is the phone view of the live candidate pages, inside the phone frame.
describe('Candidate app (live, PRC-31)', () => {
  it('My tests in the phone frame: the real tests, readiness check for the open test, no desktop portal frame', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onReadiness = vi.fn();
    const { container } = render(<CandidateAppScreen live={{ view: 'tests', portal: livePortal(), onReadiness }} />);
    expect(container.querySelector('.yx-phone')).not.toBeNull();
    expect(screen.getByText('Java Backend Developer · L2')).toBeInTheDocument();
    expect(screen.getByText('SQL basics')).toBeInTheDocument();
    expect(screen.queryByText('Candidate test portal')).not.toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Run readiness check' }));
    expect(onReadiness).toHaveBeenCalled();
  });

  it('negative: a test that records the screen is laptop only on a phone and cannot be started there', () => {
    const onStart = vi.fn();
    render(<CandidateAppScreen live={{ view: 'tests', portal: livePortal({ onStart }), laptopOnly: true, onReadiness: vi.fn() }} />);
    expect(screen.getByText('Laptop only')).toBeInTheDocument();
    expect(screen.getByText(/This test records your screen or runs in the lockdown browser, so it can't be taken on a phone/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start the test' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Run readiness check' })).not.toBeInTheDocument();
  });

  it('the result in the phone frame', () => {
    render(<CandidateAppScreen live={{ view: 'result', result: LIVE_RESULT }} />);
    expect(screen.getByRole('heading', { name: 'Result' })).toBeInTheDocument();
    expect(screen.getAllByText(/Java Backend Developer · L2/).length).toBeGreaterThan(0);
  });
});
