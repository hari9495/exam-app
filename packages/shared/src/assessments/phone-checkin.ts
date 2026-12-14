import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';

// Phone check-in (answers 3221, 3222): shared by the exam runtime (the candidate's laptop and phone) and the API (the ID
// review queue and the sweeps). The ID photo is never stored long term: its paths live on phone_checkins only while the
// check is open; the selfie and room photos follow asmt.retention.

export const ID_CHECK_KEY = 'asmt.id_check';
export const ID_CHECK_VALUES = ['off', 'person', 'required'] as const;
export type IdCheckMode = (typeof ID_CHECK_VALUES)[number];
export const ID_CHECK_DEFAULT: IdCheckMode = 'off';
/** The QR code works for this long after it is made (the phone finishes within it too). */
export const PHONE_CHECKIN_TTL_MS = 15 * 60_000;
export const PHONE_ROOM_PHOTOS = 4;

const isMode = (v: unknown): v is IdCheckMode => (ID_CHECK_VALUES as readonly unknown[]).includes(v);

/** The test's own choice, else the company's asmt.id_check, else off. */
export async function idCheckMode(tx: Prisma.TransactionClient, organizationId: string, examIdCheck: string | null | undefined): Promise<IdCheckMode> {
  if (isMode(examIdCheck)) return examIdCheck;
  const row = await tx.setting.findFirst({ where: { organizationId, key: ID_CHECK_KEY, scopeType: 'tenant', scopeId: organizationId, validFrom: null }, select: { value: true } });
  const v = row ? String(row.value) : ID_CHECK_DEFAULT;
  return isMode(v) ? v : ID_CHECK_DEFAULT;
}

/** Tokens and keys are stored only as their sha256. */
export const secretHash = (secret: string): string => createHash('sha256').update(secret, 'utf8').digest('hex');

export interface CheckinPhotos {
  idFrontPath: string | null;
  idBackPath: string | null;
  selfiePath: string | null;
  roomPaths: string[];
}

/** The paths to delete and the columns to clear: the ID photos only, or every photo. */
export function photosToDrop(row: CheckinPhotos, which: 'id' | 'all'): { paths: string[]; data: Partial<CheckinPhotos> } {
  const id = [row.idFrontPath, row.idBackPath].filter((p): p is string => Boolean(p));
  if (which === 'id') return { paths: id, data: { idFrontPath: null, idBackPath: null } };
  return { paths: [...id, ...(row.selfiePath ? [row.selfiePath] : []), ...row.roomPaths], data: { idFrontPath: null, idBackPath: null, selfiePath: null, roomPaths: [] } };
}
