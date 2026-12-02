import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxTeamMemberPage from './(app)/people/team/[employeeId]/page';

jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn() }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));
const replace = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace }), usePathname: () => '/yx/people/team/e1', useSearchParams: () => new URLSearchParams(), useParams: () => ({ employeeId: 'e1' }) }));

// 2995: the phone page reads the manager's summary; 404 says "not in your team"; a desk goes to My team.
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider>{ui}</ToastProvider></QueryClientProvider>);
const api = apiFetch as jest.Mock;
const phone = (on: boolean) => Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: on, addEventListener: () => undefined, removeEventListener: () => undefined }) });
const SUMMARY = { today: '2026-10-12', person: { id: 'e1', name: 'Sana Nizami', role: 'Quality Inspector', team: 'Quality', location: 'Chennai', manager: 'Karthik S', direct: true }, todayState: { state: 'in', firstIn: null, lateMinutes: null }, month: { present: 8, late: 0, missing: 0, absent: 0, leave: 0 }, balances: [], requests: [] };

beforeEach(() => {
  api.mockReset();
  replace.mockReset();
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'panel', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});

describe('/yx/people/team/[employeeId]', () => {
  it('on a phone: the summary from the API', async () => {
    phone(true);
    api.mockResolvedValue(SUMMARY);
    wrap(<YxTeamMemberPage />);
    expect(await screen.findByText('Quality Inspector · Quality · Chennai')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith('/time/team/e1/summary', {}, 'tok');
  });

  it('negative: not in my team (404) and a desk (goes to My team, asks nothing)', async () => {
    phone(true);
    api.mockRejectedValue(Object.assign(new Error('No such person in your team.'), { status: 404 }));
    const r = wrap(<YxTeamMemberPage />);
    expect(await screen.findByText('This person is not in your team.')).toBeInTheDocument();
    r.unmount();
    api.mockReset();
    phone(false);
    wrap(<YxTeamMemberPage />);
    await new Promise((x) => setTimeout(x, 0));
    expect(replace).toHaveBeenCalledWith('/yx/people/team');
    expect(api).not.toHaveBeenCalled();
  });
});

describe('3017 Send a nudge on the phone page', () => {
  const NOT_IN = { ...SUMMARY, todayState: { state: 'not_in', firstIn: null, lateMinutes: null } };
  it('posts the existing check-in nudge and says so', async () => {
    phone(true);
    api.mockImplementation(async (path: string) => (path.endsWith('/summary') ? NOT_IN : {}));
    wrap(<YxTeamMemberPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send a nudge' }));
    expect(api).toHaveBeenCalledWith('/time/people/e1/nudge', { method: 'POST' }, 'tok');
    expect((await screen.findAllByText('Sana Nizami was reminded to check in')).length).toBeGreaterThan(0);
  });

  it("negative: the server refuses (already in): its reason shows; someone already in has no button", async () => {
    phone(true);
    api.mockImplementation(async (path: string) => {
      if (path.endsWith('/summary')) return NOT_IN;
      throw Object.assign(new Error('Sana has already checked in today.'), { status: 409 });
    });
    const r = wrap(<YxTeamMemberPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send a nudge' }));
    expect(await screen.findByText('Sana has already checked in today.')).toBeInTheDocument();
    r.unmount();
    api.mockReset();
    api.mockResolvedValue(SUMMARY);
    wrap(<YxTeamMemberPage />);
    await screen.findByText('Quality Inspector · Quality · Chennai');
    expect(screen.queryByRole('button', { name: 'Send a nudge' })).toBeNull();
  });
});
