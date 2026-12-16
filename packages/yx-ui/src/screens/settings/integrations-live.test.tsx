import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { SETTINGS_GROUPS } from './settings-groups';
import { allSettings } from './settings-logic';
import { ConnectionDrawer, ShownOnceDrawer, aiPage, copilotChanges, calendarPage, developersPage, integrationsPage, type IntegrationsState } from './integrations-live';

// Settings S-10 (answer 1327): group 7 live.
const pageOf = (id: string) => SETTINGS_GROUPS.flatMap((g) => g.pages).find((p) => p.id === id)!;
const S: IntegrationsState = {
  smtpConfigured: false, smtpHost: null, smtpPort: null, emailFromAddress: null,
  aiKeyConfigured: false, aiProvider: 'anthropic', aiBaseUrl: null, aiModelFast: null, aiModelStandard: null,
  embeddingConfigured: false, embeddingBaseUrl: null, embeddingModel: null,
  apiKeyConfigured: true, apiKeyPrefix: 'pk_live_3f9a', apiKeyCreatedAt: '2026-11-01T09:00:00Z',
  webhookConfigured: true, webhookUrl: 'https://hooks.example.com/…a1b2',
  hrisExportConfigured: false, hrisExportEnabled: false, hrisProvider: 'generic', hrisTargetUrl: null,
};
const keys = (p: ReturnType<typeof aiPage>) => allSettings(p).map((d) => d.key);
const field = (p: ReturnType<typeof aiPage>, k: string) => allSettings(p).find((d) => d.key === k)!;

describe('group 7 live (S-10)', () => {
  it('7.7 shows only the key prefix and the masked webhook; 7.6 says whose AI is used; no drawn sample fields', () => {
    const dev = developersPage(pageOf('7.7'), S, [], null);
    expect(field(dev, 'dev.api_keys').rows).toEqual([['pk_live_3f9a…', expect.any(String)]]);
    expect(field(dev, 'dev.webhook.state').value).toBe('https://hooks.example.com/…a1b2');
    expect(keys(dev)).not.toContain('dev.oauth_apps');
    expect(field(aiPage(pageOf('7.6'), S), 'ai.current').value).toBe('YukthiX AI (counts against your AI credits)');
    expect(field(aiPage(pageOf('7.6'), { ...S, aiKeyConfigured: true }), 'ai.current').value).toBe('Your own key: Anthropic');
    expect(keys(aiPage(pageOf('7.6'), S)).some((k) => k.startsWith('ai.feature'))).toBe(false);
  });

  it('copilot part 1: 7.6 shows the copilot settings (starter until changed) and its provider; the switch is locked without the access key', () => {
    const p = aiPage(pageOf('7.6'), S, { values: { 'copilot.enabled': 'on', 'copilot.keep_days': '14' }, provider: 'api.anthropic.com · processes in US', canGuard: true });
    expect(field(p, 'copilot.enabled')).toMatchObject({ value: true, starter: false, sensitive: true });
    expect(field(p, 'copilot.enabled').locked).toBeUndefined();
    expect(field(p, 'copilot.keep_days')).toMatchObject({ value: '14', starter: false });
    expect(field(p, 'copilot.turns_per_hour')).toMatchObject({ value: '30', starter: true });
    expect(field(p, 'copilot.provider').value).toBe('api.anthropic.com · processes in US');
    // Negative: without the access key the switch and "India only" are locked; the limits are not.
    const locked = aiPage(pageOf('7.6'), S, { values: {}, provider: 'off', canGuard: false });
    expect(field(locked, 'copilot.enabled')).toMatchObject({ value: false, locked: expect.stringMatching(/manages access/) });
    expect(field(locked, 'copilot.india_only').locked).toBeTruthy();
    expect(field(locked, 'copilot.turns_per_day').locked).toBeUndefined();
    // Without copilot data (not loaded) there is no copilot section.
    expect(keys(aiPage(pageOf('7.6'), S)).some((k) => k.startsWith('copilot.'))).toBe(false);
    expect(copilotChanges({ 'copilot.enabled': true, 'copilot.india_only': false, 'copilot.keep_days': '7', 'copilot.provider': 'x', 'ai.other': 1 })).toEqual([
      { key: 'copilot.enabled', value: 'on' },
      { key: 'copilot.india_only', value: 'off' },
      { key: 'copilot.keep_days', value: '7' },
    ]);
  });
  it('3300 (12): who may use it lists everyone, managers and the company roles by name; a save joins the choice; access managers only', () => {
    const p = aiPage(pageOf('7.6'), S, { values: { 'copilot.allowed_roles': 'managers,r1' }, provider: 'x', canGuard: true, roles: [{ id: 'r1', name: 'HR Admin' }] });
    expect(field(p, 'copilot.allowed_roles')).toMatchObject({ kind: 'multiselect', value: ['managers', 'r1'], options: ['everyone', 'managers', 'r1'], optionLabels: { r1: 'HR Admin', everyone: 'Everyone' } });
    expect(field(p, 'copilot.instructions')).toMatchObject({ kind: 'textarea', value: '' });
    // Negative: someone who does not manage access sees both locked.
    const locked = aiPage(pageOf('7.6'), S, { values: {}, provider: 'x', canGuard: false });
    expect(field(locked, 'copilot.allowed_roles').locked).toBeTruthy();
    expect(field(locked, 'copilot.instructions').locked).toBeTruthy();
    expect(field(locked, 'copilot.allowed_roles').value).toEqual(['everyone']);
    expect(copilotChanges({ 'copilot.allowed_roles': ['managers', 'r1'] })).toEqual([{ key: 'copilot.allowed_roles', value: 'managers,r1' }]);
  });

  it('1903: with its own AI key, the company can stop using it; negative: with none there is nothing to stop', () => {
    expect(field(aiPage(pageOf('7.6'), { ...S, aiKeyConfigured: true }), 'ai.stop')).toMatchObject({ linkLabel: 'Stop using our key' });
    expect(keys(aiPage(pageOf('7.6'), S))).not.toContain('ai.stop');
  });

  it('negative: with no API key there is nothing to revoke; 7.1 lists apps without their address; 7.5 is the viewer\'s own', () => {
    expect(keys(developersPage(pageOf('7.7'), { ...S, apiKeyConfigured: false }, [], null))).not.toContain('dev.key.revoke');
    const p = integrationsPage(pageOf('7.1'), { apps: [{ id: 'a', type: 'webhook', label: 'Ops', events: ['candidate.hired'], status: 'active', lastDeliveryAt: null, lastError: null }], state: S, sms: null, smsProviders: [], whatsapp: null, whatsappProviders: [] });
    expect(JSON.stringify(p)).not.toMatch(/https:\/\/[^"…]*hooks/);
    expect(field(p, 'integrations.connections').rows).toEqual([['Ops', 'Webhook', '1 event', 'On', '—']]);
    expect(field(calendarPage(pageOf('7.5'), [{ provider: 'google', connected: false, connectedEmail: null }]), 'calendar.connect.google')).toMatchObject({ linkLabel: 'Connect Google Calendar' });
  });

  it('the drawer refuses a missing or non-https address first, and never sends a blank secret it keeps', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <ToastProvider>
        <ConnectionDrawer title="Set up SMS" keepSecrets initial={{ url: 'http://x', token: '' }} fields={() => [{ key: 'url', label: 'Address', kind: 'url', required: true }, { key: 'token', label: 'Token', kind: 'secret', required: true }]} saveLabel="Save" onClose={() => {}} onSave={onSave} />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Give a full https address.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Saved. Leave it blank to keep it.')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('textbox', { name: /Address/ }));
    await userEvent.type(screen.getByRole('textbox', { name: /Address/ }), 'https://example.com/h');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ url: 'https://example.com/h' }));
  });

  it('a new key is shown once, with a warning to copy it now', () => {
    render(<ToastProvider><ShownOnceDrawer title="Your API key" value="pk_live_abc" onClose={() => {}} /></ToastProvider>);
    expect(screen.getByDisplayValue('pk_live_abc')).toBeInTheDocument();
    expect(screen.getByText('Copy it now. It is shown only this once.')).toBeInTheDocument();
  });
});
