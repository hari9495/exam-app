import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { FieldAccessScreen, floorOf, isLoosening } from './field-access';
import { FA_CELLS, FA_FIELDS, FA_HISTORY, FA_PENDING, FA_ROLES, faPreview } from './field-access-data';

// Item 106 design (answer 3038): the floor, the second person for a loosening, and the preview.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const base = { fields: FA_FIELDS, roles: FA_ROLES, cells: FA_CELLS, pending: FA_PENDING, history: FA_HISTORY, meId: 'u-lakshmi', preview: faPreview };
const show = (o: Partial<Parameters<typeof FieldAccessScreen>[0]> = {}) => render(<ToastProvider><FieldAccessScreen {...base} {...o} /></ToastProvider>);
const field = (k: string) => FA_FIELDS.find((f) => f.key === k)!;
const role = (k: string) => FA_ROLES.find((r) => r.id === k)!;

describe('field access rules', () => {
  it('the floor: Special and statutory fields stop at Masked without their own key; other fields do not', () => {
    expect(floorOf(field('aadhaar'), role('hrbp'))).toBe('masked');
    expect(floorOf(field('aadhaar'), { ...role('hrbp'), keys: ['employee.aadhaar.view'] })).toBe('edit');
    expect(floorOf(field('pan'), role('recruiter'))).toBe('masked');
    expect(floorOf(field('pan'), role('payroll'))).toBe('edit');
    expect(floorOf(field('address'), role('recruiter'))).toBe('edit');
  });

  it('a loosening is more access or the same access further; closing is not', () => {
    expect(isLoosening({ level: 'hidden', reach: 'own' }, { level: 'view', reach: 'team' })).toBe(true);
    expect(isLoosening({ level: 'view', reach: 'team' }, { level: 'view', reach: 'company' })).toBe(true);
    expect(isLoosening({ level: 'view', reach: 'own' }, { level: 'masked', reach: 'company' })).toBe(true); // review 1: fewer details, more people
    expect(isLoosening({ level: 'view', reach: 'own' }, { level: 'hidden', reach: 'company' })).toBe(false);
    expect(isLoosening({ level: 'view', reach: 'company' }, { level: 'masked', reach: 'company' })).toBe(false);
    expect(isLoosening({ level: 'view', reach: 'company' }, { level: 'view', reach: 'team' })).toBe(false);
  });
});

describe('Field access screen (design)', () => {
  it('shows each field with its class and floor, and each role as a cell that opens the change', async () => {
    show();
    const table = screen.getByRole('table', { name: 'Field access by role' });
    expect(within(table).getAllByText('Floor: Masked').length).toBeGreaterThan(0);
    await ue.click(within(table).getByRole('button', { name: 'Change Home address for Recruiter: now Hidden' }));
    expect(await screen.findByRole('dialog', { name: 'Home address for Recruiter' })).toBeInTheDocument();
  });

  it('opening more: shows who gains access, needs a reason, and goes to a second person', async () => {
    show({ changeOpen: { field: 'personalPhone', role: 'manager', to: { level: 'view', reach: 'team' } } });
    const d = await screen.findByRole('dialog');
    expect(within(d).getByText('58 people')).toBeInTheDocument();
    expect(within(d).getByText(/a second HR admin approves it before it applies/)).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect(within(d).getByText('Say why this role needs more, in a sentence or more.')).toBeInTheDocument();
    await ue.type(within(d).getByRole('textbox', { name: /Why/ }), 'Shift leads call their team.');
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect((await screen.findAllByText('Sent to a second HR admin')).length).toBeGreaterThan(0);
  });

  it('negative: the floor refuses Aadhaar past Masked and PAN for a role without the identity key', async () => {
    const { unmount } = show({ changeOpen: { field: 'aadhaar', role: 'hrbp', to: { level: 'view', reach: 'entity' }, reason: 'Verification at joining.' } });
    let d = await screen.findByRole('dialog');
    expect(within(d).getByText('View is past the floor for HR Business Partner: the most is Masked.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect(within(d).getByText(/Aadhaar is Special data: it never opens past Masked/)).toBeInTheDocument();
    expect(screen.queryByText('Sent to a second HR admin')).toBeNull();
    unmount();
    show({ changeOpen: { field: 'pan', role: 'recruiter', to: { level: 'edit', reach: 'company' }, reason: 'Offer letters need it.' } });
    d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect(within(d).getByText(/PAN is statutory identity: it never opens past Masked/)).toBeInTheDocument();
  });

  it('closing a field applies at once (Save), showing who loses access', async () => {
    show({ changeOpen: { field: 'address', role: 'payroll', to: { level: 'hidden', reach: 'own' } } });
    const d = await screen.findByRole('dialog');
    expect(within(d).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(within(d).getByText('4 people')).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect((await screen.findAllByText('Saved: access closed now')).length).toBeGreaterThan(0);
  });

  it('approvals: another admin approves or sends back; my own change has no Approve', async () => {
    const { unmount } = show({ view: 'approvals', meId: 'u-other' });
    expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(2);
    unmount();
    show({ view: 'approvals', pending: [FA_PENDING[0]!] });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.getByText('You asked for this; another HR admin decides.')).toBeInTheDocument();
  });
});

describe('Field access (live, item 106)', () => {
  const liveOf = (o: Partial<import('./field-access').LiveFieldAccess> = {}): import('./field-access').LiveFieldAccess => ({
    state: 'ready',
    onRetry: vi.fn(),
    canEdit: true,
    onPreview: vi.fn().mockResolvedValue({ gains: 0, loses: 3, names: ['Suresh Pillai'] }),
    onAsk: vi.fn().mockResolvedValue({ status: 'applied' }),
    onApprove: vi.fn().mockResolvedValue(undefined),
    onSendBack: vi.fn().mockResolvedValue(undefined),
    ...o,
  });
  const showLive = (live: import('./field-access').LiveFieldAccess, o: Partial<Parameters<typeof FieldAccessScreen>[0]> = {}) =>
    render(<ToastProvider><FieldAccessScreen {...base} cells={{}} preview={undefined} live={live} {...o} /></ToastProvider>);

  it('a role with no cap shows No limit; closing sends the change and says it applied; the preview comes from the API', async () => {
    const live = liveOf();
    showLive(live);
    const table = screen.getByRole('table', { name: 'Field access by role' });
    expect(within(table).getAllByText('No limit').length).toBeGreaterThan(0);
    await ue.click(within(table).getByRole('button', { name: 'Change Home address for Recruiter: now No limit' }));
    const d = await screen.findByRole('dialog', { name: 'Home address for Recruiter' });
    await ue.click(within(d).getByRole('radio', { name: 'Hidden' }));
    expect(await within(d).findByText('3 people')).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect(live.onAsk).toHaveBeenCalledWith('address', 'recruiter', { level: 'hidden', reach: 'company' }, '');
    expect((await screen.findAllByText('Saved: access closed now')).length).toBeGreaterThan(0);
  });

  it('a refused change keeps the drawer with the reason; the floor stops Aadhaar before anything is sent', async () => {
    const live = liveOf({ onAsk: vi.fn().mockRejectedValue(new Error('A change to this field for this role is already waiting for a second person.')) });
    const { unmount } = showLive(live, { cells: { personalPhone: { manager: { level: 'view', reach: 'team' } } } });
    await ue.click(screen.getByRole('button', { name: 'Change Personal phone for Manager: now View · Their team' }));
    let d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('radio', { name: 'Hidden' }));
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect(await within(d).findByText(/already waiting for a second person/)).toBeInTheDocument();
    unmount();
    const l2 = liveOf();
    showLive(l2, { changeOpen: { field: 'aadhaar', role: 'hrbp', to: { level: 'view', reach: 'entity' }, reason: 'Verification at joining.' } });
    d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Save' })); // no cap yet, so a View cap would narrow: still past the floor
    expect(within(d).getByText(/Aadhaar is Special data: it never opens past Masked/)).toBeInTheDocument();
    expect(l2.onAsk).not.toHaveBeenCalled();
  });

  it('approvals call the API; while acting for someone there is no Save and no Approve; no access', async () => {
    const live = liveOf();
    const { unmount } = showLive(live, { view: 'approvals', meId: 'u-other' });
    await ue.click(screen.getAllByRole('button', { name: 'Approve' })[0]!);
    expect(live.onApprove).toHaveBeenCalledWith('ch1');
    unmount();
    const u2 = showLive(liveOf({ canEdit: false }), { view: 'approvals', meId: 'u-other' });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    u2.unmount();
    const u3 = showLive(liveOf({ canEdit: false }), { changeOpen: { field: 'address', role: 'recruiter' } });
    const d = await screen.findByRole('dialog');
    expect(within(d).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(d).getByText('Not while acting for someone else.')).toBeInTheDocument();
    u3.unmount();
    showLive(liveOf({ state: 'no-access' }));
    expect(screen.getByText(/You don't have access to Field access/)).toBeInTheDocument();
  });

  it('review 7: a role that holds no key for the field says so instead of counting people', async () => {
    const live = liveOf({ onPreview: vi.fn().mockResolvedValue({ gains: 0, loses: 0, names: [], note: 'Recruiter holds no key that shows Home address, so a limit here changes nothing for its people.' }) });
    showLive(live, { changeOpen: { field: 'address', role: 'recruiter', to: { level: 'hidden', reach: 'company' } } });
    const d = await screen.findByRole('dialog', { name: 'Home address for Recruiter' });
    expect(await within(d).findByText(/holds no key that shows Home address/)).toBeInTheDocument();
    expect(within(d).queryByText('Before you save: who this changes')).toBeNull();
  });

  it('No limit is never past the floor: a closed Aadhaar cap can be opened back to the keys alone', async () => {
    const live = liveOf({ onAsk: vi.fn().mockResolvedValue({ status: 'pending' }) });
    showLive(live, { cells: { aadhaar: { hrbp: { level: 'hidden', reach: 'own' } } }, changeOpen: { field: 'aadhaar', role: 'hrbp', to: { level: 'edit', reach: 'company' }, reason: 'Back to what their keys open.' } });
    const d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Send for approval' }));
    expect(live.onAsk).toHaveBeenCalledWith('aadhaar', 'hrbp', { level: 'edit', reach: 'company' }, 'Back to what their keys open.');
  });

  it('custom fields (3061) sit in the matrix with their class; a Confidential one takes the floor before anything is sent', async () => {
    const id = 'custom:0f8fad5b-d9cb-469f-a165-70867728950e';
    const fields = [...base.fields, { key: id, label: 'Blood group', group: 'Additional details', cls: 'confidential' as const, statutory: true, floorKey: 'employee.identity.view', custom: true }];
    const live = liveOf();
    showLive(live, { fields, changeOpen: { field: id, role: 'recruiter', to: { level: 'view', reach: 'company' } } });
    const d = await screen.findByRole('dialog', { name: 'Blood group for Recruiter' });
    expect(within(d).getByText('A Confidential company field never opens past Masked without the identity key.')).toBeInTheDocument();
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect(within(d).getByText(/Blood group is a Confidential company field: it never opens past Masked/)).toBeInTheDocument();
    expect(live.onAsk).not.toHaveBeenCalled();
    await ue.click(within(d).getByRole('radio', { name: 'Hidden' }));
    await ue.click(within(d).getByRole('button', { name: 'Save' }));
    expect(live.onAsk).toHaveBeenCalledWith(id, 'recruiter', { level: 'hidden', reach: 'company' }, '');
  });

  it('answer 3066: with many roles a picker above the matrix chooses the columns; none hide behind "Columns (n hidden)"', async () => {
    const roles = [...base.roles, ...['A', 'B', 'C'].map((x) => ({ id: `extra${x}`, name: `Extra role ${x}`, keys: [], people: 1 }))];
    showLive(liveOf(), { roles });
    const table = screen.getByRole('table', { name: 'Field access by role' });
    expect(within(table).queryByRole('columnheader', { name: 'Extra role A' })).toBeNull();
    expect(screen.getByText('5 of 8 roles shown')).toBeInTheDocument();
    expect(screen.queryByText(/hidden\)/)).toBeNull();
    await ue.click(screen.getByRole('combobox', { name: 'Roles shown' }));
    await ue.click(await screen.findByRole('option', { name: 'Extra role A' }));
    expect(await within(screen.getByRole('table', { name: 'Field access by role' })).findByRole('columnheader', { name: /Extra role A/ })).toBeInTheDocument();
    expect(screen.getByText('6 of 8 roles shown')).toBeInTheDocument();
  });
});

