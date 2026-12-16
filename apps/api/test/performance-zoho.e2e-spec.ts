process.env.SD_SCANNER = 'dev-fake'; // the evidence and supporting files must pass the (fake) virus check; CI has no .env
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import type Redis from 'ioredis';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { LOGIN_PROTECTION_REDIS } from '../src/auth/login-protection.service';
import { PerformanceReviewsService } from '../src/performance/reviews.service';
import { markSteppedUp } from './fixtures/step-up';

// Answers 3306 (1)-(11) and 3323 (1) end to end against the real database (forced RLS, the app role). Each rule is off
// by default with an HR setting; each test checks the rule on and its refusal.

describe('Performance: Zoho follow-ups (3306, 3323)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'admin2' | 'adminB' | 'head' | 'priya' | 'arjun' | 'sita' | 'meena' | 'ravi' | 'hr';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const emp = {} as Record<string, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1/performance${path}`).set('Authorization', `Bearer ${token[who]}`);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const shift = (iso: string, n: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  /** A company setting for org A, set or changed. */
  const setting = (key: string, value: string) =>
    inA(async (tx) => {
      const n = await tx.setting.updateMany({ where: { organizationId: org.A.id, scopeType: 'tenant', key }, data: { value } });
      if (!n.count) await tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key, value } });
    });
  type Section = { id: string; title: string; questions: { id: string; text: string; answer: string; wholeSection: boolean }[] };
  type Review = { id: string; role: string; status: string; next: { stage: string; label: string }; self: { status: string } | null; managerEntry: unknown; finalScore: number | null; band: string | null; excludedSections: string[]; template: { sections: Section[] }; can: { self: boolean; manager: boolean }; version: number };
  const cycleBody = (o: Record<string, unknown> = {}) => ({ name: `FY 2025-26 ${run}`, kind: 'annual', periodFrom: '2025-04-01', periodTo: '2026-03-31', templateId: ids.template, population: null, stages: [{ key: 'self', dueOn: shift(today, 7) }, { key: 'manager', dueOn: shift(today, 14) }], eligibilityRules: { cutoffMonths: 3, rateLeavers: false }, ...o });
  /** Every text question answered; the given whole-section ratings. */
  const answers = (r: Review, stage: 'self' | 'manager', ratings: Record<string, number>) =>
    r.template.sections.filter((s) => s.title !== 'Competencies' || stage).flatMap((s) => s.questions.map((q) => (q.wholeSection ? (s.title in ratings ? { questionId: q.id, rating: ratings[s.title] } : null) : { questionId: q.id, text: `${stage} answer` }))).filter(Boolean);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    const redis = moduleRef.get<Redis>(LOGIN_PROTECTION_REDIS);
    const ipKeys = await redis.keys('auth:otp:ip:*');
    if (ipKeys.length) await redis.del(...ipKeys);

    planId = (await prisma.plan.create({ data: { name: `pz-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `PZ Org ${k}`, slug: `pz-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      // Founder 28 Oct 2026: only HR approves job changes, so the second admin also holds an HR approver role.
      ['admin2', 'A', 'org_admin', ['employee.profile.view', 'employee.change.approve']],
      ['adminB', 'B', 'org_admin', null],
      ['head', 'A', 'panel', []],
      ['priya', 'A', 'panel', []],
      ['arjun', 'A', 'panel', []],
      ['sita', 'A', 'panel', []],
      ['meena', 'A', 'panel', []],
      ['ravi', 'A', 'panel', []],
      ['hr', 'A', 'panel', ['perf.review.view', 'perf.feedback.investigate', 'perf.concern.seal']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const at = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
      const permissionProfileId = keys ? (await at((tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await at((tx) => tx.user.create({ data: { organizationId: o, email: `${who}@pz-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@pz-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const x = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...x, name: 'Kaveri Foods Pvt Ltd', shortName: `KF${run.slice(0, 4).toUpperCase()}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...x, legalEntityId: ids.entity, name: 'Chennai', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      for (const [k, name, code] of [['sales', 'Sales', 'SAL'], ['ops', 'Operations', 'OPS']]) {
        const deptId = randomUUID();
        ids[k] = (await tx.department.create({ data: { ...x, id: deptId, name, code, path: `/${deptId}/` } })).id;
      }
      ids.desig = (await tx.designation.create({ data: { ...x, name: 'Executive', code: 'EX' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...x, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const hire = async (who: Who, given: string, code: string, manager: string | null, dept: string, joinedOn: string, status = 'confirmed') =>
      (await request(server()).post('/api/v1/people/employees').set('Authorization', `Bearer ${token.adminA}`).send({ legalEntityId: ids.entity, status, reason: 'Joined', overrideReason: 'Moving existing staff onto YukthiX', givenName: given, familyName: run, employeeCode: code, joinedOn, userId: users[who], workEmail: `${who}@pz-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids[dept], designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).then((r) => {
        if (r.status !== 201) throw new Error(`hire ${who}: ${JSON.stringify(r.body)}`);
        return r;
      })).body.id as string;
    // Chandra heads the company (no login); Arun reports to her, so every manager has a manager for skip-level reviews.
    emp.chandra = (await request(server()).post('/api/v1/people/employees').set('Authorization', `Bearer ${token.adminA}`).send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Moving existing staff onto YukthiX', givenName: 'Chandra', familyName: run, employeeCode: 'KF-000', joinedOn: '2019-01-07', assignment: { locationId: ids.loc, departmentId: ids.ops, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201)).body.id;
    emp.head = await hire('head', 'Arun', 'KF-001', emp.chandra, 'ops', '2020-01-06');
    emp.priya = await hire('priya', 'Priya', 'KF-002', emp.head, 'sales', '2022-01-03');
    emp.arjun = await hire('arjun', 'Arjun', 'KF-003', emp.priya, 'sales', '2025-07-01');
    emp.sita = await hire('sita', 'Sita', 'KF-004', emp.priya, 'sales', '2026-02-02');
    emp.meena = await hire('meena', 'Meena', 'KF-005', emp.priya, 'sales', '2022-06-01', 'probation');
    emp.ravi = await hire('ravi', 'Ravi', 'KF-006', null, 'ops', '2021-06-01');
    emp.hr = await hire('hr', 'Lakshmi', 'KF-007', emp.head, 'ops', '2021-06-01');
    // 3323 (1): Arjun resigned; HR accepted it and his last day is next month. 3306 (4): Meena is on probation today.
    await inA(async (tx) => {
      const e = await tx.employment.findFirstOrThrow({ where: { organizationId: org.A.id, employeeId: emp.arjun } });
      const p = await tx.employee.findFirstOrThrow({ where: { organizationId: org.A.id, id: emp.arjun }, select: { personId: true } });
      const lwd = new Date(`${shift(today, 30)}T00:00:00Z`);
      await tx.exitCase.create({ data: { organizationId: org.A.id, employmentId: e.id, employeeId: emp.arjun, personId: p.personId, exitType: 'resignation', initiatedBy: 'employee', submittedOn: new Date(`${today}T00:00:00Z`), noticePeriod: '30d', standardLwd: lwd, approvedLwd: lwd, status: 'accepted', acceptedAt: new Date() } });
    });
    await request(server()).post('/api/v1/performance/setup/from-starter').set('Authorization', `Bearer ${token.adminA}`).expect(201);
    const templates = (await api('adminA', 'get', '/templates').expect(200)).body as { id: string; kind: string }[];
    ids.template = templates.find((t) => t.kind === 'annual')!.id;
    ids.probation = templates.find((t) => t.kind === 'probation')!.id;
  }, 240_000);

  afterAll(async () => {
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      for (const k of ['A', 'B'] as const) await tx.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
    });
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('3306 (1): the goal weight rule is checked when goals go to the manager; off (no rule) by default', async () => {
    ids.period = (await api('adminA', 'post', '/goal-periods').send({ name: `H2 ${run}`, fromOn: shift(today, -30), toOn: shift(today, 150) }).expect(201)).body.id;
    const add = (who: Who, title: string, weight: number) => api(who, 'post', '/goals').send({ periodId: ids.period, ownerType: 'person', kind: 'kpi', title, weight, keyResults: [] }).expect(201);
    // Default: no rule, 60 goes as today.
    await add('arjun', 'Close the books on time', 60);
    await api('arjun', 'post', '/goals/submit').send({ periodId: ids.period }).expect(200);
    // Exactly 100: Priya's 70 is refused with the sum, then 70 + 30 goes.
    await setting('perf.goal.weight_rule', 'exact_100');
    await add('priya', 'Grow revenue', 70);
    expect((await api('priya', 'post', '/goals/submit').send({ periodId: ids.period }).expect(400)).body.message).toMatch(/add up to 70; they must add up to exactly 100/);
    await add('priya', 'Hire two people', 30);
    await api('priya', 'post', '/goals/submit').send({ periodId: ids.period }).expect(200);
    // At most 100: Meena's 120 is refused; the waiting and active goals count too.
    await setting('perf.goal.weight_rule', 'max_100');
    await add('meena', 'Open two new accounts', 80);
    await api('meena', 'post', '/goals/submit').send({ periodId: ids.period }).expect(200);
    await add('meena', 'Train the new joiner', 40);
    expect((await api('meena', 'post', '/goals/submit').send({ periodId: ids.period }).expect(400)).body.message).toMatch(/add up to 120; they can be at most 100/);
    await setting('perf.goal.weight_rule', 'none');
  });

  it('3306 (4), 3323 (1): people serving notice are left out by default with the reason; probation is a per-cycle switch; HR puts one back with a reason', async () => {
    const all = { id: 'root', join: 'and', items: [{ id: 'c1', field: 'department_id', operator: 'is', value: ids.sales }] };
    // Negative: only skip or include.
    await api('adminA', 'post', '/cycles').send(cycleBody({ population: all, eligibilityRules: { cutoffMonths: 3, rateLeavers: false, notice: 'maybe' } })).expect(400);
    const c = (await api('adminA', 'post', '/cycles').send(cycleBody({ population: all })).expect(201)).body;
    expect(c.eligibilityRules).toMatchObject({ notice: 'skip', probation: 'include' });
    const pf = (await api('adminA', 'post', `/cycles/${c.id}/preflight`).expect(200)).body;
    expect(pf).toMatchObject({ problems: [], notice: 1, probation: 0 });
    await api('adminA', 'post', `/cycles/${c.id}/launch`).send({ version: c.version }).expect(200);
    const rows = (await api('adminA', 'get', `/cycles/${c.id}/eligibility`).expect(200)).body as { id: string; employeeId: string; rule: string; reviewed: boolean }[];
    const arjun = rows.find((r) => r.employeeId === emp.arjun)!;
    expect(arjun).toMatchObject({ rule: 'notice', reviewed: false });
    expect(rows.find((r) => r.employeeId === emp.meena)).toMatchObject({ rule: 'included', reviewed: true });
    expect((await api('arjun', 'get', '/reviews?view=mine').expect(200)).body).toHaveLength(0);
    // Negative: a plain employee cannot override; HR needs a reason.
    await api('ravi', 'put', `/eligibility/${arjun.id}`).send({ reviewed: true, reason: 'Wants a review' }).expect(403);
    await api('adminA', 'put', `/eligibility/${arjun.id}`).send({ reviewed: true, reason: 'x' }).expect(400);
    await api('adminA', 'put', `/eligibility/${arjun.id}`).send({ reviewed: true, reason: 'Retention talk: review him before he goes' }).expect(200);
    expect((await api('arjun', 'get', '/reviews?view=mine').expect(200)).body).toHaveLength(1);
    // Probation skipped and notice included on a second cycle.
    const c2 = (await api('adminA', 'post', '/cycles').send(cycleBody({ name: `Probation skip ${run}`, population: all, eligibilityRules: { cutoffMonths: 3, rateLeavers: false, notice: 'include', probation: 'skip' } })).expect(201)).body;
    expect((await api('adminA', 'post', `/cycles/${c2.id}/preflight`).expect(200)).body).toMatchObject({ notice: 0, probation: 1 });
  });

  it('3306 (3): feedback takes one of the company categories; default praise and suggestion', async () => {
    const give = (kind: string) => api('ravi', 'post', '/feedback').send({ toEmployeeId: emp.priya, kind, text: 'You ran the quarter review on time.', visibility: 'recipient_only' });
    expect((await api('ravi', 'get', '/feedback?view=given').expect(200)).body.kinds).toEqual(['Praise', 'Suggestion']);
    await give('praise').expect(201);
    // Negative: a category the company does not have.
    expect((await give('Customer focus').expect(400)).body.message).toMatch(/Praise, Suggestion/);
    await setting('perf.feedback.kinds', 'Praise, Suggestion, Customer focus');
    const x = (await give('Customer focus').expect(201)).body;
    expect(x.kind).toBe('customer focus');
    expect((await api('priya', 'get', '/feedback?view=received').expect(200)).body.kinds).toEqual(['Praise', 'Suggestion', 'Customer focus']);
    await give('a'.repeat(41)).expect(400);
  });

  it('3306 (2): anonymous feedback hides the author from everyone, shows the week, waits for 3 givers; only the audited reveal names them', async () => {
    const give = (who: Who, o: Record<string, unknown> = {}) => api(who, 'post', '/feedback').send({ toEmployeeId: emp.sita, kind: 'praise', text: `Thanks for the audit checklist, from ${who}.`, visibility: 'private', anonymous: true, ...o });
    // Negative: off by default.
    expect((await give('ravi').expect(409)).body.message).toMatch(/off for this company/);
    await setting('perf.feedback.anonymous', 'on');
    expect((await api('sita', 'get', '/feedback?view=received').expect(200)).body.anonymousAllowed).toBe(true);
    const mine = (await give('ravi').expect(201)).body;
    expect(mine).toMatchObject({ anonymous: true, fromEmployeeId: emp.ravi, held: true }); // the author sees their own, held back
    await give('meena').expect(201);
    // Two givers: held back from the person and the manager chain.
    expect((await api('sita', 'get', '/feedback?view=received').expect(200)).body.items).toHaveLength(0);
    expect((await api('priya', 'get', '/feedback?view=team').expect(200)).body.items.filter((x: { anonymous: boolean }) => x.anonymous)).toHaveLength(0);
    // Negative: an answer to a request is never anonymous.
    await give('priya', { requestId: randomUUID() }).expect(400);
    const third = (await give('priya').expect(201)).body;
    const received = (await api('sita', 'get', '/feedback?view=received').expect(200)).body;
    expect(received.items).toHaveLength(3);
    expect((await api('ravi', 'get', '/feedback?view=given').expect(200)).body.items.find((x: { id: string }) => x.id === mine.id)).toMatchObject({ held: false });
    for (const x of received.items) expect(x).toMatchObject({ anonymous: true, from: '', fromEmployeeId: null, at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    // The author id appears in no response, list or audit row for anyone but a revealer.
    const givers = [emp.ravi, emp.meena, emp.priya, users.ravi, users.meena, users.priya];
    const seen = [
      JSON.stringify(received),
      JSON.stringify((await api('head', 'get', '/feedback?view=team').expect(200)).body),
      JSON.stringify((await api('hr', 'get', `/feedback/employee/${emp.sita}`).expect(200)).body),
    ];
    for (const text of seen) for (const id of givers) expect(text).not.toContain(id);
    const rows = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action: 'perf.feedback.given', entityId: { in: [mine.id, third.id] } } }));
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r).toMatchObject({ actorUserId: null, actorEmail: null, actorName: null });
      for (const id of givers) expect(r.metadataJson ?? '').not.toContain(id);
    }
    // Reveal: only perf.feedback.investigate, with a reason, audited.
    await api('ravi', 'post', `/review-entries/${third.id}/reveal-author`).send({ reason: 'Looks like harassment' }).expect(403);
    const r = (await api('hr', 'post', `/review-entries/${third.id}/reveal-author`).send({ reason: 'Reported as harassment by Sita' }).expect(200)).body;
    expect(r.author).toMatch(/^Priya/);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'perf.feedback.author_revealed', entityId: third.id } }))).toBe(1);
    await setting('perf.feedback.anonymous', 'off');
  });

  it('3306 (2): anonymous feedback shows only when 3 people gave within the company window (default 90 days)', async () => {
    await setting('perf.feedback.anonymous', 'on');
    const give = async (who: Who, daysAgo: number) => {
      const x = (await api(who, 'post', '/feedback').send({ toEmployeeId: emp.meena, kind: 'praise', text: `Good handover notes, from ${who}.`, visibility: 'private', anonymous: true }).expect(201)).body;
      await tenantPrisma.forTenant(SUPER, (tx) => tx.feedbackItem.update({ where: { id: x.id }, data: { createdAt: new Date(Date.now() - daysAgo * 86_400_000) } }));
      return x;
    };
    const received = async () => (await api('meena', 'get', '/feedback?view=received').expect(200)).body.items.filter((x: { anonymous: boolean }) => x.anonymous);
    // Negative: three givers spread over more than the window (200, 100 and 0 days ago) stay held back.
    const old = await give('ravi', 200);
    await give('sita', 100);
    await give('priya', 0);
    expect(await received()).toHaveLength(0);
    const given = (await api('ravi', 'get', '/feedback?view=given').expect(200)).body.items.find((x: { id: string }) => x.id === old.id);
    expect(given).toMatchObject({ held: true });
    // A longer company window takes all three in.
    await setting('perf.feedback.anonymous_window_days', '365');
    expect(await received()).toHaveLength(3);
    await setting('perf.feedback.anonymous_window_days', '90');
    expect(await received()).toHaveLength(0);
    await setting('perf.feedback.anonymous', 'off');
  });

  it('3306 (5): a higher skill level needs a reason, or a reason and a file, by the company rule; audited; the file is for the person and their managers', async () => {
    const lapi = (who: Who, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1/learning${path}`).set('Authorization', `Bearer ${token[who]}`);
    const skill = await inA(async (tx) => {
      const domain = await tx.companySkill.create({ data: { organizationId: org.A.id, name: `Selling ${run}`, kind: 'domain' } });
      return (await tx.companySkill.create({ data: { organizationId: org.A.id, name: `Negotiation ${run}`, kind: 'skill', parentId: domain.id } })).id;
    });
    const assess = (o: Record<string, unknown>) => lapi('priya', 'post', `/skills/people/${emp.meena}/assess`).send({ skillId: skill, ...o });
    // Off (default): as today.
    await assess({ level: 2 }).expect(200);
    await setting('perf.skill.raise_evidence', 'reason');
    expect((await lapi('meena', 'get', '/skills/me').expect(200)).body.raiseEvidence).toBe('reason');
    expect((await assess({ level: 3 }).expect(400)).body.message).toMatch(/reason for the higher level/);
    await assess({ level: 2 }).expect(200); // not a raise: no reason needed
    await assess({ level: 3, reason: 'Closed the Pune renewal alone' }).expect(200);
    await setting('perf.skill.raise_evidence', 'reason_file');
    expect((await assess({ level: 4, reason: 'Passed the negotiation course' }).expect(400)).body.message).toMatch(/Attach the evidence/);
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
    await lapi('priya', 'post', `/skills/people/${emp.meena}/assess`).field('skillId', skill).field('level', '4').field('reason', 'Passed the negotiation course').attach('file', pdf, 'certificate.pdf').expect(200);
    const audit = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findFirstOrThrow({ where: { organizationId: org.A.id, action: 'learning.skill.assessed', entityId: emp.meena }, orderBy: { createdAt: 'desc' } }));
    expect(JSON.parse(audit.metadataJson!)).toMatchObject({ level: 4, from: 3, reason: 'Passed the negotiation course', fileId: expect.any(String) });
    // The person asking for a raise: the same rule.
    expect((await lapi('meena', 'post', '/skills/me').send({ skillId: skill, level: 5, note: 'Trained two juniors' }).expect(400)).body.message).toMatch(/Attach the evidence/);
    // The file: the person and their manager chain; anyone else 404 (after the scan clears it).
    let got = 0;
    for (let i = 0; i < 60 && got !== 200; i++) got = (await lapi('meena', 'get', `/skills/people/${emp.meena}/evidence/${skill}`)).status;
    expect(got).toBe(200);
    await lapi('priya', 'get', `/skills/people/${emp.meena}/evidence/${skill}`).expect(200);
    await lapi('sita', 'get', `/skills/people/${emp.meena}/evidence/${skill}`).expect(404);
    await lapi('ravi', 'get', `/skills/people/${emp.meena}/evidence/${skill}`).expect(404);
    await setting('perf.skill.raise_evidence', 'off');
  });

  it('3306 (7): supporting files on my check-in and my self review goal answers; off by default; read by who may read the record', async () => {
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
    // Arjun's goal (from test (1)) approved by Priya, then a check-in.
    await api('priya', 'post', '/goals/decide').send({ employeeId: emp.arjun, periodId: ids.period, decision: 'approve' }).expect(200);
    const goalId = (await inA((tx) => tx.goal.findFirstOrThrow({ where: { periodId: ids.period, ownerEmployeeId: emp.arjun } }))).id;
    const g1 = (await api('arjun', 'post', `/goals/${goalId}/checkins`).send({ values: [], progress: 40, confidence: 'on_track', note: 'Ledger closed for Q3' }).expect(201)).body;
    const checkin = g1.checkins[0];
    expect(checkin.canAttach).toBe(false);
    // Off (default): refused.
    await api('arjun', 'post', `/goals/${goalId}/checkins/${checkin.id}/files`).attach('file', pdf, 'ledger.pdf').expect(409);
    await setting('perf.review.attachments', 'on');
    // Negative: someone else's check-in, no file, a file that is not a document.
    await api('priya', 'post', `/goals/${goalId}/checkins/${checkin.id}/files`).attach('file', pdf, 'ledger.pdf').expect(403);
    await api('ravi', 'post', `/goals/${goalId}/checkins/${checkin.id}/files`).attach('file', pdf, 'ledger.pdf').expect(404);
    await api('arjun', 'post', `/goals/${goalId}/checkins/${checkin.id}/files`).expect(400);
    await api('arjun', 'post', `/goals/${goalId}/checkins/${checkin.id}/files`).attach('file', Buffer.from('MZ not a pdf'), 'tool.pdf').expect(400);
    const g2 = (await api('arjun', 'post', `/goals/${goalId}/checkins/${checkin.id}/files`).attach('file', pdf, 'ledger.pdf').expect(201)).body;
    const f = g2.checkins[0].files[0];
    expect(f).toMatchObject({ name: 'ledger.pdf' });
    // Read: Arjun and his manager; not a colleague (404).
    let got = 0;
    for (let i = 0; i < 60 && got !== 200; i++) got = (await api('arjun', 'get', `/supporting-files/${f.id}`)).status;
    expect(got).toBe(200);
    await api('priya', 'get', `/supporting-files/${f.id}`).expect(200);
    await api('sita', 'get', `/supporting-files/${f.id}`).expect(404);
    // Self review: Meena's goal answer takes a file; Priya (manager) cannot add to it; a question of another section is refused.
    const mine = (await api('meena', 'get', '/reviews?view=mine').expect(200)).body as { id: string }[];
    const rid = mine[0]!.id;
    const rv = (await api('meena', 'get', `/reviews/${rid}`).expect(200)).body as Review & { attachSelf: boolean };
    expect(rv.attachSelf).toBe(true);
    const goals = rv.template.sections.find((x) => (x as Section & { kind: string }).kind === 'goals')!;
    const other = rv.template.sections.find((x) => (x as Section & { kind: string }).kind !== 'goals')!;
    await api('meena', 'post', `/reviews/${rid}/self-files`).field('itemId', other.questions[0]!.id).attach('file', pdf, 'x.pdf').expect(400);
    await api('priya', 'post', `/reviews/${rid}/self-files`).field('itemId', goals.questions[0]!.id).attach('file', pdf, 'x.pdf').expect(403);
    const after = (await api('meena', 'post', `/reviews/${rid}/self-files`).field('itemId', goals.questions[0]!.id).attach('file', pdf, 'targets.pdf').expect(201)).body as { selfFiles: { id: string; itemId: string; name: string }[] };
    expect(after.selfFiles).toEqual([expect.objectContaining({ itemId: goals.questions[0]!.id, name: 'targets.pdf' })]);
    const audits = await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'perf.supporting_file.added' } }));
    expect(audits).toBe(2);
    // Remove: only the uploader, while open; audited, the stored file purged; others 404, a locked review 409.
    expect(f.canRemove).toBe(true);
    const link = await tenantPrisma.forTenant(SUPER, (tx) => tx.perfSupportingFile.findUniqueOrThrow({ where: { id: f.id } }));
    await api('priya', 'delete', `/supporting-files/${f.id}`).expect(404);
    await api('sita', 'delete', `/supporting-files/${f.id}`).expect(404);
    await api('arjun', 'delete', `/supporting-files/${f.id}`).expect(204);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.file.count({ where: { id: link.fileId } }))).toBe(0);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.perfSupportingFile.count({ where: { id: f.id } }))).toBe(0);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'perf.supporting_file.removed', entityId: checkin.id } }))).toBe(1);
    await api('arjun', 'delete', `/supporting-files/${f.id}`).expect(404);
    await api('arjun', 'get', `/supporting-files/${f.id}`).expect(404);
    const selfFile = after.selfFiles[0]!;
    await api('priya', 'delete', `/supporting-files/${selfFile.id}`).expect(404);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.review.update({ where: { id: rid }, data: { stage: 'manager' } }));
    await api('meena', 'delete', `/supporting-files/${selfFile.id}`).expect(409);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.review.update({ where: { id: rid }, data: { stage: 'self' } }));
    await api('meena', 'delete', `/supporting-files/${selfFile.id}`).expect(204);
    await setting('perf.review.attachments', 'off');
  });

  it('3306 (8): one daily message per reviewer listing every review waiting; off by default', async () => {
    const svc = app.get(PerformanceReviewsService);
    // Meena's review waits for Priya (her manager).
    const rid = (await inA((tx) => tx.review.findFirstOrThrow({ where: { employeeId: emp.meena, status: 'open' } }))).id;
    await tenantPrisma.forTenant(SUPER, (tx) => tx.review.update({ where: { id: rid }, data: { stage: 'manager' } }));
    const digests = () => tenantPrisma.forTenant(SUPER, (tx) => tx.userNotification.findMany({ where: { organizationId: org.A.id, type: 'perf.review.digest' } }));
    expect(await svc.digestOrg(org.A.id)).toBe(0);
    expect(await digests()).toHaveLength(0);
    await setting('perf.notify.reviewer_digest', 'on');
    expect(await svc.digestOrg(org.A.id)).toBe(1);
    const got = await digests();
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ recipientUserId: users.priya, contextText: '1 review is waiting for you', linkPath: '/yx/performance/reviews' });
    // Negative: a second run the same day, or two servers at once, send nothing more.
    expect(await svc.digestOrg(org.A.id)).toBe(0);
    expect(await svc.sweepOrg(org.A.id)).toMatchObject({ digests: 0 });
    const tomorrow = new Date(Date.now() + 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
    expect((await Promise.all([svc.digestOrg(org.A.id, tomorrow), svc.digestOrg(org.A.id, tomorrow)])).sort()).toEqual([0, 1]);
    expect(await digests()).toHaveLength(2);
    await setting('perf.notify.reviewer_digest', 'off');
  });

  it('3306 (11): the company words for goals, 360° and increment reach every screen; YukthiX words by default', async () => {
    const display = async (who: Who) => (await request(server()).get('/api/v1/org/display').set('Authorization', `Bearer ${token[who]}`).expect(200)).body.terms;
    expect(await display('arjun')).toMatchObject({ goal: { one: 'Goal', many: 'Goals' }, review_360: { one: '360°', many: '360°' }, increment: { one: 'Increment', many: 'Increments' } });
    const set = (key: string, value: string) => request(server()).put('/api/v1/org/settings').set('Authorization', `Bearer ${token.adminA}`).send({ key, scopeType: 'tenant', value });
    await set('terms.goal.one', '<b>KRA</b>').expect(400);
    await set('terms.goal.one', 'KRA').expect(200);
    await set('terms.goal.many', 'KRAs').expect(200);
    await set('terms.increment.one', 'Hike').expect(200);
    expect(await display('arjun')).toMatchObject({ goal: { one: 'KRA', many: 'KRAs' }, increment: { one: 'Hike', many: 'Increments' } });
    // Negative: another company keeps YukthiX's words.
    expect(await display('adminB')).toMatchObject({ goal: { one: 'Goal', many: 'Goals' } });
  });
});
