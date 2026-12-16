'use client';

import { ToastProvider } from '@yukthix/ui';
import { CandidateAppScreen, ResultAppealScreen, useCandidatePhone, type LiveResult } from '@yukthix/ui/assessments';
import { fileAsDataUri, useAttemptQuery, useCandidateBrand, useCandidateCertificate, useRunnerActions } from '../../../lib/hooks/useAttempt';
import { isAttemptStarted } from '../../../lib/types';

// AS-4a (PRC-27): the designed result page, live: released (only what the test shows) or held for review. AS-5 (answer
// 2012): an integrity decision with its appeal window, the appeal form and what became of the appeal.
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export default function CandidateResultPage() {
  const { data: current } = useAttemptQuery();
  const certificate = useCandidateCertificate();
  const brand = useCandidateBrand();
  const actions = useRunnerActions();
  // Answer 3336 (PRC-31): on a phone, the candidate app view of the same result.
  const phone = useCandidatePhone();
  const state = current && isAttemptStarted(current) ? current : null;
  const f = state?.feedback ?? null;
  const live: LiveResult = {
    brand,
    testName: state?.exam.title ?? 'Test',
    companyName: state?.organizationName ?? '',
    state: f?.status === 'held' ? 'held' : f?.status === 'invalidated' ? 'invalidated' : f?.status === 'settled' ? 'released' : 'pending',
    integrity: f?.integrity
      ? {
          verdict: f.integrity.verdict,
          sectionTitle: f.integrity.sectionTitle,
          reason: f.integrity.reason,
          decidedOn: day(f.integrity.decidedAt),
          appealUntil: f.integrity.appealUntil ? day(f.integrity.appealUntil) : null,
          canAppeal: f.integrity.canAppeal,
          appeal: f.integrity.appeal ? { status: f.integrity.appeal.status, sentOn: day(f.integrity.appeal.sentAt), decidedOn: f.integrity.appeal.decidedAt ? day(f.integrity.appeal.decidedAt) : null, reason: f.integrity.appeal.reason } : null,
          // Answer 2262: the flagged moments by time and the number of frames kept.
          evidence: f.integrity.evidence
            ? { ...f.integrity.evidence, moments: f.integrity.evidence.moments.map((m) => ({ at: new Date(m.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }), what: m.what })) }
            : undefined,
        }
      : null,
    // Answer 2264: one optional file goes with the appeal (the runtime checks its type and size again).
    onAppeal: async (text, file) => actions.sendAppeal(text, file ? { fileName: file.name, dataUri: await fileAsDataUri(file) } : null),
    passed: f?.passFail == null ? null : f.passFail === 'pass',
    percentage: f?.percentage ?? null,
    sections: f?.sections ?? null,
    onCertificate: f?.certificateAvailable
      ? async () => {
          const { url } = await certificate.mutateAsync();
          window.open(url, '_blank', 'noopener');
        }
      : undefined,
  };
  // The kit's toasts need their provider; the candidate layout has only the older one.
  return (
    <ToastProvider>
      {phone ? <CandidateAppScreen live={{ view: 'result', result: live }} /> : <ResultAppealScreen live={live} />}
    </ToastProvider>
  );
}
