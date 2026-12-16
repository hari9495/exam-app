'use client';

import { useParams, useRouter } from 'next/navigation';
import { QaSessionScreen, type LiveAsk, type LiveQaSession } from '@yukthix/ui/engage';
import { engageState, useEngage, useEngageWrite } from '../../../../../../lib/yx-engage';

const id = encodeURIComponent;

// Engage › Ask leadership › a session (answer 3319 (4)): questions, upvotes, HR's answers.
export default function YxAskSessionPage() {
  const router = useRouter();
  const { id: raw } = useParams<{ id: string }>();
  const q = useEngage<{ session: LiveQaSession; canAnonymous: boolean; canManage: boolean; blockedWords: string[]; questions: LiveAsk[] }>(`/my/qa/${id(raw)}`);
  const write = useEngageWrite();
  const state = engageState(q);
  const notFound = (q.error as { status?: number } | null)?.status === 404 || (q.error as { status?: number } | null)?.status === 400;
  return (
    <QaSessionScreen
      live={{
        state: notFound ? 'not-found' : state === 'no-access' ? 'error' : state,
        onRetry: () => void q.refetch(),
        session: q.data?.session ?? null,
        questions: q.data?.questions ?? [],
        canAnonymous: q.data?.canAnonymous ?? false,
        canManage: q.data?.canManage ?? false,
        blockedWords: q.data?.blockedWords ?? [],
        onAsk: (input) => write<{ state: 'published' | 'held' }>('POST', `/my/qa/${id(raw)}/questions`, input),
        onVote: (a) => write('POST', `/my/asks/${id(a)}/vote`),
        onRespond: (a, status, reply) => write('PUT', `/moderation/asks/${id(a)}`, { status, reply }),
        onModerate: (a, action) => write('POST', `/moderation/asks/${id(a)}/state`, { action }),
        onBack: () => router.push('/yx/engage/ask'),
      }}
    />
  );
}
