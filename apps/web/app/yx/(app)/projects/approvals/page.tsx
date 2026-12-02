'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TimesheetApprovalsPhone, TimesheetApprovalsScreen, type LiveApprovalsData, type LiveTimesheetApprovals, type NotSentPerson } from '@yukthix/ui/hiring';
import { usePhone } from '../../../../../lib/yx-phone';
import { apiFetch } from '../../../../../lib/api-client';
import { useAuth } from '../../../../../lib/auth-context';
import { loadState } from '../../../../../lib/yx-org';
import { useTimeDownload } from '../../../../../lib/yx-time';

// Projects › Timesheet approvals (PRJ-02), Projects P-2 (answers 1406, 1407, 1442): the lines waiting for me, by
// project and week. The API lets each person decide only the lines they approve.
export default function YxTimesheetApprovalsPage() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const data = useQuery<LiveApprovalsData>({ queryKey: ['projects', '/line-approvals'], queryFn: () => apiFetch('/time/line-approvals', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  // Batch D answer 2535: people on my projects with weeks not sent (empty unless I manage a project).
  const notSent = useQuery<{ people: NotSentPerson[] }>({ queryKey: ['projects', '/line-approvals/not-sent'], queryFn: () => apiFetch('/time/line-approvals/not-sent', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const post = async (path: string, body: unknown) => {
    try {
      await apiFetch(`/time/line-approvals/${path}`, { method: 'POST', body: JSON.stringify(body) }, accessToken ?? undefined);
    } finally {
      // The menu's count and the list follow (both under ['projects']).
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
    }
  };
  const state = loadState(data);
  const phone = usePhone();
  const download = useTimeDownload();
  const live: LiveTimesheetApprovals = {
    state: state === 'no-access' ? 'no-access' : state === 'error' ? 'error' : state === 'loading' ? 'loading' : 'ready',
    onRetry: () => void data.refetch(),
    data: data.data ?? null,
    onDecide: (decisions) => post('decide', { decisions }),
    onBulk: (items) => post('bulk', { items }),
    // Tier 3 item 94: a file on the person's week (the API checks I approve that week).
    onOpenFile: (sheetId, f) => download(`/timesheets/${encodeURIComponent(sheetId)}/files/${encodeURIComponent(f.id)}`, f.name),
    notSent: { state: notSent.isError ? 'error' : notSent.data ? 'ready' : 'loading', data: notSent.data ?? null, onRetry: () => void notSent.refetch(), onRemind: (employeeId) => post(`not-sent/${encodeURIComponent(employeeId)}/remind`, {}) },
  };
  // T2-H (items 95): on a phone, the designed one-week-at-a-time cards with the same decide call.
  return phone ? <TimesheetApprovalsPhone groups={[]} live={live} /> : <TimesheetApprovalsScreen live={live} />;
}
