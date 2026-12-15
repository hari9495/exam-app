import type { Tx } from '../org-structure/org-structure.service';

// Kept apart from the service so the goal and review services can read files without a circular import.
/** The files of check-ins or a review, for the views that already decided the caller may see them. */
export async function supportingFiles(tx: Tx, org: string, kind: 'checkin' | 'self_review', refIds: string[]) {
  if (!refIds.length) return [];
  const rows = await tx.perfSupportingFile.findMany({ where: { organizationId: org, kind, refId: { in: refIds } }, orderBy: { createdAt: 'asc' } });
  const names = new Map((await tx.file.findMany({ where: { organizationId: org, id: { in: rows.map((r) => r.fileId) } }, select: { id: true, fileName: true } })).map((f) => [f.id, f.fileName]));
  return rows.map((r) => ({ id: r.id, refId: r.refId, itemId: r.itemId, name: names.get(r.fileId) ?? '', by: r.createdBy }));
}
