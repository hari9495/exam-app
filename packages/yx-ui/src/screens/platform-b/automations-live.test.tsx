import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AutomationDetailScreen, AutomationsScreen } from './rules-screens';
import type { LiveAutomationDetail, LiveAutomations } from './automations-live';
import { LIVE_AUTOMATION, LIVE_AUTOMATIONS } from './automations-live-samples';

// Platform tools group 3 part 1: PLT-35 automations, live.
const listOf = (over: Partial<LiveAutomations> = {}): LiveAutomations => ({ state: 'ready', onRetry: vi.fn(), items: LIVE_AUTOMATIONS, runsToday: 118, onOpen: vi.fn(), onStatus: vi.fn().mockResolvedValue(undefined), ...over });
const detailOf = (over: Partial<LiveAutomationDetail> = {}): LiveAutomationDetail => ({ state: 'ready', onRetry: vi.fn(), data: LIVE_AUTOMATION, onDryRun: vi.fn().mockResolvedValue({ checked: 12, matched: 4, records: [{ label: 'HR-1042', match: true }, { label: null, match: false }] }), onStatus: vi.fn().mockResolvedValue(undefined), onBack: vi.fn(), ...over });

describe('PLT-35 Automations (live list)', () => {
  it('every module with status, runs and failures; a row opens; pause chosen ones', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = listOf();
    render(<AutomationsScreen live={live} />);
    const table = screen.getByRole('table', { name: 'Automations' });
    expect(within(table).getByText('Escalate idle payroll queries')).toBeInTheDocument();
    expect(within(table).getByText('Failing')).toBeInTheDocument();
    expect(screen.getByText(/118 runs today/)).toBeInTheDocument();
    await u.click(within(table).getByText('Tag VIP requests'));
    expect(live.onOpen).toHaveBeenCalledWith('a3');
    await u.click(within(table).getByRole('checkbox', { name: 'Select Assign laptop tickets to IT hardware' }));
    await u.click(screen.getByRole('button', { name: 'Pause' }));
    expect(live.onStatus).toHaveBeenCalledWith([expect.objectContaining({ id: 'a1' })], 'paused');
  });

  it('negative: refused, no access, and none yet', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r = render(<AutomationsScreen live={listOf({ onStatus: vi.fn().mockRejectedValue(new Error('Someone changed this rule. Reload to see the latest.')) })} />);
    await u.click(screen.getByRole('checkbox', { name: 'Select Assign laptop tickets to IT hardware' }));
    await u.click(screen.getByRole('button', { name: 'Resume' }));
    expect(await screen.findByText('Someone changed this rule. Reload to see the latest.')).toBeInTheDocument();
    r.unmount();
    const n = render(<AutomationsScreen live={listOf({ state: 'no-access' })} />);
    expect(screen.queryByRole('table', { name: 'Automations' })).toBeNull();
    n.unmount();
    render(<AutomationsScreen live={listOf({ items: [] })} />);
    expect(screen.getByText('No automations yet.')).toBeInTheDocument();
  });
});

describe('PLT-35 Automation record (live)', () => {
  it('read-only condition, run log, dry run (changes nothing) and pause', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = detailOf();
    render(<AutomationDetailScreen live={live} />);
    expect(screen.getByText('Service Desk · An open ticket has no change for some hours (24 h)')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Run dry run' }));
    expect(await screen.findByText('Of 12 recent records, it would run on 4 and skip 8.')).toBeInTheDocument();
    expect(screen.getByText('A record you cannot open: would skip')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Pause' }));
    expect(live.onStatus).toHaveBeenCalledWith('paused');
    await u.click(screen.getByRole('tab', { name: /Failures/ }));
    expect(await screen.findByText('The team no longer exists.')).toBeInTheDocument();
  });

  it('negative: a refused change says why; not found; a draft offers Activate', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r = render(<AutomationDetailScreen live={detailOf({ onStatus: vi.fn().mockRejectedValue(new Error('Someone changed this rule. Reload to see the latest.')) })} />);
    await u.click(screen.getByRole('button', { name: 'Pause' }));
    await waitFor(() => expect(screen.getByText('Someone changed this rule. Reload to see the latest.')).toBeInTheDocument());
    r.unmount();
    const n = render(<AutomationDetailScreen live={detailOf({ state: 'not-found', data: null })} />);
    expect(screen.getByText('This automation does not exist.')).toBeInTheDocument();
    n.unmount();
    render(<AutomationDetailScreen live={detailOf({ data: { ...LIVE_AUTOMATION, status: 'draft' } })} />);
    expect(screen.getByRole('button', { name: 'Activate' })).toBeInTheDocument();
  });
});
