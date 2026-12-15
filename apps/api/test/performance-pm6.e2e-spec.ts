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

// Performance batch PM6 end to end against the real database (forced RLS, the app role): HR opens a calibration
// session for a cycle's finished reviews; the facilitator moves a 4 to a 3 only with a reason (YX-PERF-08); the move is
// a change row that is never edited; the guide is a soft note that never blocks sign-off (Q5); the employee sees only
// the released 3; managers of the people in it read the board, others do not; reports show people in scope, totals
// equal the reviews, and small cells are suppressed in the CSV; companies apart.

describe('Performance batch PM6', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'head' | 'priya' | 'arjun' | 'sita' | 'meena' | 'lakshmi' | 'ravi' | 'kiran' | 'fac' | 'rep';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const emp = {} as Record<string, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1/performance${path}`).set('Authorization', `Bearer ${token[who]}`);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const shift = (iso: string, n: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const reports: Who[] = ['arjun', 'sita', 'meena', 'lakshmi', 'ravi'];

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

    planId = (await prisma.plan.create({ data: { name: `pm6-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `PM6 Org ${k}`, slug: `pm6-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['head', 'A', 'panel', []],
      ['priya', 'A', 'panel', []],
      ...reports.map((w): [Who, 'A', string, string[]] => [w, 'A', 'panel', []]),
      ['kiran', 'A', 'panel', []],
      ['fac', 'A', 'panel', ['perf.calibration.facilitate']],
      ['rep', 'A', 'panel', ['perf.report.view']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const at = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
      const permissionProfileId = keys ? (await at((tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await at((tx) => tx.user.create({ data: { organizationId: o, email: `${who}@pm6-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@pm6-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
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
    const hire = async (who: Who, given: string, code: string, manager: string | null, dept: string) =>
      (await request(server()).post('/api/v1/people/employees').set('Authorization', `Bearer ${token.adminA}`).send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Moving existing staff onto YukthiX', givenName: given, familyName: run, employeeCode: code, joinedOn: '2022-01-03', userId: users[who], workEmail: `${who}@pm6-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids[dept], designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).expect(201)).body.id as string;
    emp.head = await hire('head', 'Arun', 'KF-001', null, 'ops');
    emp.priya = await hire('priya', 'Priya', 'KF-002', emp.head, 'ops');
    let i = 3;
    for (const w of reports) emp[w] = await hire(w, w[0].toUpperCase() + w.slice(1), `KF-00${i++}`, emp.priya, 'sales');
    emp.kiran = await hire('kiran', 'Kiran', 'KF-010', emp.head, 'ops');
    await request(server()).post('/api/v1/performance/setup/from-starter').set('Authorization', `Bearer ${token.adminA}`).expect(201);
    const templates = (await api('adminA', 'get', '/templates').expect(200)).body as { id: string; kind: string }[];
    ids.template = templates.find((t) => t.kind === 'half_yearly')!.id;
    // A manager-only cycle for Sales; Priya rates her five: 4, 4, 4, 3, 2 on both sections.
    const sales = { id: 'root', join: 'and', items: [{ id: 'c1', field: 'department_id', operator: 'is', value: ids.sales }] };
    const c = (await api('adminA', 'post', '/cycles').send({ name: `H1 ${run}`, kind: 'half_yearly', periodFrom: '2025-04-01', periodTo: '2025-09-30', templateId: ids.template, population: sales, stages: [{ key: 'manager', dueOn: shift(today, 10) }], eligibilityRules: { cutoffMonths: 3, rateLeavers: false } }).expect(201)).body;
    ids.cycle = c.id;
    await api('adminA', 'post', `/cycles/${c.id}/launch`).send({ version: c.version }).expect(200);
    const scores = [4, 4, 4, 3, 2];
    for (const [n, w] of reports.entries()) {
      const rid = (await api(w, 'get', '/reviews?view=mine').expect(200)).body[0].id;
      ids[`r_${w}`] = rid;
      const r = (await api('priya', 'get', `/reviews/${rid}`).expect(200)).body as { template: { sections: { questions: { id: string; answer: string }[] }[] } };
      const answers = r.template.sections.flatMap((s) => s.questions.map((q) => (q.answer === 'text' ? { questionId: q.id, text: 'Notes' } : { questionId: q.id, rating: scores[n] })));
      await api('priya', 'post', `/reviews/${rid}/entries/manager/submit`).send({ answers }).expect(200);
    }
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      for (const k of ['A', 'B'] as const) await tx.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
    });
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('answer 2845: the company guide fills a new session only when it is on and names the scale’s bands; a bad guide is refused', async () => {
    const setting = (who: Who, key: string, value: string) => request(server()).put('/api/v1/org/settings').set('Authorization', `Bearer ${token[who]}`).send({ key, value, scopeType: 'tenant' });
    const sessions = async () => (await api('adminA', 'get', `/cycles/${ids.cycle}/calibrations`).expect(200)).body as { bands: string[]; defaultGuide: unknown };
    // Off by default: nothing is filled.
    const first = await sessions();
    expect(first.defaultGuide).toBeNull();
    // Refused: shares not adding up to 100, a rating without its share; and a facilitator cannot change the company guide.
    expect((await setting('adminA', 'perf.calibration.guide_shares', 'Meets:70,Exceeds:20').expect(400)).body.message).toMatch(/90, not 100/);
    await setting('adminA', 'perf.calibration.guide_shares', 'Meets 100').expect(400);
    await setting('fac', 'perf.calibration.default_guide', 'on').expect(403);
    // On, with the starter shares naming the starter scale's five bands: the form is filled with the scale's spelling.
    await setting('adminA', 'perf.calibration.default_guide', 'on').expect(200);
    await setting('adminA', 'perf.calibration.guide_tolerance', '5').expect(200);
    const share = Math.floor(100 / first.bands.length);
    const pairs = first.bands.map((b, i) => `${b.toLowerCase()}:${i === first.bands.length - 1 ? 100 - share * (first.bands.length - 1) : share}`).join(',');
    await setting('adminA', 'perf.calibration.guide_shares', pairs).expect(200);
    const on = await sessions();
    expect(on.defaultGuide).toEqual({ bands: first.bands.map((label, i) => ({ label, share: i === first.bands.length - 1 ? 100 - share * (first.bands.length - 1) : share })), tolerance: 5 });
    // A guide that names other ratings than the cycle's scale fills nothing (it never guesses).
    await setting('adminA', 'perf.calibration.guide_shares', 'Good:50,Great:50').expect(200);
    expect((await sessions()).defaultGuide).toBeNull();
    await setting('adminA', 'perf.calibration.default_guide', 'off').expect(200);
  });

  it('HR opens a session with a facilitator who holds the key; the reviews wait there and cannot be released (PM-6.01)', async () => {
    await api('fac', 'post', `/cycles/${ids.cycle}/calibrations`).send({ name: 'Sales', facilitatorUserId: users.fac }).expect(403);
    await api('adminA', 'post', `/cycles/${ids.cycle}/calibrations`).send({ name: 'Sales', facilitatorUserId: users.kiran }).expect(400);
    await api('adminA', 'post', `/cycles/${ids.cycle}/calibrations`).send({ name: 'Sales', facilitatorUserId: users.fac, guide: { bands: [{ label: 'Meets', share: 50 }], tolerance: 10 } }).expect(400);
    const scale = (await api('adminA', 'get', '/scales').expect(200)).body[0] as { bands: { label: string }[] };
    ids.labels = JSON.stringify(scale.bands.map((b) => b.label));
    const share = Math.floor(100 / scale.bands.length);
    const guide = { bands: scale.bands.map((b, i) => ({ label: b.label, share: i === scale.bands.length - 1 ? 100 - share * (scale.bands.length - 1) : share })), tolerance: 5 };
    const s = (await api('adminA', 'post', `/cycles/${ids.cycle}/calibrations`).send({ name: 'Sales', facilitatorUserId: users.fac, departmentIds: [ids.sales], guide }).expect(201)).body;
    expect(s.people).toBe(5);
    ids.session = s.id;
    await api('adminA', 'post', `/cycles/${ids.cycle}/release`).expect(409);
    await api('adminA', 'post', `/cycles/${ids.cycle}/calibrations`).send({ name: 'Again', facilitatorUserId: users.fac }).expect(409);
  });

  it('the board: managers of the people in it read it, others do not; no pay; a guide note that never blocks (§11)', async () => {
    const b = (await api('fac', 'get', `/calibrations/${ids.session}`).expect(200)).body;
    expect(b.rows).toHaveLength(5);
    expect(b.can).toEqual({ change: true, signOff: true, potential: true });
    expect(JSON.stringify(b)).not.toMatch(/ctc|salary|pay/i);
    expect(b.distribution.bands).not.toBeNull();
    expect(b.distribution.notes.length).toBeGreaterThan(0);
    expect((await api('priya', 'get', `/calibrations/${ids.session}`).expect(200)).body.can).toEqual({ change: false, signOff: false, potential: false });
    await api('kiran', 'get', `/calibrations/${ids.session}`).expect(404);
    await api('arjun', 'get', `/calibrations/${ids.session}`).expect(404);
  });

  it('a 4 moves to a 3 only with a reason; the change is never edited (PM-6.01, YX-PERF-08)', async () => {
    await api('priya', 'post', `/calibrations/${ids.session}/changes`).send({ reviewId: ids.r_arjun, toScore: 3, reason: 'Compared with peers' }).expect(403);
    await api('fac', 'post', `/calibrations/${ids.session}/changes`).send({ reviewId: ids.r_arjun, toScore: 3, reason: '' }).expect(400);
    await api('fac', 'post', `/calibrations/${ids.session}/changes`).send({ reviewId: ids.r_arjun, toScore: 9, reason: 'Too high' }).expect(400);
    const b = (await api('fac', 'post', `/calibrations/${ids.session}/changes`).send({ reviewId: ids.r_arjun, toScore: 3, reason: 'Compared with the plant leads' }).expect(200)).body;
    expect(b.rows.find((r: { reviewId: string }) => r.reviewId === ids.r_arjun)).toMatchObject({ managerScore: 4, score: 3, moved: true });
    expect(b.changes).toEqual([expect.objectContaining({ from: 4, to: 3, reason: 'Compared with the plant leads' })]);
    await expect(inA((tx) => tx.$executeRaw`UPDATE calibration_changes SET reason = 'edited' WHERE review_id = ${ids.r_arjun}::uuid`)).rejects.toThrow(/permission denied/);
  });

  // PRF-09 (designs, builder 2): the 9-box potential, set by the facilitator with a reason; who changed what by name.
  it('PRF-09: the facilitator sets potential with a reason; others cannot; changes carry who made them', async () => {
    await api('priya', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: ids.r_arjun, potential: 3, reason: 'Ready for a bigger role' }).expect(403);
    await api('fac', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: ids.r_arjun, potential: 4, reason: 'Ready for a bigger role' }).expect(400);
    await api('fac', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: ids.r_arjun, potential: 3, reason: '' }).expect(400);
    await api('fac', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: randomUUID(), potential: 3, reason: 'Not in this session' }).expect(404);
    await api('adminB', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: ids.r_arjun, potential: 3, reason: 'Another company' }).expect((r) => expect([403, 404]).toContain(r.status));
    const b = (await api('fac', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: ids.r_arjun, potential: 3, reason: 'Ready for a bigger role' }).expect(200)).body;
    expect(b.rows.find((r: { reviewId: string }) => r.reviewId === ids.r_arjun).potential).toBe(3);
    await api('fac', 'post', `/calibrations/${ids.session}/potential`).send({ reviewId: ids.r_arjun, potential: 3, reason: 'Again the same' }).expect(409);
    expect(b.facilitator).toBeTruthy();
    expect(b.changes[0].by).toBeTruthy();
    expect(await inA((tx) => tx.auditLog.findFirst({ where: { action: 'perf.calibration.potential', entityId: ids.r_arjun } }))).toBeTruthy();
  });

  it('3306 (10): the 9-box names come from the company setting; a list that is not nine names is refused', async () => {
    const settings = (value: string) => request(server()).put('/api/v1/org/settings').set('Authorization', `Bearer ${token.adminA}`).send({ key: 'perf.nine_box.labels', scopeType: 'tenant', value });
    expect((await api('fac', 'get', `/calibrations/${ids.session}`).expect(200)).body.boxLabels).toMatchObject({ '3-3': 'Future leader', '1-1': 'Under-performer' });
    expect((await settings('Star,Solid,Steady').expect(400)).body.message).toMatch(/9 boxes/);
    await settings('Star,Rising,Anchor,Grower,Core,Steady,Puzzle,Drifting,Concern').expect(200);
    expect((await api('fac', 'get', `/calibrations/${ids.session}`).expect(200)).body.boxLabels).toMatchObject({ '3-3': 'Star', '2-2': 'Core', '1-1': 'Concern' });
  });

  it('sign-off is never blocked by the guide; the employee sees only the released 3 (Q5, YX-PERF-08)', async () => {
    expect((await api('arjun', 'get', `/reviews/${ids.r_arjun}`).expect(200)).body.finalScore).toBeNull();
    expect((await api('fac', 'post', `/calibrations/${ids.session}/sign-off`).expect(200)).body).toEqual({ signedOff: true, people: 5 });
    await api('fac', 'post', `/calibrations/${ids.session}/changes`).send({ reviewId: ids.r_arjun, toScore: 2, reason: 'Late change' }).expect(409);
    // 3306 (6): with the company setting on, the person sees the calibration change and its reason; off, they do not.
    const tell = (value: string) => inA(async (tx) => {
      const n = await tx.setting.updateMany({ where: { organizationId: org.A.id, scopeType: 'tenant', key: 'perf.calibration.tell_employee' }, data: { value } });
      if (!n.count) await tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'perf.calibration.tell_employee', value } });
    });
    await tell('on');
    await api('adminA', 'post', `/cycles/${ids.cycle}/release`).expect(200);
    const own = (await api('arjun', 'get', `/reviews/${ids.r_arjun}`).expect(200)).body;
    expect(own.finalScore).toBe(3);
    expect(own.calibration).toMatchObject({ fromScore: 4, toScore: 3, reason: 'Compared with the plant leads' });
    expect(own.can.disagree).toBe(true);
    expect((await api('sita', 'get', `/reviews/${(await inA((tx) => tx.review.findFirstOrThrow({ where: { cycleId: ids.cycle, employeeId: emp.sita } }))).id}`).expect(200)).body.calibration).toBeNull();
    await tell('off');
    expect((await api('arjun', 'get', `/reviews/${ids.r_arjun}`).expect(200)).body.calibration).toBeNull();
    expect((await api('priya', 'get', `/reviews/${ids.r_arjun}`).expect(200)).body.calibration).toMatchObject({ reason: 'Compared with the plant leads' });
    expect((await api('arjun', 'get', '/reviews?view=mine').expect(200)).body[0].finalScore).toBe(3);
  });

  it('reports: people in scope only, totals equal the reviews, small cells suppressed in the CSV (PM-6.03)', async () => {
    await api('priya', 'get', `/reports/completion?cycle=${ids.cycle}`).expect(403);
    const comp = (await api('rep', 'get', `/reports/completion?cycle=${ids.cycle}`).expect(200)).body;
    expect(comp.total).toBe(5);
    const dist = (await api('rep', 'get', `/reports/distribution?cycle=${ids.cycle}`).expect(200)).body;
    expect(dist.rows.every((r: unknown[]) => r[2] === null)).toBe(true);
    const csv = await api('rep', 'get', `/reports/distribution/csv?cycle=${ids.cycle}`).expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.split('\r\n')[0]).toBe('department,band,people');
    expect(csv.text).not.toMatch(/,[1-4]\r\n/);
    const changes = (await api('rep', 'get', `/reports/calibration-changes?cycle=${ids.cycle}`).expect(200)).body;
    expect(changes.rows).toEqual([expect.arrayContaining(['Compared with the plant leads'])]);
    await api('rep', 'get', `/reports/nonsense?cycle=${ids.cycle}`).expect(400);
  });

  it('keeps companies apart', async () => {
    await api('adminB', 'get', `/calibrations/${ids.session}`).expect(404);
    await api('adminB', 'get', `/reports/completion?cycle=${ids.cycle}`).expect(404);
  });
});
