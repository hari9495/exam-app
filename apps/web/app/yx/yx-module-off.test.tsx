import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { useYxPermissions } from '../../lib/yx-org';
import { usePhone } from '../../lib/yx-phone';
import { ModuleOff } from './(app)/module-off';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), API_BASE: '' }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));
jest.mock('../../lib/yx-org', () => ({ ...jest.requireActual('../../lib/yx-org'), useYxPermissions: jest.fn() }));
jest.mock('../../lib/yx-phone', () => ({ usePhone: jest.fn() }));

// PLT-40 and PLT-18 (T2-G 41): a page of a switched-off module. Company rules switches it on there; others see why not.
const api = apiFetch as jest.Mock;
const push = jest.fn();
const MODULES = [
  { id: 'time', label: 'Time & Leave', on: true, locked: false },
  { id: 'visitors', label: 'Visitors', on: false, locked: false, owner: { id: 'u9', name: 'Meena Iyer' } },
  { id: 'engage', label: 'Engage', on: false, locked: false },
];
const show = (keys: string[], o: { phone?: boolean; impersonating?: boolean } = {}) => {
  (useYxPermissions as jest.Mock).mockReturnValue({ has: (k: string) => keys.includes(k) });
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 't', impersonating: Boolean(o.impersonating), actingSuperAdmin: false });
  (usePhone as jest.Mock).mockReturnValue(Boolean(o.phone));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ModuleOff module="visitors" modules={MODULES} />
      </ToastProvider>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  (useRouter as jest.Mock).mockReturnValue({ push });
});

describe('a switched-off module page', () => {
  it('Company rules: Switch on turns only that module on, keeps the order, and says so', async () => {
    api.mockResolvedValue({ modules: MODULES.map((m) => ({ ...m, on: m.id !== 'engage' })) });
    show(['org.settings.manage']);
    expect(screen.getByRole('heading', { name: 'Visitors is not switched on' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(api).toHaveBeenCalledWith('/org/modules', { method: 'PUT', body: JSON.stringify({ off: ['engage'], order: ['time', 'visitors', 'engage'] }) }, 't');
    expect(await screen.findByText('Visitors is switched on')).toBeInTheDocument();
  });

  it('a refused switch shows the reason and stays', async () => {
    api.mockRejectedValue(new Error('Only Company rules can do that.'));
    show(['org.settings.manage']);
    await userEvent.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(await screen.findByText('Only Company rules can do that.')).toBeInTheDocument();
  });

  it('Not now goes Home', async () => {
    show(['org.settings.manage']);
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(push).toHaveBeenCalledWith('/yx/home');
  });

  it('anyone else (or acting for someone): no Switch on; the module owner is named; nothing is sent', async () => {
    show([]);
    expect(screen.getByRole('heading', { name: "Visitors isn't turned on for your company" })).toBeInTheDocument();
    expect(screen.getByText(/Ask Meena Iyer, who looks after Visitors/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Switch on' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Home' }));
    expect(push).toHaveBeenCalledWith('/yx/home');
    expect(api).not.toHaveBeenCalled();
  });

  it('while acting for someone, even Company rules gets the not-turned-on state', () => {
    show(['org.settings.manage'], { impersonating: true });
    expect(screen.queryByRole('button', { name: 'Switch on' })).toBeNull();
  });

  it('on a phone the same state', () => {
    show([], { phone: true });
    expect(screen.getByRole('heading', { name: "Visitors isn't turned on for your company" })).toBeInTheDocument();
  });
});
