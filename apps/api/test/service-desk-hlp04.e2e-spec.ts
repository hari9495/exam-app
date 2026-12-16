process.env.SD_SCANNER = 'dev-fake';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { AiNotConfiguredError, BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AiInvocationService } from '../src/ai/ai-invocation.service';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';
import { addMonthsIso } from '../src/service-desk/kb.service';
import { OtpService } from '../src/auth/otp.service';

// HLP-04 Knowledge base editor (Helpdesk design wiring, round 4), end to end against the real database (forced RLS, app
// role): the design's "Also suggest for these words" (keywords, found by search) and "Use in assistant answers", and
// "Mark reviewed" on a review-due article. Positive and negative: the employee, a knowledge author (agent), a publisher
// (lead), a desk admin (reads only), another company, bad input, a stale version.
describe('Service Desk HLP-04 Knowledge base editor: keywords, assistant use, mark reviewed', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const fakeBlobs = createFakeBlobStorage();
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'agent' | 'lead' | 'deskAdmin' | 'divya' | 'agentB';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'patch' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asA = (): TenantContext => ({ organizationId: org.A.id, isSuperAdmin: false, userId: null });
  const article = async (who: Who = 'agent') => (await api(who, 'get', `/desk/kb/articles/${ids.art}`).expect(200)).body as { version: number; keywords: string | null; assistantUse: boolean; reviewDueOn: string | null; state: string; pages: string[] };
  const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

  // Answer 3310 (7): the AI is faked; `aiMode` says whether it answers, is not set up, or sends nothing.
  let aiMode: 'ok' | 'not_set_up' | 'empty' = 'ok';
  const aiPrompts: string[] = [];
  const fakeAi = {
    run: async (_c: unknown, _o: unknown, fn: (p: unknown) => Promise<unknown>) => {
      if (aiMode === 'not_set_up') throw new AiNotConfiguredError('no key');
      return fn({ generateStructured: async (q: { prompt: string }) => (aiPrompts.push(q.prompt), aiMode === 'empty' ? {} : { summary: '  Connect to the office VPN with the app, then sign in.  ' }) });
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AiInvocationService)
      .useValue(fakeAi)
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn().mockResolvedValue({ success: true }) })
      .overrideProvider(BlobStorageService)
      .useValue(fakeBlobs)
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);

    planId = (await prisma.plan.create({ data: { name: `hlp04-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `HLP04 Org ${k}`, slug: `hlp04-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const profile = async (o: string, key: string) =>
      (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${key}-${run}-${randomUUID().slice(0, 4)}`, permissionsJson: JSON.stringify(ROLE_TEMPLATES.find((t) => t.key === key)!.permissions) } }))).id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['agent', 'A', 'panel', 'desk_agent'],
      ['lead', 'A', 'panel', 'desk_lead'],
      ['deskAdmin', 'A', 'panel', 'desk_admin'],
      ['divya', 'A', 'panel', null],
      ['agentB', 'B', 'panel', 'desk_agent'],
    ];
    for (const [who, k, role, tpl] of roster) {
      const o = org[k].id;
      const permissionProfileId = tpl ? await profile(o, tpl) : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}-${run}@hlp04.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@hlp04.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const p = await tx.person.create({ data: { organizationId: org.A.id, givenName: 'Divya', primaryEmail: `divya-${run}@hlp04.test` } });
      await tx.personRole.create({ data: { organizationId: org.A.id, personId: p.id, roleType: 'login', sourceTable: 'users', sourceId: users.divya, startOn: new Date('2026-01-01') } });
    });
    ids.desk = (await api('adminA', 'post', '/desk/desks').send({ name: 'IT help desk', key: 'IT', kind: 'it' }).expect(201)).body.id;
    for (const [who, role] of [['agent', 'agent'], ['lead', 'lead'], ['deskAdmin', 'admin']] as const) await api('adminA', 'post', `/desk/desks/${ids.desk}/members`).send({ userId: users[who], role }).expect(201);
    const deskB = (await api('adminB', 'post', '/desk/desks').send({ name: 'B IT', key: 'BIT', kind: 'it' }).expect(201)).body.id;
    await api('adminB', 'post', `/desk/desks/${deskB}/members`).send({ userId: users.agentB, role: 'agent' }).expect(201);
    ids.space = (await api('deskAdmin', 'post', '/desk/kb/spaces').send({ deskId: ids.desk, name: 'IT help', slug: 'it-help', audience: 'requesters' }).expect(201)).body.id;
    ids.art = (await api('agent', 'post', '/desk/kb/articles').send({ spaceId: ids.space, title: `Connect to the office network ${run}`, bodyHtml: '<p>Install the client from the company portal.</p>' }).expect(201)).body.id;
  });

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: all } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('a new article is on for the assistant and has no keywords', async () => {
    expect(await article()).toMatchObject({ keywords: null, assistantUse: true, state: 'draft' });
  });

  it('an author sets the keywords (cleaned: trimmed, no repeats) and turns assistant use off; it is audited', async () => {
    const { version } = await article();
    await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, keywords: ' zebrafish ,  remote   access, ZEBRAFISH,, ', assistantUse: false }).expect(200);
    expect(await article()).toMatchObject({ keywords: 'zebrafish, remote access', assistantUse: false });
    const log = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action: 'desk.kb.article_details_changed', entityId: ids.art } }));
    expect(log.length).toBeGreaterThan(0);
  });

  it('bad keywords and a bad switch value are refused; a stale version is a conflict', async () => {
    const { version } = await article();
    await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, keywords: '<script>x()</script>' }).expect(400);
    await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, keywords: 'a'.repeat(301) }).expect(400);
    await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, assistantUse: 'yes' }).expect(400);
    await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version: version - 1, keywords: 'vpn' }).expect(409);
  });

  it('who may change them: not a desk admin who only reads, not the employee, not another company', async () => {
    const { version } = await article();
    await api('deskAdmin', 'get', `/desk/kb/articles/${ids.art}`).expect(200);
    await api('deskAdmin', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, keywords: 'x' }).expect(403);
    await api('divya', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, keywords: 'x' }).expect(403);
    expect((await api('agentB', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, keywords: 'x' })).status).toBe(404);
    expect((await article()).keywords).toBe('zebrafish, remote access');
  });

  it('"Mark reviewed" needs a published article', async () => {
    const { version } = await article();
    await api('agent', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version }).expect(400);
  });

  it('once published, the employee finds it by a keyword that is not in the title or text', async () => {
    await api('agent', 'post', `/desk/kb/articles/${ids.art}/submit`).send({ version: 1 }).expect(200);
    await api('lead', 'post', `/desk/kb/articles/${ids.art}/review`).send({ version: 1, approve: true }).expect(200);
    const found = (await api('divya', 'get', '/desk/my/kb/suggest?q=zebrafish').expect(200)).body as { title: string }[];
    expect(found.map((x) => x.title)).toContain(`Connect to the office network ${run}`);
  });

  it('an author marks a published article reviewed: the next check is 12 months on (the default); audited with before and after', async () => {
    const before = await article();
    await tenantPrisma.forTenant(SUPER, (tx) => tx.sdKbArticle.update({ where: { id: ids.art }, data: { reviewDueOn: new Date('2026-01-01T00:00:00Z') } }));
    expect((await api('agent', 'get', `/desk/kb/articles?spaceId=${ids.space}`).expect(200)).body.find((r: { id: string }) => r.id === ids.art).reviewOverdue).toBe(true);
    const r = (await api('agent', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version: before.version }).expect(200)).body as { reviewDueOn: string };
    expect(r.reviewDueOn).toBe(addMonthsIso(today, 12));
    const after = await article();
    expect(after.reviewDueOn?.slice(0, 10)).toBe(r.reviewDueOn);
    expect(after.version).toBe(before.version + 1);
    const log = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action: 'desk.kb.article_reviewed', entityId: ids.art } }));
    expect(log).toHaveLength(1);
    expect(JSON.parse(log[0].metadataJson ?? '{}')).toMatchObject({ before: '2026-01-01', after: r.reviewDueOn });
  });

  it('"Mark reviewed" refused: a stale version, a desk admin, the employee, another company, bad input, nobody signed in', async () => {
    const { version } = await article();
    await api('agent', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version: version - 1 }).expect(409);
    await api('deskAdmin', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version }).expect(403);
    await api('divya', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version }).expect(403);
    expect((await api('agentB', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version })).status).toBe(404);
    await api('agent', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version: 'two' }).expect(400);
    await api('agent', 'post', '/desk/kb/articles/not-a-uuid/reviewed').send({ version }).expect(400);
    await request(server()).post(`/api/v1/desk/kb/articles/${ids.art}/reviewed`).send({ version }).expect(401);
    // A publisher may mark it reviewed too.
    await api('lead', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version }).expect(200);
  });

  // Founder 3 Nov 2026: the review interval is a company setting (registry desk.kb.review_months, default 12).
  describe('the article review interval (company setting)', () => {
    it('reads 12 months by default for anyone who reads knowledge', async () => {
      expect((await api('agent', 'get', '/desk/kb/settings').expect(200)).body).toMatchObject({ reviewMonths: 12, choices: [3, 6, 12, 24], defaultMonths: 12 });
      await api('divya', 'get', '/desk/kb/settings').expect(403);
    });

    it('the Service Desk owner sets 6 months: audited; Mark reviewed and a new article follow it', async () => {
      expect((await api('adminA', 'put', '/desk/kb/settings').send({ reviewMonths: 6 }).expect(200)).body.reviewMonths).toBe(6);
      const log = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action: 'desk.kb.settings_changed' } }));
      expect(log).toHaveLength(1);
      expect(JSON.parse(log[0].metadataJson ?? '{}')).toMatchObject({ reviewMonths: { from: 12, to: 6 } });
      const { version } = await article();
      const r = (await api('agent', 'post', `/desk/kb/articles/${ids.art}/reviewed`).send({ version }).expect(200)).body;
      expect(r.reviewDueOn).toBe(addMonthsIso(today, 6));
      const fresh = (await api('agent', 'post', '/desk/kb/articles').send({ spaceId: ids.space, title: `Printer jams ${run}`, bodyHtml: '<p>Open tray 2.</p>' }).expect(201)).body.id;
      expect((await api('agent', 'get', `/desk/kb/articles/${fresh}`).expect(200)).body.reviewDueOn.slice(0, 10)).toBe(addMonthsIso(today, 6));
    });

    it('the registry screen (Settings) changes the same value', async () => {
      await api('adminA', 'put', '/org/settings').send({ key: 'desk.kb.review_months', scopeType: 'tenant', value: '24' }).expect(200);
      expect((await api('agent', 'get', '/desk/kb/settings').expect(200)).body.reviewMonths).toBe(24);
      await api('adminA', 'put', '/org/settings').send({ key: 'desk.kb.review_months', scopeType: 'tenant', value: '7' }).expect(400);
    });

    it('refused: a value not offered, text, nothing; an agent, a desk admin, the employee; nobody signed in', async () => {
      for (const bad of [{ reviewMonths: 7 }, { reviewMonths: '6' }, { reviewMonths: 0 }, {}, { reviewMonths: 6, extra: true }]) await api('adminA', 'put', '/desk/kb/settings').send(bad).expect(400);
      for (const who of ['agent', 'deskAdmin', 'divya'] as const) await api(who, 'put', '/desk/kb/settings').send({ reviewMonths: 3 }).expect(403);
      await request(server()).put('/api/v1/desk/kb/settings').send({ reviewMonths: 3 }).expect(401);
      expect((await api('agent', 'get', '/desk/kb/settings').expect(200)).body.reviewMonths).toBe(24);
    });

    it('another company is untouched (still 12), and its owner changes only its own', async () => {
      expect((await api('agentB', 'get', '/desk/kb/settings').expect(200)).body.reviewMonths).toBe(12);
      await api('adminB', 'put', '/desk/kb/settings').send({ reviewMonths: 3 }).expect(200);
      expect((await api('agent', 'get', '/desk/kb/settings').expect(200)).body.reviewMonths).toBe(24);
      expect((await api('agentB', 'get', '/desk/kb/settings').expect(200)).body.reviewMonths).toBe(3);
    });
  });

  describe('Help H-1 (answer 942): the Help drawer "This page" tab lists the articles tagged with the page', () => {
    const title = `Connect to the office network ${run}`;
    const page = (who: Who, route: string) => api(who, 'get', `/desk/my/kb/page?route=${encodeURIComponent(route)}`);
    it('an author tags the published article with pages (cleaned of repeats); bad pages are refused', async () => {
      const { version } = await article();
      for (const pages of [['https://example.com/leave'], ['/yx/Time'], ['yx/time'], Array.from({ length: 21 }, (_, i) => `/yx/p${i}`), '/yx/time']) await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, pages }).expect(400);
      await api('divya', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, pages: ['/yx/time/leave'] }).expect(403);
      await api('agent', 'patch', `/desk/kb/articles/${ids.art}`).send({ version, pages: ['/yx/time/leave', '/yx/me/pay'] }).expect(200);
      expect((await article()).pages).toEqual(['/yx/time/leave', '/yx/me/pay']);
    });
    it('the employee sees it on the page and every page under it, not elsewhere; another company never', async () => {
      for (const route of ['/yx/time/leave', '/yx/time/leave/apply', '/yx/me/pay']) expect((await page('divya', route).expect(200)).body).toEqual({ on: true, articles: [expect.objectContaining({ title, number: expect.any(Number) })] });
      for (const route of ['/yx/time', '/yx/time/leaves', '/yx/payroll']) expect((await page('divya', route).expect(200)).body).toEqual({ on: true, articles: [] });
      expect((await page('adminB', '/yx/time/leave').expect(200)).body).toEqual({ on: true, articles: [] });
      for (const bad of ['https://example.com', '/yx/Time', '/yx/time?x=1', '']) await page('divya', bad).expect(400);
      await api('divya', 'get', '/desk/my/kb/page').expect(400);
      await request(server()).get('/api/v1/desk/my/kb/page?route=%2Fyx%2Ftime%2Fleave').expect(401);
    });
    it('"Show page help" is on by default; the Service Desk owner turns it off (audited) and nobody gets page help; others may not', async () => {
      expect((await api('agent', 'get', '/desk/kb/settings').expect(200)).body.pageHelp).toBe(true);
      for (const who of ['agent', 'deskAdmin', 'divya'] as const) await api(who, 'put', '/desk/kb/settings').send({ pageHelp: false }).expect(403);
      await api('adminA', 'put', '/desk/kb/settings').send({ pageHelp: 'no' }).expect(400);
      const r = (await api('adminA', 'put', '/desk/kb/settings').send({ pageHelp: false }).expect(200)).body;
      expect(r).toMatchObject({ pageHelp: false, reviewMonths: 24 });
      expect((await page('divya', '/yx/time/leave').expect(200)).body).toEqual({ on: false, articles: [] });
      expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'desk.kb.settings_changed', entityId: 'help.page_help' } }))).toBe(1);
      // Another company keeps its own (on).
      expect((await api('agentB', 'get', '/desk/kb/settings').expect(200)).body.pageHelp).toBe(true);
      await api('adminA', 'put', '/desk/kb/settings').send({ pageHelp: true }).expect(200);
      expect((await page('divya', '/yx/time/leave').expect(200)).body.articles).toHaveLength(1);
    });
    it('answer 964: in the person language when a published translation exists; English or a missing translation shows the original', async () => {
      await api('deskAdmin', 'patch', `/desk/kb/spaces/${ids.space}`).send({ name: 'IT help', slug: 'it-help', audience: 'requesters', languages: ['en', 'ta'] }).expect(200);
      const ta = (await api('agent', 'post', '/desk/kb/articles').send({ spaceId: ids.space, language: 'ta', translationOfId: ids.art, title: `அலுவலக வலையமைப்பு ${run}`, bodyHtml: '<p>நிறுவன தளத்திலிருந்து நிறுவவும்.</p>' }).expect(201)).body.id as string;
      const inLang = (lang: string) => api('divya', 'get', `/desk/my/kb/page?route=${encodeURIComponent('/yx/time/leave')}&lang=${lang}`);
      // A draft translation is not shown yet.
      expect((await inLang('ta').expect(200)).body.articles).toEqual([expect.objectContaining({ title })]);
      await api('agent', 'post', `/desk/kb/articles/${ta}/submit`).send({ version: 1 }).expect(200);
      await api('lead', 'post', `/desk/kb/articles/${ta}/review`).send({ version: 1, approve: true }).expect(200);
      expect((await inLang('ta').expect(200)).body.articles).toEqual([expect.objectContaining({ id: ta, title: `அலுவலக வலையமைப்பு ${run}` })]);
      for (const lang of ['en', 'hi']) expect((await inLang(lang).expect(200)).body.articles).toEqual([expect.objectContaining({ id: ids.art, title })]);
      await inLang('fr').expect(400);
    });
  });

  describe('answer 3310 (3), (5), (6): starter templates, activity counts, the article list as CSV', () => {
    it('a company with no templates gets the three starters, once', async () => {
      const names = async () => ((await api('agent', 'get', '/desk/kb/templates').expect(200)).body as { name: string }[]).map((t) => t.name);
      expect(await names()).toEqual(['How-to guide', 'Onboarding page', 'Standard operating procedure (SOP)']);
      expect(await names()).toHaveLength(3);
      await api('divya', 'get', '/desk/kb/templates').expect(403);
    });

    it('the CSV has the list with counts, is formula-safe and audited; readers only, never another company', async () => {
      const res = await api('agent', 'get', `/desk/kb/articles/export?spaceId=${ids.space}`).expect(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toMatch(/knowledge-articles-.*\.csv/);
      const lines = (res.text as string).trim().split(/\r?\n/);
      expect(lines[0]).toContain('Views (90 days)');
      expect(lines.some((l) => l.includes(`Connect to the office network ${run}`))).toBe(true);
      expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'desk.kb.articles_exported' } }))).toBe(1);
      await api('divya', 'get', `/desk/kb/articles/export?spaceId=${ids.space}`).expect(403);
      expect(((await api('agentB', 'get', `/desk/kb/articles/export?spaceId=${ids.space}`).expect(200)).text as string).trim().split(/\r?\n/)).toHaveLength(1);
    });

    it('activity is counts only for 90 days; another company sees no space', async () => {
      const before = (await api('agent', 'get', `/desk/kb/spaces/${ids.space}/activity`).expect(200)).body;
      await tenantPrisma.forTenant(SUPER, (tx) => tx.sdKbEvent.createMany({ data: [
        { organizationId: org.A.id, spaceId: ids.space, articleId: ids.art, kind: 'view', source: 'help' },
        { organizationId: org.A.id, spaceId: ids.space, articleId: ids.art, kind: 'view', source: 'help' },
        { organizationId: org.A.id, spaceId: ids.space, kind: 'search', source: 'help', query: 'vpn', results: 1 },
        { organizationId: org.A.id, spaceId: ids.space, articleId: ids.art, kind: 'view', source: 'help', createdAt: new Date(Date.now() - 100 * 86_400_000) },
      ] }));
      const body = (await api('agent', 'get', `/desk/kb/spaces/${ids.space}/activity`).expect(200)).body;
      // Earlier tests searched and read too: the two views and one search inside 90 days add on; the old view does not.
      expect(body).toEqual({ ...before, views: before.views + 2, searches: before.searches + 1 });
      expect(Object.keys(body).sort()).toEqual(['days', 'helpful', 'notHelpful', 'searches', 'solved', 'views']);
      await api('divya', 'get', `/desk/kb/spaces/${ids.space}/activity`).expect(403);
      await api('agentB', 'get', `/desk/kb/spaces/${ids.space}/activity`).expect(404);
    });
  });

  describe('answer 3310 (7): an AI-drafted summary the author checks (company setting, off by default)', () => {
    const body = { title: 'Connect to the office network', bodyHtml: '<p>Open the VPN app on your laptop, choose the office profile and sign in with your work account. If it fails, restart the app.</p>' };
    const ask = (who: Who, id = ids.art, b: object = body) => api(who, 'post', `/desk/kb/articles/${id}/ai-summary`).send(b);
    const audits = (outcome: string) => tenantPrisma.forTenant(SUPER, async (tx) => (await tx.auditLog.findMany({ where: { organizationId: org.A.id, action: 'desk.kb.ai_summary_drafted' } })).filter((r) => (r.metadataJson ?? '').includes(`"outcome":"${outcome}"`)).length);
    afterAll(async () => {
      await api('adminA', 'put', '/desk/kb/settings').send({ aiSummary: false }).expect(200);
    });

    it('off by default: no AI is asked', async () => {
      expect((await api('adminA', 'get', '/desk/kb/settings').expect(200)).body.aiSummary).toBe(false);
      const before = aiPrompts.length;
      await ask('agent').expect(409);
      expect(aiPrompts.length).toBe(before);
    });

    it('on: the author gets a summary to check; nothing is saved; audited without the text', async () => {
      await api('adminA', 'put', '/desk/kb/settings').send({ aiSummary: true }).expect(200);
      const before = (await article()).version;
      expect((await ask('agent').expect(200)).body).toEqual({ summary: 'Connect to the office VPN with the app, then sign in.' });
      expect(aiPrompts[aiPrompts.length - 1]).toContain('office profile');
      expect((await article()).version).toBe(before);
      expect(await audits('drafted')).toBe(1);
      const row = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'desk.kb.ai_summary_drafted' } }));
      expect(row!.metadataJson ?? '').not.toContain('VPN');
    });

    it('negative: readers, other companies, too little text, no AI set up, an empty answer', async () => {
      await ask('divya').expect(403);
      await ask('agentB').expect(404);
      await ask('agent', randomUUID()).expect(404);
      await ask('agent', ids.art, { title: 'x', bodyHtml: '<p>Too short.</p>' }).expect(400);
      await ask('agent', ids.art, { bodyHtml: '<p>no title</p>' }).expect(400);
      aiMode = 'not_set_up';
      expect((await ask('agent').expect(409)).body.code).toBe('KB_AI_NOT_SET_UP');
      aiMode = 'empty';
      await ask('agent').expect(503);
      aiMode = 'ok';
      expect(await audits('not_set_up')).toBe(1);
      expect(await audits('empty')).toBe(1);
    });
  });

  describe('answer 3310 (2): a second space manager approves a space going public (company setting, off by default)', () => {
    type SpaceRow = { id: string; audience: string; version: number; publicRequested: boolean; publicRequestedByMe: boolean };
    const spaceOf = async (who: Who, id: string) => ((await api(who, 'get', '/desk/kb/spaces').expect(200)).body as SpaceRow[]).find((x) => x.id === id)!;
    const audits = (action: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action } }));
    afterAll(async () => {
      await api('adminA', 'put', '/desk/kb/settings').send({ publicApproval: false }).expect(200);
    });

    it('off by default: a space goes public at once, as before', async () => {
      expect((await api('adminA', 'get', '/desk/kb/settings').expect(200)).body.publicApproval).toBe(false);
      const id = (await api('deskAdmin', 'post', '/desk/kb/spaces').send({ deskId: ids.desk, name: 'Open now', slug: `open-now-${run}`.slice(0, 40), audience: 'public' }).expect(201)).body.id;
      expect(await spaceOf('deskAdmin', id)).toMatchObject({ audience: 'public', publicRequested: false });
    });

    it('on: the request waits; the one who asked cannot approve; others outside the space cannot decide; another manager declines or approves', async () => {
      await api('deskAdmin', 'put', '/desk/kb/settings').send({ publicApproval: true }).expect(403);
      await api('adminA', 'put', '/desk/kb/settings').send({ publicApproval: true }).expect(200);
      const res = (await api('deskAdmin', 'post', '/desk/kb/spaces').send({ deskId: ids.desk, name: 'Outside help', slug: `outside-${run}`.slice(0, 40), audience: 'public' }).expect(201)).body;
      expect(res.waitingForApproval).toBe(true);
      expect(await spaceOf('deskAdmin', res.id)).toMatchObject({ audience: 'agents', publicRequested: true, publicRequestedByMe: true });
      expect(await spaceOf('adminA', res.id)).toMatchObject({ publicRequested: true, publicRequestedByMe: false });
      const decide = (who: Who, approve: boolean) => api(who, 'post', `/desk/kb/spaces/${res.id}/public`).send({ approve });
      await decide('deskAdmin', true).expect(403);
      await decide('agent', true).expect(403);
      await decide('divya', true).expect(403);
      await decide('adminB', true).expect(404);
      await api('adminA', 'post', `/desk/kb/spaces/${res.id}/public`).send({ approve: 'yes' }).expect(400);
      await decide('adminA', false).expect(200, { audience: 'agents' });
      await decide('adminA', true).expect(409);
      expect(await audits('desk.kb.space_public_declined')).toBe(1);
      // Asked again by editing the space; a second manager approves; it is now on the public help centre.
      const cur = await spaceOf('deskAdmin', res.id);
      expect((await api('deskAdmin', 'patch', `/desk/kb/spaces/${res.id}`).send({ name: 'Outside help', slug: `outside-${run}`.slice(0, 40), audience: 'public', version: cur.version }).expect(200)).body.waitingForApproval).toBe(true);
      await decide('adminA', true).expect(200, { audience: 'public' });
      expect(await spaceOf('deskAdmin', res.id)).toMatchObject({ audience: 'public', publicRequested: false });
      expect(await audits('desk.kb.space_public_requested')).toBe(2);
      expect(await audits('desk.kb.space_public_approved')).toBe(1);
    });

    it('the one who asked may withdraw; an already public space is not asked again', async () => {
      const id = (await api('deskAdmin', 'post', '/desk/kb/spaces').send({ deskId: ids.desk, name: 'Maybe public', slug: `maybe-${run}`.slice(0, 40), audience: 'public' }).expect(201)).body.id;
      await api('deskAdmin', 'post', `/desk/kb/spaces/${id}/public`).send({ approve: false }).expect(200);
      expect(await spaceOf('deskAdmin', id)).toMatchObject({ audience: 'agents', publicRequested: false });
      expect(await audits('desk.kb.space_public_withdrawn')).toBe(1);
      const open = ((await api('deskAdmin', 'get', '/desk/kb/spaces').expect(200)).body as (SpaceRow & { slug: string })[]).find((x) => x.slug === `open-now-${run}`.slice(0, 40))!;
      expect((await api('deskAdmin', 'patch', `/desk/kb/spaces/${open.id}`).send({ name: 'Open now', slug: `open-now-${run}`.slice(0, 40), audience: 'public', version: open.version }).expect(200)).body.waitingForApproval).toBeUndefined();
    });
  });

  describe('answer 3310 (1): share an article or policy outside with an expiring link (company setting, off by default)', () => {
    const codes: string[] = [];
    const share = { art: '', agentsOnly: '', policy: '' };
    const pub = (method: 'get' | 'post', path: string) => request(server())[method](`/api/v1/public/kb-shares${path}`);
    const parts = (path: string) => path.split('/').slice(3) as [string, string];
    const audits = (action: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action } }));
    const settings = (body: object) => api('adminA', 'put', '/desk/kb/settings').send(body).expect(200);
    beforeAll(async () => {
      const otp = app.get(OtpService);
      const real = otp.issue.bind(otp);
      jest.spyOn(otp, 'issue').mockImplementation(async (k, d) => {
        const c = await real(k, d);
        codes.push(c);
        return c;
      });
      await tenantPrisma.forTenant(SUPER, async (tx) => {
        // An article takes its space's audience (trigger), so the agent-only one sits in an agents space.
        const agentsSpace = (await tx.sdKbSpace.create({ data: { organizationId: org.A.id, deskId: ids.desk, slug: `agents-${run}`, name: 'Agents only', audience: 'agents' } })).id;
        const mk = (n: number, audience: string) => tx.sdKbArticle.create({ data: { organizationId: org.A.id, spaceId: audience === 'agents' ? agentsSpace : ids.space, number: n, slug: `share-${n}-${run}`, audience, state: 'published', publishedVersion: 1, title: `Shared article ${n}`, bodyHtml: '<p>Visitors sign in at the front desk.</p>' } });
        share.art = (await mk(9301, 'requesters')).id;
        share.agentsOnly = (await mk(9302, 'agents')).id;
        const pol = await tx.policyDocument.create({ data: { organizationId: org.A.id, number: 9301, title: `Visitor policy ${run}`, category: 'Safety' } });
        await tx.policyVersion.create({ data: { organizationId: org.A.id, policyId: pol.id, number: 1, status: 'published', bodyHtml: '<p>Every visitor wears a badge.</p>', writtenBy: users.lead, submittedAt: new Date(), publishedBy: users.adminA, publishedAt: new Date(), effectiveOn: new Date('2026-12-01'), bodySha256: '0'.repeat(64) } });
        share.policy = pol.id;
      });
    });
    afterAll(async () => {
      await settings({ outsideShare: false, outsideShareMaxDays: 30 });
    });

    it('off by default: Help settings say so and no link can be made', async () => {
      expect((await api('agent', 'get', '/desk/kb/settings').expect(200)).body).toMatchObject({ outsideShare: false, outsideShareMaxDays: 30 });
      await api('agent', 'post', '/desk/outside-shares').send({ kind: 'article', refId: share.art, days: 7, password: 'long-enough-pass' }).expect(409);
      await api('agent', 'put', '/desk/kb/settings').send({ outsideShare: true }).expect(403);
      await api('adminA', 'put', '/desk/kb/settings').send({ outsideShareMaxDays: 14 }).expect(400);
    });

    it('on with a 7-day maximum: a password link opens only with the password; it is stored only as hashes; every open audited', async () => {
      await settings({ outsideShare: true, outsideShareMaxDays: 7 });
      const ok = { kind: 'article', refId: share.art, days: 7, password: 'long-enough-pass' };
      await api('divya', 'post', '/desk/outside-shares').send(ok).expect(403);
      await api('agent', 'post', '/desk/outside-shares').send({ ...ok, kind: 'policy', refId: share.policy }).expect(403);
      for (const bad of [{ ...ok, days: 30 }, { ...ok, days: 2 }, { ...ok, email: 'a@b.test' }, { kind: 'article', refId: share.art, days: 7 }, { ...ok, password: 'short' }, { kind: 'article', refId: share.art, days: 7, email: 'not-an-email' }])
        await api('agent', 'post', '/desk/outside-shares').send(bad).expect(400);
      await api('agent', 'post', '/desk/outside-shares').send({ ...ok, refId: share.agentsOnly }).expect(404);
      await api('agent', 'post', '/desk/outside-shares').send({ ...ok, refId: randomUUID() }).expect(404);
      const made = (await api('agent', 'post', '/desk/outside-shares').send(ok).expect(201)).body as { id: string; path: string; gate: string };
      expect(made.gate).toBe('password');
      const [o, t] = parts(made.path);
      const row = await tenantPrisma.forTenant(SUPER, (tx) => tx.kbOutsideShare.findUniqueOrThrow({ where: { id: made.id } }));
      expect(row.tokenHash).not.toContain(t);
      expect(row.passwordHash).toMatch(/^\$argon2id\$/);
      expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeLessThanOrEqual(7 * 86_400_000 + 60_000);
      const gate = await pub('get', `/${o}/${t}`).expect(200);
      expect(gate.headers['x-robots-tag']).toContain('noindex');
      expect(gate.headers['referrer-policy']).toBe('no-referrer');
      expect(gate.headers['cache-control']).toBe('no-store');
      expect(gate.body).toEqual({ title: 'Shared article 9301', gate: 'password', email: null, expiresAt: row.expiresAt.toISOString() });
      await pub('post', `/${o}/${t}/code`).expect(400);
      await pub('post', `/${o}/${t}/open`).send({ password: 'wrong-password!' }).expect(401);
      await pub('post', `/${o}/${t}/open`).send({}).expect(401);
      const open = await pub('post', `/${o}/${t}/open`).send({ password: 'long-enough-pass' }).expect(200);
      expect(open.headers['x-robots-tag']).toContain('noindex');
      expect(open.body).toMatchObject({ title: 'Shared article 9301', kind: 'article' });
      expect(open.body.bodyHtml).toContain('front desk');
      expect(await audits('kb.share.opened')).toBe(1);
      expect(await audits('kb.share.open_refused')).toBe(2);
      // Five wrong passwords lock the link; then even the right one waits.
      for (let i = 0; i < 5; i++) await pub('post', `/${o}/${t}/open`).send({ password: `wrong-${i}-password` }).expect(401);
      await pub('post', `/${o}/${t}/open`).send({ password: 'long-enough-pass' }).expect(401);
      expect((await tenantPrisma.forTenant(SUPER, (tx) => tx.kbOutsideShare.findUniqueOrThrow({ where: { id: made.id } }))).lockedUntil!.getTime()).toBeGreaterThan(Date.now());
      // A wrong-format token, another company's id, or an unknown token: all simply "gone".
      await pub('get', `/${o}/abc`).expect(404);
      await pub('get', `/${org.B.id}/${t}`).expect(404);
      await pub('get', `/${o}/${'A'.repeat(43)}`).expect(404);
      // The creation audit holds no password or token.
      const log = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findFirstOrThrow({ where: { organizationId: org.A.id, action: 'kb.share.created', entityId: made.id } }));
      expect(String(log.metadataJson)).not.toContain('long-enough-pass');
      expect(String(log.metadataJson)).not.toContain(t);
      expect(String(log.metadataJson)).toContain('"gate":"password"');
    });

    it('an email-code link: the code goes to the named person only, is checked, and works once', async () => {
      const made = (await api('adminA', 'post', '/desk/outside-shares').send({ kind: 'policy', refId: share.policy, days: 1, email: 'Auditor@Outside.test' }).expect(201)).body as { path: string };
      const [o, t] = parts(made.path);
      expect((await pub('get', `/${o}/${t}`).expect(200)).body).toMatchObject({ gate: 'email', email: 'a••••••@outside.test' });
      await pub('post', `/${o}/${t}/open`).send({ code: '000000' }).expect(401);
      expect((await pub('post', `/${o}/${t}/code`).expect(200)).body).toEqual({ sent: true, email: 'a••••••@outside.test' });
      await pub('post', `/${o}/${t}/code`).expect(429);
      const code = codes[codes.length - 1]!;
      await pub('post', `/${o}/${t}/open`).send({ code: code === '123456' ? '654321' : '123456' }).expect(401);
      await pub('post', `/${o}/${t}/open`).send({ code: 'abc' }).expect(400);
      const open = (await pub('post', `/${o}/${t}/open`).send({ code }).expect(200)).body;
      expect(open).toMatchObject({ title: `Visitor policy ${run}`, kind: 'policy' });
      expect(open.bodyHtml).toContain('badge');
      await pub('post', `/${o}/${t}/open`).send({ code }).expect(401);
    });

    it('stop works at once; an expired link and a company that turned sharing off both end it; deleting the article removes its links', async () => {
      const mk = async () => parts(((await api('agent', 'post', '/desk/outside-shares').send({ kind: 'article', refId: share.art, days: 1, password: 'long-enough-pass' }).expect(201)).body as { path: string }).path);
      const [o, t] = await mk();
      const list = (await api('agent', 'get', `/desk/outside-shares?kind=article&refId=${share.art}`).expect(200)).body as { id: string; mine: boolean }[];
      expect(list.length).toBeGreaterThanOrEqual(2);
      await api('divya', 'get', `/desk/outside-shares?kind=article&refId=${share.art}`).expect(403);
      const id = list[0]!.id;
      await api('divya', 'post', `/desk/outside-shares/${id}/stop`).expect(403);
      await api('adminB', 'post', `/desk/outside-shares/${id}/stop`).expect(404);
      await pub('get', `/${o}/${t}`).expect(200);
      await api('agent', 'post', `/desk/outside-shares/${id}/stop`).expect(200);
      await api('agent', 'post', `/desk/outside-shares/${id}/stop`).expect(404);
      await pub('get', `/${o}/${t}`).expect(404);
      await pub('post', `/${o}/${t}/open`).send({ password: 'long-enough-pass' }).expect(404);
      expect(await audits('kb.share.stopped')).toBe(1);
      // Expired.
      const [o2, t2] = await mk();
      await tenantPrisma.forTenant(SUPER, (tx) => tx.$executeRaw`UPDATE kb_outside_shares SET created_at = now() - interval '2 days', expires_at = now() - interval '1 day' WHERE organization_id = ${org.A.id}::uuid AND revoked_at IS NULL AND kind = 'article' AND created_at > now() - interval '1 minute'`);
      await pub('get', `/${o2}/${t2}`).expect(404);
      // The company turns sharing off: every link stops at once.
      const [o3, t3] = await mk();
      await pub('get', `/${o3}/${t3}`).expect(200);
      await settings({ outsideShare: false });
      await pub('get', `/${o3}/${t3}`).expect(404);
      await pub('post', `/${o3}/${t3}/open`).send({ password: 'long-enough-pass' }).expect(404);
      // No orphans: deleting the article deletes its links.
      await tenantPrisma.forTenant(SUPER, (tx) => tx.sdKbArticle.delete({ where: { id: share.art } }));
      expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.kbOutsideShare.count({ where: { refId: share.art } }))).toBe(0);
    });
  });
});
