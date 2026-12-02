import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeaveUsageChart, MeVsTeamStrip } from './me-vs-team';
import { SAMPLE_INSIGHTS } from './me-vs-team-samples';

describe('Tier 3 88: me vs my team strip', () => {
  it('shows my number and the team average with how many others', () => {
    render(<MeVsTeamStrip label="Hours a day, last 30 days" unit="h" data={{ me: 8.4, team: 8.1, teamSize: 6 }} />);
    const strip = screen.getByLabelText('Hours a day, last 30 days');
    expect(strip).toHaveTextContent('You 8.4 h');
    expect(strip).toHaveTextContent('Team average 8.1 h (6 others)');
  });

  it('negative: a team too small shows no average, only why', () => {
    render(<MeVsTeamStrip label="Leave taken this year" unit="days" data={{ me: 4, team: null, teamSize: 2 }} />);
    const strip = screen.getByLabelText('Leave taken this year');
    expect(strip).not.toHaveTextContent('Team average');
    expect(strip).toHaveTextContent('The team average shows once your team has 3 or more others.');
  });
});

describe('Tier 3 89: leave chart', () => {
  it('my year by type, with a table view; a manager switches to the team totals', async () => {
    const u = userEvent.setup();
    render(<LeaveUsageChart data={SAMPLE_INSIGHTS} />);
    expect(screen.getByText('Leave taken in 2026')).toBeInTheDocument();
    expect(screen.getByText('Your approved leave, by type.')).toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: 'Your team' }));
    expect(screen.getByText('Your team of 8, all of them together, by type.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /table/i }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('Earned leave')).toBeInTheDocument();
  });

  it('negative: an employee gets no team switch; no leave shows the empty line', () => {
    render(<LeaveUsageChart data={{ ...SAMPLE_INSIGHTS, usage: { me: { types: [], months: [] }, team: null } }} />);
    expect(screen.queryByRole('radiogroup', { name: 'Whose leave' })).toBeNull();
    expect(screen.getByText('No leave taken this year.')).toBeInTheDocument();
  });
});
