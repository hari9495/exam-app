import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { DevelopersScreen, IntegrationsScreen, type LiveDevelopers, type LiveIntegrations } from './integrations';

// Platform tools group 7 part 1: the drawn PLT-15 Developers and PLT-14 Integrations screens with `live`.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const KEY = { id: 'k1', name: 'Exams export', prefix: 'yx_live_ab12cd', scopes: ['exams.read'], expiresAt: '2027-03-01T00:00:00.000Z', lastUsedAt: null, createdBy: 'Anand', status: 'active' as const };

const dev = (o: Partial<LiveDevelopers> = {}): LiveDevelopers => ({
  state: 'ready',
  onRetry: vi.fn(),
  canEdit: true,
  keys: [KEY, { ...KEY, id: 'k2', name: 'Old sync', status: 'revoked' }],
  legacy: null,
  scopes: [{ value: 'candidates.read', label: 'Candidates' }, { value: 'exams.read', label: 'Exams and results' }],
  days: [30, 90, 180, 365],
  onCreate: vi.fn().mockResolvedValue({ key: 'yx_live_secret_shown_once', name: 'Payroll export', expiresAt: '2027-03-01T00:00:00.000Z' }),
  onRotate: vi.fn().mockResolvedValue({ key: 'yx_live_rotated_secret', name: 'Exams export', expiresAt: '2027-06-01T00:00:00.000Z' }),
  onRevoke: vi.fn().mockResolvedValue(undefined),
  onRevokeLegacy: vi.fn().mockResolvedValue(undefined),
  webhook: { url: 'https://hooks.example.com/…a1b2', secretSet: true },
  deliveries: [
    { id: 'd1', at: '2026-12-01T05:00:00.000Z', event: 'invitation.created', code: 500, attempts: 3, status: 'failed' },
    { id: 'd2', at: '2026-12-01T06:00:00.000Z', event: 'attempt.settled', code: 200, attempts: 1, status: 'delivered' },
  ],
  onEditWebhook: vi.fn(),
  onNewSecret: vi.fn(),
  onTest: vi.fn().mockResolvedValue(undefined),
  onReplay: vi.fn().mockResolvedValue(undefined),
  usage: { requests: 1234, throttled: 2, byEndpoint: [{ endpoint: '/public/exams', requests: 1234, throttled: 2 }] },
  onOpenIntegrations: vi.fn(),
  ...o,
});

describe('PLT-15 Developers (live)', () => {
  it('lists keys by prefix only; rotate shows the new key once; revoke asks first', async () => {
    const l = dev();
    wrap(<DevelopersScreen keys={[]} deliveries={[]} live={l} />);
    const table = screen.getByRole('table', { name: 'API keys' });
    expect(within(table).getAllByText('yx_live_ab12cd••••')).toHaveLength(2);
    expect(within(table).getAllByText('Exams and results').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Field classes/)).toBeNull();
    await ue.click(within(table).getAllByRole('button', { name: /actions/i })[0]!);
    await ue.click(await screen.findByRole('menuitem', { name: 'Rotate key' }));
    expect(l.onRotate).toHaveBeenCalledWith('k1');
    expect(await screen.findByText('yx_live_rotated_secret')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'I have copied it' }));
    expect(screen.queryByText('yx_live_rotated_secret')).toBeNull();
    await ue.click(within(table).getAllByRole('button', { name: /actions/i })[0]!);
    await ue.click(await screen.findByRole('menuitem', { name: 'Revoke key' }));
    const confirm = await screen.findByRole('dialog', { name: 'Revoke Exams export?' });
    await ue.click(within(confirm).getByRole('button', { name: 'Revoke key' }));
    expect(l.onRevoke).toHaveBeenCalledWith('k1');
  });

  it('Create: too early says what is missing and sends nothing; then sends name, scopes and days and shows the key once', async () => {
    const l = dev();
    wrap(<DevelopersScreen keys={[]} deliveries={[]} live={l} />);
    await ue.click(screen.getByRole('button', { name: /Create API key/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Create API key' });
    await ue.click(within(dialog).getByRole('button', { name: 'Create key' }));
    expect(within(dialog).getByText('Name the key after the system that uses it.')).toBeInTheDocument();
    expect(l.onCreate).not.toHaveBeenCalled();
    await ue.type(within(dialog).getByRole('textbox', { name: /Name/ }), '  Payroll export ');
    await ue.click(within(dialog).getByRole('combobox', { name: /May read/ }));
    await ue.click(await screen.findByRole('option', { name: 'Candidates' }));
    await ue.keyboard('{Escape}');
    await ue.click(within(dialog).getByRole('button', { name: 'Create key' }));
    expect(l.onCreate).toHaveBeenCalledWith({ name: 'Payroll export', scopes: ['candidates.read'], days: 90 });
    expect(await screen.findByText('yx_live_secret_shown_once')).toBeInTheDocument();
  });

  it('a refused create keeps the dialog with the reason', async () => {
    wrap(<DevelopersScreen keys={[]} deliveries={[]} live={dev({ onCreate: vi.fn().mockRejectedValue(new Error('You cannot give a key more than you hold: candidates.read.')) })} />);
    await ue.click(screen.getByRole('button', { name: /Create API key/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Create API key' });
    await ue.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'Too much');
    await ue.click(within(dialog).getByRole('combobox', { name: /May read/ }));
    await ue.click(await screen.findByRole('option', { name: 'Candidates' }));
    await ue.keyboard('{Escape}');
    await ue.click(within(dialog).getByRole('button', { name: 'Create key' }));
    expect(await within(dialog).findByText(/more than you hold/)).toBeInTheDocument();
  });

  it('webhooks: only a failed delivery can be replayed; a test is sent; the older key is offered for revoking', async () => {
    const l = dev({ legacy: { prefix: 'pk_live_1234', createdAt: '2026-01-01T00:00:00.000Z' } });
    wrap(<DevelopersScreen keys={[]} deliveries={[]} live={l} />);
    expect(screen.getByText(/Older company key pk_live_1234/)).toBeInTheDocument();
    await ue.click(screen.getByRole('tab', { name: 'Webhooks' }));
    expect(screen.getAllByRole('button', { name: 'Replay' })).toHaveLength(1);
    await ue.click(screen.getByRole('button', { name: 'Replay' }));
    expect(l.onReplay).toHaveBeenCalledWith('d1');
    await ue.click(screen.getByRole('button', { name: 'Send test event' }));
    expect(l.onTest).toHaveBeenCalled();
    await ue.click(screen.getByRole('tab', { name: 'Usage' }));
    expect(screen.getAllByText('1,234').length).toBeGreaterThan(0);
  });

  it('while acting for someone: nothing to change; error and no-access states', async () => {
    const { unmount } = wrap(<DevelopersScreen keys={[]} deliveries={[]} live={dev({ canEdit: false })} />);
    expect(screen.queryByRole('button', { name: /Create API key/ })).toBeNull();
    await ue.click(screen.getByRole('tab', { name: 'Webhooks' }));
    expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull();
    unmount();
    const l = dev({ state: 'error' });
    const u2 = wrap(<DevelopersScreen keys={[]} deliveries={[]} live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(l.onRetry).toHaveBeenCalled();
    u2.unmount();
    wrap(<DevelopersScreen keys={[]} deliveries={[]} live={dev({ state: 'no-access' })} />);
    expect(screen.getByText(/You don't have access to Developers/)).toBeInTheDocument();
  });
});

const ints = (o: Partial<LiveIntegrations> = {}): LiveIntegrations => ({
  state: 'ready',
  onRetry: vi.fn(),
  canEdit: true,
  apps: [{ id: 'a1', type: 'slack', label: 'Hiring alerts', events: ['candidate.hired'], status: 'active', lastDeliveryAt: '2026-12-01T05:00:00.000Z', lastError: null }, { id: 'a2', type: 'webhook', label: 'Ops hook', events: ['attempt.settled', 'offer.accepted'], status: 'active', lastDeliveryAt: null, lastError: 'Endpoint answered 500' }],
  channels: { smtp: true, sms: false, whatsapp: false, hris: false },
  onConnect: vi.fn(),
  onOpenApp: vi.fn(),
  detail: null,
  ...o,
});

describe('PLT-14 Integrations (live)', () => {
  it('connected tiles with health; the catalogue connects; partners-only areas are not offered', async () => {
    const l = ints();
    wrap(<IntegrationsScreen view="catalogue" connectors={[]} runs={[]} live={l} />);
    expect(screen.getByText('3 connected · 1 need attention')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Open Hiring alerts' }));
    expect(l.onOpenApp).toHaveBeenCalledWith('a1');
    await ue.click(screen.getByRole('tab', { name: 'Chat' }));
    await ue.click(screen.getByRole('button', { name: 'Connect Microsoft Teams' }));
    expect(l.onConnect).toHaveBeenCalledWith('msteams');
    expect(screen.queryByRole('tab', { name: 'Banking' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Accounting' })).toBeNull();
  });

  it('an app opened: its run log, Send test, and Disconnect after a confirm', async () => {
    const d = { onBack: vi.fn(), onEdit: vi.fn(), onTest: vi.fn().mockResolvedValue(undefined), onRemove: vi.fn().mockResolvedValue(undefined) };
    const l = ints({ detail: { app: ints().apps[1]!, deliveries: [{ id: 'r1', at: '2026-12-01T05:00:00.000Z', event: 'offer.accepted', code: 500, attempts: 3, status: 'failed', error: null }], ...d } });
    wrap(<IntegrationsScreen view="catalogue" connectors={[]} runs={[]} live={l} />);
    expect(screen.getByText('The last delivery failed')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'Run log' })).getByText('Failed')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Send test' }));
    expect(d.onTest).toHaveBeenCalled();
    await ue.click(screen.getByRole('button', { name: 'Disconnect' }));
    const confirm = await screen.findByRole('dialog', { name: 'Disconnect Ops hook?' });
    await ue.click(within(confirm).getByRole('button', { name: 'Disconnect' }));
    expect(d.onRemove).toHaveBeenCalled();
  });

  it('while acting for someone: no Connect, no Disconnect; devices and sign-in still open', async () => {
    const l = ints({ canEdit: false });
    wrap(<IntegrationsScreen view="catalogue" connectors={[]} runs={[]} live={l} />);
    expect(screen.queryByRole('button', { name: 'Connect Slack' })).toBeNull();
    await ue.click(screen.getByRole('tab', { name: 'Attendance devices' }));
    await ue.click(screen.getByRole('button', { name: 'Open Attendance devices' }));
    expect(l.onConnect).toHaveBeenCalledWith('devices');
  });

  it('answer 3048: the older key notice gives the switch-off day and how to move; after it, says calls are refused', async () => {
    const before = wrap(<DevelopersScreen keys={[]} deliveries={[]} live={dev({ legacy: { prefix: 'pk_live_1234', createdAt: '2026-01-01T00:00:00.000Z', offOn: '2027-03-03', off: false } })} />);
    expect(screen.getByText('Older company key pk_live_1234•••• stops working on 3 Mar 2027')).toBeInTheDocument();
    expect(screen.getByText(/press Create API key for each system that uses it/)).toBeInTheDocument();
    before.unmount();
    wrap(<DevelopersScreen keys={[]} deliveries={[]} live={dev({ legacy: { prefix: 'pk_live_1234', createdAt: '2026-01-01T00:00:00.000Z', offOn: '2027-03-03', off: true } })} />);
    expect(screen.getByText('Older company key pk_live_1234•••• was switched off on 3 Mar 2027')).toBeInTheDocument();
    expect(screen.getByText(/Calls with it are refused/)).toBeInTheDocument();
  });
});

