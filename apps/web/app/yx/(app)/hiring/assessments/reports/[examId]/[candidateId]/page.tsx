'use client';

import { useParams, useRouter } from 'next/navigation';
import { ScoreReportScreen } from '@yukthix/ui/assessments';
import { useApi, useApiWrite } from '../../../../../../../../lib/yx-hiring';
import { apiFetch } from '../../../../../../../../lib/api-client';
import { useAuth } from '../../../../../../../../lib/auth-context';
import { useYxPermissions } from '../../../../../../../../lib/yx-org';
import { loadState, scoreReport, type CandidateDetailResponse } from '../../../../../../../../lib/yx-assessments';

// Assessments AS-2 › Score report (PRC-06): one candidate's result on one test, from the older report. Results readers
// only, and a Hiring manager only for candidates of their own jobs (AS-0, answer 2004: another job's candidate is 404).
// Raw marks for test writers; everyone else the score. A held result says so (its evidence is kept, answer 2008).
// Answer 3218 (W-022d): release or hold this one result (exam:manage or asmt.evaluate; releasing asks for the second
// factor again), and test writers download a passing candidate's certificate.
export default function YxScoreReportPage() {
  const { examId, candidateId } = useParams<{ examId: string; candidateId: string }>();
  const perms = useYxPermissions();
  const write = useApiWrite();
  const { accessToken } = useAuth();
  const report = useApi<CandidateDetailResponse>(`/exams/${examId}/candidates/${candidateId}/report`);
  const exam = useApi<{ title: string; passCriteriaPercent: number; certificatesEnabled?: boolean }>(`/exams/${examId}`);
  const attempt = report.data?.attemptId;
  const decides = Boolean(attempt) && (perms.has('exam:manage' as never) || perms.has('asmt.evaluate' as never));
  const router = useRouter();
  const reviewId = report.data?.integrityReviewId;
  const reviews = perms.has('asmt.proctor' as never) || perms.has('asmt.evaluate' as never) || perms.has('exam:manage' as never);
  const set = (state: 'release' | 'hold') => async () => void (await write('POST', `/attempts/${attempt}/results/${state}`, {}));
  return (
    <ScoreReportScreen
      live={{
        state: report.isError || exam.isError ? 'error' : loadState({ isLoading: report.isLoading || exam.isLoading, isError: false }),
        onRetry: () => void Promise.all([report.refetch(), exam.refetch()]),
        viewer: perms.has('exam:manage' as never) ? 'owner' : 'recruiter',
        testTitle: exam.data?.title ?? '',
        passMark: exam.data?.passCriteriaPercent ?? 0,
        report: report.data ? scoreReport(report.data) : null,
        onRelease: decides ? set('release') : undefined,
        onHold: decides ? set('hold') : undefined,
        onCertificate:
          attempt && exam.data?.certificatesEnabled && perms.has('exam:manage' as never)
            ? async () => {
                const { url } = (await apiFetch(`/attempts/${attempt}/certificate`, {}, accessToken ?? undefined)) as { url: string };
                window.open(url, '_blank', 'noopener');
              }
            : undefined,
        onOpenReview: reviewId && reviews ? () => router.push(`/yx/hiring/assessments/integrity/${reviewId}`) : undefined,
      }}
    />
  );
}
