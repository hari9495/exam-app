'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RecognitionWallScreen, type FeedComment, type WallKudos } from '@yukthix/ui/engage';
import { engageState, useEngage, useEngageWrite } from '../../../../../lib/yx-engage';
import { useAuth } from '../../../../../lib/auth-context';
import { apiFetch } from '../../../../../lib/api-client';

const id = encodeURIComponent;

// Engage › Recognition: the designed ENG-09 wall with `live` (batch G2 item 73, badges only: no leaderboard).
export default function YxRecognitionPage() {
  const router = useRouter();
  const [value, setValue] = useState<string | null>(null);
  const wall = useEngage<{ values: { value: string; count: number }[]; total: number; kudos: WallKudos[] }>(`/my/kudos${value ? `?value=${encodeURIComponent(value)}` : ''}`);
  const write = useEngageWrite();
  const { accessToken } = useAuth();
  const state = engageState(wall);
  return (
    <RecognitionWallScreen
      live={{
        state: state === 'no-access' ? 'error' : state,
        onRetry: () => void wall.refetch(),
        now: new Date(),
        values: wall.data?.values ?? [],
        total: wall.data?.total ?? 0,
        kudos: wall.data?.kudos ?? [],
        value,
        onValue: setValue,
        onGive: () => router.push('/yx/engage/recognition/give'),
        onLike: (k) => write('POST', `/my/posts/${id(k)}/like`),
        // A kudos is a post: its comments are the same thread as in the feed.
        loadComments: (k) => apiFetch(`/engage/my/posts/${id(k)}/comments`, {}, accessToken ?? undefined) as Promise<FeedComment[]>,
        onComment: (k, body) => write<{ held: boolean }>('POST', `/my/posts/${id(k)}/comments`, { body }),
        onReportComment: (c) => write('POST', `/my/comments/${id(c)}/report`),
      }}
    />
  );
}
