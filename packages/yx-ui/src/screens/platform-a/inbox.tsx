// Notifications, approvals, request sheet, my requests, delegation (PLT-03…07; APX-D §1.1 Approvals).
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowLeftRight, BellOff, Briefcase, CalendarDays, CalendarPlus, Check, CheckCheck, ChevronLeft, ChevronRight, Clock, FileText, Laptop, LifeBuoy, Mail, MailOpen, MoreHorizontal, Plus, Receipt, Settings as SettingsIcon, UserPlus, Wallet } from 'lucide-react';
import { Segment } from '../../components/segment';
import { PageHeader, Card, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/shell';
import { Button, IconButton, Link } from '../../components/button';
import { Badge, PersonLabel, Avatar } from '../../components/display';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { Drawer } from '../../components/drawer';
import { BottomSheet, ConfirmDialog } from '../../components/overlay';
import { ApprovalTimeline, type ApprovalStep } from '../../components/timeline';
import { FormField, FieldRow } from '../../components/field';
import { CurrencyField, TextArea, TextField } from '../../components/inputs';
import { FileUpload } from '../../components/upload';
import { Select, PersonPicker, type PersonOption } from '../../components/select';
import { DatePicker } from '../../components/date';
import { Checkbox, RadioGroup, Switch } from '../../components/choice';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '../../components/menu';
import { Icon } from '../../components/foundations';
import { useMinWidth, useNarrow } from '../../components/stepper';
import type { TableColumn } from '../../components/table';
import { formatDate, formatINR } from '../../lib/format';
import { dayLabel, useToast } from '../../components/notify';
import { timeOf } from '../../lib/dates';
import { DesktopFrame, PhoneFrame } from '../_kit/frames';
import { HOLIDAYS_2026, ME, TODAY } from '../_kit/data';
import { ListPage, bulkApprovable, bulkNotApprovable, homePanel, leaveEffect, toneFor, validateDelegation } from './platform-kit';
import { PEOPLE, type ApprovalRow, type MyRequest, type NotifCategory, type PlatformNotification } from './platform-data';
import { useRequestStatus, useRequestWhere, useYxT } from '../../i18n';
import { LiveCustomRequestPhone, LiveCustomRequestSheet, type LiveCustomRequest } from './custom-request-live';

/* ================================================================ PLT-03 Notifications inbox */

const CATEGORIES: (NotifCategory | 'All')[] = ['All', 'Approvals', 'Leave & time', 'Pay', 'Tasks', 'Hiring', 'From YukthiX'];

function groupNotifs(items: PlatformNotification[], today: Date = TODAY) {
  const out: { label: string; items: PlatformNotification[] }[] = [];
  for (const n of [...items].sort((a, b) => b.at.getTime() - a.at.getTime())) {
    const label = dayLabel(n.at, today);
    const last = out[out.length - 1];
    if (last?.label === label) last.items.push(n);
    else out.push({ label, items: [n] });
  }
  return out;
}

export interface NotificationsInboxProps {
  items: PlatformNotification[];
  defaultCategory?: NotifCategory | 'All';
  defaultUnreadOnly?: boolean;
  state?: 'ready' | 'loading' | 'error';
  /**
   * The live app (design audit step 2): items come from the server and every change goes back to it. Controls with no
   * backend yet (approve from here, mark as unread, remind me tomorrow, stop notifying) are left out.
   */
  live?: LiveInbox;
}

export interface LiveInbox {
  /** Marks it read and goes to its page. */
  onOpen: (n: PlatformNotification) => void;
  onMarkRead: (ids: string[]) => void;
  onMarkAllRead: () => void;
  preferencesHref: string;
  onRetry?: () => void;
}

function NotificationList({ items: initial, defaultCategory = 'All', defaultUnreadOnly = false, state = 'ready', compact, live: server }: NotificationsInboxProps & { compact?: boolean }) {
  const [own, setItems] = useState(initial);
  // Live: the server's list is the truth; the design's local edits are for the stories.
  const items = server ? initial : own;
  const [cat, setCat] = useState<string>(defaultCategory);
  const [unreadOnly, setUnreadOnly] = useState(defaultUnreadOnly);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [live, setLive] = useState('');
  const shown = items.filter((n) => (cat === 'All' || n.category === cat) && (!unreadOnly || !n.read));
  const unread = items.filter((n) => !n.read).length;
  // Grouped notifications ("Show 2 more") live inside their parent; every change applies at both levels.
  const mapAll = (fn: (x: PlatformNotification) => PlatformNotification) =>
    setItems((xs) => xs.map((x) => fn({ ...x, moreItems: x.moreItems?.map(fn) })));
  const update = (ids: string[], patch: Partial<PlatformNotification>) => mapAll((x) => (ids.includes(x.id) ? { ...x, ...patch } : x));
  const approve = (ns: PlatformNotification[]) => {
    mapAll((x) => (ns.some((n) => n.id === x.id) ? { ...x, read: true, approvable: false, text: `${x.text} · approved by you` } : x));
    setLive(ns.length === 1 ? `Approved. ${ns[0].actor} will be notified.` : `${ns.length} requests approved. Each person will be notified.`);
  };
  const actions: RowActions = {
    live: Boolean(server),
    open: (n) => (server ? server.onOpen(n) : update([n.id], { read: true })),
    approve: (n) => approve([n]),
    toggleRead: (n) => {
      if (server) return server.onMarkRead([n.id]);
      update([n.id], { read: !n.read });
      setLive(n.read ? 'Marked as unread.' : 'Marked as read.');
    },
    snooze: (n) => {
      setItems((xs) => xs.filter((x) => x.id !== n.id).map((x) => ({ ...x, moreItems: x.moreItems?.filter((m) => m.id !== n.id) })));
      setLive('Moved. It comes back tomorrow at 9:00 am.');
    },
    mute: (n) => {
      setItems((xs) => xs.filter((x) => x.category !== n.category || x.approvable));
      setLive(`You won't be notified about ${n.category.toLowerCase()} any more. Turn it back on in Notification preferences.`);
    },
    select: (n, on) =>
      setSelected((s) => {
        const next = new Set(s);
        if (on) next.add(n.id);
        else next.delete(n.id);
        return next;
      }),
    selected,
  };
  const picked = items.flatMap((n) => [n, ...(n.moreItems ?? [])]).filter((n) => selected.has(n.id));
  const pickedApprovable = picked.filter((n) => n.approvable);
  const cats = compact ? CATEGORIES.slice(0, 4) : CATEGORIES;
  return (
    <Tabs value={cat} onValueChange={setCat} className="yx-plt-stack">
      <div className="yx-plt-row" data-justify="between">
        <TabsList aria-label="Category">
          {cats.map((c) => (
            <TabsTrigger key={c} value={c} count={c === 'All' ? undefined : items.filter((n) => n.category === c && !n.read).length || undefined}>
              {c}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="yx-plt-row">
          <Switch label="Unread only" checked={unreadOnly} onChange={setUnreadOnly} />
          <Button size="sm" icon={CheckCheck} disabled={unread === 0} onClick={() => (server ? server.onMarkAllRead() : mapAll((x) => ({ ...x, read: true })))}>
            Mark all read
          </Button>
        </div>
      </div>
      {selected.size > 0 && (
        <div className="yx-plt-bulk" role="group" aria-label="Selected notifications">
          <strong>{selected.size} selected</strong>
          <Button
            size="sm"
            icon={CheckCheck}
            onClick={() => {
              if (server) server.onMarkRead([...selected]);
              else update([...selected], { read: true });
              setLive(`${selected.size} marked as read.`);
              setSelected(new Set());
            }}
          >
            Mark as read
          </Button>
          {pickedApprovable.length > 0 && (
            <Button variant="approve"
              size="sm"
              icon={Check}
              onClick={() => {
                approve(pickedApprovable);
                setSelected(new Set());
              }}
            >
              Approve {pickedApprovable.length}
            </Button>
          )}
          <Button size="sm" onClick={() => setSelected(new Set())}>
            Clear selection
          </Button>
        </div>
      )}
      <span className="yx-visually-hidden" aria-live="polite">
        {live}
      </span>
      {cats.map((c) => (
        <TabsContent key={c} value={c} forceMount hidden={c !== cat} className="yx-plt-stack">
          {c === cat && (
            <NotificationBody
              state={state}
              shown={shown}
              unreadOnly={unreadOnly}
              cat={cat}
              onShowAll={() => {
                setCat('All');
                setUnreadOnly(false);
              }}
              onRetry={server?.onRetry}
              actions={actions}
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

interface RowActions {
  live?: boolean;
  open: (n: PlatformNotification) => void;
  approve: (n: PlatformNotification) => void;
  toggleRead: (n: PlatformNotification) => void;
  snooze: (n: PlatformNotification) => void;
  mute: (n: PlatformNotification) => void;
  select: (n: PlatformNotification, on: boolean) => void;
  selected: Set<string>;
}

/** One notification row (founder review 30 Sep 2026): whole row opens it, plain text (bold when unread), tint + dot for
 * unread like the bell, View + Approve, ⋯ for read / later / stop, a checkbox for bulk actions. */
function NotificationRow({ n, actions, nested }: { n: PlatformNotification; actions: RowActions; nested?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const more = n.moreItems?.length ?? 0;
  return (
    <li className="yx-plt-notif" data-unread={!n.read || undefined}>
      <span className="yx-plt-notif__check">
        <Checkbox aria-label={`Select: ${n.text}`} checked={actions.selected.has(n.id)} onChange={(on) => actions.select(n, on)} />
      </span>
      <Avatar name={n.actor} size={32} />
      <div className="yx-plt-notif__main">
        <a
          href={n.href ?? '#'}
          className="yx-plt-notif__text"
          onClick={(e) => {
            e.preventDefault();
            actions.open(n);
          }}
        >
          {!n.read && <span className="yx-visually-hidden">Unread: </span>}
          {n.text}
        </a>
        <span className="yx-plt-muted">
          {n.category} · {timeOf(n.at)}
        </span>
        {!nested && more > 0 && (
          <span className="yx-plt-notif__more">
            <Button size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? 'Hide' : `Show ${more} more like this`}
            </Button>
          </span>
        )}
        {expanded && n.moreItems && (
          <ul className="yx-plt-notifs yx-plt-notifs--nested">
            {n.moreItems.map((m) => (
              <NotificationRow key={m.id} n={m} actions={actions} nested />
            ))}
          </ul>
        )}
      </div>
      <div className="yx-plt-notif__actions">
        {n.approvable && (
          <>
            <Button variant="review" size="sm" onClick={() => actions.open(n)}>
              View
            </Button>
            <Button variant="approve" size="sm" icon={Check} onClick={() => actions.approve(n)}>
              Approve
            </Button>
          </>
        )}
        {/* Live: only "Mark as read" exists server-side, so a read row has no menu. */}
        {!(actions.live && n.read) && (
          <Menu>
            <MenuTrigger asChild>
              <IconButton icon={MoreHorizontal} label={`More for: ${n.text}`} size="sm" />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem icon={n.read ? MailOpen : Mail} onSelect={() => actions.toggleRead(n)}>
                {n.read ? 'Mark as unread' : 'Mark as read'}
              </MenuItem>
              {!actions.live && (
                <>
                  <MenuItem icon={Clock} onSelect={() => actions.snooze(n)}>
                    Remind me tomorrow, 9:00 am
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem icon={BellOff} onSelect={() => actions.mute(n)}>
                    Stop notifying me about {n.category.toLowerCase()}
                  </MenuItem>
                </>
              )}
            </MenuContent>
          </Menu>
        )}
      </div>
    </li>
  );
}

function NotificationBody({ state, shown, unreadOnly, cat, onShowAll, onRetry, actions }: {
  state: NotificationsInboxProps['state'];
  shown: PlatformNotification[];
  unreadOnly: boolean;
  cat: string;
  onShowAll: () => void;
  onRetry?: () => void;
  actions: RowActions;
}) {
  return (
    <>
      {state === 'loading' ? (
        <div className="yx-plt-stack" role="status" aria-label="Loading notifications">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={48} />
          ))}
        </div>
      ) : state === 'error' ? (
        <ErrorState title="Notifications didn't load" description="Check your connection and try again. Your approvals are safe." onRetry={onRetry ?? (() => {})} reference={onRetry ? undefined : 'NTF-2291'} />
      ) : shown.length === 0 ? (
        <EmptyState
          title={unreadOnly || cat !== 'All' ? 'Nothing here for this filter.' : 'No notifications yet.'}
          description={unreadOnly || cat !== 'All' ? "You're all caught up." : 'Approvals, payslips and reminders will show up here.'}
          action={unreadOnly || cat !== 'All' ? <Button onClick={onShowAll}>Show all</Button> : undefined}
        />
      ) : (
        groupNotifs(shown, actions.live ? new Date() : TODAY).map((g) => (
          <section key={g.label} aria-label={g.label} className="yx-plt-stack" data-gap="sm">
            <h2 className="yx-plt-h">{g.label}</h2>
            <ul className="yx-plt-notifs">
              {g.items.map((n) => (
                <NotificationRow key={n.id} n={n} actions={actions} />
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

// PLT-03 · Notifications inbox (desktop). Personal page: no company / period button.
export function NotificationsInboxScreen(props: NotificationsInboxProps) {
  // The live page takes the designed phone layout under 768 px, as the Performance and Expenses pages do.
  const narrow = useNarrow();
  const unread = props.items.filter((n) => !n.read).length;
  if (props.live && narrow) return <NotificationsInboxPhone {...props} />;
  return (
    <DesktopFrame area="home" panelTitle="Home" panel={homePanel('Notifications')} scope="none">
      <PageHeader
        title="Notifications"
        facts={`${unread} unread`}
        description="Updates about your requests, approvals, pay and tasks."
        actions={
          props.live ? (
            <Button asChild>
              <a href={props.live.preferencesHref}>
                <Icon icon={SettingsIcon} />
                <span className="yx-button__label">Notification preferences</span>
              </a>
            </Button>
          ) : (
            <Button icon={SettingsIcon}>Notification preferences</Button>
          )
        }
      />
      <NotificationList {...props} />
    </DesktopFrame>
  );
}

// PLT-03 · Notifications inbox (phone, Home to-dos).
export function NotificationsInboxPhone(props: NotificationsInboxProps) {
  return (
    <PhoneFrame tab="home" title="Notifications" back={<IconButton icon={ArrowLeft} label="Back" />} actions={<IconButton icon={SettingsIcon} label="Notification preferences" />}>
      {/* In the live app the shell is the phone's header, so the preferences link sits with the list. */}
      {props.live && (
        <Button asChild size="sm">
          <a href={props.live.preferencesHref}>
            <Icon icon={SettingsIcon} />
            <span className="yx-button__label">Notification preferences</span>
          </a>
        </Button>
      )}
      <NotificationList {...props} compact />
    </PhoneFrame>
  );
}

/* ================================================================ PLT-04 Approvals inbox */

/** The kinds of request in a list with how many of each, most first (then by name). */
export function approvalKinds(rows: { type: string }[]): { kind: string; count: number }[] {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.type, (by.get(r.type) ?? 0) + 1);
  return [...by.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
}

export type ApprovalTab = 'waiting' | 'delegated' | 'sent' | 'history' | 'everyone' | 'decided';

const APPROVAL_TYPES = ['Leave', 'Expense', 'Timesheet', 'Regularisation', 'Bank change', 'Access request', 'Offer'];

/** Days a request is past its due date (0 = due today, later, or no due date). */
const daysOverdue = (due: Date | null, today = TODAY) => (due ? Math.max(0, Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - due.getTime()) / 86_400_000)) : 0);
const isDueToday = (due: Date | null, today = TODAY) => due?.toDateString() === today.toDateString();
export const overdueCount = (rows: ApprovalRow[], today = TODAY) => rows.filter((r) => daysOverdue(r.due, today) > 0).length;
/** Overdue first, then due today, then by date; no due date last (founder review 30 Sep 2026). */
const byUrgency = (rows: ApprovalRow[]) => [...rows].sort((a, b) => (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity));

function DueCell({ due, today = TODAY }: { due: Date | null; today?: Date }) {
  if (!due) return <span className="yx-plt-muted">No due date</span>;
  const late = daysOverdue(due, today);
  if (late > 0) return <Badge tone="warning">Overdue {late} day{late === 1 ? '' : 's'}</Badge>;
  if (isDueToday(due, today)) return <Badge tone="info">Due today</Badge>;
  return <span>{formatDate(due).replace(/ \d{4}$/, '')}</span>;
}

const approvalColumnsBase = (today: Date): TableColumn<ApprovalRow>[] => [
  { key: 'requester', header: 'Requester', type: 'person', value: (r) => r.requester, person: (r) => ({ name: r.requester, secondary: r.requesterRole }), width: 200 },
  { key: 'type', header: 'Type', type: 'status', value: (r) => r.type, statusTone: () => 'neutral', width: 124 },
  {
    key: 'summary',
    header: 'Request',
    value: (r) => r.summary,
    render: (r) => (
      <span className="yx-plt-list__main">
        <span>{r.summary}</span>
        <span className="yx-plt-muted">
          {r.detail}
          {r.onBehalfOf ? ` · for ${r.onBehalfOf}` : ''}
          {r.raisedBy ? ` · raised by ${r.raisedBy}` : ''}
        </span>
      </span>
    ),
    width: 240,
  },
  {
    key: 'policy',
    header: 'Policy',
    value: (r) => (r.policy.ok ? 'OK' : 'Flag'),
    render: (r) => (r.policy.ok ? <Badge tone="success">Within policy</Badge> : <Badge tone="warning">Above limit</Badge>),
    width: 130,
  },
  { key: 'due', header: 'Due', value: (r) => r.due?.getTime() ?? Infinity, render: (r) => <DueCell due={r.due} today={today} />, width: 146 },
];
/** T2-E 49 (answer 2872): the Asked by and Status filters' values for a row. */
const TEAM_DIRECT = '__direct';
const TEAM_WHOLE = '__whole';
export const STATUS_OPTIONS = [
  { value: 'Waiting', label: 'Waiting' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Not approved' },
  { value: 'Sent back', label: 'Sent back' },
  { value: 'Withdrawn', label: 'Withdrawn' },
];
export function askedByOptions(rows: ApprovalRow[]): { value: string; label: string }[] {
  const people = [...new Set(rows.map((r) => r.requester).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return [{ value: TEAM_DIRECT, label: 'My direct team' }, { value: TEAM_WHOLE, label: 'My whole team' }, ...people.map((p) => ({ value: p, label: p }))];
}
export function approvalFilterValue(key: string, r: ApprovalRow): unknown {
  if (key === 'askedBy') return [r.requester, ...(r.requesterTeam === 'direct' ? [TEAM_DIRECT, TEAM_WHOLE] : r.requesterTeam === 'whole' ? [TEAM_WHOLE] : [])];
  if (key === 'requestStatus') return r.requestStatus ?? r.status;
  return undefined;
}

/** Waiting tabs don't repeat "Waiting" on every row; sent and history keep Status. Live: no policy column (the engine has no policy check yet). */
const approvalColumns = (withStatus: boolean, today = TODAY, live = false): TableColumn<ApprovalRow>[] => {
  const base = approvalColumnsBase(today).filter((c) => !live || c.key !== 'policy');
  return withStatus ? [...base, { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => toneFor(v) }] : base;
};

/** Answer 2500: everyone's pending, with who holds each one now. */
const everyoneColumns = (today: Date, live: boolean): TableColumn<ApprovalRow>[] => {
  const base = approvalColumnsBase(today).filter((c) => !live || c.key !== 'policy');
  const at = base.findIndex((c) => c.key === 'due');
  return [...base.slice(0, at), { key: 'approver', header: 'Waiting for', type: 'person', value: (r) => r.approver ?? '', person: (r) => ({ name: r.approver ?? '', secondary: r.onBehalfOf ? `for ${r.onBehalfOf}` : r.step }), width: 190 }, ...base.slice(at)];
};

function approvalSteps(r: ApprovalRow): ApprovalStep[] {
  if (r.timeline) return r.timeline;
  return [
    { id: 's', label: r.raisedBy ? `Submitted by ${r.raisedBy} on behalf of ${r.requester}` : 'Submitted', status: 'done', approver: r.raisedBy ?? r.requester, at: r.submitted },
    { id: 'm', label: r.step, status: r.status === 'Approved' ? 'done' : r.status === 'Rejected' ? 'rejected' : 'current', approver: r.onBehalfOf ? `Divya Raghunathan (for ${r.onBehalfOf})` : 'Divya Raghunathan' },
    { id: 'h', label: r.type === 'Expense' ? 'Finance review' : 'HR review', status: r.type === 'Leave' ? 'skipped' : 'pending', comment: r.type === 'Leave' ? 'Skipped: leave up to 3 days needs manager approval only' : undefined },
  ];
}

type Decision = 'reject' | 'sendback' | 'ask' | 'reassign' | 'exception' | null;
const DECISION_TEXT: Record<Exclude<Decision, null>, { title: string; field: string; confirm: string; done: string }> = {
  reject: { title: 'Reject request', field: 'Reason', confirm: 'Reject', done: 'Rejected' },
  sendback: { title: 'Send back for changes', field: 'What needs to change', confirm: 'Send back', done: 'Sent back' },
  ask: { title: 'Ask a question', field: 'Question', confirm: 'Send question', done: 'Question sent' },
  reassign: { title: 'Reassign', field: 'Reassign to', confirm: 'Reassign', done: 'Reassigned' },
  exception: { title: 'Approve outside policy', field: 'Why this exception is fine', confirm: 'Approve with exception', done: 'Approved with exception' },
};

/**
 * Approval decision (founder review 30 Sep 2026): the body shows the request; every decision sits in the footer
 * (Approve, Send back, Reject; Ask and Reassign under ⋯). Approving outside policy asks for a reason for the audit trail.
 */
/** Live: the engine decides (approve, do not approve with a reason the requester sees, or send back for changes). */
type LiveDecide = (decision: 'approve' | 'reject' | 'send_back', reason: string) => Promise<unknown>;
/** Live wording: "Do not approve" with a reason (founder 26 Oct 2026), never "Reject". */
const LIVE_REJECT = { title: 'Do not approve this request?', field: 'Reason', confirm: 'Do not approve', done: 'Not approved' };
/** Live send back (founder 30 Oct 2026): the person changes the request and sends it again as a new one. */
const LIVE_SENDBACK = { title: 'Send back for changes', field: 'What to change', confirm: 'Send back', done: 'Sent back for changes' };

/** Answers 2501 / 2502: move an open approval to someone else (its holder, or HR from "Everyone's pending"). */
export interface LiveReassign {
  /** People matching the last search (the server checks the chosen one again). */
  people: PersonOption[];
  onFindPeople: (q: string) => void;
  onReassign: (row: ApprovalRow, toUserId: string, reason: string) => Promise<unknown>;
}
/** 3012: files on the request (a timesheet week's attachments), loaded when it opens; `load` is null for rows with none. */
export interface LiveApprovalFiles {
  load: (row: ApprovalRow) => Promise<{ id: string; name: string; scanStatus: string }[]> | null;
  open: (row: ApprovalRow, file: { id: string; name: string }) => Promise<unknown>;
}
type LiveDecision = { decide: LiveDecide; today: Date; reassign?: LiveReassign; onlyReassign?: boolean; files?: LiveApprovalFiles };

/** 3012: the request's files with Open (only once the virus check passed); nothing when the approver may not see them. */
function RequestFiles({ row, files }: { row: ApprovalRow; files: LiveApprovalFiles }) {
  const td = useYxT('decision');
  const [list, setList] = useState<{ id: string; name: string; scanStatus: string }[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setList([]);
    setFailed(null);
    // A refused list (not an approver of it) shows nothing at all.
    files.load(row)?.then((x) => on && setList(x), () => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.id]);
  if (!list.length) return null;
  return (
    <Card title={td('files')}>
      <ul className="yx-plt-list" aria-label={td('files')}>
        {list.map((f) => (
          <li key={f.id}>
            <span>{f.name}</span>
            {f.scanStatus === 'clean' ? (
              <Button size="sm" icon={FileText} onClick={() => void files.open(row, f).then(() => setFailed(null), (e: unknown) => setFailed(e instanceof Error && e.message ? e.message : td('fileFailed')))}>
                {td('open')}
              </Button>
            ) : (
              <span className="yx-plt-muted">{f.scanStatus === 'infected' ? td('fileInfected') : td('fileChecking')}</span>
            )}
          </li>
        ))}
      </ul>
      {failed && (
        <InlineAlert tone="danger" title={td('fileNotOpened')}>
          {failed}
        </InlineAlert>
      )}
    </Card>
  );
}

function useApprovalDecision(row: ApprovalRow, defaultDecision: Decision, onDone: (text: string) => void, actionable: boolean, live?: LiveDecision) {
  // T2-G 2913: the decision sheet in the reader's language (the design's sample path stays English).
  const td = useYxT('decision');
  const [decision, setDecision] = useState<Decision>(defaultDecision);
  const [reason, setReason] = useState('');
  const [to, setTo] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'reject' | 'send_back' | 'reassign' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const pick = (d: Decision) => {
    setDecision(d);
    setReason('');
    setTried(false);
    setFailed(null);
  };
  const send = async (d: 'approve' | 'reject' | 'send_back') => {
    if (!live) return;
    setBusy(d);
    setFailed(null);
    try {
      await live.decide(d, reason.trim());
      onDone(d === 'approve' ? td('approved') : d === 'send_back' ? td('sentBack') : td('notApproved'));
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : td('failed'));
    } finally {
      setBusy(null);
    }
  };
  const people = live?.reassign?.people ?? PEOPLE.filter((p) => p.id !== 'e1');
  const moveTo = async () => {
    if (!live?.reassign || !to) return;
    setBusy('reassign');
    setFailed(null);
    try {
      await live.reassign.onReassign(row, to, reason.trim());
      onDone(td('reassigned', { who: people.find((p) => p.id === to)?.name ?? td('them') }));
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : td('failed'));
    } finally {
      setBusy(null);
    }
  };
  const confirm = () => {
    setTried(true);
    // Never a disabled button: pressed too early, the field says what is missing and takes focus.
    if (decision === 'reassign') {
      if (!to || reason.trim().length < 10) {
        setTimeout(() => document.getElementById(!to ? 'ap-reassign-to' : 'ap-reassign-reason')?.focus(), 0);
        return;
      }
      if (live) return void moveTo();
      return onDone(DECISION_TEXT.reassign.done);
    }
    if (reason.trim().length < (live ? 1 : 5)) {
      setTimeout(() => document.getElementById('ap-reason')?.focus(), 0);
      return;
    }
    if (live) return void send(decision === 'sendback' ? 'send_back' : 'reject');
    onDone(decision ? DECISION_TEXT[decision].done : 'Approved');
  };
  const liveSendBack = { title: td('sendBackTitle'), field: td('whatToChange'), confirm: td('sendBack'), done: td('sentBack') };
  const liveReject = { title: td('rejectTitle'), field: td('reason'), confirm: td('doNotApprove'), done: td('notApproved') };
  const liveReassign = { ...DECISION_TEXT.reassign, title: td('reassignTitle'), field: td('reassignTo'), confirm: td('reassign') };
  const text = decision ? (live ? (decision === 'sendback' ? liveSendBack : decision === 'reassign' ? liveReassign : liveReject) : DECISION_TEXT[decision]) : null;
  const body = (
    <div className="yx-plt-stack">
      {failed && (
        <InlineAlert tone="danger" title={td('notDecided')}>
          {failed}
        </InlineAlert>
      )}
      {!row.policy.ok && (
        <InlineAlert tone="warning" title={td('policyFlag')}>
          {row.policy.reason}
        </InlineAlert>
      )}
      {row.receipt && (
        <Card title={td('receipt')}>
          <div className="yx-plt-receipt">
            <div className="yx-plt-receipt__thumb" aria-hidden="true">
              <Icon icon={Receipt} size="md" />
              <span>{row.receipt.file}</span>
            </div>
            <div className="yx-plt-stack" data-gap="sm">
              {row.receipt.lines.map((l) => (
                <span key={l}>{l}</span>
              ))}
              <span>
                <Button size="sm" icon={FileText}>{td('viewReceipt')}</Button>
              </span>
            </div>
          </div>
        </Card>
      )}
      {row.teamOff && (
        <Card title={td('teamOff')} actions={<Link href="#leave-calendar">{td('teamCalendar')}</Link>}>
          {row.teamOff.length === 0 ? (
            <p className="yx-plt-muted">{td('nobodyOff')}</p>
          ) : (
            <ul className="yx-plt-list">
              {row.teamOff.map((t) => (
                <li key={t.name}>
                  <PersonLabel name={t.name} secondary={t.when} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <Card title={td('context')}>
        <ul className="yx-plt-list">
          {row.context.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Card>
      {live?.files && <RequestFiles row={row} files={live.files} />}
      <ApprovalTimeline steps={approvalSteps(row)} now={live?.today ?? TODAY} />
      {decision && text && (
        <Card title={text.title}>
          {decision === 'reassign' ? (
            <div className="yx-plt-stack">
              <FormField id="ap-reassign-to" label={text.field} required error={tried && !to ? td('eTo') : null} helper={td('toHelp')}>
                <PersonPicker people={people} value={to} onChange={setTo} onSearchChange={live?.reassign?.onFindPeople} />
              </FormField>
              <FormField id="ap-reassign-reason" label={td('reason')} required error={tried && reason.trim().length < 10 ? td('eReassignWhy') : null} helper={td('reassignHelp')}>
                <TextArea value={reason} onChange={setReason} rows={2} />
              </FormField>
            </div>
          ) : (
            <FormField
              id="ap-reason"
              label={text.field}
              required
              error={tried && reason.trim().length < (live ? 1 : 5) ? (live ? (decision === 'sendback' ? td('eChange') : td('eWhy')) : decision === 'exception' ? 'Say why this is fine; it is kept in the audit trail.' : 'Write a reason the requester can act on.') : null}
              helper={decision === 'sendback' ? (live ? td('changeHelp') : 'The requester edits and resubmits. Unchanged requests resume at your step.') : decision === 'exception' ? 'Kept with the request for finance and audit.' : undefined}
            >
              <TextArea value={reason} onChange={setReason} rows={3} />
            </FormField>
          )}
        </Card>
      )}
    </div>
  );
  const footer = !actionable || row.status !== 'Waiting' ? undefined : live && row.decideAt ? (
    <div className="yx-plt-decide">
      <span className="yx-plt-muted">{td('ownPage')}</span>
      <span className="yx-plt-decide__gap" />
      <Button asChild variant="primary">
        <a href={row.decideAt}>{td('openDecide')}</a>
      </Button>
    </div>
  ) : decision && text ? (
    <div className="yx-plt-decide">
      <Button onClick={() => pick(null)}>{td('cancel')}</Button>
      <Button variant={decision === 'reject' ? 'danger' : 'primary'} loading={busy === 'reject' || busy === 'send_back' || busy === 'reassign'} onClick={confirm}>
        {text.confirm}
      </Button>
    </div>
  ) : live?.onlyReassign || (!live && row.approver) ? (
    // "Everyone's pending" (HR): HR is not the approver, so moving it is the only action.
    <div className="yx-plt-decide">
      <span className="yx-plt-muted">{row.approver ? td('waitingFor', { who: row.approver }) : td('waitingApprover')}</span>
      <span className="yx-plt-decide__gap" />
      <Button variant="primary" onClick={() => pick('reassign')}>
        {td('reassign')}
      </Button>
    </div>
  ) : live ? (
    // Live: the engine approves, does not approve, sends back (where the type has it) or moves it to someone else.
    <div className="yx-plt-decide">
      {live.reassign && <Button onClick={() => pick('reassign')}>{td('reassign')}</Button>}
      <span className="yx-plt-decide__gap" />
      {row.canSendBack && <Button onClick={() => pick('sendback')}>{td('sendBack')}</Button>}
      <Button onClick={() => pick('reject')}>{td('doNotApprove')}</Button>
      <Button variant="approve" icon={Check} loading={busy === 'approve'} onClick={() => void send('approve')}>
        {td('approve')}
      </Button>
    </div>
  ) : (
    <div className="yx-plt-decide">
      <Menu>
        <MenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label="More actions" />
        </MenuTrigger>
        <MenuContent align="start">
          <MenuItem onSelect={() => pick('ask')}>Ask a question</MenuItem>
          <MenuItem onSelect={() => pick('reassign')}>Reassign</MenuItem>
        </MenuContent>
      </Menu>
      <span className="yx-plt-decide__gap" />
      <Button onClick={() => pick('sendback')}>Send back</Button>
      <Button onClick={() => pick('reject')}>Reject</Button>
      <Button variant="approve" icon={Check} onClick={() => (row.policy.ok ? onDone('Approved') : pick('exception'))}>
        Approve
      </Button>
    </div>
  );
  return { body, footer };
}

/** Kept for other screens that show one request inline. */
export function ApprovalDetail({ row, defaultDecision = null, onDone }: { row: ApprovalRow; defaultDecision?: Decision; onDone: (text: string) => void }) {
  const { body, footer } = useApprovalDecision(row, defaultDecision, onDone, true);
  return (
    <div className="yx-plt-stack">
      {body}
      {footer}
    </div>
  );
}

function ApprovalDrawer({ row, list, onMove, onClose, defaultDecision, onDone, actionable, live }: {
  row: ApprovalRow;
  list: ApprovalRow[];
  onMove: (id: string) => void;
  onClose: () => void;
  defaultDecision: Decision;
  onDone: (text: string) => void;
  actionable: boolean;
  live?: LiveDecision;
}) {
  const { body, footer } = useApprovalDecision(row, defaultDecision, onDone, actionable, live);
  const i = list.findIndex((r) => r.id === row.id);
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${row.summary} · ${row.requester}`}
      subtitle={`${row.ref} · ${row.detail}`}
      meta={
        <div className="yx-plt-row" data-justify="between">
          <PersonLabel name={row.requester} secondary={row.requesterRole} />
          {i >= 0 && list.length > 1 && (
            <nav className="yx-plt-row" aria-label="Move between requests">
              <span className="yx-plt-muted">
                {i + 1} of {list.length}
              </span>
              <Button size="sm" icon={ChevronLeft} disabled={i === 0} onClick={() => onMove(list[i - 1].id)}>
                Previous
              </Button>
              <Button size="sm" disabled={i === list.length - 1} onClick={() => onMove(list[i + 1].id)}>
                Next <Icon icon={ChevronRight} />
              </Button>
            </nav>
          )}
        </div>
      }
      size="lg"
      footer={footer}
    >
      {body}
    </Drawer>
  );
}

/** Answer 2504: the open request in the desk's third column (the drawer's content, without the overlay). */
function ApprovalPane({ row, defaultDecision, onDone, actionable, live }: { row: ApprovalRow; defaultDecision: Decision; onDone: (text: string) => void; actionable: boolean; live?: LiveDecision }) {
  const { body, footer } = useApprovalDecision(row, defaultDecision, onDone, actionable, live);
  return (
    <Card title={`${row.summary} · ${row.requester}`}>
      <div className="yx-plt-stack">
        <span className="yx-plt-muted">
          {row.ref} · {row.detail}
        </span>
        {body}
        {footer}
      </div>
    </Card>
  );
}

/**
 * PLT-04 live (P03 approvals engine). The page maps the engine's rows (waiting rows are task ids; delegated ones carry
 * onBehalfOf; a row with decideAt is decided on its own page) and turns "done" texts into toasts.
 */
export interface LiveApprovals {
  today: Date;
  onRetry?: () => void;
  /** Approve, or do not approve with a reason the requester sees. */
  onDecide: (row: ApprovalRow, decision: 'approve' | 'reject' | 'send_back', reason: string) => Promise<unknown>;
  /** Approve several: the server checks each again. Returns the ones it refused, with why. */
  onBulkApprove: (rows: ApprovalRow[]) => Promise<{ id: string; message: string }[]>;
  /** Answer 2503: do not approve several with one reason every requester sees; the server checks each again. Returns the refused ones. */
  onBulkReject?: (rows: ApprovalRow[], reason: string) => Promise<{ id: string; message: string }[]>;
  /** "Set up delegation" opens "When I am away": the designed delegation form (PLT-07). */
  delegation: LiveDelegation;
  /** Success messages (toasts). */
  onDone: (text: string) => void;
  /** Shown under the list (approve from chat apps). */
  footer?: ReactNode;
  /** Answers 2501 / 2502: move an approval to someone else (my own, and everyone's for HR). */
  reassign?: LiveReassign;
  /** T2-E 50 (2873): the "Decided by me" period (days). */
  decidedDays?: 30 | 90 | 365;
  onDecidedDays?: (days: 30 | 90 | 365) => void;
  /** 3012: a request's files (a timesheet week's), with Open, for its approver. */
  files?: LiveApprovalFiles;
}

export interface ApprovalsInboxScreenProps {
  waiting: ApprovalRow[];
  sent: ApprovalRow[];
  history: ApprovalRow[];
  defaultTab?: ApprovalTab;
  openId?: string;
  defaultDecision?: Decision;
  defaultSelected?: string[];
  bulkConfirmOpen?: boolean;
  /** Answer 2503: the bulk "Do not approve" dialog open for defaultSelected. */
  bulkRejectOpen?: boolean;
  /** Answer 2500: everyone's pending approvals (HR with workflow.approvals.oversee); the tab shows only when given. */
  everyone?: ApprovalRow[];
  /** T2-E 50 (2873): what I approved, did not approve or sent back in the period; the tab shows only when given. */
  decided?: ApprovalRow[];
  /** Answer 2504: the three-column desk (groups, list, request). By default from the screen: 1440 px or wider. */
  desk?: boolean;
  state?: 'ready' | 'loading' | 'error';
  live?: LiveApprovals;
}

// PLT-04 · Approvals inbox (tabs, filters, bulk, side panel). APX-D §1.1 Approvals. Manager page: no company button.
export function ApprovalsInboxScreen({ waiting, sent, history, defaultTab = 'waiting', openId, defaultDecision, defaultSelected, bulkConfirmOpen, bulkRejectOpen, everyone, decided, desk: deskProp, state = 'ready', live }: ApprovalsInboxScreenProps) {
  const wide = useMinWidth(1440);
  const desk = deskProp ?? wide;
  const [tab, setTab] = useState<string>(defaultTab);
  const [own, setItems] = useState(() => byUrgency(waiting));
  // Live: the rows are the server's; a decided one leaves when the list reloads.
  const items = live ? byUrgency(waiting) : own;
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [openDecision, setOpenDecision] = useState<Decision>(null);
  const [confirmIds, setConfirmIds] = useState<string[] | null>(bulkConfirmOpen ? defaultSelected ?? [] : null);
  const [rejectIds, setRejectIds] = useState<string[] | null>(bulkRejectOpen ? defaultSelected ?? [] : null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectTried, setRejectTried] = useState(false);
  const [away, setAway] = useState(false);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ title: string; message: string }[]>([]);
  const [refusedVerb, setRefusedVerb] = useState<'approved' | 'decided'>('approved');
  const [rowError, setRowError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const today = live?.today ?? TODAY;
  const mine = items.filter((r) => !r.onBehalfOf);
  const delegated = items.filter((r) => r.onBehalfOf);
  const tabRows = tab === 'waiting' ? mine : tab === 'delegated' ? delegated : tab === 'sent' ? sent : tab === 'everyone' ? everyone ?? [] : tab === 'decided' ? decided ?? [] : history;
  // T2-E 50 (2873): the period of "Decided by me" (3 months by default; the live page asks the server for it).
  const [ownDays, setOwnDays] = useState<30 | 90 | 365>(90);
  const days = live?.decidedDays ?? ownDays;
  // Keka ideas (2026-11): the kinds waiting in this tab, with counts, as one pick-one control (All or one kind).
  const [kind, setKind] = useState<string>('all');
  const kinds = approvalKinds(tabRows);
  const shownKind = kinds.some((k) => k.kind === kind) ? kind : 'all';
  const rows = shownKind === 'all' ? tabRows : tabRows.filter((r) => r.type === shownKind);
  const current = (tab === 'everyone' ? everyone ?? [] : [...items, ...sent, ...history, ...(decided ?? [])]).find((r) => r.id === open) ?? null;
  const decide = (ids: string[], text: string) => {
    const next = rows.filter((r) => !ids.includes(r.id));
    if (!live) setItems((xs) => xs.filter((x) => !ids.includes(x.id)));
    setAnnounce(`${text}: ${ids.length} request${ids.length === 1 ? '' : 's'}.`);
    // Stay in the panel and move to the next request, if there is one.
    const at = rows.findIndex((r) => r.id === ids[0]);
    setOpen(ids.length === 1 && next.length > 0 ? next[Math.min(at, next.length - 1)].id : null);
    setOpenDecision(null);
  };
  const doneText = (r: ApprovalRow, text: string) => (text.startsWith('Reassigned') ? `${text}: ${r.summary}. Both approvers are told.` : `${text}: ${r.summary}${r.requester ? `. ${r.requester} is told by email and in their bell.` : '.'}`);
  const approveRow = async (r: ApprovalRow) => {
    if (!live) return decide([r.id], 'Approved');
    setBusyRow(r.id);
    setRowError(null);
    try {
      await live.onDecide(r, 'approve', '');
      live.onDone(doneText(r, 'Approved'));
      decide([r.id], 'Approved');
    } catch (e) {
      setRowError(e instanceof Error && e.message ? `${r.summary}: ${e.message}` : 'That did not work. Try again.');
    } finally {
      setBusyRow(null);
    }
  };
  const openRow = (id: string, d: Decision = null) => {
    setOpen(id);
    setOpenDecision(d);
  };
  const actionable = tab === 'waiting' || tab === 'delegated';
  const closeRow = () => {
    setOpen(null);
    setOpenDecision(null);
  };
  // The request, in the drawer (below 1440 px) or the desk's third column.
  const paneProps = (r: ApprovalRow) => ({
    row: r,
    defaultDecision: openDecision ?? (r.id === openId ? defaultDecision ?? null : null),
    onDone: (t: string) => {
      live?.onDone(doneText(r, t));
      decide([r.id], t);
    },
    actionable: tab === 'everyone' || (actionable && items.some((x) => x.id === r.id)),
    live: live ? { decide: (d: 'approve' | 'reject' | 'send_back', reason: string) => live.onDecide(r, d, reason), today, reassign: live.reassign, onlyReassign: tab === 'everyone', files: live.files } : undefined,
  });
  const overdue = overdueCount(items, today);
  // T2-G 84b: the page's words in the reader's language.
  const t = useYxT('approvals');
  const COL: Record<string, string> = { requester: t('colRequester'), type: t('colType'), due: t('colDue'), status: t('colStatus'), approver: t('colApprover') };
  const worded = (cs: TableColumn<ApprovalRow>[]) => cs.map((c) => (COL[c.key] ? { ...c, header: COL[c.key]! } : c));
  const page = (
      <ListPage
        title={t('title')}
        description={t('description')}
        // The list's normal page size: an inbox of many waiting requests genuinely needs the room (pages of 3 hid
        // requests on later pages from managers and the walk-throughs, 7 Dec 2026).
        facts={`${t('facts', { n: items.length })}${overdue ? ` · ${t('overdue', { n: overdue })}` : ''}`}
        actions={<Button onClick={live ? () => setAway(true) : undefined}>{t('delegation')}</Button>}
        above={
          <>
            <span className="yx-visually-hidden" aria-live="polite">
              {announce}
            </span>
            {rowError && (
              <InlineAlert tone="danger" title={t('notApproved')}>
                {rowError}
              </InlineAlert>
            )}
            {refused.length > 0 && (
              <InlineAlert tone="warning" title={`${refused.length} request${refused.length === 1 ? ' was' : 's were'} not ${refusedVerb}`} actions={<Button size="sm" onClick={() => setRefused([])}>{t('dismiss')}</Button>}>
                <ul className="yx-plt-list">
                  {refused.map((x) => (
                    <li key={x.title}>
                      {x.title}: {x.message}
                    </li>
                  ))}
                </ul>
              </InlineAlert>
            )}
          </>
        }
        tabs={[
          { id: 'waiting', label: t('waiting'), count: mine.length },
          { id: 'delegated', label: t('delegated'), count: delegated.length },
          { id: 'sent', label: t('sent'), count: sent.length },
          { id: 'history', label: t('history') },
          ...(decided ? [{ id: 'decided', label: t('decided') }] : []),
          ...(everyone ? [{ id: 'everyone', label: t('everyone'), count: everyone.length }] : []),
        ]}
        tab={tab}
        onTabChange={setTab}
        beforeTable={
          (!desk && kinds.length > 1) || tab === 'decided' ? (
            <div className="yx-plt-row">
              {tab === 'decided' && (
                <Segment
                  label={t('decidedIn')}
                  value={String(days) as '30' | '90' | '365'}
                  onChange={(v) => {
                    const n = Number(v) as 30 | 90 | 365;
                    setOwnDays(n);
                    live?.onDecidedDays?.(n);
                  }}
                  options={[{ value: '30', label: t('days30') }, { value: '90', label: t('months3') }, { value: '365', label: t('months12') }]}
                />
              )}
              {!desk && kinds.length > 1 && (
                <Segment
                  label={t('kind')}
                  value={shownKind}
                  onChange={setKind}
                  options={[{ value: 'all', label: t('all', { n: tabRows.length }) }, ...kinds.map((k) => ({ value: k.kind, label: `${k.kind} · ${k.count}` }))]}
                />
              )}
            </div>
          ) : undefined
        }
        label={t('table')}
        columns={worded(tab === 'everyone' ? everyoneColumns(today, Boolean(live)) : approvalColumns(!actionable, today, Boolean(live)))}
        rows={rows}
        getRowId={(r) => r.id}
        key={tab}
        filters={[
          { key: 'type', label: t('type'), type: 'multi', options: (live ? [...new Set([...items, ...sent, ...history].map((r) => r.type))] : APPROVAL_TYPES).map((t) => ({ value: t, label: t })) },
          ...(tab === 'sent' || tab === 'decided' ? [] : [{ key: 'due', label: t('due'), type: 'date' as const }]),
          // T2-E 49 (answer 2872): who asked (a person, or my direct or whole team), and the request's status where it varies.
          ...(tab === 'sent' ? [] : [{ key: 'askedBy', label: t('askedBy'), type: 'multi' as const, options: askedByOptions(tabRows) }]),
          ...(tab === 'sent' || tab === 'history' || tab === 'decided' ? [{ key: 'requestStatus', label: t('status'), type: 'multi' as const, options: STATUS_OPTIONS }] : []),
        ]}
        filterValue={approvalFilterValue}
        searchPlaceholder={t('search')}
        state={state}
        onRetry={live?.onRetry}
        empty={
          <EmptyState
            title={tab === 'waiting' ? t('emptyWaiting') : tab === 'delegated' ? t('emptyDelegated') : t('emptyOther')}
            description={tab === 'waiting' ? t('emptyWaitingText') : undefined}
          />
        }
        selectable={actionable}
        defaultSelected={defaultSelected}
        bulkActions={(ids) => {
          const check = bulkApprovable(items, ids);
          const no = bulkNotApprovable(items, ids);
          return (
            <>
              {check.ok ? (
                <Button variant="approve" size="sm" onClick={() => setConfirmIds(ids)}>
                  Approve {ids.length}
                </Button>
              ) : (
                <span className="yx-plt-muted">{check.reason}</span>
              )}
              {no.ok ? (
                <Button size="sm" onClick={() => setRejectIds(ids)}>
                  Do not approve {ids.length}
                </Button>
              ) : (
                no.reason !== check.reason && <span className="yx-plt-muted">{no.reason}</span>
              )}
            </>
          );
        }}
        rowButtons={
          actionable
            ? (r) =>
                r.lowRisk ? (
                  <Button variant="approve" size="sm" icon={Check} loading={busyRow === r.id} onClick={() => void approveRow(r)}>
                    Approve
                  </Button>
                ) : (
                  <Button variant="review" size="sm" onClick={() => openRow(r.id)}>
                    Review
                  </Button>
                )
            : undefined
        }
        rowActions={
          actionable
            ? (r) =>
                live ? (
                  <>
                    <MenuItem onSelect={() => openRow(r.id)}>{t('open')}</MenuItem>
                    {!r.decideAt && <MenuItem onSelect={() => openRow(r.id, 'reject')}>{t('doNotApprove')}</MenuItem>}
                  </>
                ) : (
                  <>
                    <MenuItem onSelect={() => setOpen(r.id)}>{t('open')}</MenuItem>
                    <MenuItem onSelect={() => setOpen(r.id)}>{t('sendBack')}</MenuItem>
                    <MenuItem destructive onSelect={() => setOpen(r.id)}>
                      Reject
                    </MenuItem>
                  </>
                )
            : undefined
        }
        onRowClick={(r) => openRow(r.id)}
        activeRowId={open}
      >
        {current && !desk && <ApprovalDrawer key={`${current.id}-${openDecision ?? ''}`} {...paneProps(current)} list={rows} onMove={(id) => openRow(id)} onClose={closeRow} />}
        {confirmIds && (
          <ConfirmDialog
            open
            onOpenChange={(o) => !o && setConfirmIds(null)}
            title={`Approve ${confirmIds.length} ${items.find((i) => i.id === confirmIds[0])?.type.toLowerCase() ?? ''} requests?`}
            consequence="Each request is checked again before approval. Requesters are notified."
            confirmLabel={`Approve ${confirmIds.length}`}
            onConfirm={async () => {
              if (!live) return decide(confirmIds, 'Approved');
              const picked = items.filter((r) => confirmIds.includes(r.id));
              const failed = await live.onBulkApprove(picked);
              const ok = picked.length - failed.length;
              setRefusedVerb('approved');
              setRefused(failed.map((f) => ({ title: picked.find((r) => r.id === f.id)?.summary ?? f.id, message: f.message })));
              if (ok) live.onDone(`Approved ${ok} request${ok === 1 ? '' : 's'}. The people who asked are told.`);
              decide(confirmIds, 'Approved');
            }}
          />
        )}
        {rejectIds && (
          <ConfirmDialog
            open
            onOpenChange={(o) => {
              if (o) return;
              setRejectIds(null);
              setRejectReason('');
              setRejectTried(false);
            }}
            title={`Do not approve ${rejectIds.length} request${rejectIds.length === 1 ? '' : 's'}?`}
            consequence="Each request is checked again. Everyone who asked sees the same reason, by email and in their bell."
            confirmLabel={`Do not approve ${rejectIds.length}`}
            destructive
            onConfirm={async () => {
              setRejectTried(true);
              // Never a disabled button: pressed without a reason, the field says so and takes focus.
              if (!rejectReason.trim()) {
                setTimeout(() => document.getElementById('ap-bulk-reason')?.focus(), 0);
                return false;
              }
              if (!live?.onBulkReject) return decide(rejectIds, 'Not approved');
              const picked = items.filter((r) => rejectIds.includes(r.id));
              const failed = await live.onBulkReject(picked, rejectReason.trim());
              const ok = picked.length - failed.length;
              setRefusedVerb('decided');
              setRefused(failed.map((f) => ({ title: picked.find((r) => r.id === f.id)?.summary ?? f.id, message: f.message })));
              if (ok) live.onDone(`Not approved: ${ok} request${ok === 1 ? '' : 's'}. The people who asked are told why.`);
              decide(rejectIds, 'Not approved');
              setRejectReason('');
              setRejectTried(false);
            }}
          >
            <FormField id="ap-bulk-reason" label="Reason" required helper="Everyone who asked sees this reason." error={rejectTried && !rejectReason.trim() ? 'Say why, so the people who asked know.' : null}>
              <TextArea value={rejectReason} onChange={setRejectReason} rows={3} />
            </FormField>
          </ConfirmDialog>
        )}
        {live && away && (
          <Drawer open onOpenChange={(o) => !o && setAway(false)} title={t('away')} subtitle={t('awayText')} size="md">
            <DelegationForm key={live.delegation.current?.id ?? 'new'} live={live.delegation} />
          </Drawer>
        )}
      </ListPage>
  );
  return (
    <DesktopFrame area="home" panelTitle="Home" panel={homePanel('Approvals', items.length)} scope="none">
      {desk ? (
        // Answer 2504: at 1440 px or wider, three columns: kinds of request, the list, and the open request.
        <div className="yx-plt-desk">
          <div className="yx-plt-desk__groups">
            <Segment
              label={t('kind')}
              orientation="vertical"
              value={shownKind}
              onChange={setKind}
              options={[{ value: 'all', label: t('all', { n: tabRows.length }) }, ...kinds.map((k) => ({ value: k.kind, label: `${k.kind} · ${k.count}` }))]}
            />
          </div>
          <div className="yx-plt-desk__list">{page}</div>
          <aside className="yx-plt-desk__detail" aria-label={t('theRequest')}>
            {current ? <ApprovalPane key={`${current.id}-${openDecision ?? ''}`} {...paneProps(current)} /> : <EmptyState compact title={t('choose')} description={t('chooseText')} />}
          </aside>
        </div>
      ) : (
        page
      )}
      {live?.footer}
    </DesktopFrame>
  );
}

/** Mobile approval card (UI brief §5). */
function ApprovalCardMobile({ r, onApprove, onOpen }: { r: ApprovalRow; onApprove: () => void; onOpen: () => void }) {
  const t = useYxT('approvals');
  return (
    <Card>
      <div className="yx-plt-stack" data-gap="sm">
        <div className="yx-plt-row" data-justify="between">
          <PersonLabel name={r.requester} secondary={r.requesterRole} />
          <Badge>{r.type}</Badge>
        </div>
        <strong>{r.summary}</strong>
        <span className="yx-plt-muted">
          {r.detail}
          {r.onBehalfOf ? t('forWhom', { who: r.onBehalfOf }) : ''}
        </span>
        <span>
          <DueCell due={r.due} />
        </span>
        {r.context[0] && <span className="yx-plt-muted">{r.context[0]}</span>}
        {!r.policy.ok && <Badge tone="warning">{r.policy.reason}</Badge>}
        <div className="yx-plt-card-actions">
          <Button variant="review" onClick={onOpen}>{r.lowRisk ? t('details') : t('review')}</Button>
          {r.lowRisk && (
            <Button variant="approve" onClick={onApprove}>
              {t('approve')}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function ApprovalSheet({ row, defaultDecision, onDone, onClose, live }: { row: ApprovalRow; defaultDecision: Decision; onDone: (t: string) => void; onClose: () => void; live?: LiveDecision }) {
  const { body, footer } = useApprovalDecision(row, defaultDecision, onDone, true, live);
  return (
    <BottomSheet open onOpenChange={(o) => !o && onClose()} title={`${row.summary} · ${row.requester}`} description={row.ref} footer={footer}>
      {body}
    </BottomSheet>
  );
}

// PLT-04 · Approvals inbox (phone: Requests › Approvals cards).
export function ApprovalsInboxPhone({ waiting, openId, defaultDecision, state = 'ready', live: liveApprovals }: { waiting: ApprovalRow[]; openId?: string; defaultDecision?: Decision; state?: 'ready' | 'loading' | 'error'; /** T2-H: the approvals engine (the desk inbox's own calls); the list is the server's. */ live?: LiveApprovals }) {
  // T2-G 84b (2911): the phone list in the reader's language.
  const t = useYxT('approvals');
  const [own, setItems] = useState(() => byUrgency(waiting));
  const items = liveApprovals ? byUrgency(waiting) : own;
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [live, setLive] = useState('');
  const { toast } = useToast();
  const current = items.find((r) => r.id === open);
  const approve = (id: string, text = t('approved')) => {
    if (!liveApprovals) setItems((xs) => xs.filter((x) => x.id !== id));
    setOpen(null);
    setLive(text);
    liveApprovals?.onDone(text);
  };
  // Live: one click calls the decide API; a refusal stays on the card's list and says why.
  const approveOne = async (r: ApprovalRow) => {
    if (!liveApprovals) return approve(r.id);
    try {
      await liveApprovals.onDecide(r, 'approve', '');
      approve(r.id, t('approvedOne', { what: r.summary }));
    } catch (e) {
      toast({ tone: 'error', title: t('notApproved'), description: e instanceof Error ? e.message : t('retry') });
    }
  };
  const lowRiskLeave = items.filter((i) => i.lowRisk && i.type === 'Leave');
  const approveAll = async () => {
    if (!liveApprovals) return lowRiskLeave.forEach((i) => approve(i.id));
    const refused = await liveApprovals.onBulkApprove(lowRiskLeave);
    const ok = lowRiskLeave.length - refused.length;
    if (ok) approve('', ok === 1 ? t('approvedLeaveOne') : t('approvedLeave', { n: ok }));
    if (refused.length) toast({ tone: 'error', title: t('notApprovedN', { n: refused.length }), description: refused[0].message });
  };
  return (
    <PhoneFrame tab="requests" title={t('title')}>
      <span className="yx-visually-hidden" aria-live="polite">
        {live}
      </span>
      {lowRiskLeave.length > 1 && (
        <Button variant="approve" fullWidth onClick={() => void approveAll()}>
          {t('approveLeave', { n: lowRiskLeave.length })}
        </Button>
      )}
      {state === 'loading' ? (
        <Skeleton height={160} />
      ) : state === 'error' ? (
        <ErrorState title={t('loadError')} description={t('retry')} onRetry={liveApprovals?.onRetry} />
      ) : items.length === 0 ? (
        <EmptyState compact title={t('emptyWaiting')} />
      ) : (
        items.map((r) => <ApprovalCardMobile key={r.id} r={r} onApprove={() => void approveOne(r)} onOpen={() => setOpen(r.id)} />)
      )}
      {current && (
        <ApprovalSheet
          key={current.id}
          row={current}
          defaultDecision={current.id === openId ? defaultDecision ?? null : null}
          onDone={(t) => approve(current.id, t)}
          onClose={() => setOpen(null)}
          live={liveApprovals ? { decide: (d, reason) => liveApprovals.onDecide(current, d, reason), today: liveApprovals.today, reassign: liveApprovals.reassign, files: liveApprovals.files } : undefined}
        />
      )}
    </PhoneFrame>
  );
}

/* ================================================================ PLT-05 Request sheet */

export type RequestTypeId = 'leave' | 'wfh' | 'onduty' | 'compoff' | 'regularise' | 'shiftswap' | 'expense' | 'advance' | 'letter' | 'ticket' | 'job';
interface RequestType {
  id: RequestTypeId;
  label: string;
  /** Sheet title once chosen: "Apply for leave". */
  title: string;
  desc: string;
  icon: typeof CalendarDays;
  group: (typeof TYPE_GROUPS)[number];
}
/** Every request an employee can raise, grouped (founder review 30 Sep 2026). */
const REQUEST_TYPES: RequestType[] = [
  { id: 'leave', label: 'Leave', title: 'Apply for leave', desc: 'Casual, sick, earned or unpaid', icon: CalendarDays, group: 'Time off' },
  { id: 'wfh', label: 'Work from home', title: 'Work from home', desc: 'One or more days away from office', icon: Laptop, group: 'Time off' },
  { id: 'onduty', label: 'On duty', title: 'Mark on duty', desc: 'Client visit, training or travel for work', icon: Briefcase, group: 'Time off' },
  { id: 'compoff', label: 'Comp-off', title: 'Claim a comp-off', desc: 'A day off for working on a holiday', icon: CalendarPlus, group: 'Time off' },
  { id: 'regularise', label: 'Regularise attendance', title: 'Regularise attendance', desc: 'Missed or wrong check-in or check-out', icon: Clock, group: 'Attendance' },
  { id: 'shiftswap', label: 'Shift swap', title: 'Swap a shift', desc: 'Exchange a shift with a colleague', icon: ArrowLeftRight, group: 'Attendance' },
  { id: 'expense', label: 'Expense claim', title: 'Claim an expense', desc: 'Travel, meals, internet, client visits', icon: Receipt, group: 'Money' },
  { id: 'advance', label: 'Salary advance', title: 'Ask for a salary advance', desc: 'Recovered from the next salaries', icon: Wallet, group: 'Money' },
  { id: 'letter', label: 'Letter or certificate', title: 'Request a letter', desc: 'Employment, address proof, salary or bonafide', icon: FileText, group: 'Documents' },
  // T2-F 81 (answer 2886): "+ New" also offers a helpdesk ticket and, for managers, a job request.
  { id: 'ticket', label: 'Helpdesk ticket', title: 'Raise a ticket', desc: 'Ask HR, IT, payroll or admin for help', icon: LifeBuoy, group: 'Help' },
  { id: 'job', label: 'Job request', title: 'Ask to hire', desc: 'A new or replacement position in your team', icon: UserPlus, group: 'Hiring' },
];
const TYPE_GROUPS = ['Time off', 'Attendance', 'Money', 'Documents', 'Help', 'Hiring'] as const;

/** One request type to pick (a built-in one or a company request type). */
function TypeButton({ icon, label, desc, onClick }: { icon: typeof CalendarDays; label: string; desc: string | null; onClick: () => void }) {
  return (
    <button type="button" className="yx-plt-type" onClick={onClick}>
      <Icon icon={icon} size="md" />
      <span className="yx-plt-type__text">
        <span>{label}</span>
        {desc && <span className="yx-plt-type__desc">{desc}</span>}
      </span>
    </button>
  );
}

/** The type buttons, grouped (PLT-05); the sample sheet and the live "+ New" both draw them. */
function TypeGroups({ types, onPick }: { types: RequestType[]; onPick: (t: RequestTypeId) => void }) {
  return (
    <>
      {TYPE_GROUPS.map((g) => {
        const list = types.filter((t) => t.group === g);
        return list.length === 0 ? null : (
          <section key={g} className="yx-plt-stack" data-gap="sm" aria-label={g}>
            <h3 className="yx-plt-h">{g}</h3>
            <div className="yx-plt-types" role="group" aria-label={g}>
              {list.map((t) => (
                <TypeButton key={t.id} icon={t.icon} label={t.label} desc={t.desc} onClick={() => onPick(t.id)} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

const typeMatches = (q: string) => (t: RequestType) => !q || `${t.label} ${t.desc}`.toLowerCase().includes(q);

const LEAVE_BALANCES: Record<string, number> = { casual: 4, sick: 5, earned: 9 };
const LEAVE_OPTIONS = [
  { value: 'casual', label: 'Casual leave', description: '4 days left' },
  { value: 'sick', label: 'Sick leave', description: '5 days left' },
  { value: 'earned', label: 'Earned leave', description: '9 days left' },
  { value: 'unpaid', label: 'Unpaid leave (LWP)', description: 'Deducted from pay' },
];
const SESSIONS = [
  { value: 'am', label: 'Morning off' },
  { value: 'pm', label: 'Afternoon off' },
];
/** Team leave already booked, for "Team" in the summary (same people as the manager home). */
const TEAM_OFF: { name: string; date: Date }[] = [
  { name: 'Kavya Reddy', date: new Date(2026, 9, 1) },
  { name: 'Vikram Rao', date: new Date(2026, 9, 1) },
  { name: 'Rahul Nair', date: new Date(2026, 8, 30) },
  { name: 'Meera Krishnan', date: new Date(2026, 9, 12) },
];
/** Sick leave longer than this needs a medical certificate (starter policy). */
const SICK_CERT_AFTER_DAYS = 2;

function teamOffText(from: Date | null, to: Date | null) {
  if (!from || !to) return 'Choose dates to see who else is off';
  const hits = TEAM_OFF.filter((t) => t.date >= from && t.date <= to);
  if (hits.length === 0) return 'Nobody else in your team is off';
  const byDay = new Map<string, string[]>();
  for (const h of hits) byDay.set(formatDate(h.date).replace(/ \d{4}$/, ''), [...(byDay.get(formatDate(h.date).replace(/ \d{4}$/, '')) ?? []), h.name]);
  return [...byDay].map(([day, names]) => `${names.join(', ')} off on ${day}`).join(' · ');
}

export interface RequestSheetProps {
  defaultType?: RequestTypeId | null;
  defaultLeaveType?: string;
  defaultFrom?: Date | null;
  defaultTo?: Date | null;
  /** Proxy raiser (YX-WF-18): shows "On behalf of". */
  proxy?: boolean;
  defaultSubject?: string | null;
  submitted?: boolean;
  /** Attendance locked before this date (P08). */
  lockedBefore?: Date;
}

function EffectSummary({ rows, tone }: { rows: [string, ReactNode][]; tone?: 'warning' }) {
  return (
    <section className="yx-plt-effect" aria-live="polite" aria-label="What this request does" data-tone={tone}>
      <h3 className="yx-plt-h">What this request does</h3>
      <dl>
        {rows.map(([k, v]) => (
          <Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

/**
 * Type picker → type form with live summary (founder review 30 Sep 2026). Returns the sheet's title, body and a
 * footer with Cancel / Send, so the desk drawer and the phone bottom sheet keep Send always visible.
 */
function useRequestSheet({ defaultType = null, defaultLeaveType = 'casual', defaultFrom = null, defaultTo = null, proxy, defaultSubject = null, submitted: submittedProp, lockedBefore }: RequestSheetProps) {
  const [type, setType] = useState<RequestTypeId | null>(defaultType);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<string | null>(defaultSubject);
  const [leaveType, setLeaveType] = useState<string | null>(defaultLeaveType);
  const [from, setFrom] = useState<Date | null>(defaultFrom);
  const [to, setTo] = useState<Date | null>(defaultTo);
  const [halfFirst, setHalfFirst] = useState(false);
  const [halfFirstSession, setHalfFirstSession] = useState<string | null>('pm');
  const [halfLast, setHalfLast] = useState(false);
  const [halfLastSession, setHalfLastSession] = useState<string | null>('am');
  const [split, setSplit] = useState(false);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState<string | null>('travel');
  const [spentOn, setSpentOn] = useState<Date | null>(null);
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState(0);
  const [submitted, setSubmitted] = useState(Boolean(submittedProp));
  const [tried, setTried] = useState(false);
  const subjectName = PEOPLE.find((p) => p.id === subject)?.name;
  const chosen = REQUEST_TYPES.find((t) => t.id === type);

  // Leave maths: working days minus half days, against the balance of the chosen type.
  const balance = LEAVE_BALANCES[leaveType ?? ''] ?? Infinity;
  const base = leaveEffect({ balance: Number.isFinite(balance) ? balance : 999, from, to, holidays: HOLIDAYS_2026, lockedBefore });
  const sameDay = from && to && from.getTime() === to.getTime();
  const days = Math.max(0, base.days - (halfFirst ? 0.5 : 0) - (halfLast && !sameDay ? 0.5 : 0));
  const unpaidDays = leaveType === 'unpaid' ? days : split ? Math.max(0, days - balance) : 0;
  const paidDays = days - unpaidDays;
  const overBalance = leaveType !== 'unpaid' && !split && days > balance;
  const needsCert = leaveType === 'sick' && days > SICK_CERT_AFTER_DAYS;
  const limit = category === 'meals' ? 1500 : 5000;

  const pickType = (t: RequestTypeId, leave?: string) => {
    setType(t);
    if (leave) setLeaveType(leave);
    setTried(false);
  };
  const submit = () => {
    setTried(true);
    if (type === 'leave' && (!from || !to || overBalance || (needsCert && files === 0))) return;
    if (type === 'expense' && (!amount || !spentOn || files === 0)) return;
    if ((type === 'wfh' || type === 'onduty' || type === 'compoff' || type === 'regularise' || type === 'shiftswap') && !from) return;
    if (type === 'advance' && !amount) return;
    setSubmitted(true);
  };

  const title = submitted ? 'Request sent' : chosen ? chosen.title : 'What do you want to request?';
  const changeType = !submitted && chosen ? (
    <Link
      href="#"
      onClick={(e) => {
        e.preventDefault();
        setType(null);
      }}
    >
      Change type
    </Link>
  ) : null;

  let body: ReactNode;
  if (submitted)
    body = (
      <InlineAlert tone="success" title="Request sent">
        {subjectName ? `Raised on behalf of ${subjectName}. They are told by SMS and on the kiosk. ` : ''}LV-26-01851 is waiting for Karthik Subramanian. You can follow it in My requests.
      </InlineAlert>
    );
  else if (!type) {
    const q = query.trim().toLowerCase();
    const matches = REQUEST_TYPES.filter(typeMatches(q));
    body = (
      <div className="yx-plt-stack">
        {proxy && (
          <FormField label="On behalf of" helper="HR and managers can raise requests for people in their scope. The approval chain follows that person.">
            <PersonPicker people={PEOPLE.filter((p) => p.id !== 'e1')} value={subject} onChange={setSubject} placeholder="Myself" clearable />
          </FormField>
        )}
        <TextField value={query} onChange={setQuery} aria-label="Search request types" placeholder="Search: leave, advance, letter…" />
        {!q && (
          <div className="yx-plt-row">
            <span className="yx-plt-muted">You used recently:</span>
            <Button size="sm" icon={CalendarDays} onClick={() => pickType('leave', 'casual')}>
              Casual leave
            </Button>
            <Button size="sm" icon={Receipt} onClick={() => pickType('expense')}>
              Expense claim
            </Button>
          </div>
        )}
        {matches.length === 0 && <EmptyState compact title="No request type matches." description="Try another word, or ask HR from Help." />}
        <TypeGroups types={matches} onPick={(t) => pickType(t)} />
      </div>
    );
  } else
    body = (
      <div className="yx-plt-stack">
        {proxy && (
          <FormField label="On behalf of">
            <PersonPicker people={PEOPLE.filter((p) => p.id !== 'e1')} value={subject} onChange={setSubject} placeholder="Myself" clearable />
          </FormField>
        )}
        {type === 'leave' && (
          <>
            <FormField label="Leave type" required>
              <Select
                options={LEAVE_OPTIONS}
                value={leaveType}
                onChange={(v) => {
                  setLeaveType(v);
                  setSplit(false);
                }}
              />
            </FormField>
            <FieldRow>
              <FormField label="From" required error={tried && !from ? 'Choose the first day of leave.' : null}>
                <DatePicker value={from} onChange={setFrom} />
              </FormField>
              <FormField label="To" required error={tried && !to ? 'Choose the last day of leave.' : null}>
                <DatePicker value={to} onChange={setTo} min={from ?? undefined} />
              </FormField>
            </FieldRow>
            <div className="yx-plt-half">
              <Checkbox label="Half day on the first day" checked={halfFirst} onChange={setHalfFirst} />
              {halfFirst && <Select size="sm" aria-label="First day: which half" options={SESSIONS} value={halfFirstSession} onChange={setHalfFirstSession} />}
            </div>
            {!sameDay && (
              <div className="yx-plt-half">
                <Checkbox label="Half day on the last day" checked={halfLast} onChange={setHalfLast} />
                {halfLast && <Select size="sm" aria-label="Last day: which half" options={SESSIONS} value={halfLastSession} onChange={setHalfLastSession} />}
              </div>
            )}
            {base.lateForPeriod && (
              <InlineAlert tone="warning" title="Attendance for this date is closed">
                {base.message} HR approves this request as an extra step.
              </InlineAlert>
            )}
            {overBalance && (
              <InlineAlert
                tone="danger"
                title="Not enough balance"
                actions={
                  <Button size="sm" onClick={() => setSplit(true)}>
                    Split into {balance} days {LEAVE_OPTIONS.find((o) => o.value === leaveType)?.label.toLowerCase()} + {days - balance} days unpaid
                  </Button>
                }
              >
                You have {balance} days left and asked for {days}. Shorten the dates, or split the rest into unpaid leave.
              </InlineAlert>
            )}
            {split && (
              <InlineAlert
                tone="info"
                title="Split into two requests"
                actions={
                  <Button size="sm" onClick={() => setSplit(false)}>
                    Undo split
                  </Button>
                }
              >
                {paidDays} days {LEAVE_OPTIONS.find((o) => o.value === leaveType)?.label.toLowerCase()} and {unpaidDays} days unpaid leave. Your manager approves both together.
              </InlineAlert>
            )}
            {needsCert && (
              <FormField label="Medical certificate" required error={tried && files === 0 ? 'Sick leave over 2 days needs a certificate. Add a photo or PDF.' : null} helper="Needed for sick leave over 2 days. Only HR and your manager can see it.">
                <FileUpload upload={async () => {}} accept={['.pdf', '.jpg', '.png']} multiple={false} onItemsChange={(it) => setFiles(it.length)} />
              </FormField>
            )}
            <FormField label="Reason" optional>
              <TextArea value={reason} onChange={setReason} rows={2} />
            </FormField>
            <EffectSummary
              rows={[
                ['Days', `${days} working day${days === 1 ? '' : 's'} (weekends and holidays skipped)${split ? `: ${paidDays} paid + ${unpaidDays} unpaid` : ''}`],
                ['Balance after', leaveType === 'unpaid' ? 'No balance used; pay is reduced' : `${Math.max(balance - paidDays, 0)} of ${balance} days`],
                ['Team', teamOffText(from, to)],
                ['Approver', subjectName ? `Manager of ${subjectName}` : 'Karthik Subramanian'],
              ]}
            />
          </>
        )}
        {type === 'expense' && (
          <>
            <FieldRow>
              <FormField label="Category" required>
                <Select
                  options={[
                    { value: 'travel', label: 'Local travel' },
                    { value: 'meals', label: 'Meals' },
                    { value: 'internet', label: 'Internet' },
                  ]}
                  value={category}
                  onChange={setCategory}
                />
              </FormField>
              <FormField label="Date of expense" required error={tried && !spentOn ? 'Choose the date on the receipt.' : null}>
                <DatePicker value={spentOn} onChange={setSpentOn} max={TODAY} />
              </FormField>
            </FieldRow>
            <FormField label="Amount" required error={tried && !amount ? 'Enter the amount on the receipt.' : null}>
              <CurrencyField value={amount} onChange={setAmount} />
            </FormField>
            <FormField label="What was it for?" optional helper="For example: cab to the Hosur plant for the quality audit.">
              <TextField value={description} onChange={setDescription} />
            </FormField>
            <FormField label="Receipt" required error={tried && files === 0 ? 'Add a photo or PDF of the receipt. Your manager checks it before approving.' : null}>
              <FileUpload upload={async () => {}} accept={['.pdf', '.jpg', '.png']} onItemsChange={(it) => setFiles(it.length)} />
            </FormField>
            <EffectSummary
              rows={[
                ['Limit for grade G5', `${formatINR(limit)} per claim`],
                ['Status', amount && amount > limit ? `Above limit by ${formatINR(amount - limit)}: needs Finance approval` : 'Within limit'],
                ['Paid with', 'October salary'],
              ]}
            />
          </>
        )}
        {(type === 'wfh' || type === 'onduty' || type === 'compoff' || type === 'regularise' || type === 'shiftswap') && (
          <>
            <FieldRow>
              <FormField label={type === 'regularise' ? 'Date' : type === 'compoff' ? 'Holiday you worked on' : 'From'} required error={tried && !from ? 'Choose a date.' : null}>
                <DatePicker value={from} onChange={setFrom} />
              </FormField>
              {(type === 'wfh' || type === 'onduty') && (
                <FormField label="To" required>
                  <DatePicker value={to} onChange={setTo} min={from ?? undefined} />
                </FormField>
              )}
            </FieldRow>
            {type === 'shiftswap' && (
              <FormField label="Swap with" required>
                <PersonPicker people={PEOPLE.filter((p) => p.id !== 'e1')} value={subject} onChange={setSubject} />
              </FormField>
            )}
            <FormField label="Reason" required={type !== 'wfh'} optional={type === 'wfh'}>
              <TextArea value={reason} onChange={setReason} rows={2} />
            </FormField>
            <EffectSummary
              rows={[
                ...(type === 'wfh' || type === 'onduty' ? ([['Days', `${base.days}`]] as [string, ReactNode][]) : []),
                ['Check-in', type === 'regularise' ? 'Your record for that day is corrected once approved' : type === 'compoff' ? 'Adds 1 comp-off day, to use within 60 days' : 'Remote check-in allowed on these days'],
                ['Approver', 'Karthik Subramanian'],
              ]}
            />
          </>
        )}
        {type === 'advance' && (
          <>
            <FormField label="Amount" required error={tried && !amount ? 'Enter how much you need.' : null} helper="Up to one month's net pay.">
              <CurrencyField value={amount} onChange={setAmount} />
            </FormField>
            <FormField label="Reason" required>
              <TextArea value={reason} onChange={setReason} rows={2} />
            </FormField>
            <EffectSummary rows={[['Recovery', amount ? `${formatINR(Math.ceil(amount / 3))} a month for 3 months` : 'Split over 3 salaries'], ['Approver', 'Karthik Subramanian, then Payroll']]} />
          </>
        )}
        {type === 'letter' && (
          <>
            <FormField label="Letter" required>
              <Select
                options={[
                  { value: 'employment', label: 'Employment letter' },
                  { value: 'address', label: 'Address proof' },
                  { value: 'salary', label: 'Salary certificate' },
                ]}
                value={category === 'travel' ? 'employment' : category}
                onChange={setCategory}
              />
            </FormField>
            <FormField label="Purpose" optional helper="For example: bank loan, visa, rental agreement.">
              <TextField value={description} onChange={setDescription} />
            </FormField>
            <EffectSummary rows={[['Ready in', 'About 1 working day, as a signed PDF in Documents & letters'], ['Approver', 'HR team']]} />
          </>
        )}
        {type === 'ticket' && (
          <>
            <FormField label="Who can help" required>
              <Select options={[{ value: 'hr', label: 'HR help desk' }, { value: 'it', label: 'IT help desk' }, { value: 'payroll', label: 'Payroll' }]} value={category === 'travel' ? 'hr' : category} onChange={setCategory} />
            </FormField>
            <FormField label="What do you need?" required>
              <TextArea value={description} onChange={setDescription} rows={3} />
            </FormField>
            <EffectSummary rows={[['First reply', 'Within 4 working hours'], ['Follow it', 'Helpdesk › My tickets']]} />
          </>
        )}
        {type === 'job' && (
          <>
            <FormField label="Job title" required>
              <TextField value={description} onChange={setDescription} />
            </FormField>
            <FormField label="Why" required>
              <Segment label="Why" value={category === 'replacement' ? 'replacement' : 'new'} onChange={setCategory} options={[{ value: 'new', label: 'A new position' }, { value: 'replacement', label: 'A replacement' }]} />
            </FormField>
            <EffectSummary rows={[['Approver', 'Karthik Subramanian, then HR'], ['Then', 'Recruiting opens the job']]} />
          </>
        )}
      </div>
    );

  const footer = submitted || !type ? undefined : (
    <>
      <Button onClick={() => setType(null)}>Cancel</Button>
      <Button variant="primary" onClick={submit} disabled={overBalance}>
        Send request
      </Button>
    </>
  );
  return { title, changeType, body, footer };
}

/** Kept for other screens that embed the form inline. */
export function RequestSheetBody(props: RequestSheetProps) {
  const { body, footer } = useRequestSheet(props);
  return (
    <div className="yx-plt-stack">
      {body}
      {footer && <div className="yx-plt-card-actions">{footer}</div>}
    </div>
  );
}

/** T2-F 81 (answer 2886): "+ New" in the top bar: the drawn type picker with only the types this person may raise;
 * picking one opens that type's live form (its own page). The inline forms wait for the approvals pass. */
export interface LiveRequestSheet {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  types: { id: RequestTypeId; href: string }[];
  onPick: (href: string) => void;
  /** Platform tools group 1 part 2: the company's own published request types this person may raise. */
  custom?: { id: string; name: string; description: string | null; href: string }[];
}

function LiveRequestPicker({ live }: { live: LiveRequestSheet }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const mine = REQUEST_TYPES.filter((t) => live.types.some((x) => x.id === t.id));
  const matches = mine.filter(typeMatches(q));
  const tc = useYxT('customRequest');
  const custom = (live.custom ?? []).filter((t) => !q || `${t.name} ${t.description ?? ''}`.toLowerCase().includes(q));
  const pickCustom = (href: string) => {
    live.onOpenChange(false);
    live.onPick(href);
  };
  const pick = (id: RequestTypeId) => {
    live.onOpenChange(false);
    live.onPick(live.types.find((x) => x.id === id)!.href);
  };
  return (
    <Drawer open={live.open} onOpenChange={live.onOpenChange} title="What do you want to request?" size="lg" description="Pick a type. Its form opens.">
      <div className="yx-plt-stack">
        {mine.length + (live.custom?.length ?? 0) > 0 && <TextField value={query} onChange={setQuery} aria-label="Search request types" placeholder="Search: leave, ticket, letter…" />}
        {custom.length > 0 && (
          <section className="yx-plt-stack" data-gap="sm" aria-label={tc('pickerGroup')}>
            <h3 className="yx-plt-h">{tc('pickerGroup')}</h3>
            <div className="yx-plt-types" role="group" aria-label={tc('pickerGroup')}>
              {custom.map((t) => (
                <TypeButton key={t.id} icon={FileText} label={t.name} desc={t.description} onClick={() => pickCustom(t.href)} />
              ))}
            </div>
          </section>
        )}
        {mine.length === 0 && !live.custom?.length ? (
          <EmptyState compact title="Nothing to request here yet." description="Your company has not set up requests you can raise. Ask HR from Help." />
        ) : matches.length === 0 && custom.length === 0 ? (
          <EmptyState compact title="No request type matches." description="Try another word, or ask HR from Help." />
        ) : (
          <TypeGroups types={matches} onPick={pick} />
        )}
      </div>
    </Drawer>
  );
}

// PLT-05 · Request sheet (desk: drawer over Home). Send lives in the drawer footer, always visible.
export function RequestSheetScreen(props: RequestSheetProps & { live?: LiveRequestSheet; /** A company request type's form (group 1 part 2). */ request?: LiveCustomRequest }) {
  if (props.request) return <LiveCustomRequestSheet live={props.request} />;
  if (props.live) return <LiveRequestPicker live={props.live} />;
  return <DesignRequestSheet {...props} />;
}

function DesignRequestSheet(props: RequestSheetProps) {
  const [open, setOpen] = useState(true);
  const { title, changeType, body, footer } = useRequestSheet(props);
  return (
    <DesktopFrame area="home" panelTitle="Home" panel={homePanel('Home')} scope="none">
      <PageHeader title="Home" actions={<Button variant="primary" onClick={() => setOpen(true)}>New request</Button>} />
      <Drawer open={open} onOpenChange={setOpen} title={title} meta={changeType} size="lg" description="Pick a type, fill the form and check the summary before sending." footer={footer}>
        {body}
      </Drawer>
    </DesktopFrame>
  );
}

// PLT-05 · Request sheet (phone: bottom sheet from Requests).
export function RequestSheetPhone(props: RequestSheetProps | { live: LiveCustomRequest }) {
  if ('live' in props) return <LiveCustomRequestPhone live={props.live} />;
  return <DesignRequestSheetPhone {...props} />;
}

function DesignRequestSheetPhone(props: RequestSheetProps) {
  const { title, changeType, body, footer } = useRequestSheet(props);
  return (
    <PhoneFrame tab="requests" title="Requests">
      <BottomSheet defaultOpen title={title} description={changeType ?? undefined} footer={footer}>
        {body}
      </BottomSheet>
    </PhoneFrame>
  );
}

/* ================================================================ PLT-06 My requests */

const shortDate = (d: Date) => formatDate(d).replace(/ \d{4}$/, '');
/** Approved leave that hasn't started can still be cancelled (founder review 30 Sep 2026). */
const canCancel = (r: MyRequest) => r.status === 'Approved' && !!r.startsOn && r.startsOn > TODAY;
const inProgress = (r: MyRequest) => r.status === 'Pending' || r.status === 'Sent back' || r.status === 'Draft' || canCancel(r);
/** Sent back to you first, then pending, then the rest, newest first. */
const RANK: Record<MyRequest['status'], number> = { 'Sent back': 0, Draft: 1, Pending: 2, Approved: 3, Rejected: 4, Withdrawn: 5 };
const byNeed = (rows: MyRequest[]) => [...rows].sort((a, b) => RANK[a.status] - RANK[b.status] || b.submitted.getTime() - a.submitted.getTime());

function WhereItIs({ r }: { r: MyRequest }) {
  // 2951: worded in the reader's language from the parts the web passes.
  const where = useRequestWhere();
  return (
    <span className="yx-plt-list__main">
      <span className={r.status === 'Sent back' ? 'yx-plt-warn' : undefined}>{r.where ? where.line(r.where) : r.latestStep}</span>
      {r.waitingOn && r.status === 'Pending' && <span className="yx-plt-muted">{where.with(r.waitingOn)}</span>}
    </span>
  );
}

const myColumns: TableColumn<MyRequest>[] = [
  {
    key: 'summary',
    header: 'Request',
    value: (r) => r.summary,
    render: (r) => (
      <span className="yx-plt-list__main">
        <span>{r.summary}</span>
        <span className="yx-plt-muted">
          {r.ref} · {r.type}
          {r.raisedBy ? ` · raised by ${r.raisedBy} on your behalf` : ''}
        </span>
      </span>
    ),
    width: 320,
  },
  { key: 'status', header: 'Status', type: 'status', value: (r) => r.status, statusTone: (v) => toneFor(v), width: 130 },
  { key: 'latestStep', header: 'Where it is', value: (r) => r.latestStep, render: (r) => <WhereItIs r={r} /> },
  { key: 'submitted', header: 'Submitted', value: (r) => r.submitted.getTime(), render: (r) => shortDate(r.submitted), width: 120 },
];

type MyAction = { kind: 'withdraw' | 'cancel'; id: string } | null;

function MyRequestConfirm({ action, items, onClose, onDone }: { action: MyAction; items: MyRequest[]; onClose: () => void; onDone: (id: string, patch: Partial<MyRequest>) => void }) {
  const r = items.find((i) => i.id === action?.id);
  if (!action || !r) return null;
  return action.kind === 'withdraw' ? (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Withdraw ${r.ref}?`}
      consequence="Approvers stop seeing it. You can raise a new request later."
      confirmLabel="Withdraw request"
      onConfirm={() => onDone(r.id, { status: 'Withdrawn', latestStep: 'Withdrawn by you' })}
    />
  ) : (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Cancel ${r.summary.split(' · ')[0].toLowerCase()} on ${r.summary.split(' · ')[1]?.replace(/ \(.*\)$/, '')}?`}
      consequence="Karthik Subramanian approves the cancellation. The days go back to your balance once it's approved."
      confirmLabel="Ask to cancel"
      onConfirm={() => onDone(r.id, { status: 'Pending', latestStep: 'Cancellation waiting for Karthik Subramanian', waitingOn: 'Karthik Subramanian', startsOn: undefined })}
    />
  );
}

const myButton = (r: MyRequest, act: (a: MyAction) => void) =>
  r.status === 'Sent back' ? (
    <Button size="sm" variant="review">Edit and resend</Button>
  ) : r.status === 'Pending' ? (
    <Button size="sm" onClick={() => act({ kind: 'withdraw', id: r.id })}>Withdraw</Button>
  ) : canCancel(r) ? (
    <Button size="sm" onClick={() => act({ kind: 'cancel', id: r.id })}>Cancel leave</Button>
  ) : null;

/** The live app (design audit step 2): requests from the approvals engine. "New request", withdraw and cancel wait for
 * a request sheet that reaches every module, so they are left out; each request is withdrawn from its own page. */
export interface LiveMyRequests {
  onRetry?: () => void;
  /** Platform tools group 1: open a request that has its own record (a company request). */
  onOpen?: (href: string) => void;
}

// PLT-06 · My requests: In progress / Completed, what needs you first, where each request is. Personal page: no company button.
export function MyRequestsScreen({ rows, state = 'ready', withdrawId, live }: { rows: MyRequest[]; state?: 'ready' | 'loading' | 'error'; withdrawId?: string; live?: LiveMyRequests }) {
  const tc = useYxT('customRequest');
  // T2-G 2914: the status words in the reader's language (the column keeps the English word for sorting and filters).
  const sw = useRequestStatus();
  const [own, setItems] = useState(() => byNeed(rows));
  const items = live ? byNeed(rows) : own;
  const [tab, setTab] = useState('open');
  const [action, setAction] = useState<MyAction>(withdrawId ? { kind: 'withdraw', id: withdrawId } : null);
  const open = items.filter(inProgress);
  const done = items.filter((r) => !inProgress(r));
  const sentBack = items.filter((r) => r.status === 'Sent back').length;
  const pending = items.filter((r) => r.status === 'Pending').length;
  return (
    <DesktopFrame area="home" panelTitle="Home" panel={homePanel('My requests')} scope="none">
      <ListPage
        title="My requests"
        description="Everything you asked for, and requests HR or your manager raised on your behalf."
        facts={`${sentBack ? `${sentBack} sent back to you · ` : ''}${pending} pending`}
        actions={live ? undefined : <Button variant="primary">New request</Button>}
        tabs={[
          { id: 'open', label: 'In progress', count: open.length },
          { id: 'done', label: 'Completed', count: done.length },
        ]}
        tab={tab}
        onTabChange={setTab}
        label="My requests"
        columns={myColumns.map((c) => (c.key === 'status' ? { ...c, render: (r: MyRequest) => <Badge tone={toneFor(r.status)}>{sw(r.status)}</Badge> } : c))}
        rows={tab === 'open' ? open : done}
        getRowId={(r) => r.id}
        filters={[
          { key: 'type', label: 'Type', type: 'multi', options: ['Leave', 'Expense', 'Regularisation', 'Work from home', 'Profile change'].map((v) => ({ value: v, label: v })) },
          { key: 'status', label: 'Status', type: 'multi', options: ['Pending', 'Approved', 'Rejected', 'Sent back', 'Withdrawn'].map((v) => ({ value: v, label: sw(v) })) },
        ]}
        searchPlaceholder="Search reference or type"
        state={state}
        empty={
          tab === 'open' ? (
            <EmptyState title="Nothing in progress." description="Requests waiting for approval, or sent back to you, show here." action={live ? undefined : <Button variant="primary">New request</Button>} />
          ) : (
            <EmptyState title="No completed requests yet." description="Approved, rejected and withdrawn requests move here." />
          )
        }
        rowButtons={live ? (r) => (r.href && live.onOpen ? <Button size="sm" onClick={() => live.onOpen!(r.href!)}>{tc('open')}</Button> : null) : (r) => myButton(r, setAction)}
        onRetry={live?.onRetry}
      >
        <MyRequestConfirm
          action={action}
          items={items}
          onClose={() => setAction(null)}
          onDone={(id, patch) => {
            setItems((xs) => byNeed(xs.map((x) => (x.id === id ? { ...x, ...patch } : x))));
            setAction(null);
          }}
        />
      </ListPage>
    </DesktopFrame>
  );
}

// PLT-06 · My requests (phone): tap a row to see where it is and act on it.
/** T2-H: My requests on a phone with the desk page's call; like the desk page it only shows where each one is. */
export interface LiveMyRequestsPhone {
  state: 'ready' | 'loading' | 'error';
  onRetry?: () => void;
  /** New request (the phone's type picker), when the person can raise one. */
  newHref?: string;
  onNavigate: (href: string) => void;
}

export function MyRequestsPhone({ rows, live }: { rows: MyRequest[]; live?: LiveMyRequestsPhone }) {
  const sw = useRequestStatus();
  // T2-G 84b (2911): the phone list in the reader's language.
  const t = useYxT('myRequests');
  const [own, setItems] = useState(() => byNeed(rows));
  const items = live ? byNeed(rows) : own;
  const [openId, setOpenId] = useState<string | null>(null);
  const [action, setAction] = useState<MyAction>(null);
  const current = items.find((r) => r.id === openId);
  const newRequest = live ? (live.newHref ? () => live.onNavigate(live.newHref!) : undefined) : () => {};
  return (
    <PhoneFrame tab="requests" title={t('title')} actions={newRequest && <IconButton icon={Plus} label={t('new')} onClick={newRequest} />}>
      {live?.state === 'loading' ? (
        <Skeleton height={120} />
      ) : live?.state === 'error' ? (
        <ErrorState title={t('loadError')} description={t('retry')} onRetry={live.onRetry} />
      ) : items.length === 0 ? (
        <EmptyState compact title={t('none')} action={newRequest && <Button variant="primary" onClick={newRequest}>{t('new')}</Button>} />
      ) : (
        <ul className="yx-plt-myreq">
          {items.map((r) => (
            <li key={r.id}>
              <button type="button" className="yx-plt-myreq__row" onClick={() => (r.href && live ? live.onNavigate(r.href) : setOpenId(r.id))}>
                <span className="yx-plt-list__main">
                  <strong>{r.summary}</strong>
                  <WhereItIs r={r} />
                </span>
                <Badge tone={toneFor(r.status)}>{sw(r.status)}</Badge>
                <Icon icon={ChevronRight} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {current && (
        <BottomSheet
          open
          onOpenChange={(o) => !o && setOpenId(null)}
          title={current.summary}
          description={t('submitted', { ref: current.ref, type: current.type, date: shortDate(current.submitted) })}
          footer={live ? undefined : (myButton(current, setAction) ?? undefined)}
        >
          <div className="yx-plt-stack" data-gap="sm">
            <span>
              <Badge tone={toneFor(current.status)}>{sw(current.status)}</Badge>
            </span>
            <WhereItIs r={current} />
            {current.raisedBy && <span className="yx-plt-muted">{t('raisedBy', { who: current.raisedBy })}</span>}
          </div>
        </BottomSheet>
      )}
      <MyRequestConfirm
        action={action}
        items={items}
        onClose={() => setAction(null)}
        onDone={(id, patch) => {
          setItems((xs) => byNeed(xs.map((x) => (x.id === id ? { ...x, ...patch } : x))));
          setAction(null);
          setOpenId(null);
        }}
      />
    </PhoneFrame>
  );
}

/* ================================================================ PLT-07 Delegation */

export interface DelegationProps {
  defaultFrom?: Date | null;
  defaultTo?: Date | null;
  defaultDelegate?: string | null;
  active?: boolean;
  showErrors?: boolean;
  /** The live app (design audit step 2), on the P03 approvals engine's delegations. */
  live?: LiveDelegation;
}

/**
 * Live delegation. The engine delegates every request type (choosing types and telling the team wait for their
 * backend, so those controls are left out) and never chains: a delegate's own delegation is not followed.
 */
export interface LiveDelegation {
  meId: string;
  meName: string;
  today: Date;
  /** People matching the last search (and the chosen one). */
  people: PersonOption[];
  onFindPeople: (q: string) => void;
  /** My delegation that is running or scheduled. */
  current: { id: string; delegateId: string; from: Date; to: Date } | null;
  /** Approvals waiting for me now. */
  waiting: number;
  onSave: (input: { delegateId: string; from: Date; to: Date }) => Promise<void>;
  onEnd: (id: string) => Promise<void>;
  /** People who delegated to me. */
  delegatedToYou: { id: string; person: string; from: Date; to: Date }[];
  approvalsHref: string;
  /** "Done" messages (toasts in the live app). */
  onDone?: (text: string) => void;
}

/** Your approved leave, offered as one-click dates (same leave as My requests). */
const MY_LEAVE = { from: new Date(2026, 9, 6), to: new Date(2026, 9, 8), label: 'Earned leave' };
/** Requests waiting for you right now (same number as Approvals). */
const WAITING_FOR_ME = 7;

/** Only people who can approve your request types; anyone away is flagged before they're picked (founder review 30 Sep 2026). */
const DELEGATE_OPTIONS = PEOPLE.filter((p) => p.id !== 'e1' && p.id !== 'p5').map((p) =>
  p.id === 'p6'
    ? { ...p, role: 'QA Lead', note: 'Away 1–10 Oct and has delegated', disabled: true }
    : p.id === 'p1'
      ? { ...p, note: 'Away 29 Sep – 3 Oct' }
      : p,
);

const dayMonth = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function DelegationForm({ defaultFrom = null, defaultTo = null, defaultDelegate = null, active, showErrors, live }: DelegationProps) {
  const [from, setFrom] = useState<Date | null>(live?.current?.from ?? defaultFrom);
  const [to, setTo] = useState<Date | null>(live?.current?.to ?? defaultTo);
  const [delegate, setDelegate] = useState<string | null>(live?.current?.delegateId ?? defaultDelegate);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setFailed(null);
    try {
      await task();
      return true;
    } catch (e) {
      setFailed(e instanceof Error && e.message ? e.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const [scope, setScope] = useState('all');
  const [types, setTypes] = useState<string[]>(['Leave', 'Timesheet']);
  const [handOver, setHandOver] = useState(true);
  const [tellTeam, setTellTeam] = useState(true);
  const [tried, setTried] = useState(Boolean(showErrors));
  const [savedOwn, setSaved] = useState(Boolean(active));
  // Live: the delegation on the server decides whether the summary or the form shows (until "Change").
  const [editing, setEditing] = useState(false);
  const saved = live ? Boolean(live.current) && !editing : savedOwn;
  const [ending, setEnding] = useState(false);
  const [ended, setEnded] = useState(false);
  const errors = useMemo(
    () => validateDelegation({ from, to, delegateId: delegate, meId: live?.meId ?? 'e1', delegateDelegatesTo: !live && delegate === 'p6' ? 'p1' : null, today: live?.today ?? TODAY }),
    [from, to, delegate, live],
  );
  const options = live ? live.people : DELEGATE_OPTIONS;
  const person = (live ? live.people : PEOPLE).find((p) => p.id === delegate);
  const name = person?.name;
  const waiting = live ? live.waiting : WAITING_FOR_ME;
  const today = live?.today ?? TODAY;
  const first = name?.split(' ')[0];
  const sameAsLeave = Boolean(live) || (from?.getTime() === MY_LEAVE.from.getTime() && to?.getTime() === MY_LEAVE.to.getTime());

  if (ended)
    return (
      <InlineAlert tone="info" title="Delegation ended">
        You approve your own requests again. {first} has been told.
      </InlineAlert>
    );

  if (saved && from && to && name) {
    const started = from <= today;
    return (
      <div className="yx-plt-stack">
        <div className="yx-plt-row">
          <Badge tone={started ? 'success' : 'info'}>{started ? 'Active' : `Scheduled · starts ${dayMonth(from)}`}</Badge>
        </div>
        <InlineAlert tone="success" title={`${name} approves for you from ${formatDate(from)} to ${formatDate(to)}`}>
          {scope === 'all' ? 'All request types.' : `Only: ${types.join(', ')}.`} {first} sees the requests, not your private data: salary details stay hidden unless {first}'s own role allows them. Requests show “{name} (for {live?.meName ?? ME.name})”.
          {!live && handOver ? ` The ${WAITING_FOR_ME} requests already waiting move to ${first} on ${dayMonth(from)}.` : ''}
        </InlineAlert>
        {failed && <InlineAlert tone="danger">{failed}</InlineAlert>}
        <div className="yx-plt-row">
          <Button onClick={() => (live ? setEditing(true) : setSaved(false))}>Change</Button>
          <Button onClick={() => setEnding(true)}>{started ? 'End now' : 'Cancel delegation'}</Button>
        </div>
        {ending && (
          <ConfirmDialog
            open
            onOpenChange={(o) => !o && setEnding(false)}
            title={started ? 'End the delegation now?' : 'Cancel this delegation?'}
            consequence={`${first} stops approving for you. Requests come back to you.`}
            confirmLabel={started ? 'End now' : 'Cancel delegation'}
            onConfirm={() => {
              setEnding(false);
              if (!live?.current) return setEnded(true);
              const id = live.current.id;
              void run(() => live.onEnd(id)).then((ok) => ok && live.onDone?.(started ? 'Delegation ended. You approve your own requests again.' : 'Delegation cancelled.'));
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="yx-plt-stack">
      <p className="yx-plt-muted">When you are on approved leave, your approvals go to your manager automatically. Set a delegate here to choose someone else or cover other absences.</p>
      {!sameAsLeave && (
        <div className="yx-plt-suggest">
          <span>
            You're on {MY_LEAVE.label.toLowerCase()} {dayMonth(MY_LEAVE.from)} – {dayMonth(MY_LEAVE.to)}.
          </span>
          <Button
            size="sm"
            icon={CalendarDays}
            onClick={() => {
              setFrom(MY_LEAVE.from);
              setTo(MY_LEAVE.to);
            }}
          >
            Use these dates
          </Button>
        </div>
      )}
      <FieldRow>
        <FormField label="I'm away from" required error={tried ? errors.from : null}>
          <DatePicker value={from} onChange={setFrom} min={today} />
        </FormField>
        <FormField label="To" required error={tried ? errors.to : null}>
          <DatePicker value={to} onChange={setTo} min={from ?? today} />
        </FormField>
      </FieldRow>
      <FormField
        label="Delegate to"
        required
        error={tried ? errors.delegate : null}
        helper={live ? 'Type a name to find a colleague. Delegation never passes on to a third person.' : 'Only people who can approve your request types are listed. Delegation never passes on to a third person.'}
      >
        <PersonPicker people={options} value={delegate} onChange={setDelegate} onSearchChange={live?.onFindPeople} />
      </FormField>
      {live ? (
        <p className="yx-plt-muted">
          All request types. New requests go to {first ?? 'your delegate'} while you are away{waiting ? `; if it starts today, the ${waiting} already waiting for you move now` : ''}.
        </p>
      ) : (
      <FormField label="Which requests">
        <RadioGroup
          aria-label="Which requests"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'all', label: 'All request types' },
            { value: 'some', label: 'Only some types' },
          ]}
        />
      </FormField>
      )}
      {!live && scope === 'some' && (
        <div className="yx-plt-chips" role="group" aria-label="Request types">
          {['Leave', 'Expense', 'Timesheet', 'Regularisation'].map((t) => (
            <Checkbox key={t} label={t} checked={types.includes(t)} onChange={(c) => setTypes((xs) => (c ? [...xs, t] : xs.filter((x) => x !== t)))} />
          ))}
        </div>
      )}
      {!live && <Switch label={`Also hand over the ${WAITING_FOR_ME} requests already waiting for you`} checked={handOver} onChange={setHandOver} />}
      {!live && <Switch label={`Let my team know ${first ?? 'who'} approves while I'm away`} checked={tellTeam} onChange={setTellTeam} />}
      {failed && <InlineAlert tone="danger">{failed}</InlineAlert>}
      <div className="yx-plt-card-actions">
        {(!live || editing) && <Button onClick={() => live && setEditing(false)}>Cancel</Button>}
        <Button
          variant="primary"
          loading={busy}
          onClick={() => {
            setTried(true);
            if (Object.keys(errors).length) return;
            if (!live) return setSaved(true);
            void run(() => live.onSave({ delegateId: delegate!, from: from!, to: to! })).then((ok) => {
              if (!ok) return;
              setEditing(false);
              live.onDone?.(`Delegation saved. ${first} approves for you from ${formatDate(from!)}.`);
            });
          }}
        >
          Save delegation
        </Button>
      </div>
    </div>
  );
}

function DelegatedToYou({ live }: { live?: LiveDelegation }) {
  if (live) {
    if (!live.delegatedToYou.length) return null;
    return (
      <Card title="Delegated to you">
        <ul className="yx-plt-list">
          {live.delegatedToYou.map((d) => {
            const running = d.from <= live.today;
            return (
              <li key={d.id}>
                <span className="yx-plt-list__main">
                  <PersonLabel name={d.person} secondary={`away ${dayMonth(d.from)} – ${dayMonth(d.to)} · all request types`} />
                </span>
                <Badge tone={running ? 'success' : 'info'}>{running ? 'Active' : `Starts ${dayMonth(d.from)}`}</Badge>
                <Button size="sm" variant="review" asChild>
                  <a href={live.approvalsHref}>Open</a>
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
    );
  }
  return (
    <Card title="Delegated to you">
      <ul className="yx-plt-list">
        <li>
          <span className="yx-plt-list__main">
            <PersonLabel name="Karthik Subramanian" secondary="Head of Quality · away 29 Sep – 3 Oct · all request types" />
          </span>
          <Badge tone="success">Active</Badge>
          <span className="yx-plt-muted">1 request waiting</span>
          <Button size="sm" variant="review">
            Open
          </Button>
        </li>
      </ul>
    </Card>
  );
}

// PLT-07 · Delegation ("I'm away from… to…, delegate to…"). Personal page: no company button.
export function DelegationScreen(props: DelegationProps) {
  return (
    <DesktopFrame area="home" panelTitle="Home" panel={homePanel('Delegation')} scope="none">
      <PageHeader title="Delegation" description="Choose who approves requests for you while you are away." />
      <div className="yx-plt-narrow">
        <Card>
          <DelegationForm key={props.live?.current?.id ?? 'new'} {...props} />
        </Card>
      </div>
      <DelegatedToYou live={props.live} />
    </DesktopFrame>
  );
}

export function DelegationPhone(props: DelegationProps) {
  return (
    <PhoneFrame tab="me" title="Delegation" back={<IconButton icon={ArrowLeft} label="Back to Me" />}>
      {/* T2-H: live, the same form and list as the desk page (the approvals engine's delegations). */}
      <DelegationForm key={props.live?.current?.id ?? 'new'} {...props} />
      <DelegatedToYou live={props.live} />
    </PhoneFrame>
  );
}
