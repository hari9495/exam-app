import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxCalendarLinkPage from './(app)/me/calendar-link/page';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn(), API_BASE: 'http://api.test/api/v1' }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));

// Tier 3 item 90 (answer 2748): Me › Calendar link with the API's calls, positive and negative.
const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
const api = apiFetch as jest.Mock;
const calls: { method: string; path: string }[] = [];
const serve = (routes: Record<string, unknown>) =>
  api.mockImplementation(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (path.startsWith('/rbac/me/permissions')) return [];
    calls.push({ method, path });
    const key = `${method} ${path.split('?')[0]}`;
    if (!(key in routes)) throw Object.assign(new Error(`unexpected ${key}`), { status: 404 });
    const r = routes[key];
    if (r instanceof Error) throw r;
    return typeof r === 'function' ? (r as () => unknown)() : r;
  });

beforeEach(() => {
  api.mockReset();
  calls.length = 0;
  (useRouter as jest.Mock).mockReturnValue({ push: jest.fn(), replace: jest.fn() });
  (usePathname as jest.Mock).mockReturnValue('/yx/me/calendar-link');
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'employee', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});

describe('Me › Calendar link', () => {
  it('makes my link with POST and shows the full link (the API base and the path) once', async () => {
    serve({ 'GET /time/me/calendar-feed': { enabled: true, link: null }, 'POST /time/me/calendar-feed': { path: '/calendar-feed/o/u/abc.ics', regenerated: false } });
    wrap(<YxCalendarLinkPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Make my link' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Your link' })).toHaveValue('http://api.test/api/v1/calendar-feed/o/u/abc.ics'));
    expect(calls).toContainEqual({ method: 'POST', path: '/time/me/calendar-feed' });
  });

  it('turns my link off with DELETE after asking', async () => {
    serve({ 'GET /time/me/calendar-feed': { enabled: true, link: { createdAt: '2026-11-20T05:30:00Z' } }, 'DELETE /time/me/calendar-feed': { off: true } });
    wrap(<YxCalendarLinkPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Turn link off' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn link off' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'DELETE', path: '/time/me/calendar-feed' }));
  });

  it('company off: says so with no buttons; no employee record says so', async () => {
    serve({ 'GET /time/me/calendar-feed': { enabled: false, link: null } });
    const r = wrap(<YxCalendarLinkPage />);
    expect(await screen.findByText('Your company has turned calendar links off.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make my link' })).not.toBeInTheDocument();
    r.unmount();
    serve({ 'GET /time/me/calendar-feed': Object.assign(new Error('You have no employee record in this company.'), { status: 404, code: 'NO_EMPLOYEE_RECORD' }) });
    wrap(<YxCalendarLinkPage />);
    expect(await screen.findByText('You have no employee record here.')).toBeInTheDocument();
  });
});
