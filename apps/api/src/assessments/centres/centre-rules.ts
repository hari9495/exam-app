import { BadRequestException } from '@nestjs/common';

// Proctoring part 5: small shared rules of the centre board and the invigilator portal.

const IST = '+05:30';
const DAY_MS = 86_400_000;
export const MIN_REASON = 10;

/** The IST day [start, end) of a YYYY-MM-DD date. */
export function dayRange(day: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00${IST}`))) throw new BadRequestException('Give the day as a date (YYYY-MM-DD).');
  const start = new Date(`${day}T00:00:00${IST}`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** A short reference the desk can read out and search by (from the invitation, never the email). */
export const refOf = (invitationId: string) => invitationId.replace(/-/g, '').slice(0, 8).toUpperCase();

/** The ID decision: seen needs nothing; admitting despite a doubt, or refusing, needs a reason. */
export function idDecision(result: string, reason?: string | null): { idCheck: 'seen' | 'admitted' | 'refused'; idReason: string | null } {
  if (result === 'seen') return { idCheck: 'seen', idReason: null };
  if (result !== 'admitted' && result !== 'refused') throw new BadRequestException('Choose ID seen, admit with a reason, or do not admit.');
  const text = (reason ?? '').trim();
  if (text.length < MIN_REASON) throw new BadRequestException(`Write the reason, at least ${MIN_REASON} characters.`);
  return { idCheck: result, idReason: text.slice(0, 500) };
}
