import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../../components/notify';
import { Copilot } from './copilot';
import { AgentActionsLogScreen, CopilotActionWeb, CopilotActionCard } from '../platform-b/region-agent-screens';
import { COPILOT_ACTION_CHAT, COPILOT_CHAT, COPILOT_OFF, COPILOT_PROPOSAL, COPILOT_STATE } from './copilot-data';

const renderIt = (props: Partial<Parameters<typeof Copilot>[0]> = {}) =>
  render(
    <ToastProvider>
      <Copilot state={COPILOT_STATE} onAsk={vi.fn()} onDelete={vi.fn()} {...props} />
    </ToastProvider>,
  );

describe('Copilot (part 1)', () => {
  it('shows the answer with what it looked at, the limits and that nothing is submitted without Confirm', () => {
    renderIt();
    expect(screen.getByRole('heading', { name: 'Copilot' })).toBeTruthy();
    expect(screen.getByText(/Data used: Your leave balance · Your leave requests/)).toBeTruthy();
    expect(screen.getByText(/nothing is submitted until you press Confirm\. 29 of 30 questions left this hour, 149 of 150 today/)).toBeTruthy();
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

  it("part 2: a prepared action is a card; Confirm runs it once and shows the app's words; nothing runs without the click", async () => {
    const onProposal = vi.fn().mockResolvedValue({ ...COPILOT_PROPOSAL, status: 'confirmed', ref: 'Leave 2026-10-08 to 2026-10-09', message: 'Leave request sent for approval.' });
    renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_ACTION_CHAT }, onProposal });
    expect(screen.getByRole('heading', { name: 'Check and confirm' })).toBeTruthy();
    expect(screen.getByText('2026-10-08 to 2026-10-09 (2 days)')).toBeTruthy();
    expect(screen.getByText(/Nothing is submitted until you confirm\. Confirm by/)).toBeTruthy();
    expect(onProposal).not.toHaveBeenCalled();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Submitted' })).toBeTruthy());
    expect(onProposal).toHaveBeenCalledTimes(1);
    expect(onProposal).toHaveBeenCalledWith('p1', 'confirm');
    expect(screen.getAllByText('Leave request sent for approval.').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });

  it("part 2: a refusal at Confirm shows the app's reason; Edit opens the app form; an expired card has no buttons", async () => {
    const onOpen = vi.fn();
    const onProposal = vi.fn().mockResolvedValueOnce({ ...COPILOT_PROPOSAL, status: 'failed', reason: 'Not enough casual leave left.' });
    renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_ACTION_CHAT }, onProposal, onOpen });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getByText('Not enough casual leave left.')).toBeTruthy());
    expect(screen.getByRole('heading', { name: 'Not done' })).toBeTruthy();
    // Edit on another card opens the app's own form.
    const two = { ...COPILOT_ACTION_CHAT, messages: [COPILOT_ACTION_CHAT.messages[0], { ...COPILOT_ACTION_CHAT.messages[1], proposals: [{ ...COPILOT_PROPOSAL, id: 'p2' }, { ...COPILOT_PROPOSAL, id: 'p3', status: 'expired' as const }] }] };
    onProposal.mockResolvedValueOnce({ ...COPILOT_PROPOSAL, id: 'p2', status: 'edited', href: '/yx/time/leave?apply=1' });
    renderIt({ state: { ...COPILOT_STATE, conversation: two }, onProposal, onOpen });
    expect(screen.getByText(/This expired before it was confirmed/)).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Edit' }).at(-1)!);
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('/yx/time/leave?apply=1'));
    expect(onProposal).toHaveBeenLastCalledWith('p2', 'edit');
  });

  it('walk: Confirm refused as expired (410) turns the card to expired; another refusal (409) keeps its buttons', async () => {
    const gone = Object.assign(new Error('This prepared action expired after 15 minutes.'), { status: 410 });
    const onProposal = vi.fn().mockRejectedValueOnce(gone);
    const { unmount } = renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_ACTION_CHAT }, onProposal });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getByText(/This expired before it was confirmed/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    unmount();
    onProposal.mockRejectedValueOnce(Object.assign(new Error('This prepared action is already being confirmed.'), { status: 409 }));
    renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_ACTION_CHAT }, onProposal });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.getByText(/already being confirmed/)).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy();
  });
});

describe('Copilot part 2: the full page (PLT-47 web) and the card', () => {
  it('the page shows the live copilot in the designed chat frame; without it, the design sample', () => {
    const { unmount } = render(<CopilotActionWeb live={<p>live chat here</p>} />);
    expect(screen.getByRole('heading', { name: 'Copilot' })).toBeInTheDocument();
    expect(screen.getByText('live chat here')).toBeInTheDocument();
    expect(screen.queryByText('Apply 2 days casual leave on 8 and 9 Oct')).toBeNull();
    unmount();
    render(<CopilotActionWeb />);
    expect(screen.getByRole('heading', { name: 'Ask YukthiX' })).toBeInTheDocument();
  });

  it('walk: the live page bounds the chat so its log scrolls, not the page; the design sample does not', () => {
    const { container, unmount } = render(<CopilotActionWeb live={<p>live chat here</p>} />);
    expect(container.querySelector('.yxp-chat--live')).not.toBeNull();
    unmount();
    expect(render(<CopilotActionWeb />).container.querySelector('.yxp-chat--live')).toBeNull();
  });

  it('walk: the agent actions log says who can give access when refused (403), not "could not load"', () => {
    const { unmount } = render(<AgentActionsLogScreen live persona="Aud" rows={[]} state="no-access" />);
    expect(screen.getByText(/whole company's audit log/)).toBeInTheDocument();
    expect(screen.queryByText("We couldn't load agent actions.")).toBeNull();
    expect(screen.queryByText(/Auditor view/)).toBeNull();
    unmount();
    render(<AgentActionsLogScreen live rows={[]} state="error" />);
    expect(screen.getByText("We couldn't load agent actions.")).toBeInTheDocument();
    expect(screen.queryByText(/whole company's audit log/)).toBeNull();
  });

  it('review 8: two lines with the same field name both show (no duplicate keys)', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<CopilotActionCard action={{ title: 'Apply Casual leave', changes: [{ field: 'Note', value: 'First' }, { field: 'Note', value: 'Second' }], dataUsed: [] }} live={{ status: 'proposed', onConfirm: vi.fn(), onCancel: vi.fn(), onEdit: vi.fn() }} />);
    expect(screen.getByText('First')).toBeInTheDocument();
    expect(screen.getByText('Second')).toBeInTheDocument();
    expect(err.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false);
    err.mockRestore();
  });
});
