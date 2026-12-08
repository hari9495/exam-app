import { createHash, createHmac, timingSafeEqual } from 'crypto';

// Answer 3201: invitation link tokens are stored only as their SHA-256 (hex). The link keeps the raw value; the sign-in
// hashes what it is given. (The API hashes the same way when it creates or resends a link.)
export const hashInvitationToken = (raw: string) => createHash('sha256').update(raw).digest('hex');

// The Safe Exam Browser start link cannot carry the stored (hashed) token, so it carries its own: the invitation id and a
// MAC over the id and the resend count, keyed from the candidate access secret. A resend (new link) ends the old one.
const SEB_PREFIX = 'seb.';

function sebKey(): string {
  const secret = process.env.CANDIDATE_JWT_ACCESS_SECRET;
  if (!secret) throw new Error('CANDIDATE_JWT_ACCESS_SECRET is not set');
  return createHmac('sha256', secret).update('seb-start-link').digest('hex');
}

const sebMac = (invitationId: string, resendCount: number) => createHmac('sha256', sebKey()).update(`${invitationId}:${resendCount}`).digest('hex');

export const sebStartToken = (invitation: { id: string; resendCount: number }) => `${SEB_PREFIX}${invitation.id}.${sebMac(invitation.id, invitation.resendCount)}`;

/** The invitation id a SEB start token names, or null when the token is not one (it is then a hashed-link token). */
export function sebTokenInvitationId(token: string): string | null {
  if (!token.startsWith(SEB_PREFIX)) return null;
  const id = token.slice(SEB_PREFIX.length).split('.')[0];
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

export function sebStartTokenValid(token: string, invitation: { id: string; resendCount: number }): boolean {
  const given = Buffer.from(token);
  const expected = Buffer.from(sebStartToken(invitation));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
