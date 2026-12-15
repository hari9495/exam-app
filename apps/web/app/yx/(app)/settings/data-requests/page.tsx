'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@yukthix/ui';
import { DsarScreen, type LiveDsarRow } from '@yukthix/ui/frame';
import { payState } from '../../../../../lib/yx-pay';
import { usePrivacy, usePrivacyWrite } from '../../../../../lib/yx-privacy';
import { useYxPermissions } from '../../../../../lib/yx-org';

// DSAR part 1 (PLT-27): the privacy officer's data requests, for privacy.request.handle in their scope.
export default function YxDataRequestsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const perms = useYxPermissions();
  const list = usePrivacy<{ enabled: boolean; today: string; rows: LiveDsarRow[] }>('/data-requests');
  const [q, setQ] = useState('');
  const people = usePrivacy<{ id: string; name: string; kind: string }[]>(q.trim().length >= 2 ? `/data-requests/people?q=${encodeURIComponent(q.trim())}` : null);
  const write = usePrivacyWrite();
  return (
    <DsarScreen
      view="list"
      rows={[]}
      live={{
        state: payState(list),
        onRetry: () => void list.refetch(),
        enabled: list.data?.enabled ?? false,
        today: list.data?.today ?? '',
        rows: list.data?.rows ?? [],
        onOpen: (id) => router.push(`/yx/settings/data-requests/${encodeURIComponent(id)}`),
        // The second person who only decides (approve key) opens requests but logs none.
        ...(perms.has('privacy.request.handle') && {
          onLog: async (input) => {
            const made = await write<{ id: string; ref: string }>('/data-requests', input);
            toast({ tone: 'success', title: `${made.ref} logged`, description: 'The person confirms it is theirs, signed in, before the clock starts.' });
          },
        }),
        people: people.data ?? [],
        onSearchPeople: setQ,
        ...(perms.has('org.settings.manage') ? { onSettings: () => router.push('/yx/settings/people/directory-and-privacy') } : {}),
      }}
    />
  );
}
