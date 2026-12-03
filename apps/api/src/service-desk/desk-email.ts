import { Prisma } from '@prisma/client';
import type { Tx } from '../org-structure/org-structure.service';

// Item 106 (review 4, answers question 3068): a person's main email is often their personal one (joining copies it
// there). The Service Desk shows and searches a colleague with an employee record by their WORK email instead, so field
// access on the personal email holds; people with no employee record (customers, the light people list) keep their
// main email, which is their contact. Replies still go to the address on file (mail-out), never shown here.

/** SQL: the address the desk shows for person `p` (alias): the work email of their latest employee record, else the main email. */
export const deskEmailSql = (p: string) =>
  Prisma.sql`(CASE WHEN EXISTS (SELECT 1 FROM employees de WHERE de.organization_id = ${Prisma.raw(p)}.organization_id AND de.person_id = ${Prisma.raw(p)}.id)
    THEN (SELECT de.work_email::text FROM employees de WHERE de.organization_id = ${Prisma.raw(p)}.organization_id AND de.person_id = ${Prisma.raw(p)}.id ORDER BY de.created_at DESC LIMIT 1)
    ELSE ${Prisma.raw(p)}.primary_email::text END)`;

/** The same for people read through Prisma: person id to the address the desk shows. */
export async function deskEmails(tx: Tx, org: string, people: readonly { id: string; primaryEmail: string | null }[]): Promise<Map<string, string | null>> {
  const ids = people.map((p) => p.id);
  const staff = ids.length ? await tx.employee.findMany({ where: { organizationId: org, personId: { in: ids } }, orderBy: { createdAt: 'desc' }, select: { personId: true, workEmail: true } }) : [];
  const work = new Map<string, string | null>();
  for (const e of staff) if (!work.has(e.personId)) work.set(e.personId, e.workEmail ?? null);
  return new Map(people.map((p) => [p.id, work.has(p.id) ? work.get(p.id)! : p.primaryEmail]));
}
