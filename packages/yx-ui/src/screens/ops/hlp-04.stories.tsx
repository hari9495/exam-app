import type { Meta, StoryObj } from '@storybook/react-vite';
import { KbEditorScreen } from './helpdesk';
import { ARTICLES, KB_HTML, KB_VERSIONS } from './helpdesk-data';
import { TODAY } from '../_kit/data';
import { play, press } from '../_kit/story-play';
import { KB_ARTICLE, KB_DRAFT, KB_REVIEW_DUE, KB_SPACES, liveKb, openKb } from './helpdesk-kb-live-samples';

const meta: Meta = { title: 'Screens/Helpdesk/HLP-04 · Knowledge base editor', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

export const Published: S = { render: () => <KbEditorScreen article={ARTICLES[0]} html={KB_HTML} versions={KB_VERSIONS} mode="published" today={TODAY} /> };
export const Draft: S = { name: 'New draft', render: () => <KbEditorScreen article={ARTICLES[5]} html="<p>Install the VPN client from the company portal.</p>" versions={[]} mode="draft" today={TODAY} /> };
export const ReviewDue: S = { name: 'Review due', render: () => <KbEditorScreen article={ARTICLES[3]} html="<p>Letters are issued from Me, Documents and letters.</p>" versions={KB_VERSIONS.slice(1)} mode="review-due" today={TODAY} /> };

// States the real knowledge base has (Helpdesk design wiring, round 4; founder answer 1: the HLP design wins). Drawn in
// the same layout as the stories above.
export const Articles: S = { name: 'Knowledge base · articles in a space', render: () => <KbEditorScreen live={liveKb()} /> };
export const NewArticle: S = { name: 'New article', render: () => <KbEditorScreen live={liveKb({ start: { dialog: 'new-article' } })} /> };
export const NewSpace: S = { name: 'New space', render: () => <KbEditorScreen live={liveKb({ start: { dialog: 'new-space' } })} /> };
export const NoSpaces: S = { name: 'No spaces yet', render: () => <KbEditorScreen live={liveKb({ spaces: [], spaceId: null, articles: [] })} /> };
export const Categories: S = { name: 'Categories of a space', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'categories' } })} /> };
export const Blocks: S = { name: 'Reusable blocks', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'blocks' } })} /> };
export const Templates: S = { name: 'Article templates', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'templates' } })} /> };
export const Gaps: S = { name: 'Content gaps', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'gaps' } })} /> };
// Answers 1642, 1681: the company's search words on their own knowledge-base tab (moved out of Desk set-up › Settings).
const WORDS = ['pf, provident fund, epf', 'uan, universal account number', 'cl, casual leave', 'payslip, salary slip, pay slip', 'form 16, form16'].join('\n');
export const SearchWords: S = { name: 'Knowledge base settings', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'settings' }, searchWords: { value: WORDS, starter: WORDS, onSave: async () => undefined }, reviewMonths: { value: 12, onSave: async () => undefined }, pageHelp: { value: true, onChange: async () => undefined }, publicApproval: { value: true, onChange: async () => undefined }, aiSummary: { value: false, onChange: async () => undefined }, outsideShareRule: { on: true, maxDays: 7, onChange: async () => undefined } })} /> };
export const CompanyRules: S = { name: 'Knowledge base company rules', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'rules' }, searchWords: { value: WORDS, starter: WORDS, onSave: async () => undefined }, reviewMonths: { value: 12, onSave: async () => undefined }, pageHelp: { value: true, onChange: async () => undefined }, publicApproval: { value: true, onChange: async () => undefined }, aiSummary: { value: false, onChange: async () => undefined }, outsideShareRule: { on: true, maxDays: 7, onChange: async () => undefined } })} /> };
// Answer 3310 (2): a space asked to go public, as the second manager sees it and as the one who asked.
export const PublicAsked: S = { name: 'Asked to go public · second approver', render: () => <KbEditorScreen live={liveKb({ spaces: [{ ...KB_SPACES[0], publicRequested: true, publicRequestedByMe: false }, KB_SPACES[1]], onPublicDecision: async () => undefined })} /> };
export const PublicAskedByMe: S = { name: 'Asked to go public · waiting (I asked)', render: () => <KbEditorScreen live={liveKb({ spaces: [{ ...KB_SPACES[0], publicRequested: true, publicRequestedByMe: true }, KB_SPACES[1]], onPublicDecision: async () => undefined })} /> };
export const RecycleBin: S = { name: 'Recycle bin', render: () => <KbEditorScreen live={liveKb({ start: { tab: 'bin' } })} /> };
export const WaitingReview: S = { name: 'Publisher · a version waiting for your review', render: () => <KbEditorScreen live={openKb(KB_ARTICLE)} /> };
export const PublishConfirm: S = { name: 'Publisher · publish the reviewed version', render: () => <KbEditorScreen live={openKb(KB_ARTICLE, { start: { dialog: 'publish' } })} /> };
export const SendBack: S = { name: 'Publisher · send back with a note', render: () => <KbEditorScreen live={openKb(KB_ARTICLE, { start: { dialog: 'send-back' } })} /> };
export const Compare: S = { name: 'Versions · compare with the published one', render: () => <KbEditorScreen live={openKb(KB_ARTICLE, { start: { dialog: 'compare', compare: 2 } })} /> };
export const AuthorDraft: S = { name: 'Author · own draft, send for review', render: () => <KbEditorScreen live={openKb(KB_DRAFT)} /> };
// Answer 3310 (7): the company has AI summaries on; the author drafts one and checks it.
export const AuthorAiSummary: S = { name: 'Author · AI-drafted summary to check', render: () => <KbEditorScreen live={openKb(KB_DRAFT, { onAiSummary: async () => 'Reset your laptop password from the sign-in page, then sign in again.' })} /> };
export const SendTooEarly: S = { name: 'Author · Send for review pressed with no answer', render: () => <KbEditorScreen live={openKb({ ...KB_DRAFT, versions: [{ ...KB_DRAFT.versions[0], bodyHtml: '' }] })} />, play: play(press('Send for review')) };
export const ReviewDueLive: S = { name: 'Review due · mark reviewed', render: () => <KbEditorScreen live={openKb(KB_REVIEW_DUE)} /> };
export const OutOfDate: S = { name: 'Marked out of date', render: () => <KbEditorScreen live={openKb({ ...KB_ARTICLE, outdated: true, outdatedReason: 'The Wi-Fi name changed to Kaveri-Staff' })} /> };
export const Preview: S = { name: 'Preview as employee', render: () => <KbEditorScreen live={openKb(KB_DRAFT, { start: { dialog: 'preview' } })} /> };
export const Details: S = { name: 'Details · web address, dates, owner', render: () => <KbEditorScreen live={openKb(KB_ARTICLE, { start: { dialog: 'details' } })} /> };
export const ReadOnly: S = { name: 'Reader (no author rights) · read only', render: () => <KbEditorScreen live={openKb({ ...KB_ARTICLE, canAuthor: false, canPublish: false }, { blocks: null, templates: null, canSeeGaps: false, bin: null })} /> };
export const NoAccess: S = { name: 'No access', render: () => <KbEditorScreen live={liveKb({ state: 'no-access' })} /> };
