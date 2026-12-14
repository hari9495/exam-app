import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ForgotPasswordScreen, ResetPasswordScreen, SignInScreen, StaffSignInScreen, type SignInFields, type SignInScreenProps, type SignInStep } from './sign-in';
import { MfaChallengeScreen, MfaEnrolScreen, StepUpDialog } from './mfa';
import { MeSecurityScreen, type MeSecurityScreenProps } from './me-security';
import { ANY_FAILURE, LoginActivityScreen, NO_FILTERS, type LoginActivityScreenProps } from './login-activity';
import { SecuritySettingsScreen, policyChanges, policyErrors, type SecuritySettingsScreenProps } from './security-settings';
import { deviceLabel, errorText } from './kit';
import type { LoginEventRow } from './types';
import { ADMINS, COMPANIES, FLOOR, IDPS, MFA_ENROLLED, MFA_NONE, MY_HISTORY, MY_SESSIONS, NOW, ORG_EVENTS, ORG_SESSIONS, PEOPLE, POLICY, PROVIDERS, RECOVERY_CODES, TOTP_SETUP } from './data';
import { GROUP_2 } from '../settings/registry-g1-g2';

function SignIn(over: Partial<SignInScreenProps> & { start?: Partial<SignInFields> }) {
  const { start, ...rest } = over;
  const [fields, setFields] = useState<SignInFields>({ identifier: '', mobile: '', password: '', code: '', ...start });
  const [step, setStep] = useState<SignInStep>(over.step ?? 'identify');
  return (
    <SignInScreen
      fields={fields}
      onFieldChange={(k, v) => setFields((f) => ({ ...f, [k]: v }))}
      providers={[]}
      onIdentify={() => setStep('password')}
      onPasswordSubmit={vi.fn()}
      onSendCode={vi.fn()}
      onVerifyCode={vi.fn()}
      onRestart={() => setStep('identify')}
      onSso={vi.fn()}
      onPickCompany={vi.fn()}
      forgotPasswordHref="/forgot-password"
      {...rest}
      step={step}
    />
  );
}

const DIVYA = { identifier: 'divya.r@kaverifoods.in' };
const KAVERI = { name: 'Kaveri Foods Pvt Ltd', logoUrl: null };
const ALL_WAYS = { google: true, microsoft: true, sms: true, whatsapp: true, emailCode: true };

describe('SignInScreen (work email first, no company code)', () => {
  it('asks only for a work email first, never a company code', async () => {
    const onIdentify = vi.fn();
    render(<SignIn onIdentify={onIdentify} />);
    expect(screen.queryByLabelText(/company/i)).toBeNull();
    expect(screen.queryByLabelText(/password/i)).toBeNull();
    const go = screen.getByRole('button', { name: 'Continue' });
    // Never greyed out: pressed too early it says what is missing and puts the cursor in the box.
    expect(go).toBeEnabled();
    await userEvent.click(go);
    expect(onIdentify).not.toHaveBeenCalled();
    expect(screen.getByText('Enter your work email.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Work email/)).toHaveFocus();
    await userEvent.type(screen.getByLabelText(/Work email/), '+919845012345');
    await userEvent.click(go);
    expect(onIdentify).not.toHaveBeenCalled();
    expect(screen.getByText('Enter your full email, like name@company.com')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(/Work email/));
    await userEvent.type(screen.getByLabelText(/Work email/), DIVYA.identifier);
    await userEvent.click(go);
    expect(onIdentify).toHaveBeenCalledOnce();
  });

  it("then 'or' and the other ways in, in the founder's order, each with its mark", async () => {
    const onMobile = vi.fn();
    const onSocial = vi.fn();
    render(<SignIn options={ALL_WAYS} onMobile={onMobile} onSocial={onSocial} />);
    expect(screen.getByRole('separator')).toHaveTextContent('or');
    const ways = within(screen.getByRole('group', { name: 'Other ways to sign in' })).getAllByRole('button');
    expect(ways.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Continue with mobile', 'Continue with Microsoft', 'Continue with Google']);
    // Bordered buttons (R2), each with its decorative mark.
    for (const b of ways) {
      expect(b).toHaveAttribute('data-variant', 'secondary');
      expect(b.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    }
    expect(ways[1].querySelectorAll('rect')).toHaveLength(4);
    expect([...ways[2].querySelectorAll('path')].map((p) => p.getAttribute('class'))).toEqual(['yx-mark-google-red', 'yx-mark-google-blue', 'yx-mark-google-yellow', 'yx-mark-google-green']);
    await userEvent.click(ways[0]);
    expect(onMobile).toHaveBeenCalledOnce();
    await userEvent.click(ways[1]);
    expect(onSocial).toHaveBeenLastCalledWith('microsoft');
    await userEvent.click(ways[2]);
    expect(onSocial).toHaveBeenLastCalledWith('google');
  });

  it("hides each way that is off, and the 'or' when none is on", () => {
    const { unmount } = render(<SignIn options={{ ...ALL_WAYS, sms: false, whatsapp: false, google: false }} onMobile={vi.fn()} onSocial={vi.fn()} />);
    const ways = within(screen.getByRole('group', { name: 'Other ways to sign in' })).getAllByRole('button');
    expect(ways.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Continue with Microsoft']);
    unmount();
    render(<SignIn options={{ google: false, microsoft: false, sms: false, whatsapp: false, emailCode: true }} onMobile={vi.fn()} onSocial={vi.fn()} />);
    expect(screen.queryByRole('separator')).toBeNull();
    // The frame's Accessibility button (answer 2331) is not a way to sign in.
    expect(screen.getAllByRole('button').filter((b) => b.getAttribute('aria-label') !== 'Accessibility')).toHaveLength(1);
  });

  it("a company's own Google provider replaces YukthiX's Google button", async () => {
    const onSso = vi.fn();
    const onSocial = vi.fn();
    render(<SignIn company={KAVERI} providers={PROVIDERS} options={ALL_WAYS} onSocial={onSocial} onSso={onSso} />);
    const ways = within(screen.getByRole('group', { name: 'Other ways to sign in' })).getAllByRole('button');
    expect(ways.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Continue with Microsoft', 'Continue with Google', 'Continue with Kaveri staff directory']);
    await userEvent.click(ways[1]);
    expect(onSso).toHaveBeenCalledWith(PROVIDERS[0].id);
    expect(onSocial).not.toHaveBeenCalled();
  });

  it('mobile: the number, then a code by SMS or WhatsApp, and a way back to the email', async () => {
    const onSendCode = vi.fn();
    render(<SignIn step="mobile" options={ALL_WAYS} onSendCode={onSendCode} />);
    const text = screen.getByRole('button', { name: 'Text me a code' });
    await userEvent.click(text);
    expect(onSendCode).not.toHaveBeenCalled();
    expect(screen.getByText('Enter your mobile number.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Mobile number/)).toHaveFocus();
    await userEvent.type(screen.getByLabelText(/Mobile number/), '98450 12345');
    await userEvent.click(text);
    expect(onSendCode).toHaveBeenLastCalledWith('sms');
    await userEvent.click(screen.getByRole('button', { name: 'Send a code on WhatsApp' }));
    expect(onSendCode).toHaveBeenLastCalledWith('whatsapp');
    await userEvent.click(screen.getByRole('button', { name: 'Use my work email instead' }));
    expect(screen.getByLabelText(/Work email/)).toBeInTheDocument();
  });

  it('mobile: nothing is sent for a short number; it is named on leaving the box or pressing, not while typing', async () => {
    const onSendCode = vi.fn();
    render(<SignIn step="mobile" options={ALL_WAYS} onSendCode={onSendCode} />);
    const box = screen.getByLabelText(/Mobile number/);
    await userEvent.type(box, '98450 123');
    expect(screen.queryByText(/Enter your full mobile number/)).toBeNull();
    await userEvent.tab();
    expect(screen.getByText('Enter your full mobile number, like 98450 12345')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send a code on WhatsApp' }));
    await userEvent.click(screen.getByRole('button', { name: 'Text me a code' }));
    expect(onSendCode).not.toHaveBeenCalled();
    expect(box).toHaveFocus();
    await userEvent.type(box, '45');
    expect(screen.queryByText(/Enter your full mobile number/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Text me a code' }));
    expect(onSendCode).toHaveBeenCalledWith('sms');
  });

  it('while a request runs, the other ways in send nothing more', async () => {
    const onSocial = vi.fn();
    const onMobile = vi.fn();
    render(<SignIn options={ALL_WAYS} onMobile={onMobile} onSocial={onSocial} busy />);
    for (const b of within(screen.getByRole('group', { name: 'Other ways to sign in' })).getAllByRole('button')) await userEvent.click(b);
    expect(onSocial).not.toHaveBeenCalled();
    expect(onMobile).not.toHaveBeenCalled();
  });

  it('the code box keeps digits only, at most 6 (letters are dropped as they are typed)', async () => {
    render(<SignIn step="mobile-code" options={ALL_WAYS} start={{ mobile: '9845012345' }} />);
    const box = screen.getByLabelText(/6-digit code/);
    await userEvent.type(box, '89253s1x99');
    expect(box).toHaveValue('892531');
    expect(box).toHaveAttribute('inputmode', 'numeric');
  });

  it('mobile with WhatsApp only: WhatsApp is the main button', async () => {
    const onSendCode = vi.fn();
    render(<SignIn step="mobile" options={{ ...ALL_WAYS, sms: false }} onSendCode={onSendCode} start={{ mobile: '9845012345' }} />);
    expect(screen.queryByRole('button', { name: 'Text me a code' })).toBeNull();
    const wa = screen.getByRole('button', { name: 'Send a code on WhatsApp' });
    expect(wa).toHaveAttribute('data-variant', 'primary');
    await userEvent.click(wa);
    expect(onSendCode).toHaveBeenLastCalledWith('whatsapp');
  });

  it('the mobile code: the number shown, how it went, and a new code by the same way', async () => {
    const onSendCode = vi.fn();
    const onVerifyCode = vi.fn();
    render(<SignIn step="mobile-code" codeChannel="whatsapp" options={ALL_WAYS} start={{ mobile: '+91 98450 12345' }} onSendCode={onSendCode} onVerifyCode={onVerifyCode} />);
    expect(screen.getByText('+91 98450 12345')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('by WhatsApp');
    await userEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    expect(onSendCode).toHaveBeenLastCalledWith('whatsapp');
    await userEvent.type(screen.getByLabelText(/6-digit code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onVerifyCode).toHaveBeenCalledOnce();
  });

  it('then the password, with the email shown and a way back', async () => {
    const onPasswordSubmit = vi.fn();
    render(<SignIn onPasswordSubmit={onPasswordSubmit} />);
    await userEvent.type(screen.getByLabelText(/Work email/), DIVYA.identifier);
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(DIVYA.identifier)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Password/), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onPasswordSubmit).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/forgot-password');
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByLabelText(/Work email/)).toBeInTheDocument();
  });

  it('offers an emailed code instead only where it is on', async () => {
    const onSendCode = vi.fn();
    const { unmount } = render(<SignIn step="password" start={DIVYA} onSendCode={onSendCode} />);
    await userEvent.click(screen.getByRole('button', { name: 'Email me a code instead' }));
    expect(onSendCode).toHaveBeenCalledOnce();
    expect(onSendCode.mock.lastCall?.[0]).toBeUndefined(); // by email
    unmount();
    // The known company turned email codes off: no button that would silently send nothing.
    render(<SignIn step="password" start={DIVYA} options={{ ...ALL_WAYS, emailCode: false }} onSendCode={onSendCode} />);
    expect(screen.queryByRole('button', { name: 'Email me a code instead' })).toBeNull();
  });

  it('shows the remembered company with "Not your company?", and its providers', async () => {
    const onForgetCompany = vi.fn();
    const onSso = vi.fn();
    render(<SignIn company={KAVERI} onForgetCompany={onForgetCompany} providers={PROVIDERS} onSso={onSso} />);
    expect(screen.getByRole('status')).toHaveTextContent('Signing in to Kaveri Foods Pvt Ltd');
    await userEvent.click(screen.getByRole('button', { name: 'Not your company?' }));
    expect(onForgetCompany).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(onSso).toHaveBeenCalledWith(PROVIDERS[0].id);
  });

  it('a company from the web address has no "Not your company?" button', () => {
    render(<SignIn company={KAVERI} />);
    expect(screen.queryByRole('button', { name: 'Not your company?' })).toBeNull();
  });

  it('"Choose your company" lists the companies by name and picks one', async () => {
    const onPickCompany = vi.fn();
    render(<SignIn step="choose-company" start={DIVYA} companies={COMPANIES} onPickCompany={onPickCompany} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Choose your company' })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Companies' });
    expect(within(list).getAllByRole('button')).toHaveLength(COMPANIES.length);
    for (const c of COMPANIES) expect(within(list).getByRole('button', { name: c.name })).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: COMPANIES[1].name }));
    expect(onPickCompany).toHaveBeenCalledWith(COMPANIES[1].id);
  });

  it('says where it is going: the company sign-in page, or Google / Microsoft', () => {
    const { unmount } = render(<SignIn step="redirecting" />);
    expect(screen.getByRole('status')).toHaveTextContent("Taking you to your company's sign-in page");
    unmount();
    render(<SignIn step="redirecting" redirectingTo="Microsoft" />);
    expect(screen.getByRole('status')).toHaveTextContent('Taking you to Microsoft');
  });

  it('asks for the code after one was sent', async () => {
    const onVerifyCode = vi.fn();
    render(<SignIn step="code" start={DIVYA} onVerifyCode={onVerifyCode} />);
    await userEvent.type(screen.getByLabelText(/6-digit code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(onVerifyCode).toHaveBeenCalledOnce();
  });

  it('announces errors', () => {
    render(<SignIn step="password" start={DIVYA} error="Invalid email or password." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
  });
});

describe('SecuritySettingsScreen email domains', () => {
  it('shows each domain, the TXT record to add, and checks it', async () => {
    const onVerifyDomain = vi.fn().mockRejectedValueOnce(new Error('No TXT record on kaveri.co.in yet.')).mockResolvedValueOnce(undefined);
    const domains = [
      { domain: 'kaverifoods.in', verifiedAt: '2026-09-20T10:00:00+05:30', txtRecord: { name: 'kaverifoods.in', value: 'yukthix-domain-verification=a' } },
      { domain: 'kaveri.co.in', verifiedAt: null, txtRecord: { name: 'kaveri.co.in', value: 'yukthix-domain-verification=b' } },
    ];
    render(<SecuritySettingsScreen state="ready" policy={POLICY} floor={FLOOR} providers={IDPS} admins={ADMINS} providersHref="#" onSave={vi.fn()} domains={domains} onVerifyDomain={onVerifyDomain} />);
    const list = screen.getByRole('list', { name: 'Email domains' });
    expect(within(list).getByText('Verified')).toBeInTheDocument();
    expect(within(list).getByText('yukthix-domain-verification=b')).toBeInTheDocument();
    expect(within(list).queryByText('yukthix-domain-verification=a')).toBeNull();
    const check = within(list).getByRole('button', { name: 'Check record' });
    await userEvent.click(check);
    expect(onVerifyDomain).toHaveBeenCalledWith('kaveri.co.in');
    expect(await screen.findByText('No TXT record on kaveri.co.in yet.')).toBeInTheDocument();
    await userEvent.click(check);
    expect(onVerifyDomain).toHaveBeenCalledTimes(2);
  });

  it('shows a lapsed domain as lapsed, with its TXT record and a way to check it again', async () => {
    const onVerifyDomain = vi.fn().mockResolvedValue(undefined);
    const domains = [
      { domain: 'kaverifoods.in', verifiedAt: null, lapsedAt: '2026-10-05T12:00:00+05:30', txtRecord: { name: 'kaverifoods.in', value: 'yukthix-domain-verification=a' } },
    ];
    render(<SecuritySettingsScreen state="ready" policy={POLICY} floor={FLOOR} providers={IDPS} admins={ADMINS} providersHref="#" onSave={vi.fn()} domains={domains} onVerifyDomain={onVerifyDomain} />);
    const list = screen.getByRole('list', { name: 'Email domains' });
    expect(within(list).getByText('Lapsed')).toBeInTheDocument();
    expect(within(list).queryByText('Verified')).toBeNull();
    expect(within(list).getByText(/sign-ins no longer go to your identity provider/)).toHaveTextContent('lapsed 5 Oct 2026');
    expect(within(list).getByText('yukthix-domain-verification=a')).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: 'Check record' }));
    expect(onVerifyDomain).toHaveBeenCalledWith('kaverifoods.in');
  });
});

describe('SecuritySettingsScreen save errors', () => {
  it('after a failed Save, typing in another field shows no new error', async () => {
    render(<SecuritySettingsScreen state="ready" policy={POLICY} floor={FLOOR} providers={IDPS} admins={ADMINS} providersHref="#" onSave={vi.fn()} />);
    const lock = screen.getByRole('textbox', { name: /Lock after/ });
    await userEvent.clear(lock);
    await userEvent.type(lock, '2');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Lock after must be between');

    const pwd = screen.getByRole('textbox', { name: /Minimum password length/ });
    await userEvent.clear(pwd);
    await userEvent.type(pwd, '1');
    expect(screen.queryByText(/Minimum password length must be between/)).toBeNull();
    await userEvent.type(pwd, '4');

    await userEvent.clear(lock);
    await userEvent.type(lock, '5');
    expect(screen.queryByText(/Lock after must be between/)).toBeNull();
  });
});

describe('StaffSignInScreen', () => {
  it('takes a staff email and password, with no company or other ways in', async () => {
    const onSubmit = vi.fn();
    function Harness() {
      const [email, setEmail] = useState('');
      const [password, setPassword] = useState('');
      return <StaffSignInScreen email={email} password={password} onEmailChange={setEmail} onPasswordChange={setPassword} onSubmit={onSubmit} error="Wrong email or password. Try again." />;
    }
    render(<Harness />);
    expect(screen.getByRole('heading', { level: 1, name: 'YukthiX staff sign-in' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Wrong email or password');
    const go = screen.getByRole('button', { name: 'Continue' });
    await userEvent.click(go);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Enter your staff email.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Staff email/)).toHaveFocus();
    await userEvent.type(screen.getByLabelText(/Staff email/), 'ops@yukthix.test');
    await userEvent.type(screen.getByLabelText(/^Password/), 'Staff-Passw0rd-26');
    await userEvent.click(go);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Continue with/)).toBeNull();
  });
});

describe('ForgotPasswordScreen', () => {
  it('asks for the work email only, and answers the same whether or not an account exists', async () => {
    const onSubmit = vi.fn();
    function Forgot() {
      const [email, setEmail] = useState('');
      const [sent, setSent] = useState(false);
      return <ForgotPasswordScreen email={email} onEmailChange={setEmail} onSubmit={() => (onSubmit(), setSent(true))} sent={sent} signInHref="/yx/sign-in" />;
    }
    render(<Forgot />);
    expect(screen.queryByLabelText(/company/i)).toBeNull();
    await userEvent.type(screen.getByLabelText(/Work email/), 'divya.r@kaverifoods.in');
    await userEvent.click(screen.getByRole('button', { name: 'Email me a reset link' }));
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('If divya.r@kaverifoods.in has a YukthiX account, we sent it a reset link.');
  });
});

describe('second step', () => {
  it('signs in with a passkey proof', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<MfaChallengeScreen factors={['passkey', 'totp']} getPasskey={async () => ({ id: 'cred' })} submit={submit} onStartAgain={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Passkey' }));
    expect(submit).toHaveBeenCalledWith({ factor: 'passkey', credential: { id: 'cred' } });
  });

  it('sends an authenticator code and shows a refusal', async () => {
    const submit = vi.fn().mockRejectedValue(new Error('That code is not right.'));
    render(<MfaChallengeScreen factors={['passkey', 'totp']} getPasskey={vi.fn()} submit={submit} onStartAgain={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Authenticator app' }));
    // Confirm pressed with no code: nothing is sent; the box says why and takes the focus.
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByText('Enter the 6-digit code.')).toBeInTheDocument();
    expect(screen.getByLabelText(/6-digit code/)).toHaveFocus();
    await userEvent.type(screen.getByLabelText(/6-digit code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(submit).toHaveBeenCalledWith({ factor: 'totp', code: '123456' });
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is not right.');
  });

  it('explains a closed passkey prompt without blaming the person', async () => {
    const cancelled = Object.assign(new Error('The operation either timed out or was not allowed.'), { name: 'NotAllowedError' });
    render(<MfaChallengeScreen factors={['passkey']} getPasskey={() => Promise.reject(cancelled)} submit={vi.fn()} onStartAgain={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Passkey' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('closed or timed out');
  });

  it('offers a texted code only where the API allows it', async () => {
    const sendCode = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(<MfaChallengeScreen factors={['totp']} getPasskey={vi.fn()} submit={vi.fn()} sendCode={sendCode} onStartAgain={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Text message' })).toBeNull();
    rerender(<MfaChallengeScreen factors={['totp', 'otp']} getPasskey={vi.fn()} submit={vi.fn()} sendCode={sendCode} onStartAgain={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Text message' }));
    await userEvent.click(screen.getByRole('button', { name: 'Text me a code' }));
    expect(sendCode).toHaveBeenCalledWith('sms');
    expect(await screen.findByText(/We sent a code by SMS/)).toBeInTheDocument();
  });

  it('step-up never offers a texted code', () => {
    render(<StepUpDialog open onCancel={vi.fn()} factors={['totp', 'otp']} getPasskey={vi.fn()} submit={vi.fn()} setupHref="/yx/me/security" />);
    expect(screen.getByRole('dialog', { name: "Confirm it's you" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Text message' })).toBeNull();
  });

  it('step-up without a factor points to set-up', () => {
    render(<StepUpDialog open onCancel={vi.fn()} factors={[]} getPasskey={vi.fn()} submit={vi.fn()} setupHref="/yx/me/security" />);
    expect(screen.getByRole('link', { name: /Set one up/ })).toHaveAttribute('href', '/yx/me/security');
  });
});

describe('MfaEnrolScreen', () => {
  const base = { allowedFactors: ['passkey', 'totp'], onStartTotp: async () => TOTP_SETUP, onConfirmTotp: async () => ({ recoveryCodes: RECOVERY_CODES }), now: NOW };

  it('shows the recovery codes once and continues only after they are saved', async () => {
    const onContinue = vi.fn();
    render(<MfaEnrolScreen {...base} dueAt="2026-10-08T00:00:00+05:30" onAddPasskey={async () => ({ recoveryCodes: RECOVERY_CODES })} onContinue={onContinue} />);
    await userEvent.click(screen.getByRole('button', { name: /^Passkey/ }));
    const list = await screen.findByRole('list', { name: 'Recovery codes' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    const go = screen.getByRole('button', { name: 'Continue' });
    await userEvent.click(go);
    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByText('Save the codes, then tick this box.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'I have saved my recovery codes' })).toHaveFocus();
    await userEvent.click(screen.getByRole('checkbox', { name: 'I have saved my recovery codes' }));
    await userEvent.click(go);
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it('sets up an authenticator app from the QR code', async () => {
    const onConfirmTotp = vi.fn().mockResolvedValue({ recoveryCodes: RECOVERY_CODES });
    render(<MfaEnrolScreen {...base} onConfirmTotp={onConfirmTotp} dueAt="2026-10-08T00:00:00+05:30" onAddPasskey={vi.fn()} onContinue={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Authenticator app' }));
    expect(await screen.findByRole('img', { name: /QR code/ })).toBeInTheDocument();
    expect(screen.getByText(TOTP_SETUP.secret.match(/.{1,4}/g)!.join(' '))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy key' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/6-digit code/), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(onConfirmTotp).toHaveBeenCalledWith('654321');
  });

  it('allows "Remind me later" only during the grace period', () => {
    const { rerender } = render(<MfaEnrolScreen {...base} dueAt="2026-10-08T00:00:00+05:30" onAddPasskey={vi.fn()} onContinue={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Remind me later' })).toBeInTheDocument();
    rerender(<MfaEnrolScreen {...base} dueAt="2026-09-20T00:00:00+05:30" onAddPasskey={vi.fn()} onContinue={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Remind me later' })).toBeNull();
  });
});

function Me(over: Partial<MeSecurityScreenProps>) {
  return (
    <MeSecurityScreen
      state="ready"
      mfa={MFA_ENROLLED}
      sessions={MY_SESSIONS}
      history={MY_HISTORY}
      historyState="ready"
      historyFilter="all"
      onHistoryFilter={vi.fn()}
      onHistoryPage={vi.fn()}
      onAddPasskey={vi.fn()}
      onStartTotp={vi.fn()}
      onConfirmTotp={vi.fn()}
      onRemoveFactor={vi.fn()}
      onRenamePasskey={vi.fn()}
      onNewRecoveryCodes={vi.fn()}
      onSendMobileCode={vi.fn()}
      onVerifyMobile={vi.fn()}
      onRemoveMobile={vi.fn()}
      onSignOutSession={vi.fn()}
      onSignOutOthers={vi.fn()}
      now={NOW}
      {...over}
    />
  );
}

describe('MeSecurityScreen', () => {
  it('YukthiX staff see their own console roles (answer 1166); with none it says so; company people see no such card', () => {
    const { unmount } = render(<Me staffRoles={[{ label: 'Rules editor', does: ['Draft, review and publish rule sets'] }]} />);
    expect(screen.getByText('Your console roles')).toBeInTheDocument();
    expect(screen.getByText('Draft, review and publish rule sets')).toBeInTheDocument();
    unmount();
    const none = render(<Me staffRoles={[]} />);
    expect(screen.getByText(/No role yet/)).toBeInTheDocument();
    none.unmount();
    render(<Me />);
    expect(screen.queryByText('Your console roles')).toBeNull();
  });

  it('lists sign-in methods, sessions and history', () => {
    render(<Me />);
    expect(within(screen.getByRole('list', { name: 'Your sign-in methods' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('This browser')).toBeInTheDocument();
    expect(screen.getAllByText('New device').length).toBeGreaterThan(0);
  });

  it('removes a factor after confirming', async () => {
    const onRemoveFactor = vi.fn().mockResolvedValue(undefined);
    render(<Me onRemoveFactor={onRemoveFactor} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Passkey · Office laptop' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(onRemoveFactor).toHaveBeenCalledWith(MFA_ENROLLED.factors[0]);
  });

  it("won't remove the only factor when the role needs one, and says why when pressed", async () => {
    const onRemoveFactor = vi.fn();
    render(<Me mfa={{ ...MFA_ENROLLED, factors: MFA_ENROLLED.factors.slice(0, 1) }} onRemoveFactor={onRemoveFactor} />);
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Passkey · Office laptop' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent("You can't remove your only sign-in method");
    expect(onRemoveFactor).not.toHaveBeenCalled();
  });

  it('warns when the role needs a sign-in method and none is set up', () => {
    render(<Me mfa={MFA_NONE} />);
    expect(screen.getByText(/Set this up by 8 Oct 2026/)).toBeInTheDocument();
  });

  it('signs out another session, never the current one', async () => {
    const onSignOutSession = vi.fn().mockResolvedValue(undefined);
    render(<Me onSignOutSession={onSignOutSession} />);
    const buttons = screen.getAllByRole('button', { name: /^Sign out Safari on iOS/ });
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0]);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' }));
    expect(onSignOutSession).toHaveBeenCalledWith(MY_SESSIONS[1]);
  });

  it('shows new recovery codes once', async () => {
    render(<Me onNewRecoveryCodes={async () => RECOVERY_CODES} />);
    await userEvent.click(screen.getByRole('button', { name: 'Make new codes' }));
    expect(await screen.findByRole('list', { name: 'Recovery codes' })).toBeInTheDocument();
  });

  it('downloads the recovery codes as a text file made in the browser', async () => {
    const parts: BlobPart[][] = [];
    const created = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (parts.push([b as Blob]), 'blob:x'));
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<Me onNewRecoveryCodes={async () => RECOVERY_CODES} />);
    await userEvent.click(screen.getByRole('button', { name: 'Make new codes' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Download' }));
    expect(clicked).toHaveBeenCalled();
    expect(await (parts[0][0] as Blob).text()).toContain(RECOVERY_CODES[0]);
    created.mockRestore();
    clicked.mockRestore();
  });

  it('changes the password after checking the two new ones match', async () => {
    const onChangePassword = vi.fn().mockResolvedValue(undefined);
    render(<Me onChangePassword={onChangePassword} />);
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await userEvent.type(screen.getByLabelText(/^Current password/), 'Passw0rd!2026');
    await userEvent.type(screen.getAllByLabelText(/^New password/)[0], 'Kaveri@Test2026');
    await userEvent.type(screen.getAllByLabelText(/^New password/)[1], 'Kaveri@Test2027');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('The two new passwords are not the same.')).toBeInTheDocument();
    expect(onChangePassword).not.toHaveBeenCalled();
    await userEvent.clear(screen.getAllByLabelText(/^New password/)[1]);
    await userEvent.type(screen.getAllByLabelText(/^New password/)[1], 'Kaveri@Test2026');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(onChangePassword).toHaveBeenCalledWith('Passw0rd!2026', 'Kaveri@Test2026');
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
  });

  it('verifies a mobile number by text', async () => {
    const onSendMobileCode = vi.fn().mockResolvedValue('+919845012345');
    const onVerifyMobile = vi.fn().mockResolvedValue(undefined);
    render(<Me mfa={{ ...MFA_ENROLLED, mobileNumber: null }} onSendMobileCode={onSendMobileCode} onVerifyMobile={onVerifyMobile} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Mobile number' }), '+91 98450 12345');
    await userEvent.click(screen.getByRole('button', { name: 'Text me a code' }));
    expect(onSendMobileCode).toHaveBeenCalledWith('+91 98450 12345');
    await userEvent.type(await screen.findByLabelText(/Code from the text/), '112233');
    await userEvent.click(screen.getByRole('button', { name: 'Verify number' }));
    expect(onVerifyMobile).toHaveBeenCalledWith('112233');
  });

  it('confirms the number HR set with the texted code, or texts it again (answer 3227)', async () => {
    const onConfirmPendingMobile = vi.fn().mockRejectedValueOnce(new Error('That code is not right or has expired. Ask for a new one.')).mockResolvedValue(undefined);
    const onResendPendingMobile = vi.fn().mockResolvedValue(undefined);
    render(<Me mfa={{ ...MFA_ENROLLED, mobileNumber: null, pendingMobileNumber: '+919845012345' }} onConfirmPendingMobile={onConfirmPendingMobile} onResendPendingMobile={onResendPendingMobile} />);
    expect(screen.getByRole('status')).toHaveTextContent(/HR added .*98450 12345.* It is not used until you do/);
    // Negative: pressed too early it asks for the code; a wrong code shows the refusal and nothing is confirmed.
    await userEvent.click(screen.getByRole('button', { name: 'Confirm number' }));
    expect(await screen.findByText('Enter the 6-digit code from the text.')).toBeInTheDocument();
    expect(onConfirmPendingMobile).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/Code from the text/), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm number' }));
    expect(await screen.findByText(/not right or has expired/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Text the code again' }));
    expect(onResendPendingMobile).toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText(/Code from the text/));
    await userEvent.type(screen.getByLabelText(/Code from the text/), '112233');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm number' }));
    expect(onConfirmPendingMobile).toHaveBeenLastCalledWith('112233');
  });

  it('has loading and error states', () => {
    const { rerender } = render(<Me state="error" onRetry={vi.fn()} />);
    expect(screen.getByText("We couldn't load your security settings.")).toBeInTheDocument();
    rerender(<Me state="loading" />);
    expect(screen.queryByText('Sign-in methods')).toBeNull();
  });
});

function Activity(over: Partial<LoginActivityScreenProps>) {
  return (
    <LoginActivityScreen
      tab="events"
      onTabChange={vi.fn()}
      events={ORG_EVENTS}
      eventsState="ready"
      filters={NO_FILTERS}
      onFiltersChange={vi.fn()}
      onEventsPage={vi.fn()}
      failedLast24h={2}
      people={PEOPLE}
      sessions={ORG_SESSIONS}
      sessionsState="ready"
      onSessionsPage={vi.fn()}
      onRevokeSession={vi.fn()}
      {...over}
    />
  );
}

describe('LoginActivityScreen', () => {
  it('shows attempts with person, result and method', () => {
    render(<Activity />);
    expect(screen.getAllByText('ramesh.g@kaverifoods.in').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Code by SMS').length).toBeGreaterThan(0);
  });

  it('flags a spike of failed attempts once, and filters to the same failures the count means', async () => {
    const onFiltersChange = vi.fn();
    render(<Activity failedLast24h={46} onFiltersChange={onFiltersChange} />);
    expect(screen.getAllByText(/46 failed/)).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Show failed attempts' }));
    expect(onFiltersChange).toHaveBeenCalledWith(expect.objectContaining({ result: ANY_FAILURE }));
    // The same set is a choice in the Result filter, so the chosen filter reads back.
    await userEvent.click(screen.getByRole('combobox', { name: 'Result' }));
    expect(await screen.findByRole('option', { name: 'Any failure' })).toBeInTheDocument();
  });

  it('below a spike the count is a header fact', () => {
    render(<Activity failedLast24h={2} />);
    expect(screen.getByText('2 failed attempts in the last 24 hours')).toBeInTheDocument();
  });

  it('the Method filter lists Single sign-on once, for both kinds of provider', async () => {
    render(<Activity />);
    await userEvent.click(screen.getByRole('combobox', { name: 'Method' }));
    expect(await screen.findAllByRole('option', { name: 'Single sign-on' })).toHaveLength(1);
  });

  it('the Person filter asks the host to search (every user, not the first page) and keeps the matches it is given', async () => {
    const onPeopleSearch = vi.fn();
    render(<Activity onPeopleSearch={onPeopleSearch} people={[{ id: 'u-1', name: 'Divya Raghunathan', email: 'divya.r@kaverifoods.in' }]} />);
    await userEvent.click(screen.getByRole('combobox', { name: 'Person' }));
    await userEvent.type(await screen.findByPlaceholderText('Name or email'), 'zzz');
    await waitFor(() => expect(onPeopleSearch).toHaveBeenCalledWith('zzz'));
    // Not filtered locally: what the host returned is what is listed.
    expect(screen.getByRole('option', { name: /Divya/ })).toBeInTheDocument();
  });

  it('signs a person out after confirming', async () => {
    const onRevokeSession = vi.fn().mockResolvedValue(undefined);
    render(<Activity tab="sessions" onRevokeSession={onRevokeSession} />);
    await userEvent.click(screen.getByRole('button', { name: /^Sign out Suresh Pillai/ }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' }));
    expect(onRevokeSession).toHaveBeenCalledWith(ORG_SESSIONS.data[2]);
  });

  it('unlocks a locked person only with a reason, and only on rows that show a lock', async () => {
    const onUnlock = vi.fn().mockResolvedValue(undefined);
    render(<Activity onUnlock={onUnlock} />);
    // o-2 is the only row showing a lock for a known person.
    expect(screen.getAllByRole('button', { name: /^Unlock / })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Unlock ramesh.g@kaverifoods.in' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Unlock account' });
    await userEvent.click(confirm);
    expect(within(dialog).getByText('Enter a reason of at least 10 characters.')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'too short');
    await userEvent.click(confirm);
    expect(onUnlock).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByLabelText(/Reason/), ' - called him back on his desk phone');
    await userEvent.click(confirm);
    expect(onUnlock).toHaveBeenCalledWith(ORG_EVENTS.data[1], 'too short - called him back on his desk phone');
  });

  it('a passkey sign-in reads "Passkey", not "Two-step"; other full sign-ins still read "Two-step"', () => {
    const passkey = { ...ORG_SESSIONS.data[2], id: 's-pk', method: 'passkey', user: { email: 'divya.r@kaverifoods.in', name: 'Divya Raghunathan', role: 'org_admin' } };
    render(<Activity tab="sessions" sessions={{ ...ORG_SESSIONS, data: [passkey, ORG_SESSIONS.data[2]] }} />);
    const [pk, sso] = screen.getAllByRole('row').slice(1);
    expect(within(pk).getByText('Passkey')).toBeInTheDocument();
    expect(within(pk).queryByText('Two-step')).toBeNull();
    expect(within(sso).getByText('Two-step')).toBeInTheDocument();
  });

  it('offers Unlock only where the API says the lock still stands, never inferred from the page; the locking attempt is marked', () => {
    const row = (id: string, result: LoginEventRow['result'], reason: string | null = null, lockActive = false) =>
      ({ ...ORG_EVENTS.data[1], id, result, reason, lockActive }) as LoginEventRow;
    // Filtered to failures: the sign-in that ended lock a3 is not on the page, and the API says so.
    const rows = [row('a3', 'failed', 'bad_password+lockout_started'), row('b1', 'failed', 'bad_password+lockout_started', true), row('b0', 'failed', 'bad_password')];
    render(<Activity onUnlock={vi.fn()} events={{ ...ORG_EVENTS, data: rows, total: 3 }} />);
    expect(screen.getAllByRole('button', { name: /^Unlock / })).toHaveLength(1);
    const [a3, b1, b0] = screen.getAllByRole('row').slice(1);
    expect(within(b1).getByRole('button', { name: /^Unlock / })).toBeInTheDocument();
    expect(within(a3).getByText('Locked the account')).toBeInTheDocument();
    expect(within(b1).getByText('Locked the account')).toBeInTheDocument();
    expect(within(b0).queryByText('Locked the account')).toBeNull();
  });

  it('offers no Unlock without the permission (no handler)', () => {
    render(<Activity />);
    expect(screen.queryByRole('button', { name: /^Unlock / })).toBeNull();
  });

  it('says what to do when filters match nothing', () => {
    render(<Activity events={{ data: [], total: 0, page: 1, pageSize: 25 }} filters={{ ...NO_FILTERS, result: 'locked' }} />);
    expect(screen.getByText(/No results/)).toBeInTheDocument();
  });
});

function Settings(over: Partial<SecuritySettingsScreenProps>) {
  return <SecuritySettingsScreen state="ready" policy={POLICY} floor={FLOOR} providers={IDPS} admins={ADMINS} providersHref="/v2/settings/sso" onSave={vi.fn()} {...over} />;
}

describe('SecuritySettingsScreen', () => {
  it('shows the YukthiX minimum next to each limit', () => {
    render(<Settings />);
    expect(screen.getByText('YukthiX minimum: people in sensitive roles.')).toBeInTheDocument();
    expect(screen.getByText(/YukthiX minimum: 12 characters/)).toBeInTheDocument();
    expect(screen.getByText(/YukthiX maximum: 12 hours/)).toBeInTheDocument();
    // Negative: the older wording is gone everywhere on the page (W-013 F-1).
    expect(screen.queryByText(/Minimum allowed|maximum allowed/)).toBeNull();
    expect(screen.getByText(/Allowed: 5 minutes to 8 hours/)).toBeInTheDocument();
    expect(screen.getByText(/YukthiX minimum: lock by the 10th wrong try\. Allowed: 3 to 10\./)).toBeInTheDocument();
    expect(screen.getByText(/YukthiX minimum: 15 minutes\. Allowed: 15 minutes to 24 hours\./)).toBeInTheDocument();
  });

  it('saves a stricter lockout', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<Settings onSave={onSave} />);
    await userEvent.clear(screen.getByLabelText('Lock after'));
    await userEvent.type(screen.getByLabelText('Lock after'), '3');
    await userEvent.clear(screen.getByLabelText('Lock for'));
    await userEvent.type(screen.getByLabelText('Lock for'), '60');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).toHaveBeenCalledWith({ maxFailedAttempts: 3, lockMinutes: 60 });
  });

  it('refuses a lockout laxer than YukthiX allows', async () => {
    const onSave = vi.fn();
    render(<Settings onSave={onSave} />);
    await userEvent.clear(screen.getByLabelText('Lock after'));
    await userEvent.type(screen.getByLabelText('Lock after'), '11');
    await userEvent.clear(screen.getByLabelText('Lock for'));
    await userEvent.type(screen.getByLabelText('Lock for'), '10');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Lock after must be between 3 and 10');
    expect(screen.getByRole('alert')).toHaveTextContent('Lock for must be between 15 and 1440');
  });

  it('turns "Continue with Google / Microsoft" on per provider and saves only that', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<Settings onSave={onSave} />);
    const googleSwitch = screen.getByRole('switch', { name: 'Allow sign-in with Google' });
    expect(googleSwitch).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Allow sign-in with Microsoft' })).not.toBeChecked();
    await userEvent.click(googleSwitch);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).toHaveBeenCalledWith({ googleSignIn: true });
  });

  it('with sign-in only through the identity provider, the switches are off and say why', () => {
    render(<Settings policy={{ ...POLICY, ssoOnly: true, googleSignIn: true, breakGlassUserIds: [ADMINS[0].id, ADMINS[1].id] }} />);
    const googleSwitch = screen.getByRole('switch', { name: 'Allow sign-in with Google' });
    expect(googleSwitch).toBeDisabled();
    expect(googleSwitch).not.toBeChecked();
    expect(screen.getAllByText('Off while sign-in is only through your identity provider.')).toHaveLength(2);
  });

  it('saves only the changed fields', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<Settings onSave={onSave} />);
    const save = screen.getByRole('button', { name: 'Save changes' });
    // Nothing changed yet: pressing Save sends nothing, and the page says so beside the button.
    expect(screen.getByText('No changes yet')).toBeInTheDocument();
    await userEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('radio', { name: 'Everyone' }));
    await userEvent.type(screen.getByLabelText(/Sign out on the web after no activity/), '15');
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledWith({ mfaScope: 'all', sessionIdleMinutes: 15 });
    expect((await screen.findAllByText('Security settings saved'))[0]).toBeInTheDocument();
  });

  it('blocks a laxer or inconsistent policy and lists why', async () => {
    const onSave = vi.fn();
    render(<Settings onSave={onSave} />);
    await userEvent.click(screen.getByRole('checkbox', { name: /^Passkey/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /^Authenticator app/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Keep passkey or authenticator app allowed');
  });

  it('needs two emergency admins for single sign-on only', async () => {
    const onSave = vi.fn();
    render(<Settings onSave={onSave} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sign in only through your identity provider' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Name at least 2 emergency admins');
  });

  it("can't turn on single sign-on only without an active provider", () => {
    render(<Settings providers={IDPS.map((p) => ({ ...p, status: 'disabled' as const }))} />);
    expect(screen.getByRole('checkbox', { name: 'Sign in only through your identity provider' })).toBeDisabled();
  });

  it('shows a refused save', async () => {
    render(<Settings onSave={() => Promise.reject(new Error('203.0.113.0/33 is not a valid IP address or range.'))} />);
    await userEvent.type(screen.getByLabelText('Web app'), '203.0.113.0/33');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not a valid IP address');
  });

  it('has no-access, loading and error states', () => {
    const { rerender } = render(<Settings state="no-access" policy={null} floor={null} />);
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    rerender(<Settings state="error" policy={null} floor={null} onRetry={vi.fn()} />);
    expect(screen.getByText("We couldn't load the security settings.")).toBeInTheDocument();
  });
});

describe('helpers', () => {
  it('diffs and validates a policy against the floor', () => {
    expect(policyChanges(POLICY, { ...POLICY, ipAllowlistDesk: ['10.0.0.0/8'] })).toEqual({ ipAllowlistDesk: ['10.0.0.0/8'] });
    expect(policyErrors({ ...POLICY, sessionIdleMinutes: 300, sessionAbsoluteMinutes: 120 }, FLOOR, IDPS).map((e) => e.fieldId)).toEqual(['sec-idle']);
    expect(policyErrors({ ...POLICY, sessionIdleMinutes: 481 }, FLOOR, IDPS).map((e) => e.fieldId)).toContain('sec-idle');
    expect(policyErrors({ ...POLICY, passwordMinLength: 8 }, FLOOR, IDPS).map((e) => e.fieldId)).toEqual(['sec-password']);
    expect(policyErrors({ ...POLICY, maxFailedAttempts: 2, lockMinutes: 10 }, FLOOR, IDPS).map((e) => e.fieldId)).toEqual(['sec-lock-after', 'sec-lock-for']);
    expect(policyErrors({ ...POLICY, maxFailedAttempts: 11, lockMinutes: 1441 }, FLOOR, IDPS).map((e) => e.fieldId)).toEqual(['sec-lock-after', 'sec-lock-for']);
    expect(policyErrors(POLICY, FLOOR, IDPS)).toEqual([]);
  });

  it('names devices and errors in plain words', () => {
    expect(deviceLabel(MY_SESSIONS[0].userAgent)).toBe('Chrome on Windows');
    expect(deviceLabel(null)).toBe('Unknown device');
    expect(errorText(new Error('Too many attempts'))).toBe('Too many attempts');
  });
});


describe('ResetPasswordScreen', () => {
  function Harness({ onSubmit = vi.fn(), error = null as string | null }) {
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    return <ResetPasswordScreen password={password} confirm={confirm} onPasswordChange={setPassword} onConfirmChange={setConfirm} onSubmit={onSubmit} done={false} error={error} signInHref="/yx/sign-in" forgotHref="/yx/forgot-password" />;
  }

  it('sends only when both passwords match', async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/New password/), 'Kaveri-Recruit-Oct26');
    await userEvent.type(screen.getByLabelText(/Type it again/), 'Kaveri-Recruit-Oct2');
    // No message while typing; it shows once the person leaves the field.
    expect(screen.queryByText('The two passwords are not the same')).toBeNull();
    await userEvent.tab();
    expect(screen.getByText('The two passwords are not the same')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Type it again/)).toHaveFocus();
    await userEvent.type(screen.getByLabelText(/Type it again/), '6');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('offers a new link when this one has expired', () => {
    render(<Harness error="This reset link is invalid or has expired" />);
    expect(screen.getByRole('link', { name: 'Get a new link' })).toHaveAttribute('href', '/yx/forgot-password');
  });
});

describe('LoginActivityScreen results and access', () => {
  it('names a sent code in words, never the raw "code_sent"', () => {
    const sent = { ...ORG_EVENTS.data[0], id: 'e-code', result: 'code_sent' as const, method: 'otp_email' };
    render(<Activity events={{ ...ORG_EVENTS, data: [sent], total: 1 }} />);
    expect(screen.getByText('Code sent')).toBeInTheDocument();
    expect(screen.queryByText('code_sent')).toBeNull();
  });

  it('says "no access" without the permission, with no tabs or retry', () => {
    render(<Activity noAccess events={null} eventsState="error" />);
    expect(screen.getByText("You don't have access to login activity")).toBeInTheDocument();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull();
  });
});

describe('My security sign-in methods', () => {
  it('says which entry is a passkey, not only the device name', () => {
    render(<Me />);
    const list = screen.getByRole('list', { name: 'Your sign-in methods' });
    const passkey = MFA_ENROLLED.factors.find((f) => f.type === 'passkey')!;
    expect(within(list).getByText(`Passkey · ${passkey.label}`)).toBeInTheDocument();
  });
});

// Founder decision 7 Oct 2026: a passkey is a sign-in method in its own right.
describe('other ways that could not load', () => {
  it('a quiet line with a link-style "Try again" instead of nothing', async () => {
    const onRetryOptions = vi.fn();
    const { rerender } = render(<SignIn optionsFailed onRetryOptions={onRetryOptions} />);
    const line = screen.getByRole('status');
    expect(line).toHaveTextContent("Couldn't load other sign-in methods · Try again");
    const retry = within(line).getByRole('button', { name: 'Try again' });
    expect(retry).toHaveClass('yx-link');
    await userEvent.click(retry);
    expect(onRetryOptions).toHaveBeenCalledOnce();
    rerender(<SignIn options={ALL_WAYS} onMobile={vi.fn()} />);
    expect(screen.queryByText(/Couldn't load other sign-in methods/)).toBeNull();
  });

  it('company settings name them "Allowed sign-in methods"', () => {
    expect(JSON.stringify(GROUP_2)).toContain('"label":"Allowed sign-in methods"');
    expect(JSON.stringify(GROUP_2)).not.toContain('Allowed second steps');
  });
});

describe('passkey as a sign-in method', () => {
  it('Continue waits for a full email; a half email is named when the person leaves the box, not while typing', async () => {
    render(<SignIn />);
    const box = screen.getByLabelText(/Work email/);
    await userEvent.type(box, 'hr@demo');
    expect(screen.queryByText(/Enter your full email/)).toBeNull();
    await userEvent.tab();
    expect(screen.getByText('Enter your full email, like name@company.com')).toBeInTheDocument();
    await userEvent.type(box, '-org.test');
    expect(screen.queryByText(/Enter your full email/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('once an email is typed, Continue is the blue button and the passkey steps back (one blue button)', () => {
    render(<SignIn options={{ ...ALL_WAYS, passkey: true }} onPasskey={vi.fn()} onMobile={vi.fn()} onSocial={vi.fn()} start={{ identifier: 'hr@demo-org.test' }} />);
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('data-variant', 'primary');
    expect(screen.getByRole('button', { name: 'Sign in with a passkey' })).toHaveAttribute('data-variant', 'secondary');
  });

  it('"Sign in with a passkey" heads the other ways when the company allows it and the browser can; the email field offers passkeys in autofill', async () => {
    const onPasskey = vi.fn();
    const { rerender } = render(<SignIn options={{ ...ALL_WAYS, passkey: true }} onPasskey={onPasskey} onMobile={vi.fn()} onSocial={vi.fn()} />);
    expect(screen.getByLabelText(/Work email/)).toHaveAttribute('autocomplete', 'username webauthn');
    // SEC-01: the passkey is the main button, above the other ways and the work email (whose Continue steps back).
    const passkey = screen.getByRole('button', { name: 'Sign in with a passkey' });
    expect(passkey).toHaveAttribute('data-variant', 'primary');
    const ways = within(screen.getByRole('group', { name: 'Other ways to sign in' })).getAllByRole('button');
    expect(ways.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Continue with mobile', 'Continue with Microsoft', 'Continue with Google']);
    expect(passkey.compareDocumentPosition(ways[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveAttribute('data-variant', 'secondary');
    await userEvent.click(passkey);
    expect(onPasskey).toHaveBeenCalledOnce();
    // Company says no, or the browser can't (the host then passes no onPasskey): no button.
    rerender(<SignIn options={{ ...ALL_WAYS, passkey: false }} onPasskey={onPasskey} />);
    expect(screen.queryByRole('button', { name: 'Sign in with a passkey' })).toBeNull();
    rerender(<SignIn options={{ ...ALL_WAYS, passkey: true }} />);
    expect(screen.queryByRole('button', { name: 'Sign in with a passkey' })).toBeNull();
  });

  it('"Secure your account": a card per method, passkey recommended; a card goes straight into its method', async () => {
    const onAddPasskey = vi.fn().mockResolvedValue({ recoveryCodes: RECOVERY_CODES });
    const onStartTotp = vi.fn().mockResolvedValue(TOTP_SETUP);
    render(<MfaEnrolScreen allowedFactors={['totp', 'passkey']} dueAt="2026-10-08T00:00:00+05:30" onAddPasskey={onAddPasskey} onStartTotp={onStartTotp} onConfirmTotp={vi.fn()} onContinue={vi.fn()} now={NOW} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Secure your account' })).toBeInTheDocument();
    expect(screen.getByText('Your role needs it. Set it up by 8 Oct 2026.')).toBeInTheDocument();
    const cards = within(screen.getByRole('list', { name: 'Ways to sign in' })).getAllByRole('button');
    expect(cards.map((c) => c.querySelector('.yx-method-card__title')!.textContent)).toEqual(['PasskeyRecommended', 'Authenticator app']);
    expect(cards[0]).toHaveAccessibleDescription('Sign in with your face, fingerprint or PIN. No password or code needed.');
    expect(cards[1]).toHaveAccessibleDescription('Enter a 6-digit code from Google or Microsoft Authenticator after your password.');
    expect(screen.queryByRole('radio')).toBeNull();

    await userEvent.click(cards[1]);
    expect(onStartTotp).toHaveBeenCalledOnce();
    expect(await screen.findByRole('img', { name: /QR code/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Choose another way' }));
    await userEvent.click(screen.getByRole('button', { name: /^Passkey/ }));
    expect(onAddPasskey).toHaveBeenCalledOnce();
    expect(await screen.findByRole('heading', { name: 'Your account is secure' })).toBeInTheDocument();
  });

  it('"Confirm it\'s you" with several ways: cards, then back to them with "Choose another way"', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<MfaChallengeScreen factors={['passkey', 'totp']} getPasskey={vi.fn()} submit={submit} onStartAgain={vi.fn()} />);
    const list = screen.getByRole('list', { name: "Ways to confirm it's you" });
    expect(within(list).getAllByRole('button').map((b) => b.querySelector('.yx-method-card__title')!.textContent)).toEqual(['Passkey', 'Authenticator app', 'Recovery code']);
    await userEvent.click(within(list).getByRole('button', { name: 'Recovery code' }));
    expect(screen.getByLabelText(/Recovery code/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Choose another way' }));
    expect(screen.getByRole('list', { name: "Ways to confirm it's you" })).toBeInTheDocument();
  });

  it('My security: renames a passkey, and offers only the methods not set up yet', async () => {
    const onRenamePasskey = vi.fn().mockResolvedValue(undefined);
    const onAddPasskey = vi.fn().mockResolvedValue({});
    render(<Me onRenamePasskey={onRenamePasskey} onAddPasskey={onAddPasskey} />);
    expect(screen.getByText('Added 12 Aug 2026 · last used 29 Sep 2026')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Rename Office laptop' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename passkey' });
    const field = within(dialog).getByRole('textbox', { name: /Name/ });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save name' })); // unchanged
    expect(within(dialog).getByText('Enter a different name to save it.')).toBeInTheDocument();
    expect(onRenamePasskey).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, 'Work laptop');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save name' }));
    expect(onRenamePasskey).toHaveBeenCalledWith(MFA_ENROLLED.factors[0], 'Work laptop');

    const add = screen.getByRole('list', { name: 'Sign-in methods you can add' });
    expect(within(add).getAllByRole('button')).toHaveLength(1); // the authenticator app is already set up
    await userEvent.click(within(add).getByRole('button', { name: /^Passkey/ }));
    expect(onAddPasskey).toHaveBeenCalledOnce();
  });

  it('a session signed in with a passkey is not described as "and a second step"', () => {
    render(<Me sessions={[{ ...MY_SESSIONS[0], method: 'passkey', assuranceLevel: 'aal2' }]} />);
    expect(screen.getByText(/with passkey$/)).toBeInTheDocument();
  });
});

describe('ipLabel', () => {
  it('names this computer and the local network in plain words', async () => {
    const { ipLabel } = await import('./kit');
    expect(ipLabel('::1')).toBe('This computer');
    expect(ipLabel('::ffff:127.0.0.1')).toBe('This computer');
    expect(ipLabel('192.168.1.5')).toBe('Local network · 192.168.1.5');
    expect(ipLabel('172.20.0.4')).toBe('Local network · 172.20.0.4');
    expect(ipLabel('49.207.12.34')).toBe('49.207.12.34');
    expect(ipLabel(null)).toBe('');
  });
});

describe('SEC-01 sign-in frame (design audit SI-01)', () => {
  it('heads the page with the company and product, and ends with the legal notices and "Powered by YukthiX"', () => {
    render(<SignIn company={{ name: 'Kaveri Foods Pvt Ltd', logoUrl: null }} options={{ google: false, microsoft: false, sms: false, whatsapp: false, emailCode: true, passkey: false }} />);
    expect(document.querySelector('.yx-portal__tenant')).toHaveTextContent('Kaveri Foods Pvt Ltd');
    expect(document.querySelector('.yx-portal__name')).toHaveTextContent('YukthiX HR');
    expect(screen.getByText('Start with your work email. We take you to the right way in for your company.')).toBeInTheDocument();
    const links = within(screen.getByRole('navigation', { name: 'Legal notices' })).getAllByRole('link');
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Privacy notice', '/yx/legal/privacy'],
      ['Terms of use', '/yx/legal/terms'],
      ['Accessibility statement', '/yx/legal/accessibility'],
      ['Grievance officer', '/yx/legal/grievance'],
      ['Open-source notices', '/yx/legal/open-source'],
    ]);
    expect(screen.getByText(/Powered by/)).toBeInTheDocument();
  });

  it('names YukthiX in the band when the company is not known yet', () => {
    render(<SignIn />);
    expect(document.querySelector('.yx-portal__tenant')).toHaveTextContent('YukthiX');
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('sign-in frame', () => {
  it('has no language picker without the sign-in language provider (in-app screens), no stripe without a brand colour, and a plain note', () => {
    const { container } = render(<SignIn />);
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull();
    expect(container.querySelector('.yx-tportal')).toHaveAttribute('data-accent', 'default');
    expect(screen.getByText('For company staff only')).toBeInTheDocument();
  });
});
