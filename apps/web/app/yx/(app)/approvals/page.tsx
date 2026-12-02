'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@yukthix/ui';
import { ChannelLinksCard, type ApprovalHistory, type ApprovalTask, type ChannelLinkView, type PickOption } from '@yukthix/ui/desk';
import { ApprovalsInboxPhone, ApprovalsInboxScreen, type LiveApprovals } from '@yukthix/ui/frame';
import { apiFetch } from '../../../../lib/api-client';
import { useAuth } from '../../../../lib/auth-context';
import { decidedRow, profileRows, sentRow, teamRow, waitingRow, type TeamDecision } from '../../../../lib/yx-approvals';
import { useYxPermissions } from '../../../../lib/yx-org';
import { usePeople } from '../../../../lib/yx-people';
import type { ProfileRequest } from '@yukthix/ui/access';
import { useLiveDelegation } from '../../../../lib/yx-delegation';
import { usePhone } from '../../../../lib/yx-phone';
import { useTimeDownload } from '../../../../lib/yx-time';

// Approvals (PLT-04, the designed inbox; P03 shared screen, M14 SD-2.05): what waits for me and what was delegated to
// me, bulk approve, what I sent, the team's decisions, and who approves for me while I am away. No permission key: the
// API returns only the person's own tasks, requests, delegations and the decisions on requests they hold.
function Approvals() {
  const { accessToken } = useAuth();
  // ?request=<id>: a notice or email pointed at one request; it opens in the side panel.
  const focus = useSearchParams()?.get('request') ?? null;
  const token = accessToken ?? undefined;
  const qc = useQueryClient();
  const { toast } = useToast();
  const delegation = useLiveDelegation();
  const get = <T,>(path: string) => ({ queryKey: ['workflow', path], queryFn: () => apiFetch(`/workflow${path}`, {}, token) as Promise<T>, enabled: Boolean(token), retry: false });
  const tasks = useQuery(get<ApprovalTask[]>('/approvals/inbox'));
  // T2-E 50 (answer 2873): "Decided by me" over 30 days, 3 months (the default) or 12 months.
  const [days, setDays] = useState<30 | 90 | 365>(90);
  const history = useQuery(get<ApprovalHistory>(`/approvals/history?days=${days}`));
  const team = useQuery(get<TeamDecision[]>('/approvals/team-history'));
  // SD-2.06: linked chat apps, and (local demo only) the cards they were sent.
  const links = useQuery(get<ChannelLinkView>('/channel-links'));
  const sent = useQuery({ ...get<{ provider: string; at: string; title: string; url: string | null }[]>('/channel-links/sent'), enabled: Boolean(token && links.data?.typedLinksAllowed), refetchInterval: 15_000 });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['workflow'] });
    void qc.invalidateQueries({ queryKey: ['yx', 'workspace', 'counts'] }); // the side-menu Approvals count follows at once
  };
  const post = (path: string, body: unknown) => apiFetch(`/workflow${path}`, { method: 'POST', body: JSON.stringify(body) }, token);
  // Keka ideas: identity and bank changes waiting for HR (their own kind in the list; decided on their own page).
  const perms = useYxPermissions();
  const profile = usePeople<{ rows: ProfileRequest[] }>(perms.has('employee.identity.approve') ? '/profile-requests?status=pending' : null);
  const waiting = [...(tasks.data ?? []).map((t) => waitingRow(t)), ...profileRows(profile.data?.rows ?? [])];
  // Answers 2500 to 2502: HR with workflow.approvals.oversee sees everyone's pending in scope; anyone may move their own.
  const oversee = perms.has('workflow.approvals.oversee');
  const everyone = useQuery({ ...get<ApprovalTask[]>('/approvals/everyone'), enabled: Boolean(token) && oversee });
  const [q, setQ] = useState('');
  const found = useQuery(get<PickOption[]>(`/people?q=${encodeURIComponent(q)}`));
  const openId = focus ? waiting.find((r) => tasks.data?.find((t) => t.taskId === r.id)?.requestId === focus)?.id : undefined;
  const phone = usePhone();
  const download = useTimeDownload();
  const live: LiveApprovals = {
    today: new Date(new Date().toDateString()),
    decidedDays: days,
    onDecidedDays: setDays,
    onRetry: () => void tasks.refetch(),
    // 3012: a timesheet week's files, for its approver (the same check and open call as Projects › Timesheet approvals).
    files: {
      load: (row) => (row.subject?.type === 'timesheet' ? (apiFetch(`/time/timesheets/${encodeURIComponent(row.subject.id)}/files`, {}, token) as Promise<{ files: { id: string; name: string; scanStatus: string }[] }>).then((x) => x.files) : null),
      open: (row, f) => download(`/timesheets/${encodeURIComponent(row.subject!.id)}/files/${encodeURIComponent(f.id)}`, f.name),
    },
    onDecide: async (row, decision, reason) => {
      await post(`/approvals/tasks/${encodeURIComponent(row.id)}/decide`, { decision, ...(reason ? { reason } : {}) });
      await refresh();
    },
    onBulkApprove: async (rows) => {
      const out = (await post('/approvals/tasks/decide', { taskIds: rows.map((r) => r.id), decision: 'approve' })) as { results: { taskId: string; ok: boolean; message?: string }[] };
      await refresh();
      return out.results.filter((x) => !x.ok).map((x) => ({ id: x.taskId, message: x.message ?? 'Not approved.' }));
    },
    // Answer 2503: one reason for all, which every requester sees; the server checks each request again.
    onBulkReject: async (rows, reason) => {
      const out = (await post('/approvals/tasks/decide', { taskIds: rows.map((r) => r.id), decision: 'reject', reason })) as { results: { taskId: string; ok: boolean; message?: string }[] };
      await refresh();
      return out.results.filter((x) => !x.ok).map((x) => ({ id: x.taskId, message: x.message ?? 'Not decided.' }));
    },
    reassign: {
      people: (found.data ?? []).map((p) => ({ id: p.id, name: p.label })),
      onFindPeople: setQ,
      onReassign: async (row, toUserId, reason) => {
        await post(`/approvals/tasks/${encodeURIComponent(row.id)}/reassign`, { toUserId, reason });
        await refresh();
      },
    },
    delegation,
    onDone: (text) => toast({ tone: 'success', title: text }),
    footer: (
      <ChannelLinksCard
        links={links.data}
        sent={sent.data ?? null}
        onAdd={async (provider, externalRef) => {
          await post('/channel-links', { provider, externalRef });
          await qc.invalidateQueries({ queryKey: ['workflow'] });
          toast({ tone: 'success', title: `${provider === 'teams' ? 'Microsoft Teams' : 'Slack'} linked. Approval cards go there too.` });
        }}
        onRemove={async (id) => {
          await apiFetch(`/workflow/channel-links/${encodeURIComponent(id)}`, { method: 'DELETE' }, token);
          await qc.invalidateQueries({ queryKey: ['workflow'] });
          toast({ tone: 'success', title: 'Unlinked. Approval cards no longer go to that app.' });
        }}
      />
    ),
  };
  // T2-H: on a phone, the designed approval cards with the same decide, bulk approve and reassign calls.
  if (phone) return <ApprovalsInboxPhone key={openId ?? 'list'} waiting={waiting} openId={openId} state={tasks.isLoading ? 'loading' : tasks.isError ? 'error' : 'ready'} live={live} />;
  return (
    <ApprovalsInboxScreen
      key={openId ?? 'list'}
      waiting={waiting}
      sent={(history.data?.sent ?? []).map(sentRow)}
      history={(team.data ?? []).map(teamRow)}
      everyone={oversee ? (everyone.data ?? []).map((t) => waitingRow(t, false)) : undefined}
      decided={(history.data?.decided ?? []).map(decidedRow)}
      openId={openId}
      state={tasks.isLoading ? 'loading' : tasks.isError ? 'error' : 'ready'}
      live={live}
    />
  );
}

export default function YxApprovalsPage() {
  return (
    <Suspense>
      <Approvals />
    </Suspense>
  );
}
