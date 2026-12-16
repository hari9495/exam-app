'use client';

import { useRouter } from 'next/navigation';
import { SavedScreen, type SavedItem } from '@yukthix/ui/frame';
import { loadState } from '../../../../../lib/yx-org';
import { useLearning, useLearningWrite } from '../../../../../lib/yx-learning';
import { learnState } from '../my-learning';

// Answer 3310 (4): Learning › Saved: the help articles, policies and courses I saved to read again.
export default function YxSavedPage() {
  const router = useRouter();
  const saved = useLearning<SavedItem[]>('/saved');
  const write = useLearningWrite();
  return (
    <SavedScreen
      live={{
        state: learnState(loadState(saved)),
        onRetry: () => void saved.refetch(),
        items: saved.data ?? [],
        onOpen: (item) => router.push(item.href),
        onUnsave: (item) => write('PUT', '/saved', { kind: item.kind, refId: item.id, saved: false }),
      }}
    />
  );
}
