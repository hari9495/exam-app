'use client';

import { useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { SurveyBuilderScreen, type LiveSurveyBuilder, type SurveyInput } from '@yukthix/ui/engage';
import { engageState, useEngage, useEngageWrite } from '../../../../../../lib/yx-engage';
import { apiFetch } from '../../../../../../lib/api-client';
import { useAuth } from '../../../../../../lib/auth-context';

// Engage › Surveys › New / edit a draft: the designed ENG-04 builder with `live` (batch G2 item 74). Launch locks the
// survey and invites the audience; the API checks the key, the anonymity rule, the dates and the questions again.
export default function YxSurveyBuilderPage() {
  const router = useRouter();
  const { id } = useParams<{ id?: string }>();
  const options = useEngage<NonNullable<LiveSurveyBuilder['options']>>('/surveys/options');
  const draft = useEngage<SurveyInput & { id: string; status: string }>(id ? `/surveys/${encodeURIComponent(id)}` : null);
  const write = useEngageWrite();
  const state = engageState(options, ...(id ? [draft] : []));
  // A manager (no company survey key) or a failed load gets its own state, not an endless skeleton.
  const failed = state === 'no-access' || state === 'error' ? { state, onRetry: () => void Promise.all([options.refetch(), draft.refetch()]) } : {};
  const { accessToken } = useAuth();
  // A read, so not through write(): that refreshes every Engage view on each audience change.
  const countAudience = useCallback(
    async (a: { locationIds: string[]; departmentIds: string[]; groupIds: string[] }) => ((await apiFetch('/engage/surveys/reach', { method: 'POST', body: JSON.stringify(a) }, accessToken ?? undefined)) as { count: number }).count,
    [accessToken],
  );
  if (id && !draft.data) return <SurveyBuilderScreen live={{ ...failed, options: null, today: new Date(), onSave: async () => ({ id: '' }), onLaunch: async () => ({ invited: 0 }), onDone: () => undefined }} />;
  return (
    <SurveyBuilderScreen
      // Remount once the options arrive, so a new survey starts with the pulse starters and the company's smallest group.
      key={draft.data?.id ?? (options.data ? 'new' : 'loading')}
      live={{
        ...failed,
        countAudience,
        options: options.data ?? null,
        initial: draft.data,
        today: new Date(),
        onSave: (input, sid) => (sid ? write<{ id: string }>('PUT', `/surveys/${encodeURIComponent(sid)}`, input) : write<{ id: string }>('POST', '/surveys', input)),
        onLaunch: (sid) => write<{ invited: number }>('POST', `/surveys/${encodeURIComponent(sid)}/launch`),
        onDone: () => router.push('/yx/engage/surveys'),
      }}
    />
  );
}
