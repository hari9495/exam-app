'use client';

import { IdReviewQueueScreen, type LiveIdReviewItem } from '@yukthix/ui/assessments';
import { useApi, useApiWrite } from '../../../../../../lib/yx-hiring';
import { useYxPermissions } from '../../../../../../lib/yx-org';
import { useAuth } from '../../../../../../lib/auth-context';

// Proctoring part 3 (PRC-24 queue; answers 3195, 3196, 3222): manual identity checks candidates asked for. One reviewer
// clears; refusing is proposed by one and confirmed or sent back by another (the second factor again). Nothing about
// the person's ID is kept, so the queue has no document number, face score or stored photo.
export default function YxIdReviewPage() {
  const perms = useYxPermissions();
  const { impersonating, actingSuperAdmin } = useAuth();
  const q = useApi<LiveIdReviewItem[]>('/asmt/id-reviews');
  const write = useApiWrite();
  const can = (perms.has('asmt.proctor') || perms.has('exam:manage')) && !impersonating && !actingSuperAdmin;
  const post = (id: string, step: string, reason?: string) => write('POST', `/asmt/id-reviews/${id}/${step}`, reason === undefined ? {} : { reason }).then(() => undefined);
  return (
    <IdReviewQueueScreen
      live={{
        state: q.isError ? 'error' : q.isLoading ? 'loading' : 'ready',
        onRetry: () => void q.refetch(),
        items: q.data ?? [],
        ...(can
          ? {
              onClear: (id, reason) => post(id, 'clear', reason),
              onPropose: (id, reason) => post(id, 'propose-refusal', reason),
              onConfirm: (id) => post(id, 'confirm-refusal'),
              onSendBack: (id, reason) => post(id, 'send-back', reason),
              // Answer 3221: phone check-ins only (the screen offers it on those).
              onAskAgain: (id, reason) => post(id, 'ask-again', reason),
            }
          : {}),
      }}
    />
  );
}
