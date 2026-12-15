import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { BudgetsScreen, budgetModeText } from './expenses-budgets';
import { BUDGETS, budgetsLive } from './expenses-budgets-samples';

// Answer 3313 (1) budgets (EXP-11), positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (live = budgetsLive()) => render(<ToastProvider><BudgetsScreen live={live} /></ToastProvider>);

describe('EXP-11 budgets', () => {
  it('says how claims are checked: off, warn, block', () => {
    expect(budgetModeText({ mode: 'off', warnPct: 80 })).toMatch(/^Budget checks are off/);
    expect(budgetModeText({ mode: 'warn', warnPct: 80 })).toMatch(/80 % or over it; claims are never stopped/);
    expect(budgetModeText({ mode: 'block', warnPct: 90 })).toMatch(/90 %; a claim over the budget can't be sent/);
  });

  it('finance sees budget against actual, the over-budget amount, and can set and change', () => {
    show();
    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Meals used' })).toBeInTheDocument();
    expect(screen.getByText(/4,000\.00 over/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set a budget' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Change' }).length).toBeGreaterThan(0);
  });

  it('a manager reads only: no set, no change', () => {
    show(budgetsLive({ list: { ...BUDGETS, canEdit: false, options: null } }));
    expect(screen.queryByRole('button', { name: 'Set a budget' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
  });

  it('setting a budget: what it is for and the amount are asked for; nothing is sent until they are', async () => {
    const onCreate = vi.fn(async () => ({}));
    show(budgetsLive({ onCreate }));
    await ue.click(screen.getByRole('button', { name: 'Set a budget' }));
    const sheet = screen.getByRole('dialog');
    await ue.click(within(sheet).getByRole('button', { name: 'Set the budget' }));
    expect(within(sheet).getByText('Choose what the budget is for.')).toBeInTheDocument();
    expect(within(sheet).getByText('Enter a budget above zero.')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('a refused change shows the reason inline; a good one is saved with the version', async () => {
    const onChange = vi.fn().mockRejectedValueOnce(new Error('Someone changed this budget a moment ago. Reload and try again.')).mockResolvedValue({});
    show(budgetsLive({ onChange }));
    await ue.click(screen.getAllByRole('button', { name: 'Change' })[0]!);
    const sheet = screen.getByRole('dialog');
    const box = within(sheet).getByRole('textbox', { name: /Budget/ });
    await ue.clear(box);
    await ue.type(box, '250000');
    await ue.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await within(sheet).findByText(/Someone changed this budget/)).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('g1', '250000', 1));
  });

  it('ending a budget sends end', async () => {
    const onChange = vi.fn(async () => ({}));
    show(budgetsLive({ onChange }));
    await ue.click(screen.getAllByRole('button', { name: 'Change' })[1]!);
    await ue.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End this budget' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('g2', '50000.00', 2, true));
  });
});
