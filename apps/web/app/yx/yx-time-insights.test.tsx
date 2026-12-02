import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxMyLeavePage from './(app)/time/leave/page';

jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn() }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), usePathname: () => '/yx/time/leave', useSearchParams: () => new URLSearchParams() }));

// Tier 3 items 88 and 89: Me › Leave reads GET /time/me/insights: the quiet strip and the year's leave chart.
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider>{ui}</ToastProvider></QueryClientProvider>);
const api = apiFetch as jest.Mock;
const LEAVE = { employee: { id: 'e1', name: 'Divya R', code: null }, today: '2026-11-26', year: { start: '2026-01-01', end: '2026-12-31' }, balances: [], requests: [], holidays: { calendar: null, optionalLimit: 0, list: [] }, types: [] };
const TYPES = [{ id: 'cl', name: 'Casual leave' }];
const INSIGHTS = { year: 2026, compare: { hoursPerDay: { me: 8.4, team: 8.1, teamSize: 4 }, leaveDays: { me: 3, team: 4.5, teamSize: 4 } }, usage: { me: { types: TYPES, months: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0]] }, team: null } };

beforeEach(() => {
  api.mockReset();
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'panel', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});

describe('/yx/time/leave me vs team and the leave chart', () => {
  it('shows my leave against the team average and the chart', async () => {
    api.mockImplementation(async (path: string) => {
      if (path === '/time/me/leave') return LEAVE;
      if (path === '/time/me/insights') return INSIGHTS;
      throw Object.assign(new Error('not here'), { status: 404 });
    });
    wrap(<YxMyLeavePage />);
    expect(await screen.findByLabelText('Leave taken this year')).toHaveTextContent('Team average 4.5 days (4 others)');
    expect(screen.getByText('Leave taken in 2026')).toBeInTheDocument();
  });

  it('negative: the company turned the comparison off: no strip, the chart stays; a failed call shows neither', async () => {
    api.mockImplementation(async (path: string) => {
      if (path === '/time/me/leave') return LEAVE;
      if (path === '/time/me/insights') return { ...INSIGHTS, compare: null };
      throw Object.assign(new Error('not here'), { status: 404 });
    });
    const r = wrap(<YxMyLeavePage />);
    expect(await screen.findByText('Leave taken in 2026')).toBeInTheDocument();
    expect(screen.queryByLabelText('Leave taken this year')).toBeNull();
    r.unmount();
    api.mockImplementation(async (path: string) => {
      if (path === '/time/me/leave') return LEAVE;
      throw Object.assign(new Error('down'), { status: 500 });
    });
    wrap(<YxMyLeavePage />);
    expect(await screen.findByText('Upcoming holidays')).toBeInTheDocument();
    expect(screen.queryByText(/Leave taken in/)).toBeNull();
  });
});
