import { useEffect, useState } from 'react';
import { Boxes, CalendarCheck, CalendarPlus, CheckSquare, CircleDot, FileText, HelpCircle, House, MessageSquare, Receipt, Ticket, UserRound, Users, Wand2 } from 'lucide-react';
import { useKeySequences, type PaletteGroup, type PaletteItem } from '@yukthix/ui';
import { SCREEN_RAIL } from '@yukthix/ui/frame';
import { activeLink, type NavArea } from './yx-nav';
import { useWorkspaceSearch, type SearchResult } from './yx-shell';
import { addRecent, readRecent, recentKey, writeRecent, type RecentEntry, type RecentType } from './yx-recent';
import { AGENT_STATUSES, TICKET_NUMBER, useDeskPaletteTicket, type AgentStatus, type DeskPaletteTicket } from './yx-desk-palette';
import { apiFetch } from './api-client';
import { useAuth } from './auth-context';

export { clearAllRecent, MAX_RECENT, type RecentEntry } from './yx-recent';

// Ctrl K as designed (PLT-20, founder review 19 Oct 2026): Recent and Actions on open; people, requests and tickets
// from the server as the person types; pages and settings only when typed. Pure parts are unit-tested.

const ICON: Record<Exclude<RecentType, 'page'>, PaletteItem['icon']> = { person: UserRound, candidate: Users, request: FileText, ticket: Ticket, record: Boxes };
const KIND: Record<Exclude<RecentType, 'page'>, string> = { person: 'Person', candidate: 'Candidate', request: 'Request', ticket: 'Ticket', record: 'Record' };
const areaIcon = (a: NavArea) => SCREEN_RAIL.find((r) => r.id === a.id)?.icon;
/** Where a page sits: "People › Changes", "Time"; the Home area's own pages by their group ("Me"). */
const whereOf = (a: NavArea, section?: string) => (a.id === 'home' ? (section ?? 'Home') : [a.title, section].filter(Boolean).join(' › '));

export interface PaletteInput {
  nav: NavArea[];
  /** What was typed, prefix included ("@arj", ">approve"). */
  typed: string;
  search?: SearchResult;
  recent: RecentEntry[];
  /** Approvals waiting for the person (the side-menu count). */
  waiting?: number;
  /** Has their own employee record and is not on a support session: may apply for leave and claim expenses. */
  self: boolean;
  /** May ask the help desk (not on a support session). */
  help: boolean;
  /** Answer 1649: an agent's desk actions, each only with its key (the API checks again). */
  desk?: { view: boolean; work: boolean; ticket: Pick<DeskPaletteTicket, 'number' | 'canWork' | 'canned' | 'scenarios'> | null };
}

/** What choosing an item does: open a link (remembered in Recent when `recent` is set) or open the help panel. */
export interface PaletteTarget {
  href?: string;
  recent?: RecentEntry;
  help?: true;
  /** Answer 1649: desk actions. */
  deskNumber?: string;
  deskReply?: string;
  deskScenario?: string;
  deskStatus?: AgentStatus;
}

/**
 * T2-F 81 (answer 2886): what "+ New" offers: the request types the person may raise, each opening its live form,
 * by the same rules as their menu and Ctrl K actions (self: they have an employee record; help: not a support session;
 * job: they may raise a requisition).
 */
export function newRequestTypes(nav: NavArea[], p: { self: boolean; help: boolean; job: boolean }): { id: 'leave' | 'regularise' | 'expense' | 'ticket' | 'letter' | 'job'; href: string }[] {
  const link = (id: string) => nav.flatMap((a) => a.sections.flatMap((s) => s.items)).find((l) => l.id === id);
  const out: ReturnType<typeof newRequestTypes> = [];
  const leave = p.self ? link('my-leave') : undefined;
  const attendance = p.self ? link('my-attendance') : undefined;
  const expenses = p.self ? link('expenses') : undefined;
  const desk = p.help ? link('desk-help') : undefined;
  const docs = p.self ? link('my-documents') : undefined;
  const reqs = p.job ? link('hiring-requisitions') : undefined;
  if (leave) out.push({ id: 'leave', href: `${leave.href}?apply=1` });
  if (attendance) out.push({ id: 'regularise', href: `${attendance.href}?request=regularise` });
  if (expenses) out.push({ id: 'expense', href: `${expenses.href}?new=1` });
  if (desk) out.push({ id: 'ticket', href: `${desk.href}?new=1` });
  if (docs) out.push({ id: 'letter', href: `${docs.href}/certificate` });
  if (reqs) out.push({ id: 'job', href: `${reqs.href}?new=1` });
  return out;
}

export function buildPalette(p: PaletteInput): { groups: PaletteGroup[]; targets: Map<string, PaletteTarget>; shortcuts: Record<string, string> } {
  const targets = new Map<string, PaletteTarget>();
  const shortcuts: Record<string, string> = {};
  const term = p.typed.trim().replace(/^[@#>?]\s*/, '').trim();
  const links = p.nav.flatMap((a) => a.sections.flatMap((s) => s.items.map((l) => ({ a, s, l }))));
  const link = (id: string) => links.find((x) => x.l.id === id)?.l;
  const item = (it: PaletteItem, t: PaletteTarget) => (targets.set(it.id, t), it);

  // Recent: still-reachable pages (the menu decides), and records (their page checks access when opened).
  const recent = p.recent.flatMap((e, i) => {
    if (e.type === 'page') {
      const hit = activeLink(p.nav, e.href);
      if (!hit) return [];
      const s = hit.area.sections.find((x) => x.items.includes(hit.link));
      return [item({ id: `recent:${i}`, label: e.label, secondary: whereOf(hit.area, s?.label), icon: areaIcon(hit.area) }, { href: e.href, recent: e })];
    }
    return [item({ id: `recent:${i}`, label: e.label, secondary: KIND[e.type], icon: ICON[e.type] }, { href: e.href, recent: e })];
  });

  // Actions: only what the person may do (the same rule as their menu), with real shortcuts.
  const leave = p.self ? link('my-leave') : undefined;
  const approvals = link('approvals');
  const expenses = p.self ? link('expenses') : undefined;
  // Keka ideas (2026-11): more actions started from search; each opens the sheet its own page already has.
  const attendance = p.self ? link('my-attendance') : undefined;
  const desk = p.help ? link('desk-help') : undefined;
  const actions: PaletteItem[] = [
    ...(leave ? [item({ id: 'act:leave', label: 'Apply leave', secondary: 'Opens the request sheet', icon: CalendarPlus, shortcut: 'N L', keywords: ['leave', 'time off', 'holiday'] }, { href: `${leave.href}?apply=1` })] : []),
    ...(attendance ? [item({ id: 'act:regularise', label: 'Regularise a day', secondary: 'Fix a missed or wrong punch', icon: CalendarCheck, keywords: ['regularise', 'regularize', 'missed punch', 'attendance', 'correction'] }, { href: `${attendance.href}?request=regularise` })] : []),
    ...(attendance ? [item({ id: 'act:wfh', label: 'Request work from home', secondary: 'Opens the request sheet', icon: House, keywords: ['wfh', 'work from home', 'remote'] }, { href: `${attendance.href}?request=wfh` })] : []),
    ...(approvals ? [item({ id: 'act:approve', label: 'Approve requests', secondary: p.waiting ? `Approvals · ${p.waiting} waiting` : 'Approvals · nothing waiting', icon: CheckSquare, keywords: ['approve', 'approvals', 'leave', 'expense'] }, { href: approvals.href })] : []),
    ...(expenses ? [item({ id: 'act:expense', label: 'New expense claim', secondary: 'Opens the request sheet', icon: Receipt, shortcut: 'N E', keywords: ['expense', 'claim', 'receipt', 'bill'] }, { href: `${expenses.href}?new=1` })] : []),
    ...(expenses ? [item({ id: 'act:save-expense', label: 'Add an expense', secondary: 'Save it now, claim it later', icon: Receipt, keywords: ['expense', 'receipt', 'save', 'bill', 'spend'] }, { href: `${expenses.href}?save=1` })] : []),
    ...(desk ? [item({ id: 'act:ticket', label: 'Raise a ticket', secondary: 'Ask HR, IT or finance', icon: Ticket, keywords: ['ticket', 'helpdesk', 'help desk', 'issue', 'query'] }, { href: `${desk.href}?new=1` })] : []),
    // PLT-47 web: the copilot's own page (the designed Home panel stays as drawn; the Help drawer has its tab too).
    ...(p.self ? [item({ id: 'act:copilot', label: 'Ask the copilot', secondary: 'Prepares leave, fixes, requests and claims for you to confirm', icon: MessageSquare, keywords: ['copilot', 'assistant', 'ai', 'prepare'] }, { href: '/yx/copilot' })] : []),
  ];
  if (leave) shortcuts['N L'] = `${leave.href}?apply=1`;
  if (expenses) shortcuts['N E'] = `${expenses.href}?new=1`;

  // Server results: each only what the person may open (the API decides). The typed words are a keyword, since the
  // server matched them on fields the row may not show (an email, a reference).
  const kw = term ? [term] : [];
  const r = p.search;
  const hit = (key: 'person' | 'candidate' | 'request' | 'ticket' | 'record', h: { id: string; label: string; secondary: string; href: string }) =>
    item({ id: `${key}:${h.id}`, label: h.label, secondary: h.secondary, icon: ICON[key], keywords: kw }, { href: h.href, recent: { label: key === 'request' || key === 'ticket' ? `${h.label} · ${h.secondary.split(' · ')[0]}` : h.label, type: key, href: h.href } });
  const people = [...(r?.people ?? []).map((h) => hit('person', h)), ...(r?.candidates ?? []).map((h) => hit('candidate', h))];
  const requests = [...(r?.requests ?? []).map((h) => hit('request', h)), ...(r?.tickets ?? []).map((h) => hit('ticket', h)), ...(r?.records ?? []).map((h) => hit('record', h))];

  // Pages and settings: only once something is typed, so opening Ctrl K is never a list of every menu page.
  const pageItem = ({ a, s, l }: (typeof links)[number]) => item({ id: `go:${l.href}`, label: l.label, secondary: whereOf(a, s.label), icon: areaIcon(a), keywords: [a.title, s.label ?? ''] }, { href: l.href, recent: { label: l.label, type: 'page', href: l.href } });
  const pages = term ? links.filter((x) => x.a.id !== 'settings').map(pageItem) : [];
  const settings = term ? links.filter((x) => x.a.id === 'settings').map(pageItem) : [];
  const helpItems = p.help ? [item({ id: 'help:desk', label: 'Ask for help', secondary: 'Help centre', icon: HelpCircle, keywords: ['help', 'question', 'how', 'ask'] }, { help: true })] : [];

  // Answer 1649: desk actions. Go to a ticket by its number (typed); on an open ticket, its saved replies and scenarios;
  // my own status. Each only with its key: viewing tickets, or working them.
  const d = p.desk;
  const t = d?.work && d.ticket?.canWork ? d.ticket : null;
  const number = d?.view && TICKET_NUMBER.test(term) ? term.toUpperCase() : null;
  const deskItems: PaletteItem[] = [
    ...(number ? [item({ id: `desk:number:${number}`, label: `Open ticket ${number}`, secondary: 'Go to the ticket', icon: Ticket, keywords: [term] }, { deskNumber: number })] : []),
    ...(t ? t.canned.map((c) => item({ id: `desk:reply:${c.id}`, label: `Insert saved reply: ${c.title}`, secondary: `Into the reply on ${t.number}`, icon: MessageSquare, keywords: ['saved reply', 'canned', 'macro'] }, { deskReply: c.id })) : []),
    ...(t ? t.scenarios.map((x) => item({ id: `desk:scenario:${x.id}`, label: `Run scenario: ${x.name}`, secondary: `On ${t.number}`, icon: Wand2, keywords: ['scenario', 'macro', 'run'] }, { deskScenario: x.id })) : []),
    ...(d?.work ? AGENT_STATUSES.map((x) => item({ id: `desk:status:${x.value}`, label: `Set my status: ${x.label}`, icon: CircleDot, keywords: ['status', 'available', 'away', 'busy', 'offline'] }, { deskStatus: x.value })) : []),
  ];

  const groups: PaletteGroup[] = [
    { heading: 'Recent', recent: true, items: recent },
    { heading: 'Actions', prefix: '>', items: actions },
    { heading: 'Desk', prefix: '>', items: deskItems },
    { heading: 'People', prefix: '@', items: people },
    { heading: 'Requests and tickets', prefix: '#', items: requests },
    { heading: 'Pages', prefix: '>', items: pages },
    { heading: 'Help and settings', prefix: '?', items: [...settings, ...(term ? helpItems : [])] },
  ];
  return { groups: groups.filter((g) => g.items.length), targets, shortcuts };
}

export interface UseYxPalette {
  nav: NavArea[];
  pathname: string;
  open: boolean;
  userId?: string | null;
  orgId?: string | null;
  waiting?: number;
  self: boolean;
  help: boolean;
  go: (href: string) => void;
  openHelp: () => void;
  /** Answer 1649: the person's desk keys (viewing and working tickets). */
  desk?: { view: boolean; work: boolean };
  /** Says what a desk action did, or why it did not. */
  notify?: (title: string, tone?: 'success' | 'error') => void;
}

/** The live palette's groups and handlers, and the N L / N E shortcuts (never while typing in a field). */
export function useYxPalette(o: UseYxPalette) {
  const [typed, setTyped] = useState('');
  const search = useWorkspaceSearch(o.open ? typed : '');
  const key = o.userId ? recentKey(o.userId, o.orgId) : null;
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  useEffect(() => setRecent(key ? readRecent(key) : []), [key]);
  const remember = (e: RecentEntry) => {
    if (!key) return;
    setRecent((prev) => {
      const next = addRecent(prev, e);
      writeRecent(key, next);
      return next;
    });
  };
  // Pages opened through the menu or a link count as recent too (Home itself is always one click away).
  const page = activeLink(o.nav, o.pathname)?.link;
  useEffect(() => {
    if (page && page.id !== 'home') remember({ label: page.label, type: 'page', href: page.href });
    // only when the page changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.href, key]);

  const ticket = useDeskPaletteTicket();
  const { accessToken } = useAuth();
  const { groups, targets, shortcuts } = buildPalette({ nav: o.nav, typed, search: search.data, recent, waiting: o.waiting, self: o.self, help: o.help, desk: o.desk ? { ...o.desk, ticket } : undefined });
  const say = (title: string, tone: 'success' | 'error' = 'success') => o.notify?.(title, tone);
  const failed = (e: unknown, fallback: string) => say(e instanceof Error && e.message ? e.message : fallback, 'error');
  useKeySequences(Object.fromEntries(Object.entries(shortcuts).map(([k, href]) => [k, () => o.go(href)])));
  return {
    groups,
    /** Answer 951: the two-key shortcuts this person has (for the shortcut help). */
    sequences: Object.keys(shortcuts),
    loading: search.loading,
    onQueryChange: setTyped,
    reset: () => setTyped(''),
    onSelect: (it: PaletteItem) => {
      const t = targets.get(it.id);
      if (!t) return;
      if (t.help) return o.openHelp();
      if (t.deskNumber) {
        const n = t.deskNumber;
        void (apiFetch(`/desk/tickets/by-number/${encodeURIComponent(n)}`, {}, accessToken ?? undefined) as Promise<{ id: string }>).then(
          (r) => o.go(`/yx/desk/tickets/${encodeURIComponent(r.id)}`),
          () => say(`No ticket ${n} that you can open.`, 'error'),
        );
        return;
      }
      if (t.deskReply) return ticket?.insertReply(t.deskReply);
      if (t.deskScenario) {
        const name = ticket?.scenarios.find((x) => x.id === t.deskScenario)?.name ?? 'Scenario';
        void ticket?.runScenario(t.deskScenario).then(() => say(`${name} ran on ${ticket.number}`), (e: unknown) => failed(e, 'We could not run the scenario.'));
        return;
      }
      if (t.deskStatus) {
        const label = AGENT_STATUSES.find((x) => x.value === t.deskStatus)?.label ?? t.deskStatus;
        void apiFetch('/desk/me/status', { method: 'PUT', body: JSON.stringify({ status: t.deskStatus }) }, accessToken ?? undefined).then(() => say(`Your status is ${label}`), (e: unknown) => failed(e, 'We could not change your status.'));
        return;
      }
      if (t.recent) remember(t.recent);
      if (t.href) o.go(t.href);
    },
    onClearRecent: () => {
      setRecent([]);
      if (key) writeRecent(key, []);
    },
  };
}
