import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@yukthix/ui';
import { useParams, useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api-client';
import { useAuth } from '../../lib/auth-context';
import { buildNav, type NavInput } from '../../lib/yx-nav';
import { YxNavContext } from '../../lib/yx-shell';
import YxIntegrationSettingsPage from './(app)/settings/integrations/[page]/page';

jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn(), useParams: jest.fn(), redirect: jest.fn() }));
jest.mock('../../lib/api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn() }));
jest.mock('../../lib/auth-context', () => ({ useAuth: jest.fn() }));

// Settings S-10 (answer 1327): group 7 live on the checked routes; the /v2 Integrations and Calendar pages redirect.
const api = apiFetch as jest.Mock;
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const base: NavInput = { has: () => false, role: 'panel', support: false, employee: false, manager: false, history: false, clearance: false, tasks: false, firstDays: false };
const ADMIN = buildNav({ ...base, has: () => true, role: 'org_admin' });
const calls: [string, unknown][] = [];
const STATE = {
  smtpConfigured: false, smtpHost: null, smtpPort: null, emailFromAddress: null,
  aiKeyConfigured: false, aiProvider: 'anthropic', aiBaseUrl: null, aiModelFast: null, aiModelStandard: null,
  embeddingConfigured: false, embeddingBaseUrl: null, embeddingModel: null,
  apiKeyConfigured: false, apiKeyPrefix: null, apiKeyCreatedAt: null,
  webhookConfigured: true, webhookUrl: 'https://hooks.example.com/…a1b2',
  hrisExportConfigured: false, hrisExportEnabled: false, hrisProvider: 'generic', hrisTargetUrl: null,
};
const routes = (refuse = false) =>
  api.mockImplementation(async (path: string, init?: RequestInit) => {
    if (init?.method && init.method !== 'GET') {
      calls.push([`${init.method} ${path}`, init.body ? JSON.parse(String(init.body)) : null]);
      if (path === '/organizations/integrations/api-keys') return { id: 'k9', key: 'yx_live_once_only_secret', prefix: 'yx_live_once_o', name: 'Payroll export', expiresAt: '2027-03-01T00:00:00.000Z' };
      return {};
    }
    if (refuse && path.startsWith('/organizations')) throw Object.assign(new Error('Missing required permission(s): org:manage_settings'), { status: 403 });
    if (path === '/organizations/integrations') return STATE;
    if (path === '/organizations/integrations/connected-apps') return [{ id: 'a1', type: 'slack', label: 'Hiring alerts', events: ['candidate.hired'], status: 'active', lastDeliveryAt: null, lastError: null }];
    if (path === '/organizations/sms-config') return { smsEnabled: false, smsProvider: 'twilio', configured: false, config: {} };
    if (path === '/organizations/whatsapp-config') return { whatsappEnabled: false, whatsappProvider: 'twilio', configured: false, config: {} };
    if (path === '/organizations/sms-providers' || path === '/organizations/whatsapp-providers') return [{ id: 'twilio', label: 'Twilio', configFields: [{ key: 'authToken', label: 'Auth token', secret: true, required: true }] }];
    if (path === '/organizations/integrations/webhook-deliveries') return [{ id: 'd1', eventType: 'invitation.created', status: 'failed', httpStatusCode: 500, attemptCount: 3, createdAt: '2026-12-01T05:00:00.000Z' }];
    if (path === '/organizations/integrations/api-keys') return { keys: [{ id: 'k1', name: 'Exams export', prefix: 'yx_live_ab12cd', scopes: ['exams.read'], expiresAt: '2027-03-01T00:00:00.000Z', lastUsedAt: null, createdBy: 'Anand', status: 'active' }], legacy: null, scopes: ['candidates.read', 'exams.read', 'invitations.read'], days: [30, 90, 180, 365] };
    if (path === '/organizations/integrations/connected-apps/a1/deliveries') return [{ id: 'r1', createdAt: '2026-12-01T05:00:00.000Z', eventType: 'candidate.hired', httpStatusCode: 200, attemptCount: 1, status: 'delivered', errorDetail: null }];
    if (path.startsWith('/organizations/api-usage')) return { totals: { requests: 0, throttled: 0 }, byEndpoint: [] };
    if (path === '/calendar/connections') return [{ provider: 'google', connected: false, connectedEmail: null }];
    throw new Error(`unexpected ${path}`);
  });
const show = (slug: string) => {
  (useParams as jest.Mock).mockReturnValue({ page: slug });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <YxNavContext.Provider value={{ nav: ADMIN, ready: true }}>
          <YxIntegrationSettingsPage />
        </YxNavContext.Provider>
      </ToastProvider>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  api.mockReset();
  calls.length = 0;
  (useAuth as jest.Mock).mockReturnValue({ accessToken: 't', role: 'org_admin', impersonating: false, actingSuperAdmin: false });
  (useRouter as jest.Mock).mockReturnValue({ push: jest.fn(), replace: jest.fn() });
});

describe('Settings S-10: Integrations & Developers', () => {
  it('7.7 (PLT-15): a new named key is shown once after Create; the webhook only masked; a failed delivery can be replayed', async () => {
    routes();
    show('developers');
    expect(await screen.findByRole('heading', { name: 'Developers' })).toBeInTheDocument();
    expect(within(await screen.findByRole('table', { name: 'API keys' })).getByText('Exams export')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: /Create API key/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Create API key' });
    await ue.click(within(dialog).getByRole('button', { name: 'Create key' }));
    expect(within(dialog).getByText('Name the key after the system that uses it.')).toBeInTheDocument();
    expect(calls).toEqual([]);
    await ue.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'Payroll export');
    await ue.click(within(dialog).getByRole('combobox', { name: /May read/ }));
    await ue.click(await screen.findByRole('option', { name: 'Exams and results' }));
    await ue.keyboard('{Escape}');
    await ue.click(within(dialog).getByRole('button', { name: 'Create key' }));
    expect(await screen.findByText('yx_live_once_only_secret')).toBeInTheDocument();
    expect(calls).toEqual([['POST /organizations/integrations/api-keys', { name: 'Payroll export', scopes: ['exams.read'], days: 90 }]]);
    await ue.click(screen.getByRole('tab', { name: 'Webhooks' }));
    expect(screen.getByText('Endpoint · https://hooks.example.com/…a1b2')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(calls).toContainEqual(['POST /organizations/integrations/webhook-deliveries/d1/replay', null]));
  });

  it('7.1 (PLT-14): the connected Slack app opens its run log; Connect Slack opens the drawer that refuses no name and sends nothing', async () => {
    routes();
    show('integrations');
    expect(await screen.findByRole('heading', { name: 'Integrations' })).toBeInTheDocument();
    await ue.click(await screen.findByRole('button', { name: 'Open Hiring alerts' }));
    expect(within(await screen.findByRole('table', { name: 'Run log' })).getByText('candidate.hired')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'All integrations' }));
    await ue.click(await screen.findByRole('button', { name: 'Connect Slack' }));
    const drawer = await screen.findByRole('dialog');
    await ue.click(within(drawer).getByRole('button', { name: 'Add connected app' }));
    expect(within(drawer).getByText('Enter the name.')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('7.6: an OpenAI-compatible key needs a public https base address first', async () => {
    routes();
    show('ai');
    await ue.click(await screen.findByRole('button', { name: /Use your own AI key/ }));
    const drawer = await screen.findByRole('dialog');
    await ue.click(within(drawer).getByRole('radio', { name: 'OpenAI-compatible' }));
    await ue.type(within(drawer).getByLabelText(/API key/), 'sk-test');
    await ue.type(within(drawer).getByRole('textbox', { name: /Base address/ }), 'http://10.0.0.5');
    await ue.click(within(drawer).getByRole('button', { name: 'Check and save' }));
    expect(within(drawer).getByText('Give a full https address.')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('negative: someone who is not a System Admin is told there is no access; 7.5 is for those who book interviews (their own calendar)', async () => {
    routes(true);
    const { unmount } = show('developers');
    expect(await screen.findByText(/You don't have access/)).toBeInTheDocument();
    unmount();
    show('calendar-and-chat');
    expect(await screen.findByRole('button', { name: /Connect Google Calendar/ })).toBeInTheDocument();
    const items = (keys: string[]) => buildNav({ ...base, has: (k) => keys.includes(k) }).flatMap((a) => a.sections.flatMap((s) => s.items.map((l) => l.label)));
    expect(items(['org:manage_settings'])).toEqual(expect.arrayContaining(['Integrations', 'AI', 'Developers', 'Calendar & chat']));
    expect(items([])).not.toContain('Developers');
    // Answer 1901: IT staff with integration.manage see Integrations, AI and Developers.
    expect(items(['integration.manage'])).toEqual(expect.arrayContaining(['Integrations', 'AI', 'Developers']));
    expect(items([])).not.toContain('Calendar & chat');
    expect(items(['pipeline:manage'])).toContain('Calendar & chat');
  });

  it('negative: nothing changes while acting for someone else', async () => {
    routes();
    (useAuth as jest.Mock).mockReturnValue({ accessToken: 't', role: 'org_admin', impersonating: true, actingSuperAdmin: false });
    show('developers');
    expect(await screen.findByRole('heading', { name: 'Developers' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create API key/ })).toBeNull();
    expect(calls).toEqual([]);
  });

  // The retired /v2 Integrations and Calendar addresses redirect in next.config.js (next.config.test.ts).
});
