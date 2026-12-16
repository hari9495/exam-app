import { formatDate, formatINR, type ActionItem } from '@yukthix/ui';
import type { ApprovalTask } from '@yukthix/ui/desk';
import type { HomeReminder, LiveHome } from '@yukthix/ui/frame';
import type { MyAttendance, MyLeave, Muster, TeamCalendar, TeamLeaveHome } from '@yukthix/ui/time';

// GET /workspace/home (design audit step 2, home parity 19 Oct 2026): the Home widgets, each present only when the
// person may see it.
export interface HomeWidgets {
  month: string;
  attendanceExceptions?: number;
  notReadyForPayroll?: { notReady: number; people: number; runId: string | null; noRun?: boolean };
  openCases?: number;
  joining?: number;
  dueLocks?: { month: string; entityId: string; entityName: string; lockableFrom: string; exceptions: number; waiting: number }[];
  probationsDue?: { count: number; firstDue: string | null };
  contractsEnding?: { count: number; lastOn: string };
  joiners?: { id: string; name: string; on: string; department: string | null; location: string; openTasks: number; pendingTasks?: string[] }[];
  leavers?: { id: string; name: string; on: string; clearanceOpen: number; pendingClearance?: string[] }[];
  /** Birthdays and work anniversaries this week in the person's circle. */
  celebrations?: { id: string; name: string; kind: 'birthday' | 'anniversary'; on: string; years?: number }[];
  /** Last month's numbers, only where one is on record. */
  previous?: { month: string; attendanceExceptions?: number; notReadyForPayroll?: number; openCases?: number; joining?: number };
  /** People with a hiring key (recruiter Home). Each part is absent when the person may not open its page. */
  hiring?: HiringHome;
  /** Payroll, expense payout and statutory people (finance Home). Each part is absent without its page's key. */
  finance?: FinanceHome;
  /** DSAR part 4 (section 3.3): data requests past their due date, for their handlers and deciders. */
  dataRequestsOverdue?: number;
}

/** Amounts are rupees as decimal strings. */
export interface FinanceHome {
  runs?: { id: string; month: string; entity: string; status: string; people: number | null; net: string | null; payOn: string; preparedBy: string; preparedByMe: boolean; requestId: string | null; approveNow: boolean; preparedRole?: string | null; submittedOn?: string | null; variance?: { flagged: number; threshold: string }; wageDeadline?: { due: string; late: boolean } | null }[];
  claims?: { count: number; amount: string; previous?: number; batches: { id: string; rows: number; total: string; payOn: string; madeBy: string; madeByMe: boolean }[] };
  /** The last six months' cost to company against the payroll budget (rupees as decimal strings). */
  cost?: { canSetBudget: boolean; months: { month: string; cost: string | null; budget: string | null }[] };
  dues?: { entity: string; entityId: string; month: string; today: string; cards: { statute: string; state: string | null; label: string; amount: string; dueOn: string | null; status: string; late: boolean }[]; tds: { amount: string; dueOn: string | null; challanStatus: string; late: boolean } }[];
}

export interface HiringHome {
  scorecardsDue?: { interviewId: string; candidate: string; job: string; endedAt: string }[];
  interviewsToday?: { interviewId: string; candidate: string; job: string; at: string }[];
  offers?: { offerId: string; entryId: string; jobId: string; candidate: string; job: string; status: string; action: 'approve' | 'send' }[];
  waiting?: { entryId: string; jobId: string; candidate: string; job: string; stage: string; since: string }[];
  week?: { applied: number; interview: number; offers: number; hired: number };
  jobs?: { id: string; title: string; stages: { name: string; count: number }[] }[];
}

const day = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });
const short = (iso: string) => day(iso, { day: 'numeric', month: 'short' });
const weekday = (iso: string) => day(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const monthName = (m: string) => day(`${m}-01`, { month: 'long' });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const CLEARANCE: Record<string, string> = { it: 'IT', admin: 'Admin', asset: 'Assets', finance: 'Finance', hr: 'HR', manager_handover: 'Handover' };

/** GET /payroll/me/home-pay: shown only when the company turned "Show net pay on the employee home" on. */
export type HomePayResponse = { shown: false } | { shown: true; latest: { id: string; month: string; net: string } | null; previous: { month: string; net: string } | null };

/** The employee's own net pay card (PLT-02 "HR shows pay"), or nothing when the company keeps pay off Home. */
export function homePay(r: HomePayResponse | undefined): LiveHome['pay'] {
  if (!r?.shown) return undefined;
  if (!r.latest) return { label: 'Net pay', value: null, href: '/yx/me/payslips' };
  return {
    label: `Net pay, ${monthName(r.latest.month)}`,
    value: Number(r.latest.net),
    ...(r.previous ? { previous: Number(r.previous.net), previousLabel: monthName(r.previous.month) } : {}),
    href: '/yx/me/payslips',
  };
}

/** The live HR widgets in the designed Home's words (PLT-02 HR): the four count cards, due dates, joiners and leavers. */
export function homeWidgets(w: HomeWidgets | undefined, today: string): Pick<LiveHome, 'stats' | 'due' | 'moves' | 'movesHref'> {
  if (!w) return {};
  const stats: NonNullable<LiveHome['stats']> = [];
  const p = w.previous;
  const vs = (n: number | undefined) => (n === undefined || !p ? {} : { previous: n, previousLabel: monthName(p.month) });
  if (w.attendanceExceptions !== undefined) stats.push({ id: 'exceptions', title: 'Attendance exceptions', label: 'Attendance exceptions', value: w.attendanceExceptions, ...vs(p?.attendanceExceptions), drill: { label: 'Resolve before lock', href: '/yx/time/muster' } });
  if (w.notReadyForPayroll) {
    const r = w.notReadyForPayroll;
    stats.push(
      r.noRun
        ? { id: 'notReady', title: 'Not ready for payroll', label: 'Not ready for payroll', value: 0, empty: `No payroll run for ${monthName(w.month)} yet`, drill: { label: 'Open payroll runs', href: `/yx/payroll/runs?month=${w.month}` } }
        : { id: 'notReady', title: 'Not ready for payroll', label: 'Not ready for payroll', value: r.notReady, ...vs(p?.notReadyForPayroll), drill: { label: `See the ${r.notReady} of ${r.people}`, href: r.runId ? `/yx/payroll/runs/${encodeURIComponent(r.runId)}` : `/yx/payroll/runs?month=${w.month}` } },
    );
  }
  if (w.openCases !== undefined) stats.push({ id: 'cases', title: 'Open cases', label: 'Open cases', value: w.openCases, ...vs(p?.openCases), drill: { label: 'View helpdesk', href: '/yx/desk/tickets' } });
  if (w.joining !== undefined) stats.push({ id: 'joins', title: `Joining in ${monthName(w.month)}`, label: `Joining in ${monthName(w.month)}`, value: w.joining, ...vs(p?.joining), drill: { label: 'View onboarding', href: '/yx/people/onboarding' } });

  const due: NonNullable<LiveHome['due']> = (w.dueLocks ?? []).map((l) => {
    const open = l.lockableFrom <= today;
    const blockers = [l.exceptions ? `${plural(l.exceptions, 'exception')} still open` : '', l.waiting ? `${plural(l.waiting, 'request')} waiting` : ''].filter(Boolean).join(' · ');
    return {
      id: `lock-${l.entityId}`,
      text: `Lock ${monthName(l.month)} attendance, ${l.entityName}`,
      href: '/yx/time/periods',
      badge: open ? { label: 'Due now', tone: 'warning' } : { label: `From ${short(l.lockableFrom)}`, tone: 'neutral' },
      ...(blockers ? { note: blockers } : {}),
      action: 'Lock attendance',
    };
  });
  if (w.probationsDue) {
    const pd = w.probationsDue;
    due.push({ id: 'probation', text: `Probation confirmations · ${pd.count} due${pd.firstDue ? ` from ${short(pd.firstDue)}` : ''}`, href: '/yx/people/probation' });
  }
  if (w.contractsEnding) due.push({ id: 'contracts', text: `Fixed-term contracts ending by ${short(w.contractsEnding.lastOn)} · ${plural(w.contractsEnding.count, 'person', 'people')}`, href: '/yx/people/upcoming-exits' });

  const showMoves = w.joiners !== undefined || w.leavers !== undefined;
  const moves: NonNullable<LiveHome['moves']> = [
    ...(w.joiners ?? []).map((j) => {
      const pending = j.pendingTasks ?? [];
      const more = j.openTasks - pending.length;
      return {
        id: `j-${j.id}`,
        name: j.name,
        secondary: `Joins ${weekday(j.on)} · ${j.department ?? j.location}`,
        badges: j.openTasks
          ? [...pending.map((t) => ({ label: `${t}: pending`, tone: 'warning' as const })), ...(more > 0 ? [{ label: `${more} more pending`, tone: 'warning' as const }] : [])]
          : [{ label: 'All ready', tone: 'success' as const }],
      };
    }),
    ...(w.leavers ?? []).map((l) => {
      const pending = l.pendingClearance ?? [];
      return {
        id: `l-${l.id}`,
        name: l.name,
        secondary: `Last day ${weekday(l.on)}`,
        badges: l.clearanceOpen
          ? pending.length
            ? pending.map((d) => ({ label: `${CLEARANCE[d] ?? d} clearance pending`, tone: 'warning' as const }))
            : [{ label: `${plural(l.clearanceOpen, 'clearance item')} open`, tone: 'warning' as const }]
          : [{ label: 'Clearance done', tone: 'success' as const }],
      };
    }),
  ];
  return { stats, due, ...(showMoves ? { moves, movesHref: w.joiners !== undefined ? '/yx/people/onboarding' : undefined } : {}) };
}

const PRESENT = new Set(['present', 'half_day']);
const prevMonthOf = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);

/**
 * The employee Home's count cards (PLT-02 employee): earned leave left, days present and late marks this month (with
 * last month from the attendance record), and the person's requests still waiting.
 */
export function employeeStats(input: { leave?: MyLeave; now?: MyAttendance; before?: MyAttendance; waiting?: number }): NonNullable<LiveHome['stats']> {
  const out: NonNullable<LiveHome['stats']> = [];
  const earned = input.leave?.balances.find((b) => b.kind === 'earned' && b.hasBalance);
  if (earned)
    out.push({
      id: 'leave', title: 'Leave balance', label: `${earned.name} left`, value: earned.available, unit: 'days',
      ...(earned.atYearStart !== undefined && input.leave ? { previous: earned.atYearStart, previousLabel: day(input.leave.year.start, { day: 'numeric', month: 'short' }) } : {}),
      drill: { label: 'View balances', href: '/yx/time/leave' },
    });
  const n = input.now;
  if (n) {
    const month = n.today.slice(0, 7);
    const upTo = (a: MyAttendance) => a.days.filter((d) => d.on <= a.today);
    const present = (a: MyAttendance) => upTo(a).filter((d) => PRESENT.has(d.status)).length;
    const late = (a: MyAttendance) => upTo(a).filter((d) => (d.lateMinutes ?? 0) > 0).length;
    // Last month is on record only when the person's record starts in its first week (not a lone leave day).
    const b = input.before?.days.some((d) => d.on.slice(8) <= '07') ? input.before : undefined;
    const vs = (x: number | undefined) => (x === undefined ? {} : { previous: x, previousLabel: monthName(prevMonthOf(month)) });
    out.push({ id: 'present', title: 'Days present', label: `Days present in ${monthName(month)}`, value: present(n), ...vs(b && present(b)), drill: { label: 'View attendance', href: '/yx/time/attendance' } });
    out.push({ id: 'late', title: 'Late marks', label: 'Late marks this month', value: late(n), ...vs(b && late(b)), drill: { label: 'View late marks', href: '/yx/time/attendance' } });
  }
  if (input.waiting !== undefined) out.push({ id: 'requests', title: 'My requests', label: 'Requests pending', value: input.waiting, drill: { label: input.waiting ? `View ${plural(input.waiting, 'request')}` : 'View my requests', href: '/yx/me/requests' } });
  return out;
}


/** Monday of the week that holds `iso`, and the seven days. */
export function weekOf(iso: string): string[] {
  const d = new Date(`${iso}T00:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000);
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}

/**
 * The manager Home (PLT-02 manager): team today and late check-ins from the muster (this week against last week, both on
 * record), who's off this week from the team calendar, reviews to write, probation reviews due and the next 1:1s.
 */
/** GET /time/team-today: my direct reports today (Keka ideas, 2026-11). */
export interface TeamTodayResponse {
  date: string;
  people: { id: string; name: string; state: 'leave' | 'off' | 'on_duty' | 'wfh' | 'late' | 'in' | 'not_in'; lateMinutes: number | null; reminded: boolean }[];
}

/** "My team today": on leave, not in yet, late, and working from home or on duty, each with who. */
export function teamTodayCard(t: TeamTodayResponse): NonNullable<LiveHome['team']> {
  const of = (...states: TeamTodayResponse['people'][number]['state'][]) => t.people.filter((p) => states.includes(p.state));
  return {
    total: t.people.length,
    href: '/yx/time/team',
    memberHref: (id) => `/yx/people/team/${encodeURIComponent(id)}`,
    groups: [
      { key: 'leave', label: 'On leave', people: of('leave').map((p) => ({ id: p.id, name: p.name, secondary: 'On leave today' })) },
      { key: 'not_in', label: 'Not in yet', people: of('not_in').map((p) => ({ id: p.id, name: p.name, secondary: 'Not checked in', nudge: true, reminded: p.reminded })) },
      { key: 'late', label: 'Late', people: of('late').map((p) => ({ id: p.id, name: p.name, secondary: `${p.lateMinutes ?? 0} minutes late` })) },
      { key: 'away', label: 'Working from home or on duty', people: of('wfh', 'on_duty').map((p) => ({ id: p.id, name: p.name, secondary: p.state === 'wfh' ? 'Working from home' : 'On duty' })) },
    ],
  };
}

export function managerHome(input: {
  today: string;
  /** Keka ideas: my direct reports today (the "My team today" card). */
  teamToday?: TeamTodayResponse;
  muster?: Muster;
  /** The previous month's muster, when this week starts in it. */
  musterBefore?: Muster;
  calendar?: TeamCalendar;
  reviews?: { id: string; employee: string; next: { stage: string } }[];
  probations?: { employeeId: string; name: string; reviewDueOn: string | null; confirmedFrom: string | null; pendingConfirmationId: string | null }[];
  meetings?: { id: string; with: string; on: string; status: string; role: string }[];
}): Pick<LiveHome, 'team' | 'off' | 'offHref' | 'goals' | 'stats'> {
  const { today } = input;
  const out: Pick<LiveHome, 'team' | 'off' | 'offHref' | 'goals' | 'stats'> = {};
  const stats: NonNullable<LiveHome['stats']> = [];
  const people = (input.muster?.people ?? []).filter((p) => !p.me);
  // Keka ideas: direct reports only (the muster may hold a wider scope for HR), from the day engine and approved requests.
  if (input.teamToday?.people.length) out.team = teamTodayCard(input.teamToday);
  if (input.muster && people.length) {
    const week = weekOf(today);
    const lastWeek = week.map((d) => new Date(new Date(`${d}T00:00:00Z`).getTime() - 7 * 86_400_000).toISOString().slice(0, 10));
    const all = [...people, ...(input.musterBefore?.people ?? []).filter((p) => !p.me)];
    const lates = (days: string[]) => all.reduce((n, p) => n + p.days.filter((d) => days.includes(d.on) && (d.lateMinutes ?? 0) > 0).length, 0);
    // Last week is on record only when the musters cover all of it.
    const from = input.musterBefore?.from ?? input.muster.from;
    const covered = (d: string) => d >= from;
    stats.push({ id: 'late', title: 'Late', label: 'Late check-ins this week', value: lates(week.filter((d) => d <= today)), ...(lastWeek.every(covered) ? { previous: lates(lastWeek), previousLabel: 'last week' } : {}), drill: { label: 'View late marks', href: '/yx/time/muster' } });
  }
  if (input.calendar) {
    const week = weekOf(today);
    out.off = week
      .map((d) => {
        const who = input.calendar!.people.filter((p) => !p.me).flatMap((p) => p.days.filter((x) => x.on === d).map((x) => `${p.name}${x.status === 'pending' ? ' (asked, pending)' : ''}`));
        return { day: `${day(d, { weekday: 'short', day: 'numeric' })}${d === today ? ' · today' : ''}`, who: [...new Set(who)].join(', ') };
      })
      .filter((r) => r.who);
    out.offHref = '/yx/time/team';
  }
  if (input.reviews) {
    const toWrite = input.reviews.filter((r) => r.next.stage === 'manager');
    stats.push({ id: 'reviews', title: 'Reviews', label: 'Reviews to write', value: toWrite.length, drill: { label: 'Open reviews', href: '/yx/performance' } });
  }
  const month = today.slice(0, 7);
  const dueProbations = (input.probations ?? []).filter((r) => !r.confirmedFrom && !r.pendingConfirmationId && r.reviewDueOn);
  if (input.probations) stats.push({ id: 'probation', title: 'Probation', label: `Probation reviews due in ${monthName(month)}`, value: dueProbations.filter((r) => r.reviewDueOn!.startsWith(month)).length, drill: { label: 'View probations', href: '/yx/people/probation' } });
  if (input.meetings || input.probations) {
    const soon = (input.meetings ?? []).filter((m) => m.status === 'planned' && m.on >= today).sort((a, b) => a.on.localeCompare(b.on));
    out.goals = [
      ...soon.slice(0, 2).map((m) => ({ text: `1:1 with ${m.with} · ${m.on === today ? 'today' : short(m.on)}`, href: `/yx/performance/one-on-ones/${encodeURIComponent(m.id)}` })),
      ...dueProbations.sort((a, b) => a.reviewDueOn!.localeCompare(b.reviewDueOn!)).slice(0, 2).map((r) => ({ text: `Probation review for ${r.name} · due ${short(r.reviewDueOn!)}`, href: '/yx/people/probation' })),
    ];
  }
  if (stats.length) out.stats = stats;
  return out;
}

const enc = encodeURIComponent;
// One application opens on the job's pipeline (HIR-03: the job workspace itself has no board).
const application = (jobId: string, entryId: string) => `/yx/hiring/jobs/${enc(jobId)}/pipeline?entry=${enc(entryId)}`;

/** The recruiter Home: its action rows (each opening the hiring page that handles it) and its widgets. */
export function hiringHome(h: HiringHome | undefined, now: Date): { actions: ActionItem[]; view?: NonNullable<LiveHome['hiring']> } {
  if (!h) return { actions: [] };
  const actions: ActionItem[] = [
    ...(h.scorecardsDue ?? []).map((r) => ({
      id: `sc-${r.interviewId}`, type: 'Scorecard', title: `Write your scorecard · ${r.job}`, who: r.candidate, kind: 'review' as const,
      note: `Interview on ${new Date(r.endedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, actionLabel: 'Write scorecard', href: `/yx/hiring/interviews/${enc(r.interviewId)}`,
    })),
    ...(h.offers ?? []).map((o) => ({
      id: `of-${o.offerId}`, type: 'Offer', title: `${o.action === 'approve' ? 'Approve' : 'Send'} the offer · ${o.job}`, who: o.candidate, kind: 'review' as const,
      note: o.action === 'approve' ? 'Waiting for your approval' : o.status === 'approved' ? 'Approved, not sent yet' : 'Not sent yet', actionLabel: 'Open', href: application(o.jobId, o.entryId),
    })),
    ...(h.waiting ?? []).map((w) => ({
      id: `wt-${w.entryId}`, type: 'Waiting', title: `${plural(Math.floor((now.getTime() - Date.parse(w.since)) / 86_400_000), 'day')} in ${w.stage} · ${w.job}`, who: w.candidate, kind: 'review' as const,
      actionLabel: 'Open', href: application(w.jobId, w.entryId),
    })),
  ];
  const view: NonNullable<LiveHome['hiring']> = {
    interviewsToday: (h.interviewsToday ?? []).map((i) => ({ id: i.interviewId, at: new Date(i.at), candidate: i.candidate, job: i.job, href: `/yx/hiring/interviews/${enc(i.interviewId)}` })),
    interviewsHref: '/yx/hiring/interviews',
    ...(h.week ? { week: h.week } : {}),
    ...(h.jobs ? { jobs: h.jobs.map((j) => ({ ...j, href: `/yx/hiring/jobs/${enc(j.id)}` })) } : {}),
    jobsHref: '/yx/hiring/jobs',
  };
  return { actions, view };
}

/** "My tasks" (PLT-02 employee): checklist tasks given to the person, feedback asked of them and their own self-review. */
export function myTasks(input: {
  checklist?: { id: string; title: string; dueOn: string }[];
  feedback?: { id: string; employee: string; dueOn: string | null; open: boolean; done: boolean }[];
  reviews?: { id: string; cycle: string; next: { stage: string; dueOn?: string | null } }[];
}): { text: string; href: string }[] | undefined {
  if (!input.checklist && !input.feedback && !input.reviews) return undefined;
  const by = (d: string | null | undefined) => (d ? ` by ${short(d)}` : '');
  return [
    ...(input.reviews ?? []).filter((r) => r.next.stage === 'self').map((r) => ({ text: `Write your self-review for ${r.cycle}${by(r.next.dueOn)}`, href: `/yx/performance/reviews/${encodeURIComponent(r.id)}` })),
    ...(input.feedback ?? []).filter((f) => f.open && !f.done).map((f) => ({ text: `Give feedback on ${f.employee}${by(f.dueOn)}`, href: '/yx/performance/feedback-tasks' })),
    ...(input.checklist ?? []).map((t) => ({ text: `${t.title}${by(t.dueOn)}`, href: '/yx/people/my-tasks' })),
  ].slice(0, 4);
}

/** "Coming up" (PLT-02): birthdays and work anniversaries this week in the person's circle, then the next two holidays. */
export function comingUp(celebrations: { id: string; name: string; kind: 'birthday' | 'anniversary'; on: string; years?: number }[] | undefined, holidays: { id: string; on: string; name: string; kind: string }[] | undefined, today: string): NonNullable<LiveHome['coming']> | undefined {
  if (!celebrations && !holidays) return undefined;
  const when = (on: string) => (on === today ? 'today' : `on ${weekday(on)}`);
  return [
    ...(celebrations ?? []).map((c) => ({ id: c.id, kind: 'person' as const, name: c.name, text: c.kind === 'birthday' ? `Birthday ${when(c.on)}` : `${plural(c.years ?? 1, 'year')} here ${when(c.on)}` })),
    ...(holidays ?? []).filter((h) => h.on >= today && h.kind !== 'optional').slice(0, 2).map((h) => ({ id: `h-${h.id}`, kind: 'holiday' as const, name: h.name, text: `Holiday · ${day(h.on, { day: 'numeric', month: 'short', year: 'numeric' })}` })),
  ];
}

/** "30 Sep", as the design writes dates (the browser's "Sept" differs). */
const localDay = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const dm = (iso: string) => formatDate(localDay(iso)).replace(/ \d{4}$/, '');
const RUNS = '/yx/payroll/runs';
const STATUTORY = '/yx/payroll/statutory';
const TO_PAY = '/yx/expenses/to-pay';
const BEING_PREPARED = new Set(['draft', 'calculating', 'calculated', 'in_review', 'reopened']);
const FILING: Record<string, { status: string; tone: 'neutral' | 'success'; action: string }> = {
  not_generated: { status: 'Challan not generated', tone: 'neutral', action: 'Generate challan' },
  generated: { status: 'Challan ready', tone: 'success', action: 'Upload' },
  uploaded: { status: 'Uploaded, not filed yet', tone: 'success', action: 'Mark filed' },
};
const CHALLAN: Record<string, { status: string; tone: 'neutral' | 'success'; action: string }> = {
  not_prepared: { status: 'Challan not prepared', tone: 'neutral', action: 'Prepare challan' },
  draft: { status: 'Challan ready', tone: 'success', action: 'Pay' },
};
const rupees = (s: string | null | undefined) => Number(s ?? 0);
const sumOf = <T>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);

/**
 * The finance Home (PLT-02 finance) from GET /workspace/home: the money cards for the chosen month (against the month
 * before, only when that month has its own figure), "Money going out" in the next 30 days, and the action rows (a payroll
 * run the person approves now, a claims payout file someone else made). Nothing is made up: a part the API left out stays
 * out, and a month with nothing yet is said in words.
 */
export function financeHome(f: FinanceHome | undefined, month: string, today: string): Pick<LiveHome, 'stats' | 'moneyOut' | 'approval' | 'trend'> & { actions: ActionItem[]; replaces: string[] } {
  if (!f) return { actions: [], replaces: [] };
  const prev = prevMonthOf(month);
  const name = monthName(month);
  const stats: NonNullable<LiveHome['stats']> = [];
  const vs = (n: number) => (n > 0 ? { previous: n, previousLabel: monthName(prev) } : {});

  if (f.claims) {
    const c = f.claims;
    stats.push({ id: 'topay', title: 'To pay', label: 'Claims approved, to pay', value: rupees(c.amount), money: true, ...(c.count ? (c.previous !== undefined ? { previous: c.previous, previousLabel: monthName(prev) } : {}) : { empty: 'No approved claims waiting' }), drill: { label: c.count ? `View ${plural(c.count, 'claim')}` : 'Open To pay', href: TO_PAY } });
  }
  if (f.runs) {
    const now = f.runs.filter((r) => r.month === month);
    const before = f.runs.filter((r) => r.month === prev);
    const one = now.length === 1 ? now[0] : null;
    const drill = one ? { label: one.approveNow ? 'Open run for approval' : 'Open run', href: `${RUNS}/${encodeURIComponent(one.id)}` } : { label: 'Open payroll runs', href: `${RUNS}?month=${month}` };
    const label = `${name} net payroll`;
    if (!now.length) stats.push({ id: 'net', title: 'Payroll net', label, value: 0, money: true, empty: `No payroll run for ${name} yet`, drill });
    else if (now.some((r) => r.net === null)) stats.push({ id: 'net', title: 'Payroll net', label, value: 0, money: true, empty: `${name} payroll is not calculated yet`, drill });
    else stats.push({ id: 'net', title: 'Payroll net', label, value: sumOf(now, (r) => rupees(r.net)), money: true, ...(before.length && before.every((r) => r.net !== null) ? vs(sumOf(before, (r) => rupees(r.net))) : {}), drill });
  }
  if (f.dues) {
    const dues = f.dues;
    const pfEsi = (m: string) => dues.filter((d) => d.month === m).flatMap((d) => d.cards.filter((c) => c.statute === 'IN.PF' || c.statute === 'IN.ESI'));
    const tds = (m: string) => dues.filter((d) => d.month === m).map((d) => d.tds);
    const cards = pfEsi(month);
    const pfDue = cards.find((c) => c.dueOn)?.dueOn;
    const pf = sumOf(cards, (c) => rupees(c.amount));
    stats.push({ id: 'pf', title: 'Statutory due', label: `PF and ESI due${pfDue ? ` ${dm(pfDue)}` : ''}`, value: pf, money: true, ...(pf ? vs(sumOf(pfEsi(prev), (c) => rupees(c.amount))) : { empty: `Nothing due for ${name} yet` }), drill: { label: 'View challans', href: STATUTORY } });
    const t = tds(month);
    const tdsDue = t.find((x) => x.dueOn)?.dueOn;
    const tdsAmount = sumOf(t, (x) => rupees(x.amount));
    stats.push({ id: 'tds', title: 'TDS', label: `TDS to deposit${tdsDue ? ` by ${dm(tdsDue)}` : ''}`, value: tdsAmount, money: true, ...(tdsAmount ? vs(sumOf(tds(prev), (x) => rupees(x.amount))) : { empty: `Nothing due for ${name} yet` }), drill: { label: 'View TDS', href: STATUTORY } });
  }

  // Money going out: due from today to 30 days ahead, and anything late that is not paid or filed yet.
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  const soon = (on: string | null | undefined, late: boolean): on is string => Boolean(on && (late || on >= today) && on <= until);
  // Rows name their legal entity only when more than one has money to pay.
  const owing = (d: NonNullable<FinanceHome['dues']>[number]) => rupees(d.tds.amount) > 0 || d.cards.some((c) => rupees(c.amount) > 0);
  const many = new Set([...(f.runs ?? []).map((r) => r.entity), ...(f.dues ?? []).filter(owing).map((d) => d.entity)]).size > 1;
  const of = (entity: string) => (many ? `, ${entity}` : '');
  const rows: (NonNullable<LiveHome['moneyOut']>[number] & { on: string })[] = [];
  for (const r of f.runs ?? []) {
    if (r.status === 'paid' || !soon(r.payOn, true)) continue;
    const late = r.payOn < today;
    const status = r.status === 'submitted' ? (r.approveNow ? 'Waiting for your approval' : 'Waiting for approval') : r.status === 'approved' ? 'Approved, not paid yet' : BEING_PREPARED.has(r.status) ? 'Being prepared' : r.status;
    // Answer 3314: past the wage-payment deadline (the pay date or today); a warning, the run is not blocked.
    const pastDue = r.wageDeadline?.late ? `Past the wage deadline (${dm(r.wageDeadline.due)}) · ` : '';
    rows.push({ id: `run-${r.id}`, on: r.payOn, date: dm(r.payOn), what: `${monthName(r.month)} salaries${of(r.entity)}`, amount: r.net === null ? null : rupees(r.net), status: `${pastDue}${late ? `Late · ${status}` : status}`, tone: late || pastDue ? 'danger' : r.status === 'approved' ? 'success' : 'warning', action: 'Open run', href: `${RUNS}/${encodeURIComponent(r.id)}` });
  }
  for (const b of f.claims?.batches ?? [])
    if (soon(b.payOn, true)) rows.push({ id: `payout-${b.id}`, on: b.payOn, date: dm(b.payOn), what: `Expense claims payout · ${plural(b.rows, 'claim')}`, amount: rupees(b.total), status: 'File ready', tone: 'success', action: b.madeByMe ? 'Open' : 'Release', href: TO_PAY });
  for (const d of f.dues ?? []) {
    for (const c of d.cards) {
      const s = FILING[c.status];
      // Professional tax and LWF have no due date on record, so they cannot be placed on the timeline.
      if (!s || (c.statute !== 'IN.PF' && c.statute !== 'IN.ESI') || !rupees(c.amount) || !soon(c.dueOn, c.late)) continue;
      rows.push({ id: `${c.statute}-${d.entityId}-${d.month}`, on: c.dueOn, date: dm(c.dueOn), what: `${c.statute === 'IN.PF' ? 'Provident Fund' : 'ESI'}${of(d.entity)}`, amount: rupees(c.amount), status: c.late ? `Late · ${s.status}` : s.status, tone: c.late ? 'danger' : s.tone, action: s.action, href: STATUTORY });
    }
    const s = CHALLAN[d.tds.challanStatus];
    if (s && rupees(d.tds.amount) && soon(d.tds.dueOn, d.tds.late))
      rows.push({ id: `tds-${d.entityId}-${d.month}`, on: d.tds.dueOn, date: dm(d.tds.dueOn), what: `TDS on salaries${of(d.entity)}`, amount: rupees(d.tds.amount), status: d.tds.late ? `Late · ${s.status}` : s.status, tone: d.tds.late ? 'danger' : s.tone, action: s.action, href: STATUTORY });
  }
  const moneyOut = f.runs || f.claims || f.dues ? rows.sort((a, b) => a.on.localeCompare(b.on)).map(({ on: _on, ...r }) => r) : undefined;

  const approve = (f.runs ?? []).filter((r) => r.approveNow);
  const actions: ActionItem[] = [
    ...approve.map((r) => ({
      id: `run-${r.id}`,
      type: 'Payroll run',
      kind: 'review' as const,
      who: r.preparedBy,
      due: localDay(r.payOn),
      href: `${RUNS}/${encodeURIComponent(r.id)}`,
      title: [`Approve ${monthName(r.month)} payroll${of(r.entity)}`, r.people !== null ? plural(r.people, 'employee') : '', r.net !== null ? `${formatINR(rupees(r.net))} net` : ''].filter(Boolean).join(' · '),
      note: `Prepared by ${r.preparedBy}, so you can approve it`,
    })),
    ...(f.claims?.batches ?? []).filter((b) => !b.madeByMe).map((b) => ({ id: `payout-${b.id}`, type: 'Payment', kind: 'review' as const, who: b.madeBy, title: `Release claims payout file · ${plural(b.rows, 'claim')}`, due: localDay(b.payOn), href: TO_PAY })),
  ];
  // "Payroll approval": the chosen month's run waiting for this person, with its change against last month.
  const mine = approve.find((r) => r.month === month);
  const last = (f.runs ?? []).filter((r) => r.month === prev);
  const lastNet = last.length && last.every((r) => r.net !== null) ? sumOf(last, (r) => rupees(r.net)) : 0;
  const approval: LiveHome['approval'] = mine
    ? {
        month: name,
        preparedBy: mine.preparedBy,
        ...(mine.preparedRole ? { role: mine.preparedRole } : {}),
        ...(mine.submittedOn ? { on: dm(new Date(Date.parse(mine.submittedOn) + 330 * 60_000).toISOString().slice(0, 10)) } : {}),
        ...(lastNet && mine.net !== null ? { previousMonth: monthName(prev), changePct: ((rupees(mine.net) - lastNet) / lastNet) * 100 } : {}),
        flagged: mine.variance?.flagged ?? 0,
        threshold: mine.variance?.threshold ?? '10',
        href: `${RUNS}/${encodeURIComponent(mine.id)}`,
      }
    : undefined;
  // The approvals inbox lists the same run; the finance row (with its headcount and net) takes its place.
  // "Payroll cost": cost to company against the budget, the six months up to the chosen one.
  const trend: LiveHome['trend'] = f.cost
    ? {
        months: f.cost.months.map((m) => ({ label: dm(`${m.month}-01`).split(' ')[1], name: monthName(m.month), cost: m.cost === null ? null : rupees(m.cost), budget: m.budget === null ? null : rupees(m.budget) })),
        ...(f.cost.canSetBudget ? { budgetHref: '/yx/payroll/budget' } : {}),
      }
    : undefined;
  return { stats, moneyOut, ...(approval ? { approval } : {}), ...(trend ? { trend } : {}), actions, replaces: approve.flatMap((r) => (r.requestId ? [r.requestId] : [])) };
}

/**
 * "Needs your action" rows from the approvals inbox (PLT-02, 5 Nov 2026). Approve shows only on types the API marks
 * quickApprove (never one decided on its own page). The person is on the line below, so their name leaves the title.
 * The note is the type's own (the API's), or for the approver's own team's leave, how many others are off then (from
 * GET /time/team/leave-home, one call; it holds only the viewer's own team, so a delegate or HR approver gets no note).
 */
export function inboxActions(tasks: ApprovalTask[], teamLeave?: TeamLeaveHome): ActionItem[] {
  const others = new Map((teamLeave?.waiting ?? []).map((w) => [w.taskId, w.others.length]));
  return tasks.map((t) => {
    const who = t.person || t.onBehalfOf || t.requester;
    const rest = who && t.title.startsWith(`${who}: `) ? t.title.slice(who.length + 2) : t.title;
    const off = others.get(t.taskId);
    const note = t.note || (off ? `${off} ${off === 1 ? 'other' : 'others'} off these days` : undefined);
    return {
      id: t.taskId,
      type: t.type,
      title: rest.charAt(0).toUpperCase() + rest.slice(1),
      who,
      ...(t.dueAt ? { due: new Date(t.dueAt) } : {}),
      kind: t.quickApprove && !t.decideAt ? 'approve' : 'review',
      ...(note ? { note } : {}),
    };
  });
}

/** DSAR part 4 (section 3.3): a Home card while data requests are past their due date (absent without the keys). */
export function overdueRequestsCard(n: number | undefined): HomeReminder | null {
  if (!n) return null;
  return { kind: 'data_requests', id: 'data-requests-overdue', title: 'Data requests overdue', body: `${n} data ${n === 1 ? 'request is' : 'requests are'} past the date the law gives to answer.`, href: '/yx/settings/data-requests', closesOn: null };
}
