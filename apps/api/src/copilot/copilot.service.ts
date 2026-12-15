import { BadRequestException, ConflictException, ForbiddenException, GoneException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { payViewer } from '../payroll/pay-access';
import { AiInvocationService } from '../ai/ai-invocation.service';
import { audit, inCompany, type CompanyContext, type Tx } from '../org-structure/org-structure.service';
import { companySetting } from '../time/time-core';
import { moduleOfPath, modulesOff } from '../org-structure/modules';
import { todayIst } from '../org-structure/org-validation';
import { PLATFORM } from '../platform/platform.service';
import { LeaveService } from '../time/leave.service';
import { AttendanceService } from '../time/attendance.service';
import { ApprovalsEngine } from '../workflow/approvals-engine.service';
import { PoliciesService } from '../policies/policies.service';
import { ExpenseClaimsService } from '../expenses/claims.service';
import { RequesterService } from '../service-desk/requester.service';
import { MessagingService, type ChatAsk } from '../service-desk/messaging.service';
import { AssistantService } from '../help/assistant/assistant.service';
import { keyedHash } from '../common/keyed-hash';
import { tenantWide, type ScopeUser } from '../access/scope';
import { ACTION_TOOLS, type ActionTool, type ActServices, type Actor, type Preview } from './copilot-actions';
import { ASSISTANT_NAME, HOW_TO, LIMITS, argsHash, buildPrompt, checkArgs, parseStep, resultText, stepTool } from './copilot-core';
import { READ_TOOLS, type HelpReply, type ReadTool, type ToolServices } from './copilot-tools';
import { PROVIDERS_DEFAULT, PROVIDERS_KEY, parseAllowedRoles, parseProviders, providerHost } from './copilot-settings';
import { CARD_INTRO, CHANNEL_WORDS, CHAT_REPLY, chatSafe, isChat, toolsFor, type Channel, type ChatChannel } from './copilot-channels';

/** The signed-in person (their own session: refused while acting for someone else or in a support session). */
export type Me = CompanyContext & { userId: string };

type Outcome = 'answered' | 'limit' | 'refused' | 'error';
type ToolCall = { name: string; argsHash: string; rows: number; refused?: string; help?: HelpReply };
/** `step`: its place in a plan (part 4), when the answer prepared a plan. */
type Proposed = { tool: ActionTool['name']; payload: Record<string, unknown>; preview: Preview; step?: number };

/** Why the copilot is not available to this company, in words; null when it is. */
type Availability = { on: true; provider: { host: string; region: string } } | { on: false; reason: string };

const NO_CREDITS = 402;
// shortcut: turns running at once are counted per API process; a shared counter (Redis) when the API runs on several.
const running = new Map<string, number>();

/**
 * Copilot part 1 (copilot-design.md section 11 part 1; answers 3090-3096, 3099, 3104, 3105). The person asks about their
 * own leave, attendance, requests and the company's policies; the model looks things up only through the read tools
 * (the same service methods as the app, with the person's own context) and answers in plain text. It never acts. Every
 * model call goes through the company's AI and credits (ai.run, source 'copilot'); turns are limited per hour and per
 * day; audit rows carry who, the tools and the credits, never the words.
 *
 * Part 2 (PLT-47 web, PLT-48): the action tools prepare signed, single-use proposals that expire in 15 minutes; only the
 * person's own Confirm runs them, through the app's own service methods, as the person.
 */
@Injectable()
export class CopilotService implements ChatAsk {
  private readonly logger = new Logger(CopilotService.name);
  private readonly services: ToolServices;
  private readonly acts: ActServices;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly ai: AiInvocationService,
    leave: LeaveService,
    attendance: AttendanceService,
    engine: ApprovalsEngine,
    policies: PoliciesService,
    claims: ExpenseClaimsService,
    requesters: RequesterService,
    private readonly help: AssistantService,
    messaging: MessagingService,
  ) {
    this.services = { leave, attendance, engine, policies, help };
    this.acts = { leave, attendance, claims, requesters, engine };
    // Answer 3220: chat messages from a linked person come here first.
    messaging.chatAsk = this;
  }

  /** Answer 3220: Ask YukthiX answers in chat for this company now (on, with a working key); otherwise the desk does. */
  async chatOn(link: { organizationId: string; userId: string }): Promise<boolean> {
    const me: Me = { organizationId: link.organizationId, userId: link.userId, isSuperAdmin: false };
    return inCompany(this.tenantPrisma, me, async (tx, c) => (await this.availability(tx, c)).on).catch(() => false);
  }

  /** Section 8: never while acting for someone else, never in a support session. */
  static assertOwn(user: { impersonatorUserId?: string | null; actingSuperAdmin?: boolean | null; supportSessionId?: string | null }) {
    if (user.impersonatorUserId || user.actingSuperAdmin || user.supportSessionId) throw new ForbiddenException(`${ASSISTANT_NAME} answers only in your own session, never while acting for someone else.`);
  }

  private async approved(): Promise<Map<string, string>> {
    const raw = (await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.platformSetting.findUnique({ where: { key: PROVIDERS_KEY } })))?.value;
    const r = parseProviders(raw ?? PROVIDERS_DEFAULT);
    return 'error' in r ? (parseProviders(PROVIDERS_DEFAULT) as { value: Map<string, string> }).value : r.value;
  }

  /** On for the company, and its AI provider on YukthiX's approved list (in India when the company asks for India only). */
  private async availability(tx: Tx, c: CompanyContext): Promise<Availability> {
    if ((await companySetting(tx, c, 'copilot.enabled')) !== 'on') return { on: false, reason: `Your company has not switched on ${ASSISTANT_NAME} for your own leave, attendance and requests. A System Admin can, in Settings › AI.` };
    if (!(await this.allowed(tx, c))) return { on: false, reason: `Your company has kept ${ASSISTANT_NAME} for some roles, so it answers only how-to questions for you.` };
    const org = await tx.organization.findUnique({ where: { id: c.organizationId }, select: { aiProvider: true, aiBaseUrl: true } });
    const host = org ? providerHost(org) : null;
    const region = host ? (await this.approved()).get(host) : undefined;
    if (!host || !region) return { on: false, reason: `Your company's AI provider is not on YukthiX's list of approved providers (no training on your data), so ${ASSISTANT_NAME} answers only how-to questions.` };
    if ((await companySetting(tx, c, 'copilot.india_only')) === 'on' && region !== 'IN') return { on: false, reason: `Your company allows only AI providers that process in India, and its provider does not. ${ASSISTANT_NAME} answers only how-to questions until one does.` };
    return { on: true, provider: { host, region } };
  }

  /** Answer 3300 (12): this person is in the company's allowed roles (everyone by default). */
  private async allowed(tx: Tx, c: CompanyContext): Promise<boolean> {
    const a = parseAllowedRoles(await companySetting(tx, c, 'copilot.allowed_roles'));
    // A saved value is checked on save; one that no longer parses falls back to the default (everyone).
    if ('problem' in a || a.everyone) return true;
    if (!c.userId) return false;
    const u = await tx.user.findFirst({ where: { organizationId: c.organizationId, id: c.userId }, select: { permissionProfileId: true } });
    if (u?.permissionProfileId && a.roles.includes(u.permissionProfileId)) return true;
    const today = new Date(`${todayIst()}T00:00:00Z`);
    if (a.roles.length && (await tx.roleGrant.count({ where: { organizationId: c.organizationId, userId: c.userId, permissionProfileId: { in: a.roles }, status: 'active', revokedAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] } }))) return true;
    if (!a.managers) return false;
    const me = await tx.employee.findFirst({ where: { organizationId: c.organizationId, userId: c.userId }, select: { id: true } });
    return Boolean(me && (await tx.employeeAssignment.count({ where: { organizationId: c.organizationId, managerEmployeeId: me.id, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] } })));
  }

  private async limits(tx: Tx, c: CompanyContext) {
    return { hour: Number(await companySetting(tx, c, 'copilot.turns_per_hour')), day: Number(await companySetting(tx, c, 'copilot.turns_per_day')) };
  }

  /** The read tools this person has now: a module switched off removes its tools. */
  private async tools(tx: Tx, c: CompanyContext): Promise<{ read: ReadTool[]; act: ActionTool[] }> {
    const off = await modulesOff(tx, c.organizationId);
    const on = (t: { path: string }) => !off.includes(moduleOfPath(t.path) ?? '');
    // How-to answers need the help assistant switched on (YukthiX's own model and key).
    return { read: READ_TOOLS.filter((t) => on(t) && (t.name !== HOW_TO || this.help.on)), act: ACTION_TOOLS.filter(on) };
  }

  async state(me: Me) {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const a = await this.availability(tx, c);
      const limits = await this.limits(tx, c);
      const used = await this.used(tx, me.userId);
      const last = await tx.copilotConversation.findFirst({ where: { organizationId: c.organizationId, userId: me.userId }, orderBy: { lastAt: 'desc' }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
      // Founder 8 Dec 2026, one bot: with the company's AI off it still answers how-to questions (YukthiX help only).
      const on = a.on || this.help.on;
      return {
        on,
        mode: a.on ? ('full' as const) : ('help' as const),
        reason: a.on ? null : a.reason,
        provider: a.on ? a.provider : null,
        keepDays: Number(await companySetting(tx, c, 'copilot.keep_days')),
        limits,
        remaining: { hour: Math.max(0, limits.hour - used.hour), day: Math.max(0, limits.day - used.day) },
        conversation: on && last ? view(last, await this.proposalsOf(tx, c, last.id)) : null,
      };
    });
  }

  private proposalsOf(tx: Tx, c: CompanyContext, conversationId: string) {
    return tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, conversationId }, orderBy: { createdAt: 'asc' } });
  }

  private async used(tx: Tx, userId: string) {
    const { day, hour } = istHour();
    const rows = await tx.copilotUsage.findMany({ where: { userId, day: new Date(`${day}T00:00:00Z`) } });
    return { hour: rows.find((r) => r.hour === hour)?.turns ?? 0, day: rows.reduce((n, r) => n + r.turns, 0) };
  }

  /** One question: counted against the hour and the day, answered through the read tools, both kept in the chat. */
  async ask(me: Me, user: ScopeUser, question: string, conversationId?: string, channel: Channel = 'web') {
    const started = Date.now();
    const { day, hour } = istHour();
    const prep = await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const a = await this.availability(tx, c);
      if (!a.on && !this.help.on) throw new ConflictException(a.reason);
      const limits = await this.limits(tx, c);
      const conversation = conversationId ? await tx.copilotConversation.findFirst({ where: { id: conversationId, organizationId: c.organizationId, userId: me.userId } }) : null;
      if (conversationId && !conversation) throw new NotFoundException('No such conversation.');
      if (conversation && conversation.turns >= LIMITS.turnsPerConversation) throw new ConflictException(`This conversation has reached ${LIMITS.turnsPerConversation} questions. Start a new one.`);
      // Atomic: the hour's row goes up only while the hour and the day are under their limits. The person's lock first, so
      // two turns at once cannot both read the day's sum under the limit (review 4).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`copilot:${me.userId}`}))`;
      const counted = await tx.$queryRaw<{ turns: number }[]>`
        INSERT INTO copilot_usage AS u (organization_id, user_id, day, hour, turns)
        SELECT ${c.organizationId}::uuid, ${me.userId}::uuid, ${day}::date, ${hour}::smallint, 1
        WHERE (SELECT COALESCE(SUM(turns), 0) FROM copilot_usage WHERE user_id = ${me.userId}::uuid AND day = ${day}::date) < ${limits.day} AND ${limits.hour} > 0
        ON CONFLICT (user_id, day, hour) DO UPDATE SET turns = u.turns + 1
          WHERE u.turns < ${limits.hour} AND (SELECT COALESCE(SUM(turns), 0) FROM copilot_usage WHERE user_id = ${me.userId}::uuid AND day = ${day}::date) < ${limits.day}
        RETURNING turns`;
      if (!counted.length) {
        const used = await this.used(tx, me.userId);
        throw new HttpException(used.day >= limits.day ? `You have asked ${limits.day} questions today, the most in one day. Ask again tomorrow.` : `You have asked ${limits.hour} questions this hour. Ask again in a while.`, HttpStatus.TOO_MANY_REQUESTS);
      }
      const earlier = conversation ? await tx.copilotMessage.findMany({ where: { organizationId: c.organizationId, conversationId: conversation.id }, orderBy: { createdAt: 'desc' }, take: LIMITS.history, select: { role: true, text: true } }) : [];
      // Part 3 (3098): a chat app is offered only the chat-safe tools.
      return { full: a.on, conversation, tools: toolsFor(await this.tools(tx, c), channel), history: earlier.reverse().map((m) => ({ role: m.role as 'user' | 'assistant', text: m.text })), instructions: await companySetting(tx, c, 'copilot.instructions') };
    });

    const key = `${me.organizationId}:${me.userId}`;
    if ((running.get(key) ?? 0) >= LIMITS.atOnce) {
      await this.giveBack(me, day, hour);
      throw new HttpException(`${ASSISTANT_NAME} answers ${LIMITS.atOnce} of your questions at a time. Wait for an answer, then ask again.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    running.set(key, (running.get(key) ?? 0) + 1);
    let turn: Awaited<ReturnType<CopilotService['turn']>>;
    try {
      // Part 4: plans on the web and the phone; a chat app is never offered one (3098: leave applications only there).
      turn = prep.full ? await this.turn({ ctx: me, user }, question, prep.tools, prep.history, prep.conversation?.id ?? null, started, !isChat(channel), prep.instructions) : await this.howTo(me, question);
    } catch (e) {
      // Credits used up (402) on the first call: nothing was spent; the turn is given back and the panel says so.
      await this.giveBack(me, day, hour);
      throw e;
    } finally {
      const n = (running.get(key) ?? 1) - 1;
      if (n > 0) running.set(key, n);
      else running.delete(key);
    }
    // No model credit spent (a failed call, or YukthiX help refusing): the turn is given back.
    if ((turn.outcome === 'error' || turn.outcome === 'limit') && !turn.credits) await this.giveBack(me, day, hour);

    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      // Review 5: deleted or filled (another tab) while this turn ran: the answer goes into a new conversation.
      // The count goes up in one statement, only below the cap, so two turns at 39 cannot both land in it.
      const bumped = prep.conversation ? await tx.copilotConversation.updateMany({ where: { id: prep.conversation.id, organizationId: c.organizationId, userId: me.userId, turns: { lt: LIMITS.turnsPerConversation } }, data: { lastAt: new Date(), turns: { increment: 1 } } }) : { count: 0 };
      const conversation = bumped.count ? { id: prep.conversation!.id } : await tx.copilotConversation.create({ data: { organizationId: c.organizationId, userId: me.userId, channel, turns: 1 } });
      await tx.copilotMessage.create({ data: { organizationId: c.organizationId, userId: me.userId, conversationId: conversation.id, role: 'user', text: question } });
      const saved = await tx.copilotMessage.create({ data: { organizationId: c.organizationId, userId: me.userId, conversationId: conversation.id, role: 'assistant', text: turn.text, outcome: turn.outcome, credits: turn.credits, tools: turn.calls as unknown as Prisma.InputJsonValue } });
      // Section 3.2: each prepared action is stored signed, for the person alone, for 15 minutes; the model gets no id.
      // Part 4: the steps of a plan share one plan id; each step's place in it is signed with it.
      const planId = turn.proposals.some((p) => p.step) ? randomUUID() : null;
      for (const p of turn.proposals) {
        const id = randomUUID();
        const expiresAt = new Date(Date.now() + LIMITS.proposalMinutes * 60_000);
        const payload = p.payload as Prisma.InputJsonValue;
        const plan = planId && p.step ? { planId, planStep: p.step } : {};
        await tx.copilotProposal.create({ data: { id, organizationId: c.organizationId, userId: me.userId, conversationId: conversation.id, messageId: saved.id, tool: p.tool, channel, payload, preview: p.preview as unknown as Prisma.InputJsonValue, signature: sign({ id, organizationId: c.organizationId, userId: me.userId, tool: p.tool, payload: p.payload, preview: p.preview, expiresAt, ...plan }), expiresAt, ...plan } });
        await audit(tx, c, 'copilot.proposed', 'copilot_proposal', id, { person: me.userId, tool: p.tool, channel, title: p.preview.auditTitle ?? p.preview.title, payloadHash: payloadHash(p.payload), fields: Object.keys(p.payload), ...(planId ? { plan: planId, step: p.step } : {}) });
      }
      const done = await tx.copilotConversation.findUniqueOrThrow({ where: { id: conversation.id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
      // Section 7: who, the channel, the credits and the tools by name and count; never the question or the answer.
      const byName: Record<string, number> = {};
      for (const t of turn.calls.filter((x) => !x.refused)) byName[t.name] = (byName[t.name] ?? 0) + 1;
      await audit(tx, c, 'copilot.turn', 'copilot_conversation', conversation.id, { channel, outcome: turn.outcome, credits: turn.credits, tools: byName, refused: turn.calls.filter((x) => x.refused).map((x) => x.name), proposed: turn.proposals.length });
      for (const t of turn.calls.filter((x) => !x.refused && READ_NAMES.has(x.name))) await audit(tx, c, 'copilot.read', 'copilot_conversation', conversation.id, { tool: t.name, rows: t.rows });
      const used = await this.used(tx, me.userId);
      const limits = await this.limits(tx, c);
      return { answerId: saved.id, outcome: turn.outcome, remaining: { hour: Math.max(0, limits.hour - used.hour), day: Math.max(0, limits.day - used.day) }, conversation: view(done, await this.proposalsOf(tx, c, conversation.id)) };
    });
  }

  /**
   * Part 3 (PLT-47 chat; 3098, 3105): a question a linked person sent from a chat app, answered as them. Only the
   * chat-safe tools are offered; the reply is the chat app's own message, and a prepared leave application shows only its
   * neutral line with a link to check and confirm it in the app (their own session). The person's last chat conversation
   * on this app goes on for a day. `link` is the person's verified chat identity (channel_links or a joined phone).
   */
  async askInChat(link: { organizationId: string; userId: string }, channel: ChatChannel, question: string): Promise<{ channel: ChatChannel; payload: unknown; text: string; helped: boolean }> {
    const me: Me = { organizationId: link.organizationId, userId: link.userId, isSuperAdmin: false };
    // `text`: the same reply as plain words (the desk's message line); `helped` false offers the help desk (3220).
    const reply = (text: string, cards: { line: string }[] = [], helped = false) => ({ channel, payload: CHAT_REPLY[channel]({ text, cards, url: askUrl() }), text: (CHAT_REPLY.whatsapp({ text, cards, url: askUrl() }) as { text: string }).text, helped });
    const found = await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const u = await tx.user.findFirst({ where: { id: link.userId, organizationId: c.organizationId, status: 'active' }, select: { id: true, role: true, permissionProfileId: true } });
      const last = u ? await tx.copilotConversation.findFirst({ where: { organizationId: c.organizationId, userId: u.id, channel, lastAt: { gt: new Date(Date.now() - 86_400_000) }, turns: { lt: LIMITS.turnsPerConversation } }, orderBy: { lastAt: 'desc' }, select: { id: true } }) : null;
      return u ? { user: { userId: u.id, role: u.role, organizationId: c.organizationId, permissionProfileId: u.permissionProfileId } satisfies ScopeUser, conversationId: last?.id } : null;
    });
    // A link to someone no longer active answers nothing that could help a stranger.
    if (!found) return reply(`Open YukthiX to use ${ASSISTANT_NAME}.`);
    try {
      const out = await this.ask(me, found.user, question, found.conversationId, channel);
      const answer = out.conversation.messages.at(-1)!;
      if (!answer.proposals.length) return reply(answer.text, [], out.outcome === 'answered');
      const rows = await inCompany(this.tenantPrisma, me, (tx, c) => tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, userId: me.userId, id: { in: answer.proposals.map((p) => p.id) } }, orderBy: { createdAt: 'asc' } }));
      // Answer 3105: the neutral line only; a card without one (never in chat) says no more than that something waits.
      return reply(CARD_INTRO, rows.map((p) => ({ line: previewOf(p).chatLine ?? 'Something to check and confirm' })), true);
    } catch (e) {
      // The app's own refusal in its words (off for the company, the hour's questions used up); never anything else.
      if (e instanceof HttpException) return reply(e.message);
      throw e;
    }
  }

  /**
   * The step loop (section 6): at most 6 look-ups or prepared actions, then an answer; 60 seconds; every reply checked
   * before use. An action tool only prepares (at most 3 in a turn); the model is told it waits for the person's Confirm.
   */
  private async turn(a: Actor, question: string, tools: { read: ReadTool[]; act: ActionTool[] }, history: { role: 'user' | 'assistant'; text: string }[], conversationId: string | null, started: number, plans = false, instructions = '') {
    const ctx = a.ctx;
    const today = todayIst();
    const all = [...tools.read, ...tools.act];
    const names = all.map((t) => t.name);
    const lookups: { source: string; text: string }[] = [];
    const calls: ToolCall[] = [];
    const proposals: Proposed[] = [];
    let credits = 0;
    const done = (text: string, outcome: Outcome) => ({ text, outcome, calls, credits, proposals });
    for (let step = 0; step <= LIMITS.toolCalls; step++) {
      if (Date.now() - started > LIMITS.seconds * 1000) return done('That took too long to look up. Ask a narrower question.', 'limit');
      let raw: unknown;
      try {
        raw = await this.ai.run(ctx, { source: 'copilot', sourceId: conversationId }, (p) => p.generateStructured({ modelTier: 'standard', maxTokens: 4000, prompt: buildPrompt({ today, tools: all, history, lookups, question, plans, instructions }), tool: stepTool(names, plans ? tools.act.map((t) => t.name) : []) }));
        credits++;
      } catch (e) {
        if (e instanceof HttpException && e.getStatus() === NO_CREDITS && credits === 0) throw e;
        if (e instanceof HttpException && e.getStatus() === NO_CREDITS) return done("Your company has used this month's AI allowance. You can still find this in the app.", 'error');
        // Never the question, the data or the key: only that the call failed.
        this.logger.warn(`copilot model call failed: ${e instanceof Error ? e.name : 'unknown error'}`);
        return done('Something went wrong while answering. Try again in a moment.', 'error');
      }
      const s = parseStep(raw);
      if (s.kind === 'answer') return done(s.text, 'answered');
      if (s.kind === 'invalid') return done('The answer did not come through. Try asking again.', 'error');
      if (step === LIMITS.toolCalls) break;
      if (s.kind === 'plan') {
        // Part 4 (PLT-63, section 3.3): 2 to 8 steps, each an action tool the person may use, prepared in order as one
        // plan; any step that cannot be prepared refuses the whole plan, saying which step and why. Nothing runs here.
        const why = !plans ? 'plans are not offered here' : proposals.length ? 'a plan is prepared on its own, not together with other prepared actions' : s.steps.length > LIMITS.planSteps ? `at most ${LIMITS.planSteps} steps in a plan` : s.steps.length < 2 ? 'a plan has at least 2 steps; prepare a single action with its own tool' : null;
        const steps: Proposed[] = [];
        let failed = why;
        for (const [i, x] of (why ? [] : s.steps).entries()) {
          const t = tools.act.find((y) => y.name === x.name);
          const ck = t ? checkArgs(t.args, x.args) : { error: 'not an action you may prepare' };
          const name = KNOWN.has(x.name) ? x.name : 'unknown';
          if (!t || 'error' in ck) {
            failed = `step ${i + 1} (${name}): ${'error' in ck ? ck.error : 'refused'}`;
            break;
          }
          try {
            const p = await t.prepare(this.acts, a, ck.args, today);
            steps.push({ tool: t.name, payload: p.payload, preview: p.preview, step: i + 1 });
          } catch (e) {
            failed = `step ${i + 1} (${t.name}): ${e instanceof HttpException ? e.message : 'it could not be prepared'}`;
            break;
          }
        }
        if (failed) {
          calls.push({ name: 'plan', argsHash: '', rows: 0, refused: failed.slice(0, 300) });
          lookups.push({ source: 'refusal for plan', text: resultText({ error: `The plan was not prepared: ${failed}.` }) });
          continue;
        }
        proposals.push(...steps);
        calls.push({ name: 'plan', argsHash: argsHash(Object.fromEntries(steps.map((x) => [String(x.step), x.tool]))), rows: steps.length });
        lookups.push({ source: 'tool plan returned', text: resultText({ prepared: steps.map((x) => x.preview.title), status: 'NOT done: it waits for the person to approve the plan' }) });
        continue;
      }
      const tool = all.find((t) => t.name === s.name);
      const checked = tool ? checkArgs(tool.args, s.args) : { error: 'not a tool you may use' };
      const tooMany = tool && 'prepare' in tool && (proposals.length >= LIMITS.proposals || proposals.some((x) => x.step));
      if (!tool || 'error' in checked || tooMany) {
        // Section 6: a tool outside the person's allow-list, or arguments that do not match: refused and counted.
        // Review 2: the audit keeps a name the model chose only when it is a real tool; anything else is 'unknown'.
        const name = KNOWN.has(s.name) ? s.name : 'unknown';
        const why = 'error' in checked ? checked.error : tooMany ? (proposals.some((x) => x.step) ? 'a plan was prepared; answer now' : `at most ${LIMITS.proposals} prepared actions in one answer`) : 'refused';
        calls.push({ name, argsHash: '', rows: 0, refused: why });
        lookups.push({ source: `refusal for ${name}`, text: `Refused: ${why}. Only the listed tools, with their listed arguments.` });
        continue;
      }
      const args = (checked as { args: Record<string, string> }).args;
      try {
        if ('prepare' in tool) {
          const p = await tool.prepare(this.acts, a, args, today);
          proposals.push({ tool: tool.name, payload: p.payload, preview: p.preview });
          calls.push({ name: tool.name, argsHash: argsHash(args), rows: 1 });
          lookups.push({ source: `tool ${tool.name} returned`, text: resultText({ prepared: p.preview.title, details: p.preview.changes, status: 'NOT done: it waits for the person to check it and press Confirm' }) });
        } else {
          const r = await tool.run(this.services, ctx, args, today, a.user);
          // A how-to answer is the reply as YukthiX help gave it (grounded, with its articles); no second model call.
          if (r.help) {
            calls.push({ name: tool.name, argsHash: argsHash(args), rows: r.rows, help: r.help });
            return done(r.help.text, r.help.outcome === 'error' ? 'error' : 'answered');
          }
          calls.push({ name: tool.name, argsHash: argsHash(args), rows: r.rows });
          lookups.push({ source: `tool ${tool.name} returned`, text: resultText(r.data) });
        }
      } catch (e) {
        // The service's own refusal (not found, a block on the leave) in its words; the model explains it.
        calls.push({ name: tool.name, argsHash: argsHash(args), rows: 0 });
        lookups.push({ source: `tool ${tool.name} returned`, text: resultText({ error: e instanceof HttpException ? e.message : 'could not do this' }) });
      }
    }
    return done(`I stopped after ${LIMITS.toolCalls} look-ups. Ask a narrower question.`, 'limit');
  }

  /** With the company's AI off: every question goes to YukthiX help as it is (no company model, no credits, no tools). */
  private async howTo(me: Me, question: string) {
    const calls: ToolCall[] = [];
    const tool = READ_TOOLS.find((t) => t.name === HOW_TO)!;
    try {
      const r = await tool.run(this.services, me, { question }, todayIst());
      calls.push({ name: HOW_TO, argsHash: argsHash({ question }), rows: r.rows, help: r.help });
      return { text: r.help!.text, outcome: (r.help!.outcome === 'error' ? 'error' : 'answered') as Outcome, calls, credits: 0, proposals: [] as Proposed[] };
    } catch (e) {
      // Its own refusal (the day's help questions used up) in its words.
      if (e instanceof HttpException) return { text: e.message, outcome: 'limit' as Outcome, calls, credits: 0, proposals: [] as Proposed[] };
      throw e;
    }
  }

  private async giveBack(me: Me, day: string, hour: number) {
    await inCompany(this.tenantPrisma, me, (tx) => tx.$executeRaw`UPDATE copilot_usage SET turns = turns - 1 WHERE user_id = ${me.userId}::uuid AND day = ${day}::date AND hour = ${hour}::smallint AND turns > 0`);
  }

  /**
   * Confirm (section 3.2), from the person's own session only: their proposal, unchanged since it was signed, still open
   * and not expired, taken once (a double click runs it once). Then the app's own path runs again as the person (the
   * DTO, the service's checks, balances and limits, all now); the copilot and the action's module must still be on.
   */
  async confirm(me: Me, user: ScopeUser, id: string) {
    const now = new Date();
    const got = await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const p = await tx.copilotProposal.findFirst({ where: { id, organizationId: c.organizationId, userId: me.userId } });
      if (!p) return { error: new NotFoundException('No such proposal.') };
      const tool = ACTION_TOOLS.find((t) => t.name === p.tool);
      if (!tool || !verify(p)) {
        if (p.status === 'proposed') await this.close(tx, c, p, 'failed', 'copilot.failed', { reason: 'The prepared action was changed after it was prepared.' });
        return { error: new ConflictException(`This prepared action was changed after it was prepared, so it was not run. Ask ${ASSISTANT_NAME} again.`) };
      }
      if (p.status !== 'proposed') return { error: new ConflictException(DONE_WORDS[p.status] ?? 'This prepared action is closed.') };
      if (p.planId) return { error: new ConflictException(PLAN_STEP) };
      // Part 3 (3098): a card prepared in a chat app is only ever a chat-safe action; anything else is never run.
      if (isChat(p.channel) && !chatSafe(tool)) {
        await this.close(tx, c, p, 'failed', 'copilot.failed', { reason: 'Only a leave application can be prepared from a chat app.' });
        return { error: new ConflictException('This can be done only in the app, not from a chat app. Do it in YukthiX.') };
      }
      if (p.expiresAt <= now) {
        await this.close(tx, c, p, 'expired', 'copilot.expired', {});
        return { error: new GoneException(`This prepared action expired after ${LIMITS.proposalMinutes} minutes. Ask ${ASSISTANT_NAME} again, or do it in the app.`) };
      }
      const a = await this.availability(tx, c);
      if (!a.on) return { error: new ConflictException(a.reason) };
      if ((await modulesOff(tx, c.organizationId)).includes(moduleOfPath(tool.path) ?? '')) return { error: new ConflictException('Your company has switched this part of YukthiX off.') };
      // Taken once: only the request that moves it from proposed to running goes on.
      const n = await tx.copilotProposal.updateMany({ where: { id, organizationId: c.organizationId, userId: me.userId, status: 'proposed', expiresAt: { gt: now } }, data: { status: 'running' } });
      if (!n.count) return { error: new ConflictException('This prepared action is already being confirmed.') };
      return { p, tool };
    });
    if ('error' in got) throw got.error;
    return this.execute(me, user, got.p, got.tool);
  }

  /** A taken (running) proposal: the app's own service runs it as the person; the result or the refusal is kept and audited. */
  private async execute(me: Me, user: ScopeUser, p: ProposalRow, tool: ActionTool) {
    const payload = p.payload as Record<string, unknown>;
    const plan = p.planId ? { plan: p.planId, step: p.planStep } : {};
    try {
      const r = await tool.submit(this.acts, { ctx: me, user }, payload);
      return inCompany(this.tenantPrisma, me, async (tx, c) => {
        const row = await tx.copilotProposal.update({ where: { id: p.id }, data: { status: 'confirmed', decidedAt: new Date(), resultId: r.id, resultRef: r.ref.slice(0, 60) } });
        await audit(tx, c, 'copilot.confirmed', 'copilot_proposal', p.id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), ref: r.ref, resultId: r.id, payloadHash: payloadHash(payload), ...plan });
        return { ...proposalView(row), message: r.message };
      });
    } catch (e) {
      // The app's own refusal, in its words (a balance used up meanwhile, a day already fixed): shown on the card, audited.
      const reason = e instanceof HttpException ? e.message : 'It could not be done. Try it in the app.';
      if (!(e instanceof HttpException)) this.logger.warn(`copilot confirm failed: ${e instanceof Error ? e.name : 'unknown error'}`);
      return inCompany(this.tenantPrisma, me, async (tx, c) => {
        const row = await tx.copilotProposal.update({ where: { id: p.id }, data: { status: 'failed', decidedAt: new Date(), reason: reason.slice(0, 500) } });
        await audit(tx, c, 'copilot.failed', 'copilot_proposal', p.id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), reason: reason.slice(0, 300), ...plan });
        return { ...proposalView(row), message: null };
      });
    }
  }

  /**
   * Part 4 (PLT-64, section 3.3): the person approves the whole plan. Its steps run in order, each through the same path
   * as a single Confirm (signed, unexpired, theirs, the app's own service as them, once). A step without an Undo in its
   * module is "always confirm": it is not run but opens the app's own screen, filled in, for the person to confirm there.
   * The first step that fails stops the plan: the rest are skipped, and the plan says which step failed and why.
   */
  async approvePlan(me: Me, user: ScopeUser, planId: string) {
    const now = new Date();
    const got = await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const steps = await tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, userId: me.userId, planId }, orderBy: { planStep: 'asc' } });
      if (!steps.length) return { error: new NotFoundException('No such plan.') };
      const tools = steps.map((p) => ACTION_TOOLS.find((t) => t.name === p.tool));
      if (tools.some((t) => !t) || steps.some((p, i) => p.planStep !== i + 1 || !verify(p))) {
        for (const p of steps.filter((x) => x.status === 'proposed')) await this.close(tx, c, p, 'failed', 'copilot.failed', { reason: 'The plan was changed after it was prepared.', plan: planId, step: p.planStep });
        return { error: new ConflictException(`This plan was changed after it was prepared, so it was not run. Ask ${ASSISTANT_NAME} again.`) };
      }
      if (steps.some((p) => p.status !== 'proposed')) return { error: new ConflictException(steps.some((p) => p.status === 'running') ? 'This plan is already being run.' : 'This plan was already approved or closed.') };
      if (steps.some((p) => p.expiresAt <= now)) {
        for (const p of steps) await this.close(tx, c, p, 'expired', 'copilot.expired', { plan: planId, step: p.planStep });
        return { error: new GoneException(`This plan expired after ${LIMITS.proposalMinutes} minutes. Nothing was run. Ask ${ASSISTANT_NAME} again, or do it in the app.`) };
      }
      const a = await this.availability(tx, c);
      if (!a.on) return { error: new ConflictException(a.reason) };
      const off = await modulesOff(tx, c.organizationId);
      if (tools.some((t) => off.includes(moduleOfPath(t!.path) ?? ''))) return { error: new ConflictException('Your company has switched a part of YukthiX this plan uses off.') };
      // Taken once: only the request that moves every step from proposed to running goes on.
      const n = await tx.copilotProposal.updateMany({ where: { organizationId: c.organizationId, userId: me.userId, planId, status: 'proposed', expiresAt: { gt: now } }, data: { status: 'running' } });
      if (n.count !== steps.length) throw new ConflictException('This plan is already being run.');
      await audit(tx, c, 'copilot.plan_approved', 'copilot_plan', planId, { person: me.userId, channel: steps[0].channel, steps: steps.length, tools: steps.map((p) => p.tool) });
      return { steps, tools: tools as ActionTool[] };
    });
    if ('error' in got) throw got.error;
    let failed: number | null = null;
    for (const [i, p] of got.steps.entries()) {
      const tool = got.tools[i];
      if (failed !== null || !tool.undo) {
        await inCompany(this.tenantPrisma, me, async (tx, c) => {
          const status = failed !== null ? 'skipped' : 'edited';
          await tx.copilotProposal.update({ where: { id: p.id }, data: { status, decidedAt: new Date() } });
          await audit(tx, c, failed !== null ? 'copilot.skipped' : 'copilot.edited', 'copilot_proposal', p.id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), plan: planId, step: p.planStep, ...(failed !== null ? { after: failed } : { handedOff: true }) });
        });
        continue;
      }
      const r = await this.execute(me, user, p, tool);
      if (r.status === 'failed') failed = p.planStep;
    }
    return this.plan(me, planId);
  }

  /** Cancel a plan before it is approved: every step closes, nothing runs. */
  async cancelPlan(me: Me, planId: string) {
    await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const steps = await tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, userId: me.userId, planId }, orderBy: { planStep: 'asc' } });
      if (!steps.length) throw new NotFoundException('No such plan.');
      const n = await tx.copilotProposal.updateMany({ where: { organizationId: c.organizationId, userId: me.userId, planId, status: 'proposed', expiresAt: { gt: new Date() } }, data: { status: 'cancelled', decidedAt: new Date() } });
      if (n.count !== steps.length) throw new ConflictException('This plan was already approved or closed.');
      for (const p of steps) await audit(tx, c, 'copilot.cancelled', 'copilot_proposal', p.id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), plan: planId, step: p.planStep });
    });
    return this.plan(me, planId);
  }

  /**
   * Undo (PLT-64): only what this plan did, newest step first, each through its module's own withdraw while the module
   * still allows it (a request already decided is refused by the module, and the plan says so). Nothing else is touched.
   */
  async undoPlan(me: Me, user: ScopeUser, planId: string) {
    const done = await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const all = await tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, userId: me.userId, planId }, orderBy: { planStep: 'desc' } });
      if (!all.length) throw new NotFoundException('No such plan.');
      return all.filter((p) => p.status === 'confirmed' && p.resultId && ACTION_TOOLS.find((t) => t.name === p.tool)?.undo);
    });
    const refused: { step: number; reason: string }[] = [];
    let undone = 0;
    for (const p of done) {
      const tool = ACTION_TOOLS.find((t) => t.name === p.tool)!;
      try {
        const r = await tool.undo!(this.acts, { ctx: me, user }, p.resultId!);
        await inCompany(this.tenantPrisma, me, async (tx, c) => {
          const n = await tx.copilotProposal.updateMany({ where: { id: p.id, status: 'confirmed' }, data: { status: 'undone', reason: r.message } });
          if (n.count) await audit(tx, c, 'copilot.undone', 'copilot_proposal', p.id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), ref: p.resultRef, plan: planId, step: p.planStep });
        });
        undone++;
      } catch (e) {
        const reason = e instanceof HttpException ? e.message : 'It could not be undone. Check it in the app.';
        refused.push({ step: p.planStep!, reason });
        await inCompany(this.tenantPrisma, me, (tx, c) => audit(tx, c, 'copilot.undo_refused', 'copilot_proposal', p.id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), plan: planId, step: p.planStep, reason: reason.slice(0, 300) }));
      }
    }
    return { ...(await this.plan(me, planId)), undone, refused };
  }

  /** One plan of the person's own, as the chat shows it. */
  private plan(me: Me, planId: string) {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const steps = await tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, userId: me.userId, planId }, orderBy: { planStep: 'asc' } });
      if (!steps.length) throw new NotFoundException('No such plan.');
      return planView(planId, steps);
    });
  }

  /**
   * Edit's form reads the card's values here (the person's own proposal, sent to the app); the form is filled in and
   * the person saves it themselves through the app's normal call. The values never go in the address.
   */
  async draft(me: Me, id: string) {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const p = await tx.copilotProposal.findFirst({ where: { id, organizationId: c.organizationId, userId: me.userId, status: 'edited' } });
      if (!p) throw new NotFoundException('No such prepared action.');
      return { tool: p.tool, payload: p.payload as Record<string, unknown> };
    });
  }

  /** Cancel, or Edit (closes it and opens the app's own form): only an open proposal of the person's own. */
  async decide(me: Me, id: string, how: 'cancelled' | 'edited') {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const p = await tx.copilotProposal.findFirst({ where: { id, organizationId: c.organizationId, userId: me.userId } });
      if (!p) throw new NotFoundException('No such proposal.');
      if (p.planId) throw new ConflictException(PLAN_STEP);
      // An expired one stays expired (the sweep audits it); it is not turned into a cancel.
      const n = await tx.copilotProposal.updateMany({ where: { id, status: 'proposed', expiresAt: { gt: new Date() } }, data: { status: how, decidedAt: new Date() } });
      if (!n.count) throw new ConflictException(DONE_WORDS[p.status === 'proposed' ? 'expired' : p.status] ?? 'This prepared action is closed.');
      await audit(tx, c, how === 'cancelled' ? 'copilot.cancelled' : 'copilot.edited', 'copilot_proposal', id, { person: me.userId, tool: p.tool, channel: p.channel, title: auditTitle(p) });
      const tool = ACTION_TOOLS.find((t) => t.name === p.tool);
      return { ...proposalView({ ...p, status: how }), href: how === 'edited' && tool ? editHref(tool.form, id) : null };
    });
  }

  private async close(tx: Tx, c: CompanyContext, p: { id: string; tool: string; channel: string; preview: Prisma.JsonValue; userId: string }, status: 'failed' | 'expired' | 'cancelled', action: string, extra: Record<string, unknown>) {
    await tx.copilotProposal.update({ where: { id: p.id }, data: { status, decidedAt: new Date(), ...(typeof extra.reason === 'string' ? { reason: extra.reason } : {}) } });
    await audit(tx, c, action, 'copilot_proposal', p.id, { person: p.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), ...extra });
  }

  /**
   * PLT-48: every action the copilot prepared that was decided (confirmed, failed, cancelled, sent to the app, expired),
   * newest first, from the audit rows (never the chats). For System Admins and auditors (audit.view).
   */
  async actions(ctx: CompanyContext, user: ScopeUser, q: { page?: number; pageSize?: number; from?: string; to?: string } = {}) {
    // Review 2: the log spans everyone's actions, so it is for whole-company audit readers; an entity-scoped reader uses
    // the audit log (its own entities).
    if (!tenantWide(await payViewer(this.prisma, this.tenantPrisma, user), 'audit.view')) throw new ForbiddenException('The agent actions log is for people who read the whole company’s audit log. Use the audit log for your legal entities.');
    if (q.from && q.to && new Date(q.from) > new Date(q.to)) throw new BadRequestException('The start of the date range is after its end.');
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const where: Prisma.AuditLogWhereInput = { organizationId: c.organizationId, action: { in: Object.keys(LOG) }, ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}) };
      const [total, rows] = await Promise.all([tx.auditLog.count({ where }), tx.auditLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize })]);
      const meta = rows.map((r) => ({ r, m: JSON.parse(r.metadataJson ?? '{}') as { person?: string; tool?: string; channel?: string; title?: string; ref?: string; reason?: string; plan?: string } }));
      const ids = [...new Set(meta.map((x) => x.m.person).filter((x): x is string => typeof x === 'string'))];
      const names = new Map((await tx.user.findMany({ where: { organizationId: c.organizationId, id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      return {
        total,
        page,
        pageSize,
        rows: meta.map(({ r, m }) => ({
          id: r.id,
          at: r.createdAt,
          person: (m.person && names.get(m.person)) ?? r.actorName ?? 'Someone',
          feature: ASSISTANT_NAME,
          channel: CHANNEL_WORDS[m.channel as Channel] ?? 'Web',
          action: [ACTION_TOOLS.find((t) => t.name === m.tool)?.label ?? 'Action', m.ref ?? m.title].filter(Boolean).join(': ') + (m.reason ? ` (${m.reason})` : ''),
          // A step of an approved plan (part 4) was confirmed by approving the plan.
          confirmation: m.plan && r.action !== 'copilot.cancelled' && r.action !== 'copilot.expired' ? 'Plan approved' : LOG[r.action].confirmation,
          result: LOG[r.action].result,
          undoable: false,
        })),
      };
    });
  }

  /** The person deletes one of their own conversations (section 5), at any time. */
  async remove(me: Me, id: string) {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const own = await tx.copilotConversation.findFirst({ where: { id, organizationId: c.organizationId, userId: me.userId }, select: { id: true } });
      if (!own) throw new NotFoundException('No such conversation.');
      // Review 6: its open cards are cancelled (audited) and its cards go with it; one being confirmed now stays.
      const open = await tx.copilotProposal.findMany({ where: { organizationId: c.organizationId, conversationId: id, status: 'proposed' } });
      for (const p of open) await this.close(tx, c, p, 'cancelled', 'copilot.cancelled', {});
      await tx.copilotProposal.deleteMany({ where: { organizationId: c.organizationId, conversationId: id, status: { not: 'running' } } });
      await tx.copilotConversation.deleteMany({ where: { id, organizationId: c.organizationId, userId: me.userId } });
      await audit(tx, c, 'copilot.deleted', 'copilot_conversation', id, {});
      return { deleted: true };
    });
  }

  /**
   * Nightly: conversations whose last message is older than the company's copilot.keep_days go; usage after 2 days;
   * prepared actions nobody confirmed in time are marked expired (audited) and go with their conversation.
   */
  async sweep(now = new Date()) {
    const late = await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.copilotProposal.findMany({ where: { status: 'proposed', expiresAt: { lte: now } }, take: 1000 }));
    // Review 3: a confirm that never finished (the server stopped mid-way): failed an hour after its card expired.
    const stuck = await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.copilotProposal.findMany({ where: { status: 'running', expiresAt: { lte: new Date(now.getTime() - 3_600_000) } }, take: 1000 }));
    for (const p of stuck)
      await this.tenantPrisma.forTenant({ organizationId: p.organizationId, isSuperAdmin: true }, async (tx) => {
        const reason = 'The result is not known. Check the app before you ask again.';
        const n = await tx.copilotProposal.updateMany({ where: { id: p.id, status: 'running' }, data: { status: 'failed', decidedAt: now, reason } });
        if (n.count) await audit(tx, { organizationId: p.organizationId, isSuperAdmin: true, userId: null }, 'copilot.failed', 'copilot_proposal', p.id, { person: p.userId, tool: p.tool, channel: p.channel, title: auditTitle(p), reason });
      });
    for (const p of late)
      await this.tenantPrisma.forTenant({ organizationId: p.organizationId, isSuperAdmin: true }, async (tx) => {
        const n = await tx.copilotProposal.updateMany({ where: { id: p.id, status: 'proposed' }, data: { status: 'expired', decidedAt: now } });
        if (n.count) await audit(tx, { organizationId: p.organizationId, isSuperAdmin: true, userId: null }, 'copilot.expired', 'copilot_proposal', p.id, { person: p.userId, tool: p.tool, channel: p.channel, title: auditTitle(p) });
      });
    return this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      const chats = await tx.$executeRaw`
        DELETE FROM copilot_conversations c
        WHERE c.last_at < ${now}::timestamptz - make_interval(days => COALESCE((
          SELECT CASE WHEN (s.value #>> '{}') ~ '^[0-9]{1,3}$' THEN (s.value #>> '{}')::int END FROM settings s
          WHERE s.organization_id = c.organization_id AND s.key = 'copilot.keep_days' AND s.scope_type = 'tenant' LIMIT 1), 30))`;
      // A proposal's chat is gone: the proposal goes too (its audit rows stay, without the chat).
      const proposals = await tx.$executeRaw`DELETE FROM copilot_proposals p WHERE p.conversation_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM copilot_conversations c WHERE c.id = p.conversation_id)`;
      const usage = await tx.copilotUsage.deleteMany({ where: { day: { lt: new Date(now.getTime() - 2 * 86_400_000) } } });
      return { chats, proposals, usage: usage.count, expired: late.length, stuck: stuck.length };
    });
  }
}

/** The India day and hour (the limits count India hours). */
function istHour(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return { day: ist.toISOString().slice(0, 10), hour: ist.getUTCHours() };
}

const LABEL = new Map<string, string>([...READ_TOOLS.map((t) => [t.name, t.label] as const), ...ACTION_TOOLS.map((t) => [t.name, t.label] as const)]);
const KNOWN = new Set<string>(LABEL.keys());
const READ_NAMES = new Set<string>(READ_TOOLS.map((t) => t.name));

/** PLT-48 columns for each decision. */
const LOG: Record<string, { confirmation: 'Confirmed' | 'Cancelled' | 'Plan approved' | 'Sent to app' | 'Expired'; result: 'Done' | 'Failed' | 'Undone' | 'Not run' }> = {
  'copilot.confirmed': { confirmation: 'Confirmed', result: 'Done' },
  'copilot.failed': { confirmation: 'Confirmed', result: 'Failed' },
  'copilot.cancelled': { confirmation: 'Cancelled', result: 'Not run' },
  'copilot.edited': { confirmation: 'Sent to app', result: 'Not run' },
  'copilot.expired': { confirmation: 'Expired', result: 'Not run' },
  // Part 4: a plan step skipped after an earlier one failed, and one taken back by Undo.
  'copilot.skipped': { confirmation: 'Plan approved', result: 'Not run' },
  'copilot.undone': { confirmation: 'Plan approved', result: 'Undone' },
};

const PLAN_STEP = 'This is a step of a plan: approve, cancel or undo the plan as a whole.';

const DONE_WORDS: Record<string, string> = {
  running: 'This prepared action is already being confirmed.',
  confirmed: 'This prepared action was already confirmed.',
  failed: `This prepared action could not be done; ask ${ASSISTANT_NAME} again.`,
  cancelled: 'This prepared action was cancelled.',
  edited: 'This prepared action was opened in the app instead.',
  expired: `This prepared action expired. Ask ${ASSISTANT_NAME} again, or do it in the app.`,
};

/** Keys in a fixed order, so the same payload always hashes the same. */
const canonical = (v: unknown): unknown => (Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])])) : v);
const payloadHash = (payload: unknown) => createHash('sha256').update(JSON.stringify(canonical(payload))).digest('hex').slice(0, 16);

/** Signed with a key derived from the API's secret: who, the company, the tool, the exact payload and the expiry. */
export function sign(p: { id: string; organizationId: string; userId: string; tool: string; payload: unknown; preview: unknown; expiresAt: Date; planId?: string | null; planStep?: number | null }) {
  // Review 5: the card the person saw is signed too (a hash of it), so neither what runs nor what was shown can change.
  // Part 4: a plan step signs its plan and place too (no key at all for a single card, so its signature is as before).
  const plan = p.planId ? `${p.planId}:${p.planStep}` : undefined;
  return keyedHash('copilot-proposal', JSON.stringify(canonical({ id: p.id, org: p.organizationId, user: p.userId, tool: p.tool, payload: p.payload, preview: payloadHash(p.preview), expiresAt: p.expiresAt.toISOString(), plan })));
}

function verify(p: { id: string; organizationId: string; userId: string; tool: string; payload: Prisma.JsonValue; preview: Prisma.JsonValue; expiresAt: Date; signature: string; planId?: string | null; planStep?: number | null }) {
  const want = Buffer.from(sign(p));
  const got = Buffer.from(p.signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

const previewOf = (p: { preview: Prisma.JsonValue }) => p.preview as unknown as Preview;
/** Audits keep no names or typed words: the card's title without the person's name. */
const auditTitle = (p: { preview: Prisma.JsonValue }) => previewOf(p).auditTitle ?? previewOf(p).title;
/** Where a chat card sends the person: the app, which opens Ask YukthiX (sign-in first; the link decides nothing). */
const askUrl = () => `${(process.env.WEB_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '')}/yx/home?ask=1`;
const editHref = (form: string, id: string) => `${form}${form.includes('?') ? '&' : '?'}copilot=${id}`;

type ProposalRow = Prisma.CopilotProposalGetPayload<object>;

function proposalView(p: ProposalRow) {
  const shown = previewOf(p);
  // Expired is shown as soon as the time passes, before the nightly sweep marks it.
  const status = p.status === 'proposed' && p.expiresAt <= new Date() ? 'expired' : p.status;
  return { id: p.id, tool: p.tool, title: shown.title, changes: shown.changes, dataUsed: shown.dataUsed, status, expiresAt: p.expiresAt, ref: p.resultRef, reason: p.reason };
}

/**
 * Part 4: a plan as the chat shows it (PLT-63 / PLT-64). Each step says what it does, the screen it uses and whether
 * its module can undo it; a step that cannot be undone is "always confirm" and opens its own screen (`href`).
 */
function planView(id: string, steps: ProposalRow[]) {
  const open = steps.some((p) => p.status === 'proposed' && p.expiresAt > new Date());
  const status = steps.some((p) => p.status === 'running') ? 'running' : open ? 'proposed' : steps.every((p) => p.status === 'cancelled') ? 'cancelled' : steps.every((p) => p.status === 'expired' || (p.status === 'proposed' && p.expiresAt <= new Date())) ? 'expired' : 'finished';
  return {
    id,
    status,
    expiresAt: steps[0].expiresAt,
    steps: steps.map((p) => {
      const tool = ACTION_TOOLS.find((t) => t.name === p.tool);
      return { ...proposalView(p), step: p.planStep!, screen: tool?.label ?? 'Action', undoable: Boolean(tool?.undo), href: p.status === 'edited' && tool ? editHref(tool.form, p.id) : null };
    }),
  };
}

function view(c: Prisma.CopilotConversationGetPayload<{ include: { messages: true } }>, proposals: ProposalRow[]) {
  return {
    id: c.id,
    turns: c.turns,
    messages: c.messages.map((m) => ({
      id: m.id,
      role: m.role as 'user' | 'assistant',
      text: m.text,
      outcome: m.outcome,
      // "Data used" (PLT-47): the tools the answer looked at, in words.
      dataUsed: [...new Set((m.tools as unknown as ToolCall[]).filter((t) => !t.refused && READ_NAMES.has(t.name)).map((t) => LABEL.get(t.name)!))],
      // PLT-47: what the copilot prepared in this answer, each with its own Confirm.
      proposals: proposals.filter((p) => p.messageId === m.id && !p.planId).map(proposalView),
      // Part 4: a plan the answer prepared (all its steps share one plan id), approved as a whole.
      plan: ((steps) => (steps.length ? planView(steps[0].planId!, steps) : null))(proposals.filter((p) => p.messageId === m.id && p.planId).sort((x, y) => x.planStep! - y.planStep!)),
      // A how-to answer from YukthiX help: its articles, and its own ids for thumbs and "Send feature request".
      help: helpView((m.tools as unknown as ToolCall[] | null)?.find((t) => t.help)?.help),
    })),
  };
}

function helpView(h: HelpReply | undefined) {
  return h ? { conversationId: h.conversationId, answerId: h.answerId, outcome: h.outcome, sources: h.sources } : null;
}
