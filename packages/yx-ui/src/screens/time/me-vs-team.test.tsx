import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeaveUsageChart, MeVsTeamStrip, leaveYearMonths } from './me-vs-team';
import { YxI18nProvider } from '../../i18n';
import { SAMPLE_INSIGHTS } from './me-vs-team-samples';

describe('Tier 3 88: me vs my team strip', () => {
  it('shows my number and the team average with how many others', () => {
    render(<MeVsTeamStrip kind="hours" data={{ me: 8.4, team: 8.1, teamSize: 6 }} />);
    const strip = screen.getByLabelText('Hours a day, last 30 days');
    expect(strip).toHaveTextContent('You 8.4 h');
    expect(strip).toHaveTextContent('Team average 8.1 h (6 others)');
  });

  it('negative: a team too small shows no average, only why', () => {
    render(<MeVsTeamStrip kind="leave" data={{ me: 4, team: null, teamSize: 2 }} />);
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

describe('3014: the chart follows the leave year', () => {
  it('a January start runs Jan to Dec under the calendar year', () => {
    expect(leaveYearMonths(1)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
    render(<LeaveUsageChart data={{ ...SAMPLE_INSIGHTS, startMonth: 1, label: '2026' }} />);
    expect(screen.getByText('Leave taken in 2026')).toBeInTheDocument();
  });

  it('an April start runs Apr to Mar under "2026-27" (the table view in that order)', async () => {
    const u = userEvent.setup();
    expect(leaveYearMonths(4)).toEqual(['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar']);
    render(<LeaveUsageChart data={{ ...SAMPLE_INSIGHTS, startMonth: 4, label: '2026-27', usage: { ...SAMPLE_INSIGHTS.usage, team: null } }} />);
    expect(screen.getByText('Leave taken in 2026-27')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /table/i }));
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows[1]).toHaveTextContent(/^Apr/);
    expect(rows[12]).toHaveTextContent(/^Mar/);
  });

  it('negative: without a leave year from the server, the calendar year and Jan to Dec', () => {
    render(<LeaveUsageChart data={SAMPLE_INSIGHTS} />);
    expect(screen.getByText('Leave taken in 2026')).toBeInTheDocument();
  });
});

// 3013: the strip reads the reader's language (Hindi keys in the kit messages).
describe('3013: me vs my team in Hindi', () => {
  it('Hindi words and numbers', () => {
    render(<YxI18nProvider locale="hi"><MeVsTeamStrip kind="leave" data={{ me: 3, team: 4.5, teamSize: 4 }} /></YxI18nProvider>);
    const strip = screen.getByLabelText('इस साल ली गई छुट्टी');
    expect(strip).toHaveTextContent('आप 3 दिन');
    expect(strip).toHaveTextContent('टीम का औसत 4.5 दिन (4 अन्य)');
  });
});

describe('3013: one day is "1 day"', () => {
  it('singular for one, plural otherwise', () => {
    render(<MeVsTeamStrip kind="leave" data={{ me: 1, team: 4.5, teamSize: 4 }} />);
    expect(screen.getByLabelText('Leave taken this year')).toHaveTextContent('You 1 day');
    expect(screen.getByLabelText('Leave taken this year')).toHaveTextContent('Team average 4.5 days');
  });
});
