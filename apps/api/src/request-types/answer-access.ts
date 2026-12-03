import { Prisma } from '@prisma/client';
import { inScopeSql, type Viewer } from '../access/scope';
import type { CompanyContext, Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import type { Answers, FormDef } from '../rules-engine/forms';

// Platform tools group 1 part 2: P02 for the answers of a company request, in ONE place. A field the admin marked
// Sensitive is personal data (the P02 'personal' class): only the person the request is for, the one who raised it for
// them and those who may see the person's personal data (employee.personal.view in scope) read it; approvers and others
// with the request in view read the rest. Every read of answers goes through answersFor(), so the shared field-access
// redaction step can replace the decision here without touching the callers.

/** What a viewer may read of one request's answers. */
export type AnswerAccess = 'all' | 'not_sensitive' | 'none';

const sensitiveKeys = (def: FormDef) => new Set(def.sections.flatMap((s) => s.fields).filter((f) => f.sensitive).map((f) => f.key));

/** Splits checked answers by data class before they are stored (the Sensitive ones are kept in their own column). */
export function splitAnswers(def: FormDef, values: Answers): { open: Answers; sensitive: Answers } {
  const keys = sensitiveKeys(def);
  const open: Answers = {};
  const sensitive: Answers = {};
  for (const [k, v] of Object.entries(values)) (keys.has(k) ? sensitive : open)[k] = v;
  return { open, sensitive };
}

/** The answers this viewer may read: all, without the Sensitive ones, or none. */
export function answersFor(stored: { answers: unknown; sensitiveAnswers: unknown }, access: AnswerAccess): Answers {
  if (access === 'none') return {};
  const open = (stored.answers ?? {}) as Answers;
  return access === 'all' ? { ...open, ...((stored.sensitiveAnswers ?? {}) as Answers) } : { ...open };
}

/** The fields this viewer may see, as the form shows them (a Sensitive field is left out unless they read it). */
export function fieldsFor(def: FormDef, access: AnswerAccess): FormDef {
  if (access === 'all') return def;
  const keys = sensitiveKeys(def);
  return { sections: def.sections.map((s) => ({ ...s, fields: s.fields.filter((f) => !keys.has(f.key)) })), rules: [] };
}

/** The keys a viewer must hold for the decision (buildViewer). */
export const ANSWER_KEYS = ['employee.personal.view', 'employee.profile.view'] as const;

/** Does `key` cover this employee today for the viewer (the P02 scope)? */
async function covers(tx: Tx, c: CompanyContext, v: Viewer, key: string, employeeId: string | null, own: string | null): Promise<boolean> {
  if (!employeeId) return false;
  const [r] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT (${inScopeSql(c, v, key, Prisma.sql`${employeeId}::uuid`, Prisma.sql`${todayIst()}::date`, own)}) AS ok`;
  return Boolean(r?.ok);
}

/**
 * Who reads what of one request: the person and the one who raised it, all; holders of employee.personal.view for the
 * person, all; approvers on its route and holders of employee.profile.view for the person, all but the Sensitive
 * answers; anyone else, nothing (the caller answers 404).
 */
export async function answerAccessFor(
  tx: Tx,
  c: CompanyContext,
  v: Viewer,
  row: { personId: string; requesterUserId: string | null; raisedByUserId: string; wfRequestId: string | null },
): Promise<AnswerAccess> {
  const me = v.userId;
  if (me && (me === row.requesterUserId || me === row.raisedByUserId)) return 'all';
  const emp = await tx.employee.findFirst({ where: { organizationId: c.organizationId, personId: row.personId }, select: { id: true } });
  const own = me ? ((await tx.employee.findFirst({ where: { organizationId: c.organizationId, userId: me }, select: { id: true } }))?.id ?? null) : null;
  if (await covers(tx, c, v, 'employee.personal.view', emp?.id ?? null, own)) return 'all';
  if (me && row.wfRequestId) {
    const wf = await tx.wfRequest.findFirst({ where: { organizationId: c.organizationId, id: row.wfRequestId }, select: { steps: true } });
    const approvers = ((wf?.steps ?? []) as unknown as { approverIds?: string[] }[]).flatMap((s) => s.approverIds ?? []);
    if (approvers.includes(me)) return 'not_sensitive';
  }
  if (await covers(tx, c, v, 'employee.profile.view', emp?.id ?? null, own)) return 'not_sensitive';
  return 'none';
}
