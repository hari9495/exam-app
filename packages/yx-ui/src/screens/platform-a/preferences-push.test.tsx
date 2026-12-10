import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NotificationPreferencesScreen, type PushPreferences } from './preferences';
import { PUSH, PUSH_TYPES } from './preferences.stories';

// T2-E 52 (answers 2875 to 2878): push preferences, positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (push: Partial<PushPreferences> = {}) => {
  const p: PushPreferences = { ...PUSH, onDevice: vi.fn(), onPause: vi.fn(), onQuiet: vi.fn(), onTogglePush: vi.fn(), ...push };
  render(<NotificationPreferencesScreen types={PUSH_TYPES} digest="immediate" onToggle={vi.fn()} onDigest={vi.fn()} push={p} />);
  return p;
};

describe('PLT-65 push (T2-E 52)', () => {
  it('a Push switch per kind next to Email (approvals on by default); turning one off calls back', async () => {
    const p = show();
    expect(screen.getByRole('switch', { name: /^Push: A request needs your approval/ })).toBeChecked();
    expect(screen.getByRole('switch', { name: /^Push: A letter for you is ready/ })).not.toBeChecked();
    await ue.click(screen.getByRole('switch', { name: /^Push: A request needs your approval/ }));
    expect(p.onTogglePush).toHaveBeenCalledWith('workflow.approval.needed', false);
  });

  it('this device, Pause push and quiet hours 21:00 to 08:00 by default', async () => {
    const p = show({ device: 'off' });
    await ue.click(screen.getByRole('switch', { name: /^Push on this device/ }));
    expect(p.onDevice).toHaveBeenCalledWith(true);
    await ue.click(screen.getByRole('switch', { name: /^Pause push/ }));
    expect(p.onPause).toHaveBeenCalledWith(true);
    expect(screen.getByText('21:00')).toBeInTheDocument();
    expect(screen.getByText('08:00')).toBeInTheDocument();
  });

  it('negative: an iPhone without the Home Screen app is told to add it, with no device switch', () => {
    show({ device: 'ios-install' });
    expect(screen.getByText('Add YukthiX to your Home Screen to get push')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /^Push on this device/ })).toBeNull();
  });

  it('negative: push switched off for the company shows no Push column', () => {
    show({ available: false });
    expect(screen.getByText(/Push is switched off for your company/)).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /^Push:/ })).toBeNull();
  });

  it('YX-NTF-05: a mandatory notice reads Always sent, its switches on and locked; others still change', async () => {
    const onToggle = vi.fn();
    const types = [{ type: 'helpdesk.case.update', group: 'assignments' as const, label: 'There is an update on a case you are part of', emailEnabled: true, pushEnabled: true, mandatory: true }, ...PUSH_TYPES];
    render(<NotificationPreferencesScreen types={types} digest="daily" onToggle={onToggle} onDigest={vi.fn()} push={{ ...PUSH, onDevice: vi.fn(), onPause: vi.fn(), onQuiet: vi.fn(), onTogglePush: vi.fn() }} />);
    const email = screen.getByRole('switch', { name: /^There is an update on a case you are part of/ });
    expect(email).toBeChecked();
    expect(email).toBeDisabled();
    expect(screen.getByText('Always sent: this notice can’t be switched off')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /^Push: There is an update on a case/ })).toBeDisabled();
    await ue.click(email);
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: /^A letter for you is ready/ })).toBeEnabled();
  });
});
