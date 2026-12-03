import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { RunDetailScreen, RunLogScreen, type LiveRunDetail, type LiveRunLog } from './studio-screens';

// Platform tools group 4 (PLT-59, PLT-60): the drawn run log and run detail with `live`.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const ROW = { id: 'r1aaaaaaaa', workflow: 'Tag laptop tickets', version: 'v2', status: 'Done' as const, started: '2026-12-02T05:00:00.000Z', trigger: 'created', record: 'SR-1042', error: null };
const log = (o: Partial<LiveRunLog> = {}): LiveRunLog => ({
  state: 'ready',
  onRetry: vi.fn(),
  canEdit: true,
  runs: [ROW, { ...ROW, id: 'r2', status: 'Failed', record: null, error: 'The team no longer exists.' }, { ...ROW, id: 'r3', status: 'Stopped', error: 'Stopped: this rule reached its hourly limit' }],
  workflows: [{ id: 'w1', name: 'Tag laptop tickets', on: true }, { id: 'w2', name: 'Escalate VIP', on: false }],
  limit: 500,
  onOpen: vi.fn(),
  onToggle: vi.fn().mockResolvedValue(undefined),
  onPauseAll: vi.fn().mockResolvedValue({ paused: 1 }),
  ...o,
});
const DESIGN = { runs: [], workflows: [] };

describe('PLT-59 run log (live)', () => {
  it('lists runs with why a run stopped; a private record is not shown; a row opens the run; no Retry, Skip or Undo', async () => {
    const l = log();
    wrap(<RunLogScreen {...DESIGN} live={l} />);
    const table = screen.getByRole('table', { name: 'Automation runs' });
    expect(within(table).getByText('The team no longer exists.')).toBeInTheDocument();
    expect(within(table).getByText('Not shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retry|Skip|Undo/ })).toBeNull();
    await ue.click(within(table).getAllByText('Tag laptop tickets · v2')[0]!);
    expect(l.onOpen).toHaveBeenCalledWith('r1aaaaaaaa');
  });

  it('the kill switch turns one automation off; Pause all asks first and says how many', async () => {
    const l = log();
    wrap(<RunLogScreen {...DESIGN} live={l} />);
    await ue.click(screen.getByRole('switch', { name: /Tag laptop tickets/ }));
    expect(l.onToggle).toHaveBeenCalledWith('w1', false);
    await ue.click(screen.getByRole('button', { name: 'Pause all automations' }));
    const d = await screen.findByRole('dialog', { name: 'Pause all 1 automations?' });
    await ue.click(within(d).getByRole('button', { name: 'Pause all automations' }));
    expect(l.onPauseAll).toHaveBeenCalled();
    expect((await screen.findAllByText('1 automation paused')).length).toBeGreaterThan(0);
  });

  it('negative: while acting for someone no Pause all; everything paused says so; error and no access', async () => {
    const { unmount } = wrap(<RunLogScreen {...DESIGN} live={log({ canEdit: false })} />);
    expect(screen.queryByRole('button', { name: 'Pause all automations' })).toBeNull();
    unmount();
    const u2 = wrap(<RunLogScreen {...DESIGN} live={log({ workflows: [{ id: 'w2', name: 'Escalate VIP', on: false }] })} />);
    expect(screen.getByText(/Every automation is paused/)).toBeInTheDocument();
    u2.unmount();
    wrap(<RunLogScreen {...DESIGN} live={log({ state: 'no-access', runs: [] })} />);
    expect(screen.getByText("You don't have access to the run log.")).toBeInTheDocument();
  });
});

const detail = (o: Partial<LiveRunDetail> = {}): LiveRunDetail => ({
  state: 'ready',
  onRetry: vi.fn(),
  onBack: vi.fn(),
  run: { ...ROW, depth: 0, durationMs: 42, steps: [{ type: 'add_tag', result: 'Tag laptop added' }], why: [{ text: 'Priority is High: yes (here: High).' }] },
  ...o,
});
const RUN = { id: 'x', workflow: '', version: '', status: 'Done' as const, started: new Date(0), startedBy: '', steps: 0, records: 0 };

describe('PLT-60 run detail (live)', () => {
  it('what it did and why; back to the log', async () => {
    const l = detail();
    wrap(<RunDetailScreen run={RUN} steps={[]} trace={[]} live={l} />);
    expect(screen.getByText('Tag laptop added', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Priority is High: yes (here: High).')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
    await ue.click(screen.getAllByRole('button', { name: 'Run log' })[0]!);
    expect(l.onBack).toHaveBeenCalled();
  });

  it('a failed run says why; a private record is not shown; not found and error states', async () => {
    const { unmount } = wrap(<RunDetailScreen run={RUN} steps={[]} trace={[]} live={detail({ run: { ...detail().run!, status: 'Failed', record: null, error: 'The team no longer exists.', steps: [] } })} />);
    expect(screen.getByText('This run failed')).toBeInTheDocument();
    expect(screen.getByText('Not shown (private)')).toBeInTheDocument();
    expect(screen.getByText('It changed nothing.')).toBeInTheDocument();
    unmount();
    const u2 = wrap(<RunDetailScreen run={RUN} steps={[]} trace={[]} live={detail({ state: 'not-found', run: null })} />);
    expect(screen.getByText('Not found')).toBeInTheDocument();
    u2.unmount();
    const l = detail({ state: 'error', run: null });
    wrap(<RunDetailScreen run={RUN} steps={[]} trace={[]} live={l} />);
    await ue.click(screen.getByRole('button', { name: 'Retry' }));
    expect(l.onRetry).toHaveBeenCalled();
  });
});
