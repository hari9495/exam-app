import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
