'use client';

import { useParams } from 'next/navigation';
import { MobileTeamMemberScreen, type TeamMemberSummary } from '@yukthix/ui/frame';
import { usePhoneLanding } from '../../../../../../lib/yx-phone';
import { useTime } from '../../../../../../lib/yx-time';

// 2995 Home › Team › a person (phone): the manager's summary of one person in their reporting line (GET
// /time/team/:employeeId/summary; anyone else gets 404, shown as "not in your team"). No pay or personal fields. On a
// desk there is no designed summary yet: My team is the page.
export default function YxTeamMemberPage() {
  const employeeId = String(useParams()?.employeeId ?? '');
  const phone = usePhoneLanding('/yx/people/team');
  const q = useTime<TeamMemberSummary>(phone && employeeId ? `/team/${encodeURIComponent(employeeId)}/summary` : null);
  if (!phone) return null;
  const status = (q.error as { status?: number } | null)?.status;
  const state = q.isError ? (status === 404 ? 'not-found' : 'error') : q.data ? 'ready' : 'loading';
  return <MobileTeamMemberScreen live={{ state, onRetry: () => void q.refetch(), data: q.data ?? null }} />;
}
