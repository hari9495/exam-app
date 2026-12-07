import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { CustomObjectScreen, ObjectBuilderScreen } from './custom';
import type { LiveObjectBuilder, LiveObjectRecords } from './custom-objects-live';

// Item 103 part 1: the designed PLT-22 builder and PLT-26 list and record with `live`.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const DRAFT = { key: 'kit', label: 'Safety kit', pluralLabel: 'Safety kits', scopeModel: 'follows_person' as const, personField: 'who', titleField: 'item', selfService: false, status: 'draft' as const, publishedVersion: null, version: 3, fields: [{ key: 'who', label: 'Employee', type: 'person' as const, dataClass: 'internal' as const, required: true }, { key: 'item', label: 'Item', type: 'text' as const, dataClass: 'internal' as const, indexed: true }] };
const builder = (o: Partial<LiveObjectBuilder> = {}): LiveObjectBuilder => ({ state: 'ready', onRetry: vi.fn(), objects: [{ key: 'kit', label: 'Safety kit', status: 'draft' }], data: DRAFT, onOpen: vi.fn(), onCreate: vi.fn().mockResolvedValue({}), onSave: vi.fn().mockResolvedValue({}), onPublish: vi.fn().mockResolvedValue({}), ...o });

describe('PLT-22 object builder (live)', () => {
  it('lists the fields with their class; a sensitive label must be Special before it saves; publish saves then publishes', async () => {
    const live = builder();
    wrap(<ObjectBuilderScreen live={live} />);
    expect(screen.getByRole('table', { name: 'Fields' })).toBeInTheDocument();
    expect(screen.getByText('Follows the person')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add field' }));
    const d = await screen.findByRole('dialog');
    await ue.type(within(d).getByRole('textbox', { name: /Label/ }), 'Medical fitness');
    expect(within(d).getByText(/This looks like health or disability data. Set the class to Special./)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Save field' })).toBeDisabled();
    await ue.keyboard('{Escape}');
    await ue.click(screen.getByRole('button', { name: 'Publish' }));
    expect(live.onSave).toHaveBeenCalledWith(expect.objectContaining({ key: 'kit', fields: DRAFT.fields }));
    expect(live.onPublish).toHaveBeenCalled();
  });

  it('no objects yet, no access, an error', () => {
    const { unmount } = wrap(<ObjectBuilderScreen live={builder({ data: null, objects: [] })} />);
    expect(screen.getByText('No custom objects yet')).toBeInTheDocument();
    unmount();
    wrap(<ObjectBuilderScreen live={builder({ state: 'no-access' })} />);
    expect(screen.getByText(/You don't have access to custom objects/)).toBeInTheDocument();
  });
});

const records = (o: Partial<LiveObjectRecords> = {}): LiveObjectRecords => ({
  state: 'ready',
  onRetry: vi.fn(),
  object: { key: 'kit', label: 'Safety kit', pluralLabel: 'Safety kits' },
  fields: [
    { key: 'item', label: 'Item', type: 'text', dataClass: 'internal', statutory: false },
    { key: 'note', label: 'Note', type: 'text', dataClass: 'personal', statutory: false },
    { key: 'pan', label: 'PAN', type: 'text', dataClass: 'confidential', statutory: true },
  ],
  rows: [{ id: 'r1', title: 'Helmet', person: 'Arjun', values: { item: 'Helmet', pan: '•••• 234F' }, levels: { item: 'view', note: 'hidden', pan: 'masked' }, canEdit: false, version: 1, updatedAt: '2026-12-04T05:00:00.000Z' }],
  total: 1,
  canCreate: false,
  open: null,
  onOpen: vi.fn(),
  onCreate: vi.fn().mockResolvedValue({}),
  onUpdate: vi.fn().mockResolvedValue({}),
  onDelete: vi.fn().mockResolvedValue({}),
  ...o,
});

describe('PLT-26 records (live)', () => {
  it('shows what the API sent: a hidden field says so, a masked one as sent; no New without the create key', async () => {
    const live = records();
    wrap(<CustomObjectScreen view="list" rows={[]} live={live} />);
    const table = screen.getByRole('table', { name: 'Safety kits' });
    expect(within(table).getByText('Hidden by field access')).toBeInTheDocument();
    expect(within(table).getByText('•••• 234F')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New safety kit/ })).toBeNull();
    await ue.click(within(table).getAllByText('Helmet')[0]!);
    expect(live.onOpen).toHaveBeenCalledWith('r1');
  });

  it('a record: Edit only where the viewer may change it; the form sends only editable fields', async () => {
    const live = records({ canCreate: true, open: { ...records().rows[0], canEdit: true, canDelete: true, levels: { item: 'edit', note: 'hidden', pan: 'masked' } } });
    wrap(<CustomObjectScreen view="list" rows={[]} live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Edit' }));
    const d = await screen.findByRole('dialog');
    await ue.clear(within(d).getByRole('textbox', { name: /Item/ }));
    await ue.type(within(d).getByRole('textbox', { name: /Item/ }), 'Boots');
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect(live.onUpdate).toHaveBeenCalledWith('r1', { item: 'Boots' }, 1);
  });
});
