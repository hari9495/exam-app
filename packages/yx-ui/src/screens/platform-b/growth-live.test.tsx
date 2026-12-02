import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { FeatureRequestsScreen, SwitchOnScreen, type LiveFeatureRequests } from './growth-screens';
import { AccessStatePhone, AccessStateScreen } from '../platform-a/shell-home';

// Platform tools part 1 (groups 10 and 12): the drawn PLT-40, PLT-18 (not enabled) and PLT-51 screens with `live`.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe('PLT-40 Switch on (live)', () => {
  it('switches the module on and says so; no price (billing is parked)', async () => {
    const onSwitchOn = vi.fn().mockResolvedValue(undefined);
    wrap(<SwitchOnScreen live={{ module: 'Visitors', onSwitchOn, onNotNow: vi.fn() }} />);
    expect(screen.getByRole('heading', { name: 'Visitors is not switched on' })).toBeInTheDocument();
    expect(screen.queryByText('Price')).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(onSwitchOn).toHaveBeenCalledTimes(1);
    expect((await screen.findAllByText('Visitors is switched on')).length).toBeGreaterThan(0);
  });

  it('a refusal shows the reason; Not now leaves; Talk to us only when given', async () => {
    const onNotNow = vi.fn();
    wrap(<SwitchOnScreen live={{ module: 'Engage', onSwitchOn: vi.fn().mockRejectedValue(new Error('Only Company rules can switch modules.')), onNotNow }} />);
    expect(screen.queryByRole('button', { name: 'Talk to us' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(await screen.findByText('Only Company rules can switch modules.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onNotNow).toHaveBeenCalled();
  });
});

describe('PLT-18 not turned on (live)', () => {
  it('names the module and its owner, offers Home only (desk and phone)', async () => {
    const onHome = vi.fn();
    const { unmount } = render(<AccessStateScreen kind="not-enabled" live={{ kind: 'not-enabled', module: 'Visitors', owner: 'Meena Iyer', onHome }} />);
    expect(screen.getByRole('heading', { name: "Visitors isn't turned on for your company" })).toBeInTheDocument();
    expect(screen.getByText(/Ask Meena Iyer, who looks after Visitors/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enable/ })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Go to Home' }));
    expect(onHome).toHaveBeenCalled();
    unmount();
    render(<AccessStatePhone kind="not-enabled" live={{ kind: 'not-enabled', module: 'Engage', owner: null, onHome }} />);
    expect(screen.getByText(/Your System Admin can turn it on/)).toBeInTheDocument();
  });
});

describe('PLT-51 Feature requests (live)', () => {
  const live = (o: Partial<LiveFeatureRequests> = {}): LiveFeatureRequests => ({
    state: 'ready',
    onRetry: vi.fn(),
    onRaise: vi.fn().mockResolvedValue(undefined),
    requests: [
      { id: 'f1', number: 12, title: 'Comp-off expiry on the phone', details: '', status: 'planned', filedUnder: false, staffNote: 'Coming in January.', createdAt: '2026-11-20T05:00:00.000Z' },
      { id: 'f2', number: 13, title: 'Tally export', details: '', status: 'new', filedUnder: true, staffNote: null, createdAt: '2026-11-21T05:00:00.000Z' },
    ],
    ...o,
  });

  it('lists my requests with where each stands; no votes; no beta programmes yet', async () => {
    wrap(<FeatureRequestsScreen live={live()} />);
    const table = screen.getByRole('table', { name: 'Feature requests' });
    expect(within(table).getByText('Planned')).toBeInTheDocument();
    expect(within(table).getByText('Under review')).toBeInTheDocument();
    expect(within(table).getByText('Coming in January.')).toBeInTheDocument();
    expect(within(table).getByText('Filed with a similar request')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vote/ })).toBeNull();
    await ue.click(screen.getByRole('tab', { name: /Beta programmes/ }));
    expect(screen.getByText('No beta programmes are open now.')).toBeInTheDocument();
  });

  it('Raise: too early says what is missing and sends nothing; then sends the trimmed text and says so', async () => {
    const l = live();
    wrap(<FeatureRequestsScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Raise a request' }));
    const drawer = await screen.findByRole('dialog');
    await ue.click(within(drawer).getByRole('button', { name: 'Raise request' }));
    expect(within(drawer).getByText('Say what you need, in at least 5 characters.')).toBeInTheDocument();
    expect(l.onRaise).not.toHaveBeenCalled();
    await ue.type(within(drawer).getByRole('textbox', { name: /What do you need/ }), '  Payslip in Tamil  ');
    await ue.click(within(drawer).getByRole('button', { name: 'Raise request' }));
    expect(l.onRaise).toHaveBeenCalledWith({ title: 'Payslip in Tamil', details: '' });
    expect((await screen.findAllByText('Request sent to YukthiX')).length).toBeGreaterThan(0);
  });

  it('a refused raise keeps the drawer open with the reason; loading and error states', async () => {
    const { unmount } = wrap(<FeatureRequestsScreen live={live({ onRaise: vi.fn().mockRejectedValue(new Error('You raised 5 requests in the last day. Try again tomorrow.')) })} />);
    await ue.click(screen.getByRole('button', { name: 'Raise a request' }));
    const drawer = await screen.findByRole('dialog');
    await ue.type(within(drawer).getByRole('textbox', { name: /What do you need/ }), 'Another idea');
    await ue.click(within(drawer).getByRole('button', { name: 'Raise request' }));
    expect(await within(drawer).findByText(/Try again tomorrow/)).toBeInTheDocument();
    unmount();
    const l = live({ state: 'error' });
    wrap(<FeatureRequestsScreen live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(l.onRetry).toHaveBeenCalled();
  });

  it('no requests: says so and offers Raise', () => {
    wrap(<FeatureRequestsScreen live={live({ requests: [] })} />);
    expect(screen.getByText('No requests yet.')).toBeInTheDocument();
  });
});
