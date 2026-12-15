import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { cleanHtml, dropOutOfScope, fileIds, htmlToText, mentionIds, textToHtml } from './rich-text';

/** The bell / email kind for "you were @mentioned" in any rich text box (answer 3328). */
export const TEXT_MENTION = 'text.mention';

/** Pictures and files added in a rich text box are stored in this area by the writer, then belong to the record that saves them. */
export const TEXT_FILE_AREA = 'rich-text';
export const TEXT_FILE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf'] as const;

export interface PreparedText {
  html: string;
  text: string;
  /** Logins of the people mentioned, to notify with a link to the record. */
  mentionedUserIds: string[];
}

/**
 * One rich text field on save (answer 3328). undefined leaves it alone; empty clears it; text without tags is older plain
 * text and is kept as it was. HTML is cleaned and scoped by prepareRichText; files already in the record's texts (`old`)
 * stay, besides the writer's own uploads. The words are capped at `max` characters (the HTML may be longer).
 */
export async function richField(
  tx: Tx,
  c: CompanyContext,
  value: string | null | undefined,
  o: { max: number; label: string; old?: readonly (string | null | undefined)[]; min?: number } & Pick<RichTextOptions, 'mentions' | 'noFiles'>,
): Promise<{ html: string | null; text: string; mentionedUserIds: string[] } | undefined> {
  if (value === undefined) return undefined;
  const words = (t: string) => t.trim().length;
  if (value === null || !value.trim()) return { html: null, text: '', mentionedUserIds: [] };
  if (!/<[a-z][^>]*>/i.test(value)) {
    if (words(value) > o.max) throw new BadRequestException(`Keep ${o.label} to ${o.max.toLocaleString('en-IN')} characters.`);
    if (o.min && words(value) < o.min) throw new BadRequestException(`Write ${o.label} in at least ${o.min} characters.`);
    return { html: value, text: value, mentionedUserIds: [] };
  }
  const r = await prepareRichText(tx, c, value, { mentions: o.mentions, noFiles: o.noFiles, recordFileIds: (o.old ?? []).flatMap((t) => (t ? fileIds(t) : [])) });
  if (words(r.text) > o.max) throw new BadRequestException(`Keep ${o.label} to ${o.max.toLocaleString('en-IN')} characters.`);
  if (o.min && words(r.text) < o.min) throw new BadRequestException(`Write ${o.label} in at least ${o.min} characters.`);
  return { html: words(r.text) || fileIds(r.html).length ? r.html : null, text: r.text, mentionedUserIds: r.mentionedUserIds };
}

/**
 * A rich text field that takes formatting only (answer 3328): confidential text such as a review, a PIP or private notes,
 * where an @mention would tell someone outside it and a file would need its own access rules. Mentions become plain text;
 * pictures and files are removed. Same contract as richField, without the database.
 */
export function formatOnly(value: string | null | undefined, o: { max: number; label: string; min?: number }): { html: string | null; text: string } | undefined {
  if (value === undefined) return undefined;
  if (value === null || !value.trim()) {
    if (o.min) throw new BadRequestException(`Write ${o.label} in at least ${o.min} characters.`);
    return { html: null, text: '' };
  }
  const plain = !/<[a-z][^>]*>/i.test(value);
  const html = plain ? value : dropOutOfScope(cleanHtml(value), new Set(), new Set());
  const text = plain ? value.trim() : htmlToText(html).trim();
  if (text.length > o.max) throw new BadRequestException(`Keep ${o.label} to ${o.max.toLocaleString('en-IN')} characters.`);
  if (o.min && text.length < o.min) throw new BadRequestException(`Write ${o.label} in at least ${o.min} characters.`);
  return { html: text ? html : null, text };
}

/**
 * A ticket or knowledge text from a formatting-only box (answer 3328): always HTML. Formatted input is cleaned
 * (no mentions or files); plain text from older clients and the API becomes paragraphs, as before.
 */
export function ticketHtml(value: string, o: { max: number; label: string; min?: number }): string {
  const f = formatOnly(value, o)!;
  return /<[a-z][^>]*>/i.test(value) ? (f.html ?? '') : textToHtml(value);
}

/** Rich text where only plain words can go (a PDF, an email subject, a export cell): its text, else the value as it is. */
export function plainOf(value: string | null | undefined): string | null {
  if (value == null) return null;
  return /<[a-z][^>]*>/i.test(value) ? htmlToText(value) : value;
}

/**
 * A record's /files/:fileId route: the file opens only when the record's saved text points at it (the caller has
 * already checked the viewer may see the record). Anything else is 404.
 */
export async function textFileOf(tx: Tx, c: CompanyContext, texts: readonly (string | null | undefined)[], fileId: string) {
  if (!texts.some((t) => t && fileIds(t).includes(fileId.toLowerCase()))) throw new NotFoundException('Not found.');
  return tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: fileId } });
}

export interface RichTextOptions {
  /** Files the record already holds (fileIds of its saved text). Besides these only the writer's own new uploads are kept. */
  recordFileIds?: readonly string[];
  /** Text that takes no files at all (e.g. shown on the public careers page). */
  noFiles?: boolean;
  /**
   * Who may be mentioned: 'employees' (default) is the colleague directory, a mention's id being the employee id;
   * 'teammates' is the hiring teammate picker (active logins of the company), the id being the user id; 'none' (text
   * shown outside the company, e.g. a job description) resolves no one.
   */
  mentions?: 'employees' | 'teammates' | 'none';
  on?: string;
}

/**
 * Answer 3328: clean on save, then keep only what the writer may point at. An @mention must be someone the people
 * picker offers; a file must be this company's, clean or still being checked (its route opens it only once clean), and
 * either already on the record or uploaded by this writer through the text box. Anything else never resolves: a mention
 * becomes its plain text, an image or file chip is removed. Old plain text is kept as paragraphs by the caller.
 */
export async function prepareRichText(tx: Tx, c: CompanyContext, dirty: string, opts: RichTextOptions = {}): Promise<PreparedText> {
  const html = cleanHtml(dirty);
  const scope = opts.mentions ?? 'employees';
  const people = scope === 'none' ? [] : mentionIds(html);
  const files = opts.noFiles ? [] : fileIds(html);
  const on = opts.on ?? todayIst();
  const found = !people.length
    ? []
    : scope === 'teammates'
      ? (await tx.user.findMany({ where: { organizationId: c.organizationId, id: { in: people }, status: 'active' }, select: { id: true } })).map((u) => ({ id: u.id, user_id: u.id as string | null }))
      : await tx.$queryRaw<{ id: string; user_id: string | null }[]>`
        SELECT e.id::text, e.user_id::text FROM employees e
        WHERE e.organization_id = ${c.organizationId}::uuid AND e.id IN (${Prisma.join(people.map((id) => Prisma.sql`${id}::uuid`))})
          AND EXISTS (SELECT 1 FROM employments m WHERE m.organization_id = e.organization_id AND m.employee_id = e.id
                        AND m.joined_on <= ${on}::date AND (m.exited_on IS NULL OR m.exited_on >= ${on}::date))`;
  const record = new Set((opts.recordFileIds ?? []).map((id) => id.toLowerCase()));
  const ok = files.length
    ? await tx.file.findMany({ where: { organizationId: c.organizationId, id: { in: files }, scanStatus: { in: ['clean', 'pending'] } }, select: { id: true, area: true, uploadedBy: true } })
    : [];
  const mine = (f: { area: string; uploadedBy: string | null }) => f.area === TEXT_FILE_AREA && Boolean(c.userId) && f.uploadedBy === c.userId;
  const keepFiles = new Set(ok.filter((f) => record.has(f.id.toLowerCase()) || mine(f)).map((f) => f.id.toLowerCase()));
  const out = dropOutOfScope(html, new Set(found.map((p) => p.id.toLowerCase())), keepFiles);
  return { html: out, text: htmlToText(out), mentionedUserIds: [...new Set(found.map((p) => p.user_id).filter((u): u is string => Boolean(u)))] };
}
