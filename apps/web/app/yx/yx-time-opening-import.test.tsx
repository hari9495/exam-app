import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import YxLeaveBalancesPage from './(app)/time/balances/page';

jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn() }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), usePathname: () => '/yx/time/balances', useSearchParams: () => new URLSearchParams('view=grid') }));

// Answer 3234: HR › Leave balances (grid) imports opening balances: the file goes to POST /time/hr/opening-balances,
// checked first (commit=false), then added (commit=true). Without leave.balance.adjust there is no import.
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider>{ui}</ToastProvider></QueryClientProvider>);
const api = apiFetch as jest.Mock;
const BAL = { types: [{ id: 't1', code: 'EL', name: 'Earned leave', kind: 'earned' }], people: [] };
const CHECK = { committed: false, rows: [{ line: 2, employeeCode: 'KF-3', name: 'Arjun Rao', type: 'Earned leave', days: 12, asOf: '2026-12-01' }], problems: [] };
const routes = (keys: string[]) =>
  api.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.startsWith('/rbac/me/permissions')) return keys;
    if (path.startsWith('/time/hr/balances')) return BAL;
    if (path.startsWith('/time/hr/opening-balances')) return { ...CHECK, committed: path.endsWith('commit=true'), init };
    throw Object.assign(new Error('not here'), { status: 404 });
  });

beforeEach(() => {
  api.mockReset();
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 'tok', role: 'panel', actingSuperAdmin: false, isLoading: false, logout: jest.fn() });
});

describe('/yx/time/balances opening balance import', () => {
  it('checks the file, then imports it as form data', async () => {
    routes(['leave.view', 'leave.balance.adjust']);
    wrap(<YxLeaveBalancesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Import opening balances' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.upload(dialog.querySelector('input[type="file"]') as HTMLInputElement, new File(['employee_code,leave_type,days\nKF-3,EL,12'], 'opening.csv', { type: 'text/csv' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Import 1 balance' }));
    const calls = api.mock.calls.filter(([p]) => String(p).startsWith('/time/hr/opening-balances'));
    expect(calls.map(([p]) => p)).toEqual(['/time/hr/opening-balances?commit=false', '/time/hr/opening-balances?commit=true']);
    expect(calls[1][1].body).toBeInstanceOf(FormData);
  });

  it('negative: without the adjust key there is no import button', async () => {
    routes(['leave.view']);
    wrap(<YxLeaveBalancesPage />);
    await screen.findAllByText(/./);
    expect(screen.queryByRole('button', { name: 'Import opening balances' })).toBeNull();
  });
});
