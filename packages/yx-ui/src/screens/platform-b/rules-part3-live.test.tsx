import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AutomationDetailScreen, ImpactPreviewDrawer, WhyPanelDrawer, type LiveImpact } from './rules-screens';
import type { LiveAutomationDetail } from './automations-live';
import { LIVE_AUTOMATION } from './automations-live-samples';
import { LIVE_IMPACT, LIVE_WHY } from './lookups-validation-live-samples';

// Platform tools group 3 part 3: PLT-37 why, PLT-33 impact preview, PLT-44 notice of change, live.
const impactOf = (over: Partial<LiveImpact> = {}): LiveImpact => ({ state: 'ready', onRetry: vi.fn(), change: 'Per diem by location · Bengaluru: 1500 from 2027-01-01', data: LIVE_IMPACT, effective: '2027-01-01', confirmLabel: 'Add row', onConfirm: vi.fn().mockResolvedValue(undefined), onClose: vi.fn(), ...over });

describe('PLT-33 / PLT-44 impact preview with notice of change (live)', () => {
  it('shows who it affects, old and new; a raise saves without notice', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = impactOf({ data: { ...LIVE_IMPACT, notice: { ...LIVE_IMPACT.notice, required: false } } });
    render(<ImpactPreviewDrawer live={live} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Divya Raman')).toBeInTheDocument();
    expect(within(dialog).queryByText('Notice of change')).toBeNull();
    await u.click(within(dialog).getByRole('button', { name: 'Add row' }));
    await waitFor(() => expect(live.onConfirm).toHaveBeenCalledWith({}));
    expect(live.onClose).toHaveBeenCalled();
  });

  it('negative: a lowered value needs a notice in time or a settlement reference', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = impactOf();
    render(<ImpactPreviewDrawer live={live} />);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Notice of change')).toBeInTheDocument();
    await u.click(within(dialog).getByRole('button', { name: 'Add row' }));
    expect(await within(dialog).findByText('Pick the day the notice was issued.')).toBeInTheDocument();
    await u.type(within(dialog).getByRole('textbox', { name: /Notice issued on/ }), '20/12/2026{Enter}');
    await u.click(within(dialog).getByRole('button', { name: 'Add row' }));
    expect(await within(dialog).findByText(/The notice period runs until 10 Jan 2027/)).toBeInTheDocument();
    expect(live.onConfirm).not.toHaveBeenCalled();
    await u.click(within(dialog).getByRole('radio', { name: /settlement or award/ }));
    await u.type(within(dialog).getByRole('textbox', { name: /reference/ }), 'Settlement KF/IR/2026/07');
    await u.click(within(dialog).getByRole('button', { name: 'Add row' }));
    await waitFor(() => expect(live.onConfirm).toHaveBeenCalledWith({ noticeRef: 'Settlement KF/IR/2026/07' }));
  });

  it('negative: a refused save stays open with why; a failed preview offers retry', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = impactOf({ data: { ...LIVE_IMPACT, notice: { ...LIVE_IMPACT.notice, required: false } }, onConfirm: vi.fn().mockRejectedValue(new Error('This key already has a row from this date or later.')) });
    const r = render(<ImpactPreviewDrawer live={live} />);
    await u.click(screen.getByRole('button', { name: 'Add row' }));
    expect(await screen.findByText('This key already has a row from this date or later.')).toBeInTheDocument();
    expect(live.onClose).not.toHaveBeenCalled();
    r.unmount();
    render(<ImpactPreviewDrawer live={impactOf({ state: 'error', data: null })} />);
    expect(screen.getByText("We couldn't run the impact preview.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add row' })).toBeDisabled();
  });
});

describe('PLT-37 why (live)', () => {
  it('the steps from the trace, the rule and its version', async () => {
    const onClose = vi.fn();
    render(<WhyPanelDrawer live={{ ...LIVE_WHY, onClose }} />);
    const steps = screen.getByRole('list', { name: 'How this was worked out' });
    expect(within(steps).getByText('Location is Chennai office: yes (here: Chennai office).')).toBeInTheDocument();
    expect(within(steps).getByText('Company table')).toBeInTheDocument();
    expect(screen.getByText('Chennai joiners need a per diem (v1)')).toBeInTheDocument();
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(onClose).toHaveBeenCalled();
  });

  it('a run in the automation log opens its why; negative: a run without a trace says so', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const runs = [{ ...LIVE_AUTOMATION.runs[0], version: 7, steps: [{ kind: 'rule' as const, text: 'Priority is High: yes (here: High).' }] }, ...LIVE_AUTOMATION.runs.slice(1)];
    const live: LiveAutomationDetail = { state: 'ready', onRetry: vi.fn(), data: { ...LIVE_AUTOMATION, runs }, onDryRun: vi.fn(), onStatus: vi.fn(), onBack: vi.fn() };
    render(<AutomationDetailScreen live={live} />);
    await u.click(screen.getByRole('tab', { name: /Run log/ }));
    await u.click(within(screen.getByRole('table', { name: 'Run log' })).getByText('HR-1042'));
    expect(await screen.findByText('Priority is High: yes (here: High).')).toBeInTheDocument();
    await u.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    await waitFor(() => expect(screen.queryByText('Priority is High: yes (here: High).')).toBeNull());
    await u.click(within(screen.getByRole('table', { name: 'Run log' })).getByText('HR-1031'));
    expect(await screen.findByText(/kept out of the record \(a private record\), or the trace has expired/)).toBeInTheDocument();
  });
});
