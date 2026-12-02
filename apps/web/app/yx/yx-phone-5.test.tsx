import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ToastProvider } from '@yukthix/ui';
import type { NavArea } from '../../lib/yx-nav';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { YxNavContext } from '../../lib/yx-shell';
import YxMyStandbyPage from './(app)/time/my-standby/page';
import YxMyFieldDayPage from './(app)/time/my-field-day/page';
import YxMeGrowthPage from './(app)/me/growth/page';
import YxAnnualDeclarationsPage from './(app)/me/declarations/annual/page';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn(), API_BASE: 'http://api.test' }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));

// Phone batch 5 (founder answers 2990-2993): the pages with the API's own calls, positive and negative.
const NAV: NavArea[] = [{ id: 'performance', title: 'Performance', sections: [{ items: [{ id: 'goals', label: 'Goals', href: '/yx/performance/goals' }, { id: 'perf-home', label: 'Performance home', href: '/yx/performance' }, { id: 'one-on-ones', label: '1:1s', href: '/yx/performance/one-on-ones' }] }] }];
const wrap = (ui: React.ReactElement, nav: NavArea[] = NAV) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <YxNavContext.Provider value={{ nav, ready: true }}>
        <ToastProvider>{ui}</ToastProvider>
      </YxNavContext.Provider>
    </QueryClientProvider>,
  );
const api = apiFetch as jest.Mock;
const push = jest.fn();
const calls: { method: string; path: string; body?: unknown }[] = [];
const serve = (routes: Record<string, unknown>) =>
  api.mockImplementation(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (path.startsWith('/rbac/me/permissions')) return [];
    calls.push({ method, path, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const key = `${method} ${path.split('?')[0]}`;
    if (!(key in routes)) throw Object.assign(new Error(`unexpected ${key}`), { status: 404 });
    const r = routes[key];
    if (r instanceof Error) throw r;
    return r;
  });
const realMatchMedia = window.matchMedia;
const width = (px: number) => {
  window.matchMedia = ((q: string) => ({ matches: px <= Number(/max-width: (\d+)px/.exec(q)?.[1] ?? 0), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
};

beforeEach(() => {
  api.mockReset();
  calls.length = 0;
  push.mockReset();
  width(390);
  (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(''));
  (useRouter as jest.Mock).mockReturnValue({ push, replace: jest.fn() });
  (usePathname as jest.Mock).mockReturnValue('/yx/me');
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'employee', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

describe('2992 My standby', () => {
  it('reads only GET /time/me/standby and shows my slot', async () => {
    serve({ 'GET /time/me/standby': { today: '2026-12-02', minimumHours: 2, slots: [{ id: 's1', startsAt: '2026-12-03T12:30:00Z', endsAt: '2026-12-04T00:30:00Z', started: false }], callOuts: [] } });
    wrap(<YxMyStandbyPage />);
    expect(await screen.findByText('Planned')).toBeInTheDocument();
    expect(calls.every((c) => c.method === 'GET' && c.path === '/time/me/standby')).toBe(true);
  });

  it('no employee record says so', async () => {
    serve({ 'GET /time/me/standby': Object.assign(new Error('You have no employee record in this company.'), { status: 404, code: 'NO_EMPLOYEE_RECORD' }) });
    wrap(<YxMyStandbyPage />);
    expect(await screen.findByText('You have no employee record here.')).toBeInTheDocument();
  });
});

describe('2991 My field day', () => {
  const DAY = { today: '2026-12-02', notice: { version: '2026-10', purpose: 'p', collected: 'c', retention: 'r', withdraw: 'w' }, consent: null, withdrawnAt: null, tracking: false, visits: [{ id: 'v1', place: 'Sri Ganesh Stores, Adyar', plannedMinute: 600, planned: true, status: 'on_site', checkInAt: '2026-12-02T04:30:00Z', checkOutAt: null, inside: true, distanceM: 10, outcome: null, note: null }] };

  it('checks out of the open visit with the outcome (POST check-out)', async () => {
    serve({ 'GET /time/me/field': DAY, 'POST /time/me/field/visits/v1/check-out': { id: 'v1', status: 'done' } });
    wrap(<YxMyFieldDayPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Return to visit' }));
    await userEvent.click(screen.getByRole('combobox', { name: /Outcome/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Follow-up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Check out of visit' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', path: '/time/me/field/visits/v1/check-out', body: { outcome: 'Follow-up' } }));
  });

  it("a refusal from the API is shown (here: not today's visit)", async () => {
    serve({ 'GET /time/me/field': DAY, 'POST /time/me/field/visits/v1/check-out': Object.assign(new Error('This visit is already done.'), { status: 409 }) });
    wrap(<YxMyFieldDayPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Return to visit' }));
    await userEvent.click(screen.getByRole('combobox', { name: /Outcome/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Follow-up' }));
    await userEvent.click(screen.getByRole('button', { name: 'Check out of visit' }));
    expect(await screen.findByText('This visit is already done.')).toBeInTheDocument();
  });
});

describe('2993 Growth hub', () => {
  it('Goals, Reviews and 1:1s from the menu, and my open improvement plan', async () => {
    serve({ 'GET /performance/pips': [{ id: 'p1', employee: 'Arjun', manager: 'Divya Menon', status: 'active', startsOn: '2026-12-01', endsOn: '2027-01-30', nextCheckin: null }] });
    wrap(<YxMeGrowthPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Improvement plan/ }));
    expect(push).toHaveBeenCalledWith('/yx/performance/pips/p1');
    expect(screen.getByRole('button', { name: /Goals/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reviews/ })).toBeInTheDocument();
    expect(calls).toContainEqual({ method: 'GET', path: '/performance/pips?view=mine' });
  });

  it('a closed plan is not shown; pages not in the menu are left out', async () => {
    serve({ 'GET /performance/pips': [{ id: 'p1', employee: 'Arjun', manager: 'Divya', status: 'met', startsOn: '2026-01-01', endsOn: '2026-03-01', nextCheckin: null }] });
    wrap(<YxMeGrowthPage />, [{ id: 'performance', title: 'Performance', sections: [{ items: [{ id: 'goals', label: 'Goals', href: '/yx/performance/goals' }] }] }]);
    expect(await screen.findByRole('button', { name: /Goals/ })).toBeInTheDocument();
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: /Improvement plan|Reviews|1:1s/ })).not.toBeInTheDocument();
  });
});

describe('2990 code of conduct on a phone', () => {
  const MINE = { designated: true, cycle: '2026-27', due: '2026-12-31', status: 'draft', submittedAt: null, holdings: [], related: [], coi: null };
  const ROW = { id: 'pol1', code: 'POL-001', title: 'Code of conduct', category: 'Conduct', method: 'otp', version: 'v3', versionId: 'ver3', effectiveOn: '2026-11-01', changeSummary: 'Gifts limit', status: 'pending', dueOn: null, acknowledgedOn: null, acknowledgedVersion: null };
  const ONE = { ...ROW, owner: null, bodyHtml: '<p>x</p>', files: [], acknowledged: null, typedName: false, myName: 'Arjun Kulkarni' };

  it("sends the code and signs off with Policies' own calls", async () => {
    serve({ 'GET /people/me/bfsi': MINE, 'GET /desk/my/policies': { policies: [ROW] }, 'GET /desk/my/policies/pol1': ONE, 'POST /desk/my/policies/pol1/versions/ver3/code': { sent: true, to: 'ar••@x.test', minutes: 10 }, 'POST /desk/my/policies/pol1/acknowledge': { version: 'v3' } });
    wrap(<YxAnnualDeclarationsPage />);
    await userEvent.click(await screen.findByRole('checkbox', { name: /I have read and will follow/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Send OTP to attest' }));
    await userEvent.type(await screen.findByRole('textbox', { name: /One-time code/ }), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Sign off' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', path: '/desk/my/policies/pol1/acknowledge', body: { versionId: 'ver3', read: true, code: '123456' } }));
  });

  it('no code of conduct published: says so; the declaration is a tap away', async () => {
    serve({ 'GET /people/me/bfsi': MINE, 'GET /desk/my/policies': { policies: [] } });
    wrap(<YxAnnualDeclarationsPage />);
    expect(await screen.findByText('No code of conduct to sign yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /annual declaration/i }));
    expect(push).toHaveBeenCalledWith('/yx/me/declarations/annual?part=declaration');
  });
});
