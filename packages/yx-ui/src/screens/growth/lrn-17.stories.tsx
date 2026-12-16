import type { Meta, StoryObj } from '@storybook/react-vite';
import { SavedScreen, type LiveSaved, type SavedItem } from './learn-saved-live';

const meta: Meta = { title: 'Screens/Learning/LRN-17 · Saved', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const ITEMS: SavedItem[] = [
  { kind: 'policy', id: 'p1', title: 'POL-004 · Work from home', href: '/yx/desk/policies?policy=p1', savedAt: '2026-12-14T09:30:00Z' },
  { kind: 'article', id: 'a1', title: 'KB-12 · How to claim travel expenses', href: '/yx/desk/help?article=12', savedAt: '2026-12-10T11:00:00Z' },
  { kind: 'course', id: 'c1', title: 'Fire safety basics', href: '/yx/learning/catalogue?q=Fire%20safety%20basics', savedAt: '2026-12-02T06:15:00Z' },
];
const live = (over: Partial<LiveSaved> = {}): LiveSaved => ({ state: 'ready', items: ITEMS, onOpen: () => undefined, onUnsave: async () => undefined, onRetry: () => undefined, ...over });

export const Live: S = { name: 'Live · saved items', render: () => <SavedScreen live={live()} /> };
export const Empty: S = { name: 'Live · nothing saved', render: () => <SavedScreen live={live({ items: [] })} /> };
export const Loading: S = { name: 'Live · loading', render: () => <SavedScreen live={live({ state: 'loading' })} /> };
export const Failed: S = { name: 'Live · could not load', render: () => <SavedScreen live={live({ state: 'error' })} /> };
