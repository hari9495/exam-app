import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { CustomObjectPhone, CustomObjectScreen, LayoutBuilderScreen, ObjectBuilderScreen } from './custom';
import { OBJECT_STARTERS, PickField, historyText, laidOut, layoutRuleState, moveLayoutField, pluralOf, type LiveLayoutBuilder, type LiveObjectBuilder, type LiveObjectRecords } from './custom-objects-live';

// Item 103 parts 1 and 2: the designed PLT-22 builder, PLT-23 layout and PLT-26 list, record and phone with `live`.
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

describe('part 2: link and file fields, the plural, layouts, links, files, related, export, phone', () => {
  it('3087: the English plural of the last word', () => {
    expect(['Vehicle', 'Walk bus', 'Category', 'Day', 'Box', 'Branch', ' '].map(pluralOf)).toEqual(['Vehicles', 'Walk buses', 'Categories', 'Days', 'Boxes', 'Branches', '']);
  });
  it('3087: the name for many follows the name + "s" until typed over', async () => {
    const live = builder();
    wrap(<ObjectBuilderScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Objects' }));
    await ue.click(await screen.findByRole('menuitem', { name: 'New object' }));
    const d = await screen.findByRole('dialog');
    await ue.type(within(d).getByRole('textbox', { name: /^Name(?! for)/ }), 'Vehicle');
    expect(within(d).getByRole('textbox', { name: /Name for many/ })).toHaveValue('Vehicles');
    await ue.clear(within(d).getByRole('textbox', { name: /Name for many/ }));
    await ue.type(within(d).getByRole('textbox', { name: /Name for many/ }), 'Fleet');
    await ue.type(within(d).getByRole('textbox', { name: /^Name(?! for)/ }), ' van');
    expect(within(d).getByRole('textbox', { name: /Name for many/ })).toHaveValue('Fleet');
    await ue.click(within(d).getByRole('button', { name: 'Add object' }));
    expect(live.onCreate).toHaveBeenCalledWith(expect.objectContaining({ label: 'Vehicle van', pluralLabel: 'Fleet' }));
  });

  it('a link field needs the object it points at (never itself); Special is not offered for links and files', async () => {
    wrap(<ObjectBuilderScreen live={builder({ objects: [{ key: 'kit', label: 'Safety kit', status: 'draft' }, { key: 'van', label: 'Van', status: 'active' }, { key: 'old', label: 'Old', status: 'retired' }] })} />);
    await ue.click(screen.getByRole('button', { name: 'Add field' }));
    const d = await screen.findByRole('dialog');
    await ue.type(within(d).getByRole('textbox', { name: /Label/ }), 'Van used');
    await ue.click(within(d).getByRole('combobox', { name: 'Type' }));
    await ue.click(await screen.findByRole('option', { name: 'Link to a record' }));
    expect(within(d).getByRole('button', { name: 'Save field' })).toBeDisabled();
    await ue.click(within(d).getByRole('combobox', { name: 'Links to' }));
    expect(screen.queryByRole('option', { name: 'Old' })).toBeNull();
    expect(screen.queryByRole('option', { name: 'Safety kit' })).toBeNull();
    await ue.click(await screen.findByRole('option', { name: 'Van' }));
    await ue.click(within(d).getByRole('combobox', { name: 'Data class' }));
    expect(screen.queryByRole('option', { name: 'Special' })).toBeNull();
    await ue.keyboard('{Escape}');
    expect(within(d).queryByText(/Statutory/)).toBeNull();
    expect(within(d).getByRole('button', { name: 'Save field' })).toBeEnabled();
  });

  const linked = (o: Partial<LiveObjectRecords> = {}) =>
    records({
      fields: [
        { key: 'item', label: 'Item', type: 'text', dataClass: 'internal', statutory: false, required: true },
        { key: 'van', label: 'Van', type: 'record', dataClass: 'internal', statutory: false, relation: { to: 'van' } },
        { key: 'other', label: 'Other van', type: 'record', dataClass: 'internal', statutory: false, relation: { to: 'van' } },
        { key: 'permit', label: 'Permit', type: 'file', dataClass: 'internal', statutory: false },
        { key: 'note', label: 'Note', type: 'text', dataClass: 'internal', statutory: false },
      ],
      open: {
        id: 'r1', title: 'Run', person: null, canEdit: true, canDelete: false, version: 2, updatedAt: '2026-12-04T05:00:00.000Z',
        values: { item: 'Run', van: 'v1', other: 'v2', permit: 'f1', note: 'n' },
        levels: { item: 'edit', van: 'edit', other: 'view', permit: 'edit', note: 'edit' },
        links: { van: { id: 'v1', object: 'van', title: 'KA01', visible: true }, other: { id: 'v2', object: 'van', title: null, visible: false } },
        files: { permit: { id: 'f1', name: 'permit.pdf', size: 10, scan: 'clean' } },
      },
      layout: [{ id: 'a', title: 'Trip', columns: 2, fields: [{ key: 'item' }, { key: 'van' }, { key: 'other' }, { key: 'permit' }] }, { id: 'b', title: 'Notes', columns: 1, fields: [{ key: 'note', locked: true }] }],
      related: [{ object: { key: 'stop', label: 'Stop', pluralLabel: 'Stops' }, field: 'trip', rows: [{ id: 's1', title: 'Hosur' }], more: true }],
      activity: [{ id: 'a1', actor: 'Meera', action: 'added this record', at: '2026-12-04T05:00:00.000Z' }],
      onOpenLinked: vi.fn(),
      onOpenFile: vi.fn().mockResolvedValue({}),
      ...o,
    });

  it('a record: sections as laid out; a link opens only where the viewer may; the file downloads; related and activity show', async () => {
    const live = linked();
    wrap(<CustomObjectScreen view="list" rows={[]} live={live} />);
    expect(screen.getByText('Trip')).toBeInTheDocument();
    expect(screen.getByText('A record you cannot open')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'KA01' }));
    expect(live.onOpenLinked).toHaveBeenCalledWith('van', 'v1');
    await ue.click(screen.getByRole('button', { name: 'permit.pdf' }));
    expect(live.onOpenFile).toHaveBeenCalledWith('r1', 'permit');
    expect(screen.getByText('Stops (related)')).toBeInTheDocument();
    expect(screen.getByText('More in Stops.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Hosur' }));
    expect(live.onOpenLinked).toHaveBeenCalledWith('stop', 's1');
    expect(screen.getByText('added this record')).toBeInTheDocument();
  });

  it('editing: a locked field is read-only for everyone but a System admin; a link picks from the other object', async () => {
    const live = linked({ recordPicks: { van: [{ value: 'v1', label: 'KA01' }, { value: 'v3', label: 'TN01' }] } });
    const { unmount } = wrap(<CustomObjectScreen view="list" rows={[]} live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Edit' }));
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText('Locked on this page layout.')).toBeInTheDocument();
    expect(within(d).queryByRole('textbox', { name: /Note/ })).toBeNull();
    await ue.click(within(d).getByRole('combobox', { name: 'Van' }));
    await ue.click(await screen.findByRole('option', { name: 'TN01' }));
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect(live.onUpdate).toHaveBeenCalledWith('r1', expect.objectContaining({ van: 'v3' }), 2);
    expect(live.onUpdate).toHaveBeenCalledWith('r1', expect.not.objectContaining({ note: 'n' }), 2);
    unmount();
    wrap(<CustomObjectScreen view="list" rows={[]} live={linked({ unlocked: true })} />);
    await ue.click(screen.getByRole('button', { name: 'Edit' }));
    expect(within(await screen.findByRole('dialog')).getByRole('textbox', { name: /Note/ })).toBeInTheDocument();
  });

  it('the list exports through the API; the phone shows the designed list', async () => {
    const live = records({ onExport: vi.fn().mockResolvedValue({}) });
    const { unmount } = wrap(<CustomObjectScreen view="list" rows={[]} live={live} />);
    await ue.click(screen.getByRole('button', { name: /Export/ }));
    expect(screen.queryByRole('menuitem', { name: /Excel/ })).toBeNull();
    await ue.click(await screen.findByRole('menuitem', { name: /CSV/ }));
    expect(live.onExport).toHaveBeenCalled();
    unmount();
    const phone = records();
    wrap(<CustomObjectPhone view="list" rows={[]} live={phone} />);
    await ue.click(screen.getByRole('button', { name: /Helmet/ }));
    expect(phone.onOpen).toHaveBeenCalledWith('r1');
  });

  it('laidOut and moveLayoutField: hidden fields leave the page; a field moves once', () => {
    const fields = linked().fields;
    expect(laidOut(fields, undefined)[0].fields).toHaveLength(5);
    expect(laidOut(fields, [{ id: 'a', title: 'A', columns: 1, fields: [{ key: 'item' }, { key: 'note', hidden: true }] }])[0].fields.map((x) => x.f.key)).toEqual(['item']);
    const moved = moveLayoutField([{ id: 'a', title: 'A', columns: 1, fields: [{ key: 'item' }, { key: 'note' }] }, { id: 'b', title: 'B', columns: 1, fields: [] }], 'note', 'b');
    expect(moved.map((s) => s.fields.map((f) => f.key))).toEqual([['item'], ['note']]);
  });
});

const layout = (o: Partial<LiveLayoutBuilder> = {}): LiveLayoutBuilder => ({
  state: 'ready',
  onRetry: vi.fn(),
  object: { key: 'trip', label: 'Trip', pluralLabel: 'Trips' },
  fields: [{ key: 'name', label: 'Name', required: true }, { key: 'note', label: 'Note' }],
  layouts: { desk: { sections: [{ id: 'a', title: 'Main', columns: 1, fields: [{ key: 'name' }, { key: 'note' }] }], version: 0, saved: false }, phone: { sections: [{ id: 'a', title: 'Main', columns: 1, fields: [{ key: 'name' }, { key: 'note' }] }], version: 4, saved: true } },
  onSave: vi.fn().mockResolvedValue({}),
  ...o,
});

describe('PLT-23 page layout (live)', () => {
  it('hides and locks a field, refuses a required one, saves the device with its version', async () => {
    const live = layout();
    wrap(<LayoutBuilderScreen live={live} />);
    expect(screen.getByRole('button', { name: 'Save layout' })).toBeDisabled();
    await ue.click(screen.getByRole('button', { name: 'Options for Name' }));
    await ue.click(await screen.findByRole('menuitem', { name: 'Hide field' }));
    expect(screen.getAllByText(/Name is required, so it stays on the page/).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('button', { name: 'Options for Note' }));
    await ue.click(await screen.findByRole('menuitem', { name: 'Lock field' }));
    await ue.click(screen.getByRole('button', { name: 'Add section' }));
    await ue.click(screen.getByRole('button', { name: 'Save layout' }));
    expect(live.onSave).toHaveBeenCalledWith('desk', [expect.objectContaining({ id: 'a', fields: [{ key: 'name' }, { key: 'note', locked: true }] }), expect.objectContaining({ title: 'New section', fields: [] })], 0, []);
  });

  it('a save the API refuses stays on screen; no access and error states', async () => {
    const live = layout({ onSave: vi.fn().mockRejectedValue(new Error('Someone else changed this layout. Reload and try again.')) });
    const { unmount } = wrap(<LayoutBuilderScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Add section' }));
    await ue.click(screen.getByRole('button', { name: 'Save layout' }));
    expect(await screen.findByText(/Someone else changed this layout/)).toBeInTheDocument();
    unmount();
    wrap(<LayoutBuilderScreen live={layout({ state: 'no-access' })} />);
    expect(screen.getByText(/You don't have access to page layouts/)).toBeInTheDocument();
  });

  it('part 3: a role picker, a role back to the default, and Preview as role (field access shown, never opened)', async () => {
    const onRole = vi.fn();
    const onReset = vi.fn().mockResolvedValue({});
    const onPreview = vi.fn().mockResolvedValue({ layoutOf: 'role', canOpen: true, fields: [{ key: 'name', label: 'Name', level: 'edit', reason: null, locked: false, required: false }, { key: 'note', label: 'Note', level: 'hidden', reason: 'access', locked: false, required: false }] });
    const base = layout();
    const live = layout({ roles: [{ id: 'r1', name: 'Fleet clerk', desk: true, phone: false }], roleId: 'r1', onRole, onReset, onPreview, layouts: { ...base.layouts!, desk: { ...base.layouts!.desk, version: 2, saved: true } } });
    wrap(<LayoutBuilderScreen live={live} />);
    expect(screen.getByRole('heading', { name: /Trip page layout · Fleet clerk/ })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Use the default layout' }));
    expect(onReset).toHaveBeenCalledWith('desk');
    expect((await screen.findAllByText('Fleet clerk sees the default desk layout again')).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('combobox', { name: 'Preview as role' }));
    await ue.click(await screen.findByRole('option', { name: 'Fleet clerk' }));
    expect(onPreview).toHaveBeenCalledWith('r1', 'desk');
    expect(await screen.findByText('Hidden by field access')).toBeInTheDocument();
    expect(screen.getByText('Sample value · can edit')).toBeInTheDocument();
  });

  it('part 3: a show / hide rule from the field menu; a required field is never hidden by a rule', async () => {
    const form = { sections: [{ id: 'a', columns: 1 as const, fields: [{ key: 'name', label: 'Name', type: 'text' as const, required: true }, { key: 'note', label: 'Note', type: 'text' as const }] }], rules: [] };
    const live = layout({ form });
    wrap(<LayoutBuilderScreen live={live} />);
    await ue.click(screen.getByRole('button', { name: 'Options for Name' }));
    await ue.click(await screen.findByRole('menuitem', { name: 'Add show / hide rule' }));
    await ue.click(await screen.findByRole('radio', { name: 'Hide when' }));
    await ue.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(screen.getAllByText(/Name is required, so a rule cannot hide or lock it/).length).toBeGreaterThan(0);
    await ue.click(screen.getByRole('radio', { name: 'Require when' }));
    await ue.click(screen.getByRole('button', { name: 'Save rule' }));
    expect(screen.getByText(/Require Name when/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Save layout' }));
    expect(live.onSave).toHaveBeenCalledWith('desk', expect.any(Array), 0, [expect.objectContaining({ then: [{ action: 'require', field: 'name' }] })]);
  });

  it('layoutRuleState: show-ruled fields stay hidden until their rule fires; hide, require and lock by answers', () => {
    const when = (v: string) => ({ id: 'g', join: 'and' as const, items: [{ id: 'c', field: 'kind', operator: 'is' as const, value: v }] });
    const rules = [{ id: 'r1', when: when('car'), then: [{ action: 'show' as const, field: 'licence' }] }, { id: 'r2', when: when('bike'), then: [{ action: 'hide' as const, field: 'seats' }, { action: 'require' as const, field: 'helmet' }, { action: 'lock' as const, field: 'kind' }] }];
    expect([...layoutRuleState(rules, { kind: 'bike' }).hidden].sort()).toEqual(['licence', 'seats']);
    const car = layoutRuleState(rules, { kind: 'car' });
    expect([...car.hidden]).toEqual([]);
    expect([...layoutRuleState(rules, { kind: 'bike' }).required]).toEqual(['helmet']);
    expect([...layoutRuleState(rules, { kind: 'bike' }).locked]).toEqual(['kind']);
    expect(layoutRuleState(undefined, {}).hidden.size).toBe(0);
  });
});

describe('part 3: record history in words', () => {
  it('old → new by label, a choice by its label, blank as a dash, a hidden field as "changed"', () => {
    const fields = [{ key: 'colour', label: 'Colour', type: 'choice', options: [{ value: 'w', label: 'White' }, { value: 'r', label: 'Red' }] }, { key: 'note', label: 'Note', type: 'text' }] as Parameters<typeof historyText>[0];
    expect(historyText(fields, [{ field: 'colour', label: 'Colour', from: 'w', to: 'r' }, { field: 'note', label: 'Note', changed: true }])).toBe('Colour: White → Red; Note changed');
    expect(historyText(fields, [{ field: 'note', label: 'Note', from: null, to: 'x' }])).toBe('Note: — → x');
    expect(historyText(fields, [])).toBe('changed this record');
  });
});

describe('part 3: PLT-22 Relationships and Starters; the paged picker; import', () => {
  it('Relationships draws the links out and in; Add relationship opens a link field; a starter starts a draft', async () => {
    const onUseStarter = vi.fn().mockResolvedValue({});
    wrap(<ObjectBuilderScreen live={builder({ incoming: [{ key: 'trip', label: 'Trip', field: 'Kit used' }], onUseStarter })} />);
    await ue.click(screen.getByRole('tab', { name: 'Relationships' }));
    expect(screen.getByRole('img', { name: /Safety kit links to Employee; Trip link here/ })).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Add relationship' }));
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText('Links to')).toBeInTheDocument();
    await ue.keyboard('{Escape}');
    await ue.click(screen.getByRole('tab', { name: 'Starters' }));
    expect(screen.getAllByRole('button', { name: 'Use starter' })).toHaveLength(OBJECT_STARTERS.length);
    await ue.click(screen.getAllByRole('button', { name: 'Use starter' })[0]);
    expect(onUseStarter).toHaveBeenCalledWith(OBJECT_STARTERS[0]);
    expect((await screen.findAllByText('Vehicle started as a draft')).length).toBeGreaterThan(0);
  });

  it('starters: each is a valid draft shape (a title field it has; a person field where it follows the person)', () => {
    for (const st of OBJECT_STARTERS) {
      const keys = st.fields.map((f) => f.key);
      expect(keys).toContain(st.titleField);
      if (st.scopeModel === 'follows_person') expect(st.fields.find((f) => f.key === st.personField)?.type).toBe('person');
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('PickField: loads the first page, searches on the server, and "Show more matches" loads the next page', async () => {
    const load = vi.fn(async (q: string, page: number) => ({ options: [{ value: `${q || 'all'}-${page}`, label: `Van ${q || 'all'} ${page}` }], more: page < 2 }));
    const onChange = vi.fn();
    wrap(<PickField label="Van" value={null} current={null} onChange={onChange} load={load} />);
    expect(load).toHaveBeenCalledWith('', 1);
    await ue.click(screen.getByRole('combobox', { name: 'Van' }));
    await ue.click(await screen.findByRole('option', { name: 'Show more matches…' }));
    expect(load).toHaveBeenCalledWith('', 2);
    expect(onChange).not.toHaveBeenCalled();
    await ue.click(screen.getByRole('combobox', { name: 'Van' }));
    await ue.click(await screen.findByRole('option', { name: 'Van all 2' }));
    expect(onChange).toHaveBeenCalledWith('all-2');
  });

  it('import: Check file shows the rows to fix and saves nothing; a clean check offers the import', async () => {
    const onImport = vi
      .fn()
      .mockResolvedValueOnce({ rows: 2, ok: 1, saved: 0, dryRun: true, errors: [{ row: 3, message: 'plate: Answer this.' }] })
      .mockResolvedValueOnce({ rows: 2, ok: 2, saved: 0, dryRun: true, errors: [] })
      .mockResolvedValueOnce({ rows: 2, ok: 2, saved: 2, dryRun: false, errors: [] });
    wrap(<CustomObjectScreen view="list" rows={[]} live={records({ canCreate: true, onImport })} />);
    await ue.click(screen.getByRole('button', { name: 'Import' }));
    const d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Check file' }));
    expect(within(d).getByText('Choose the CSV file first.')).toBeInTheDocument();
    const input = d.querySelector('input[type="file"]') as HTMLInputElement;
    await ue.upload(input, new File(['plate'+String.fromCharCode(10)+'A'], 'kits.csv', { type: 'text/csv' }));
    await ue.click(within(d).getByRole('button', { name: 'Check file' }));
    expect(await within(d).findByText('Row 3: plate: Answer this.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Check file' }));
    await ue.click(await within(d).findByRole('button', { name: 'Import 2 records' }));
    expect(onImport).toHaveBeenLastCalledWith(expect.any(File), false);
    expect((await screen.findAllByText('2 records imported')).length).toBeGreaterThan(0);
  });
});


describe('answer 3137: the per-object webhook switch', () => {
  it('on by default; switching sends the change and toasts; a failure stays on; absent without onWebhook', async () => {
    const onWebhook = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Only a System Admin can change this.'));
    const { unmount } = wrap(<ObjectBuilderScreen live={builder({ onWebhook })} />);
    await ue.click(screen.getByRole('tab', { name: 'Scope model' }));
    const sw = screen.getByRole('switch', { name: /Send changes to your webhook/ });
    expect(sw).toBeChecked();
    await ue.click(sw);
    expect(onWebhook).toHaveBeenLastCalledWith(false);
    expect((await screen.findAllByText('Changes are no longer sent to your webhook')).length).toBeGreaterThan(0);
    expect(screen.getByRole('switch', { name: /Send changes to your webhook/ })).not.toBeChecked();
    await ue.click(screen.getByRole('switch', { name: /Send changes to your webhook/ }));
    expect(onWebhook).toHaveBeenLastCalledWith(true);
    expect((await screen.findAllByText(/Only a System Admin can change this/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('switch', { name: /Send changes to your webhook/ })).not.toBeChecked();
    unmount();
    wrap(<ObjectBuilderScreen live={builder()} />);
    await ue.click(screen.getByRole('tab', { name: 'Scope model' }));
    expect(screen.queryByRole('switch', { name: /Send changes to your webhook/ })).toBeNull();
  });
});

describe('part 5: changes with data present', () => {
  const LIVE = { ...DRAFT, status: 'active' as const, publishedVersion: 2 };
  const ASKED = { by: 'u-other', at: '2026-12-01T05:00:00.000Z', reasons: ['"PAN" goes from special to confidential'] };

  it('a publish another System Admin asked for: reasons shown; publishing it does not save first; my own request waits', async () => {
    const onSave = vi.fn().mockResolvedValue({});
    const onPublish = vi.fn().mockResolvedValue({ key: 'kit' });
    const { unmount } = wrap(<ObjectBuilderScreen live={builder({ data: { ...LIVE, pendingPublish: ASKED }, me: 'u-me', onSave, onPublish })} />);
    expect(screen.getByText('Another System Admin asked you to publish this version')).toBeInTheDocument();
    expect(screen.getByText(/"PAN" goes from special to confidential/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Publish as second person' }));
    expect(onPublish).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    unmount();
    wrap(<ObjectBuilderScreen live={builder({ data: { ...LIVE, pendingPublish: { ...ASKED, by: 'u-me' } }, me: 'u-me' })} />);
    expect(screen.getByText('Waiting for another System Admin to publish')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('a publish that needs a second person says it was sent', async () => {
    wrap(<ObjectBuilderScreen live={builder({ data: LIVE, onPublish: vi.fn().mockResolvedValue({ key: 'kit', pending: ASKED }) })} />);
    await ue.click(screen.getByRole('button', { name: 'Publish' }));
    expect((await screen.findAllByText('Sent: another System Admin publishes this version')).length).toBeGreaterThan(0);
  });

  it('a removed field can be brought back into the draft; jobs show progress and a stopped one runs again', async () => {
    const onRetryJob = vi.fn().mockResolvedValue({});
    const job = { id: 'j1', kind: 'apply' as const, version: 2, from: null, to: null, status: 'failed' as const, total: 1000, done: 500, skipped: 3, error: 'The database was busy.', createdAt: '2026-12-01T05:00:00.000Z' };
    wrap(<ObjectBuilderScreen live={builder({ data: { ...LIVE, archivedFields: [{ key: 'old_tag', type: 'text', label: 'Old tag', dataClass: 'internal', at: '2026-12-01T05:00:00.000Z' }], jobs: [job] }, onRetryJob, onCopyValues: vi.fn() })} />);
    expect(screen.getByText(/Old tag · .* · values kept until/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Bring back' }));
    expect(screen.getByRole('button', { name: 'Back in the draft' })).toBeDisabled();
    await ue.click(screen.getByRole('tab', { name: /Record changes/ }));
    expect(screen.getByRole('meter', { name: 'Records done' })).toHaveAttribute('aria-valuenow', '500');
    expect(screen.getByText('3 did not convert (left empty)')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Run again' }));
    expect(onRetryJob).toHaveBeenCalledWith('j1');
  });

  it('copy values: checked first (nothing changes), then copied; an error stays in the dialog', async () => {
    const onCopyValues = vi.fn().mockResolvedValueOnce({ copy: 2, alreadyFilled: 1, empty: 0, notConverted: 1, examples: [{ recordId: 'r1', title: 'Helmet', value: 'twelve' }] }).mockRejectedValueOnce(new Error('Wait for the change on the records to finish.'));
    wrap(<ObjectBuilderScreen live={builder({ data: { ...LIVE, fields: [...LIVE.fields, { key: 'size', label: 'Size', type: 'number', dataClass: 'internal' }] }, onCopyValues })} />);
    await ue.click(screen.getByRole('tab', { name: /Record changes/ }));
    await ue.click(screen.getByRole('button', { name: 'Copy values between fields' }));
    const d = await screen.findByRole('dialog');
    expect(within(d).getByRole('button', { name: 'Check' })).toBeDisabled();
    await ue.click(within(d).getByRole('combobox', { name: 'From' }));
    await ue.click(await screen.findByRole('option', { name: 'Item' }));
    await ue.click(within(d).getByRole('combobox', { name: 'Into' }));
    await ue.click(await screen.findByRole('option', { name: 'Size (Number)' }));
    await ue.click(within(d).getByRole('button', { name: 'Check' }));
    expect(onCopyValues).toHaveBeenLastCalledWith({ from: 'item', to: 'size', dryRun: true });
    expect(await within(d).findByText(/2 to copy · 1 do not fit · 1 already filled · 0 empty/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Copy 2 values' }));
    expect(onCopyValues).toHaveBeenLastCalledWith({ from: 'item', to: 'size', dryRun: false });
    expect(await within(d).findByText(/Wait for the change on the records to finish/)).toBeInTheDocument();
  });

  it('deleted records: listed with their last day, restored with a toast; no button without the delete key', async () => {
    const onRestore = vi.fn().mockResolvedValue({});
    const load = vi.fn().mockResolvedValue([{ id: 'r9', title: 'Gloves', deletedAt: '2026-12-01T05:00:00.000Z', purgeAfter: '2026-12-31T05:00:00.000Z' }]);
    const { unmount } = wrap(<CustomObjectScreen view="list" rows={[]} live={records({ deleted: { load, onRestore } })} />);
    await ue.click(screen.getByRole('button', { name: 'Deleted' }));
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByText(/Gloves · deleted .* · gone after/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Restore' }));
    expect(onRestore).toHaveBeenCalledWith('r9');
    expect((await screen.findAllByText('Restored: it is back in the list')).length).toBeGreaterThan(0);
    expect(await within(d).findByText('Nothing deleted in the last 30 days.')).toBeInTheDocument();
    unmount();
    wrap(<CustomObjectScreen view="list" rows={[]} live={records()} />);
    expect(screen.queryByRole('button', { name: 'Deleted' })).toBeNull();
  });
});
