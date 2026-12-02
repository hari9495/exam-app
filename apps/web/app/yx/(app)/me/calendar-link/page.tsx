'use client';

import { CalendarLinkScreen } from '@yukthix/ui/frame';
import { API_BASE, apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { timeState, useTime, useTimeWrite } from '../../../../../lib/yx-time';
import { usePhone } from '../../../../../lib/yx-phone';

// Me › Calendar link (PPL-52, tier 3 item 90, answer 2748): my private, read-only calendar feed (ICS) with my approved
// leave, holidays, 1:1s and training. The link is shown once when made; a new link stops the old one; it can be turned
// off. The company can turn calendar links off (Settings › Leave). Not while acting for someone else (the API refuses).
export default function YxCalendarLinkPage() {
  const q = useTime<{ enabled: boolean; link: { createdAt: string } | null }>('/me/calendar-feed');
  const write = useTimeWrite();
  const { accessToken } = useAuth();
  const phone = usePhone();
  const state = timeState(q);
  return (
    <CalendarLinkScreen
      phone={Boolean(phone)}
      live={{
        state: state === 'no-access' ? 'error' : state,
        onRetry: () => void q.refetch(),
        enabled: q.data?.enabled ?? true,
        link: q.data?.link ?? null,
        onMake: async () => {
          const out = await write<{ path: string; regenerated: boolean }>('/me/calendar-feed', 'POST');
          return { url: `${API_BASE}${out.path}`, regenerated: out.regenerated };
        },
        onTurnOff: async () => {
          await apiFetch('/time/me/calendar-feed', { method: 'DELETE' }, accessToken ?? undefined);
          await q.refetch();
        },
      }}
    />
  );
}
