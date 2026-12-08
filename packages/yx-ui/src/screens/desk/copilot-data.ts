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
