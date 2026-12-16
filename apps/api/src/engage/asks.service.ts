import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { todayIst } from '../org-structure/org-validation';
import { ScopeUser } from '../access/scope';
import { NotificationsService } from '../notifications/notifications.service';
import { blockedWord } from './engage-rules';
import { FeedService } from './feed.service';

const ANY_ENTITY = { legalEntityId: '00000000-0000-0000-0000-000000000000' };
type Kind = 'idea' | 'question';
const STATUSES: Record<Kind, string[]> = { idea: ['new', 'under_review', 'planned', 'done', 'not_now'], question: ['new', 'answered', 'not_now'] };
const STATUS_WORD: Record<string, string> = { new: 'New', under_review: 'Under review', planned: 'Planned', done: 'Done', not_now: 'Not now', answered: 'Answered' };

/**
 * Answer 3319 (3) and (4): the ideas box and ask-leadership Q&A sessions. Every signed-in person in the company reads,
 * posts and upvotes; HR (engage.moderate, company-wide) sets the status with a reply and publishes or hides held asks;
 * engage.announce plans sessions. An anonymous ask (company setting, off) keeps no author at all.
 */
@Injectable()
export class AsksService {
  private readonly logger = new Logger(AsksService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
    private readonly feed: FeedService,
  ) {}

  private me(user: ScopeUser, acting = false) {
    return this.feed.meOf(user, acting);
  }

  private async words(tx: Tx, c: CompanyContext) {
    return (await settingFor(tx, c, 'engage.blocked_words', ANY_ENTITY)).split('\n').map((w) => w.trim()).filter(Boolean);
  }

  private async names(tx: Tx, org: string, ids: (string | null)[]) {
    const users = await tx.user.findMany({ where: { organizationId: org, id: { in: ids.filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true, email: true } });
    return new Map(users.map((u) => [u.id, u.name ?? u.email]));
  }

  /** The asks I may see: published ones, plus (for HR) held and hidden ones; my own held ones show to me. */
  private async list(tx: Tx, c: CompanyContext, me: string, manage: boolean, kind: Kind, sessionId: string | null) {
    const org = c.organizationId;
    const rows = await tx.engAsk.findMany({
      where: { organizationId: org, kind, sessionId, ...(manage ? {} : { OR: [{ state: 'published' }, { authorUserId: me, state: 'held' }] }) },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { _count: { select: { votes: true } }, votes: { where: { userId: me }, select: { id: true } } },
    });
    const who = await this.names(tx, org, [...rows.map((r) => r.authorUserId), ...rows.map((r) => r.repliedBy)]);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      author: r.authorUserId ? (who.get(r.authorUserId) ?? 'Former user') : null,
      mine: r.authorUserId === me,
      at: r.createdAt.toISOString(),
      votes: r._count.votes,
      voted: r.votes.length > 0,
      status: r.status,
      reply: r.reply ? { text: r.reply, by: (r.repliedBy && who.get(r.repliedBy)) || 'HR', at: r.repliedAt!.toISOString() } : null,
      state: r.state,
    }));
  }

  ideas(ctx: TenantContext, user: ScopeUser) {
    const me = this.me(user);
    return this.withCan(user, (manage) =>
      inCompany(this.tenantPrisma, ctx, async (tx, c) => ({
        canAnonymous: (await settingFor(tx, c, 'engage.ideas_anonymous', ANY_ENTITY)) === 'on',
        canManage: manage,
        blockedWords: await this.words(tx, c),
        ideas: await this.list(tx, c, me, manage, 'idea', null),
      })),
    );
  }

  private async withCan<T>(user: ScopeUser, fn: (manage: boolean, plan: boolean) => Promise<T>) {
    return fn(await this.feed.companyWide(user, 'engage.moderate'), await this.feed.companyWide(user, 'engage.announce'));
  }

  /** Post an idea, or a question in an open session; a blocked word holds it for a moderator. */
  ask(ctx: TenantContext, user: ScopeUser, kind: Kind, dto: { title?: string; body: string; anonymous?: boolean }, sessionId: string | null = null) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (kind === 'question') {
        const s = await tx.engQaSession.findFirst({ where: { organizationId: org, id: sessionId! } });
        if (!s) throw new NotFoundException('No such session.');
        const today = todayIst();
        if (s.opensOn.toISOString().slice(0, 10) > today || s.closesOn.toISOString().slice(0, 10) < today) throw new ConflictException({ statusCode: 409, code: 'ENGAGE_QA_CLOSED', message: 'This session is not open for questions.' });
      }
      if (kind === 'idea' && (!dto.title || dto.title.trim().length < 3)) throw new BadRequestException('Give the idea a short title.');
      if (kind === 'question' && dto.title) throw new BadRequestException('A question has no title.');
      const setting = kind === 'idea' ? 'engage.ideas_anonymous' : 'engage.questions_anonymous';
      if (dto.anonymous && (await settingFor(tx, c, setting, ANY_ENTITY)) !== 'on') throw new BadRequestException('Your company doesn’t allow anonymous posts here.');
      const word = blockedWord(`${dto.title ?? ''} ${dto.body}`, await this.words(tx, c));
      const a = await tx.engAsk.create({
        data: { organizationId: org, kind, sessionId, authorUserId: dto.anonymous ? null : me, title: kind === 'idea' ? dto.title!.trim() : null, body: dto.body, state: word ? 'held' : 'published', heldReason: word ? `Blocked word "${word}"` : null },
      });
      // The audit row names no one for an anonymous ask.
      await audit(tx, { ...c, userId: dto.anonymous ? null : c.userId }, kind === 'idea' ? 'engage.idea.posted' : 'engage.question.asked', 'eng_ask', a.id, { anonymous: Boolean(dto.anonymous), state: a.state, sessionId });
      return { id: a.id, state: a.state as 'published' | 'held' };
    });
  }

  /** Upvote, or take the upvote back, on a published ask I can see. */
  vote(ctx: TenantContext, user: ScopeUser, id: string) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const a = await tx.engAsk.findFirst({ where: { organizationId: c.organizationId, id, state: 'published' } });
      if (!a) throw new NotFoundException('Nothing to upvote here.');
      const had = await tx.engAskVote.deleteMany({ where: { askId: a.id, userId: me } });
      if (!had.count) await tx.engAskVote.create({ data: { organizationId: c.organizationId, askId: a.id, userId: me } });
      return { voted: !had.count, votes: await tx.engAskVote.count({ where: { askId: a.id } }) };
    });
  }

  /** HR: the status and the reply; the author (when known) is told. A status other than New needs a reply. */
  respond(ctx: TenantContext, user: ScopeUser, id: string, dto: { status: string; reply?: string }) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const a = await tx.engAsk.findFirst({ where: { organizationId: c.organizationId, id, state: 'published' } });
      if (!a) throw new NotFoundException('No such idea or question.');
      if (!STATUSES[a.kind as Kind].includes(dto.status)) throw new BadRequestException(`Choose one of: ${STATUSES[a.kind as Kind].map((s) => STATUS_WORD[s]).join(', ')}.`);
      const reply = dto.reply?.trim() || null;
      if (dto.status !== 'new' && !reply) throw new BadRequestException('Write a reply so people know why.');
      await tx.engAsk.update({ where: { id: a.id }, data: { status: dto.status, reply, repliedBy: reply ? me : null, repliedAt: reply ? new Date() : null } });
      await audit(tx, c, 'engage.ask.responded', 'eng_ask', a.id, { kind: a.kind, from: a.status, to: dto.status });
      return { a, status: dto.status };
    }).then(async ({ a, status }) => {
      if (a.authorUserId && a.authorUserId !== me) {
        const what = a.kind === 'idea' ? `Your idea “${a.title}”` : 'Your question';
        const link = a.kind === 'idea' ? '/yx/engage/ideas' : `/yx/engage/ask/${a.sessionId}`;
        await this.notifications
          .notifySystem(ctx, [a.authorUserId], 'engage.ask.replied', { entityType: 'eng_ask', entityId: a.id, contextText: `${what}: ${STATUS_WORD[status]}`, linkPath: link }, null)
          .catch((e: Error) => this.logger.warn(`ask reply ${a.id}: ${e.message}`));
      }
      return { status };
    });
  }

  /** A moderator publishes a held or hidden ask, or hides a held one. */
  moderate(ctx: TenantContext, user: ScopeUser, id: string, action: 'publish' | 'hide') {
    this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const a = await tx.engAsk.findFirst({ where: { organizationId: c.organizationId, id, state: { in: ['held', 'hidden'] } } });
      if (!a) throw new NotFoundException('Nothing to review here.');
      if (action === 'hide' && a.state === 'hidden') throw new ConflictException('It is hidden already.');
      await tx.engAsk.update({ where: { id: a.id }, data: { state: action === 'publish' ? 'published' : 'hidden', heldReason: action === 'publish' ? null : a.heldReason } });
      await audit(tx, c, `engage.ask.${action === 'publish' ? 'published' : 'hidden'}`, 'eng_ask', a.id, { kind: a.kind });
      return { state: action === 'publish' ? 'published' : 'hidden' };
    });
  }

  /** Sessions, newest first, with whether each is open today and how many questions it has. */
  sessions(ctx: TenantContext, user: ScopeUser) {
    this.me(user);
    return this.withCan(user, (_manage, plan) =>
      inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const today = todayIst();
        const rows = await tx.engQaSession.findMany({ where: { organizationId: c.organizationId }, orderBy: { opensOn: 'desc' }, take: 100, include: { _count: { select: { asks: { where: { state: 'published' } } } } } });
        return { canPlan: plan, sessions: rows.map((s) => this.sessionView(s, s._count.asks, today)) };
      }),
    );
  }

  private sessionView(s: { id: string; title: string; about: string | null; opensOn: Date; closesOn: Date }, questions: number, today: string) {
    const opensOn = s.opensOn.toISOString().slice(0, 10);
    const closesOn = s.closesOn.toISOString().slice(0, 10);
    return { id: s.id, title: s.title, about: s.about, opensOn, closesOn, open: opensOn <= today && today <= closesOn, questions };
  }

  /** engage.announce: plans a session, from today and up to 90 days long. */
  createSession(ctx: TenantContext, user: ScopeUser, dto: { title: string; about?: string; opensOn: string; closesOn: string }) {
    const me = this.me(user, true);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const today = todayIst();
      if (dto.opensOn < today) throw new BadRequestException('Questions open from today.');
      if (dto.closesOn < dto.opensOn) throw new BadRequestException('Questions close on or after the day they open.');
      if (new Date(`${dto.closesOn}T00:00:00Z`).getTime() - new Date(`${dto.opensOn}T00:00:00Z`).getTime() > 90 * 86_400_000) throw new BadRequestException('A session runs for at most 90 days.');
      const s = await tx.engQaSession.create({ data: { organizationId: c.organizationId, title: dto.title.trim(), about: dto.about?.trim() || null, opensOn: new Date(`${dto.opensOn}T00:00:00Z`), closesOn: new Date(`${dto.closesOn}T00:00:00Z`), createdBy: me } });
      await audit(tx, c, 'engage.qa.planned', 'eng_qa_session', s.id, { opensOn: dto.opensOn, closesOn: dto.closesOn });
      return { id: s.id };
    });
  }

  /** One session and its questions. */
  session(ctx: TenantContext, user: ScopeUser, id: string) {
    const me = this.me(user);
    return this.withCan(user, (manage) =>
      inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const s = await tx.engQaSession.findFirst({ where: { organizationId: c.organizationId, id } });
        if (!s) throw new NotFoundException('No such session.');
        const questions = await this.list(tx, c, me, manage, 'question', s.id);
        return {
          session: this.sessionView(s, questions.filter((q) => q.state === 'published').length, todayIst()),
          canAnonymous: (await settingFor(tx, c, 'engage.questions_anonymous', ANY_ENTITY)) === 'on',
          canManage: manage,
          blockedWords: await this.words(tx, c),
          questions,
        };
      }),
    );
  }
}
