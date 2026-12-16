import type { Meta, StoryObj } from '@storybook/react-vite';
import { IdeasScreen } from './engage-asks-live';
import { IDEAS, liveIdeas } from './engage-asks-samples';

// ENG-13 · Ideas box (answer 3319 (3)): share, upvote, HR's status and reply; anonymous when the company allows it.
const meta: Meta = { title: 'Screens/Engage/ENG-13 · Ideas box', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;
const wait = async () => undefined;

export const Ideas: S = { render: () => <IdeasScreen live={liveIdeas()} /> };
export const Share: S = { name: 'Share an idea', render: () => <IdeasScreen live={liveIdeas({ start: { writing: true } })} /> };
export const ShareAnonymous: S = { name: 'Share an idea · anonymous allowed', render: () => <IdeasScreen live={liveIdeas({ canAnonymous: true, start: { writing: true } })} /> };
export const HrView: S = { name: 'HR · status, reply, a held idea', render: () => <IdeasScreen live={liveIdeas({ canManage: true, onRespond: wait, onModerate: wait, ideas: [...IDEAS, { ...IDEAS[1], id: 'i4', title: 'Remove the idiot rule', body: 'Held for a word.', state: 'held', votes: 0, voted: false }] })} /> };
export const Empty: S = { render: () => <IdeasScreen live={liveIdeas({ ideas: [] })} /> };
export const Loading: S = { render: () => <IdeasScreen live={liveIdeas({ state: 'loading' })} /> };
export const LoadError: S = { render: () => <IdeasScreen live={liveIdeas({ state: 'error', onRetry: () => undefined })} /> };
