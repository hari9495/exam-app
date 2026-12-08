import { ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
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
import { LIMITS, argsHash, buildPrompt, checkArgs, parseStep, resultText, stepTool } from './copilot-core';
import { READ_TOOLS, type ReadTool, type ToolServices } from './copilot-tools';
import { PROVIDERS_DEFAULT, PROVIDERS_KEY, parseProviders, providerHost } from './copilot-settings';

/** The signed-in person (their own session: refused while acting for someone else or in a support session). */
export type Me = CompanyContext & { userId: string };

type Outcome = 'answered' | 'limit' | 'refused' | 'error';
type ToolCall = { name: string; argsHash: string; rows: number; refused?: string };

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
 */
@Injectable()
export class CopilotService {
  private readonly logger = new Logger(CopilotService.name);
  private readonly services: ToolServices;

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly ai: AiInvocationService,
    leave: LeaveService,
    attendance: AttendanceService,
    engine: ApprovalsEngine,
    policies: PoliciesService,
  ) {
    this.services = { leave, attendance, engine, policies };
  }

  /** Section 8: never while acting for someone else, never in a support session. */
  static assertOwn(user: { impersonatorUserId?: string | null; actingSuperAdmin?: boolean | null; supportSessionId?: string | null }) {
    if (user.impersonatorUserId || user.actingSuperAdmin || user.supportSessionId) throw new ForbiddenException('The copilot answers only in your own session, never while acting for someone else.');
  }

  private async approved(): Promise<Map<string, string>> {
    const raw = (await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.platformSetting.findUnique({ where: { key: PROVIDERS_KEY } })))?.value;
    const r = parseProviders(raw ?? PROVIDERS_DEFAULT);
    return 'error' in r ? (parseProviders(PROVIDERS_DEFAULT) as { value: Map<string, string> }).value : r.value;
  }

  /** On for the company, and its AI provider on YukthiX's approved list (in India when the company asks for India only). */
  private async availability(tx: Tx, c: CompanyContext): Promise<Availability> {
    if ((await companySetting(tx, c, 'copilot.enabled')) !== 'on') return { on: false, reason: 'Your company has not switched the copilot on. A System Admin can, in Settings › AI.' };
    const org = await tx.organization.findUnique({ where: { id: c.organizationId }, select: { aiProvider: true, aiBaseUrl: true } });
    const host = org ? providerHost(org) : null;
    const region = host ? (await this.approved()).get(host) : undefined;
    if (!host || !region) return { on: false, reason: "Your company's AI provider is not on YukthiX's list of approved providers (no training on your data), so the copilot is off." };
    if ((await companySetting(tx, c, 'copilot.india_only')) === 'on' && region !== 'IN') return { on: false, reason: 'Your company allows only AI providers that process in India, and its provider does not. The copilot is off until one does.' };
    return { on: true, provider: { host, region } };
  }

  private async limits(tx: Tx, c: CompanyContext) {
    return { hour: Number(await companySetting(tx, c, 'copilot.turns_per_hour')), day: Number(await companySetting(tx, c, 'copilot.turns_per_day')) };
  }

  /** The read tools this person has now: a module switched off removes its tools. */
  private async tools(tx: Tx, c: CompanyContext): Promise<ReadTool[]> {
    const off = await modulesOff(tx, c.organizationId);
    return READ_TOOLS.filter((t) => !off.includes(moduleOfPath(t.path) ?? ''));
  }

  async state(me: Me) {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const a = await this.availability(tx, c);
      const limits = await this.limits(tx, c);
      const used = await this.used(tx, me.userId);
      const last = await tx.copilotConversation.findFirst({ where: { organizationId: c.organizationId, userId: me.userId }, orderBy: { lastAt: 'desc' }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
      return {
        on: a.on,
        reason: a.on ? null : a.reason,
        provider: a.on ? a.provider : null,
        keepDays: Number(await companySetting(tx, c, 'copilot.keep_days')),
        limits,
        remaining: { hour: Math.max(0, limits.hour - used.hour), day: Math.max(0, limits.day - used.day) },
        conversation: a.on && last ? view(last) : null,
      };
    });
  }

  private async used(tx: Tx, userId: string) {
    const { day, hour } = istHour();
    const rows = await tx.copilotUsage.findMany({ where: { userId, day: new Date(`${day}T00:00:00Z`) } });
    return { hour: rows.find((r) => r.hour === hour)?.turns ?? 0, day: rows.reduce((n, r) => n + r.turns, 0) };
  }

  /** One question: counted against the hour and the day, answered through the read tools, both kept in the chat. */
  async ask(me: Me, question: string, conversationId?: string) {
    const started = Date.now();
    const { day, hour } = istHour();
    const prep = await inCompany(this.tenantPrisma, me, async (tx, c) => {
      const a = await this.availability(tx, c);
      if (!a.on) throw new ConflictException(a.reason);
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
      return { conversation, tools: await this.tools(tx, c), history: earlier.reverse().map((m) => ({ role: m.role as 'user' | 'assistant', text: m.text })) };
    });

    const key = `${me.organizationId}:${me.userId}`;
    if ((running.get(key) ?? 0) >= LIMITS.atOnce) {
      await this.giveBack(me, day, hour);
      throw new HttpException(`The copilot answers ${LIMITS.atOnce} of your questions at a time. Wait for an answer, then ask again.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    running.set(key, (running.get(key) ?? 0) + 1);
    let turn: { text: string; outcome: Outcome; calls: ToolCall[]; credits: number };
    try {
      turn = await this.turn(me, question, prep.tools, prep.history, prep.conversation?.id ?? null, started);
    } catch (e) {
      // Credits used up (402) on the first call: nothing was spent; the turn is given back and the panel says so.
      await this.giveBack(me, day, hour);
      throw e;
    } finally {
      const n = (running.get(key) ?? 1) - 1;
      if (n > 0) running.set(key, n);
      else running.delete(key);
    }
    if (turn.outcome === 'error' && !turn.credits) await this.giveBack(me, day, hour);

    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      // Review 5: deleted or filled (another tab) while this turn ran: the answer goes into a new conversation.
      // The count goes up in one statement, only below the cap, so two turns at 39 cannot both land in it.
      const bumped = prep.conversation ? await tx.copilotConversation.updateMany({ where: { id: prep.conversation.id, organizationId: c.organizationId, userId: me.userId, turns: { lt: LIMITS.turnsPerConversation } }, data: { lastAt: new Date(), turns: { increment: 1 } } }) : { count: 0 };
      const conversation = bumped.count ? { id: prep.conversation!.id } : await tx.copilotConversation.create({ data: { organizationId: c.organizationId, userId: me.userId, channel: 'web', turns: 1 } });
      await tx.copilotMessage.create({ data: { organizationId: c.organizationId, userId: me.userId, conversationId: conversation.id, role: 'user', text: question } });
      const saved = await tx.copilotMessage.create({ data: { organizationId: c.organizationId, userId: me.userId, conversationId: conversation.id, role: 'assistant', text: turn.text, outcome: turn.outcome, credits: turn.credits, tools: turn.calls as unknown as Prisma.InputJsonValue } });
      const done = await tx.copilotConversation.findUniqueOrThrow({ where: { id: conversation.id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
      // Section 7: who, the channel, the credits and the tools by name and count; never the question or the answer.
      const byName: Record<string, number> = {};
      for (const t of turn.calls.filter((x) => !x.refused)) byName[t.name] = (byName[t.name] ?? 0) + 1;
      await audit(tx, c, 'copilot.turn', 'copilot_conversation', conversation.id, { channel: 'web', outcome: turn.outcome, credits: turn.credits, tools: byName, refused: turn.calls.filter((x) => x.refused).map((x) => x.name) });
      for (const t of turn.calls.filter((x) => !x.refused)) await audit(tx, c, 'copilot.read', 'copilot_conversation', conversation.id, { tool: t.name, rows: t.rows });
      const used = await this.used(tx, me.userId);
      const limits = await this.limits(tx, c);
      return { answerId: saved.id, outcome: turn.outcome, remaining: { hour: Math.max(0, limits.hour - used.hour), day: Math.max(0, limits.day - used.day) }, conversation: view(done) };
    });
  }

  /** The step loop (section 6): at most 6 look-ups, then an answer; 60 seconds; every reply checked before use. */
  private async turn(me: Me, question: string, tools: ReadTool[], history: { role: 'user' | 'assistant'; text: string }[], conversationId: string | null, started: number) {
    const ctx: TenantContext & { organizationId: string; userId: string } = me;
    const today = todayIst();
    const names = tools.map((t) => t.name);
    const lookups: { source: string; text: string }[] = [];
    const calls: ToolCall[] = [];
    let credits = 0;
    const done = (text: string, outcome: Outcome) => ({ text, outcome, calls, credits });
    for (let step = 0; step <= LIMITS.toolCalls; step++) {
      if (Date.now() - started > LIMITS.seconds * 1000) return done('That took too long to look up. Ask a narrower question.', 'limit');
      let raw: unknown;
      try {
        raw = await this.ai.run(me, { source: 'copilot', sourceId: conversationId }, (p) => p.generateStructured({ modelTier: 'standard', maxTokens: 4000, prompt: buildPrompt({ today, tools, history, lookups, question }), tool: stepTool(names) }));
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
      const tool = tools.find((t) => t.name === s.name);
      const checked = tool ? checkArgs(tool.args, s.args) : { error: 'not a tool you may use' };
      if (!tool || 'error' in checked) {
        // Section 6: a tool outside the person's allow-list, or arguments that do not match: refused and counted.
        // Review 2: the audit keeps a name the model chose only when it is a real tool; anything else is 'unknown'.
        const name = KNOWN.has(s.name) ? s.name : 'unknown';
        calls.push({ name, argsHash: '', rows: 0, refused: 'error' in checked ? checked.error : 'refused' });
        lookups.push({ source: `refusal for ${name}`, text: `Refused: ${'error' in checked ? checked.error : 'refused'}. Only the listed tools, with their listed arguments.` });
        continue;
      }
      try {
        const r = await tool.run(this.services, ctx, checked.args, today);
        calls.push({ name: tool.name, argsHash: argsHash(checked.args), rows: r.rows });
        lookups.push({ source: `tool ${tool.name} returned`, text: resultText(r.data) });
      } catch (e) {
        // The service's own refusal (no employee record, not found) in its words; the model says it could not look it up.
        calls.push({ name: tool.name, argsHash: argsHash(checked.args), rows: 0 });
        lookups.push({ source: `tool ${tool.name} returned`, text: resultText({ error: e instanceof HttpException ? e.message : 'could not look this up' }) });
      }
    }
    return done(`I stopped after ${LIMITS.toolCalls} look-ups. Ask a narrower question.`, 'limit');
  }

  private async giveBack(me: Me, day: string, hour: number) {
    await inCompany(this.tenantPrisma, me, (tx) => tx.$executeRaw`UPDATE copilot_usage SET turns = turns - 1 WHERE user_id = ${me.userId}::uuid AND day = ${day}::date AND hour = ${hour}::smallint AND turns > 0`);
  }

  /** The person deletes one of their own conversations (section 5), at any time. */
  async remove(me: Me, id: string) {
    return inCompany(this.tenantPrisma, me, async (tx, c) => {
      const n = await tx.copilotConversation.deleteMany({ where: { id, organizationId: c.organizationId, userId: me.userId } });
      if (!n.count) throw new NotFoundException('No such conversation.');
      await audit(tx, c, 'copilot.deleted', 'copilot_conversation', id, {});
      return { deleted: true };
    });
  }

  /** Nightly: conversations whose last message is older than the company's copilot.keep_days go; usage after 2 days. */
  async sweep(now = new Date()) {
    return this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      const chats = await tx.$executeRaw`
        DELETE FROM copilot_conversations c
        WHERE c.last_at < ${now}::timestamptz - make_interval(days => COALESCE((
          SELECT CASE WHEN (s.value #>> '{}') ~ '^[0-9]{1,3}$' THEN (s.value #>> '{}')::int END FROM settings s
          WHERE s.organization_id = c.organization_id AND s.key = 'copilot.keep_days' AND s.scope_type = 'tenant' LIMIT 1), 30))`;
      const usage = await tx.copilotUsage.deleteMany({ where: { day: { lt: new Date(now.getTime() - 2 * 86_400_000) } } });
      return { chats, usage: usage.count };
    });
  }
}

/** The India day and hour (the limits count India hours). */
function istHour(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return { day: ist.toISOString().slice(0, 10), hour: ist.getUTCHours() };
}

const LABEL = new Map(READ_TOOLS.map((t) => [t.name, t.label]));
const KNOWN = new Set(READ_TOOLS.map((t) => t.name));

function view(c: Prisma.CopilotConversationGetPayload<{ include: { messages: true } }>) {
  return {
    id: c.id,
    turns: c.turns,
    messages: c.messages.map((m) => ({
      id: m.id,
      role: m.role as 'user' | 'assistant',
      text: m.text,
      outcome: m.outcome,
      // "Data used" (PLT-47): the tools the answer looked at, in words.
      dataUsed: [...new Set((m.tools as unknown as ToolCall[]).filter((t) => !t.refused && LABEL.has(t.name)).map((t) => LABEL.get(t.name)!))],
    })),
  };
}
