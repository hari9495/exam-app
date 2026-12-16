import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { AnnouncementsService } from '../src/engage/announcements.service';
import { SurveysService } from '../src/engage/surveys.service';
import { FeedService } from '../src/engage/feed.service';
import { CalendarFeedService } from '../src/time/calendar-feed.service';

// Batch G2 (M09 Engage), end to end against the real database (forced RLS, the app role): item 12 announcements: the
// key, the audience by location and department, the email rule, scheduling, reading and acknowledging, reminders by
// hand (once a day) and by the job (day 2 and day 5); two companies kept apart.
describe('Batch G2 Engage', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let announcements: AnnouncementsService;
  let surveys: SurveysService;
  const sent: { to: string; subject: string; html: string }[] = [];
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'hr' | 'emp1' | 'emp2' | 'noJob' | 'empB' | 'mgr' | 'r1' | 'r2' | 'r3';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const shift = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const ANN = { title: 'Revised canteen hygiene rules', body: '<p>Hairnets and gloves from Monday.</p>', locationIds: [] as string[], departmentIds: [] as string[], email: false, ackRequired: true, pinned: false };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async (m: { to: string; subject: string; html: string }) => (sent.push(m), { success: true })) })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    announcements = moduleRef.get(AnnouncementsService);
    surveys = moduleRef.get(SurveysService);

    planId = (await prisma.plan.create({ data: { name: `eng-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `ENG Org ${k}`, slug: `eng-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hr', 'A', 'panel', 'hr_admin'],
      ['emp1', 'A', 'panel', null],
      ['emp2', 'A', 'panel', null],
      ['noJob', 'A', 'panel', null],
      ['empB', 'B', 'panel', null],
    ];
    for (const [who, k, role, tpl] of roster) {
      const o = org[k].id;
      const permissionProfileId = tpl ? (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${tpl}-${run}`, permissionsJson: JSON.stringify(ROLE_TEMPLATES.find((t) => t.key === tpl)!.permissions) } }))).id : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@eng-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@eng-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    for (const k of ['A', 'B'] as const)
      await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, async (tx) => {
        const o = { organizationId: org[k].id };
        ids[`entity${k}`] = (await tx.legalEntity.create({ data: { ...o, name: `ENG Foods ${k}`, shortName: `EN${k}-${run}`, isDefault: true } })).id;
        for (const [code, name] of [['HSR', 'Hosur plant'], ['BLR', 'Bengaluru'], ['MAA', 'Chennai']] as const)
          ids[`${code}${k}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name, code, address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
        for (const code of ['ENG', 'OPS']) {
          const id = randomUUID();
          ids[`${code}${k}`] = (await tx.department.create({ data: { ...o, id, name: code, code, path: `/${id}/` } })).id;
        }
        ids[`desig${k}`] = (await tx.designation.create({ data: { ...o, name: 'Engineer', code: 'ENGR' } })).id;
        ids[`perm${k}`] = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      });
    const hire = async (who: Who, k: 'A' | 'B', loc: string, dept: string) =>
      api(k === 'A' ? 'adminA' : 'adminB', 'post', '/people/employees')
        .send({ legalEntityId: ids[`entity${k}`], status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: today, userId: users[who], workEmail: `${who}@eng-${run}.test`, assignment: { locationId: ids[`${loc}${k}`], departmentId: ids[`${dept}${k}`], designationId: ids[`desig${k}`], employmentTypeId: ids[`perm${k}`], managerEmployeeId: null } })
        .expect(201);
    await hire('hr', 'A', 'BLR', 'ENG');
    await hire('emp1', 'A', 'HSR', 'OPS');
    await hire('emp2', 'A', 'BLR', 'ENG');
    await hire('empB', 'B', 'HSR', 'OPS');
  }, 180_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  describe('item 12: announcements', () => {
    it('only engage.announce (System Admin and HR by default) writes and tracks them; everyone else 403', async () => {
      for (const who of ['emp1', 'noJob'] as const) {
        await api(who, 'get', '/engage/announcements').expect(403);
        await api(who, 'post', '/engage/announcements').send(ANN).expect(403);
      }
      await api('hr', 'get', '/engage/announcements').expect(200);
      const o = (await api('adminA', 'get', '/engage/announcements/options').expect(200)).body;
      expect(o.everyone).toBe(3);
      expect(o.locations.map((l: { name: string }) => l.name).sort()).toEqual(['Bengaluru', 'Chennai', 'Hosur plant']);
      expect((await api('hr', 'post', '/engage/announcements/reach').send({ locationIds: [ids.HSRA], departmentIds: [] }).expect(200)).body.count).toBe(1);
      expect((await api('hr', 'post', '/engage/announcements/reach').send({ locationIds: [], departmentIds: [ids.ENGA] }).expect(200)).body.count).toBe(2);
    });

    it('refuses what it must: short title, no message, an amount by email, a due day without acknowledging, the past, another company’s place, nobody in the audience, unknown fields', async () => {
      const bad = (body: object) => api('hr', 'post', '/engage/announcements').send({ ...ANN, ...body }).expect(400);
      await bad({ title: 'ab' });
      await bad({ body: '<p> </p>' });
      await bad({ body: '<script>alert(1)</script>' });
      expect((await bad({ title: 'September bonus: ₹12,000 credited', email: true })).body.message).toMatch(/amounts/);
      await bad({ ackRequired: false, ackDueOn: shift(5) });
      await bad({ ackDueOn: shift(-1) });
      await bad({ publishAt: new Date(Date.now() - 3_600_000).toISOString() });
      await bad({ publishAt: new Date(Date.now() + 100 * 86_400_000).toISOString() });
      await bad({ locationIds: [ids.HSRB] });
      await bad({ locationIds: [ids.MAAA] });
      await bad({ extra: 1 });
      // In the app only, the amount is fine.
      await api('hr', 'post', '/engage/announcements').send({ ...ANN, title: 'September bonus: ₹12,000 credited', ackRequired: false, locationIds: [ids.BLRA] }).expect(201);
    });

    it('goes to its audience only: they see it (cleaned), it is marked read, they acknowledge; others see nothing and get 404', async () => {
      sent.length = 0;
      const a = (await api('hr', 'post', '/engage/announcements').send({ ...ANN, body: '<p>Hairnets <strong>and</strong> gloves.</p><img src="x" onerror="alert(1)">', locationIds: [ids.HSRA], email: true, ackDueOn: shift(7), pinned: true }).expect(201)).body;
      ids.hosur = a.id;
      const mine = (await api('emp1', 'get', '/engage/my/announcements').expect(200)).body;
      expect(mine[0]).toMatchObject({ id: a.id, title: ANN.title, pinned: true, ack: { due: shift(7), done: false } });
      expect(mine[0].body).toBe('<p>Hairnets <strong>and</strong> gloves.</p>');
      expect(((await api('emp2', 'get', '/engage/my/announcements').expect(200)).body as { id: string }[]).map((x) => x.id)).not.toContain(a.id);
      expect((await api('noJob', 'get', '/engage/my/announcements').expect(200)).body).toEqual([]);
      await api('emp2', 'post', `/engage/my/announcements/${a.id}/acknowledge`).expect(404);
      await api('emp1', 'post', `/engage/my/announcements/${a.id}/acknowledge`).expect(201);
      await api('emp1', 'post', `/engage/my/announcements/${a.id}/acknowledge`).expect(201);
      const d = (await api('hr', 'get', `/engage/announcements/${a.id}`).expect(200)).body;
      expect(d.rows).toEqual([expect.objectContaining({ id: users.emp1, location: 'Hosur plant', department: 'OPS' })]);
      expect(d.rows[0].read).not.toBeNull();
      expect(d.rows[0].acked).not.toBeNull();
      // Told in the bell, and by email with the title only (never the message).
      expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users.emp1, type: 'engage.announcement.published', entityId: a.id } }))).toBe(1);
      const mail = sent.filter((m) => m.to === `emp1@eng-${run}.test`);
      expect(mail).toEqual([expect.objectContaining({ subject: `Announcement: ${ANN.title}` })]);
      expect(mail[0].html).not.toContain('gloves');
      expect(sent.filter((m) => m.to === `emp2@eng-${run}.test`)).toEqual([]);
    });

    // Answer 3324 (4): a pin can end on a day; the day after, it drops off by itself (no date: pinned until removed).
    it('pinned until a date: pinned first through that day, then not; refused without a pin, before publishing or past a year', async () => {
      const post = (extra: object) => api('hr', 'post', '/engage/announcements').send({ ...ANN, ackRequired: false, locationIds: [ids.HSRA], ...extra });
      expect((await post({ pinned: false, pinnedUntil: shift(3) }).expect(400)).body.message).toMatch(/needs “Pin to the top/);
      expect((await post({ pinned: true, pinnedUntil: shift(-1) }).expect(400)).body.message).toMatch(/on or after the day it is published/);
      expect((await post({ pinned: true, pinnedUntil: shift(400) }).expect(400)).body.message).toMatch(/a year at most/);
      await post({ pinned: true, pinnedUntil: '2026-13-01' }).expect(400);
      const a = (await post({ title: 'Pinned for three days', pinned: true, pinnedUntil: shift(3) }).expect(201)).body;
      const mineOf = async () => ((await api('emp1', 'get', '/engage/my/announcements').expect(200)).body as { id: string; pinned: boolean }[]);
      expect((await mineOf()).find((x) => x.id === a.id)).toMatchObject({ pinned: true });
      expect((await api('hr', 'get', '/engage/announcements').expect(200)).body.find((x: { id: string }) => x.id === a.id)).toMatchObject({ pinned: true, pinnedUntil: shift(3) });
      expect(await inA((tx) => tx.auditLog.count({ where: { action: 'engage.announcement.created', entityId: a.id } }))).toBe(1);
      // The last pinned day passes: no longer pinned anywhere, and no longer sorted first.
      await inA((tx) => tx.engPost.update({ where: { id: a.id }, data: { pinnedUntil: new Date(`${shift(-1)}T00:00:00Z`) } }));
      const after = await mineOf();
      expect(after.find((x) => x.id === a.id)).toMatchObject({ pinned: false });
      expect((await api('hr', 'get', `/engage/announcements/${a.id}`).expect(200)).body).toMatchObject({ pinned: false, pinnedUntil: shift(-1) });
      // The database never keeps an end date without a pin.
      await expect(inA((tx) => tx.engPost.update({ where: { id: a.id }, data: { pinned: false, pinnedUntil: new Date() } }))).rejects.toThrow(/pinned_until_check/);
    });

    it('an announcement that does not ask for acknowledgement cannot be acknowledged or reminded', async () => {
      const a = (await api('hr', 'post', '/engage/announcements').send({ ...ANN, ackRequired: false }).expect(201)).body;
      await api('emp2', 'post', `/engage/my/announcements/${a.id}/acknowledge`).expect(400);
      await api('hr', 'post', `/engage/announcements/${a.id}/remind`).expect(400);
    });

    it('Remind goes to those who have not acknowledged, once a day', async () => {
      const a = (await api('hr', 'post', '/engage/announcements').send({ ...ANN, departmentIds: [ids.ENGA, ids.OPSA] }).expect(201)).body;
      await api('emp1', 'post', `/engage/my/announcements/${a.id}/acknowledge`).expect(201);
      expect((await api('hr', 'post', `/engage/announcements/${a.id}/remind`).expect(201)).body).toEqual({ reminded: 2 });
      expect((await api('hr', 'post', `/engage/announcements/${a.id}/remind`).expect(409)).body.code).toBe('ENGAGE_REMINDED_TODAY');
      expect((await api('hr', 'get', `/engage/announcements/${a.id}`).expect(200)).body.canRemind).toBe(false);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.announcement.reminder', entityId: a.id } }))).toBe(2);
    });

    it('a scheduled one stays out of the feed and untold until its time; the job sends it then', async () => {
      const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
      const a = (await api('hr', 'post', '/engage/announcements').send({ ...ANN, title: 'Diwali shutdown', publishAt: at }).expect(201)).body;
      expect(((await api('hr', 'get', '/engage/announcements').expect(200)).body as { id: string; scheduled: boolean }[]).find((x) => x.id === a.id)?.scheduled).toBe(true);
      expect(((await api('emp1', 'get', '/engage/my/announcements').expect(200)).body as { id: string }[]).map((x) => x.id)).not.toContain(a.id);
      await api('hr', 'post', `/engage/announcements/${a.id}/remind`).expect(400);
      await announcements.publishDue(org.A.id);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.announcement.published', entityId: a.id } }))).toBe(0);
      await inA((tx) => tx.engPost.update({ where: { id: a.id }, data: { publishAt: new Date(Date.now() - 60_000) } }));
      expect(await announcements.publishDue(org.A.id)).toBe(1);
      expect(await announcements.publishDue(org.A.id)).toBe(0);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.announcement.published', entityId: a.id } }))).toBe(3);
    });

    it('the job reminds on day 2 and day 5 only, and only those who have not acknowledged (answer 2602)', async () => {
      const a = (await api('hr', 'post', '/engage/announcements').send({ ...ANN, title: 'Fire drill on Friday' }).expect(201)).body;
      await api('emp2', 'post', `/engage/my/announcements/${a.id}/acknowledge`).expect(201);
      const count = () => inA((tx) => tx.userNotification.count({ where: { type: 'engage.announcement.reminder', entityId: a.id } }));
      await announcements.remindDue(shift(1));
      expect(await count()).toBe(0);
      await announcements.remindDue(shift(2));
      expect(await count()).toBe(2);
      await announcements.remindDue(shift(3));
      expect(await count()).toBe(2);
      await announcements.remindDue(shift(5));
      expect(await count()).toBe(4);
      await announcements.remindDue(shift(9));
      expect(await count()).toBe(4);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.announcement.reminder', entityId: a.id, recipientUserId: users.emp2 } }))).toBe(0);
    });

    it('another company sees none of it (announcements)', async () => {
      expect(((await api('adminB', 'get', '/engage/announcements').expect(200)).body as unknown[]).length).toBe(0);
      await api('adminB', 'get', `/engage/announcements/${ids.hosur}`).expect(404);
      await api('adminB', 'post', `/engage/announcements/${ids.hosur}/remind`).expect(404);
      expect((await api('empB', 'get', '/engage/my/announcements').expect(200)).body).toEqual([]);
      await api('empB', 'post', `/engage/my/announcements/${ids.hosur}/acknowledge`).expect(404);
      // The database too: company B's session reads no row of company A.
      expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.engPost.count({ where: { id: ids.hosur } }))).toBe(0);
    });
  });

  describe('item 100: the feed, spaces and moderation', () => {
    const space = async (who: Who, name: string) => ((await api(who, 'get', '/engage/my/spaces').expect(200)).body as { id: string; name: string }[]).find((x) => x.name === name)!.id;
    const feedOf = async (who: Who) => (await api(who, 'get', '/engage/my/feed').expect(200)).body as { spaces: { name: string }[]; posts: { id: string; state: string; likes: number; liked: boolean; comments: number }[]; blockedWords: string[]; can: { announce: boolean; moderate: boolean } };

    it('spaces for the company, each location and each department; a person is in the company space and their job spaces', async () => {
      const dir = (await api('emp1', 'get', '/engage/my/spaces').expect(200)).body as { name: string; kind: string; members: number; joined: boolean; approval: boolean }[];
      expect(dir.map((x) => x.name)).toEqual(['Company', 'Bengaluru', 'Chennai', 'Hosur plant', 'ENG', 'OPS']);
      expect(dir.filter((x) => x.joined).map((x) => x.name)).toEqual(['Company', 'Hosur plant', 'OPS']);
      expect(dir.find((x) => x.name === 'Company')).toMatchObject({ members: 3, approval: true });
      expect(dir.find((x) => x.name === 'Hosur plant')).toMatchObject({ members: 1, approval: false });
      const f = await feedOf('emp1');
      expect(f.spaces.map((x) => x.name)).toEqual(['Company', 'Hosur plant', 'OPS']);
      expect(f.can).toEqual({ announce: false, moderate: false });
      expect(f.blockedWords).toContain('idiot');
      expect((await feedOf('hr')).can).toEqual({ announce: true, moderate: true });
      expect((await api('noJob', 'get', '/engage/my/feed').expect(200)).body.spaces).toEqual([]);
    });

    it('posting: own spaces only; the company space waits for approval unless you announce; a blocked word holds it', async () => {
      const hsr = await space('emp1', 'Hosur plant');
      const blr = await space('emp1', 'Bengaluru');
      const co = await space('emp1', 'Company');
      expect((await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'Line 2 crossed 1,000 safe days.' }).expect(201)).body.state).toBe('published');
      await api('emp1', 'post', '/engage/my/posts').send({ spaceId: blr, body: 'Hello Bengaluru' }).expect(404);
      await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: '   ' }).expect(400);
      await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'x'.repeat(3001) }).expect(400);
      ids.pending = (await api('emp1', 'post', '/engage/my/posts').send({ spaceId: co, body: 'Cricket nets on Saturdays.' }).expect(201)).body.id;
      ids.held = (await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'The night supervisor is an IDIOT.' }).expect(201)).body.id;
      const hrPost = (await api('hr', 'post', '/engage/my/posts').send({ spaceId: await space('hr', 'Company'), body: 'Welcome to the new canteen.' }).expect(201)).body;
      expect(hrPost.state).toBe('published');
      ids.hrPost = hrPost.id;
      const mine = await feedOf('emp1');
      expect(mine.posts.find((p) => p.id === ids.pending)?.state).toBe('pending');
      expect(mine.posts.find((p) => p.id === ids.held)?.state).toBe('held');
      // Others never see a waiting or held post, nor a space they are not in.
      const other = await feedOf('emp2');
      expect(other.posts.map((p) => p.id)).toEqual([ids.hrPost]);
    });

    it('likes and comments: toggled, counted, held for a blocked word, and only on posts I may read', async () => {
      expect((await api('emp2', 'post', `/engage/my/posts/${ids.hrPost}/like`).expect(201)).body).toEqual({ liked: true, likes: 1 });
      expect((await api('emp2', 'post', `/engage/my/posts/${ids.hrPost}/like`).expect(201)).body).toEqual({ liked: false, likes: 0 });
      await api('emp2', 'post', `/engage/my/posts/${ids.hrPost}/like`).expect(201);
      await api('emp2', 'post', `/engage/my/posts/${ids.pending}/like`).expect(404);
      await api('emp2', 'post', `/engage/my/posts/${ids.held}/comments`).send({ body: 'hi' }).expect(404);
      await api('emp1', 'post', `/engage/my/posts/${ids.hrPost}/comments`).send({ body: '' }).expect(400);
      expect((await api('emp1', 'post', `/engage/my/posts/${ids.hrPost}/comments`).send({ body: 'Looks great!' }).expect(201)).body.held).toBe(false);
      const heldComment = (await api('emp1', 'post', `/engage/my/posts/${ids.hrPost}/comments`).send({ body: 'Food is stupid expensive' }).expect(201)).body;
      expect(heldComment.held).toBe(true);
      ids.heldComment = heldComment.id;
      expect(((await api('emp2', 'get', `/engage/my/posts/${ids.hrPost}/comments`).expect(200)).body as { body: string }[]).map((c) => c.body)).toEqual(['Looks great!']);
      expect(((await api('emp1', 'get', `/engage/my/posts/${ids.hrPost}/comments`).expect(200)).body as { held: boolean }[]).map((c) => c.held)).toEqual([false, true]);
      const f = (await feedOf('emp2')).posts.find((p) => p.id === ids.hrPost)!;
      expect(f).toMatchObject({ likes: 1, liked: true, comments: 1 });
    });

    it('reports: never your own, once each; the company number hides the post until a moderator acts', async () => {
      await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'engage.hide_after_reports', value: '2' } }));
      await api('hr', 'post', `/engage/my/posts/${ids.hrPost}/report`).expect(400);
      expect((await api('emp1', 'post', `/engage/my/posts/${ids.hrPost}/report`).expect(201)).body).toEqual({ reported: true, hidden: false });
      expect((await api('emp1', 'post', `/engage/my/posts/${ids.hrPost}/report`).expect(409)).body.code).toBe('ENGAGE_ALREADY_REPORTED');
      expect((await api('emp2', 'post', `/engage/my/posts/${ids.hrPost}/report`).expect(201)).body).toEqual({ reported: true, hidden: true });
      expect((await feedOf('emp2')).posts.map((p) => p.id)).not.toContain(ids.hrPost);
      await api('emp2', 'post', `/engage/my/posts/${ids.hrPost}/like`).expect(404);
    });

    it('moderation: the key only; approve, restore, warn with a note, delete; the author is told; every action counted', async () => {
      await api('emp1', 'get', '/engage/moderation').expect(403);
      await api('emp1', 'post', `/engage/moderation/posts/${ids.pending}`).send({ action: 'approve' }).expect(403);
      const q = (await api('hr', 'get', '/engage/moderation').expect(200)).body as { id: string; kind: string; state: string; reason: string }[];
      expect(q.find((x) => x.id === ids.pending)).toMatchObject({ kind: 'post', state: 'pending', reason: 'Needs approval' });
      expect(q.find((x) => x.id === ids.held)).toMatchObject({ state: 'held', reason: 'Blocked word "idiot"' });
      expect(q.find((x) => x.id === ids.hrPost)).toMatchObject({ state: 'hidden', reason: '2 reports' });
      expect(q.find((x) => x.id === ids.heldComment)).toMatchObject({ kind: 'comment', state: 'held' });
      const act = (target: 'posts' | 'comments', id: string, body: object) => api('hr', 'post', `/engage/moderation/${target}/${id}`).send(body);
      await act('posts', ids.pending, { action: 'approve' }).expect(201);
      expect((await act('posts', ids.pending, { action: 'approve' }).expect(409)).body.code).toBe('ENGAGE_NOT_WAITING');
      expect((await feedOf('emp2')).posts.map((p) => p.id)).toContain(ids.pending);
      await act('posts', ids.hrPost, { action: 'restore' }).expect(201);
      expect((await feedOf('emp2')).posts.map((p) => p.id)).toContain(ids.hrPost);
      // Restored: its reports are cleared, so one more report does not hide it again at once.
      expect((await api('emp1', 'post', `/engage/my/posts/${ids.hrPost}/report`).expect(201)).body.hidden).toBe(false);
      await act('posts', ids.held, { action: 'warn' }).expect(400);
      await act('posts', ids.held, { action: 'warn', note: 'Please keep it civil.' }).expect(201);
      await act('posts', ids.held, { action: 'ban' }).expect(400);
      await act('comments', ids.heldComment, { action: 'hide' }).expect(201);
      await act('posts', ids.held, { action: 'delete' }).expect(201);
      await act('posts', ids.held, { action: 'restore' }).expect(404);
      const told = await inA((tx) => tx.userNotification.findMany({ where: { recipientUserId: users.emp1, type: 'engage.moderation.outcome' }, select: { contextText: true } }));
      expect(told.map((n) => n.contextText).sort()).toEqual(['A moderator wrote to you about your post: Please keep it civil.', 'Your comment was hidden by a moderator.', 'Your post was approved and is in the feed.', 'Your post was removed by a moderator.'].sort());
      const after = (await api('hr', 'get', '/engage/moderation').expect(200)).body as { id: string }[];
      expect(after.map((x) => x.id)).not.toContain(ids.held);
      expect(await inA((tx) => tx.engModAction.count({ where: { authorUserId: users.emp1 } }))).toBe(4);
      // The audit row carries no words of the post.
      const audits = await inA((tx) => tx.auditLog.findMany({ where: { entityId: ids.held, action: { startsWith: 'engage.post.' } }, select: { metadataJson: true } }));
      expect(audits.map((a) => a.metadataJson ?? '').join(' ')).not.toMatch(/IDIOT|civil/);
    });

    it('approval on a space: a moderator switches a location on, posts there wait; never the company space; not without the key', async () => {
      const hsr = await space('hr', 'Hosur plant');
      await api('emp1', 'put', `/engage/moderation/spaces/${hsr}`).send({ approval: true }).expect(403);
      await api('hr', 'put', `/engage/moderation/spaces/${await space('hr', 'Company')}`).send({ approval: false }).expect(400);
      await api('hr', 'put', `/engage/moderation/spaces/${hsr}`).send({ approval: 'yes' }).expect(400);
      await api('hr', 'put', `/engage/moderation/spaces/${hsr}`).send({ approval: true }).expect(200);
      expect((await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'Shift swap board is up.' }).expect(201)).body.state).toBe('pending');
      await api('hr', 'put', `/engage/moderation/spaces/${hsr}`).send({ approval: false }).expect(200);
    });

    it('another company sees none of it (feed)', async () => {
      expect((await api('adminB', 'get', '/engage/moderation').expect(200)).body).toEqual([]);
      await api('adminB', 'post', `/engage/moderation/posts/${ids.pending}`).send({ action: 'hide' }).expect(404);
      await api('empB', 'post', `/engage/my/posts/${ids.pending}/like`).expect(404);
      await api('empB', 'get', `/engage/my/posts/${ids.pending}/comments`).expect(404);
      await api('empB', 'post', '/engage/my/posts').send({ spaceId: await space('emp1', 'Hosur plant'), body: 'Hi' }).expect(404);
      expect((await feedOf('empB')).posts).toEqual([]);
    });
  });

  describe('item 73: kudos (badges only)', () => {
    it('the choices: the company values, badges and active colleagues (never yourself)', async () => {
      const o = (await api('emp1', 'get', '/engage/my/kudos/options').expect(200)).body;
      expect(o.values).toEqual(['Customer first', 'Own it', 'Win together', 'Do the right thing']);
      expect(o.badges).toContain('Team player');
      expect(o.people.map((p: { id: string }) => p.id)).not.toContain(users.emp1);
      expect(o.people.map((p: { id: string }) => p.id)).toContain(users.emp2);
      expect(o.people.map((p: { id: string }) => p.id)).not.toContain(users.empB);
      expect((await api('emp1', 'get', '/engage/my/kudos/options?q=emp2').expect(200)).body.people.map((p: { id: string }) => p.id)).toEqual([users.emp2]);
    });

    it('refuses: yourself, an unknown value or badge, someone of another company, nobody, too many, no message, unknown fields', async () => {
      const bad = (body: object) => api('emp1', 'post', '/engage/my/kudos').send({ to: [users.emp2], value: 'Own it', message: 'Thanks!', ...body }).expect(400);
      await bad({ to: [users.emp1] });
      await bad({ value: 'Be cool' });
      await bad({ badge: 'Rock star' });
      await bad({ to: [users.empB] });
      await bad({ to: [] });
      await bad({ to: Array.from({ length: 21 }, () => randomUUID()) });
      await bad({ message: ' ' });
      await bad({ points: 50 });
    });

    it('a kudos is posted on the company space and the wall; the people thanked are told; likes work', async () => {
      const k = (await api('emp1', 'post', '/engage/my/kudos').send({ to: [users.emp2, users.hr], value: 'Own it', badge: 'Team player', message: 'Fixed the jam in 20 minutes.' }).expect(201)).body;
      expect(k.held).toBe(false);
      ids.kudos = k.id;
      const wall = (await api('emp2', 'get', '/engage/my/kudos').expect(200)).body;
      expect(wall.kudos[0]).toMatchObject({ id: k.id, from: `emp1 ${run}`, value: 'Own it', badge: 'Team player', body: 'Fixed the jam in 20 minutes.' });
      expect(wall.kudos[0].to.sort()).toEqual([`emp2 ${run}`, `hr ${run}`].sort());
      expect(wall.values.find((v: { value: string }) => v.value === 'Own it').count).toBe(1);
      expect((await api('emp2', 'get', '/engage/my/kudos?value=Customer%20first').expect(200)).body.kudos).toEqual([]);
      const feed = (await api('emp2', 'get', '/engage/my/feed').expect(200)).body.posts as { id: string; kudos: { value: string } | null }[];
      expect(feed.find((p) => p.id === k.id)?.kudos?.value).toBe('Own it');
      for (const who of ['emp2', 'hr'] as const) expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users[who], type: 'engage.kudos.received', entityId: k.id } }))).toBe(1);
      expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users.emp1, type: 'engage.kudos.received' } }))).toBe(0);
      expect((await api('emp2', 'post', `/engage/my/posts/${k.id}/like`).expect(201)).body.liked).toBe(true);
    });

    it('a blocked word holds it: nobody is told, the wall does not show it, the moderator sees it', async () => {
      const k = (await api('emp2', 'post', '/engage/my/kudos').send({ to: [users.emp1], value: 'Own it', message: 'You absolute idiot genius' }).expect(201)).body;
      expect(k.held).toBe(true);
      expect(((await api('emp1', 'get', '/engage/my/kudos').expect(200)).body.kudos as { id: string }[]).map((x) => x.id)).not.toContain(k.id);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.kudos.received', entityId: k.id } }))).toBe(0);
      expect(((await api('hr', 'get', '/engage/moderation').expect(200)).body as { id: string }[]).map((x) => x.id)).toContain(k.id);
    });

    it('another company sees none of it (kudos)', async () => {
      expect((await api('empB', 'get', '/engage/my/kudos').expect(200)).body.kudos).toEqual([]);
      await api('empB', 'post', `/engage/my/posts/${ids.kudos}/like`).expect(404);
    });
  });

  describe('items 74 and 75: surveys, results, action plans; polls', () => {
    const Q = [
      { id: 'enps', text: 'How likely are you to recommend us?', kind: 'enps', theme: 'eNPS' },
      { id: 'clarity', text: 'I know what is expected of me.', kind: 'rating', theme: 'Clarity' },
      { id: 'workload', text: 'My workload was…', kind: 'single', options: ['Light', 'Right', 'Heavy'] },
      { id: 'change', text: 'What should we change?', kind: 'text' },
    ];
    const SURVEY = { name: 'Pulse, this month', type: 'pulse', anonymous: true, minGroup: 3, questions: Q, locationIds: [] as string[], departmentIds: [] as string[], opensOn: today, closesOn: shift(7), remind: true };
    const ANSWERS = { enps: 9, clarity: 4, workload: 'Right', change: 'More training' };

    it('a manager and three reports join (for team results)', async () => {
      const passwordHash = await argon2.hash(PASSWORD);
      for (const who of ['mgr', 'r1', 'r2', 'r3'] as const) {
        users[who] = (await inA((tx) => tx.user.create({ data: { organizationId: org.A.id, email: `${who}@eng-${run}.test`, name: `${who} ${run}`, passwordHash, role: 'panel' } }))).id;
        token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `${who}@eng-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
      }
      const hireIn = async (who: Who, manager: string | null) =>
        (await api('adminA', 'post', '/people/employees').send({ legalEntityId: ids.entityA, status: 'confirmed', reason: 'Joined', givenName: who, familyName: run, joinedOn: today, userId: users[who], workEmail: `${who}@eng-${run}.test`, assignment: { locationId: ids.HSRA, departmentId: ids.OPSA, designationId: ids.desigA, employmentTypeId: ids.permA, managerEmployeeId: manager } }).expect(201)).body.id as string;
      ids.mgrEmp = await hireIn('mgr', null);
      for (const who of ['r1', 'r2', 'r3'] as const) await hireIn(who, ids.mgrEmp);
    });

    it('surveys need engage.survey.manage; the builder refuses a named pulse, bad dates and bad questions', async () => {
      await api('emp1', 'get', '/engage/surveys').expect(403);
      await api('mgr', 'post', '/engage/surveys').send(SURVEY).expect(403);
      const o = (await api('hr', 'get', '/engage/surveys/options').expect(200)).body;
      expect(o.minGroup).toBe(5);
      expect(o.starters.pulse.length).toBeGreaterThan(0);
      const bad = (body: object) => api('hr', 'post', '/engage/surveys').send({ ...SURVEY, ...body }).expect(400);
      await bad({ anonymous: false });
      await bad({ closesOn: shift(-1) });
      await bad({ minGroup: 2 });
      await bad({ questions: [{ id: 'a', text: 'Pick one', kind: 'single', options: ['Only'] }] });
      await bad({ questions: [{ id: 'a', text: 'Rate it', kind: 'rating', options: ['x', 'y'] }] });
      await bad({ questions: [Q[0], { ...Q[1], id: 'enps' }] });
      await bad({ questions: [{ id: 'a', text: 'Hmm?', kind: 'slider' }] });
      await bad({ locationIds: [ids.HSRB] });
      // ENG-04 audience size: the survey key only; another company's location is refused.
      await api('mgr', 'post', '/engage/surveys/reach').send({ locationIds: [], departmentIds: [] }).expect(403);
      await api('hr', 'post', '/engage/surveys/reach').send({ locationIds: [ids.HSRB], departmentIds: [] }).expect(400);
    });

    it('a draft changes until launch; launch invites the audience today and locks it', async () => {
      const s = (await api('hr', 'post', '/engage/surveys').send(SURVEY).expect(201)).body;
      ids.survey = s.id;
      await api('hr', 'put', `/engage/surveys/${s.id}`).send({ ...SURVEY, name: 'Pulse, this month (v2)' }).expect(200);
      await api('emp1', 'get', `/engage/my/surveys/${s.id}`).expect(404);
      const reach = (await api('hr', 'post', '/engage/surveys/reach').send({ locationIds: SURVEY.locationIds, departmentIds: SURVEY.departmentIds }).expect(200)).body.count;
      expect(reach).toBe(7);
      expect((await api('hr', 'post', `/engage/surveys/${s.id}/launch`).expect(201)).body.invited).toBe(reach);
      await api('hr', 'post', `/engage/surveys/${s.id}/launch`).expect(409);
      expect((await api('hr', 'put', `/engage/surveys/${s.id}`).send({ ...SURVEY, anonymous: true, name: 'Changed' }).expect(409)).body.code).toBe('ENGAGE_SURVEY_LAUNCHED');
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.survey.open', entityId: s.id } }))).toBe(7);
      const list = (await api('hr', 'get', '/engage/surveys').expect(200)).body as { id: string; status: string; invited: number }[];
      expect(list.find((x) => x.id === s.id)).toMatchObject({ status: 'open', invited: 7 });
    });

    it('answering: each answer is checked; once only; never stored with the person; not for the uninvited', async () => {
      expect(((await api('emp1', 'get', '/engage/my/surveys').expect(200)).body as { id: string }[]).map((x) => x.id)).toContain(ids.survey);
      expect((await api('emp1', 'get', `/engage/my/surveys/${ids.survey}`).expect(200)).body).toMatchObject({ anonymous: true, answered: false, closed: false });
      const send = (who: Who, answers: object) => api(who, 'post', `/engage/my/surveys/${ids.survey}/answers`).send({ answers });
      await send('emp1', { enps: 11 }).expect(400);
      await send('emp1', { clarity: 6 }).expect(400);
      await send('emp1', { workload: 'Maybe' }).expect(400);
      await send('emp1', { nope: 'x' }).expect(400);
      await send('emp1', {}).expect(400);
      await send('emp1', ANSWERS).expect(201);
      expect((await send('emp1', ANSWERS).expect(409)).body.code).toBe('ENGAGE_SURVEY_ANSWERED');
      await send('noJob', ANSWERS).expect(404);
      await send('empB', ANSWERS).expect(404);
      expect(((await api('emp1', 'get', '/engage/my/surveys').expect(200)).body as { id: string }[]).map((x) => x.id)).not.toContain(ids.survey);
      const rows = await inA((tx) => tx.engSurveyResponse.findMany({ where: { surveyId: ids.survey } }));
      expect(rows).toHaveLength(1);
      expect(rows[0].namedUserId).toBeNull();
      expect(JSON.stringify(rows[0])).not.toContain(users.emp1);
      const audits = await inA((tx) => tx.auditLog.findMany({ where: { entityId: ids.survey, action: 'engage.survey.answered' } }));
      expect(audits.map((a) => a.actorUserId)).toEqual([null]);
    });

    it('a manager sees the team only from the smallest group up, and only then keeps an action plan; HR sees every plan', async () => {
      const send = (who: Who) => api(who, 'post', `/engage/my/surveys/${ids.survey}/answers`).send({ answers: ANSWERS }).expect(201);
      await send('r1');
      await send('r2');
      expect((await api('mgr', 'get', `/engage/my/team-surveys/${ids.survey}`).expect(200)).body).toMatchObject({ responded: 2, suppressed: true, enps: null });
      const plan = { focus: 'Clarity', status: 'draft', items: [{ id: 'a1', action: 'Weekly priorities', dueOn: shift(10), done: false }] };
      await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send(plan).expect(400);
      await send('r3');
      const team = (await api('mgr', 'get', `/engage/my/team-surveys/${ids.survey}`).expect(200)).body;
      expect(team).toMatchObject({ responded: 3, suppressed: false, enps: { score: 100, n: 3 } });
      expect(team.themes).toEqual([{ theme: 'Clarity', favourable: 100 }]);
      expect(((await api('mgr', 'get', '/engage/my/team-surveys').expect(200)).body as { id: string; shown: boolean }[]).find((x) => x.id === ids.survey)?.shown).toBe(true);
      await api('emp2', 'get', `/engage/my/team-surveys/${ids.survey}`).expect(404);
      await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send({ ...plan, status: 'completed', items: [] }).expect(400);
      await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send({ ...plan, status: 'ship' }).expect(400);
      await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send(plan).expect(200);
      await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send({ ...plan, status: 'shared' }).expect(200);
      expect((await api('mgr', 'get', `/engage/my/team-surveys/${ids.survey}/plan`).expect(200)).body).toMatchObject({ focus: 'Clarity', status: 'shared' });
      await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send({ ...plan, status: 'completed' }).expect(200);
      expect((await api('mgr', 'put', `/engage/my/team-surveys/${ids.survey}/plan`).send(plan).expect(409)).body.code).toBe('ENGAGE_PLAN_DONE');
      const hrPlans = (await api('hr', 'get', `/engage/surveys/${ids.survey}/plans`).expect(200)).body;
      expect(hrPlans.plans).toEqual([expect.objectContaining({ manager: `mgr ${run}`, focus: 'Clarity', status: 'completed' })]);
      await api('mgr', 'get', `/engage/surveys/${ids.survey}/plans`).expect(403);
    });

    it('company results: overall, departments below the smallest group hidden and not choosable', async () => {
      const r = (await api('hr', 'get', `/engage/surveys/${ids.survey}/results`).expect(200)).body;
      expect(r).toMatchObject({ responded: 4, invited: 7, suppressed: false, enps: { n: 4 } });
      expect(r.departments).toEqual([expect.objectContaining({ name: 'OPS', size: 4, shown: true })]);
      expect(r.choices[0].counts).toEqual([{ option: 'Light', count: 0 }, { option: 'Right', count: 4 }, { option: 'Heavy', count: 0 }]);
      await api('hr', 'get', `/engage/surveys/${ids.survey}/results?departmentId=${ids.ENGA}`).expect(400);
      expect((await api('hr', 'get', `/engage/surveys/${ids.survey}/results?departmentId=${ids.OPSA}`).expect(200)).body.suppressed).toBe(false);
    });

    it('closing: closed early stops answers', async () => {
      await api('hr', 'post', `/engage/surveys/${ids.survey}/close`).expect(201);
      await api('hr', 'post', `/engage/surveys/${ids.survey}/close`).expect(409);
      expect((await api('emp2', 'post', `/engage/my/surveys/${ids.survey}/answers`).send({ answers: ANSWERS }).expect(409)).body.code).toBe('ENGAGE_SURVEY_NOT_OPEN');
      expect((await api('emp2', 'get', `/engage/my/surveys/${ids.survey}`).expect(200)).body.closed).toBe(true);
    });

    it('a named exit survey keeps who answered; the reminder goes 3 days before closing to non-answerers only, once', async () => {
      const s = (await api('hr', 'post', '/engage/surveys').send({ ...SURVEY, name: 'Exit', type: 'exit', anonymous: false, closesOn: shift(2), questions: [Q[2]] }).expect(201)).body;
      await api('hr', 'post', `/engage/surveys/${s.id}/launch`).expect(201);
      await api('emp1', 'post', `/engage/my/surveys/${s.id}/answers`).send({ answers: { workload: 'Heavy' } }).expect(201);
      expect((await inA((tx) => tx.engSurveyResponse.findFirstOrThrow({ where: { surveyId: s.id } }))).namedUserId).toBe(users.emp1);
      await surveys.remindDue(today);
      const reminded = await inA((tx) => tx.userNotification.findMany({ where: { type: 'engage.survey.reminder', entityId: s.id }, select: { recipientUserId: true } }));
      expect(reminded).toHaveLength(6);
      expect(reminded.map((n) => n.recipientUserId)).not.toContain(users.emp1);
      await surveys.remindDue(today);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.survey.reminder', entityId: s.id } }))).toBe(6);
    });

    it('polls: 2 to 5 different options and a closing day; one vote each; counts after voting; not after closing', async () => {
      const hsr = ((await api('emp1', 'get', '/engage/my/spaces').expect(200)).body as { id: string; name: string }[]).find((x) => x.name === 'Hosur plant')!.id;
      const poll = (body: object) => api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'Breakfast on Friday?', options: ['Idli', 'Pongal'], closesOn: shift(2), ...body });
      await poll({ options: ['Idli'] }).expect(400);
      await poll({ options: ['Idli', 'idli'] }).expect(400);
      await poll({ options: ['a', 'b', 'c', 'd', 'e', 'f'] }).expect(400);
      await poll({ closesOn: shift(-1) }).expect(400);
      await poll({ closesOn: undefined }).expect(400);
      await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'Plain', closesOn: shift(2) }).expect(400);
      const p = (await poll({}).expect(201)).body;
      const seen = ((await api('r1', 'get', '/engage/my/feed').expect(200)).body.posts as { id: string; kind: string; poll: { votes: number[] | null } }[]).find((x) => x.id === p.id)!;
      expect(seen.kind).toBe('poll');
      expect(seen.poll.votes).toBeNull();
      await api('r1', 'post', `/engage/my/posts/${p.id}/vote`).send({ option: 2 }).expect(400);
      expect((await api('r1', 'post', `/engage/my/posts/${p.id}/vote`).send({ option: 1 }).expect(201)).body).toMatchObject({ myVote: 1, votes: [0, 1] });
      expect((await api('r1', 'post', `/engage/my/posts/${p.id}/vote`).send({ option: 0 }).expect(409)).body.code).toBe('ENGAGE_ALREADY_VOTED');
      await api('emp2', 'post', `/engage/my/posts/${p.id}/vote`).send({ option: 0 }).expect(404);
      await inA((tx) => tx.engPost.update({ where: { id: p.id }, data: { pollClosesOn: new Date(`${shift(-1)}T00:00:00Z`) } }));
      expect((await api('r2', 'post', `/engage/my/posts/${p.id}/vote`).send({ option: 0 }).expect(409)).body.code).toBe('ENGAGE_POLL_CLOSED');
      const closed = ((await api('r2', 'get', '/engage/my/feed').expect(200)).body.posts as { id: string; poll: { closed: boolean; votes: number[] } }[]).find((x) => x.id === p.id)!;
      expect(closed.poll).toMatchObject({ closed: true, votes: [0, 1] });
    });

    it('answer 3319 (1): events: a start in the future, seats, reply-by; Going / Maybe / Not going; full; closed; reminded the day before once', async () => {
      const hsr = ((await api('emp1', 'get', '/engage/my/spaces').expect(200)).body as { id: string; name: string }[]).find((x) => x.name === 'Hosur plant')!.id;
      const start = new Date(Date.now() + 3 * 86_400_000).toISOString();
      const ev = (event: object, extra: object = {}) => api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'Diwali lunch in the canteen', event: { startsAt: start, seats: 1, ...event }, ...extra });
      await ev({ startsAt: new Date(Date.now() - 60_000).toISOString() }).expect(400);
      await ev({ startsAt: shift(3) }).expect(400);
      await ev({ endsAt: new Date(Date.now() - 60_000).toISOString() }).expect(400);
      await ev({ replyBy: shift(5) }).expect(400);
      await ev({ seats: 0 }).expect(400);
      await ev({}, { options: ['a', 'b'], closesOn: shift(2) }).expect(400);
      const p = (await ev({ venue: 'Canteen, block B', replyBy: shift(2) }).expect(201)).body;
      const seen = ((await api('r1', 'get', '/engage/my/feed').expect(200)).body.posts as { id: string; kind: string; event: object }[]).find((x) => x.id === p.id)!;
      expect(seen).toMatchObject({ kind: 'event', event: { venue: 'Canteen, block B', seats: 1, going: 0, mine: null, full: false, closed: false } });
      expect((await api('r1', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'going' }).expect(200)).body).toMatchObject({ going: 1, mine: 'going', full: true });
      await api('r1', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'going' }).expect(200);
      expect((await api('r2', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'going' }).expect(409)).body.code).toBe('ENGAGE_EVENT_FULL');
      expect((await api('r2', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'maybe' }).expect(200)).body).toMatchObject({ going: 1, maybe: 1, mine: 'maybe' });
      await api('r2', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'yes' }).expect(400);
      await api('emp2', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'going' }).expect(404);
      await api('empB', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'going' }).expect(404);
      // It is in the calendar link of people who answered Going or Maybe, not of others.
      const cal = app.get(CalendarFeedService) as unknown as { events: (tx: unknown, c: unknown, userId: string, now: Date) => Promise<{ id: string; summary: string }[]> };
      const inCal = (who: Who) => inA((tx) => cal.events(tx, { organizationId: org.A.id, isSuperAdmin: false }, users[who], new Date()));
      expect((await inCal('r1')).filter((e) => e.id === `event-${p.id}`).map((e) => e.summary)).toEqual(['Event: Diwali lunch in the canteen']);
      expect((await inCal('r3')).some((e) => e.id === `event-${p.id}`)).toBe(false);
      // A poll is not an event.
      const poll = (await api('emp1', 'post', '/engage/my/posts').send({ spaceId: hsr, body: 'Tea?', options: ['Yes', 'No'], closesOn: shift(2) }).expect(201)).body;
      await api('r1', 'post', `/engage/my/posts/${poll.id}/rsvp`).send({ answer: 'going' }).expect(400);
      // The day before: Going and Maybe reminded, once; Not going never.
      await api('emp1', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'not_going' }).expect(200);
      const feed = app.get(FeedService);
      const dayBefore = new Date(new Date(start).getTime() - 86_400_000);
      expect(await feed.remindEvents(dayBefore)).toBeGreaterThanOrEqual(1);
      expect(await feed.remindEvents(dayBefore)).toBe(0);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.event.reminder', entityId: p.id } }))).toBe(2);
      // Replies close after the reply-by day.
      await inA((tx) => tx.engPost.update({ where: { id: p.id }, data: { eventReplyBy: new Date(`${shift(-1)}T00:00:00Z`) } }));
      expect((await api('r2', 'post', `/engage/my/posts/${p.id}/rsvp`).send({ answer: 'not_going' }).expect(409)).body.code).toBe('ENGAGE_EVENT_CLOSED');
    });

    it('another company sees none of it (surveys)', async () => {
      expect((await api('adminB', 'get', '/engage/surveys').expect(200)).body).toEqual([]);
      await api('adminB', 'get', `/engage/surveys/${ids.survey}/results`).expect(404);
      await api('empB', 'get', `/engage/my/surveys/${ids.survey}`).expect(404);
      expect((await api('empB', 'get', '/engage/my/surveys').expect(200)).body).toEqual([]);
    });
  });

  describe('follow-ups 2664, 2666, 2668', () => {
    const Q = [
      { id: 'enps', text: 'How likely are you to recommend us?', kind: 'enps', theme: 'eNPS' },
      { id: 'clarity', text: 'I know what is expected of me.', kind: 'rating', theme: 'Clarity' },
    ];
    const BASE = { name: 'Monthly pulse', type: 'pulse', anonymous: true, minGroup: 3, questions: Q, locationIds: [] as string[], departmentIds: [] as string[], opensOn: today, closesOn: shift(7), remind: false };
    const addMonths = (d: string, n: number) => {
      const [y, m, dd] = d.split('-').map(Number);
      const t = new Date(Date.UTC(y, m - 1 + n, 1));
      const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
      return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(dd, last))).toISOString().slice(0, 10);
    };

    it('2668: the results export holds only what the results page shows; no text answers; the key only', async () => {
      await api('emp1', 'get', `/engage/surveys/${ids.survey}/results/csv`).expect(403);
      const csv = (await api('hr', 'get', `/engage/surveys/${ids.survey}/results/csv`).expect(200)).text;
      expect(csv).toMatch(/^Survey,/);
      expect(csv).toContain('Theme,Favourable %');
      expect(csv).not.toContain('More training');
      const shown = (await api('hr', 'get', `/engage/surveys/${ids.survey}/results`).expect(200)).body.departments.filter((d: { shown: boolean }) => d.shown).map((d: { name: string }) => d.name);
      expect(csv).toContain(`Theme,Favourable %,${shown.join(',')}`);
      expect(csv).not.toMatch(/not shown/); // every department here is at or above the smallest group
      expect(await inA((tx) => tx.auditLog.count({ where: { action: 'engage.survey.results_exported', entityId: ids.survey } }))).toBe(1);
      await api('adminB', 'get', `/engage/surveys/${ids.survey}/results/csv`).expect(404);
    });

    it('2664: a monthly survey makes its next run (launched, invited) when it is due, once', async () => {
      const surveys = app.get(SurveysService);
      await api('hr', 'post', '/engage/surveys').send({ ...BASE, repeat: 'weekly' }).expect(400);
      await api('hr', 'post', '/engage/surveys').send({ ...BASE, autoInvite: true }).expect(400);
      const id = (await api('hr', 'post', '/engage/surveys').send({ ...BASE, repeat: 'monthly' }).expect(201)).body.id;
      expect((await api('hr', 'get', `/engage/surveys/${id}`).expect(200)).body.repeat).toBe('monthly');
      await api('hr', 'post', `/engage/surveys/${id}/launch`).expect(201);
      expect((await surveys.cycleDue(today)).repeated).toBe(0);
      const due = addMonths(today, 1);
      expect((await surveys.cycleDue(due)).repeated).toBe(1);
      expect((await surveys.cycleDue(due)).repeated).toBe(0);
      const next = await inA((tx) => tx.engSurvey.findFirstOrThrow({ where: { name: { startsWith: 'Monthly pulse · ' } } }));
      expect(next).toMatchObject({ repeat: 'monthly', repeatedAt: null });
      expect(next.launchedAt).not.toBeNull();
      expect(next.opensOn.toISOString().slice(0, 10)).toBe(due);
      expect(await inA((tx) => tx.engSurveyInvite.count({ where: { surveyId: next.id } }))).toBeGreaterThan(0);
    });

    it('2664: an automatic onboarding survey invites joiners its days after joining, once; an exit survey invites accepted exits', async () => {
      const surveys = app.get(SurveysService);
      const make = async (body: object) => {
        const id = (await api('hr', 'post', '/engage/surveys').send({ ...BASE, type: 'onboarding', anonymous: false, autoInvite: true, closesOn: shift(60), ...body }).expect(201)).body.id;
        expect((await api('hr', 'post', `/engage/surveys/${id}/launch`).expect(201)).body.invited).toBe(0);
        return id;
      };
      const later = await make({ name: 'Onboarding, day 30', autoAfterDays: 30 });
      const now = await make({ name: 'Onboarding, day 0', autoAfterDays: 0 });
      await surveys.cycleDue(today);
      expect(await inA((tx) => tx.engSurveyInvite.count({ where: { surveyId: later } }))).toBe(0);
      const first = await inA((tx) => tx.engSurveyInvite.count({ where: { surveyId: now } }));
      expect(first).toBeGreaterThan(0);
      await surveys.cycleDue(today);
      expect(await inA((tx) => tx.engSurveyInvite.count({ where: { surveyId: now } }))).toBe(first);
      expect(await inA((tx) => tx.userNotification.count({ where: { type: 'engage.survey.open', entityId: now } }))).toBe(first);
      // Exit: only people whose exit was accepted after the survey launched.
      const exit = await make({ name: 'Exit interview survey', type: 'exit' });
      const r3 = await inA((tx) => tx.employee.findFirstOrThrow({ where: { organizationId: org.A.id, userId: users.r3 }, select: { id: true, personId: true } }));
      const e = await inA((tx) => tx.employment.findFirstOrThrow({ where: { organizationId: org.A.id, employeeId: r3.id } }));
      const lwd = new Date(`${shift(30)}T00:00:00Z`);
      await inA((tx) => tx.exitCase.create({ data: { organizationId: org.A.id, employmentId: e.id, employeeId: r3.id, personId: r3.personId, exitType: 'resignation', initiatedBy: 'employee', submittedOn: new Date(`${today}T00:00:00Z`), noticePeriod: '30d', standardLwd: lwd, approvedLwd: lwd, status: 'accepted', acceptedAt: new Date() } }));
      await surveys.cycleDue(today);
      expect((await inA((tx) => tx.engSurveyInvite.findMany({ where: { surveyId: exit }, select: { userId: true } }))).map((i) => i.userId)).toEqual([users.r3]);
    });

    it('2666: Route to HR tells HR the author and the count (never the words), once; the key only', async () => {
      // emp2 is HR for this test (may raise a disciplinary case), so someone other than the moderator is told.
      await inA(async (tx) => {
        const pp = await tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `hr-cases-${run}`, permissionsJson: JSON.stringify(['case.disciplinary.raise']) } });
        await tx.user.update({ where: { id: users.emp2 }, data: { permissionProfileId: pp.id } });
      });
      await api('emp1', 'post', `/engage/moderation/posts/${ids.held}/route-to-hr`).expect(403);
      await api('hr', 'post', `/engage/moderation/things/${ids.held}/route-to-hr`).expect(400);
      expect((await api('hr', 'post', `/engage/moderation/posts/${ids.held}/route-to-hr`).expect(201)).body.routed).toBeGreaterThanOrEqual(1);
      expect((await api('hr', 'post', `/engage/moderation/posts/${ids.held}/route-to-hr`).expect(409)).body.code).toBe('ENGAGE_ROUTED');
      const n = await inA((tx) => tx.userNotification.findFirstOrThrow({ where: { recipientUserId: users.emp2, type: 'engage.moderation.routed' } }));
      expect(n.contextText).toMatch(/emp1 .*: \d+ earlier moderation actions/);
      expect(n.contextText).not.toMatch(/IDIOT/i);
      expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users.emp1, type: 'engage.moderation.routed' } }))).toBe(0);
      await api('adminB', 'post', `/engage/moderation/posts/${ids.held}/route-to-hr`).expect(404);
    });
  });

  describe('answers 3319 (3), (4): the ideas box and ask-leadership sessions', () => {
    type Ask = { id: string; title: string | null; author: string | null; votes: number; voted: boolean; status: string; reply: { text: string } | null; state: string; mine: boolean };
    const ideas = async (who: Who) => (await api(who, 'get', '/engage/my/ideas').expect(200)).body as { canAnonymous: boolean; canManage: boolean; ideas: Ask[] };

    it('ideas: share, upvote (a toggle), HR sets the status with a reply and the author is told; the key only', async () => {
      await api('emp1', 'post', '/engage/my/ideas').send({ body: 'No title' }).expect(400);
      await api('emp1', 'post', '/engage/my/ideas').send({ title: 'Ok', body: 'Too short a title' }).expect(400);
      const idea = (await api('emp1', 'post', '/engage/my/ideas').send({ title: 'Water cooler on floor 2', body: 'The walk to floor 1 takes ten minutes.' }).expect(201)).body;
      expect(idea.state).toBe('published');
      expect((await api('emp2', 'post', `/engage/my/asks/${idea.id}/vote`).expect(200)).body).toEqual({ voted: true, votes: 1 });
      expect((await api('emp2', 'post', `/engage/my/asks/${idea.id}/vote`).expect(200)).body).toEqual({ voted: false, votes: 0 });
      await api('emp2', 'post', `/engage/my/asks/${idea.id}/vote`).expect(200);
      expect((await ideas('emp2')).ideas.find((x) => x.id === idea.id)).toMatchObject({ author: expect.stringContaining('emp1'), votes: 1, voted: true, status: 'new', mine: false });
      expect((await ideas('emp2')).canManage).toBe(false);
      await api('emp1', 'put', `/engage/moderation/asks/${idea.id}`).send({ status: 'planned', reply: 'Yes' }).expect(403);
      await api('hr', 'put', `/engage/moderation/asks/${idea.id}`).send({ status: 'planned' }).expect(400);
      await api('hr', 'put', `/engage/moderation/asks/${idea.id}`).send({ status: 'answered', reply: 'x' }).expect(400);
      await api('hr', 'put', `/engage/moderation/asks/${idea.id}`).send({ status: 'planned', reply: 'Ordered; it arrives next month.' }).expect(200);
      expect((await ideas('emp1')).ideas.find((x) => x.id === idea.id)).toMatchObject({ status: 'planned', reply: { text: 'Ordered; it arrives next month.' } });
      expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users.emp1, type: 'engage.ask.replied', entityId: idea.id } }))).toBe(1);
      expect(await inA((tx) => tx.auditLog.count({ where: { entityId: idea.id, action: 'engage.ask.responded' } }))).toBe(1);
      // Another company sees none of it.
      expect((await ideas('empB')).ideas.some((x) => x.id === idea.id)).toBe(false);
      await api('empB', 'post', `/engage/my/asks/${idea.id}/vote`).expect(404);
    });

    it('ideas: anonymous only when the company allows it, and then no name is kept anywhere; a blocked word holds it for a moderator', async () => {
      expect((await ideas('emp1')).canAnonymous).toBe(false);
      await api('emp1', 'post', '/engage/my/ideas').send({ title: 'Quiet room', body: 'A room for calls.', anonymous: true }).expect(400);
      const on = await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'engage.ideas_anonymous', value: 'on' } }));
      const anon = (await api('emp1', 'post', '/engage/my/ideas').send({ title: 'Quiet room', body: 'A room for calls.', anonymous: true }).expect(201)).body;
      expect(await inA((tx) => tx.engAsk.findUniqueOrThrow({ where: { id: anon.id } }))).toMatchObject({ authorUserId: null });
      expect(await inA((tx) => tx.auditLog.findFirstOrThrow({ where: { entityId: anon.id } }))).toMatchObject({ actorUserId: null });
      expect((await ideas('hr')).ideas.find((x) => x.id === anon.id)).toMatchObject({ author: null, mine: false });
      await inA((tx) => tx.setting.delete({ where: { id: on.id } }));
      const held = (await api('emp1', 'post', '/engage/my/ideas').send({ title: 'Fire the idiot manager', body: 'Please.' }).expect(201)).body;
      expect(held.state).toBe('held');
      expect((await ideas('emp2')).ideas.some((x) => x.id === held.id)).toBe(false);
      expect((await ideas('emp1')).ideas.find((x) => x.id === held.id)?.state).toBe('held');
      await api('emp2', 'post', `/engage/my/asks/${held.id}/vote`).expect(404);
      await api('emp1', 'post', `/engage/moderation/asks/${held.id}/state`).send({ action: 'hide' }).expect(403);
      expect((await api('hr', 'post', `/engage/moderation/asks/${held.id}/state`).send({ action: 'hide' }).expect(200)).body.state).toBe('hidden');
      await api('hr', 'post', `/engage/moderation/asks/${held.id}/state`).send({ action: 'hide' }).expect(409);
      expect((await ideas('emp1')).ideas.some((x) => x.id === held.id)).toBe(false);
    });

    it('sessions: engage.announce plans one; questions only while open; HR answers; another company sees none', async () => {
      await api('emp1', 'post', '/engage/announcements/qa').send({ title: 'Ask the CEO', opensOn: today, closesOn: shift(7) }).expect(403);
      await api('hr', 'post', '/engage/announcements/qa').send({ title: 'Ask the CEO', opensOn: shift(-1), closesOn: shift(7) }).expect(400);
      await api('hr', 'post', '/engage/announcements/qa').send({ title: 'Ask the CEO', opensOn: shift(3), closesOn: shift(1) }).expect(400);
      await api('hr', 'post', '/engage/announcements/qa').send({ title: 'Ask the CEO', opensOn: today, closesOn: shift(120) }).expect(400);
      const s = (await api('hr', 'post', '/engage/announcements/qa').send({ title: 'Ask the CEO, December', about: 'Arjun answers live on the 20th.', opensOn: today, closesOn: shift(7) }).expect(201)).body;
      const later = (await api('hr', 'post', '/engage/announcements/qa').send({ title: 'Ask the CFO', opensOn: shift(10), closesOn: shift(12) }).expect(201)).body;
      const list = (await api('emp1', 'get', '/engage/my/qa').expect(200)).body as { canPlan: boolean; sessions: { id: string; open: boolean }[] };
      expect(list.canPlan).toBe(false);
      expect(list.sessions.find((x) => x.id === s.id)?.open).toBe(true);
      expect(list.sessions.find((x) => x.id === later.id)?.open).toBe(false);
      expect((await api('emp1', 'post', `/engage/my/qa/${later.id}/questions`).send({ body: 'When is the bonus?' }).expect(409)).body.code).toBe('ENGAGE_QA_CLOSED');
      await api('emp1', 'post', `/engage/my/qa/${s.id}/questions`).send({ title: 'No', body: 'Titles are for ideas' }).expect(400);
      await api('emp1', 'post', `/engage/my/qa/${s.id}/questions`).send({ body: 'Anonymous?', anonymous: true }).expect(400);
      const q = (await api('emp1', 'post', `/engage/my/qa/${s.id}/questions`).send({ body: 'Will we open a Pune office?' }).expect(201)).body;
      await api('emp2', 'post', `/engage/my/asks/${q.id}/vote`).expect(200);
      await api('hr', 'put', `/engage/moderation/asks/${q.id}`).send({ status: 'planned', reply: 'x' }).expect(400);
      await api('hr', 'put', `/engage/moderation/asks/${q.id}`).send({ status: 'answered', reply: 'Yes, in March.' }).expect(200);
      const board = (await api('emp2', 'get', `/engage/my/qa/${s.id}`).expect(200)).body as { session: { questions: number }; questions: Ask[] };
      expect(board.session.questions).toBe(1);
      expect(board.questions[0]).toMatchObject({ votes: 1, voted: true, status: 'answered', reply: { text: 'Yes, in March.' } });
      await api('adminB', 'get', `/engage/my/qa/${s.id}`).expect(404);
      await api('empB', 'post', `/engage/my/qa/${s.id}/questions`).send({ body: 'Hello?' }).expect(404);
      expect(((await api('empB', 'get', '/engage/my/qa').expect(200)).body.sessions as unknown[]).length).toBe(0);
    });
  });

  describe('answer 3319 (5): interest groups', () => {
    it('off by default; asked for, approved by HR (the asker joins); join, post, leave; declined with a reason; names unique; another company sees none', async () => {
      expect((await api('emp1', 'get', '/engage/my/groups').expect(200)).body).toMatchObject({ on: false, canDecide: false });
      await api('emp1', 'post', '/engage/my/groups').send({ name: 'Weekend cricket' }).expect(403);
      const on = await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'engage.interest_groups', value: 'on' } }));
      await api('emp1', 'post', '/engage/my/groups').send({ name: 'ab' }).expect(400);
      await api('emp1', 'post', '/engage/my/groups').send({ name: 'Idiot club' }).expect(400);
      const g = (await api('emp1', 'post', '/engage/my/groups').send({ name: 'Weekend cricket', about: 'Tennis-ball cricket on Saturdays.' }).expect(201)).body;
      expect((await api('emp2', 'post', '/engage/my/groups').send({ name: 'weekend CRICKET' }).expect(409)).body.code).toBe('ENGAGE_GROUP_EXISTS');
      // Not a space until approved.
      expect(((await api('emp1', 'get', '/engage/my/spaces').expect(200)).body as { id: string }[]).some((x) => x.id === g.id)).toBe(false);
      expect((await api('hr', 'get', '/engage/my/groups').expect(200)).body.requests.map((r: { id: string }) => r.id)).toContain(g.id);
      expect((await api('emp2', 'get', '/engage/my/groups').expect(200)).body.requests).toEqual([]);
      await api('emp1', 'post', `/engage/moderation/groups/${g.id}`).send({ decision: 'approve' }).expect(403);
      await api('hr', 'post', `/engage/moderation/groups/${g.id}`).send({ decision: 'decline' }).expect(400);
      expect((await api('hr', 'post', `/engage/moderation/groups/${g.id}`).send({ decision: 'approve' }).expect(200)).body.state).toBe('active');
      await api('hr', 'post', `/engage/moderation/groups/${g.id}`).send({ decision: 'approve' }).expect(404);
      expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users.emp1, type: 'engage.group.decided', entityId: g.id } }))).toBe(1);
      const dir = (who: Who) => api(who, 'get', '/engage/my/spaces').expect(200).then((r) => (r.body as { id: string; kind: string; members: number; joined: boolean }[]).find((x) => x.id === g.id));
      expect(await dir('emp1')).toMatchObject({ kind: 'interest', members: 1, joined: true });
      expect(await dir('emp2')).toMatchObject({ joined: false });
      // Only members post and read there.
      await api('emp2', 'post', '/engage/my/posts').send({ spaceId: g.id, body: 'Can I play?' }).expect(404);
      expect((await api('emp2', 'post', `/engage/my/spaces/${g.id}/join`).expect(200)).body).toEqual({ joined: true, members: 2 });
      const post = (await api('emp2', 'post', '/engage/my/posts').send({ spaceId: g.id, body: 'Can I play?' }).expect(201)).body;
      expect(post.state).toBe('published');
      expect(((await api('emp1', 'get', `/engage/my/feed?spaceId=${g.id}`).expect(200)).body.posts as { id: string }[]).map((p) => p.id)).toContain(post.id);
      await api('r1', 'get', `/engage/my/feed?spaceId=${g.id}`).expect(404);
      expect((await api('emp2', 'post', `/engage/my/spaces/${g.id}/leave`).expect(200)).body).toEqual({ joined: false, members: 1 });
      // A location space can't be joined or left.
      const hsr = ((await api('emp1', 'get', '/engage/my/spaces').expect(200)).body as { id: string; name: string }[]).find((x) => x.name === 'Hosur plant')!.id;
      await api('emp1', 'post', `/engage/my/spaces/${hsr}/leave`).expect(404);
      // Declined with a reason; the asker sees it.
      const d = (await api('emp2', 'post', '/engage/my/groups').send({ name: 'Fantasy league' }).expect(201)).body;
      await api('hr', 'post', `/engage/moderation/groups/${d.id}`).send({ decision: 'decline', reason: 'Betting is against the code of conduct.' }).expect(200);
      expect((await api('emp2', 'get', '/engage/my/groups').expect(200)).body.requests).toEqual([expect.objectContaining({ id: d.id, state: 'declined', declineReason: 'Betting is against the code of conduct.' })]);
      // Joining stops when groups are switched off; leaving still works.
      await inA((tx) => tx.setting.delete({ where: { id: on.id } }));
      await api('emp2', 'post', `/engage/my/spaces/${g.id}/join`).expect(403);
      await api('emp1', 'post', `/engage/my/spaces/${g.id}/leave`).expect(200);
      // Another company sees none of it.
      await api('empB', 'post', `/engage/my/spaces/${g.id}/join`).expect(404);
      await api('adminB', 'post', `/engage/moderation/groups/${d.id}`).send({ decision: 'approve' }).expect(404);
    });
  });

  describe('item 76: celebrations', () => {
    const list = async (who: Who) => (await api(who, 'get', '/engage/my/celebrations').expect(200)).body as { id: string; name: string; kind: string; detail: string }[];
    const employeeOf = (who: Who) => inA((tx) => tx.employee.findFirstOrThrow({ where: { userId: users[who] }, select: { id: true } }));

    it('birthdays (never the year), work anniversaries in whole years and this week’s joiners', async () => {
      const e1 = await employeeOf('emp1');
      await inA((tx) => tx.employeePersonalDetails.upsert({ where: { organizationId_employeeId: { organizationId: org.A.id, employeeId: e1.id } }, create: { organizationId: org.A.id, employeeId: e1.id, dateOfBirth: new Date(`1990-${today.slice(5)}T00:00:00Z`) }, update: { dateOfBirth: new Date(`1990-${today.slice(5)}T00:00:00Z`), hideBirthday: false } }));
      const e2 = await employeeOf('emp2');
      const threeYears = `${Number(today.slice(0, 4)) - 3}-${today.slice(5)}`;
      await inA((tx) => tx.employment.updateMany({ where: { employeeId: e2.id }, data: { joinedOn: new Date(`${threeYears}T00:00:00Z`) } }));
      const l = await list('r1');
      expect(l).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: `emp1 ${run}`, kind: 'Birthday', detail: 'Birthday today' }),
        expect.objectContaining({ name: `emp2 ${run}`, kind: 'Work anniversary', detail: '3 years with us' }),
        expect.objectContaining({ name: `r1 ${run}`, kind: 'New joiner', detail: 'Joined today' }),
      ]));
      expect(JSON.stringify(l)).not.toContain('1990');
      expect(l.find((x) => x.name === `emp2 ${run}` && x.kind === 'New joiner')).toBeUndefined();
    });

    it('a hidden birthday never shows; each person turns their own kinds off; the company turns a kind off', async () => {
      const e1 = await employeeOf('emp1');
      await inA((tx) => tx.employeePersonalDetails.update({ where: { organizationId_employeeId: { organizationId: org.A.id, employeeId: e1.id } }, data: { hideBirthday: true } }));
      expect((await list('r1')).find((x) => x.kind === 'Birthday')).toBeUndefined();
      await inA((tx) => tx.employeePersonalDetails.update({ where: { organizationId_employeeId: { organizationId: org.A.id, employeeId: e1.id } }, data: { hideBirthday: false } }));
      expect((await api('emp1', 'get', '/engage/my/celebrations/mine').expect(200)).body).toEqual({ birthday: true, anniversary: true, newJoiner: true });
      await api('emp1', 'put', '/engage/my/celebrations/mine').send({ birthday: 'no', anniversary: true, newJoiner: true }).expect(400);
      await api('emp1', 'put', '/engage/my/celebrations/mine').send({ birthday: false, anniversary: true, newJoiner: false }).expect(200);
      expect((await api('emp1', 'get', '/engage/my/celebrations/mine').expect(200)).body).toEqual({ birthday: false, anniversary: true, newJoiner: false });
      const l = await list('r1');
      expect(l.filter((x) => x.name === `emp1 ${run}`)).toEqual([]);
      await api('emp1', 'put', '/engage/my/celebrations/mine').send({ birthday: true, anniversary: true, newJoiner: true }).expect(200);
      expect((await list('r1')).filter((x) => x.name === `emp1 ${run}`).length).toBe(2);
      await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'engage.celebrate.new_joiners', value: 'off' } }));
      expect((await list('r1')).filter((x) => x.kind === 'New joiner')).toEqual([]);
    });

    it('another company sees none of them', async () => {
      expect((await list('empB')).filter((x) => x.name.endsWith(run) && !x.name.startsWith('empB'))).toEqual([]);
    });
  });
});
