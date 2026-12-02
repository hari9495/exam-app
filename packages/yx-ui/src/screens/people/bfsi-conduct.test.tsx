import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { ToastProvider } from '../../components/notify';
import { BfsiPhone, CodeOfConductSignOff, type ConductPolicy, type LiveConduct } from './selfservice';

// 2990: the code of conduct signed off once a version with a one-time code (BFSI page and BfsiPhone), positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const POLICY: ConductPolicy = { id: 'p1', title: 'Code of conduct', version: 'v3', versionId: 'v3id', changeSummary: 'Gifts limit ₹2,000; new trading-window rules.', method: 'otp', typedName: false, myName: 'Arjun Kulkarni', acknowledged: null, status: 'pending' };
const conduct = (o: Partial<LiveConduct> = {}, p: Partial<ConductPolicy> = {}): LiveConduct => ({
  state: 'ready',
  onRetry: vi.fn(),
  policy: { ...POLICY, ...p },
  onSendCode: vi.fn(async () => ({ to: 'ar••••@demo-org.test', minutes: 10 })),
  onSignOff: vi.fn(async () => {}),
  ...o,
});

describe('2990 code of conduct sign-off', () => {
  it('tick first; then the code goes by email; a 6-digit code signs off this version', async () => {
    const live = conduct();
    show(<CodeOfConductSignOff live={live} />);
    expect(screen.getByText('Code of conduct · v3')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send OTP to attest' }));
    expect(screen.getByText('Tick that you have read and will follow the code of conduct.')).toBeInTheDocument();
    expect(live.onSendCode).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('checkbox', { name: /I have read and will follow/ }));
    await ue.click(screen.getByRole('button', { name: 'Send OTP to attest' }));
    expect(live.onSendCode).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Sent by email to ar••••@demo-org.test/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Sign off' }));
    expect(screen.getByText('Enter the 6-digit code from the email.')).toBeInTheDocument();
    expect(live.onSignOff).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: /One-time code/ }), '123456');
    await ue.click(screen.getByRole('button', { name: 'Sign off' }));
    await waitFor(() => expect(live.onSignOff).toHaveBeenCalledWith({ code: '123456' }));
    expect((await screen.findAllByText('Code of conduct v3 signed off')).length).toBeGreaterThan(0);
  });

  it('a wrong or expired code shows why; the typed name is asked when the company wants it', async () => {
    const live = conduct({ onSignOff: vi.fn(async () => { throw new Error('That code is not right or has expired. Ask for a new code.'); }) }, { typedName: true });
    show(<CodeOfConductSignOff live={live} />);
    await ue.click(screen.getByRole('checkbox', { name: /I have read and will follow/ }));
    await ue.click(screen.getByRole('button', { name: 'Send OTP to attest' }));
    expect(screen.getByText('Type your name as on your record: Arjun Kulkarni.')).toBeInTheDocument();
    expect(live.onSendCode).not.toHaveBeenCalled();
    await ue.type(screen.getByRole('textbox', { name: /Type your full name/ }), 'Arjun Kulkarni');
    await ue.click(screen.getByRole('button', { name: 'Send OTP to attest' }));
    await ue.type(screen.getByRole('textbox', { name: /One-time code/ }), '000000');
    await ue.click(screen.getByRole('button', { name: 'Sign off' }));
    expect(await screen.findByText('That code is not right or has expired. Ask for a new code.')).toBeInTheDocument();
    expect(live.onSignOff).toHaveBeenCalledWith({ code: '000000', typedName: 'Arjun Kulkarni' });
  });

  it('this version already signed off: no form; none published says so; a load error retries', async () => {
    const r = show(<CodeOfConductSignOff live={conduct({}, { status: 'acknowledged', acknowledged: { version: 'v3', at: '2026-11-20T05:30:00Z' } })} />);
    expect(screen.getByText('Signed off: Code of conduct v3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Send OTP|Sign off/ })).not.toBeInTheDocument();
    r.unmount();
    const r2 = show(<CodeOfConductSignOff live={conduct({ state: 'none', policy: null })} />);
    expect(screen.getByText('No code of conduct to sign yet')).toBeInTheDocument();
    r2.unmount();
    const l = conduct({ state: 'error', policy: null });
    show(<CodeOfConductSignOff live={l} />);
    await ue.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(l.onRetry).toHaveBeenCalled();
  });

  it('BfsiPhone: the sign-off with full-width buttons, and the annual declaration a tap away', async () => {
    const onOpenDeclaration = vi.fn();
    show(<BfsiPhone live={{ conduct: conduct(), onOpenDeclaration }} />);
    expect(screen.getByRole('heading', { name: 'Code of conduct' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send OTP to attest' })).toHaveAttribute('data-full');
    await ue.click(screen.getByRole('button', { name: /annual declaration/i }));
    expect(onOpenDeclaration).toHaveBeenCalled();
  });
});
