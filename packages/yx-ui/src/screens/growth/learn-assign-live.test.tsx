import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { EnrolmentSheet, type Course } from './learn-me';

// Answers 3324 (1) and 3310 (13): a manager (or L&D) assigns a self-paced course to named people with a day to
// complete it by. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const wrap = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);
const course: Course = { id: 'c1', title: 'Fire drill', type: 'Self-paced', source: 'Kaveri Foods', duration: '15 min', skills: [], cost: 0, certificate: true };
const PEOPLE = [{ value: 'e1', label: 'Divya Menon, Analyst' }, { value: 'e2', label: 'Kiran Shah, Analyst' }];
const TODAY = new Date(2026, 11, 16);

describe('LRN-06 assign a course (live)', () => {
  it('sends the people and the complete-by day', async () => {
    const onAssign = vi.fn(async () => {});
    const onClose = vi.fn();
    wrap(<EnrolmentSheet live={{ mode: 'assign', course, people: PEOPLE, today: TODAY, onClose, onAssign }} />);
    const sheet = screen.getByRole('dialog', { name: 'Assign Fire drill' });
    await ue.click(within(sheet).getByRole('combobox', { name: /People/ }));
    await ue.click(await screen.findByRole('option', { name: 'Divya Menon, Analyst' }));
    const date = within(sheet).getByRole('textbox', { name: /Complete by/ });
    await ue.type(date, '30 Dec 2026');
    fireEvent.blur(date);
    expect(within(sheet).getByText(/usual reminders before the date and when it is overdue/)).toBeInTheDocument();
    await ue.click(within(sheet).getByRole('button', { name: 'Assign to 1 person' }));
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith(['e1'], '2026-12-30'));
    expect(onClose).toHaveBeenCalled();
  });

  it('negative: nothing chosen says what is missing and sends nothing; the button is never greyed out', async () => {
    const onAssign = vi.fn(async () => {});
    wrap(<EnrolmentSheet live={{ mode: 'assign', course, people: PEOPLE, today: TODAY, onClose: () => {}, onAssign }} />);
    const sheet = screen.getByRole('dialog', { name: 'Assign Fire drill' });
    const send = within(sheet).getByRole('button', { name: 'Assign to 0 people' });
    expect(send).toBeEnabled();
    await ue.click(send);
    expect(within(sheet).getByText('Choose who to assign it to.')).toBeInTheDocument();
    expect(within(sheet).getByText('Choose the day to complete it by.')).toBeInTheDocument();
    expect(onAssign).not.toHaveBeenCalled();
  });

  it('negative: a refused assignment keeps the sheet open', async () => {
    const onClose = vi.fn();
    const onAssign = vi.fn(async () => Promise.reject(new Error('You can assign courses only to people in your team.')));
    wrap(<EnrolmentSheet live={{ mode: 'assign', course, people: PEOPLE, today: TODAY, onClose, onAssign }} />);
    const sheet = screen.getByRole('dialog', { name: 'Assign Fire drill' });
    await ue.click(within(sheet).getByRole('combobox', { name: /People/ }));
    await ue.click(await screen.findByRole('option', { name: 'Kiran Shah, Analyst' }));
    const date = within(sheet).getByRole('textbox', { name: /Complete by/ });
    await ue.type(date, '30 Dec 2026');
    fireEvent.blur(date);
    await ue.click(within(sheet).getByRole('button', { name: 'Assign to 1 person' }));
    await waitFor(() => expect(onAssign).toHaveBeenCalled());
    expect(onClose).not.toHaveBeenCalled();
  });
});
