import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LookupTableScreen, LookupTablesScreen, ValidationRuleDrawer, ValidationRulesScreen } from './rules-screens';
import type { LiveLookupTable, LiveLookupTables, LiveValidationRules } from './lookups-validation-live';
import { LIVE_KEY_FIELDS, LIVE_LOOKUP, LIVE_LOOKUPS, LIVE_VALIDATION_FIELDS, LIVE_VALIDATION_RULE, LIVE_VALIDATION_RULES } from './lookups-validation-live-samples';

// Platform tools group 3 part 2: PLT-34 lookup tables and PLT-36 validation rules, live.
const tablesOf = (over: Partial<LiveLookupTables> = {}): LiveLookupTables => ({ state: 'ready', onRetry: vi.fn(), tables: LIVE_LOOKUPS, keyFields: LIVE_KEY_FIELDS, onOpen: vi.fn(), onCreate: vi.fn().mockResolvedValue({ id: 't9' }), ...over });
const tableOf = (over: Partial<LiveLookupTable> = {}): LiveLookupTable => ({ state: 'ready', onRetry: vi.fn(), data: LIVE_LOOKUP, onPreview: vi.fn(), onBack: vi.fn(), ...over });
const rulesOf = (over: Partial<LiveValidationRules> = {}): LiveValidationRules => ({ state: 'ready', onRetry: vi.fn(), rules: LIVE_VALIDATION_RULES, fields: LIVE_VALIDATION_FIELDS, open: null, onOpen: vi.fn(), record: null, onSave: vi.fn().mockResolvedValue(undefined), onStatus: vi.fn().mockResolvedValue(undefined), ...over });

describe('PLT-34 Lookup tables (live)', () => {
  it('lists tables; a row opens; a new table is added and opened', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = tablesOf();
    render(<LookupTablesScreen live={live} />);
    const table = screen.getByRole('table', { name: 'Lookup tables' });
    expect(within(table).getByText('Location → Per diem (₹)')).toBeInTheDocument();
    expect(within(table).getByText('Not used')).toBeInTheDocument();
    await u.click(within(table).getByText('Notice days by grade'));
    expect(live.onOpen).toHaveBeenCalledWith('t2');
    await u.click(screen.getAllByRole('button', { name: 'Add table' })[0]);
    await u.type(screen.getByRole('textbox', { name: /^Name/ }), 'Shift allowance by department');
    await u.click(screen.getByRole('combobox', { name: /Looked up by/ }));
    await u.click(await screen.findByText('Department'));
    await u.type(screen.getByRole('textbox', { name: /^Value/ }), 'Allowance (₹)');
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Add table' }));
    await waitFor(() => expect(live.onCreate).toHaveBeenCalledWith({ name: 'Shift allowance by department', keyField: 'department', valueLabel: 'Allowance (₹)', valueType: 'number' }));
    expect(live.onOpen).toHaveBeenCalledWith('t9');
  });

  it('negative: blank form is stopped, a refused save shows why, no access hides the list', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = tablesOf({ onCreate: vi.fn().mockRejectedValue(new Error('A lookup table with this name already exists.')) });
    const r = render(<LookupTablesScreen live={live} />);
    await u.click(screen.getAllByRole('button', { name: 'Add table' })[0]);
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Add table' }));
    expect(await screen.findByText('Pick what the table is looked up by.')).toBeInTheDocument();
    expect(live.onCreate).not.toHaveBeenCalled();
    await u.type(screen.getByRole('textbox', { name: /^Name/ }), 'Per diem by location');
    await u.click(screen.getByRole('combobox', { name: /Looked up by/ }));
    await u.click(await screen.findByText('Location'));
    await u.type(screen.getByRole('textbox', { name: /^Value/ }), 'Per diem');
    await u.click(within(dialog).getByRole('button', { name: 'Add table' }));
    expect(await screen.findByText('A lookup table with this name already exists.')).toBeInTheDocument();
    r.unmount();
    render(<LookupTablesScreen live={tablesOf({ state: 'no-access' })} />);
    expect(screen.queryByRole('table', { name: 'Lookup tables' })).toBeNull();
  });

  it('record: dated rows with status, used by rules; a number row is checked before it is sent', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = tableOf();
    render(<LookupTableScreen lookup={live} />);
    const rows = screen.getByRole('table', { name: 'Per diem by location rows' });
    expect(within(rows).getByText('Future')).toBeInTheDocument();
    expect(within(rows).getAllByText('Current')).toHaveLength(2);
    await u.click(screen.getByRole('button', { name: 'Add row' }));
    await u.click(screen.getByRole('combobox', { name: /Location/ }));
    await u.click(await screen.findByRole('option', { name: 'Chennai' }));
    await u.type(screen.getByRole('textbox', { name: /Per diem/ }), 'lots');
    await u.type(screen.getByRole('textbox', { name: /Valid from/ }), '01/11/2026{Enter}');
    const dialog = screen.getByRole('dialog');
    await u.click(within(dialog).getByRole('button', { name: 'Preview impact' }));
    expect(await screen.findByText(/is a number, such as 2000/)).toBeInTheDocument();
    expect(live.onPreview).not.toHaveBeenCalled();
    await u.clear(screen.getByRole('textbox', { name: /Per diem/ }));
    await u.type(screen.getByRole('textbox', { name: /Per diem/ }), '1900');
    await u.click(within(dialog).getByRole('button', { name: 'Preview impact' }));
    expect(live.onPreview).toHaveBeenCalledWith({ keyId: 'loc-che', key: 'Chennai', value: '1900', validFrom: '2026-11-01' });
  });

  it('negative: missing table and load error', () => {
    const r = render(<LookupTableScreen lookup={tableOf({ state: 'not-found', data: null })} />);
    expect(screen.getByText('This lookup table does not exist.')).toBeInTheDocument();
    r.unmount();
    render(<LookupTableScreen lookup={tableOf({ state: 'error', data: null })} />);
    expect(screen.getByText("We couldn't load this lookup table.")).toBeInTheDocument();
  });
});

describe('PLT-36 Validation rules (live)', () => {
  it('lists rules with mode, status and failing records; a row opens the drawer', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = rulesOf();
    render(<ValidationRulesScreen live={live} />);
    const table = screen.getByRole('table', { name: 'Validation rules' });
    expect(within(table).getByText('Block')).toBeInTheDocument();
    expect(within(table).getByText('Draft')).toBeInTheDocument();
    await u.click(within(table).getByText('Chennai joiners from October'));
    expect(live.onOpen).toHaveBeenCalledWith('v2');
  });

  it('drawer: shows records that fail today; saves a change; switches off', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = rulesOf({ open: 'v1', record: LIVE_VALIDATION_RULE });
    render(<ValidationRuleDrawer live={live} />);
    expect(screen.getByText('Existing records that fail: 3')).toBeInTheDocument();
    expect(screen.getByText('Divya Raman')).toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: /Warn and allow/ }));
    await u.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(live.onSave).toHaveBeenCalledWith('v1', expect.objectContaining({ mode: 'warn', name: 'Per diem set for the location' }), 2));
    expect(live.onOpen).toHaveBeenCalledWith(null);
    await u.click(screen.getByRole('button', { name: 'Switch off' }));
    await waitFor(() => expect(live.onStatus).toHaveBeenCalledWith('v1', 'paused', 2));
  });

  it('the drawer fills in when the rule arrives after it opens', () => {
    const r = render(<ValidationRulesScreen live={rulesOf({ open: 'v1', record: null })} />);
    expect(screen.queryByRole('textbox', { name: /^Name/ })).toBeNull();
    r.rerender(<ValidationRulesScreen live={rulesOf({ open: 'v1', record: LIVE_VALIDATION_RULE })} />);
    expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue('Per diem set for the location');
  });

  it('negative: a new rule needs a name, a condition and a message; a refused switch-on shows why', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const live = rulesOf({ open: 'new' });
    const r = render(<ValidationRuleDrawer live={live} />);
    await u.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a name of at least 3 characters.')).toBeInTheDocument();
    expect(screen.getByText('Finish each condition.')).toBeInTheDocument();
    expect(live.onSave).not.toHaveBeenCalled();
    r.unmount();
    const off = { ...LIVE_VALIDATION_RULE, status: 'paused' };
    render(<ValidationRuleDrawer live={rulesOf({ open: 'v1', record: off, onStatus: vi.fn().mockRejectedValue(new Error('Someone changed this rule. Reload to see the latest.')) })} />);
    await u.click(screen.getByRole('button', { name: 'Switch on' }));
    expect(await screen.findByText('Someone changed this rule. Reload to see the latest.')).toBeInTheDocument();
  });
});
