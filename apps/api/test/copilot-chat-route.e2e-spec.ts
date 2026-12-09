process.env.APPROVAL_CHANNELS = 'dev-fake';
process.env.DESK_CHANNELS = 'dev-fake';
process.env.REDIS_URL = process.env.E2E_REDIS_URL ?? 'redis://localhost:6379/15';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { AiApiKeyResolverService, AiNotConfiguredError, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { mountInboundMsgBody } from '../src/service-desk/esm3.controller';
import { HANDOFF, signYukthix } from '../src/service-desk/messaging';
import { FakeMsgTransport, MessagingService } from '../src/service-desk/messaging.service';
import { markSteppedUp } from './fixtures/step-up';

// Answer 3220 (founder, chat routing) end to end, against the real database and Redis, with a scripted fake model and
// the dev message transport: a linked person's Teams / WhatsApp message goes to Ask YukthiX first; when it cannot help,
// or the person asks for a human, the reply carries one "Raise a help desk request" button whose tap makes exactly one
// desk request from the original message. A company with Ask YukthiX off keeps today's desk path; unlinked senders are
// still not taken; company B never reaches company A's waiting hand-off.

jest.setTimeout(300_000);

describe('Answer 3220: chat messages go to Ask YukthiX first, the help desk on request', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let fake: FakeMsgTransport;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'emp2' | 'adminB' | 'empB';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const lines: Record<string, { path: string; secret: string }> = {};
  const model: { prompts: string[]; replies: unknown[] } = { prompts: [], replies: [] };
  const script = (...replies: unknown[]) => {
    model.prompts = [];
    model.replies = replies;
  };
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(app.getHttpServer())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const hook = (line: string, body: object) => {
    const raw = JSON.stringify(body);
    const ts = String(Math.floor(Date.now() / 1000));
    return request(app.getHttpServer()).post(`/api/v1${lines[line].path}`).set('content-type', 'application/json').set('x-yukthix-timestamp', ts).set('x-yukthix-signature', signYukthix(lines[line].secret, ts, Buffer.from(raw))).send(raw);
  };
  const msg = (from: string, text: string, action?: string) => ({ id: `m-${randomUUID()}`, from, text, at: Date.now(), ...(action ? { action } : {}) });
  const phone = `+9198${String(parseInt(run.slice(0, 6), 16) % 1e6).padStart(6, '0')}01`;
  const teamsA = `aad-emp-${run}`;
  const teamsB = `aad-empb-${run}`;
  const lastTo = (to: string) => fake.sent.filter((x) => x.to === to).at(-1)!;
  type Tx = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const tickets = (o: string) =>
    tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, async (tx: Tx) => {
      await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
      const ts = await tx.sdTicket.findMany({ where: { organizationId: o } });
      const ms = await tx.sdTicketMessage.findMany({ where: { organizationId: o, ticketId: { in: ts.map((t) => t.id) } } });
      return ts.map((t) => ({ ...t, messages: ms.filter((m) => m.ticketId === t.id) }));
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .overrideProvider(AiApiKeyResolverService)
      .useValue({
        resolve: async () => ({
          ping: async () => undefined,
          generateStructured: async (r: { prompt: string }) => {
            model.prompts.push(r.prompt);
            if (!model.replies.length) throw new AiNotConfiguredError('the script ran out');
            return model.replies.shift();
          },
        }),
      })
      .compile();
    app = moduleRef.createNestApplication();
    mountInboundMsgBody(app);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    fake = moduleRef.get(MessagingService).transport as FakeMsgTransport;

    ids.plan = (await prisma.plan.create({ data: { name: `route-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1000, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `Route Org ${k}`, slug: `route-${k.toLowerCase()}-${run}`, planId: ids.plan } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const [who, k, role] of [['admin', 'A', 'org_admin'], ['emp', 'A', 'panel'], ['emp2', 'A', 'panel'], ['adminB', 'B', 'org_admin'], ['empB', 'B', 'panel']] as [Who, 'A' | 'B', string][]) {
      const o = org[k].id;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@route-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(app.getHttpServer()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@route-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await markSteppedUp(tenantPrisma, token.admin);
    await markSteppedUp(tenantPrisma, token.adminB);
    ids.desk = (await api('admin', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id;
    ids.deskB = (await api('adminB', 'post', '/desk/desks').send({ name: 'B IT', key: 'BIT', kind: 'it' }).expect(201)).body.id;
    for (const [k, desk, who] of [['teams', ids.desk, 'admin'], ['whatsapp', ids.desk, 'admin'], ['teamsB', ids.deskB, 'adminB']] as [string, string, Who][]) {
      const r = (await api(who, 'post', `/desk/desks/${desk}/msg-channels`).send({ kind: k.replace(/B$/, ''), name: `${k} line`, templates: {} }).expect(201)).body;
      lines[k] = { path: new URL(r.webhookUrl).pathname.replace('/api/v1', ''), secret: r.secret };
    }
    // Company A has Ask YukthiX on (with the fake model's key); company B leaves it off.
    await api('admin', 'put', '/org/settings').send({ key: 'copilot.enabled', scopeType: 'tenant', value: 'on' }).expect(200);
    await api('emp', 'post', '/workflow/channel-links').send({ provider: 'teams', externalRef: teamsA }).expect(201);
    await api('empB', 'post', '/workflow/channel-links').send({ provider: 'teams', externalRef: teamsB }).expect(201);
    const { code } = (await api('emp2', 'post', '/desk/my/messaging/join').send({ kind: 'whatsapp' }).expect(200)).body;
    await hook('whatsapp', msg(phone, `JOIN ${code}`)).expect(200);
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await app?.close();
  });

  it('a linked person asks in Teams: Ask YukthiX answers, no desk request, no button', async () => {
    script({ kind: 'answer', answer: 'The holiday list is under Time, then Holidays.' });
    expect((await hook('teams', msg(teamsA, 'Where is the holiday list?')).expect(200)).body.taken).toBe(1);
    expect(model.prompts[0]).toContain('Where is the holiday list?');
    const out = lastTo(teamsA);
    expect(out.text).toContain('The holiday list is under Time, then Holidays.');
    expect(out.button).toBeNull();
    expect(await tickets(org.A.id)).toHaveLength(0);
  });

  it('"talk to a person": no model call, one button; the tap makes exactly one request with the original message', async () => {
    script();
    await hook('teams', msg(teamsA, 'I want to talk to a person, my laptop screen is cracked')).expect(200);
    expect(model.prompts).toHaveLength(0);
    const offer = lastTo(teamsA);
    expect(offer.button).toMatchObject({ title: 'Raise a help desk request' });
    expect(offer.button!.id.startsWith(`${HANDOFF}:`)).toBe(true);
    expect(await tickets(org.A.id)).toHaveLength(0);
    // The tap: one request, from the original words, on this desk and channel; the usual acknowledgement.
    await hook('teams', msg(teamsA, 'Raise a help desk request', offer.button!.id)).expect(200);
    const made = await tickets(org.A.id);
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ deskId: ids.desk, channel: 'teams' });
    expect(made[0].messages.map((x) => x.bodyText).join(' ')).toContain('my laptop screen is cracked');
    expect(lastTo(teamsA).text).toContain(`We made request ${made[0].number}`);
    // Negative: a second tap (a new delivery of the same button) makes nothing more.
    await hook('teams', msg(teamsA, 'Raise a help desk request', offer.button!.id)).expect(200);
    expect(await tickets(org.A.id)).toHaveLength(1);
    expect(lastTo(teamsA).text).toContain('already raised');
    // Negative: a made-up token makes nothing.
    await hook('teams', msg(teamsA, 'Raise a help desk request', `${HANDOFF}:not-a-real-token`)).expect(200);
    expect(await tickets(org.A.id)).toHaveLength(1);
  });

  it('when Ask YukthiX cannot help (the model fails), the reply offers the button; WhatsApp gets the short title', async () => {
    script();
    await hook('whatsapp', msg(phone, 'Can you fix my VPN?')).expect(200);
    expect(model.prompts.length).toBeGreaterThan(0);
    const offer = lastTo(phone);
    expect(offer.text).toContain('could not help');
    expect(offer.button).toMatchObject({ title: 'Raise a request' });
    const before = (await tickets(org.A.id)).length;
    await hook('whatsapp', msg(phone, 'Raise a request', offer.button!.id)).expect(200);
    const after = await tickets(org.A.id);
    expect(after).toHaveLength(before + 1);
    expect(after.find((t) => t.channel === 'whatsapp')!.messages.map((x) => x.bodyText).join(' ')).toContain('Can you fix my VPN?');
  });

  it('a company with Ask YukthiX off keeps the desk path: a request at once, no model call', async () => {
    script();
    await hook('teamsB', msg(teamsB, 'Printer on floor 2 is jammed')).expect(200);
    expect(model.prompts).toHaveLength(0);
    const made = await tickets(org.B.id);
    expect(made).toHaveLength(1);
    expect(lastTo(teamsB).text).toContain(`We made request ${made[0].number}`);
    expect(lastTo(teamsB).button).toBeNull();
  });

  it('an unlinked sender is still not taken: no model call, no request, nothing sent', async () => {
    script();
    const sent = fake.sent.length;
    const before = (await tickets(org.A.id)).length;
    expect((await hook('teams', msg(`aad-stranger-${run}`, 'talk to a person')).expect(200)).body.taken).toBe(0);
    expect(model.prompts).toHaveLength(0);
    expect(await tickets(org.A.id)).toHaveLength(before);
    expect(fake.sent.length).toBe(sent);
  });

  it('company B: never reaches company A’s waiting hand-off', async () => {
    script();
    await hook('teams', msg(teamsA, 'Please raise a ticket for a new mouse')).expect(200);
    const offer = lastTo(teamsA);
    const a = (await tickets(org.A.id)).length;
    const b = (await tickets(org.B.id)).length;
    // B's linked person taps A's button on B's line: nothing in either company.
    await hook('teamsB', msg(teamsB, 'Raise a help desk request', offer.button!.id)).expect(200);
    expect(await tickets(org.A.id)).toHaveLength(a);
    expect(await tickets(org.B.id)).toHaveLength(b);
    expect(lastTo(teamsB).text).toContain('already raised');
    // A's own tap still works afterwards: B's try did not use it up.
    await hook('teams', msg(teamsA, 'Raise a help desk request', offer.button!.id)).expect(200);
    expect(await tickets(org.A.id)).toHaveLength(a + 1);
  });
});
