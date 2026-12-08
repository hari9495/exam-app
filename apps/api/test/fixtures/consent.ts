import request from 'supertest';

/**
 * The body of POST /attempt/start: the agreement plus the fingerprint of the consent text the candidate was shown
 * (security review, 8 Dec 2026: a monitored Start without it is refused with 409 CONSENT_CHANGED). Reads the
 * candidate's preview first, as the welcome page does. An attempt already started has no preview, so no fingerprint.
 */
export async function consentBody(runtimeHttp: Parameters<typeof request>[0], candidateToken: string): Promise<{ consent: true; consentHash?: string }> {
  const res = await request(runtimeHttp).get('/api/v1/attempt/current').set('Authorization', `Bearer ${candidateToken}`);
  const hash = (res.body as { exam?: { consentHash?: string } } | undefined)?.exam?.consentHash;
  return { consent: true, ...(hash ? { consentHash: hash } : {}) };
}
