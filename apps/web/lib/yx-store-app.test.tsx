import { act, render, screen } from '@testing-library/react';
import { AppLockGate, lockOnReturn } from './yx-store-app';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('./auth-context', () => ({ useAuth: () => ({ accessToken: 'token' }) }));

type W = { Capacitor?: unknown };
const authenticate = jest.fn(async () => undefined);
const inApp = () => {
  (window as unknown as W).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { BiometricAuth: { authenticate, checkBiometry: async () => ({ isAvailable: true }) } } };
};
const page = (setting?: { on: boolean; minutes: number }) =>
  render(
    <AppLockGate setting={setting} company="Kaveri Foods" onSignOut={async () => undefined}>
      <p>Payslip October</p>
    </AppLockGate>,
  );
const hide = (at: number) => {
  jest.setSystemTime(at);
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};
const show = (at: number) => {
  jest.setSystemTime(at);
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('store app lock (answer 3347 decision 2)', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    window.sessionStorage.clear();
    authenticate.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    delete (window as unknown as W).Capacitor;
  });

  it('locks again only after the timeout', () => {
    expect(lockOnReturn(null, 10_000_000, 5)).toBe(false);
    expect(lockOnReturn(0, 5 * 60_000, 5)).toBe(false);
    expect(lockOnReturn(0, 5 * 60_000 + 1, 5)).toBe(true);
  });

  it('negative: a deep link or a notification tap opens behind the lock, never straight onto the page', async () => {
    inApp();
    // A notification tap opens the app at its link: the address is a deep page, and the lock still comes first.
    window.history.pushState({}, '', '/yx/pay/payslips/2026-10?from=notification');
    page();
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
    expect(screen.queryByText('Payslip October')).not.toBeInTheDocument();
    await act(async () => screen.getByRole('button', { name: 'Unlock' }).click());
    expect(authenticate).toHaveBeenCalled();
    expect(screen.getByText('Payslip October')).toBeInTheDocument();
  });

  it('locks again on return after the company timeout, not before', async () => {
    inApp();
    window.sessionStorage.setItem('yx-app-unlocked', '1');
    page({ on: true, minutes: 5 });
    expect(screen.getByText('Payslip October')).toBeInTheDocument();
    act(() => hide(1_000_000));
    act(() => show(1_000_000 + 4 * 60_000));
    expect(screen.getByText('Payslip October')).toBeInTheDocument();
    act(() => hide(2_000_000));
    act(() => show(2_000_000 + 6 * 60_000));
    expect(screen.queryByText('Payslip October')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
  });

  it('negative: a failed fingerprint keeps the page hidden', async () => {
    inApp();
    authenticate.mockRejectedValueOnce(new Error('not recognised'));
    page();
    await act(async () => screen.getByRole('button', { name: 'Unlock' }).click());
    expect(screen.getByText('Not recognised')).toBeInTheDocument();
    expect(screen.queryByText('Payslip October')).not.toBeInTheDocument();
  });

  it('is off when the company turns it off, and never locks in a browser', () => {
    inApp();
    page({ on: false, minutes: 5 });
    expect(screen.getByText('Payslip October')).toBeInTheDocument();
    delete (window as unknown as W).Capacitor;
    window.sessionStorage.clear();
    page();
    expect(screen.getAllByText('Payslip October')).toHaveLength(2);
  });
});
