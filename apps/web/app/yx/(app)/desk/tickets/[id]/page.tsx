'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  EscalateDialog,
  RequestPanel,
  ResolveDialog,
  TicketKbCard,
  TicketWorkspaceScreen,
  TicketWorkRail,
  type ArticleOption,
  type TicketArticleLink,
  type CannedResponse,
  type DeskDetail,
  type DeskSummary,
  type DeskTemplates,
  type Person,
  type Presence,
  type RequesterContext,
  type TicketBrief,
  type TicketDetail,
  type TicketPage,
  type TicketWork,
  type TimelineEntry,
  type TicketRequestView,
  type PickOption,
  TicketEsmRail,
  type DocumentsView,
  type HrSummary,
  type SequenceDef,
  type SequenceRunView,
  type TicketShare,
} from '@yukthix/ui/desk';
import { useYxPermissions } from '../../../../../../lib/yx-org';
import { apiFetch } from '../../../../../../lib/api-client';
import { useAuth } from '../../../../../../lib/auth-context';
import { useCurrentUser } from '../../../../../../lib/hooks/useCurrentUser';
import { deskState, useDesk, useDeskFile, useDeskUpload, useDeskWrite } from '../../../../../../lib/yx-desk';
import { setDeskPaletteTicket } from '../../../../../../lib/yx-desk-palette';
import { useRecordButtons } from '../../../../../../lib/yx-custom-buttons';

// Helpdesk › Tickets › one ticket: the designed HLP-03 workspace with `live` (Helpdesk design wiring, round 3). Reply,
// note, assign, files, time, the requester's other tickets, who else is on it (YX-SD-07, every 15 seconds); the side
// cards: request and approvals, move / share / documents / follow-ups, articles, related tickets (link, merge, split,
// parent, tracker), tasks, side conversations, response targets, reminders, snooze, hidden personal data; resolve with
// a code and support levels.
export default function YxDeskTicketPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { accessToken } = useAuth();
  const token = accessToken ?? undefined;
  const me = useCurrentUser();
  const path = `/tickets/${encodeURIComponent(id)}`;
  const ticket = useDesk<TicketDetail>(path, { refetchInterval: 20_000 });
  // Answer 3332: the custom buttons this agent sees on the ticket.
  const customButtons = useRecordButtons('desk.ticket', id);
  const deskId = ticket.data?.deskId ?? null;
  const detail = useDesk<DeskDetail>(deskId ? `/desks/${deskId}` : null);
  const canned = useDesk<CannedResponse[]>(deskId ? `/desks/${deskId}/canned-responses` : null);
  const timeline = useDesk<TimelineEntry[]>(`${path}/timeline`);
  const context = useDesk<RequesterContext>(`${path}/context`);
  const work = useDesk<TicketWork>(`${path}/work`, { refetchInterval: 30_000 });
  const desks = useDesk<DeskSummary[]>('/desks');
  const codes = useDesk<DeskTemplates>(deskId ? `/desks/${deskId}/templates` : null);
  // Batch 4 (US-G-023, US-B-106): articles used on this ticket, and the spaces the agent may write in.
  const kbLinks = useDesk<TicketArticleLink[]>(`${path}/kb-links`);
  const kbSpaces = useDesk<{ id: string; name: string; canAuthor: boolean }[]>('/kb/spaces');
  // 3b-2: ordered items with their approvals and tasks, and ad-hoc approvals on this ticket.
  const request = useDesk<TicketRequestView>(`${path}/request`);
  // 3b-2 batch 2: the HR summary, shares and moves, documents, follow-up messages.
  const perms = useYxPermissions();
  const hr = useDesk<HrSummary>(perms.has('desk.hr_summary.view') ? `${path}/hr-summary` : null);
  const shares = useDesk<TicketShare[]>(`${path}/shares`);
  const docs = useDesk<DocumentsView>(`${path}/documents`);
  const seqRuns = useDesk<SequenceRunView[]>(`${path}/sequences`);
  const sequences = useDesk<SequenceDef[]>(ticket.data?.deskId ? `/sequences?deskId=${ticket.data.deskId}` : null);
  const targets = useDesk<{ id: string; name: string; categories: { id: string; name: string; sensitive: boolean }[] }[]>('/my/desks');
  const write = useDeskWrite();
  const upload = useDeskUpload();
  const openFile = useDeskFile();
  const [others, setOthers] = useState<Presence[]>([]);
  const [resolving, setResolving] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const typing = useRef(false);

  const beat = useCallback(() => {
    if (!token) return;
    void (apiFetch(`/desk${path}/presence`, { method: 'POST', body: JSON.stringify({ typing: typing.current }) }, token) as Promise<Presence[]>).then(setOthers).catch(() => setOthers([]));
  }, [path, token]);
  useEffect(() => {
    beat();
    const h = setInterval(beat, 15_000);
    return () => clearInterval(h);
  }, [beat]);

  const t = ticket.data;
  const version = t?.version ?? 0;
  const d = detail.data;
  // Answer 1649: Ctrl K's saved replies and scenarios for this ticket (the page's own handlers; the API checks the key).
  const [insertReply, setInsertReply] = useState<{ key: number; cannedId: string } | null>(null);
  const runScenario = useRef<(id: string) => Promise<void>>(async () => undefined);
  runScenario.current = async (scenarioId) => {
    await write(`${path}/scenarios/${encodeURIComponent(scenarioId)}`, 'POST', { version });
  };
  useEffect(() => {
    if (!t) return;
    setDeskPaletteTicket({
      id: t.id,
      number: t.number,
      canWork: Boolean(t.canWork),
      canned: (canned.data ?? []).filter((c) => c.active).map((c) => ({ id: c.id, title: c.title })),
      scenarios: (d?.scenarios ?? []).filter((x) => x.active).map((x) => ({ id: x.id, name: x.name })),
      insertReply: (cannedId) => setInsertReply((x) => ({ key: (x?.key ?? 0) + 1, cannedId })),
      runScenario: (id) => runScenario.current(id),
    });
  }, [t, canned.data, d]);
  useEffect(() => () => setDeskPaletteTicket(null), []);
  const deskRules = desks.data?.find((x) => x.id === deskId);
  const open = (other: string) => router.push(`/yx/desk/tickets/${encodeURIComponent(other)}`);
  return (
    <>
      <TicketWorkspaceScreen
        live={{
        ...(customButtons ? { customButtons } : {}),
        state: deskState(ticket),
        onRetry: () => void ticket.refetch(),
        ticket: t ?? null,
        detail: d ?? null,
        work: work.data ?? null,
        canned: canned.data ?? [],
        insertReply,
        timeline: timeline.data ?? [],
        context: context.data ?? null,
        others,
        meName: me.data?.name || me.data?.email || 'Me',
        meId: me.data?.id ?? '',
        autoCloseDays: deskRules?.autoCloseDays ?? null,
        onUpdate: async (change) => {
          await write(path, 'PATCH', { version, ...change });
        },
        onAssign: async (userId) => {
          await write(`${path}/assign`, 'POST', { userId });
        },
        onPost: async (m) => {
          await write(`${path}/messages`, 'POST', m);
        },
        onUpload: (file) => upload(`${path}/attachments`, file),
        onOpenFile: (attachmentId) => openFile(`${path}/attachments/${encodeURIComponent(attachmentId)}/link`),
        onAddTime: async (minutes, note) => {
          await write(`${path}/time-entries`, 'POST', { minutes, ...(note ? { note } : {}) });
        },
        // GLPI 7 (answer 2719): fixed and material costs on an IT ticket.
        onAddCost: async (line) => {
          await write(`${path}/costs`, 'POST', line);
        },
        onRemoveCost: async (lineId, reason) => {
          await write(`${path}/costs/${encodeURIComponent(lineId)}/remove`, 'POST', { reason });
        },
        onRunScenario: async (scenarioId) => {
          await write(`${path}/scenarios/${encodeURIComponent(scenarioId)}`, 'POST', { version });
        },
        onSetFields: async (values) => {
          await write(`${path}/fields`, 'PUT', { values });
        },
        onConvert: async (typeId, reason) => {
          await write(`${path}/convert`, 'POST', { typeId, reason });
        },
        onAddCollaborator: async (userId) => {
          await write(`${path}/collaborators`, 'POST', { userId });
        },
        onRemoveCollaborator: async (userId) => {
          await write(`${path}/collaborators/${encodeURIComponent(userId)}`, 'DELETE');
        },
        onAddWatcher: async (personId) => {
          await write(`${path}/watchers`, 'POST', { personId });
        },
        onRemoveWatcher: async (watcherId) => {
          await write(`${path}/watchers/${encodeURIComponent(watcherId)}`, 'DELETE');
        },
        onSearchPeople: (q) => apiFetch(`/desk/people?search=${encodeURIComponent(q)}`, {}, token) as Promise<Person[]>,
        onTyping: (now) => {
          if (now !== typing.current) {
            typing.current = now;
            beat();
          }
        },
        onOpenTicket: open,
        onFindArticle: (q) => apiFetch(`/desk${path}/kb?q=${encodeURIComponent(q)}`, {}, token) as Promise<ArticleOption[]>,
        onPickPlace: (kind, q, locationId) => apiFetch(`/desk/facilities/pick?kind=${kind}&q=${encodeURIComponent(q)}${locationId ? `&locationId=${encodeURIComponent(locationId)}` : ''}`, {}, token) as Promise<PickOption[]>,
        onSetPlace: async (p) => {
          await write(`${path}/place`, 'PUT', p);
        },
        onPickDevice: (q) => apiFetch(`/desk/pick/assets?deskId=${encodeURIComponent(deskId ?? '')}&q=${encodeURIComponent(q)}`, {}, token) as Promise<PickOption[]>,
        onSetDevice: async (assetId) => {
          await write(`${path}/device`, 'PUT', { assetId });
        },
        onSetApp: async (appId) => {
          await write(`${path}/app`, 'PUT', { appId });
        },
        onArticleInserted: (articleId) => void write(`${path}/kb-links`, 'POST', { articleId, kind: 'linked' }).catch(() => undefined),
        onResolveClick: () => setResolving(true),
        onEscalateClick: () => setEscalating(true),
        rail:
          t && d ? (
            <>
            {request.data && (
              <RequestPanel
                view={request.data}
                canAsk={Boolean(t.canWork)}
                onAsk={(input) => write(`${path}/approvals`, 'POST', input)}
                onFindPeople={(q) => apiFetch(`/workflow/people?q=${encodeURIComponent(q)}`, {}, token) as Promise<PickOption[]>}
              />
            )}
            <TicketEsmRail
              canWork={Boolean(t.canWork)}
              canMove={Boolean(t.canWork) && perms.has('desk.ticket.move')}
              hr={hr.data}
              desks={(targets.data ?? []).map((x) => ({ id: x.id, name: x.name }))}
              currentDeskId={t.deskId}
              shares={shares.data ?? []}
              categories={(deskId) => targets.data?.find((x) => x.id === deskId)?.categories ?? []}
              sensitive={Boolean(t.sensitive || t.private)}
              onMove={async (input) => {
                const moved = await write<{ id: string }>(`${path}/move`, 'POST', input);
                open(moved.id);
              }}
              onShare={(deskId, level) => write(`${path}/share`, 'POST', { deskId, level })}
              onUnshare={(deskId) => write(`${path}/share/${encodeURIComponent(deskId)}`, 'DELETE')}
              documents={docs.data}
              onMakeDocument={(templateId) => write(`${path}/documents`, 'POST', { templateId })}
              onWithdrawDocument={(doc) => write(`${path}/documents/${encodeURIComponent(doc.id)}/withdraw`, 'POST')}
              sequences={sequences.data ?? []}
              runs={seqRuns.data ?? []}
              onStartSequence={(sequenceId) => write(`${path}/sequences`, 'POST', { sequenceId })}
              onStopSequence={(run) => write(`${path}/sequences/${encodeURIComponent(run.id)}/stop`, 'POST')}
            />
            <TicketKbCard
              links={kbLinks.data ?? []}
              solved={['solved', 'closed'].includes(t.systemState)}
              canWork={Boolean(t.canWork)}
              spaces={(kbSpaces.data ?? []).filter((s) => s.canAuthor)}
              onSolvedBy={(articleId) => write(`${path}/kb-links`, 'POST', { articleId, kind: 'solved' })}
              onFlag={(articleId, reason) => write(`/kb/articles/${encodeURIComponent(articleId)}/flag`, 'POST', { reason })}
              onMakeArticle={(spaceId) => write<{ id: string }>(`${path}/kb-article`, 'POST', { spaceId })}
              onOpenArticle={(articleId) => router.push(`/yx/desk/knowledge?article=${encodeURIComponent(articleId)}`)}
            />
            <TicketWorkRail
              ticket={t}
              detail={d}
              work={work.data ?? null}
              desks={desks.data ?? []}
              meId={me.data?.id ?? ''}
              onFindTicket={async (q) => ((await apiFetch(`/desk/tickets?search=${encodeURIComponent(q)}&limit=10`, {}, token)) as TicketPage).items as unknown as TicketBrief[]}
              onOpenTicket={open}
              onLink={async (ticketId, kind) => {
                await write(`${path}/links`, 'POST', { ticketId, kind });
              }}
              onUnlink={async (linkId) => {
                await write(`${path}/links/${encodeURIComponent(linkId)}`, 'DELETE');
              }}
              onMerge={async (intoTicketId) => {
                await write(`${path}/merge`, 'POST', { intoTicketId, version });
                open(intoTicketId);
              }}
              onSplit={(input) => write<{ id: string }>(`${path}/split`, 'POST', input)}
              onSetParent={async (parentId) => {
                await write(`${path}/parent`, 'PUT', { parentId });
              }}
              onSetTracker={async (tracker) => {
                await write(`${path}/tracker`, 'PUT', { tracker });
              }}
              onStartSide={async (input) => {
                await write(`${path}/side-conversations`, 'POST', input);
              }}
              onSideMessage={async (sideId, bodyHtml) => {
                await write(`${path}/side-conversations/${encodeURIComponent(sideId)}/messages`, 'POST', { bodyHtml });
              }}
              onCloseSide={async (sideId) => {
                await write(`${path}/side-conversations/${encodeURIComponent(sideId)}/close`, 'POST');
              }}
              onAddTask={async (input) => {
                await write(`${path}/tasks`, 'POST', input);
              }}
              onUpdateTask={async (task, change) => {
                await write(`/tasks/${encodeURIComponent(task.id)}`, 'PATCH', { version: task.version, ...change });
              }}
              onBreachReason={async (timerId, reason) => {
                await write(`${path}/sla/${encodeURIComponent(timerId)}/breach-reason`, 'POST', { reason });
              }}
              onExclude={async (timerId, reason) => {
                await write(`${path}/sla/${encodeURIComponent(timerId)}/exclusion`, 'POST', { reason });
              }}
              onRemind={async (remindAt, note) => {
                await write('/me/reminders', 'POST', { remindAt, ticketId: id, ...(note ? { note } : {}) });
              }}
              onSnooze={async (until) => {
                await write(`${path}/snooze`, 'POST', { until });
              }}
              onDoneReminder={async (reminderId) => {
                await write(`/me/reminders/${encodeURIComponent(reminderId)}/done`, 'POST');
              }}
              onUnmask={async (valueId) => ((await write<{ value: string }>(`${path}/unmask/${encodeURIComponent(valueId)}`, 'POST')).value)}
            />
            </>
          ) : null,
        }}
      />
      {t && d && resolving && (
        <ResolveDialog
          open={resolving}
          onOpenChange={setResolving}
          ticket={t}
          codes={codes.data?.resolutionCodes ?? []}
          required={Boolean(deskRules?.resolutionRequired)}
          linked={work.data?.links.filter((l) => l.kind === 'tracked_by' && l.direction === 'in').length ?? 0}
          onResolve={async (input) => {
            await write(`${path}/resolve`, 'POST', { version, ...input });
          }}
        />
      )}
      {t && d && escalating && (
        <EscalateDialog
          open={escalating}
          onOpenChange={setEscalating}
          ticket={t}
          detail={d}
          onEscalate={async (input) => {
            await write(`${path}/escalate`, 'POST', input);
          }}
        />
      )}
    </>
  );
}
