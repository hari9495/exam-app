import type { Prisma } from '@prisma/client';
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

/** Pictures or screenshots go to the AI model on this test. */
export const aiReviewOn = (c: ExamProctoringConfig) => c.webcamAiAnalysisEnabled || c.screenCaptureEnabled;

export function consentRows(c: ExamProctoringConfig, ai: AiReviewer, faceMatching: boolean): ConsentRow[] {
  const sent = [c.webcamAiAnalysisEnabled ? 'webcam pictures' : null, c.screenCaptureEnabled ? 'screenshots' : null].filter(Boolean).join(' and ');
  const where = ai.country ? `${ai.name} (${ai.country})` : `${ai.name} (country not stated by your company)`;
  return [
    { what: 'Camera', how: c.webcamEnabled ? 'Snapshots and checks that your face is in view' : 'Not used for this test', on: c.webcamEnabled },
    { what: 'Screen', how: c.screenCaptureEnabled ? 'Screenshots of your whole screen about every minute, and when a rule is broken' : 'Not recorded', on: c.screenCaptureEnabled },
    ...(aiReviewOn(c)
      ? [{ what: 'AI review', how: `Your ${sent} are checked by an AI model from ${where}. A person reviews every flag before anything is decided.`, on: true }]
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

/** The notice text stored with the agreement: every row as the candidate read it. */
export const consentText = (rows: readonly ConsentRow[]) => rows.map((r) => `${r.what}: ${r.how}`).join('\n');

/**
 * Records the agreement: the latest 'proctoring' notice when its text is the same, else a new version of it; then the
 * candidate's consent row. Returns the consent id (kept on the attempt).
 */
export async function recordProctoringConsent(tx: Prisma.TransactionClient, organizationId: string, candidateId: string, text: string): Promise<string> {
  const latest = await tx.consentNotice.findFirst({ where: { organizationId, purpose: 'proctoring' }, orderBy: { version: 'desc' } });
  const notice = latest && latest.text === text ? latest : await tx.consentNotice.create({ data: { organizationId, purpose: 'proctoring', version: (latest?.version ?? 0) + 1, text } });
  const row = await tx.candidateConsent.create({ data: { organizationId, candidateId, noticeId: notice.id, purpose: 'proctoring', version: notice.version, source: 'assessment' } });
  return row.id;
}

/** Answer 3193: no webcam or screen AI review runs on an attempt without its recorded, unwithdrawn agreement. */
export async function proctoringConsentHeld(tx: Prisma.TransactionClient, attempt: { proctoringConsentId: string | null }): Promise<boolean> {
  if (!attempt.proctoringConsentId) return false;
  const row = await tx.candidateConsent.findFirst({ where: { id: attempt.proctoringConsentId, purpose: 'proctoring', withdrawnAt: null }, select: { id: true } });
  return row !== null;
}
