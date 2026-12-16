import { ValidateBy } from 'class-validator';
import { cleanHtml, dropOutOfScope, htmlToText } from '../common/rich-text';

/** Answer 3328: a body written in the editor is HTML; one from SMS, WhatsApp, an older client or code is plain text. */
export const isHtmlBody = (s: string) => /<[a-z][^>]*>/i.test(s);

/** The words of a body (what its length limit counts). */
const wordsOf = (s: string) => (isHtmlBody(s) ? htmlToText(s) : s).trim();

/** An editor body made safe to store and send: formatting and links only (no mention, picture or script). Plain text stays as written. */
export function cleanEmailBody(body: string): string {
  return isHtmlBody(body) ? dropOutOfScope(cleanHtml(body), new Set(), new Set()) : body;
}

/** A message body of 1..max characters of words: formatted HTML from the editor is longer than its words, so its tags do not count. */
export const EmailBody = (max: number) =>
  ValidateBy({
    name: 'emailBody',
    validator: {
      validate: (v: unknown) => typeof v === 'string' && v.length <= 100_000 && wordsOf(v).length >= 1 && wordsOf(v).length <= max,
      defaultMessage: (a) => (typeof a?.value === 'string' && !wordsOf(a.value) ? 'Enter the message.' : `Keep the message to ${max.toLocaleString('en-IN')} characters.`),
    },
  });

export interface MergeContext {
  candidateName: string;
  jobTitle: string;
  orgName: string;
  recruiterName: string;
  statusLink: string;
  // Only survey invites set this; other senders (SMS/WhatsApp/email) omit it, so {{surveyLink}}
  // resolves to '' for them.
  surveyLink?: string;
}

const TOKEN = /\{\{(candidateName|jobTitle|orgName|recruiterName|statusLink|surveyLink)\}\}/g;

export function renderTemplate(subject: string, body: string, ctx: MergeContext): { subject: string; body: string } {
  // An HTML body gets its merge values escaped: a candidate's name is data, never markup.
  const sub = (s: string, html: boolean) => s.replace(TOKEN, (_m, k: keyof MergeContext) => (html ? escapeHtml(ctx[k] ?? '') : (ctx[k] ?? '')));
  return { subject: sub(subject, false), body: sub(body, isHtmlBody(body)) };
}

export function templateReferencesStatusLink(subject: string, body: string): boolean {
  return /\{\{statusLink\}\}/.test(subject) || /\{\{statusLink\}\}/.test(body);
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Branded shell generalized from buildAssessmentEmailHtml (invitations.service.ts).
 *  bodyText is the already-rendered plain-text message; newlines become <br />. A body from the editor
 *  (answer 3328) is HTML: pass html and it goes in cleaned. */
export function buildCandidateEmailHtml(opts: {
  logoUrl: string | null;
  orgName: string | null;
  bodyText: string;
  html?: boolean;
  unsubscribeUrl?: string | null;
}): string {
  const logoHtml = opts.logoUrl ? `<p><img src="${opts.logoUrl}" alt="Organization logo" height="40" /></p>` : '';
  const bodyHtml = opts.html ? cleanEmailBody(opts.bodyText) : escapeHtml(opts.bodyText).replace(/\r?\n/g, '<br />');
  const unsubscribeHtml = opts.unsubscribeUrl
    ? `<p style="color:#666;font-size:12px;">To stop receiving these emails, <a href="${escapeHtml(opts.unsubscribeUrl)}">unsubscribe</a>.</p>`
    : '';
  return (
    `${logoHtml}<div>${bodyHtml}</div>` +
    `<p>Best regards,<br/>${opts.orgName ?? 'The Hiring Team'}</p>` +
    `<p style="color:#666666;font-size:12px;">This message was sent from an unmonitored address - please do not reply to it.</p>` +
    unsubscribeHtml
  );
}
