import type { CopilotConversationView, CopilotState } from './copilot';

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
