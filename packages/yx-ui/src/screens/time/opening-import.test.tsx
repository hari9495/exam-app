import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { OpeningBalanceImportDialog, type OpeningImportResult } from './opening-import';

// Answer 3234: opening balances from a CSV or Excel file. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const row = { line: 2, employeeCode: 'KF-3', name: 'Arjun Rao', type: 'Earned leave', days: 12.5, asOf: '2026-12-01' };
const bad: OpeningImportResult = { committed: false, rows: [row], problems: [{ line: 3, employeeCode: 'KF-9', problems: ['No employee with the code KF-9 in your scope.'] }] };
const good: OpeningImportResult = { committed: false, rows: [row], problems: [] };
const file = () => new File(['employee_code,leave_type,days\nKF-3,EL,12.5'], 'opening.csv', { type: 'text/csv' });
const show = (onCheck: (f: File, commit: boolean) => Promise<OpeningImportResult>, onOpenChange = vi.fn()) =>
  render(<ToastProvider><OpeningBalanceImportDialog open onOpenChange={onOpenChange} onCheck={onCheck} /></ToastProvider>);
const input = () => document.querySelector('input[type="file"]') as HTMLInputElement;

describe('Import opening balances (answer 3234)', () => {
  it('checks the file, lists the balances, imports them all and says so', async () => {
    const onCheck = vi.fn().mockResolvedValueOnce(good).mockResolvedValueOnce({ ...good, committed: true });
    const onOpenChange = vi.fn();
    show(onCheck, onOpenChange);
    await ue.upload(input(), file());
    const go = await screen.findByRole('button', { name: 'Import 1 balance' });
    expect(within(screen.getByRole('dialog')).getByText('Arjun Rao (KF-3)')).toBeInTheDocument();
    await ue.click(go);
    expect(onCheck).toHaveBeenLastCalledWith(expect.any(File), true);
    expect((await screen.findAllByText('1 opening balance added')).length).toBeGreaterThan(0);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('negative: Import without a file, or with refused rows, says what to fix and adds nothing', async () => {
    const onCheck = vi.fn().mockResolvedValue(bad);
    show(onCheck);
    await ue.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByText('Choose the file first.')).toBeInTheDocument();
    await ue.upload(input(), file());
    expect(await screen.findByText('No employee with the code KF-9 in your scope.')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Import' }));
    expect(screen.getByText('Fix the rows with problems in your file and choose it again.')).toBeInTheDocument();
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(onCheck).toHaveBeenCalledWith(expect.any(File), false);
  });
});
