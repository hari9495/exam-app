import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SetupHubScreen, type ModuleCard } from './setup-admin';
import { QuickStartPanel, type LiveQuickStart } from '../platform-b/growth-screens';

// Answer 952: the live set-up hub asks nothing new (no sign-off, no go-live); each check opens its set-up page.
const AREAS: ModuleCard[] = [
  { id: 'org', name: 'Organisation', owner: 'HR', checks: [{ id: 'entities', label: 'Legal entities', blocking: true, done: true }, { id: 'org-rules', label: 'Company rules reviewed', blocking: false, done: false, starter: true }] },
  { id: 'time', name: 'Time & Leave', owner: 'HR', checks: [{ id: 'holidays', label: 'Holiday calendars', blocking: true, done: false }] },
];
const live = (over = {}) => ({ state: 'ready' as const, onRetry: vi.fn(), onStart: vi.fn(), ...over });

describe('Set-up hub (PLT-08)', () => {
  it('live: scores from the checks, no Go live or Sign off, and the tour anchors are there', () => {
    const { container } = render(<SetupHubScreen modules={AREAS} live={live()} />);
    expect(screen.getByText('1 blocking checks open')).toBeInTheDocument();
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Go live|Sign off/ })).toBeNull();
    for (const a of ['setup-hub', 'setup-modules', 'setup-starter']) expect(container.querySelector(`[data-tour="${a}"]`)).not.toBeNull();
  });

  // 1031 and 1032: no go-live words; "Done" only at 100%, "Nothing blocking" with the percentage below it.
  it('live words: Set-up complete, Must be done first; Done only at 100%', () => {
    const areas: ModuleCard[] = [
      { id: 'org', name: 'Organisation', owner: 'HR', checks: [{ id: 'a', label: 'A', blocking: true, done: true }, { id: 'b', label: 'B', blocking: true, done: true }, { id: 'c', label: 'C', blocking: true, done: true }, { id: 'd', label: 'D', blocking: false, done: false }] },
      { id: 'access', name: 'Roles & access', owner: 'System Admin', checks: [{ id: 'e', label: 'E', blocking: false, done: true }] },
    ];
    render(<SetupHubScreen modules={areas} live={live()} />);
    expect(screen.getByText('Set-up complete')).toBeInTheDocument();
    expect(screen.getByText(/^Must be done first/)).toBeInTheDocument();
    expect(screen.queryByText(/go-live/)).toBeNull();
    expect(screen.getByText('Nothing blocking · 75%')).toBeInTheDocument();
    expect(screen.getAllByText('Done')).toHaveLength(1);
  });

  it('the design keeps its go-live words', () => {
    render(<SetupHubScreen modules={AREAS.map((m) => ({ ...m, checks: m.checks.map((c) => ({ ...c, done: true })) }))} />);
    expect(screen.getByText('Ready for go-live')).toBeInTheDocument();
  });

  it('opening an area lists its checks; Start opens that check’s set-up page; nothing can be skipped', async () => {
    const l = live();
    render(<SetupHubScreen modules={AREAS} live={l} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open Time & Leave' }));
    const list = screen.getByRole('region', { name: 'Time & Leave: checks' });
    expect(within(list).queryByRole('button', { name: /Skip/ })).toBeNull();
    await userEvent.click(within(list).getByRole('button', { name: 'Start Holiday calendars' }));
    expect(l.onStart).toHaveBeenCalledWith('time', 'holidays');
  });

  it('loading, error and no access', async () => {
    const l = live({ state: 'error' });
    const { rerender } = render(<SetupHubScreen modules={[]} live={l} />);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(l.onRetry).toHaveBeenCalled();
    rerender(<SetupHubScreen modules={[]} live={live({ state: 'no-access' })} />);
    expect(screen.getByText("You don't have access to the set-up hub")).toBeInTheDocument();
  });

  it('the design keeps its go-live and sign-off buttons', () => {
    render(<SetupHubScreen modules={AREAS.map((m) => ({ ...m, checks: m.checks.map((c) => ({ ...c, done: true })) }))} />);
    expect(screen.getByRole('button', { name: /Go live/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Sign off' })).toHaveLength(2);
  });
});

describe('PLT-39 Quick start on the live set-up hub', () => {
  const qs = (o: Partial<LiveQuickStart> = {}): LiveQuickStart => ({ areas: AREAS.map((a) => ({ id: a.id, name: a.name, checks: a.checks.map((c) => ({ id: c.id, label: c.label, done: Boolean(c.done) })) })), skipped: [], onStart: vi.fn(), onSkip: vi.fn(), ...o });

  it('a Quick start button in the hub header names the next step and opens the lanes; Start and Skip work there', async () => {
    const q = qs();
    render(<SetupHubScreen modules={AREAS} live={live({ quickStart: <QuickStartPanel live={q} /> })} />);
    expect(screen.getAllByRole('heading', { name: 'Set-up hub' })).toHaveLength(1);
    expect(screen.queryByRole('tab', { name: 'Organisation' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Quick start · next: Company rules reviewed' }));
    const drawer = await screen.findByRole('dialog', { name: 'Quick start' });
    expect(within(drawer).getByRole('tab', { name: 'Organisation' })).toBeInTheDocument();
    expect(within(drawer).getByText('Step 2 of 2 · each step opens its set-up page')).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Start' }));
    expect(q.onStart).toHaveBeenCalledWith('org', 'org-rules');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Skip for now' }));
    expect(q.onSkip).toHaveBeenCalledWith('org', true);
  });

  it('a skipped lane offers Resume; a finished area says first value is reached and never marks it live', async () => {
    const q = qs({ skipped: ['org'], areas: [...qs().areas, { id: 'done', name: 'Done area', checks: [{ id: 'x', label: 'X', done: true }] }] });
    render(<QuickStartPanel live={q} />);
    await userEvent.click(screen.getByRole('button', { name: 'Quick start · next: Holiday calendars' }));
    const drawer = await screen.findByRole('dialog', { name: 'Quick start' });
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Organisation' }));
    await userEvent.click(within(drawer).getByRole('button', { name: 'Resume quick start' }));
    expect(q.onSkip).toHaveBeenCalledWith('org', false);
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Done area' }));
    expect(within(drawer).getByText('First value reached for Done area')).toBeInTheDocument();
  });

  it('every area at first value: no card, so the hub keeps to one screen', () => {
    render(<QuickStartPanel live={qs({ areas: [{ id: 'done', name: 'Done area', checks: [{ id: 'x', label: 'X', done: true }] }] })} />);
    expect(screen.queryByRole('button', { name: /Quick start/ })).toBeNull();
  });

  it('no areas: no card at all', () => {
    render(<QuickStartPanel live={qs({ areas: [] })} />);
    expect(screen.queryByRole('button', { name: /Quick start/ })).toBeNull();
  });
});
