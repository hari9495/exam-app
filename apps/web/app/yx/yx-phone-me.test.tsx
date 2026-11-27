import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxPrivacyPage from './(app)/me/privacy/page';
import YxEngageFeedPage from './(app)/engage/page';
import YxDeskHelpPage from './(app)/desk/help/page';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn(), API_BASE: 'http://api.test' }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));

// T2-H part 2 (answer 2741): under 768 px these pages render their designed phone screens with the desk pages' calls;
// over it the desk page (positive and negative).
const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
const api = apiFetch as jest.Mock;
const push = jest.fn();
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
    return r;
  });
const realMatchMedia = window.matchMedia;
const width = (px: number) => {
  window.matchMedia = ((q: string) => ({ matches: px <= Number(/max-width: (\d+)px/.exec(q)?.[1] ?? 0), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
};
const params = (q: string) => (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(q));

beforeEach(() => {
  api.mockReset();
  calls.length = 0;
  push.mockReset();
  width(390);
  params('');
  (useRouter as jest.Mock).mockReturnValue({ push, replace: jest.fn() });
  (usePathname as jest.Mock).mockReturnValue('/yx/me/privacy');
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'employee', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

const LOG = { enabled: true, company: 'Kaveri Foods', entries: [{ id: 'e1', at: '2026-11-20T05:00:00Z', who: 'Lakshmi V', role: 'HR', what: 'Bank details', context: 'Approving your change', className: 'confidential' }] };

describe('Me › Privacy on a phone', () => {
  it('the latest views from the access log; See everyone opens the log view', async () => {
    serve({ 'GET /people/me/access-log': LOG, 'GET /people/me': { employeeId: 'e' }, 'GET /people/me/privacy-nominee': { nominee: null } });
    wrap(<YxPrivacyPage />);
    expect(await screen.findByText('Lakshmi V · HR')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /See everyone who viewed it/ }));
    expect(push).toHaveBeenCalledWith('/yx/me/privacy?view=access');
  });

  it('?view=access is the full log; no record says so; a desk shows the desk page', async () => {
    serve({ 'GET /people/me/access-log': LOG, 'GET /people/me': { employeeId: 'e' }, 'GET /people/me/privacy-nominee': { nominee: null } });
    params('view=access');
    const { unmount } = wrap(<YxPrivacyPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Who accessed my data' })).toBeInTheDocument();
    unmount();
    serve({ 'GET /people/me/access-log': Object.assign(new Error('Not found'), { status: 404 }), 'GET /people/me': { employeeId: 'e' }, 'GET /people/me/privacy-nominee': { nominee: null } });
    params('');
    const { unmount: u2 } = wrap(<YxPrivacyPage />);
    expect(await screen.findByText('You have no employee record here.')).toBeInTheDocument();
    u2();
    width(1278);
    serve({ 'GET /people/me/access-log': LOG, 'GET /people/me': { employeeId: 'e' }, 'GET /people/me/privacy-nominee': { nominee: null } });
    wrap(<YxPrivacyPage />);
    await waitFor(() => expect(screen.queryByRole('button', { name: /See everyone who viewed it/ })).not.toBeInTheDocument());
  });
});

describe('an announcement on a phone', () => {
  const FEED = { 'GET /engage/my/feed': { spaces: [], posts: [], can: { moderate: false } }, 'GET /engage/my/spaces': [], 'GET /engage/my/surveys': [], 'GET /engage/my/celebrations': [], 'GET /engage/my/celebrations/mine': { birthday: false, anniversary: false, newJoiner: false } };
  it('acknowledges with the feed call; an unknown one says it is not for you', async () => {
    serve({ ...FEED, 'GET /engage/my/announcements': [{ id: 'a1', kind: 'announcement', title: 'Deepavali shutdown', body: '<p>Closed 7–9 Nov.</p>', author: 'Fatima', authorLeft: false, at: '2026-11-01T05:00:00Z', pinned: false, ack: { due: null, done: false } }], 'POST /engage/my/announcements/a1/acknowledge': {} });
    params('announcement=a1');
    const { unmount } = wrap(<YxEngageFeedPage />);
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));
    await waitFor(() => expect(calls).toContainEqual({ method: 'POST', path: '/engage/my/announcements/a1/acknowledge' }));
    unmount();
    params('announcement=nope');
    wrap(<YxEngageFeedPage />);
    expect(await screen.findByText(/not for you/)).toBeInTheDocument();
  });
});

describe('the Help centre on a phone', () => {
  it('my tickets and Raise a ticket; ?new=1 keeps the Help centre form', async () => {
    const routes = {
      'GET /desk/my/kb': { categories: [], popular: [] },
      'GET /desk/my/privacy-requests': [],
      'GET /desk/my/desks': [],
      'GET /desk/my/tickets': [{ id: 't1', number: 'HR-1', subject: 'Payslip query', desk: 'HR desk', status: 'Open', systemState: 'open', private: false, role: 'requester', createdAt: '2026-11-20T05:00:00Z', updatedAt: '2026-11-20T05:00:00Z' }],
      'GET /desk/my/banners': [],
      'GET /desk/my/chat/prompt': null,
      'GET /desk/my/messaging': { devTransport: false },
    };
    serve(routes);
    wrap(<YxDeskHelpPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Payslip query/ }));
    expect(push).toHaveBeenCalledWith('/yx/desk/help/t1');
    await userEvent.click(screen.getByRole('button', { name: 'Raise a ticket' }));
    expect(push).toHaveBeenCalledWith('/yx/desk/help?new=1');
  });
});
