import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../../components/notify';
import { Copilot } from './copilot';
import { COPILOT_CHAT, COPILOT_OFF, COPILOT_STATE } from './copilot-data';

const renderIt = (props: Partial<Parameters<typeof Copilot>[0]> = {}) =>
  render(
    <ToastProvider>
      <Copilot state={COPILOT_STATE} onAsk={vi.fn()} onDelete={vi.fn()} {...props} />
    </ToastProvider>,
  );

describe('Copilot (part 1)', () => {
  it('shows the answer with what it looked at, the limits and that it never changes anything', () => {
    renderIt();
    expect(screen.getByRole('heading', { name: 'Copilot' })).toBeTruthy();
    expect(screen.getByText(/Data used: Your leave balance · Your leave requests/)).toBeTruthy();
    expect(screen.getByText(/never change anything\. 29 of 30 questions left this hour, 149 of 150 today/)).toBeTruthy();
  });

  it('off: says why, and offers no input', () => {
    renderIt({ state: COPILOT_OFF });
    expect(screen.getByText('The copilot is off')).toBeTruthy();
    expect(screen.getByText(/has not switched the copilot on/)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('asks in the same conversation; credits used up shows the no-allowance message, another refusal its words', async () => {
    const onAsk = vi.fn().mockResolvedValueOnce({ remaining: { hour: 28, day: 148 }, conversation: { ...COPILOT_CHAT, messages: [...COPILOT_CHAT.messages, { id: 'u2', role: 'user', text: 'And sick leave?', outcome: null, dataUsed: [] }, { id: 'a2', role: 'assistant', text: 'You have 8 days of sick leave.', outcome: 'answered', dataUsed: ['Your leave balance'] }] } });
    renderIt({ onAsk });
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox'), 'And sick leave?{Enter}');
    await waitFor(() => expect(screen.getByText('You have 8 days of sick leave.')).toBeTruthy());
    expect(onAsk).toHaveBeenCalledWith('And sick leave?', 'cc1');
    expect(screen.getByText(/28 of 30 questions left this hour/)).toBeTruthy();
    onAsk.mockRejectedValueOnce(Object.assign(new Error('Plan limit reached'), { status: 402 }));
    await user.type(screen.getByRole('textbox'), 'More?{Enter}');
    await waitFor(() => expect(screen.getByText('No AI allowance left this month')).toBeTruthy());
    onAsk.mockRejectedValueOnce(Object.assign(new Error('You have asked 30 questions this hour. Ask again in a while.'), { status: 429 }));
    await user.type(screen.getByRole('textbox'), 'Again?{Enter}');
    await waitFor(() => expect(screen.getByText(/30 questions this hour/)).toBeTruthy());
  });

  it('deletes the conversation only after the confirm', async () => {
    const onDelete = vi.fn().mockResolvedValue({ deleted: true });
    renderIt({ onDelete });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Delete conversation' }));
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole('button', { name: 'Delete conversation' }).at(-1)!);
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith('cc1'));
    await waitFor(() => expect(screen.queryByText(/Data used/)).toBeNull());
  });
});
