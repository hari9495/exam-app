import { Prisma } from '@prisma/client';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { cleanHtml, dropOutOfScope, fileIds, htmlToText, mentionIds } from './rich-text';

/** The bell / email kind for "you were @mentioned" in any rich text box (answer 3328). */
export const TEXT_MENTION = 'text.mention';

export interface PreparedText {
  html: string;
  text: string;
  /** Logins of the people mentioned, to notify with a link to the record. */
  mentionedUserIds: string[];
}

/**
 * Answer 3328: clean on save, then keep only what the writer may point at. An @mention must be someone the people
 * picker offers (the colleague directory: an employee of this company in employment today); a file must be this
 * company's, clean or still being checked (its route opens it only once clean) and, when the record lists its files, one of them. Anything else never resolves: a mention
 * becomes its plain text, an image or file chip is removed. Old plain text is kept as paragraphs by the caller.
 */
export async function prepareRichText(tx: Tx, c: CompanyContext, dirty: string, opts: { recordFileIds?: readonly string[]; on?: string } = {}): Promise<PreparedText> {
  const html = cleanHtml(dirty);
  const people = mentionIds(html);
  const files = fileIds(html);
  const on = opts.on ?? todayIst();
  const found = people.length
    ? await tx.$queryRaw<{ id: string; user_id: string | null }[]>`
        SELECT e.id::text, e.user_id::text FROM employees e
        WHERE e.organization_id = ${c.organizationId}::uuid AND e.id IN (${Prisma.join(people.map((id) => Prisma.sql`${id}::uuid`))})
          AND EXISTS (SELECT 1 FROM employments m WHERE m.organization_id = e.organization_id AND m.employee_id = e.id
                        AND m.joined_on <= ${on}::date AND (m.exited_on IS NULL OR m.exited_on >= ${on}::date))`
    : [];
  const record = opts.recordFileIds ? new Set(opts.recordFileIds.map((id) => id.toLowerCase())) : null;
  const ok = files.length
    ? await tx.file.findMany({ where: { organizationId: c.organizationId, id: { in: files }, scanStatus: { in: ['clean', 'pending'] } }, select: { id: true } })
    : [];
  const keepFiles = new Set(ok.map((f) => f.id.toLowerCase()).filter((id) => !record || record.has(id)));
  const out = dropOutOfScope(html, new Set(found.map((p) => p.id.toLowerCase())), keepFiles);
  return { html: out, text: htmlToText(out), mentionedUserIds: [...new Set(found.map((p) => p.user_id).filter((u): u is string => Boolean(u)))] };
}
