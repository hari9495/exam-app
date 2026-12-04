import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RequestTypeBuilderScreen, RequestTypesScreen } from './custom';
import type { LiveRequestType, LiveRequestTypes } from './request-types-live';
import { LIVE_REQUEST_TYPE, LIVE_REQUEST_TYPES } from './request-types-live-samples';

// Platform tools group 1 part 1: PLT-24 request types, live.
const listOf = (over: Partial<LiveRequestTypes> = {}): LiveRequestTypes => ({ state: 'ready', onRetry: vi.fn(), rows: LIVE_REQUEST_TYPES, used: 2, limit: 50, onOpen: vi.fn(), onCreate: vi.fn().mockResolvedValue({ id: 't9' }), ...over });
const builderOf = (over: Partial<LiveRequestType> = {}): LiveRequestType => ({ state: 'ready', onRetry: vi.fn(), data: LIVE_REQUEST_TYPE, onSave: vi.fn().mockResolvedValue({ version: 7 }), onPublish: vi.fn().mockResolvedValue(undefined), onRetire: vi.fn().mockResolvedValue(undefined), onOpenPolicy: vi.fn(), onBack: vi.fn(), ...over });

describe('PLT-24 request types (live list)', () => {
  it('lists types with status and route; a row opens; a new one is added and opened', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = listOf();
    render(<RequestTypesScreen live={live} />);
    const table = screen.getByRole('table', { name: 'Request types' });
    expect(within(table).getByText('Published · v2')).toBeInTheDocument();
    expect(within(table).getByText('Retired')).toBeInTheDocument();
    expect(screen.getByText('2 of 50 request types in use')).toBeInTheDocument();
    await u.click(within(table).getByText('Canteen pass'));
    expect(live.onOpen).toHaveBeenCalledWith('t2');
    await u.click(screen.getAllByRole('button', { name: 'Add request type' })[0]);
    const dialog = screen.getByRole('dialog');
    await u.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Locker request');
    await u.click(within(dialog).getByRole('button', { name: 'Add request type' }));
    await waitFor(() => expect(live.onCreate).toHaveBeenCalledWith({ name: 'Locker request', description: '' }));
    expect(live.onOpen).toHaveBeenCalledWith('t9');
  });

  it('negative: a short name is stopped; a refused add shows why; at the limit Add is off; no access hides it', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = listOf({ onCreate: vi.fn().mockRejectedValue(new Error('A request type with this name exists. Pick another name.')) });
    const r = render(<RequestTypesScreen live={live} />);
    await u.click(screen.getAllByRole('button', { name: 'Add request type' })[0]);
    const dialog = screen.getByRole('dialog');
    await u.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Ab');
    await u.click(within(dialog).getByRole('button', { name: 'Add request type' }));
    expect(await within(dialog).findByText('Enter a name of at least 3 characters.')).toBeInTheDocument();
    expect(live.onCreate).not.toHaveBeenCalled();
    await u.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'c request');
    await u.click(within(dialog).getByRole('button', { name: 'Add request type' }));
    expect(await screen.findByText('A request type with this name exists. Pick another name.')).toBeInTheDocument();
    r.unmount();
    const full = render(<RequestTypesScreen live={listOf({ used: 50 })} />);
    expect(screen.getAllByRole('button', { name: 'Add request type' })[0]).toBeDisabled();
    full.unmount();
    render(<RequestTypesScreen live={listOf({ state: 'no-access' })} />);
    expect(screen.queryByRole('table', { name: 'Request types' })).toBeNull();
  });
});

describe('PLT-24 request-type builder (live)', () => {
  it('saves the draft, then publishes the next version; the route opens the policy editor', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = builderOf();
    render(<RequestTypeBuilderScreen live={live} />);
    expect(screen.getByText(/People raise version 2 until you publish/)).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /^Name/ });
    await u.clear(name);
    await u.type(name, 'Uniform and PPE request');
    await u.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(live.onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Uniform and PPE request', risk: 'low', raisedBy: 'self_proxy' }), 6));
    const cont = () => u.click(screen.getByRole('button', { name: 'Continue' }));
    await cont();
    expect(screen.getByText('Step 2 · Stores')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Open policy editor' }));
    expect(live.onOpenPolicy).toHaveBeenCalled();
    await cont();
    await cont();
    expect(screen.getByText('Version 1 · 2 Nov 2026 · Lakshmi Venkatesan · 3 fields')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Publish version 3' }));
    await waitFor(() => expect(live.onPublish).toHaveBeenCalledWith(6));
  });

  it('negative: no fields blocks Publish; a refused save shows why; retired shows no editor; retire asks first', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const empty = builderOf({ data: { ...LIVE_REQUEST_TYPE, status: 'draft', publishedVersion: null, versions: [], form: { sections: [], rules: [] } }, onSave: vi.fn().mockRejectedValue(new Error('"Laptop": a request type cannot use this kind of field.')) });
    const r = render(<RequestTypeBuilderScreen live={empty} />);
    for (let i = 0; i < 3; i++) await u.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Add at least one field first.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish version 1' })).toBeDisabled();
    for (let i = 0; i < 3; i++) await u.click(screen.getByRole('button', { name: 'Back' }));
    await u.type(screen.getByRole('textbox', { name: /^Description/ }), ' More.');
    await u.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('"Laptop": a request type cannot use this kind of field.')).toBeInTheDocument();
    r.unmount();
    const ret = render(<RequestTypeBuilderScreen live={builderOf({ data: { ...LIVE_REQUEST_TYPE, status: 'retired' } })} />);
    expect(screen.getByText('This request type is retired')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(screen.getByText('Version 2 · 20 Nov 2026 · Lakshmi Venkatesan · 4 fields')).toBeInTheDocument();
    ret.unmount();
    const live = builderOf();
    render(<RequestTypeBuilderScreen live={live} />);
    await u.click(screen.getByRole('button', { name: 'Retire' }));
    expect(live.onRetire).not.toHaveBeenCalled();
    await u.click(within(screen.getAllByRole('dialog').at(-1)!).getByRole('button', { name: 'Retire' }));
    await waitFor(() => expect(live.onRetire).toHaveBeenCalledWith(6));
  });
});

describe('PLT-24 effects on approval (live, part 3)', () => {
  const toEffects = async (u: ReturnType<typeof userEvent.setup>) => {
    await u.click(screen.getByRole('button', { name: 'Continue' }));
    await u.click(screen.getByRole('button', { name: 'Continue' }));
  };
  it('lists the effects one per line; adds a document request in a drawer; saves them with the draft', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = builderOf();
    render(<RequestTypeBuilderScreen live={live} />);
    await toEffects(u);
    const list = screen.getByRole('list', { name: 'Effect on approval' });
    expect(within(list).getByText('Effect 1: Task on a service desk')).toBeInTheDocument();
    expect(within(list).getByText('Issue uniform from stores')).toBeInTheDocument();
    expect(within(list).getByText('Uniform allowance (uniform_allow), amount from Quantity')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Ask for a document' }));
    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByText('Effect 3: Ask for a document')).toBeInTheDocument();
    await u.click(within(drawer).getByRole('combobox', { name: /Document to ask for/ }));
    await u.click(screen.getByRole('option', { name: 'Medical certificate' }));
    await u.click(within(drawer).getByRole('button', { name: 'Done' }));
    expect(within(screen.getByRole('list', { name: 'Effect on approval' })).getByText('Medical certificate')).toBeInTheDocument();
    // At the limit, no more can be added.
    expect(screen.queryByRole('group', { name: 'Add an effect' })).toBeNull();
    await u.click(screen.getAllByRole('button', { name: 'Edit' })[1]);
    expect(within(screen.getByRole('dialog')).getByText(/nothing is paid automatically/)).toBeInTheDocument();
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Done' }));
    await u.click(screen.getByRole('button', { name: 'Save and exit' }));
    await waitFor(() =>
      expect(live.onSave).toHaveBeenCalledWith(
        expect.objectContaining({ effects: [{ kind: 'desk_request', itemId: 'i1' }, { kind: 'pay_input', componentCode: 'uniform_allow', amountField: 'quantity', monthField: null }, { kind: 'document_request', typeKey: 'medical_cert' }] }),
        6,
      ),
    );
    expect(live.onBack).toHaveBeenCalled();
  });

  it('negative: an effect without its choice stops Save and Publish; a removed one is gone; a Sensitive number never feeds Payroll', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const form = { ...LIVE_REQUEST_TYPE.form, sections: [{ ...LIVE_REQUEST_TYPE.form.sections[0], fields: [...LIVE_REQUEST_TYPE.form.sections[0].fields, { key: 'salary', type: 'number' as const, label: 'Current salary', sensitive: true }] }] };
    const live = builderOf({ data: { ...LIVE_REQUEST_TYPE, form, effects: [] } });
    render(<RequestTypeBuilderScreen live={live} />);
    await toEffects(u);
    await u.click(screen.getByRole('button', { name: 'Pay input for Payroll to check' }));
    const drawer = screen.getByRole('dialog');
    await u.click(within(drawer).getByRole('combobox', { name: /Amount from/ }));
    expect(screen.getByRole('option', { name: 'Quantity' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Current salary' })).toBeNull();
    await u.keyboard('{Escape}');
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Done' }));
    await u.click(screen.getByRole('button', { name: 'Save and exit' }));
    expect(screen.getByText('Choose one to keep this effect, or remove it.')).toBeInTheDocument();
    expect(live.onSave).not.toHaveBeenCalled();
    await u.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('An effect still needs a choice.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish version 3' })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Back' }));
    await u.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText(/Effect 1:/)).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Save and exit' }));
    await waitFor(() => expect(live.onSave).toHaveBeenCalledWith(expect.objectContaining({ effects: [] }), 6));
  });
});
