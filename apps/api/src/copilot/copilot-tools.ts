import { ConflictException } from '@nestjs/common';
import type { TenantContext } from '@exam-platform/shared';
import type { LeaveService } from '../time/leave.service';
import type { AttendanceService } from '../time/attendance.service';
import type { ApprovalsEngine } from '../workflow/approvals-engine.service';
import type { PoliciesService } from '../policies/policies.service';
import type { AssistantService } from '../help/assistant/assistant.service';
import type { ScopeUser } from '../access/scope';
import { HOW_TO, NOT_SHARED, type ArgSpec } from './copilot-core';

// Copilot part 1 read tools (copilot-design.md sections 3.1 and 4.1): thin wrappers over the SAME service methods the
// controllers call (GET /time/me/leave, /time/me/leave/history, /time/me/attendance, /workflow/approvals/mine,
// /desk/my/policies), with the person's own TenantContext from their session: the services' own scope and checks apply
// unchanged, and no tool writes SQL. Each picks the fields the answer needs; the ceiling (copilot-core) runs after.

export interface ToolServices {
  leave: LeaveService;
  attendance: AttendanceService;
  engine: ApprovalsEngine;
  policies: PoliciesService;
  help: AssistantService;
}

/**
 * A how-to answer from the help assistant (answers 2101 to 2108): its own grounded reply, kept in its own tables so the
 * staff review (2132), thumbs and the feature-request hand-off (2105) work as before.
 */
export interface HelpReply {
  conversationId: string;
  answerId: string;
  outcome: string;
  text: string;
  sources: { title: string; href: string | null }[];
}

export interface ReadTool {
  name: string;
  /** Shown to the person as "Data used". */
  label: string;
  description: string;
  /** The API path the same read lives on: a module switched off removes the tool (moduleOfPath). */
  path: string;
  args: Record<string, ArgSpec>;
  /** `user`: the person's own session (part 4: the team read checks who they manage); absent for a how-to answer. */
  run: (s: ToolServices, ctx: TenantContext & { organizationId: string; userId: string }, args: Record<string, string>, today: string, user?: ScopeUser) => Promise<{ rows: number; data: unknown; help?: HelpReply }>;
}

/** Request types about pay (loans and advances, one-time pay, equity, special postings, payroll runs, offers): never their titles. */
export const PAY_REQUEST = /^(payroll\.|ats\.offer$|compensation)/;

const STATUSES = ['pending', 'approved', 'rejected', 'withdrawn', 'cancelled'] as const;
type Html = string | null | undefined;
/** Policy text for the model: tags out, entities decoded, white space folded. */
const textOf = (html: Html) =>
  (html ?? '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

export const READ_TOOLS: readonly ReadTool[] = [
  {
    name: HOW_TO,
    label: 'YukthiX help',
    description: 'How to use YukthiX: answers the question from YukthiX help articles (never company records). Its answer is the reply.',
    path: '/help/assistant',
    args: { question: { type: 'text', max: 1000, required: true } },
    run: async (s, ctx, a) => {
      // The help assistant's own path: its daily limit, its grounding and its records; the person's own session and areas.
      const r = await s.help.ask({ organizationId: ctx.organizationId, userId: ctx.userId, role: ctx.role ?? '', permissionProfileId: ctx.permissionProfileId ?? null }, a.question);
      if (!r.on) throw new ConflictException('YukthiX help answers are not switched on yet. Your System Admin can raise a ticket with YukthiX support.');
      const m = r.conversation.messages.find((x) => x.id === r.answerId)!;
      const help: HelpReply = { conversationId: r.conversation.id, answerId: r.answerId, outcome: r.outcome, text: m.text, sources: m.sources };
      return { rows: m.sources.length, data: { answer: m.text, sources: m.sources.map((x) => x.title) }, help };
    },
  },
  {
    // Part 4 (answer 3099): a manager asks who in their team is off; never why (no leave type, no reason). Only the
    // people the manager sees through their reporting line (the company's manager view scope); anyone else gets nothing.
    name: 'team.leave_calendar',
    label: "Your team's leave",
    description: "For a manager: who in their team is off on which days between two dates (at most 62 days apart). Never the reason or the kind of leave.",
    path: '/time/team/calendar',
    args: { from: { type: 'date', required: true }, to: { type: 'date', required: true } },
    run: async (s, ctx, a, _today, user) => {
      if (!user) return { rows: 0, data: { team: [], note: 'Only a manager sees their team here.' } };
      const r = await s.leave.teamCalendar(ctx, user, a.from, a.to, null, true);
      const team = r.people.filter((p) => !p.me);
      const off = team.map((p) => ({ name: p.name, off: p.days.map((d) => ({ on: d.on, part: d.part, approved: d.status === 'approved' })) })).filter((p) => p.off.length);
      return { rows: off.length, data: team.length ? { from: a.from, to: a.to, team: off, ...(off.length ? {} : { note: 'No one in the team is off then.' }) } : { team: [], note: 'Only a manager sees their team here; this person has no team.' } };
    },
  },
  {
    name: 'leave.balance',
    label: 'Your leave balance',
    description: "The person's leave balances this leave year: available, pending and taken days per leave type.",
    path: '/time/me/leave',
    args: {},
    run: async (s, ctx) => {
      const me = await s.leave.me(ctx);
      return { rows: me.balances.length, data: { leaveYear: me.year, balances: me.balances.map((b) => ({ type: b.name, counted: b.hasBalance, available: b.available, pending: b.pending, takenThisYear: b.takenThisYear })) } };
    },
  },
  {
    name: 'leave.my_requests',
    label: 'Your leave requests',
    description: "The person's own leave requests, newest first, optionally between two dates or with one status.",
    path: '/time/me/leave/history',
    args: { from: { type: 'date' }, to: { type: 'date' }, status: { type: 'enum', values: STATUSES } },
    run: async (s, ctx, a) => {
      const h = await s.leave.history(ctx, { page: 1, pageSize: 20, ...(a.from ? { from: a.from } : {}), ...(a.to ? { to: a.to } : {}), ...(a.status ? { statuses: [a.status] } : {}) });
      // Special data (section 5): the reason for a medical leave type is never sent.
      return { rows: h.rows.length, data: { total: h.total, requests: h.rows.map((r) => ({ type: r.type?.name ?? null, from: r.from, to: r.to, days: r.days, status: r.status, reason: r.type?.medical ? NOT_SHARED : r.reason })) } };
    },
  },
  {
    name: 'attendance.my_days',
    label: 'Your attendance',
    description: "The person's attendance in one month (default this month): days by status, and late or missing punches.",
    path: '/time/me/attendance',
    args: { month: { type: 'month' } },
    run: async (s, ctx, a, today) => {
      const m = await s.attendance.me(ctx, a.month ?? today.slice(0, 7));
      const byStatus: Record<string, number> = {};
      for (const d of m.days) byStatus[d.status] = (byStatus[d.status] ?? 0) + 1;
      const days = [...m.days].reverse().map((d) => ({ on: d.on, status: d.status, firstIn: d.firstIn, lastOut: d.lastOut, workedMinutes: d.workedMinutes, lateMinutes: d.lateMinutes, regularised: d.regularised }));
      return { rows: m.days.length, data: { month: a.month ?? today.slice(0, 7), shiftToday: m.shift ? { name: m.shift.name, off: m.shift.off } : null, daysByStatus: byStatus, latestDays: days, regularisations: { usedThisMonth: m.regularise.used, limit: m.regularise.limit }, requests: m.requests.map((r) => ({ on: r.on, kind: r.kind, status: r.status })) } };
    },
  },
  {
    name: 'requests.my_status',
    label: 'Your requests',
    description: "The person's own requests that need approval (leave, regularisation, claims, company requests): status and who it waits on.",
    path: '/workflow/approvals/mine',
    args: { status: { type: 'enum', values: STATUSES } },
    run: async (s, ctx, a) => {
      const rows = (await s.engine.mine(ctx, ctx.userId)).filter((r) => !a.status || r.status === a.status);
      // Review 1: a pay request's title carries its figure ("Salary advance of ₹50000.00"): its type's label instead.
      return { rows: rows.length, data: { total: rows.length, requests: rows.map((r) => ({ type: r.type, title: PAY_REQUEST.test(r.requestType) ? r.type : r.title, status: r.status, submittedAt: r.submittedAt, decidedAt: r.decidedAt, step: r.step ? `${r.step.name} (${r.step.index} of ${r.step.of})` : null, waitingOn: r.waitingOn })) } };
    },
  },
  {
    name: 'policies.search',
    label: 'Company policies',
    description: 'The company policies the person may read: finds policies by words and returns the text of the best matches, with code and version.',
    path: '/desk/my/policies',
    args: { query: { type: 'text', max: 100, required: true } },
    run: async (s, ctx, a) => {
      const all = (await s.policies.myList(ctx)).policies;
      const words = a.query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
      const score = (p: (typeof all)[number]) => words.filter((w) => `${p.title} ${p.category ?? ''} ${p.code}`.toLowerCase().includes(w)).length;
      const ranked = all.map((p) => ({ p, n: score(p) })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n);
      const top = await Promise.all(ranked.slice(0, 2).map(async ({ p }) => {
        const one = await s.policies.myPolicy(ctx, p.id);
        return { code: one.code, title: one.title, version: one.version, effectiveOn: one.effectiveOn, text: textOf(one.bodyHtml) };
      }));
      return { rows: top.length, data: { matches: top, otherPolicies: all.filter((p) => !ranked.slice(0, 2).some((x) => x.p.id === p.id)).map((p) => ({ code: p.code, title: p.title, version: p.version })) } };
    },
  },
];
