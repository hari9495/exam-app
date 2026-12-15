import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../../components/notify';
import { AskYukthixOpen, Copilot, type CopilotProps } from './copilot';
import { AgentActionsLogScreen, CopilotActionWeb, CopilotActionCard } from '../platform-b/region-agent-screens';
import { COPILOT_ACTION_CHAT, COPILOT_CARDS, COPILOT_PLAN, COPILOT_PLAN_CHAT, COPILOT_CHAT, COPILOT_HELP_ONLY, COPILOT_HOWTO_CHAT, COPILOT_OFF, COPILOT_PROPOSAL, COPILOT_STATE, chatWith } from './copilot-data';
import { useState } from 'react';

const renderIt = (props: Partial<Parameters<typeof Copilot>[0]> = {}) =>
  render(
    <ToastProvider>
      <Copilot state={COPILOT_STATE} onAsk={vi.fn()} onDelete={vi.fn()} {...props} />
    </ToastProvider>,
  );

describe('Copilot (part 1)', () => {
  it('shows the answer with what it looked at, the limits and that nothing is submitted without Confirm', () => {
    renderIt();
    expect(screen.getByRole('heading', { name: 'Ask YukthiX' })).toBeTruthy();
    expect(screen.getByText(/Data used: Your leave balance · Your leave requests/)).toBeTruthy();
    expect(screen.getByText(/nothing is submitted until you press Confirm\. 29 of 30 questions left this hour, 149 of 150 today/)).toBeTruthy();
  });

  it('off: says why, and offers no input', () => {
    renderIt({ state: COPILOT_OFF });
    expect(screen.getByText('Ask YukthiX is off')).toBeTruthy();
    expect(screen.getByText(/has not switched on Ask YukthiX/)).toBeTruthy();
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
  it('the full-page design is titled Ask YukthiX (the live chat is the floating window)', () => {
    render(<CopilotActionWeb />);
    expect(screen.getByRole('heading', { name: 'Ask YukthiX' })).toBeInTheDocument();
  });

  it('item 9: the log shows pages when the server has more than one; one page shows no pager', async () => {
    const at = new Date(2026, 9, 8, 9, 30);
    const row = { id: 'r1', at, person: 'Arjun Kulkarni', feature: 'Employee copilot v1', channel: 'Web' as const, action: 'Apply leave', confirmation: 'Confirmed' as const, result: 'Done' as const, undoable: false };
    const onPage = vi.fn();
    const { unmount } = render(<AgentActionsLogScreen live rows={[row]} paging={{ page: 1, pageSize: 25, total: 60, onPage }} />);
    expect(screen.getByRole('navigation', { name: 'Pages' })).toHaveTextContent('1–25 of 60');
    await userEvent.setup().click(screen.getByRole('button', { name: /next/i }));
    expect(onPage).toHaveBeenCalledWith(2);
    unmount();
    render(<AgentActionsLogScreen live rows={[row]} paging={{ page: 1, pageSize: 25, total: 1, onPage }} />);
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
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

describe('the floating chat (founder 8 Dec 2026)', () => {
  function Chat({ state, start = false, onProposal = vi.fn(), onDelete = vi.fn().mockResolvedValue({}) }: { state: typeof COPILOT_STATE; start?: boolean; onProposal?: CopilotProps['onProposal']; onDelete?: CopilotProps['onDelete'] }) {
    const [open, setOpen] = useState(start);
    return (
      <ToastProvider>
        <Copilot state={state} onAsk={vi.fn()} onDelete={onDelete} onProposal={onProposal} window={{ open, onOpenChange: setOpen }} />
      </ToastProvider>
    );
  }

  it('the launcher opens the window; Esc minimises and keeps the conversation; close starts a new one', async () => {
    const user = userEvent.setup();
    render(<Chat state={{ ...COPILOT_STATE, conversation: chatWith(COPILOT_CARDS.leave.ask, COPILOT_CARDS.leave.card) }} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Open Ask YukthiX' }));
    const win = screen.getByRole('dialog', { name: 'Ask YukthiX' });
    expect(win).toBeInTheDocument();
    expect(screen.getByText('Apply casual leave for Divya Raghunathan')).toBeInTheDocument();
    expect(screen.getByText(/Nothing is submitted until you confirm · 29 of 30 left this hour/)).toBeInTheDocument();
    expect(within(win).getByRole('textbox')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Open Ask YukthiX' }));
    expect(screen.getByText('Apply casual leave for Divya Raghunathan')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close Ask YukthiX' }));
    await user.click(screen.getByRole('button', { name: 'Open Ask YukthiX' }));
    expect(screen.queryByText('Apply casual leave for Divya Raghunathan')).toBeNull();
  });

  it('cards in the window are the compact card with the designed rows and the three buttons', async () => {
    const onProposal = vi.fn().mockResolvedValue({ ...COPILOT_CARDS.leave.card, status: 'confirmed', message: 'Leave request sent for approval.' });
    render(<Chat start state={{ ...COPILOT_STATE, conversation: chatWith(COPILOT_CARDS.leave.ask, COPILOT_CARDS.leave.card) }} onProposal={onProposal} />);
    const card = screen.getByRole('region', { name: 'Prepared action' });
    expect(card).toHaveAttribute('data-size', 'chat');
    for (const f of ['Dates', 'Leave type', 'Balance after', 'Approver']) expect(screen.getByText(f)).toBeInTheDocument();
    expect(screen.getByText(/Data used: Your leave balance · Holiday calendar, Chennai office/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onProposal).toHaveBeenCalledWith('k1', 'confirm');
    await waitFor(() => expect(screen.getAllByText('Leave request sent for approval.').length).toBeGreaterThan(0));
  });

  it('negative: off for the company, nothing shows (no launcher); questions used up says so', async () => {
    const { unmount } = render(<Chat state={COPILOT_OFF} />);
    expect(screen.queryByRole('button', { name: 'Open Ask YukthiX' })).toBeNull();
    unmount();
    render(<Chat start state={{ ...COPILOT_STATE, remaining: { hour: 0, day: 40 } }} />);
    expect(screen.getByText('No questions left this hour')).toBeInTheDocument();
  });

  it('Delete conversation in the header menu asks first, then deletes', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue({});
    render(<Chat start state={{ ...COPILOT_STATE, conversation: COPILOT_CHAT }} onDelete={onDelete} />);
    await user.click(screen.getByRole('button', { name: 'Conversation options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete conversation' }));
    const ask = await screen.findByRole('dialog', { name: 'Delete this conversation?' });
    await user.click(within(ask).getByRole('button', { name: 'Delete conversation' }));
    await waitFor(() => expect(onDelete).toHaveBeenCalled());
  });
});

describe('one bot: how-to answers from YukthiX help (founder 8 Dec 2026)', () => {
  it('a how-to answer cites its article and takes thumbs for the help review; an answer from records takes none', async () => {
    const onFeedback = vi.fn().mockResolvedValue({});
    renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_HOWTO_CHAT }, onFeedback });
    expect(screen.getByRole('link', { name: /Fix a missed punch/ })).toHaveAttribute('href', '/yx/desk/help?article=KB-104');
    expect(screen.queryByText(/Data used: YukthiX help/)).toBeNull();
    await userEvent.setup().click(screen.getAllByRole('button', { name: 'Helpful' })[0]!);
    expect(onFeedback).toHaveBeenCalledWith('ha-answered', 'up');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Helpful' })[0]).toHaveAttribute('aria-pressed', 'true'));
  });

  it('negative: answers from the person’s records show no thumbs', () => {
    renderIt({ onFeedback: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Helpful' })).toBeNull();
  });

  it('something YukthiX does not do: Send feature request uses the question as its title, once', async () => {
    const onFeatureRequest = vi.fn().mockResolvedValue({ number: 42 });
    renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_HOWTO_CHAT }, onFeatureRequest });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send feature request' }));
    expect(onFeatureRequest).toHaveBeenCalledWith('hc1', 'Can YukthiX book meeting rooms?');
    await waitFor(() => expect(screen.getByText(/Feature request 42 sent/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Send feature request' })).toBeNull();
  });

  it('negative: a refused feature request shows its words and keeps the button', async () => {
    const onFeatureRequest = vi.fn().mockRejectedValue(new Error('You can send one feature request per conversation.'));
    renderIt({ state: { ...COPILOT_STATE, conversation: COPILOT_HOWTO_CHAT }, onFeatureRequest });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send feature request' }));
    await waitFor(() => expect(screen.getByText(/one feature request per conversation/)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Send feature request' })).toBeInTheDocument();
  });

  it('company AI off: still answers how-to questions and says it uses no company records', () => {
    renderIt({ state: COPILOT_HELP_ONLY });
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByText(/never from your company's records/)).toBeInTheDocument();
  });

  it('the Help drawer tab on desk widths: one button opens the window', async () => {
    const onOpen = vi.fn();
    render(<AskYukthixOpen onOpen={onOpen} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open Ask YukthiX' }));
    expect(onOpen).toHaveBeenCalled();
  });
});

describe('Copilot part 4: a plan of several steps (PLT-63 / PLT-64)', () => {
  const withPlan = { ...COPILOT_STATE, conversation: COPILOT_PLAN_CHAT };
  it('shows the plan with its steps, marks the step that opens its own screen, and runs nothing before Approve', async () => {
    const onPlan = vi.fn();
    renderIt({ state: withPlan, onPlan });
    const card = screen.getByRole('region', { name: 'Plan for your approval' });
    expect(within(card).getByText(/3 steps · 1 can't be undone · 1 need your separate confirmation/)).toBeTruthy();
    expect(within(card).getByText(/Always confirm: Can't be taken back here/)).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'Edit plan' })).toBeNull();
    expect(onPlan).not.toHaveBeenCalled();
  });

  it('Approve runs it and shows each result; the hand-off step opens its form; Undo reports what the module refused', async () => {
    const done = { ...COPILOT_PLAN, status: 'finished' as const, steps: [{ ...COPILOT_PLAN.steps[0], status: 'confirmed' as const, ref: 'Leave 2026-12-16 to 2026-12-17' }, { ...COPILOT_PLAN.steps[1], status: 'confirmed' as const, ref: 'Leave 2026-12-21' }, { ...COPILOT_PLAN.steps[2], status: 'edited' as const, href: '/yx/desk/help?new=1&copilot=s3' }] };
    const undone = { ...done, steps: [{ ...done.steps[0], status: 'undone' as const, reason: 'Leave request withdrawn.' }, done.steps[1], done.steps[2]], undone: 1, refused: [{ step: 2, reason: 'Only a request still waiting for approval can be withdrawn.' }] };
    const onPlan = vi.fn().mockResolvedValueOnce(done).mockResolvedValueOnce(undone);
    const onOpen = vi.fn();
    renderIt({ state: withPlan, onPlan, onOpen });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Approve plan' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Plan finished' })).toBeTruthy());
    expect(onPlan).toHaveBeenCalledWith('plan1', 'approve');
    // On the plan card (the toast says it too).
    expect(screen.getAllByText('2 of 3 steps done. 1 to confirm on its own screen.').some((n) => n.classList.contains('yxp-plan__summary'))).toBe(true);
    expect(screen.getByText('Leave 2026-12-16 to 2026-12-17')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Open the form' }));
    expect(onOpen).toHaveBeenCalledWith('/yx/desk/help?new=1&copilot=s3');
    await user.click(screen.getByRole('button', { name: 'Undo 2 steps' }));
    await waitFor(() => expect(screen.getByText(/Step 2: Only a request still waiting/)).toBeTruthy());
    expect(onPlan).toHaveBeenLastCalledWith('plan1', 'undo');
    expect(screen.getByText('Leave request withdrawn.')).toBeTruthy();
  });

  it('negative: a failed step stops the plan and says where; a refused approval keeps the plan to approve again', async () => {
    const failed = { ...COPILOT_PLAN, status: 'finished' as const, steps: [{ ...COPILOT_PLAN.steps[0], status: 'confirmed' as const }, { ...COPILOT_PLAN.steps[1], status: 'failed' as const, reason: 'These days overlap another request.' }, { ...COPILOT_PLAN.steps[2], status: 'skipped' as const }] };
    const onPlan = vi.fn().mockRejectedValueOnce(Object.assign(new Error('This plan is already being run.'), { status: 409 })).mockResolvedValueOnce(failed);
    renderIt({ state: withPlan, onPlan });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Approve plan' }));
    await waitFor(() => expect(screen.getByText('This plan is already being run.')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Approve plan' }));
    await waitFor(() => expect(screen.getAllByText('These days overlap another request.').some((n) => n.classList.contains('yxp-plan__result'))).toBe(true));
    expect(screen.getByText('Not run: step 2 failed.')).toBeTruthy();
    expect(screen.getByText(/Stopped at step 2; the rest did not run\./)).toBeTruthy();
  });

  it('cancel closes it with nothing run; an expired plan says so and offers no Approve', async () => {
    const onPlan = vi.fn().mockResolvedValue({ ...COPILOT_PLAN, status: 'cancelled', steps: COPILOT_PLAN.steps.map((s) => ({ ...s, status: 'cancelled' })) });
    renderIt({ state: withPlan, onPlan });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByText('Cancelled. Nothing was run.')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Approve plan' })).toBeNull();
  });
});
