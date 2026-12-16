'use client';

import { IdeasScreen, type LiveAsk } from '@yukthix/ui/engage';
import { engageState, useEngage, useEngageWrite } from '../../../../../lib/yx-engage';

const id = encodeURIComponent;

// Engage › Ideas (answer 3319 (3)): the ENG-13 ideas box; HR (engage.moderate) sets statuses and replies.
export default function YxIdeasPage() {
  const q = useEngage<{ canAnonymous: boolean; canManage: boolean; blockedWords: string[]; ideas: LiveAsk[] }>('/my/ideas');
  const write = useEngageWrite();
  const state = engageState(q);
  return (
    <IdeasScreen
      live={{
        state: state === 'no-access' ? 'error' : state,
        onRetry: () => void q.refetch(),
        ideas: q.data?.ideas ?? [],
        canAnonymous: q.data?.canAnonymous ?? false,
        canManage: q.data?.canManage ?? false,
        blockedWords: q.data?.blockedWords ?? [],
        onSubmit: (input) => write<{ state: 'published' | 'held' }>('POST', '/my/ideas', input),
        onVote: (a) => write('POST', `/my/asks/${id(a)}/vote`),
        onRespond: (a, status, reply) => write('PUT', `/moderation/asks/${id(a)}`, { status, reply }),
        onModerate: (a, action) => write('POST', `/moderation/asks/${id(a)}/state`, { action }),
      }}
    />
  );
}
