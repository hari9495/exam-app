import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { PackagesScreen } from './custom';
import type { LivePackage, LivePackages } from './packages-live';

// Item 103 part 6: the designed PLT-25 packages screen with `live`.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const ROW = { id: 'p1', name: 'Fleet', version: '2026.12.1', created: new Date('2026-12-01T05:00:00.000Z'), author: 'Farhan', changes: 2, status: 'Awaiting approval' as const };
const OPEN: LivePackage = {
  ...ROW,
  uploadedBy: 'u-farhan',
  requestedBy: 'u-farhan',
  diff: [
    { key: 'driver', label: 'Driver', change: 'new', rows: [{ field: 'Object · Driver', before: null, after: 'New · 1 fields · entity' }], secondPerson: [], refused: [] },
    { key: 'van', label: 'Van', change: 'changed', rows: [{ field: 'Field · owner note', before: 'owner note · text · confidential', after: 'owner note · text · internal' }], secondPerson: ['"owner note" goes from confidential to internal'], refused: ['"plate" cannot change from text to number in place.'] },
  ],
};
const live = (o: Partial<LivePackages> = {}): LivePackages => ({
  state: 'ready',
  onRetry: vi.fn(),
  rows: [ROW, { ...ROW, id: 'p2', version: '2026.12.2', status: 'Draft' }],
  me: 'u-suresh',
  open: null,
  onOpen: vi.fn(),
  objects: [{ key: 'van', label: 'Van' }],
  onExport: vi.fn().mockResolvedValue({}),
  onAdd: vi.fn().mockResolvedValue({ id: 'p3' }),
  onRequest: vi.fn().mockResolvedValue({}),
  onPromote: vi.fn().mockResolvedValue({}),
  onDecline: vi.fn().mockResolvedValue({}),
  ...o,
});

describe('PLT-25 packages (live)', () => {
  it('the diff per object with what publish will need; a second System Admin promotes; the asker cannot', async () => {
    const onPromote = vi.fn().mockResolvedValue({});
    const { unmount } = wrap(<PackagesScreen rows={[]} live={live({ open: OPEN, onPromote })} />);
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText('New')).toBeInTheDocument();
    expect(within(d).getByText('owner note · text · internal')).toBeInTheDocument();
    expect(within(d).getByText(/Van: "owner note" goes from confidential to internal/)).toBeInTheDocument();
    expect(within(d).getByText(/Van: "plate" cannot change/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Promote' }));
    expect(onPromote).toHaveBeenCalledWith('p1');
    expect((await screen.findAllByText('Promoted: the objects have new drafts to publish')).length).toBeGreaterThan(0);
    unmount();
    wrap(<PackagesScreen rows={[]} live={live({ open: OPEN, me: 'u-farhan' })} />);
    const mine = await screen.findByRole('dialog');
    expect(within(mine).getByRole('button', { name: 'Promote' })).toBeDisabled();
    expect(within(mine).getByText(/You can't approve your own promotion/)).toBeInTheDocument();
    expect(within(mine).getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
  });

  it('review C: a package a newer check refuses says so; a valid one has no such alert', async () => {
    const { unmount } = wrap(<PackagesScreen rows={[]} live={live({ open: { ...OPEN, diff: [], invalid: 'This package is no longer valid here.' } })} />);
    expect(within(await screen.findByRole('dialog')).getByText('This package is no longer valid here.')).toBeInTheDocument();
    unmount();
    wrap(<PackagesScreen rows={[]} live={live({ open: { ...OPEN, invalid: null } })} />);
    expect(within(await screen.findByRole('dialog')).queryByText("This package can't be promoted")).not.toBeInTheDocument();
  });

  it('request promotion from a draft row; a refusal stays in the dialog', async () => {
    const onRequest = vi.fn().mockRejectedValueOnce(new Error('Nothing in this package changes your objects.')).mockResolvedValueOnce({});
    wrap(<PackagesScreen rows={[]} live={live({ onRequest })} />);
    await ue.click(screen.getByRole('button', { name: 'Request promotion' }));
    const d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect(await within(d).findByText(/Nothing in this package changes your objects/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect(onRequest).toHaveBeenLastCalledWith('p2');
    expect((await screen.findAllByText('Sent for approval')).length).toBeGreaterThan(0);
  });

  it('export needs objects, a name and a valid version', async () => {
    const onExport = vi.fn().mockResolvedValue({});
    wrap(<PackagesScreen rows={[]} live={live({ onExport })} />);
    await ue.click(screen.getByRole('button', { name: 'Export objects' }));
    const d = await screen.findByRole('dialog');
    const go = within(d).getByRole('button', { name: 'Export' });
    expect(go).toBeDisabled();
    await ue.type(within(d).getByRole('textbox', { name: /Package name/ }), 'Fleet');
    await ue.type(within(d).getByRole('textbox', { name: /Version/ }), '<1>');
    await ue.click(within(d).getByRole('checkbox', { name: 'Van' }));
    expect(go).toBeDisabled();
    await ue.clear(within(d).getByRole('textbox', { name: /Version/ }));
    await ue.type(within(d).getByRole('textbox', { name: /Version/ }), '2026.12.1');
    await ue.click(go);
    expect(onExport).toHaveBeenCalledWith({ keys: ['van'], name: 'Fleet', version: '2026.12.1' });
  });

  it('no packages yet: the empty state; no Export without objects', () => {
    wrap(<PackagesScreen rows={[]} live={live({ rows: [], objects: [] })} />);
    expect(screen.getByText('No packages yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export objects' })).toBeDisabled();
  });
});
