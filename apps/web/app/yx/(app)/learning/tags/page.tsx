'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { TagsScreen, type TaggedItem } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { useCompanyTags } from '../../../../../lib/yx-learning';

// Answer 3310 (8): Learning › Tags: the help articles, courses, policies and company documents under a tag that I may open.
export default function YxTagsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { accessToken } = useAuth();
  const [tagId, setTagId] = useState<string | null>(params?.get('tag') ?? null);
  const tags = useCompanyTags();
  const items = useQuery<{ items: TaggedItem[] }>({ queryKey: ['tags', 'items', tagId], queryFn: () => apiFetch(`/content-tags/${encodeURIComponent(tagId!)}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && tagId), retry: false });
  return (
    <TagsScreen
      live={{
        state: tags.isError ? 'error' : tags.data ? 'ready' : 'loading',
        onRetry: () => void tags.refetch(),
        tags: tags.data ?? [],
        tagId,
        onTag: (id) => {
          setTagId(id);
          if (id) void items.refetch();
        },
        items: items.data?.items ?? null,
        itemsState: items.isError ? 'error' : items.data ? 'ready' : 'loading',
        onOpen: (item) => router.push(item.href),
      }}
    />
  );
}
