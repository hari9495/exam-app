'use client';

import { useRouter } from 'next/navigation';
import { richTextIsEmpty, useToast } from '@yukthix/ui';
import { MobileProbationReviewScreen, ProbationQueue, type LiveProbation } from '@yukthix/ui/frame';
import type { ProbationRow } from '@yukthix/ui/workforce';
import { todayIst, useYxPermissions, loadState } from '../../../../../lib/yx-org';
import { usePeople } from '../../../../../lib/yx-people';
import { useLifeWrite } from '../../../../../lib/yx-lifecycle';
import { useScope } from '../../../../../lib/yx-shell';
import { usePhone } from '../../../../../lib/yx-phone';
import { probationRows, RATING_SCORE } from '../../../../../lib/yx-onboarding';

const id = encodeURIComponent;
const day = (iso: string) => new Date(`${iso}T00:00:00`);

// People › Probation (PPL-16 / PPL-17, design audit step 3; M01 §3.4, YX-LC-01): the designed queue. The direct manager
// reviews (confirm for approval, extend, or recommend ending: lifecycle 6c); HR decides an escalated review with the same
// form (PPL-16). The API checks every call.
export default function YxProbationPage() {
  const router = useRouter();
  const { toast } = useToast();
  const perms = useYxPermissions();
  // The company chosen in the top bar scopes the queue, as on the Directory.
  const { scope } = useScope();
  const list = usePeople<{ today: string; rows: ProbationRow[] }>(`/probations${scope.entity ? `?legalEntityId=${encodeURIComponent(scope.entity)}` : ''}`);
  const lifeWrite = useLifeWrite();
  const rows = list.data?.rows ?? [];
  const nameOf = (employeeId: string) => rows.find((r) => r.employeeId === employeeId)?.name ?? 'them';
  const hr = perms.has('employee.profile.view');
  const phone = usePhone();
  const live: LiveProbation = {
    state: loadState(list),
    onRetry: () => void list.refetch(),
    canDecide: perms.has('employee.change.manage'),
    onReview: async (employeeId, outcome, months, draft) => {
      // Answer 3328: both boxes are the editor (HTML); the improvement points follow the comments under their own heading.
      const improve = outcome === 'extend' && !richTextIsEmpty(draft.improve) ? draft.improve : '';
      const comments = improve ? `${draft.comments}<p><strong>To improve:</strong></p>${improve}` : draft.comments;
      await lifeWrite('POST', `/lifecycle/probations/${id(employeeId)}/review`, { outcome, comments, ...(months ? { months } : {}), ...(draft.rating ? { rating: RATING_SCORE[draft.rating] } : {}) });
      await list.refetch();
      const name = nameOf(employeeId);
      toast({ tone: 'success', title: outcome === 'confirm' ? `${name}'s confirmation sent to HR for approval` : outcome === 'extend' ? `${name}'s probation extended by ${months} month${months === 1 ? '' : 's'}` : `Your recommendation for ${name} sent to HR` });
    },
    onOpenApproval: () => router.push('/yx/people/changes'),
  };
  const queue = { rows: probationRows(rows), today: day(list.data?.today ?? todayIst()), persona: hr ? ('hr' as const) : ('mgr' as const) };
  // T2-H: on a phone, the designed Requests › Team › Probation review screen with the same queue and review call.
  return phone ? <MobileProbationReviewScreen live={{ ...queue, live }} /> : <ProbationQueue {...queue} live={live} />;
}
