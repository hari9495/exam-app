import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { companyKeyHolders } from '../access/key-holders';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { todayIst } from '../org-structure/org-validation';
import { ScopeUser, buildViewer, tenantWide } from '../access/scope';
import { NotificationsService } from '../notifications/notifications.service';
import { AnnouncementsService } from './announcements.service';
import { CommentDto, ModerateDto, PostDto } from './dto';
import { blockedWord } from './engage-rules';

/** The kinds of post that live in spaces (announcements have their own list). Answer 3319 (1) adds events. */
const FEED_KINDS = ['update', 'kudos', 'poll', 'event'];
const IST_MS = 330 * 60_000;
const istDay = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);

// Batch G2 item 100 (M09 Q1-Q2, ENG-01 / ENG-02 / ENG-11; answer 2601). Spaces: the company, each location, each
// department (made when the feed is first read). A person is in the company space and in the spaces of their job today.
// Posting: location and department spaces are open to their members unless a moderator switched on approval; on the
// company space engage.announce posts directly and others wait for approval. A blocked word holds a post or comment; the
// company's number of reports hides it. engage.moderate reviews the queue. Every action is audited.

const ANY_ENTITY = { legalEntityId: '00000000-0000-0000-0000-000000000000' };
type Space = { id: string; kind: string; refId: string | null; name: string; approval: boolean };

@Injectable()
export class FeedService {
  private readonly logger = new Logger(FeedService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
    private readonly announcements: AnnouncementsService,
  ) {}

  /** The signed-in user (asks share the rule). */
  meOf(user: ScopeUser, acting = false) {
    return this.me(user, acting);
  }

  private me(user: ScopeUser, acting = false) {
    if (!user.userId) throw new ForbiddenException('Not signed in.');
    if (acting && (user.impersonatorUserId || user.actingSuperAdmin)) throw new ForbiddenException('Not available while acting for someone else.');
    return user.userId;
  }

  async companyWide(user: ScopeUser, key: 'engage.moderate' | 'engage.announce') {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [key]);
    return tenantWide(v, key);
  }

  private async settings(tx: Tx, c: CompanyContext) {
    return {
      words: (await settingFor(tx, c, 'engage.blocked_words', ANY_ENTITY)).split('\n').map((w) => w.trim()).filter(Boolean),
      hideAfter: Number(await settingFor(tx, c, 'engage.hide_after_reports', ANY_ENTITY)) || 3,
    };
  }

  /** The company's spaces, made the first time: the company (approval on), each location and each department. */
  async spaces(tx: Tx, org: string): Promise<Space[]> {
    const [locations, departments, have] = await Promise.all([
      tx.location.findMany({ where: { organizationId: org, archivedAt: null }, select: { id: true, name: true } }),
      tx.department.findMany({ where: { organizationId: org }, select: { id: true, name: true } }),
      tx.engSpace.findMany({ where: { organizationId: org } }),
    ]);
    const missing = [
      ...(have.some((s) => s.kind === 'company') ? [] : [{ organizationId: org, kind: 'company', refId: null, name: 'Company', approval: true }]),
      ...locations.filter((l) => !have.some((s) => s.kind === 'location' && s.refId === l.id)).map((l) => ({ organizationId: org, kind: 'location', refId: l.id, name: l.name, approval: false })),
      ...departments.filter((d) => !have.some((s) => s.kind === 'department' && s.refId === d.id)).map((d) => ({ organizationId: org, kind: 'department', refId: d.id, name: d.name, approval: false })),
    ];
    if (missing.length) await tx.engSpace.createMany({ data: missing, skipDuplicates: true });
    const all = missing.length ? await tx.engSpace.findMany({ where: { organizationId: org } }) : have;
    // Names follow the location and department (renamed there); archived locations leave the list.
    // Answer 3319 (5): an interest group is a space once HR approved it.
    const name = (s: (typeof all)[number]) => (s.kind === 'location' ? locations.find((l) => l.id === s.refId)?.name : s.kind === 'department' ? departments.find((d) => d.id === s.refId)?.name : s.kind === 'interest' ? (s.state === 'active' ? s.name : undefined) : 'Company');
    const order = ['company', 'location', 'department', 'interest'];
    return all
      .filter((s) => name(s))
      .map((s) => ({ id: s.id, kind: s.kind, refId: s.refId, name: name(s)!, approval: s.approval }))
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
  }

  private async members(tx: Tx, org: string, s: Space, userId?: string) {
    if (s.kind === 'interest') {
      // Answer 3319 (5): the people who joined, while they still work here.
      const joined = new Set((await tx.engSpaceMember.findMany({ where: { organizationId: org, spaceId: s.id, ...(userId ? { userId } : {}) }, select: { userId: true } })).map((m) => m.userId));
      return joined.size ? (await this.announcements.audience(tx, org, [], [], userId)).filter((p) => joined.has(p.userId)) : [];
    }
    return this.announcements.audience(tx, org, s.kind === 'location' ? [s.refId!] : [], s.kind === 'department' ? [s.refId!] : [], userId);
  }

  /** The spaces I am in today. */
  private async mySpaces(tx: Tx, org: string, me: string) {
    const all = await this.spaces(tx, org);
    const mine: Space[] = [];
    for (const s of all) if ((await this.members(tx, org, s, me)).length) mine.push(s);
    return { all, mine };
  }

  private async names(tx: Tx, org: string, ids: (string | null)[]) {
    const users = await tx.user.findMany({ where: { organizationId: org, id: { in: ids.filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true, email: true, status: true } });
    return new Map(users.map((u) => [u.id, { name: u.name ?? u.email, left: u.status === 'inactive' }]));
  }

  /** The spaces directory: every space, its members today, who posts, and whether I am in it. */
  directory(ctx: TenantContext, user: ScopeUser) {
    const me = this.me(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { all, mine } = await this.mySpaces(tx, c.organizationId, me);
      const out = [];
      for (const s of all) out.push({ id: s.id, name: s.name, kind: s.kind, members: (await this.members(tx, c.organizationId, s)).length, approval: s.approval, joined: mine.some((m) => m.id === s.id) });
      return out;
    });
  }

  /** Answer 3319 (5): whether groups are on, and the group requests I may see (mine; every one for a moderator). */
  groups(ctx: TenantContext, user: ScopeUser) {
    const me = this.me(user);
    return this.companyWide(user, 'engage.moderate').then((moderate) =>
      inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const rows = await tx.engSpace.findMany({ where: { organizationId: c.organizationId, kind: 'interest', state: { in: moderate ? ['requested'] : ['requested', 'declined'] }, ...(moderate ? {} : { requestedBy: me }) }, orderBy: { createdAt: 'desc' }, take: 100 });
        const who = await this.names(tx, c.organizationId, rows.map((r) => r.requestedBy));
        return {
          on: (await settingFor(tx, c, 'engage.interest_groups', ANY_ENTITY)) === 'on',
          canDecide: moderate,
          requests: rows.map((r) => ({ id: r.id, name: r.name, about: r.about, by: (r.requestedBy && who.get(r.requestedBy)?.name) || 'Former user', mine: r.requestedBy === me, at: r.createdAt.toISOString(), state: r.state as 'requested' | 'declined', declineReason: r.declineReason })),
        };
      }),
    );
  }

  private async groupsOn(tx: Tx, c: CompanyContext) {
    if ((await settingFor(tx, c, 'engage.interest_groups', ANY_ENTITY)) !== 'on') throw new ForbiddenException('Interest groups are switched off in your company.');
  }

  /** Answer 3319 (5): ask for an interest group; HR approves it. */
  requestGroup(ctx: TenantContext, user: ScopeUser, dto: { name: string; about?: string }) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.groupsOn(tx, c);
      const word = blockedWord(`${dto.name} ${dto.about ?? ''}`, (await this.settings(tx, c)).words);
      if (word) throw new BadRequestException(`The name or description has a word on the company’s blocked list (${word}).`);
      const clash = await tx.engSpace.findFirst({ where: { organizationId: c.organizationId, kind: 'interest', state: { in: ['active', 'requested'] }, name: { equals: dto.name.trim(), mode: 'insensitive' } } });
      if (clash) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_GROUP_EXISTS', message: clash.state === 'active' ? 'A group with this name exists already. Join it from Spaces.' : 'Someone has asked for a group with this name already.' });
      const s = await tx.engSpace.create({ data: { organizationId: c.organizationId, kind: 'interest', name: dto.name.trim(), about: dto.about?.trim() || null, state: 'requested', requestedBy: me } });
      await audit(tx, c, 'engage.group.requested', 'eng_space', s.id, { name: s.name });
      return { id: s.id, state: 'requested' };
    });
  }

  /** Answer 3319 (5): HR approves (the asker joins) or declines with a reason; the asker is told. */
  decideGroup(ctx: TenantContext, user: ScopeUser, id: string, dto: { decision: 'approve' | 'decline'; reason?: string }) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = await tx.engSpace.findFirst({ where: { organizationId: c.organizationId, id, kind: 'interest', state: 'requested' } });
      if (!s) throw new NotFoundException('No such group request.');
      const reason = dto.reason?.trim() || null;
      if (dto.decision === 'decline' && !reason) throw new BadRequestException('Give a reason, so the person knows why.');
      await tx.engSpace.update({ where: { id: s.id }, data: { state: dto.decision === 'approve' ? 'active' : 'declined', decidedBy: me, decidedAt: new Date(), declineReason: dto.decision === 'decline' ? reason : null } });
      if (dto.decision === 'approve' && s.requestedBy) await tx.engSpaceMember.createMany({ data: [{ organizationId: c.organizationId, spaceId: s.id, userId: s.requestedBy }], skipDuplicates: true });
      await audit(tx, c, `engage.group.${dto.decision === 'approve' ? 'approved' : 'declined'}`, 'eng_space', s.id, { name: s.name });
      return s;
    }).then(async (s) => {
      if (s.requestedBy) {
        const text = dto.decision === 'approve' ? `Your group “${s.name}” is approved. You're its first member.` : `Your group “${s.name}” was declined: ${dto.reason?.trim()}`;
        await this.notifications.notifySystem(ctx, [s.requestedBy], 'engage.group.decided', { entityType: 'eng_space', entityId: s.id, contextText: text.slice(0, 280), linkPath: '/yx/engage?tab=spaces' }, null).catch((e: Error) => this.logger.warn(`group ${s.id}: ${e.message}`));
      }
      return { state: dto.decision === 'approve' ? 'active' : 'declined' };
    });
  }

  /** Answer 3319 (5): join or leave an approved interest group (joining only while groups are on). */
  membership(ctx: TenantContext, user: ScopeUser, id: string, join: boolean) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = await tx.engSpace.findFirst({ where: { organizationId: c.organizationId, id, kind: 'interest', state: 'active' } });
      if (!s) throw new NotFoundException('No such group.');
      if (join) {
        await this.groupsOn(tx, c);
        if (!(await this.announcements.audience(tx, c.organizationId, [], [], me)).length) throw new ForbiddenException('Groups are for people who work here.');
        await tx.engSpaceMember.createMany({ data: [{ organizationId: c.organizationId, spaceId: s.id, userId: me }], skipDuplicates: true });
      } else await tx.engSpaceMember.deleteMany({ where: { spaceId: s.id, userId: me } });
      return { joined: join, members: await tx.engSpaceMember.count({ where: { spaceId: s.id } }) };
    });
  }

  /** My feed: updates in my spaces (published, plus my own held or waiting ones), newest first, with likes and comments. */
  async feed(ctx: TenantContext, user: ScopeUser, spaceId?: string) {
    const me = this.me(user);
    const can = { announce: await this.companyWide(user, 'engage.announce'), moderate: await this.companyWide(user, 'engage.moderate') };
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { mine } = await this.mySpaces(tx, org, me);
      const ids = mine.map((s) => s.id).filter((id) => !spaceId || id === spaceId);
      if (spaceId && !ids.length) throw new NotFoundException('No such space.');
      const posts = await tx.engPost.findMany({
        where: { organizationId: org, kind: { in: FEED_KINDS }, spaceId: { in: ids }, OR: [{ state: 'published' }, { authorUserId: me, state: { in: ['pending', 'held'] } }] },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { _count: { select: { reactions: true, comments: { where: { state: 'published' } } } }, reactions: { where: { userId: me }, select: { id: true } }, kudos: true, votes: { select: { userId: true, option: true } }, rsvps: { select: { userId: true, answer: true } } },
      });
      const who = await this.names(tx, org, [...posts.map((p) => p.authorUserId), ...posts.flatMap((p) => p.kudos?.receiverIds ?? [])]);
      return {
        // The composer warns before posting (the server holds the post anyway); what I may do here.
        blockedWords: (await this.settings(tx, c)).words,
        can,
        spaces: mine.map((s) => ({ id: s.id, name: s.name, kind: s.kind, approval: s.approval })),
        posts: posts.map((p) => ({
          id: p.id,
          kind: (p.kind === 'poll' ? 'poll' : p.kind === 'event' ? 'event' : 'update') as 'update' | 'poll' | 'event',
          spaceId: p.spaceId,
          space: mine.find((s) => s.id === p.spaceId)?.name ?? '',
          body: p.body,
          author: who.get(p.authorUserId!)?.name ?? 'Former user',
          authorLeft: who.get(p.authorUserId!)?.left ?? false,
          mine: p.authorUserId === me,
          at: p.createdAt.toISOString(),
          state: p.state as 'published' | 'pending' | 'held',
          likes: p._count.reactions,
          liked: p.reactions.length > 0,
          comments: p._count.comments,
          // Batch G2 item 73: a kudos names the people thanked, the value and the badge.
          kudos: p.kudos ? { to: p.kudos.receiverIds.map((u) => who.get(u)?.name ?? 'Former user'), value: p.kudos.value, badge: p.kudos.badge } : null,
          // Item 75: the counts show to me only once I voted, or after the poll closed.
          poll: p.pollOptions ? this.pollView(p.pollOptions as string[], p.pollClosesOn!, p.votes, me) : null,
          // Answer 3319 (1): an event, with the counts and my answer.
          event: p.eventStartsAt ? this.eventView(p, p.rsvps, me) : null,
        })),
      };
    });
  }

  /** Posts an update to one of my spaces: published, waiting for approval, or held for a blocked word. */
  post(ctx: TenantContext, user: ScopeUser, dto: PostDto) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const { mine } = await this.mySpaces(tx, org, me);
      const space = mine.find((s) => s.id === dto.spaceId);
      if (!space) throw new NotFoundException('You can post only in your own spaces.');
      const s = await this.settings(tx, c);
      // Item 75: a poll has 2 to 5 different options and closes today or later (within 90 days).
      if (dto.options) {
        const opts = dto.options.map((o) => o.trim());
        if (opts.some((o) => !o) || new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) throw new BadRequestException('Give 2 to 5 different options.');
        if (!dto.closesOn) throw new BadRequestException('Choose the day the poll closes.');
        if (dto.closesOn < todayIst() || dto.closesOn > new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10)) throw new BadRequestException('The poll closes from today and within 90 days.');
      } else if (dto.closesOn) throw new BadRequestException('A closing day is only for a poll.');
      if (dto.event) this.checkEvent(dto.event, Boolean(dto.options));
      const word = blockedWord([dto.body, ...(dto.options ?? []), dto.event?.venue ?? ''].join(' '), s.words);
      const direct = space.kind === 'company' ? await this.companyWide(user, 'engage.announce') : !space.approval;
      const state = word ? 'held' : direct ? 'published' : 'pending';
      const ev = dto.event;
      const p = await tx.engPost.create({
        data: {
          organizationId: org,
          kind: dto.options ? 'poll' : ev ? 'event' : 'update',
          spaceId: space.id,
          authorUserId: me,
          body: dto.body,
          state,
          heldReason: word ? `Blocked word "${word}"` : state === 'pending' ? 'Needs approval' : null,
          ...(dto.options ? { pollOptions: dto.options.map((o) => o.trim()), pollClosesOn: new Date(`${dto.closesOn}T00:00:00Z`) } : {}),
          ...(ev ? { eventStartsAt: new Date(ev.startsAt), eventEndsAt: ev.endsAt ? new Date(ev.endsAt) : null, eventVenue: ev.venue || null, eventSeats: ev.seats ?? null, eventReplyBy: ev.replyBy ? new Date(`${ev.replyBy}T00:00:00Z`) : null } : {}),
        },
      });
      await audit(tx, c, 'engage.post.created', 'eng_post', p.id, { spaceId: space.id, state });
      return { id: p.id, state };
    });
  }

  /** A post I may read: in one of my spaces and published. */
  private async readable(tx: Tx, org: string, me: string, id: string) {
    const p = await tx.engPost.findFirst({ where: { organizationId: org, id, kind: { in: FEED_KINDS }, state: 'published' } });
    if (!p) throw new NotFoundException('No such post.');
    const space = (await this.spaces(tx, org)).find((s) => s.id === p.spaceId);
    if (!space || !(await this.members(tx, org, space, me)).length) throw new NotFoundException('No such post.');
    return p;
  }

  private pollView(options: string[], closesOn: Date, votes: { userId: string; option: number }[], me: string) {
    const mine = votes.find((v) => v.userId === me)?.option ?? null;
    const closed = closesOn.toISOString().slice(0, 10) < todayIst();
    return { options, closesOn: closesOn.toISOString().slice(0, 10), closed, myVote: mine, votes: mine !== null || closed ? options.map((_, i) => votes.filter((v) => v.option === i).length) : null };
  }

  /** Item 75: I vote once on an open poll I can read; then I see the counts. */
  vote(ctx: TenantContext, user: ScopeUser, id: string, option: number) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const p = await this.readable(tx, c.organizationId, me, id);
      if (!p.pollOptions) throw new BadRequestException('This post is not a poll.');
      const options = p.pollOptions as string[];
      if (option >= options.length) throw new BadRequestException('Choose one of the poll’s options.');
      if (p.pollClosesOn!.toISOString().slice(0, 10) < todayIst()) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_POLL_CLOSED', message: 'This poll has closed.' });
      const made = await tx.engPollVote.createMany({ data: [{ organizationId: c.organizationId, postId: p.id, userId: me, option }], skipDuplicates: true });
      if (!made.count) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_ALREADY_VOTED', message: 'You have voted on this poll already.' });
      const votes = await tx.engPollVote.findMany({ where: { postId: p.id }, select: { userId: true, option: true } });
      return this.pollView(options, p.pollClosesOn!, votes, me);
    });
  }

  /** Answer 3319 (1): starts in the future (within a year), ends after it starts (within 7 days), replies close by the day it starts. */
  private checkEvent(ev: { startsAt: string; endsAt?: string; replyBy?: string }, poll: boolean) {
    if (poll) throw new BadRequestException('A post is a poll or an event, not both.');
    const start = new Date(ev.startsAt);
    if (!/T\d{2}:\d{2}/.test(ev.startsAt) || start.getTime() <= Date.now() || start.getTime() > Date.now() + 365 * 86_400_000) throw new BadRequestException('An event starts at a time from now and within a year.');
    if (ev.endsAt && (new Date(ev.endsAt).getTime() <= start.getTime() || new Date(ev.endsAt).getTime() > start.getTime() + 7 * 86_400_000)) throw new BadRequestException('An event ends after it starts, within 7 days.');
    if (ev.replyBy && (ev.replyBy < todayIst() || ev.replyBy > istDay(start))) throw new BadRequestException('Replies close from today and by the day the event starts.');
  }

  private eventView(p: { eventStartsAt: Date | null; eventEndsAt: Date | null; eventVenue: string | null; eventSeats: number | null; eventReplyBy: Date | null }, rsvps: { userId: string; answer: string }[], me: string) {
    const count = (a: string) => rsvps.filter((r) => r.answer === a).length;
    const going = count('going');
    const replyBy = p.eventReplyBy ? p.eventReplyBy.toISOString().slice(0, 10) : null;
    return {
      startsAt: p.eventStartsAt!.toISOString(),
      endsAt: p.eventEndsAt?.toISOString() ?? null,
      venue: p.eventVenue,
      seats: p.eventSeats,
      replyBy,
      going,
      maybe: count('maybe'),
      notGoing: count('not_going'),
      mine: (rsvps.find((r) => r.userId === me)?.answer ?? null) as 'going' | 'maybe' | 'not_going' | null,
      full: p.eventSeats != null && going >= p.eventSeats,
      closed: p.eventStartsAt!.getTime() <= Date.now() || (replyBy != null && replyBy < todayIst()),
    };
  }

  /** Answer 3319 (1): my answer to an event I can read, while replies are open; Going only while a seat is free. */
  rsvp(ctx: TenantContext, user: ScopeUser, id: string, answer: 'going' | 'maybe' | 'not_going') {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const p = await this.readable(tx, c.organizationId, me, id);
      if (p.kind !== 'event') throw new BadRequestException('This post is not an event.');
      // One answer at a time per event, so two people can't take the last seat together.
      await tx.$queryRaw`SELECT id FROM eng_posts WHERE id = ${p.id}::uuid FOR UPDATE`;
      const rsvps = await tx.engEventRsvp.findMany({ where: { postId: p.id }, select: { userId: true, answer: true } });
      const view = this.eventView(p, rsvps, me);
      if (view.closed) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_EVENT_CLOSED', message: 'Replies to this event have closed.' });
      if (answer === 'going' && view.mine !== 'going' && view.full) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_EVENT_FULL', message: `All ${p.eventSeats} seats are taken. Answer Maybe to hear if one frees up.` });
      await tx.engEventRsvp.upsert({ where: { postId_userId: { postId: p.id, userId: me } }, create: { organizationId: c.organizationId, postId: p.id, userId: me, answer }, update: { answer, answeredAt: new Date() } });
      return this.eventView(p, await tx.engEventRsvp.findMany({ where: { postId: p.id }, select: { userId: true, answer: true } }), me);
    });
  }

  /** Answer 3319 (1): the day before an event, people who answered Going or Maybe are reminded once (in-app). */
  async remindEvents(now = new Date()): Promise<number> {
    const tomorrow = istDay(new Date(now.getTime() + 86_400_000));
    const from = new Date(`${tomorrow}T00:00:00+05:30`);
    const posts = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.engPost.findMany({ where: { kind: 'event', state: 'published', eventRemindedAt: null, eventStartsAt: { gte: from, lt: new Date(from.getTime() + 86_400_000) } }, include: { rsvps: { where: { answer: { in: ['going', 'maybe'] } }, select: { userId: true } } }, take: 500 }),
    );
    let n = 0;
    for (const p of posts) {
      const claimed = await this.tenantPrisma.forTenant({ organizationId: p.organizationId, isSuperAdmin: false }, (tx) => tx.engPost.updateMany({ where: { id: p.id, eventRemindedAt: null }, data: { eventRemindedAt: now } }));
      if (!claimed.count || !p.rsvps.length) continue;
      n++;
      const when = p.eventStartsAt!.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      const text = `Tomorrow: ${p.body.slice(0, 80)}${p.body.length > 80 ? '…' : ''} (${when})`;
      await this.notifications
        .notifySystem({ organizationId: p.organizationId, isSuperAdmin: false } as TenantContext, p.rsvps.map((r) => r.userId), 'engage.event.reminder', { entityType: 'eng_post', entityId: p.id, contextText: text, linkPath: `/yx/engage?post=${p.id}` }, null)
        .catch((e: Error) => this.logger.warn(`event reminder ${p.id}: ${e.message}`));
    }
    return n;
  }

  /** Like or unlike. */
  like(ctx: TenantContext, user: ScopeUser, id: string) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const p = await this.readable(tx, c.organizationId, me, id);
      const had = await tx.engReaction.deleteMany({ where: { postId: p.id, userId: me } });
      if (!had.count) await tx.engReaction.create({ data: { organizationId: c.organizationId, postId: p.id, userId: me } });
      return { liked: !had.count, likes: await tx.engReaction.count({ where: { postId: p.id } }) };
    });
  }

  comments(ctx: TenantContext, user: ScopeUser, id: string) {
    const me = this.me(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const p = await this.readable(tx, c.organizationId, me, id);
      const rows = await tx.engComment.findMany({ where: { postId: p.id, OR: [{ state: 'published' }, { authorUserId: me, state: 'held' }] }, orderBy: { createdAt: 'asc' }, take: 200 });
      const who = await this.names(tx, c.organizationId, rows.map((r) => r.authorUserId));
      return rows.map((r) => ({ id: r.id, author: who.get(r.authorUserId)?.name ?? 'Former user', mine: r.authorUserId === me, body: r.body, at: r.createdAt.toISOString(), held: r.state === 'held' }));
    });
  }

  comment(ctx: TenantContext, user: ScopeUser, id: string, dto: CommentDto) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const p = await this.readable(tx, c.organizationId, me, id);
      const word = blockedWord(dto.body, (await this.settings(tx, c)).words);
      const r = await tx.engComment.create({ data: { organizationId: c.organizationId, postId: p.id, authorUserId: me, body: dto.body, state: word ? 'held' : 'published', heldReason: word ? `Blocked word "${word}"` : null } });
      await audit(tx, c, 'engage.comment.created', 'eng_comment', r.id, { postId: p.id, held: Boolean(word) });
      return { id: r.id, held: Boolean(word) };
    });
  }

  /** I report a post or comment (once); the company's number of reports hides it until a moderator reviews it. */
  report(ctx: TenantContext, user: ScopeUser, target: 'post' | 'comment', id: string) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const item = target === 'post' ? await this.readable(tx, org, me, id) : await tx.engComment.findFirst({ where: { organizationId: org, id, state: 'published' } });
      if (!item) throw new NotFoundException('Not found.');
      if (target === 'comment') await this.readable(tx, org, me, (item as { postId: string }).postId);
      if (item.authorUserId === me) throw new BadRequestException('You can’t report your own.');
      const made = await tx.engReport.createMany({ data: [{ organizationId: org, target, targetId: id, reporterUserId: me }], skipDuplicates: true });
      if (!made.count) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_ALREADY_REPORTED', message: 'You already reported this.' });
      const { hideAfter } = await this.settings(tx, c);
      const n = await tx.engReport.count({ where: { target, targetId: id } });
      const hide = n >= hideAfter;
      if (target === 'post') await tx.engPost.update({ where: { id }, data: { reports: n, ...(hide ? { state: 'hidden', heldReason: `${n} reports` } : {}) } });
      else await tx.engComment.update({ where: { id }, data: { reports: n, ...(hide ? { state: 'hidden', heldReason: `${n} reports` } : {}) } });
      await audit(tx, c, `engage.${target}.reported`, target === 'post' ? 'eng_post' : 'eng_comment', id, { reports: n, hidden: hide });
      return { reported: true, hidden: hide };
    });
  }

  // ------------------------------------------------------------------------------------------ moderation

  /** The queue: posts and comments held, hidden or waiting for approval, with the author's earlier moderation actions. */
  queue(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const spaces = await this.spaces(tx, org);
      const posts = await tx.engPost.findMany({ where: { organizationId: org, kind: { in: FEED_KINDS }, state: { in: ['pending', 'held', 'hidden'] } }, orderBy: { createdAt: 'asc' }, take: 200 });
      const comments = await tx.engComment.findMany({ where: { organizationId: org, state: { in: ['held', 'hidden'] } }, orderBy: { createdAt: 'asc' }, take: 200, include: { post: { select: { spaceId: true } } } });
      const authors = [...posts.map((p) => p.authorUserId), ...comments.map((x) => x.authorUserId)];
      const who = await this.names(tx, org, authors);
      const prior = await tx.engModAction.groupBy({ by: ['authorUserId'], where: { organizationId: org, authorUserId: { in: authors.filter((x): x is string => Boolean(x)) }, action: { in: ['hide', 'delete', 'warn'] } }, _count: true });
      const priorOf = (u: string | null) => prior.find((p) => p.authorUserId === u)?._count ?? 0;
      const space = (id: string | null) => spaces.find((s) => s.id === id)?.name ?? '';
      return [
        ...posts.map((p) => ({ id: p.id, kind: 'post' as const, author: who.get(p.authorUserId!)?.name ?? 'Former user', space: space(p.spaceId), text: p.body, reason: p.heldReason ?? '', reports: p.reports, state: p.state as 'pending' | 'held' | 'hidden', at: p.createdAt.toISOString(), priorActions: priorOf(p.authorUserId) })),
        ...comments.map((x) => ({ id: x.id, kind: 'comment' as const, author: who.get(x.authorUserId)?.name ?? 'Former user', space: space(x.post.spaceId), text: x.body, reason: x.heldReason ?? '', reports: x.reports, state: x.state as 'held' | 'hidden', at: x.createdAt.toISOString(), priorActions: priorOf(x.authorUserId) })),
      ];
    });
  }

  /** A moderator acts: approve or restore publishes; hide keeps it out; delete removes it for good; warn tells the author. */
  async moderate(ctx: TenantContext, target: 'post' | 'comment', id: string, dto: ModerateDto) {
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const item = target === 'post' ? await tx.engPost.findFirst({ where: { organizationId: org, id, kind: { in: FEED_KINDS }, state: { in: ['pending', 'held', 'hidden', 'published'] } } }) : await tx.engComment.findFirst({ where: { organizationId: org, id, state: { in: ['held', 'hidden', 'published'] } } });
      if (!item) throw new NotFoundException('Not found.');
      if (dto.action === 'warn' && !dto.note?.trim()) throw new BadRequestException('Write the note to the author.');
      if (dto.action === 'approve' && item.state !== 'pending') throw new ConflictException({ statusCode: 409, code: 'ENGAGE_NOT_WAITING', message: 'Only a post waiting for approval can be approved.' });
      if (dto.action === 'restore' && !['held', 'hidden'].includes(item.state)) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_NOT_HELD', message: 'Only a held or hidden item can be restored.' });
      const state = dto.action === 'approve' || dto.action === 'restore' ? 'published' : dto.action === 'hide' ? 'hidden' : dto.action === 'delete' ? 'deleted' : item.state;
      const data = { state, heldReason: state === 'published' ? null : item.heldReason, ...(dto.action === 'delete' ? { body: target === 'post' ? '(deleted)' : '(deleted)' } : {}) };
      if (target === 'post') await tx.engPost.update({ where: { id }, data });
      else await tx.engComment.update({ where: { id }, data });
      if (dto.action === 'restore') await tx.engReport.deleteMany({ where: { target, targetId: id } });
      await tx.engModAction.create({ data: { organizationId: org, target, targetId: id, authorUserId: item.authorUserId, action: dto.action, note: dto.note || null, byUserId: c.userId! } });
      // The audit row never carries the post's words; the author and the action do.
      await audit(tx, c, `engage.${target}.${dto.action}`, target === 'post' ? 'eng_post' : 'eng_comment', id, { author: item.authorUserId, noted: Boolean(dto.note) });
      return { authorUserId: item.authorUserId, state };
    });
    if (out.authorUserId && ['approve', 'hide', 'delete', 'warn'].includes(dto.action)) {
      const words = { approve: 'Your post was approved and is in the feed.', hide: `Your ${target} was hidden by a moderator.`, delete: `Your ${target} was removed by a moderator.`, warn: `A moderator wrote to you about your ${target}: ${dto.note}` }[dto.action as 'approve' | 'hide' | 'delete' | 'warn'];
      await this.notifications
        .notifySystem(ctx, [out.authorUserId], 'engage.moderation.outcome', { entityType: target === 'post' ? 'eng_post' : 'eng_comment', entityId: id, contextText: words, linkPath: '/yx/engage' }, null)
        .catch((e: Error) => this.logger.warn(`moderation notice: ${e.message}`));
    }
    return { state: out.state };
  }

  /**
   * Answer 2666: a moderator routes a repeat author to HR (holders of case.disciplinary.raise for the whole company): HR
   * is told the author and how many earlier moderation actions there are, never the post's words. Once per item.
   */
  async routeToHr(ctx: TenantContext, target: 'post' | 'comment', id: string) {
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const item = target === 'post' ? await tx.engPost.findFirst({ where: { organizationId: org, id, kind: { in: FEED_KINDS } } }) : await tx.engComment.findFirst({ where: { organizationId: org, id } });
      if (!item || !item.authorUserId) throw new NotFoundException('Not found.');
      if (await tx.engModAction.findFirst({ where: { organizationId: org, target, targetId: id, action: 'route_hr' }, select: { id: true } })) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_ROUTED', message: 'This was sent to HR already.' });
      const prior = await tx.engModAction.count({ where: { organizationId: org, authorUserId: item.authorUserId, action: { in: ['hide', 'delete', 'warn'] } } });
      const hr = (await companyKeyHolders(tx, org, 'case.disciplinary.raise', todayIst())).filter((u) => u !== item.authorUserId && u !== c.userId);
      if (!hr.length) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_NO_HR', message: 'Nobody in HR can take this (the key to raise a disciplinary case). Ask your System Admin.' });
      const author = (await this.names(tx, org, [item.authorUserId])).get(item.authorUserId)?.name ?? 'An employee';
      await tx.engModAction.create({ data: { organizationId: org, target, targetId: id, authorUserId: item.authorUserId, action: 'route_hr', byUserId: c.userId! } });
      await audit(tx, c, `engage.${target}.route_hr`, target === 'post' ? 'eng_post' : 'eng_comment', id, { author: item.authorUserId, prior, hr: hr.length });
      return { hr, text: `A feed moderator asks HR to look at ${author}: ${prior} earlier moderation ${prior === 1 ? 'action' : 'actions'} on their posts or comments.` };
    });
    await this.notifications
      .notifySystem(ctx, out.hr, 'engage.moderation.routed', { entityType: target === 'post' ? 'eng_post' : 'eng_comment', entityId: id, contextText: out.text, linkPath: '/yx/home' }, { subject: 'A feed moderator asks HR to look at someone', html: '<p>A feed moderator asks HR to look at someone. Open YukthiX to see who.</p>' })
      .catch((e: Error) => this.logger.warn(`route to HR notice: ${e.message}`));
    return { routed: out.hr.length };
  }

  /** M09 Q2: a moderator switches a space to approval (or back). The company space always needs approval for non-announcers. */
  setApproval(ctx: TenantContext, id: string, approval: boolean) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = (await this.spaces(tx, c.organizationId)).find((x) => x.id === id);
      if (!s) throw new NotFoundException('No such space.');
      if (s.kind === 'company') throw new BadRequestException('On the company space only announcers post without approval.');
      await tx.engSpace.update({ where: { id }, data: { approval } });
      await audit(tx, c, 'engage.space.approval', 'eng_space', id, { approval });
      return { approval };
    });
  }
}
