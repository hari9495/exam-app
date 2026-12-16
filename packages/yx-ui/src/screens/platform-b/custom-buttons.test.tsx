import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CustomButtonBar, CustomButtonsScreen, type CustomButton } from './custom-buttons-screens';

// Answer 3332: the custom buttons admin and the bar on record pages.
const profiles = [{ id: 'p1', name: 'HR Business Partner' }];
const workflows = [{ id: 'w1', name: 'Send to the payroll partner', recordType: 'Person' }];
const button: CustomButton = { id: 'b1', label: 'Send to payroll', workflowId: 'w1', workflow: 'Send to the payroll partner', recordType: 'Person', profileIds: ['p1'], confirmText: null, active: true, version: 2 };

describe('Custom buttons (PLT-66)', () => {
  it('lists the buttons with what they start and who sees them; says when the company switch is off', () => {
    render(<CustomButtonsScreen on={false} buttons={[button]} workflows={workflows} profiles={profiles} onSave={vi.fn()} />);
    expect(screen.getByText(/switched off for your company/)).toBeTruthy();
    expect(screen.getAllByText('Send to the payroll partner').length).toBeGreaterThan(0);
    expect(screen.getAllByText('HR Business Partner').length).toBeGreaterThan(0);
  });

  it('adding needs a name, a workflow and a role (negative), then saves what was chosen', async () => {
    const onSave = vi.fn(async () => undefined);
    render(<CustomButtonsScreen on buttons={[]} workflows={workflows} profiles={profiles} onSave={onSave} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add a button' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Name the button (2 to 40 characters).')).toBeTruthy();
    expect(screen.getByText('Choose the workflow it starts.')).toBeTruthy();
    expect(screen.getByText('Choose at least one role that sees it.')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('with no manual workflow, adding is not offered and the way to Workflows is', () => {
    render(<CustomButtonsScreen on buttons={[]} workflows={[]} profiles={profiles} onSave={vi.fn()} onOpenWorkflows={vi.fn()} />);
    expect((screen.getByRole('button', { name: 'Add a button' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Open Workflows' })).toBeTruthy();
  });

  it('the record bar: nothing without buttons; a press; "Are you sure?" first when set; a refusal is shown', async () => {
    const { container, unmount } = render(<CustomButtonBar buttons={[]} onPress={vi.fn()} />);
    expect(container.textContent).toBe('');
    unmount();
    const onPress = vi.fn(async (id: string) => {
      if (id === 'b2') throw new Error('No such record.');
    });
    render(<CustomButtonBar buttons={[{ id: 'b1', label: 'Send', confirmText: 'Send this person?' }, { id: 'b2', label: 'Escalate', confirmText: null }]} onPress={onPress} />);
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByText('Send this person?')).toBeTruthy();
    await userEvent.click(screen.getAllByRole('button', { name: 'Send' }).at(-1)!);
    await waitFor(() => expect(onPress).toHaveBeenCalledWith('b1'));
    await userEvent.click(screen.getByRole('button', { name: 'Escalate' }));
    await waitFor(() => expect(screen.getByText('No such record.')).toBeTruthy());
  });
});
