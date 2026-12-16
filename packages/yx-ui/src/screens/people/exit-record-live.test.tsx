import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DisputeResignationDialog } from './exits';
import { RecordResignationDialog } from './live/exits';

// Answer 3308 (6): HR records a resignation received by email or on paper; the employee can dispute it.
describe('Record a resignation (3308 (6))', () => {
  it('negative: nothing filled in says what is missing and records nothing', async () => {
    const onRecord = vi.fn(async () => undefined);
    render(<RecordResignationDialog people={[{ value: 'e1', label: 'Sita Rao' }]} reasons={['Own venture']} today="2026-12-16" onClose={() => undefined} onRecord={onRecord} />);
    fireEvent.click(screen.getByRole('button', { name: 'Record resignation' }));
    expect(await screen.findByText('Choose the person.')).toBeTruthy();
    expect(screen.getByText('Attach the email or letter.')).toBeTruthy();
    expect(screen.getByText('Write what they said, at least 3 characters.')).toBeTruthy();
    expect(onRecord).not.toHaveBeenCalled();
  });
});

describe('Dispute a recorded resignation (3308 (6))', () => {
  it('negative: needs a reason; positive: sends it', async () => {
    const onDispute = vi.fn(async (_r: string) => undefined);
    render(<DisputeResignationDialog via="email" onClose={() => undefined} onDispute={onDispute} />);
    expect(screen.getByText(/recorded it from the email/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dispute resignation' }));
    expect(await screen.findByText('Say what is wrong, at least 3 characters.')).toBeTruthy();
    expect(onDispute).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/What is wrong/), { target: { value: 'I never sent it.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dispute resignation' }));
    await waitFor(() => expect(onDispute).toHaveBeenCalledWith('I never sent it.'));
  });
});
