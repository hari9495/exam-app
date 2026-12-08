import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { AiApiKeyResolverService, AiNotConfiguredError, PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { bootAdminApp } from './dual-app';
import { EmailService } from '../src/email/email.service';
import { ASK_CLIENT } from '../src/help/assistant/assistant-client';
import { markSteppedUp } from './fixtures/step-up';
import { giveStaffRoles } from './fixtures/staff-roles';

// Ask YukthiX, one bot (founder 8 Dec 2026): the copilot answers how-to questions through the help assistant's own path
// (its grounding, its daily limit, its records for staff review and feature requests) and still prepares actions.
// Never a real model: the company's AI is a scripted fake behind AiApiKeyResolverService; YukthiX help is a stand-in
// ASK_CLIENT. Both quotas count a how-to question: one copilot turn and one help question.
jest.setTimeout(300_000);

describe('Ask YukthiX: one bot for how-to questions and the person\'s own records', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const WORD = `zm${run.replace(/[^a-z0-9]/g, '')}`;
  const server = () => app.getHttpServer();
  const token: Record<string, string> = {};
  const users: Record<string, string> = {};
  let orgA = '';
  let slugA = '';
  let platform = '';
  let planId = '';
  let articleId = '';
  const settingsBefore = new Map<string, string | null>();
  const api = (who: string, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who] ?? who}`);
  type Tx = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const sup = <T>(fn: (tx: Tx) => Promise<T>) => tenantPrisma.forTenant(SUPER, fn);
  const setPlatform = (key: string, value: string) => sup((tx) => tx.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } }));
  const setting = (key: string, value: string) => api('admin', 'put', '/org/settings').send({ key, scopeType: 'tenant', value });
  const ask = (who: string, question: string) => api(who, 'post', '/copilot/ask').send({ question });
  const helpCount = (userId: string) => sup((tx) => tx.assistantDailyCount.findFirst({ where: { userId } })).then((r) => r?.questions ?? 0);
  const credits = () => sup((tx) => tx.aiCreditUsage.count({ where: { organizationId: orgA, source: 'copilot' } }));

  // The company's AI: each call takes the next scripted reply.
  const fake: { prompts: string[]; replies: unknown[] } = { prompts: [], replies: [] };
  const script = (...replies: unknown[]) => {
    fake.prompts = [];
    fake.replies = replies;
  };
  // YukthiX help's stand-in client.
  const queue: Record<string, unknown>[] = [];
  const helpCalls: unknown[] = [];
  const reply = (body: Record<string, unknown>): BetaMessage =>
    ({ id: `msg_${randomUUID()}`, type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(body), citations: null }] }) as unknown as BetaMessage;
  const stub = {
    create: jest.fn(async (params: unknown) => {
      helpCalls.push(params);
      return reply(queue.shift() ?? { answer: 'Not in the help.', sources: [], outcome: 'not_covered' });
    }),
  };

  beforeAll(async () => {
    app = await bootAdminApp((b) =>
      b
        .overrideProvider(EmailService)
        .useValue({ send: jest.fn(async () => ({ success: true })) })
        .overrideProvider(ASK_CLIENT)
        .useValue(stub)
        .overrideProvider(AiApiKeyResolverService)
        .useValue({
          resolve: async () => ({
            ping: async () => undefined,
            generateStructured: async (r: { prompt: string }) => {
              fake.prompts.push(r.prompt);
              if (!fake.replies.length) throw new AiNotConfiguredError('the script ran out');
              return fake.replies.shift();
            },
          }),
        }),
    );
    prisma = app.get(PrismaService);
    tenantPrisma = app.get(TenantPrismaService);
    platform = (await prisma.organization.findFirstOrThrow({ where: { isPlatform: true }, select: { id: true } })).id;
    for (const key of ['help.assistant.daily_questions', 'help.assistant.model']) settingsBefore.set(key, (await sup((tx) => tx.platformSetting.findUnique({ where: { key } })))?.value ?? null);
    await setPlatform('help.assistant.model', 'claude-opus-5-5');
    await setPlatform('help.assistant.daily_questions', '50');
    const passwordHash = await argon2.hash(PASSWORD);
    planId = (await prisma.plan.create({ data: { name: `askm-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1000, proctoringMinutesLimit: 1 } })).id;
    slugA = `askm-a-${run}`;
    orgA = (await prisma.organization.create({ data: { name: `Merged Foods ${run}`, slug: slugA, planId } })).id;
    for (const [who, role] of [['admin', 'org_admin'], ['emp', 'panel'], ['other', 'panel']] as const) {
      const email = `${who}-${run}@askm.test`;
      users[who] = (await tenantPrisma.forTenant({ organizationId: orgA, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: orgA, email, name: `Person ${who}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: slugA, email, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await markSteppedUp(tenantPrisma, token.admin!);
    const staffEmail = `staff-${run}@platform.test`;
    users.staff = (await sup((tx) => tx.user.create({ data: { email: staffEmail, name: 'Staff Merged', passwordHash, role: 'super_admin', organizationId: null } }))).id;
    await giveStaffRoles(users.staff);
    token.staff = (await request(server()).post('/api/v1/auth/platform/login').send({ email: staffEmail, password: PASSWORD }).expect(200)).body.accessToken;
    // One approved YukthiX help article, for the assistant.
    await tenantPrisma.forTenant({ organizationId: platform, isSuperAdmin: false }, async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
      const space = await tx.sdKbSpace.upsert({ where: { organizationId_slug: { organizationId: platform, slug: 'yukthix-help' } }, create: { organizationId: platform, slug: 'yukthix-help', name: 'YukthiX help', audience: 'public', languages: ['en'] }, update: {} });
      const top = (await tx.sdKbArticle.aggregate({ where: { organizationId: platform }, _max: { number: true } }))._max.number ?? 0;
      articleId = (await tx.sdKbArticle.create({ data: { organizationId: platform, spaceId: space.id, number: top + 1, slug: `askm-${run}`, audience: 'public', state: 'published', title: `Fix a missed ${WORD}`, bodyText: `To fix a missed ${WORD}: open Attendance and press Fix.`, assistantUse: true, publishedVersion: 1, publishedAt: new Date() } })).id;
    });
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant({ organizationId: platform, isSuperAdmin: false }, async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
        await tx.sdKbArticle.deleteMany({ where: { id: articleId } });
      })
      .catch(() => undefined);
    await sup(async (tx) => {
      const defaults: Record<string, string> = { 'help.assistant.daily_questions': '50', 'help.assistant.model': 'claude-opus-5-5' };
      for (const [key, value] of settingsBefore) await tx.platformSetting.update({ where: { key }, data: { value: value ?? defaults[key]! } });
      const u = Object.values(users);
      await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
      await tx.session.deleteMany({ where: { userId: { in: u } } });
      await tx.organization.deleteMany({ where: { id: orgA } });
      await tx.user.deleteMany({ where: { id: users.staff } });
    }).catch((e: Error) => console.warn(`cleanup: ${e.message}`));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  let helpConversation = '';
  it('company AI off: still on for how-to questions; a grounded answer from YukthiX help, no company model call, both counters', async () => {
    const state = (await api('emp', 'get', '/copilot').expect(200)).body;
    expect(state).toMatchObject({ on: true, mode: 'help', reason: expect.stringMatching(/has not switched on Ask YukthiX/), provider: null });
    script();
    queue.push({ answer: 'Open Attendance, tap the day and press Fix.', sources: ['A1'], outcome: 'answered' });
    const before = await credits();
    const out = (await ask('emp', `How do I fix a missed ${WORD}?`).expect(200)).body;
    expect(out).toMatchObject({ outcome: 'answered', remaining: { hour: 29, day: 149 } });
    const answer = out.conversation.messages.at(-1);
    expect(answer).toMatchObject({ role: 'assistant', text: 'Open Attendance, tap the day and press Fix.', help: { outcome: 'answered', sources: [{ title: `Fix a missed ${WORD}`, href: expect.stringContaining(`askm-${run}`) }] } });
    expect(fake.prompts).toHaveLength(0);
    expect(await credits()).toBe(before);
    expect(await helpCount(users.emp!)).toBe(1);
    // It lands in the help assistant's own records (staff review, thumbs), for this person only.
    const saved = await sup((tx) => tx.assistantMessage.findFirst({ where: { id: answer.help.answerId } }));
    expect(saved).toMatchObject({ userId: users.emp, role: 'assistant', outcome: 'answered' });
    await api('emp', 'put', `/help/assistant/answers/${answer.help.answerId}/feedback`).send({ value: 'down' }).expect(200);
    await api('other', 'put', `/help/assistant/answers/${answer.help.answerId}/feedback`).send({ value: 'up' }).expect(404);
    helpConversation = answer.help.conversationId;
  });

  it('something YukthiX does not do: a feature request from the answer, once; negative: not from another person', async () => {
    queue.push({ answer: 'YukthiX does not book meeting rooms yet.', sources: [], outcome: 'feature_request' });
    const out = (await ask('emp', `Can YukthiX book ${WORD} rooms?`).expect(200)).body;
    const h = out.conversation.messages.at(-1).help;
    expect(h).toMatchObject({ outcome: 'feature_request' });
    expect(h.conversationId).not.toBe(helpConversation);
    await api('other', 'post', `/help/assistant/conversations/${h.conversationId}/feature-request`).send({ title: `Can YukthiX book ${WORD} rooms?` }).expect(404);
    await api('emp', 'post', `/help/assistant/conversations/${h.conversationId}/feature-request`).send({ title: `Can YukthiX book ${WORD} rooms?` }).expect(201);
    await api('emp', 'post', `/help/assistant/conversations/${h.conversationId}/feature-request`).send({ title: `Again ${WORD}` }).expect(409);
  });

  it('company AI on: the model routes a how-to question to help; its grounded reply is the answer with no second call', async () => {
    await setting('copilot.enabled', 'on').expect(200);
    expect((await api('emp', 'get', '/copilot').expect(200)).body).toMatchObject({ on: true, mode: 'full' });
    script({ kind: 'tool', tool: 'help.how_to', args: { question: `Where do I fix a missed ${WORD}?` } }, { kind: 'answer', answer: 'should not be asked' });
    queue.push({ answer: 'Attendance, then Fix on the day.', sources: ['A1'], outcome: 'answered' });
    const help = await helpCount(users.emp!);
    const before = await credits();
    const out = (await ask('emp', `Where do I fix a missed ${WORD}?`).expect(200)).body;
    expect(out.conversation.messages.at(-1)).toMatchObject({ text: 'Attendance, then Fix on the day.', help: { outcome: 'answered', sources: [{ title: `Fix a missed ${WORD}` }] } });
    expect(fake.prompts).toHaveLength(1);
    expect(fake.replies).toHaveLength(1);
    expect(await credits()).toBe(before + 1);
    expect(await helpCount(users.emp!)).toBe(help + 1);
    // The prompt offers the tool and says how-to questions go to it; the old "use the Help tab" line is gone.
    expect(fake.prompts[0]).toContain('help.how_to');
    expect(fake.prompts[0]).not.toContain('in the Help tab');
  });

  it("a question about the person's own records still goes through the company's AI, never to help (cards: copilot-2)", async () => {
    const help = await helpCount(users.emp!);
    script({ kind: 'tool', tool: 'leave.balance' }, { kind: 'answer', answer: 'You have no leave types set up yet.' });
    const out = (await ask('emp', 'How much leave do I have?').expect(200)).body;
    expect(out.conversation.messages.at(-1)).toMatchObject({ text: 'You have no leave types set up yet.', help: null });
    expect(fake.prompts).toHaveLength(2);
    expect(await helpCount(users.emp!)).toBe(help);
  });

  it("limits: help's daily questions used up gives the copilot turn back and says so; the hour's limit still holds", async () => {
    await setting('copilot.enabled', 'off').expect(200);
    await setPlatform('help.assistant.daily_questions', String(await helpCount(users.emp!)));
    const before = (await api('emp', 'get', '/copilot').expect(200)).body.remaining;
    const out = (await ask('emp', `How do I ${WORD} again?`).expect(200)).body;
    expect(out.outcome).toBe('limit');
    expect(out.remaining).toEqual(before);
    await setPlatform('help.assistant.daily_questions', '50');
    await setting('copilot.turns_per_hour', '10').expect(200);
    await sup((tx) => tx.copilotUsage.updateMany({ where: { userId: users.emp }, data: { turns: 10 } }));
    expect((await ask('emp', 'One more?').expect(429)).body.message).toMatch(/asked 10 questions this hour/);
    await sup((tx) => tx.copilotUsage.deleteMany({ where: { userId: users.emp } }));
  });

  it('negative: no help answers and no company AI: off, with why; nothing asked', async () => {
    const service = app.get((await import('../src/help/assistant/assistant.service')).AssistantService) as unknown as { client: unknown };
    const real = service.client;
    service.client = null;
    try {
      expect((await api('emp', 'get', '/copilot').expect(200)).body).toMatchObject({ on: false });
      const calls = helpCalls.length;
      await ask('emp', 'How do I apply leave?').expect(409);
      expect(helpCalls.length).toBe(calls);
    } finally {
      service.client = real;
    }
  });

  it('negative: refused for YukthiX staff and while someone acts as the person', async () => {
    await api('staff', 'get', '/copilot').expect(403);
    await api('staff', 'post', '/copilot/ask').send({ question: 'How do I apply leave?' }).expect(403);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.emp}`).expect(200)).body.accessToken as string;
    await api(acting, 'get', '/copilot').expect(403);
    await api(acting, 'post', '/copilot/ask').send({ question: 'How do I apply leave?' }).expect(403);
  });
});
