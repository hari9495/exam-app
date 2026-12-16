import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'crypto';
import ical from 'ical-generator';
import { OrgSecretsCryptoService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { displayName } from '../employee-history/employee-history.service';
import type { ScopeUser } from '../access/scope';
import { addDays } from './time-maths';
import { companySetting, factsOn, holidaysFor, myEmployeeId, todayIn } from './time-core';

// Tier 3 item 90 (answer 2748): a person's private, read-only calendar feed link (ICS) with their own approved leave,
// holidays, one-on-ones and learning sessions. Built like the Service Desk feed (US-G-009): the link's secret is 32
// random bytes, kept only as a keyed hash, compared in constant time; the feed reads as that person (their own RLS and
// the owner-only policy on calendar_feeds), so the token reaches nothing else. A wrong, replaced or switched-off link, a
// company that turned feeds off (leave.calendar_feed) or a login that is not active all get the same 404.

export const FEED_DAYS_BACK = 60;
export const FEED_DAYS_AHEAD = 365;
const SETTING = 'leave.calendar_feed';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export interface FeedEvent {
  id: string;
  summary: string;
  /** All-day: the first and the last day (YYYY-MM-DD); timed: the instants. */
  allDay?: { from: string; to: string };
  timed?: { start: Date; end: Date; location?: string };
}

/** The ICS text (pure, so a unit test can read it). All-day ends are exclusive, as calendars expect. */
export function feedIcs(events: FeedEvent[]): string {
  const cal = ical({ name: 'YukthiX: my calendar', prodId: { company: 'YukthiX', product: 'People', language: 'EN' }, ttl: 60 * 60 });
  for (const e of events) {
    if (e.allDay) cal.createEvent({ id: `${e.id}@yukthix`, allDay: true, start: new Date(`${e.allDay.from}T00:00:00Z`), end: new Date(`${addDays(e.allDay.to, 1)}T00:00:00Z`), summary: e.summary });
    else if (e.timed) cal.createEvent({ id: `${e.id}@yukthix`, start: e.timed.start, end: e.timed.end, summary: e.summary, ...(e.timed.location ? { location: e.timed.location } : {}) });
  }
  return cal.toString();
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Leave carries no type, reason or medical detail: only that the person is away (and which half). */
export function leaveTitle(r: { fromOn: string; toOn: string; fromHalf: string; toHalf: string }): string {
  if (r.fromOn === r.toOn && r.fromHalf !== 'full') return `On leave (${r.fromHalf === 'first' ? 'first' : 'second'} half)`;
  return 'On leave';
}

@Injectable()
export class CalendarFeedService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly crypto: OrgSecretsCryptoService,
  ) {}

  private hash(org: string, token: string) {
    return this.crypto.hmac(`yx-cal-feed:${org}`, token);
  }

  private own(user: ScopeUser) {
    if (user.impersonatorUserId || user.actingSuperAdmin) throw new ForbiddenException('Only the person can manage their own calendar link.');
  }

  /** My link (employees only: it shows my own items): whether the company allows feeds and when my current link was made (the secret is never shown again). */
  mine(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await myEmployeeId(tx, c.organizationId, c.userId);
      const f = await tx.calendarFeed.findUnique({ where: { organizationId_userId: { organizationId: c.organizationId, userId: c.userId! } } });
      return { enabled: (await companySetting(tx, c, SETTING)) === 'on', link: f ? { createdAt: f.createdAt } : null };
    });
  }

  /** A new secret link, shown once; any older link stops working at once. Audited as created or regenerated. */
  make(ctx: TenantContext, user: ScopeUser) {
    this.own(user);
    const token = randomBytes(32).toString('base64url');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await myEmployeeId(tx, c.organizationId, c.userId);
      if ((await companySetting(tx, c, SETTING)) !== 'on') throw new ConflictException('Your company has turned calendar links off.');
      const key = { organizationId_userId: { organizationId: c.organizationId, userId: c.userId! } };
      const before = await tx.calendarFeed.findUnique({ where: key, select: { createdAt: true } });
      const tokenHash = this.hash(c.organizationId, token);
      await tx.calendarFeed.upsert({ where: key, update: { tokenHash, createdAt: new Date() }, create: { organizationId: c.organizationId, userId: c.userId!, tokenHash } });
      await audit(tx, c, before ? 'calendar_feed.regenerated' : 'calendar_feed.created', 'user', c.userId!, {});
      return { path: `/calendar-feed/${c.organizationId}/${c.userId}/${token}.ics`, regenerated: Boolean(before) };
    });
  }

  /** Switches my link off: the row goes, so the link stops at once. */
  turnOff(ctx: TenantContext, user: ScopeUser) {
    this.own(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const res = await tx.calendarFeed.deleteMany({ where: { organizationId: c.organizationId, userId: c.userId! } });
      await audit(tx, c, 'calendar_feed.turned_off', 'user', c.userId!, { existed: res.count > 0 });
      return { off: true };
    });
  }

  /** The public .ics: no session (calendar apps cannot sign in); the secret in the link is the key. */
  async feed(org: string, userId: string, token: string, now = new Date()): Promise<string> {
    const nope = () => new NotFoundException('No such calendar.');
    if (!TOKEN.test(token)) throw nope();
    const c: CompanyContext = { organizationId: org, isSuperAdmin: false, userId } as CompanyContext;
    const events = await this.tenantPrisma
      .forTenant(c, async (tx) => {
        const f = await tx.calendarFeed.findUnique({ where: { organizationId_userId: { organizationId: org, userId } } });
        const want = Buffer.from(this.hash(org, token));
        if (!f || f.tokenHash.length !== want.length || !timingSafeEqual(Buffer.from(f.tokenHash), want)) throw nope();
        const user = await tx.user.findFirst({ where: { organizationId: org, id: userId, status: 'active' }, select: { id: true } });
        if (!user || (await companySetting(tx, c, SETTING)) !== 'on') throw nope();
        return this.events(tx, c, userId, now);
      })
      .catch((e) => {
        if (e instanceof NotFoundException) throw e;
        if (/invalid input syntax for type uuid/i.test(String((e as Error).message))) throw nope();
        throw e;
      });
    return feedIcs(events);
  }

  /** My own items only: approved leave, my holidays, my 1:1s (either side) and the sessions I am enrolled in. */
  private async events(tx: Tx, c: CompanyContext, userId: string, now: Date): Promise<FeedEvent[]> {
    const org = c.organizationId;
    const me = await tx.employee.findFirst({ where: { organizationId: org, userId }, select: { id: true } });
    if (!me) return [];
    const today = todayIn('Asia/Kolkata', now);
    const from = addDays(today, -FEED_DAYS_BACK);
    const to = addDays(today, FEED_DAYS_AHEAD);
    const out: FeedEvent[] = [];

    const leave = await tx.leaveRequest.findMany({
      where: { organizationId: org, employeeId: me.id, status: 'approved', toOn: { gte: new Date(`${from}T00:00:00Z`) }, fromOn: { lte: new Date(`${to}T00:00:00Z`) } },
      select: { id: true, fromOn: true, toOn: true, fromHalf: true, toHalf: true },
    });
    for (const r of leave) {
      const x = { fromOn: iso(r.fromOn), toOn: iso(r.toOn), fromHalf: r.fromHalf, toHalf: r.toHalf };
      out.push({ id: `leave-${r.id}`, summary: leaveTitle(x), allDay: { from: x.fromOn, to: x.toOn } });
    }

    const facts = await factsOn(tx, org, me.id, today);
    if (facts) {
      const { map } = await holidaysFor(tx, org, facts.locationId, from, to, me.id);
      for (const [on, h] of map) out.push({ id: `holiday-${on}`, summary: `Holiday: ${h.name}${h.halfDay ? ' (half day)' : ''}`, allDay: { from: on, to: on } });
    }

    const ones = await tx.oneOnOne.findMany({
      where: { organizationId: org, status: 'planned', on: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) }, OR: [{ employeeId: me.id }, { managerEmployeeId: me.id }] },
      select: { id: true, on: true, employeeId: true, managerEmployeeId: true },
    });
    const otherIds = [...new Set(ones.map((o) => (o.employeeId === me.id ? o.managerEmployeeId : o.employeeId)))];
    const names = new Map((await tx.employee.findMany({ where: { organizationId: org, id: { in: otherIds } }, select: { id: true, givenName: true, familyName: true, preferredName: true } })).map((p) => [p.id, displayName(p)]));
    for (const o of ones) {
      const other = names.get(o.employeeId === me.id ? o.managerEmployeeId : o.employeeId);
      out.push({ id: `one-on-one-${o.id}`, summary: other ? `1:1 with ${other}` : '1:1', allDay: { from: iso(o.on), to: iso(o.on) } });
    }

    const seats = await tx.learningEnrolment.findMany({ where: { organizationId: org, employeeId: me.id, status: { in: ['enrolled', 'in_progress'] }, sessionId: { not: null } }, select: { sessionId: true, courseId: true } });
    if (seats.length) {
      const sessions = await tx.learningSession.findMany({ where: { organizationId: org, id: { in: seats.map((s) => s.sessionId!) }, status: 'scheduled' }, select: { id: true, courseId: true, venue: true, mode: true } });
      const courses = new Map((await tx.learningCourse.findMany({ where: { organizationId: org, id: { in: sessions.map((s) => s.courseId) } }, select: { id: true, title: true } })).map((x) => [x.id, x.title]));
      const slots = await tx.learningSessionSlot.findMany({ where: { organizationId: org, sessionId: { in: sessions.map((s) => s.id) }, startsAt: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } } });
      for (const sl of slots) {
        const s = sessions.find((x) => x.id === sl.sessionId)!;
        // A virtual session's venue is its meeting link: it goes in only for the attendee, as on their learning page.
        out.push({ id: `session-${sl.id}`, summary: `Training: ${courses.get(s.courseId) ?? 'session'}`, timed: { start: sl.startsAt, end: sl.endsAt, location: s.venue } });
      }
    }

    // Answer 3319 (1): company events I answered Going or Maybe (an event with no end shows as one hour).
    const events = await tx.engPost.findMany({
      where: { organizationId: org, kind: 'event', state: 'published', eventStartsAt: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) }, rsvps: { some: { userId, answer: { in: ['going', 'maybe'] } } } },
      select: { id: true, body: true, eventStartsAt: true, eventEndsAt: true, eventVenue: true },
    });
    for (const e of events) {
      const title = e.body.split('\n')[0].slice(0, 80);
      out.push({ id: `event-${e.id}`, summary: `Event: ${title}`, timed: { start: e.eventStartsAt!, end: e.eventEndsAt ?? new Date(e.eventStartsAt!.getTime() + 3_600_000), location: e.eventVenue ?? undefined } });
    }
    return out;
  }
}
