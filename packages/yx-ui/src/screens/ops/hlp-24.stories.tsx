import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from '../../components/shell';
import { OutsideShareCard, SharedItemScreen, type LiveOutsideShare } from './kb-outside-share';

// Answer 3310 (1): share an article or policy outside the company with an expiring link (company setting, off by default).
const meta: Meta = { title: 'Screens/Helpdesk/HLP-24 · Share outside', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const share = (over: Partial<LiveOutsideShare> = {}): LiveOutsideShare => ({
  maxDays: 30,
  links: [
    { id: 'l1', gate: 'password', email: null, expiresAt: '2026-12-23T10:00:00Z', opens: 2, lastOpenedAt: '2026-12-16T09:00:00Z', createdAt: '2026-12-16T08:00:00Z', mine: true },
    { id: 'l2', gate: 'email', email: 'a••••••@outside.test', expiresAt: '2026-12-17T10:00:00Z', opens: 0, lastOpenedAt: null, createdAt: '2026-12-16T08:30:00Z', mine: false },
  ],
  onCreate: async (i) => ({ url: 'https://app.yukthix.test/yx/share/org/abc', expiresAt: new Date(Date.now() + i.days * 86_400_000).toISOString() }),
  onStop: async () => undefined,
  ...over,
});
const GATE = { title: 'KB-31 · Where the fire exits are', expiresAt: '2026-12-23T10:00:00Z' };
const open = async () => ({ title: GATE.title, kind: 'article' as const, expiresAt: GATE.expiresAt, bodyHtml: '<p>Use the stairs at both ends of each floor. Do not use the lifts.</p>' });
const none = async () => undefined;

export const Writer: S = { name: 'Writer · links that work now', render: () => <div style={{ padding: 'var(--yx-space-6)', maxWidth: 560 }}><Card title="Share outside"><OutsideShareCard share={share()} what="article" /></Card></div> };
export const NoLinks: S = { name: 'Writer · no links yet (company allows 7 days)', render: () => <div style={{ padding: 'var(--yx-space-6)', maxWidth: 560 }}><Card title="Share outside"><OutsideShareCard share={share({ links: [], maxDays: 7 })} what="policy" /></Card></div> };
export const PasswordGate: S = { name: 'Outsider · password', render: () => <SharedItemScreen state="ready" view={{ ...GATE, gate: 'password', email: null }} onCode={none} onOpen={open} /> };
export const CodeGate: S = { name: 'Outsider · email code', render: () => <SharedItemScreen state="ready" view={{ ...GATE, gate: 'email', email: 'a••••••@outside.test' }} onCode={none} onOpen={open} /> };
export const Gone: S = { name: 'Outsider · expired or stopped', render: () => <SharedItemScreen state="not-found" view={null} onCode={none} onOpen={open} /> };
