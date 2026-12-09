import { createHash } from 'crypto';
import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ExamProctoringConfig } from './proctoring-config';

// Answer 3193 (8 Dec 2026): what the candidate agrees to before a monitored test, said exactly as it happens, and the
// agreement kept as a candidate_consents row (purpose 'proctoring') with the notice version the candidate saw. The
// consent screen shows these same rows (the exam payload carries them), so the stored text and the screen never differ.

export interface ConsentRow {
  what: string;
  how: string;
  on: boolean;
}

/** Who checks pictures and screenshots: the company's AI provider (its own key or YukthiX's) and where it runs. */
export interface AiReviewer {
  name: string;
  /** Null when the company's own OpenAI-compatible service does not say where it runs. */
  country: string | null;
}

/** From the organization's AI settings (as AiApiKeyResolverService picks the provider). */
export function aiReviewerOf(org: { aiProvider: string | null; aiBaseUrl: string | null } | null): AiReviewer {
  if (org?.aiProvider === 'openai-compatible') {
    let host = 'the AI service your company chose';
    try {
      if (org.aiBaseUrl) host = new URL(org.aiBaseUrl).host;
    } catch {
      // A malformed address is named generically; the AI call itself refuses it.
    }
    return { name: host, country: null };
  }
  return { name: 'Anthropic', country: 'United States' };
}

/** The consent row that names the AI model; an agreement without it never sends anything to AI. */
export const AI_REVIEW_ROW = 'AI review';

/** Pictures or screenshots go to the AI model on this test. */
export const aiReviewOn = (c: ExamProctoringConfig) => c.webcamAiAnalysisEnabled || c.screenCaptureEnabled;

/**
 * `ai` is null when the company has no AI set up (nothing is sent). Security review (8 Dec 2026): on a monitored test the
 * activity timeline (the browser and code editor activity, no pictures) also goes to the AI model, so the row is shown
 * whenever the test is monitored and AI is set up, saying exactly what is sent.
 */
export function consentRows(c: ExamProctoringConfig, ai: AiReviewer | null, faceMatching: boolean): ConsentRow[] {
  const sent = [c.webcamAiAnalysisEnabled ? 'webcam pictures' : null, c.screenCaptureEnabled ? 'screenshots' : null].filter(Boolean).join(' and ');
  const where = ai?.country ? `${ai.name} (${ai.country})` : `${ai?.name} (country not stated by your company)`;
  const what = sent ? `Your ${sent} and your activity during the test (the browser and code editor activity below) are` : 'Your activity during the test (the browser and code editor activity below, no pictures) is';
  return [
    { what: 'Camera', how: c.webcamEnabled ? 'Snapshots and checks that your face is in view' : 'Not used for this test', on: c.webcamEnabled },
    { what: 'Screen', how: c.screenCaptureEnabled ? 'Screenshots of your whole screen about every minute, and when a rule is broken' : 'Not recorded', on: c.screenCaptureEnabled },
    ...(ai && (c.enableAntiCheating || aiReviewOn(c))
      ? [{ what: AI_REVIEW_ROW, how: `${what} checked by an AI model from ${where}. A person reviews every flag before anything is decided.`, on: true }]
      : []),
    { what: 'Browser activity', how: 'Tab switches, leaving full screen, copy and paste, right-click, developer tools', on: true },
    { what: 'Code editor activity', how: 'Paste sizes and typing amounts in code answers', on: true },
    {
      what: 'Photo check',
      how: !c.faceVerificationEnabled
        ? 'Not used for this test'
        : faceMatching
          ? 'A photo at the start, to check it is still you during the test'
          : 'A photo at the start; a person compares it with you if your identity needs checking',
      on: c.faceVerificationEnabled,
    },
  ];
}

/** The consent box's sentence, built from what this test turns on (answers 3189-3203): it never names what is off. */
export function consentAgreement(rows: readonly ConsentRow[]): string {
  const on = (what: string) => rows.some((r) => r.what === what && r.on);
  const parts = [on('Camera') ? 'camera' : null, on('Screen') ? 'screen' : null, 'activity'].filter((x): x is string => x !== null);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  const ai = rows.some((r) => r.what === AI_REVIEW_ROW) ? ', and to the AI review described above' : '';
  return `I agree to ${list} recording for this test${ai}`;
}

/** The notice text stored with the agreement: every row and the consent box's sentence, as the candidate read them. */
export const consentText = (rows: readonly ConsentRow[]) => [...rows.map((r) => `${r.what}: ${r.how}`), `Agreement: ${consentAgreement(rows)}`].join('\n');

/** The notice text's fingerprint: the preview sends it, Start sends it back, so the text agreed to is the text stored. */
export const consentHash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

type Notice = { id: string; version: number };

/**
 * The company's 'proctoring' notice with exactly this text, created when no notice has it. Runs in its own short
 * transactions before Start's (many candidates start at once). Makers take the company's notice lock and look again
 * before adding the next version, so one text is one notice; a version clash (should the lock be bypassed) retries.
 */
export async function proctoringNotice(run: <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>, organizationId: string, text: string): Promise<Notice> {
  const where = { organizationId, purpose: 'proctoring', text };
  const select = { id: true, version: true };
  for (let i = 0; i < 5; i++) {
    const found = await run((tx) => tx.consentNotice.findFirst({ where, orderBy: { version: 'desc' }, select }));
    if (found) return found;
    try {
      return await run(async (tx) => {
        // One maker at a time per company: another start may have made this text's notice since the read above.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`consent-notice:${organizationId}`}, 0))`;
        const made = await tx.consentNotice.findFirst({ where, orderBy: { version: 'desc' }, select });
        if (made) return made;
        const latest = await tx.consentNotice.findFirst({ where: { organizationId, purpose: 'proctoring' }, orderBy: { version: 'desc' }, select: { version: true } });
        return tx.consentNotice.create({ data: { organizationId, purpose: 'proctoring', version: (latest?.version ?? 0) + 1, text }, select });
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
    }
  }
  throw new ConflictException('Many tests are starting at once. Press Start again.');
}

/** The candidate's agreement to that notice. Returns the consent id (kept on the attempt). */
export async function recordProctoringConsent(tx: Prisma.TransactionClient, organizationId: string, candidateId: string, notice: Notice): Promise<string> {
  const row = await tx.candidateConsent.create({ data: { organizationId, candidateId, noticeId: notice.id, purpose: 'proctoring', version: notice.version, source: 'assessment' } });
  return row.id;
}

/**
 * Answer 3193: nothing goes to an AI model (webcam pictures, screenshots, the activity timeline) without the recorded,
 * unwithdrawn agreement, and only when the notice agreed to named the AI review (security review, 8 Dec 2026): a test
 * started while the company had no AI set up does not go to AI after a key is added, reanalyse included.
 */
export async function proctoringConsentHeld(tx: Prisma.TransactionClient, attempt: { proctoringConsentId: string | null }): Promise<boolean> {
  if (!attempt.proctoringConsentId) return false;
  const row = await tx.candidateConsent.findFirst({ where: { id: attempt.proctoringConsentId, purpose: 'proctoring', withdrawnAt: null }, select: { id: true, noticeId: true } });
  if (!row) return false;
  const notice = await tx.consentNotice.findFirst({ where: { id: row.noticeId, purpose: 'proctoring' }, select: { text: true } });
  return notice?.text.split('\n').some((line) => line.startsWith(`${AI_REVIEW_ROW}: `)) ?? false;
}
