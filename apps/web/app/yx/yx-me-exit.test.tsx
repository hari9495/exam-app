import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxResignationPage from './(app)/me/resignation/page';

jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn() }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));
const params = { view: null as string | null };
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), usePathname: () => '/yx/me/resignation', useSearchParams: () => new URLSearchParams(params.view ? `view=${params.view}` : '') }));

// 2994: on a phone, Me › Resign shows My exit (read only) once there is an exit; ?view=resignation the resignation.
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider>{ui}</ToastProvider></QueryClientProvider>);
const api = apiFetch as jest.Mock;
const RESIGNATION = { today: '2026-09-29', notice: null, reasons: [], current: null, last: null };
const EXIT = { today: '2026-09-29', exit: { status: 'accepted', submittedOn: '2026-08-31', lastDay: '2026-10-30', interview: null, clearance: [{ id: 'c1', department: 'it', title: 'Return the laptop', status: 'open', doneOn: null }], assets: [] } };
const phone = (on: boolean) => Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: on, addEventListener: () => undefined, removeEventListener: () => undefined }) });

beforeEach(() => {
  api.mockReset();
  params.view = null;
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'panel', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
  api.mockImplementation(async (path: string) => {
    if (path === '/lifecycle/me/resignation') return RESIGNATION;
    if (path === '/lifecycle/me/exit') return EXIT;
    if (path === '/lifecycle/me/vrs') return { schemes: [] };
    throw Object.assign(new Error('not here'), { status: 404 });
  });
});

describe('/yx/me/resignation on a phone: My exit', () => {
  it('a leaver sees My exit with the clearance', async () => {
    phone(true);
    wrap(<YxResignationPage />);
    expect(await screen.findByText('Resignation accepted')).toBeInTheDocument();
    expect(screen.getByText('Return the laptop')).toBeInTheDocument();
  });

  it('negative: on a desk My exit is not asked for; someone not leaving does not get it', async () => {
    phone(false);
    const r = wrap(<YxResignationPage />);
    await screen.findAllByText(/resign/i);
    expect(api.mock.calls.map((c) => c[0])).not.toContain('/lifecycle/me/exit');
    r.unmount();
    phone(true);
    api.mockImplementation(async (path: string) => (path === '/lifecycle/me/exit' ? { today: '2026-09-29', exit: null } : path === '/lifecycle/me/resignation' ? RESIGNATION : { schemes: [] }));
    wrap(<YxResignationPage />);
    await screen.findAllByText(/resign/i);
    expect(screen.queryByText('Resignation accepted')).toBeNull();
  });
});
