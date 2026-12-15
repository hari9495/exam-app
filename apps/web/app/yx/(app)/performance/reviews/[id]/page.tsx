'use client';

import { useParams } from 'next/navigation';
import { ReviewAcknowledgeScreen, ReviewWorkspaceScreen, type Nominations, type PeerGroups, type ReviewDetail, PerfNoAccessScreen } from '@yukthix/ui/performance';
import { loadState } from '../../../../../../lib/yx-org';
import { perfState, usePerf, usePerfDownload, usePerfUpload, usePerfWrite, useReviewAssistant, refused } from '../../../../../../lib/yx-performance';

// One review. The employee's released review is PRF-06 (acknowledge, with a disagreement in the same step); every other
// view is the PRF-05 workspace (self, manager, former manager, skip-level, the chain above and HR). 360° nominations are
// the PRF-07 page, linked from the workspace ("Nominate reviewers"); the workspace shows the grouped answers.
export default function YxReviewPage() {
  const { id } = useParams<{ id: string }>();
  const base = `/reviews/${encodeURIComponent(id)}`;
  const review = usePerf<ReviewDetail>(base);
  const nominations = usePerf<Nominations>(`${base}/nominations`, Boolean(review.data && review.data.role !== 'other'));
  const peerOn = Boolean(nominations.data?.peer);
  const groups = usePerf<PeerGroups>(`${base}/peer-feedback`, peerOn);
  const canNominate = Boolean(nominations.data?.can.propose || nominations.data?.can.add);
  const write = usePerfWrite();
  const download = usePerfDownload();
  const upload = usePerfUpload();
  // PRF-05 / PRF-06: the review as this viewer sees it, as a PDF (the API decides and records the download).
  const onDownload = () => download(`${base}/pdf`, 'review.pdf');
  const r = review.data;
  // PRF-17: the assistant only for the review's current manager (the API answers 404 to anyone else).
  const assistant = useReviewAssistant(r?.role === 'manager' ? id : null);
  // PRF-15: once HR answered my disagreement, I may escalate it (the API says whether, and until when).
  const answered = Boolean(r?.role === 'employee' && r.released && (r.disagreements ?? []).some((d) => d.status !== 'open'));
  const escalation = usePerf<{ canEscalate: boolean; dispute: { ref: string } | null }>(`${base}/dispute`, answered);
  const escalate = escalation.data?.dispute
    ? { href: `/yx/performance/reviews/${encodeURIComponent(id)}/dispute`, label: `See your escalation ${escalation.data.dispute.ref}` }
    : escalation.data?.canEscalate
      ? { href: `/yx/performance/reviews/${encodeURIComponent(id)}/dispute`, label: 'Escalate the dispute' }
      : null;
  if (refused(review)) return <PerfNoAccessScreen title="Review" what="this review" grantedBy="HR" active="Reviews & cycles" persona="emp" />;
  if (r && r.role === 'employee' && r.released)
    return <ReviewAcknowledgeScreen live={{ review: r, onAcknowledge: (comment, disagreement) => write('POST', `${base}/acknowledge`, { comment, ...(disagreement ? { disagreement } : {}) }), onDisagree: (text) => write('POST', `${base}/disagree`, { text }), escalate, onDownload }} />;
  return (
    <ReviewWorkspaceScreen
      live={{
        state: perfState(loadState(review)),
        onRetry: () => void review.refetch(),
        review: r ?? null,
        peer: groups.data ?? null,
        onSave: (stage, input, submit) => (submit ? write('POST', `${base}/entries/${stage}/submit`, input) : write('PUT', `${base}/entries/${stage}`, input)),
        onSkip: (agree, text) => (agree ? write('POST', `${base}/skip/agree`, { comment: text }) : write('POST', `${base}/send-back`, { reason: text })),
        onReopen: (reason) => write('POST', `${base}/reopen`, { reason }),
        onAddOther: (employeeId) => write('POST', `${base}/other-reviewers`, { employeeId }),
        onHideKudos: (kudosId, hidden) => write('POST', `${base}/kudos/${encodeURIComponent(kudosId)}`, { hidden }),
        assistant,
        // PRF-07 page (builder 2): nominating 360° reviewers, when the cycle has them and I may nominate.
        nominateHref: peerOn && canNominate ? `/yx/performance/reviews/${encodeURIComponent(id)}/nominations` : null,
        onDownload,
        // 3306 (7): supporting files on my self review's goal answers.
        onSelfFile: (itemId, file) => upload(`${base}/self-files`, file, { itemId }),
        onOpenFile: (fileId) => download(`/supporting-files/${encodeURIComponent(fileId)}`, 'file'),
        onRemoveFile: (fileId) => write('DELETE', `/supporting-files/${encodeURIComponent(fileId)}`),
      }}
    />
  );
}
