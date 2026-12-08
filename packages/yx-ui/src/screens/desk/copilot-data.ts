import type { CopilotConversationView, CopilotProposalView, CopilotState } from './copilot';

// Samples for the Copilot stories and tests (copilot part 1).
export const COPILOT_CHAT: CopilotConversationView = {
  id: 'cc1',
  turns: 1,
  messages: [
    { id: 'u1', role: 'user', text: 'How much casual leave do I have left?', outcome: null, dataUsed: [] },
    { id: 'a1', role: 'assistant', text: 'You have 6 days of casual leave left this year, and 1 day is waiting for approval.', outcome: 'answered', dataUsed: ['Your leave balance', 'Your leave requests'] },
  ],
};

export const COPILOT_STATE: CopilotState = {
  on: true,
  reason: null,
  provider: { host: 'api.anthropic.com', region: 'US' },
  keepDays: 30,
  limits: { hour: 30, day: 150 },
  remaining: { hour: 29, day: 149 },
  conversation: COPILOT_CHAT,
};

export const COPILOT_OFF: CopilotState = { ...COPILOT_STATE, on: false, reason: 'Your company has not switched the copilot on. A System Admin can, in Settings › AI.', provider: null, conversation: null };

// Copilot part 2: an answer with a prepared action (PLT-47 web "Check and confirm").
export const COPILOT_PROPOSAL: CopilotProposalView = {
  id: 'p1',
  tool: 'leave.apply',
  title: 'Apply Casual leave',
  changes: [
    { field: 'Dates', value: '2026-10-08 to 2026-10-09 (2 days)' },
    { field: 'Leave type', value: 'Casual leave' },
    { field: 'Balance after', value: '4 days', masked: true },
    { field: 'Reason', value: 'Family function' },
  ],
  dataUsed: ['Your leave balance', 'Leave policy'],
  status: 'proposed',
  expiresAt: '2026-10-01T10:15:00Z',
  ref: null,
  reason: null,
};

export const COPILOT_ACTION_CHAT: CopilotConversationView = {
  id: 'cc2',
  turns: 1,
  messages: [
    { id: 'u2', role: 'user', text: 'Apply 2 days casual leave on 8 and 9 Oct for a family function', outcome: null, dataUsed: [], proposals: [] },
    { id: 'a2', role: 'assistant', text: 'I have prepared it; check it and press Confirm.', outcome: 'answered', dataUsed: [], proposals: [COPILOT_PROPOSAL] },
  ],
};

// The floating chat (founder 8 Dec 2026): one prepared card of each kind, as the server writes them.
const card = (id: string, tool: string, title: string, changes: CopilotProposalView['changes'], dataUsed: string[]): CopilotProposalView => ({ id, tool, title, changes, dataUsed, status: 'proposed', expiresAt: '2026-10-01T10:15:00Z', ref: null, reason: null });
export const COPILOT_CARDS: Record<'leave' | 'withdraw' | 'fix' | 'raise' | 'claim', { ask: string; card: CopilotProposalView }> = {
  leave: {
    ask: 'Apply 2 days casual leave on 8 and 9 Oct',
    card: card('k1', 'leave.apply', 'Apply casual leave for Divya Raghunathan', [
      { field: 'Dates', value: 'Thu 8 Oct 2026 – Fri 9 Oct 2026 (2 days)' },
      { field: 'Leave type', value: 'Casual leave' },
      { field: 'Balance after', value: '6 of 14 days', masked: true },
      { field: 'Approver', value: 'Karthik Subramanian' },
    ], ['Your leave balance', 'Holiday calendar, Chennai office', 'Leave policy']),
  },
  withdraw: {
    ask: 'Withdraw my leave on 8 Oct',
    card: card('k2', 'leave.withdraw', 'Withdraw a leave request', [
      { field: 'Leave type', value: 'Casual leave' },
      { field: 'Dates', value: 'Thu 8 Oct 2026 – Fri 9 Oct 2026 (2 days)' },
      { field: 'Now', value: 'Waiting for approval' },
    ], ['Your leave requests']),
  },
  fix: {
    ask: 'I forgot to punch in on Monday, I came at 9:30',
    card: card('k3', 'attendance.regularise', 'Fix attendance on Mon 5 Oct 2026', [
      { field: 'What went wrong', value: 'Missed punch in' },
      { field: 'In', value: '09:30' },
      { field: 'Reason', value: 'Forgot to punch in at the gate' },
      { field: 'Fixes this month', value: '1 of 4 used' },
    ], ['Your attendance']),
  },
  raise: {
    ask: 'Raise a request to facilities, my chair is broken',
    card: card('k4', 'request.raise', 'Raise a request to Facilities help desk', [
      { field: 'Desk', value: 'Facilities help desk' },
      { field: 'Subject', value: 'Chair is broken' },
      { field: 'Description', value: 'The chair at my desk on floor 2 is broken and wobbles when I lean back.' },
    ], ['Help desks you can raise to']),
  },
  claim: {
    ask: 'Start a claim for my client visit to Hosur',
    card: card('k5', 'expense.draft_claim', 'Save a draft expense claim', [
      { field: 'Title', value: 'Client visit to Hosur' },
      { field: 'Then', value: 'You add bills and submit it in Expenses. Nothing is sent for approval now.' },
    ], []),
  },
};

/** A conversation whose last answer prepared `p`. */
export const chatWith = (ask: string, p: CopilotProposalView): CopilotConversationView => ({
  id: `cc-${p.id}`,
  turns: 1,
  messages: [
    { id: `u-${p.id}`, role: 'user', text: ask, outcome: null, dataUsed: [], proposals: [] },
    { id: `a-${p.id}`, role: 'assistant', text: 'I have prepared it. Check it and press Confirm.', outcome: 'answered', dataUsed: [], proposals: [p] },
  ],
});
