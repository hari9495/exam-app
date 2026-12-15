import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import type { LeaveService } from '../time/leave.service';
import type { AttendanceService } from '../time/attendance.service';
import type { ExpenseClaimsService } from '../expenses/claims.service';
import type { RequesterService } from '../service-desk/requester.service';
import type { ApprovalsEngine } from '../workflow/approvals-engine.service';
import { ApplyLeaveDto, RegulariseDto } from '../time/dto';
import { ClaimDto } from '../expenses/claims-dto';
import { RaiseTicketDto } from '../service-desk/dto';
import type { ArgSpec } from './copilot-core';

// Copilot part 2 (copilot-design.md sections 3.2 and 4.1; PLT-47 web). An action tool never acts. prepare() checks
// what the model asked for with the SAME DTO class and the same service pre-checks the app uses (the leave preview, the
// person's own desks and requests) and returns the exact payload and the card the person sees. submit() runs only when
// the person presses Confirm in their own session, through the same service method the controller calls, with their
// own context: keys, scope, balances and limits are all checked again then. Never approve, pay, file or change pay:
// those are simply not here (section 4.2).

export interface ActServices {
  leave: LeaveService;
  attendance: AttendanceService;
  claims: ExpenseClaimsService;
  requesters: RequesterService;
  engine: ApprovalsEngine;
}

/** The person, in their own session: the context and user the controllers get. */
export interface Actor {
  ctx: TenantContext & { organizationId: string; userId: string };
  user: ScopeUser;
}

export interface Preview {
  title: string;
  /** The title the audit log keeps when the card's title names the person (the audit already has their id). */
  auditTitle?: string;
  /** Answer 3105: the neutral line a chat app may show ("Leave request, 2 days"); only chat-safe actions have one. */
  chatLine?: string;
  changes: { field: string; value: string; masked?: boolean }[];
  dataUsed: string[];
}

export interface Prepared {
  payload: Record<string, unknown>;
  preview: Preview;
}

export interface ActionTool {
  name: 'leave.apply' | 'leave.withdraw' | 'attendance.regularise' | 'request.raise' | 'expense.draft_claim';
  /** "Data used" and the agent actions log. */
  label: string;
  /** Answer 3098: may be prepared from a chat app (Teams, Slack, WhatsApp). Only leave.apply. */
  chatSafe?: true;
  description: string;
  /** The API path the action lives on: a module switched off removes the tool (moduleOfPath). */
  path: string;
  args: Record<string, ArgSpec>;
  /** The app's own form Edit opens; the page reads the card's values through ?copilot=<proposal id> (never in the address). */
  form: string;
  prepare: (s: ActServices, a: Actor, args: Record<string, string>, today: string) => Promise<Prepared>;
  submit: (s: ActServices, a: Actor, payload: Record<string, unknown>) => Promise<{ id: string; ref: string; message: string }>;
  /**
   * Part 4 (PLT-64): Undo, only where the module itself can take it back (a request still waiting for approval is
   * withdrawn through the app's own withdraw, which refuses once it is decided). Without it, a plan step is "always
   * confirm": it opens the app's own screen instead of running.
   */
  undo?: (s: ActServices, a: Actor, resultId: string) => Promise<{ message: string }>;
}

/** The app's own validation of a body (the global ValidationPipe's options): the first message, in its words. */
export async function checked<T extends object>(cls: new () => T, plain: Record<string, unknown>): Promise<T> {
  const o = plainToInstance(cls, plain);
  const errors = await validate(o, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) {
    const first = errors[0];
    throw new BadRequestException(Object.values(first.constraints ?? {})[0] ?? `${first.property} is not valid`);
  }
  return o;
}

const minutes = (t: string | undefined) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : undefined);
const hhmm = (m: unknown) => (typeof m === 'number' ? `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` : null);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const plain = <T extends object>(o: T) => JSON.parse(JSON.stringify(o)) as Record<string, unknown>;
const KINDS = ['missed_in', 'missed_out', 'wrong_time', 'full_day'] as const;
const KIND_WORDS: Record<string, string> = { missed_in: 'Missed punch in', missed_out: 'Missed punch out', wrong_time: 'Wrong time', full_day: 'Present all day' };

/** "Thu 8 Oct 2026", as the drawn card writes a day. */
const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '');

export const ACTION_TOOLS: readonly ActionTool[] = [
  {
    name: 'leave.apply',
    label: 'Apply leave',
    chatSafe: true,
    description: 'Prepare a leave request for the person to confirm: a leave type (its name or code), the first and last day, and a reason.',
    path: '/time/me/leave',
    args: { type: { type: 'text', max: 60, required: true }, from: { type: 'date', required: true }, to: { type: 'date', required: true }, reason: { type: 'text', max: 500 } },
    form: '/yx/time/leave',
    prepare: async (s, a, args) => {
      const me = await s.leave.me(a.ctx);
      const t = me.balances.find((b) => same(b.code, args.type) || same(b.name, args.type));
      if (!t) throw new BadRequestException(`There is no leave type called "${args.type}". Your leave types: ${me.balances.map((b) => b.name).join(', ')}.`);
      const dto = await checked(ApplyLeaveDto, { leaveTypeId: t.leaveTypeId, from: args.from, to: args.to, ...(args.reason ? { reason: args.reason } : {}) });
      // The same summary the Apply sheet shows (TIM-18): days, balance after, and what stops the request.
      const plan = await s.leave.preview(a.ctx, dto);
      if (plan.blocks.length) throw new BadRequestException(plan.blocks.join(' '));
      const approver = await s.engine.firstApproverName(a.ctx, a.ctx.userId);
      return {
        payload: plain(dto),
        preview: {
          // As drawn (PLT-47 web): the person's name, the dates with the day count, balance "x of y", the approver.
          title: `Apply ${t.name.toLowerCase()} for ${me.employee.name}`,
          auditTitle: `Apply ${t.name.toLowerCase()}`,
          chatLine: `Leave request, ${plan.total} ${plan.total === 1 ? 'day' : 'days'}`,
          changes: [
            { field: 'Dates', value: `${args.from === args.to ? longDay(args.from) : `${longDay(args.from)} – ${longDay(args.to)}`} (${plan.total} ${plan.total === 1 ? 'day' : 'days'})` },
            { field: 'Leave type', value: t.name },
            ...(plan.balanceAfter !== null ? [{ field: 'Balance after', value: `${plan.balanceAfter}${plan.balance?.entitlement ? ` of ${plan.balance.entitlement}` : ''} days`, masked: true }] : []),
            { field: 'Approver', value: approver ?? 'Your approvers' },
            ...(args.reason ? [{ field: 'Reason', value: args.reason }] : []),
            ...plan.warnings.map((w) => ({ field: 'Note', value: w })),
          ],
          dataUsed: ['Your leave balance', me.holidays.calendar ? `Holiday calendar, ${me.holidays.calendar.name}` : 'Holiday calendar', 'Leave policy'],
        },
      };
    },
    submit: async (s, a, payload) => {
      const dto = await checked(ApplyLeaveDto, payload);
      const r = await s.leave.apply(a.ctx, a.user, dto);
      return { id: r.id, ref: `Leave ${dto.from}${dto.to === dto.from ? '' : ` to ${dto.to}`}`, message: 'Leave request sent for approval.' };
    },
    undo: async (s, a, id) => {
      await s.leave.withdraw(a.ctx, a.user, id);
      return { message: 'Leave request withdrawn.' };
    },
  },
  {
    name: 'leave.withdraw',
    label: 'Withdraw leave',
    description: "Prepare withdrawing one of the person's own leave requests still waiting for approval, by its first day.",
    path: '/time/me/leave',
    args: { from: { type: 'date', required: true } },
    form: '/yx/time/leave',
    prepare: async (s, a, args) => {
      const h = await s.leave.history(a.ctx, { page: 1, pageSize: 20, from: args.from, to: args.from, statuses: ['pending', 'sent_back'] });
      const r = h.rows.find((x) => x.from === args.from);
      if (!r) throw new BadRequestException(`You have no leave request waiting for approval that starts on ${args.from}.`);
      return {
        payload: { requestId: r.id },
        preview: {
          title: 'Withdraw a leave request',
          changes: [
            { field: 'Leave type', value: r.type?.name ?? 'Leave' },
            { field: 'Dates', value: `${r.from === r.to ? longDay(r.from) : `${longDay(r.from)} – ${longDay(r.to)}`} (${r.days} ${r.days === 1 ? 'day' : 'days'})` },
            { field: 'Now', value: r.status === 'sent_back' ? 'Sent back for changes' : 'Waiting for approval' },
          ],
          dataUsed: ['Your leave requests'],
        },
      };
    },
    submit: async (s, a, payload) => {
      const id = typeof payload.requestId === 'string' ? payload.requestId : '';
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new BadRequestException('This proposal is not valid.');
      const r = await s.leave.withdraw(a.ctx, a.user, id);
      return { id: r.id, ref: 'Leave request withdrawn', message: 'Leave request withdrawn.' };
    },
  },
  {
    name: 'attendance.regularise',
    label: 'Fix attendance',
    description: "Prepare a fix of the person's own attendance on one day for approval: the day, what went wrong (missed_in, missed_out, wrong_time, full_day), the times (HH:MM) and a reason of at least 10 characters.",
    path: '/time/me/regularise',
    args: { on: { type: 'date', required: true }, kind: { type: 'enum', values: KINDS, required: true }, in: { type: 'time' }, out: { type: 'time' }, reason: { type: 'text', max: 500, required: true } },
    form: '/yx/time/attendance?request=regularise',
    prepare: async (s, a, args, today) => {
      // The service's own first check (locked months, the limit and a waiting fix are checked again at Confirm).
      if (args.on > today) throw new BadRequestException('You can fix a day once it has started.');
      const dto = await checked(RegulariseDto, { on: args.on, kind: args.kind, ...(args.in ? { inMinute: minutes(args.in) } : {}), ...(args.out ? { outMinute: minutes(args.out) } : {}), reason: args.reason });
      const m = await s.attendance.me(a.ctx, args.on.slice(0, 7));
      return {
        payload: plain(dto),
        preview: {
          title: `Fix attendance on ${longDay(args.on)}`,
          changes: [
            { field: 'What went wrong', value: KIND_WORDS[dto.kind] },
            ...(dto.inMinute !== undefined ? [{ field: 'In', value: hhmm(dto.inMinute)! }] : []),
            ...(dto.outMinute !== undefined ? [{ field: 'Out', value: hhmm(dto.outMinute)! }] : []),
            { field: 'Reason', value: dto.reason },
            ...(m.regularise.limit ? [{ field: 'Fixes this month', value: `${m.regularise.used} of ${m.regularise.limit} used` }] : []),
          ],
          dataUsed: ['Your attendance'],
        },
      };
    },
    submit: async (s, a, payload) => {
      const dto = await checked(RegulariseDto, payload);
      const r = await s.attendance.regularise(a.ctx, a.user, dto);
      return { id: r.id, ref: `Attendance fix ${dto.on}`, message: r.hrStep ? 'Fix sent for approval; HR is asked too, as this month is over the limit.' : 'Fix sent for approval.' };
    },
    undo: async (s, a, id) => {
      await s.attendance.withdraw(a.ctx, a.user, id);
      return { message: 'Attendance fix withdrawn.' };
    },
  },
  {
    name: 'request.raise',
    label: 'Raise a request',
    description: 'Prepare a request to one of the help desks the person may raise to (the desk by name), with a subject and a description.',
    path: '/desk/my/tickets',
    args: { desk: { type: 'text', max: 80, required: true }, subject: { type: 'text', max: 200, required: true }, description: { type: 'text', max: 2000, required: true } },
    form: '/yx/desk/help?new=1',
    prepare: async (s, a, args) => {
      const who = requester(s, a);
      const desks = await s.requesters.desks(who);
      const d = desks.find((x) => same(x.name, args.desk) || same(x.key, args.desk));
      if (!d) throw new BadRequestException(`There is no help desk called "${args.desk}". You can raise to: ${desks.map((x) => x.name).join(', ') || 'no desk'}.`);
      const dto = await checked(RaiseTicketDto, { deskId: d.id, subject: args.subject, description: args.description });
      return {
        payload: plain(dto),
        preview: {
          title: `Raise a request to ${d.name}`,
          changes: [
            { field: 'Desk', value: d.name },
            { field: 'Subject', value: dto.subject },
            // Review 1: the whole description, exactly as sent (never a shortened card hiding the rest).
            { field: 'Description', value: dto.description },
          ],
          dataUsed: ['Help desks you can raise to'],
        },
      };
    },
    submit: async (s, a, payload) => {
      const dto = await checked(RaiseTicketDto, payload);
      const r = await s.requesters.raise(requester(s, a), dto);
      return { id: r.id, ref: `Request ${r.number}`, message: `Request ${r.number} raised.` };
    },
  },
  {
    name: 'expense.draft_claim',
    label: 'Draft an expense claim',
    description: 'Prepare a DRAFT expense claim with a title only; the person adds bills and submits it in Expenses.',
    path: '/expenses/claims',
    args: { title: { type: 'text', max: 150, required: true } },
    form: '/yx/expenses?new=1',
    prepare: async (_s, _a, args) => {
      const dto = await checked(ClaimDto, { title: args.title });
      return {
        payload: plain(dto),
        preview: { title: 'Save a draft expense claim', changes: [{ field: 'Title', value: dto.title }, { field: 'Then', value: 'You add bills and submit it in Expenses. Nothing is sent for approval now.' }], dataUsed: [] },
      };
    },
    submit: async (s, a, payload) => {
      const dto = await checked(ClaimDto, payload);
      const r = (await s.claims.create(a.ctx, a.user, dto)) as { id: string };
      return { id: r.id, ref: 'Draft claim', message: 'Draft claim saved. Add bills and submit it in Expenses.' };
    },
  },
];

/** The help desk's requester, built from the person's own session as RequesterService.who does for the controller. */
function requester(s: ActServices, a: Actor) {
  return s.requesters.who({ user: a.user } as never, a.ctx);
}
