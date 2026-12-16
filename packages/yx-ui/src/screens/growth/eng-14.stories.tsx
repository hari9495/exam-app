import type { Meta, StoryObj } from '@storybook/react-vite';
import { QaSessionScreen, QaSessionsScreen } from './engage-asks-live';
import { liveQaBoard, liveQaSessions } from './engage-asks-samples';

// ENG-14 · Ask leadership (answer 3319 (4)): sessions open for questions on set days; upvotes; HR answers.
const meta: Meta = { title: 'Screens/Engage/ENG-14 · Ask leadership', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;
const wait = async () => undefined;

export const Sessions: S = { render: () => <QaSessionsScreen live={liveQaSessions()} /> };
export const PlanSession: S = { name: 'HR · plan a session', render: () => <QaSessionsScreen live={liveQaSessions({ canPlan: true, onCreate: wait, start: { planning: true } })} /> };
export const NoSessions: S = { render: () => <QaSessionsScreen live={liveQaSessions({ sessions: [] })} /> };
export const Questions: S = { name: 'A session · questions', render: () => <QaSessionScreen live={liveQaBoard()} /> };
export const Ask: S = { name: 'A session · ask a question', render: () => <QaSessionScreen live={liveQaBoard({ start: { writing: true } })} /> };
export const HrAnswers: S = { name: 'HR · answer and set status', render: () => <QaSessionScreen live={liveQaBoard({ canManage: true, onRespond: wait, onModerate: wait })} /> };
export const Closed: S = { name: 'A closed session', render: () => <QaSessionScreen live={liveQaBoard({ session: { id: 'q3', title: 'Ask the CEO, September', about: null, opensOn: '2026-09-01', closesOn: '2026-09-07', open: false, questions: 0 }, questions: [] })} /> };
export const NotFound: S = { render: () => <QaSessionScreen live={liveQaBoard({ state: 'not-found', session: null })} /> };
