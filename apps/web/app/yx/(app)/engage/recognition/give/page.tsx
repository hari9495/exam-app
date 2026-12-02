'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GiveKudosScreen, type KudosOptions, type LiveGiveKudos } from '@yukthix/ui/engage';
import { MobileKudosScreen } from '@yukthix/ui/frame';
import { useEngage, useEngageWrite } from '../../../../../../lib/yx-engage';
import { usePhone } from '../../../../../../lib/yx-phone';

// Engage › Recognition › Give kudos: the designed ENG-08 sheet with `live` (batch G2 item 73, badges only). The API
// checks the people, the value, the badge and the blocked words again.
export default function YxGiveKudosPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const options = useEngage<KudosOptions>(`/my/kudos/options${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const feed = useEngage<{ blockedWords: string[] }>('/my/feed');
  const write = useEngageWrite();
  const phone = usePhone();
  const live: LiveGiveKudos = {
    options: options.data ?? null,
    onSearch: setQ,
    blockedWords: feed.data?.blockedWords ?? [],
    onSend: (input) => write<{ held: boolean }>('POST', '/my/kudos', input),
    onClose: () => router.push('/yx/engage/recognition'),
  };
  // T2-H: on a phone, the designed Home › Give kudos screen with the same options and send.
  return phone ? <MobileKudosScreen live={live} /> : <GiveKudosScreen live={live} />;
}
