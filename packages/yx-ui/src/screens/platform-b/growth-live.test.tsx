import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { SwitchOnScreen } from './growth-screens';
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
