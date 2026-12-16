// Answer 3319 (3) and (4): sample ideas, sessions and questions for the stories and tests.
import type { LiveAsk, LiveIdeas, LiveQaSessionBoard, LiveQaSessions } from './engage-asks-live';

export const IDEAS: LiveAsk[] = [
  { id: 'i1', title: 'Water cooler on floor 2', body: 'The walk to floor 1 takes ten minutes at lunch.', author: 'Selvi R.', mine: false, at: '2026-10-02T05:00:00Z', votes: 14, voted: true, status: 'planned', reply: { text: 'Ordered; it arrives next month.', by: 'Kavya HR', at: '2026-10-05T05:00:00Z' }, state: 'published' },
  { id: 'i2', title: 'A quiet room for calls', body: 'Open floors are loud for customer calls.', author: null, mine: false, at: '2026-10-04T05:00:00Z', votes: 9, voted: false, status: 'new', reply: null, state: 'published' },
  { id: 'i3', title: 'Bring back Friday games', body: 'Carrom and chess after 5 pm.', author: 'Me', mine: true, at: '2026-10-06T05:00:00Z', votes: 3, voted: false, status: 'not_now', reply: { text: 'Not this quarter: the hall is being repainted.', by: 'Kavya HR', at: '2026-10-07T05:00:00Z' }, state: 'published' },
];
export const liveIdeas = (over: Partial<LiveIdeas> = {}): LiveIdeas => ({
  state: 'ready',
  ideas: IDEAS,
  canAnonymous: false,
  canManage: false,
  blockedWords: ['idiot'],
  onSubmit: async () => ({ state: 'published' }),
  onVote: async () => undefined,
  ...over,
});
export const SESSIONS = [
  { id: 'q1', title: 'Ask the CEO, December', about: 'Arjun answers the top questions live on 20 Dec.', opensOn: '2026-12-10', closesOn: '2026-12-18', open: true, questions: 6 },
  { id: 'q2', title: 'Ask the CFO', about: null, opensOn: '2027-01-05', closesOn: '2027-01-08', open: false, questions: 0 },
  { id: 'q3', title: 'Ask the CEO, September', about: null, opensOn: '2026-09-01', closesOn: '2026-09-07', open: false, questions: 11 },
];
export const liveQaSessions = (over: Partial<LiveQaSessions> = {}): LiveQaSessions => ({ state: 'ready', sessions: SESSIONS, canPlan: false, onOpen: () => undefined, today: new Date(2026, 11, 12), ...over });
export const liveQaBoard = (over: Partial<LiveQaSessionBoard> = {}): LiveQaSessionBoard => ({
  state: 'ready',
  session: SESSIONS[0],
  questions: [
    { id: 'a1', title: null, body: 'Will we open a Pune office next year?', author: 'Arun K.', mine: false, at: '2026-12-10T05:00:00Z', votes: 21, voted: true, status: 'answered', reply: { text: 'Yes: a 40-seat office from March.', by: 'Arjun (CEO)', at: '2026-12-11T05:00:00Z' }, state: 'published' },
    { id: 'a2', title: null, body: 'When do appraisal letters come out?', author: null, mine: false, at: '2026-12-11T05:00:00Z', votes: 12, voted: false, status: 'new', reply: null, state: 'published' },
  ],
  canAnonymous: false,
  canManage: false,
  blockedWords: ['idiot'],
  onAsk: async () => ({ state: 'published' }),
  onVote: async () => undefined,
  onBack: () => undefined,
  ...over,
});
