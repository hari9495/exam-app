import type { ActionTool } from './copilot-actions';
import type { ReadTool } from './copilot-tools';

// Copilot part 3 (copilot-design.md section 4.3; PLT-47 phone and chat; answers 3098 and 3105). Web first, then the
// phone (the Help drawer's chat under 768px, founder 8 Dec 2026), then chat apps (Teams, Slack, WhatsApp). In chat only
// read answers and a leave application may be prepared (3098); everything else is never offered there. A chat card is
// neutral (3105): "Leave request, 2 days", never the leave type or any value; the person checks and confirms it in the
// app, in their own session. Opening the card's link never decides anything.

export const CHAT_CHANNELS = ['teams', 'slack', 'whatsapp'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];
/** Where a question was asked; the web sends 'web' or 'phone', a chat app is never claimed by the browser. */
export type Channel = 'web' | 'phone' | ChatChannel;
export const APP_CHANNELS = ['web', 'phone'] as const;

/** The agent actions log's words (PLT-48 Channel column). */
export const CHANNEL_WORDS: Record<Channel, 'Web' | 'Mobile' | 'Teams' | 'Slack' | 'WhatsApp'> = { web: 'Web', phone: 'Mobile', teams: 'Teams', slack: 'Slack', whatsapp: 'WhatsApp' };

export const isChat = (c: string): c is ChatChannel => (CHAT_CHANNELS as readonly string[]).includes(c);

/** Answer 3098: every read tool, and of the actions only leave.apply. */
export const chatSafe = (t: ReadTool | ActionTool) => !('prepare' in t) || t.chatSafe === true;

/** The tools a channel may offer the model: all of them in the app, the chat-safe ones in a chat app. */
export const toolsFor = <T extends { read: ReadTool[]; act: ActionTool[] }>(tools: T, channel: Channel): T => (isChat(channel) ? { ...tools, read: tools.read.filter(chatSafe), act: tools.act.filter(chatSafe) } : tools);

/** A prepared action in a chat reply: only its neutral line (3105). */
export interface ChatCard {
  line: string;
}
export interface ChatReply {
  text: string;
  cards: ChatCard[];
  /** The app page that opens Ask YukthiX, where the person checks and confirms (sign-in first). */
  url: string;
}

/** With a card, the model's words are not sent (they could name the leave type): a fixed sentence instead. */
export const CARD_INTRO = 'I have prepared this for you. Check it and confirm it in YukthiX; nothing is submitted until you do.';
const BUTTON = 'Check and confirm in YukthiX';
const OPEN = 'Open YukthiX';

/** Each chat app's own message shape. Plain text only, never HTML or markdown from the model. */
export const CHAT_REPLY: Record<ChatChannel, (r: ChatReply) => unknown> = {
  teams: (r) => ({
    type: 'AdaptiveCard',
    version: '1.4',
    body: [
      { type: 'TextBlock', text: r.cards.length ? CARD_INTRO : r.text, wrap: true },
      ...r.cards.map((c) => ({ type: 'TextBlock', text: c.line, weight: 'Bolder', wrap: true })),
    ],
    actions: [{ type: 'Action.OpenUrl', title: r.cards.length ? BUTTON : OPEN, url: r.url }],
  }),
  slack: (r) => ({
    text: r.cards.length ? CARD_INTRO : r.text.slice(0, 3000),
    blocks: [
      { type: 'section', text: { type: 'plain_text', text: (r.cards.length ? CARD_INTRO : r.text).slice(0, 3000) } },
      ...r.cards.map((c) => ({ type: 'section', text: { type: 'plain_text', text: c.line } })),
      { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: r.cards.length ? BUTTON : OPEN }, url: r.url }] },
    ],
  }),
  whatsapp: (r) => ({ text: [r.cards.length ? CARD_INTRO : r.text, ...r.cards.map((c) => c.line), r.cards.length ? `${BUTTON}: ${r.url}` : ''].filter(Boolean).join('\n\n').slice(0, 4096) }),
};
