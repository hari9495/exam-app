'use client';

import { useRouter } from 'next/navigation';
import { QaSessionsScreen, type LiveQaSession } from '@yukthix/ui/engage';
import { engageState, useEngage, useEngageWrite } from '../../../../../lib/yx-engage';

// Engage › Ask leadership (answer 3319 (4)): the ENG-14 sessions; engage.announce plans them.
export default function YxAskLeadershipPage() {
  const router = useRouter();
  const q = useEngage<{ canPlan: boolean; sessions: LiveQaSession[] }>('/my/qa');
  const write = useEngageWrite();
  const state = engageState(q);
  return (
    <QaSessionsScreen
      live={{
        state: state === 'no-access' ? 'error' : state,
        onRetry: () => void q.refetch(),
        sessions: q.data?.sessions ?? [],
        canPlan: q.data?.canPlan ?? false,
        onCreate: q.data?.canPlan ? (s) => write('POST', '/announcements/qa', s) : undefined,
        onOpen: (s) => router.push(`/yx/engage/ask/${encodeURIComponent(s)}`),
      }}
    />
  );
}
