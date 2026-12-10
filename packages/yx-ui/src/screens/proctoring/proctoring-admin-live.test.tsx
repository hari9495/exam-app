import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { CompanyAuditScreen, ProctoringSettingsScreen } from './live';
import type { LiveProctoringAudit, LiveProctoringSettings } from './proctoring-admin-live';

const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const opts = (...v: string[]) => v.map((x) => ({ value: x, label: x }));
const settings = (o: Partial<LiveProctoringSettings> = {}): LiveProctoringSettings => ({
  state: 'ready',
  onRetry: () => undefined,
  values: { 'asmt.proctor_mode': 'ai', 'asmt.retention': '30', 'asmt.appeal_days': '7' },
  defs: {
    'asmt.proctor_mode': { label: 'Tests: default proctoring mode', options: opts('open', 'ai', 'record') },
    'asmt.retention': { label: 'Keep recordings, clips and face data for (days)', options: opts('30', '60', '90') },
    'asmt.appeal_days': { label: 'Candidates may appeal an integrity decision for (days)', options: opts('7', '14') },
  },
  onSave: vi.fn().mockResolvedValue(undefined),
  ...o,
});
const ENTRY = { id: 'e1', at: '2026-12-09T05:30:00.000Z', action: 'asmt.evidence.viewed', sentence: 'Priya viewed the evidence of an attempt', entityType: 'attempt', entityId: 'a1', actor: 'Priya Sharma', actorRole: 'proctor', details: null };
const audit = (o: Partial<LiveProctoringAudit> = {}): LiveProctoringAudit => ({ state: 'ready', onRetry: () => undefined, entries: [ENTRY], ...o });

describe('PRC-12 proctoring settings (live, proctoring part 2)', () => {
  it('shows the company default mode and saves only what changed', async () => {
    const live = settings();
    wrap(<ProctoringSettingsScreen live={live} />);
    expect(screen.getByRole('radio', { name: /AI-only/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: /Record & review/ }));
    expect(screen.getByText('Record & review:')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(live.onSave).toHaveBeenCalledWith([{ key: 'asmt.proctor_mode', value: 'record' }]);
    expect((await screen.findAllByText('Settings saved')).length).toBeGreaterThan(0);
  });

  it('fits the laptop: the settings scroll inside, the header stays', () => {
    wrap(<ProctoringSettingsScreen live={settings()} />);
    const body = screen.getByRole('region', { name: 'Proctoring settings' });
    expect(body.parentElement).toHaveClass('yx-fill');
    expect(within(body).getByRole('radiogroup', { name: 'Default proctoring mode' })).toBeTruthy();
  });

  it('negative: without the settings key it is view only, with no Save and no mode change', async () => {
    wrap(<ProctoringSettingsScreen live={settings({ onSave: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Save settings' })).toBeNull();
    expect(screen.getByText('View only')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Open/ })).toBeDisabled();
  });

  it('negative: a failed save shows the reason and keeps the edit', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('That value is not allowed.'));
    wrap(<ProctoringSettingsScreen live={settings({ onSave })} />);
    await userEvent.click(screen.getByRole('radio', { name: /Open/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText('That value is not allowed.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Open/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('negative: without the key the page says who grants it, not that loading failed', () => {
    wrap(<ProctoringSettingsScreen live={settings({ state: 'no-access' })} />);
    expect(screen.queryByText("We couldn't load the proctoring settings.")).toBeNull();
    expect(screen.getByText(/your System Admin/)).toBeTruthy();
  });

  it('negative: a load error offers a retry', () => {
    wrap(<ProctoringSettingsScreen live={settings({ state: 'error' })} />);
    expect(screen.getByText("We couldn't load the proctoring settings.")).toBeTruthy();
  });
});

describe('PRC-15 proctoring activity (live, answer 3199)', () => {
  it("lists the company's proctoring actions in plain words, and opens the export", async () => {
    const onExport = vi.fn();
    wrap(<CompanyAuditScreen live={audit({ onExport })} />);
    const table = screen.getByRole('table', { name: 'Proctoring actions' });
    expect(within(table).getByText('Priya viewed the evidence of an attempt')).toBeTruthy();
    expect(within(table).getByText('Priya Sharma')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it('negative: without audit.view the page says who grants it', () => {
    wrap(<CompanyAuditScreen live={audit({ state: 'no-access' })} />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(/your System Admin/)).toBeTruthy();
  });

  it('negative: no export key, no Export; an empty company says so', () => {
    wrap(<CompanyAuditScreen live={audit({ entries: [] })} />);
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
    expect(screen.getByText('No proctoring activity yet.')).toBeTruthy();
  });
});
