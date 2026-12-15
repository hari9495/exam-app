import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { markSteppedUp } from './fixtures/step-up';
import { MFA_REQUIRED_CODE, invalidateTenantSecurityPolicy } from '@exam-platform/shared';
import { enableSalaryRecheck } from './fixtures/salary-recheck';

// Report builder part 5 (report-builder-design.md §8): more sources — expense claims, learning, performance reviews and
// payslips — against the real database (forced RLS, the app role). Security first, the same as every source: (1) rows
// only in the viewer's scope for the source's own key; (2) rows (detail) need the source's record key; (3) groups under
// the minimum show no number; (4) payslips are Confidential whatever the report shows and need the payroll reports
// key; (5) company B sees nothing of A. Fixed months (January to March 2026): nothing depends on today's date.

jest.setTimeout(400_000);

describe('Report builder part 5: more sources', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'hirer' | 'perfOps' | 'figures' | 'payroll' | 'deskLead' | 'noSeat' | 'adminB';
  const token: Record<string, string> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const people: Record<'ops' | 'sales' | 'qa', string[]> = { ops: [], sales: [], qa: [] };
  const P = { from: '2026-01', to: '2026-03' };
  const api = (who: string, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const plan = (p: Record<string, unknown>) => ({ v: 1, kind: 'grouped', period: P, chart: 'table', groupBy: ['department'], ...p });
  const forget = (who: Who) => tenantPrisma.forTenant({ organizationId: who === 'adminB' ? org.B.id : org.A.id, isSuperAdmin: false }, (tx) => tx.analyticsShownSet.deleteMany({ where: { userId: users[who]! } }));
  const runPlan = async (who: Who, p: Record<string, unknown>, expect = 200) => {
    await forget(who);
    const r = await api(who, 'post', '/analytics/reports/run').send({ plan: plan(p) });
    if (r.status !== expect) throw new Error(`${who}: ${r.status} ${JSON.stringify(r.body)}`);
    return r;
  };
  type Group = { names: string[]; hidden: boolean; values?: Record<string, number | null> };
  const groups = (body: { groups: Group[] }) => Object.fromEntries(body.groups.filter((g) => !g.hidden).map((g) => [g.names.join(' · '), g.values]));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rb5-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RB5 ${k} ${run}`, slug: `rb5-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      for (const [k, name] of [['ops', 'Operations'], ['sales', 'Sales'], ['qa', 'Quality']] as const) {
        const id = randomUUID();
        await tx.department.create({ data: { ...o, id, name, code: k.toUpperCase(), path: `/${id}/`, parentId: null } });
        ids[k] = id;
      }
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Associate', code: 'AS' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const profile = async (name: string, keys: string[]) =>
      (await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name, permissionsJson: JSON.stringify(keys) } }))).id;
    ids.hirerRole = await profile(`Hirer ${run}`, ['employee.profile.view', 'employee.change.manage', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage', 'employee.profile.edit', 'org.structure.view']);
    // Performance reports and review records for Operations only (a department grant); the build key is company-wide
    // only, so it comes with the person's own profile.
    ids.perfRole = await profile(`Ops reviews ${run}`, ['perf.report.view', 'perf.review.view']);
    ids.buildRole = await profile(`Builder ${run}`, ['analytics.reports.build']);
    // Figures only: the report keys company-wide, no record key and no payroll key.
    ids.figRole = await profile(`Figures ${run}`, ['expense.report.view', 'learning.report.view', 'perf.report.view', 'analytics.reports.build']);
    // Pay keys are never part of the company admin role: payroll reports and runs company-wide.
    ids.payRole = await profile(`Payroll ${run}`, ['payroll.reports.view', 'payroll.run.view', 'analytics.reports.build']);
    // Desk reports: a lead on the IT desk only, and a holder of the key with no seat.
    ids.deskRole = await profile(`Desk reports ${run}`, ['desk.report.view', 'analytics.reports.build']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null],
      ['hirer', 'A', 'panel', ids.hirerRole],
      ['perfOps', 'A', 'panel', ids.buildRole],
      ['figures', 'A', 'panel', ids.figRole],
      ['payroll', 'A', 'panel', ids.payRole],
      ['deskLead', 'A', 'panel', ids.deskRole],
      ['noSeat', 'A', 'panel', ids.deskRole],
      ['adminB', 'B', 'org_admin', null],
    ];
    for (const [who, k, role, permissionProfileId] of roster)
      users[who] = (
        await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) =>
          tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@rb5.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }),
        )
      ).id;
    await tenantPrisma.forTenant(asA(), (tx) =>
      tx.roleGrant.create({
        data: { organizationId: org.A.id, userId: users.perfOps!, permissionProfileId: ids.perfRole, scopeType: 'department_subtree', departmentId: ids.ops, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Operations reviews' },
      }),
    );
    for (const [who, k] of roster.map(([w, kk]) => [w, kk] as const))
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@rb5.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // 8 in Operations, 6 in Sales, 2 in Quality, all joined in June 2025.
    for (const [dept, n] of [['ops', 8], ['sales', 6], ['qa', 2]] as const)
      for (let i = 0; i < n; i++) {
        await markSteppedUp(tenantPrisma, token.hirer!);
        const res = await api('hirer', 'post', '/people/employees').send({
          legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', overrideReason: 'Migrated from the old system', joinedOn: '2025-06-01', givenName: `${dept}${i}`, familyName: run, workEmail: `${dept}${i}-${run}@rb5.test`,
          assignment: { locationId: ids.blr, departmentId: ids[dept], designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null },
          compensation: { currency: 'INR', annualCtc: '500000' },
        });
        if (res.status !== 201) throw new Error(`hire ${dept}${i}: ${res.status} ${JSON.stringify(res.body)}`);
        people[dept].push(res.body.id as string);
      }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id, legalEntityId: ids.kf };
      const all = [...people.ops, ...people.sales, ...people.qa];
      const ems = new Map((await tx.employment.findMany({ where: { organizationId: org.A.id, employeeId: { in: all } }, select: { id: true, employeeId: true } })).map((e) => [e.employeeId, e.id]));
      const claim = (e: string, status: string, total: number, currency = 'INR', submitted: string | null = '2026-01-15T06:00:00Z') =>
        tx.expenseClaim.create({ data: { ...o, employeeId: e, employmentId: ems.get(e)!, title: `Travel ${run}`, currency, status, approvedTotal: total, submittedAt: submitted ? new Date(submitted) : null } });
      // Expenses: every Operations person one approved ₹1,000 claim, plus one in dollars (counted, no rupee amount), a
      // draft (never counted) and one submitted in December 2025 (outside the period); Sales one each at ₹500.
      for (const e of people.ops) await claim(e, 'approved', 1000);
      await claim(people.ops[0]!, 'approved', 999, 'USD');
      await claim(people.ops[1]!, 'draft', 0, 'INR', null);
      await claim(people.ops[2]!, 'approved', 5000, 'INR', '2025-12-20T06:00:00Z');
      for (const e of people.sales) await claim(e, 'partly_approved', 500);
      for (const e of people.qa) await claim(e, 'rejected', 0);
      // Learning: 8 assigned in January in Operations, 4 of them completed in February; 2 assigned in December 2025 and
      // completed in January; a request (not yet assigned) is never counted.
      const course = (await tx.learningCourse.create({ data: { organizationId: org.A.id, title: `Safety ${run}` } })).id;
      const course2 = (await tx.learningCourse.create({ data: { organizationId: org.A.id, title: `Hygiene ${run}` } })).id;
      for (const [i, e] of people.ops.entries())
        await tx.learningEnrolment.create({ data: { organizationId: org.A.id, employeeId: e, courseId: course, source: 'rule', assignedOn: new Date('2026-01-10T00:00:00Z'), status: i < 4 ? 'completed' : 'enrolled', completedAt: i < 4 ? new Date('2026-02-01T06:00:00Z') : null } });
      // Completed by two more people (Operations has 6 people behind its completions: the minimum is met).
      for (const e of people.ops.slice(4, 6))
        await tx.learningEnrolment.create({ data: { organizationId: org.A.id, employeeId: e, courseId: course2, source: 'self', assignedOn: new Date('2025-12-10T00:00:00Z'), status: 'completed', completedAt: new Date('2026-01-20T06:00:00Z') } });
      await tx.learningEnrolment.create({ data: { organizationId: org.A.id, employeeId: people.ops[7]!, courseId: course2, source: 'self', assignedOn: new Date('2026-01-12T00:00:00Z'), status: 'requested' } });
      // Performance: 8 reviews released in February in Operations, 6 scored (3, 4, 3, 4, 3, 4) and 2 not scored; 6 in
      // Sales, all 5.
      const scale = (await tx.ratingScale.create({ data: { organizationId: org.A.id, name: `Five ${run}`, minValue: 1, maxValue: 5 } })).id;
      const template = (await tx.reviewTemplate.create({ data: { organizationId: org.A.id, familyId: randomUUID(), name: `Annual ${run}`, kind: 'annual', scaleId: scale } })).id;
      const cycle = (await tx.reviewCycle.create({ data: { organizationId: org.A.id, name: `FY26 ${run}`, kind: 'annual', periodFrom: new Date('2025-04-01T00:00:00Z'), periodTo: new Date('2026-01-31T00:00:00Z'), templateId: template, scaleId: scale, stages: [], eligibilityRules: {}, status: 'released' } })).id;
      for (const [i, e] of people.ops.entries())
        await tx.review.create({
          data: { ...o, cycleId: cycle, employeeId: e, employmentId: ems.get(e)!, managerEmployeeId: people.sales[0]!, stage: 'done', status: 'released', releasedAt: new Date('2026-02-10T06:00:00Z'), finalScore: i < 6 ? (i % 2 ? 4 : 3) : null },
        });
      for (const e of people.sales)
        await tx.review.create({ data: { ...o, cycleId: cycle, employeeId: e, employmentId: ems.get(e)!, managerEmployeeId: people.ops[0]!, stage: 'done', status: 'released', releasedAt: new Date('2026-02-10T06:00:00Z'), finalScore: 5 } });
      // Pay: an approved January payslip for every Operations person (gross 50,000, net 42,000, cost 56,000) and one
      // revised (no longer approved) earlier version that must not count.
      const slip = (e: string, status: string, gross: number) =>
        tx.payslip.create({ data: { ...o, employeeId: e, employmentId: ems.get(e)!, periodStart: new Date('2026-01-01T00:00:00Z'), calcVersion: 1, gross, deductions: gross - (gross * 42) / 50, net: (gross * 42) / 50, employerCost: (gross * 56) / 50, ruleVersions: {}, snapshotHash: 'a'.repeat(64), resultHash: 'b'.repeat(64), status } });
      await tx.$executeRaw`SELECT set_config('app.pay_entities', ${`{${ids.kf}}`}, true)`;
      await slip(people.ops[0]!, 'revised', 1);
      for (const e of people.ops) await slip(e, 'approved', 50000);
      // Security review MUST (April 2026): one off-cycle payslip, and one review released from a second cycle, in
      // Operations (8 people): each figure is one person's.
      await tx.payslip.create({ data: { ...o, employeeId: people.ops[1]!, employmentId: ems.get(people.ops[1]!)!, periodStart: new Date('2026-04-01T00:00:00Z'), runType: 'offcycle', calcVersion: 1, gross: 90000, deductions: 0, net: 90000, employerCost: 90000, ruleVersions: {}, snapshotHash: 'a'.repeat(64), resultHash: 'b'.repeat(64), status: 'approved' } });
      const q4 = (await tx.reviewCycle.create({ data: { organizationId: org.A.id, name: `Probation ${run}`, kind: 'probation', periodFrom: new Date('2026-02-01T00:00:00Z'), periodTo: new Date('2026-03-31T00:00:00Z'), templateId: template, scaleId: scale, stages: [], eligibilityRules: {}, status: 'released' } })).id;
      await tx.review.create({ data: { ...o, cycleId: q4, employeeId: people.ops[0]!, employmentId: ems.get(people.ops[0]!)!, managerEmployeeId: people.sales[0]!, stage: 'done', status: 'released', releasedAt: new Date('2026-04-10T06:00:00Z'), finalScore: 2 } });
    });
    // Desk: an IT desk (8 tickets from Operations in January, 6 solved, each answered after 2 hours, plus one from a
    // customer who is not an employee) and an HR desk (6 tickets from Sales). Raised on fixed days, not today.
    await markSteppedUp(tenantPrisma, token.admin!);
    for (const [k, name] of [['it', 'IT help'], ['hr', 'HR help']] as const)
      ids[`${k}Desk`] = (await api('admin', 'post', '/desk/desks').send({ name: `${name} ${run}`, key: `${k.toUpperCase()}X${run.slice(0, 4).toUpperCase()}`, kind: k }).expect(201)).body.id;
    await tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
      await tx.sdDeskMember.create({ data: { organizationId: org.A.id, deskId: ids.itDesk!, userId: users.deskLead!, role: 'lead', validFrom: new Date('2025-01-01T00:00:00Z') } });
      const person = new Map((await tx.employee.findMany({ where: { organizationId: org.A.id }, select: { id: true, personId: true } })).map((e) => [e.id, e.personId]));
      const customer = (await tx.person.create({ data: { organizationId: org.A.id, givenName: `Customer ${run}` } })).id;
      let seq = 0;
      const ticket = async (desk: string, requester: string, solved: boolean) => {
        const type = (await tx.sdTicketType.findFirstOrThrow({ where: { organizationId: org.A.id, deskId: desk } })).id;
        const status = (await tx.sdStatus.findFirstOrThrow({ where: { organizationId: org.A.id, deskId: desk } })).id;
        const at = new Date('2026-01-12T04:00:00Z');
        seq += 1;
        await tx.sdTicket.create({
          data: { organizationId: org.A.id, deskId: desk, seq, number: `T${run}-${seq}`, typeId: type, kind: 'incident', statusId: status, systemState: solved ? 'resolved' : 'open', priority: 3, subject: 'Laptop', requesterPersonId: requester, channel: 'portal', createdAt: at, firstResponseAt: new Date(at.getTime() + 2 * 3_600_000), resolvedAt: solved ? new Date('2026-01-14T04:00:00Z') : null },
        });
      };
      for (const [i, e] of people.ops.entries()) await ticket(ids.itDesk!, person.get(e)!, i < 6);
      await ticket(ids.itDesk!, customer, false);
      for (const e of people.sales) await ticket(ids.hrDesk!, person.get(e)!, true);
    });
  }, 400_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        // Reviews keep their people (no cascade, no delete grant): company A stays, as in the performance checks.
        for (const k of ['A', 'B'] as const) await tx.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  const EXP = { source: 'expense.claims', measures: ['expense.claims', 'expense.approved_amount', 'expense.claims_per_head'] };

  it('the builder offers each new source only with its key; rows only with its record key', async () => {
    const src = async (who: Who) => (await api(who, 'get', '/analytics/reports/builder').expect(200)).body.sources as { key: string; rows: boolean }[];
    const admin = await src('admin');
    for (const k of ['expense.claims', 'learning.enrolments', 'performance.reviews']) expect(admin.find((s) => s.key === k)).toMatchObject({ rows: true });
    // Pay keys are given on purpose, never with the admin role.
    expect(admin.map((s) => s.key)).not.toContain('pay.payslips');
    expect((await src('payroll')).find((s) => s.key === 'pay.payslips')).toMatchObject({ rows: true });
    const fig = await src('figures');
    expect(fig.map((s) => s.key)).toEqual(expect.arrayContaining(['expense.claims', 'learning.enrolments', 'performance.reviews']));
    expect(fig.map((s) => s.key)).not.toContain('pay.payslips');
    expect(fig.filter((s) => ['expense.claims', 'learning.enrolments', 'performance.reviews'].includes(s.key)).every((s) => !s.rows)).toBe(true);
  });

  it('expenses: counts and rupee amounts in scope; drafts, other periods and small groups never shown', async () => {
    const a = (await runPlan('admin', EXP)).body;
    const g = groups(a);
    // Operations: 8 rupee claims and the dollar one (no rupee amount); December's and the draft are not counted.
    expect(g.Operations).toEqual({ 'expense.claims': 9, 'expense.approved_amount': 8000, 'expense.claims_per_head': 1.1 });
    // Negative: Quality (2 people) is under the minimum: no number and no name; Sales, the next smallest, is hidden too
    // (else Quality = total - the rest).
    expect(a.groups.map((x: Group) => x.names.join())).not.toContain('Quality');
    expect(g.Sales).toBeUndefined();
    expect(a.someHidden).toBe(true);
    // Rows (the admin holds the claim key): Operations' 9 claims, statuses in words, amounts only for rupee claims.
    const rows = (await runPlan('admin', { ...EXP, kind: 'detail', measures: [], groupBy: [], columns: ['employee', 'department', 'day', 'kind', 'weight'], filters: { all: [{ field: 'department', op: 'is', value: ids.ops }] } })).body;
    expect(rows.rows).toHaveLength(9);
    expect(rows.rows.filter((r: { values: Record<string, unknown> }) => r.values.weight === 1000)).toHaveLength(8);
    expect(new Set(rows.rows.map((r: { values: Record<string, unknown> }) => r.values.kind))).toEqual(new Set(['Approved']));
    // Negative: figures only without the record key; never another company's claims.
    expect((await runPlan('figures', { ...EXP, kind: 'detail', measures: [], groupBy: [], columns: ['employee', 'day'] }, 403)).body.message).toMatch(/figures only/);
    const b = (await runPlan('adminB', EXP)).body;
    expect(b.groups).toEqual([]);
  });

  it('learning: enrolments assigned, completions in the period and the completion rate; requests not counted', async () => {
    const g = groups((await runPlan('figures', { source: 'learning.enrolments', measures: ['learning.enrolments', 'learning.completions', 'learning.completion_rate'] })).body);
    expect(g.Operations).toEqual({ 'learning.enrolments': 8, 'learning.completions': 6, 'learning.completion_rate': 50 });
  });

  it('performance: reviews released and the average score of scored ones; the average makes a report Confidential', async () => {
    const g = groups((await runPlan('figures', { source: 'performance.reviews', measures: ['perf.reviews_released', 'perf.average_score'] })).body);
    expect(g.Operations).toEqual({ 'perf.reviews_released': 8, 'perf.average_score': 3.5 });
    // Scope: the Operations grant counts and lists Operations only (its record key in the same scope); the company-wide
    // admin lists both departments.
    expect(Object.keys(groups((await runPlan('perfOps', { source: 'performance.reviews', measures: ['perf.reviews_released'] })).body))).toEqual(['Operations']);
    const DETAIL = { source: 'performance.reviews', kind: 'detail', measures: [], groupBy: [], columns: ['employee', 'department', 'day', 'kind'] };
    const mine = (await runPlan('perfOps', DETAIL)).body.rows as { values: Record<string, unknown> }[];
    expect(mine).toHaveLength(8);
    expect(mine.every((r) => r.values.department === 'Operations')).toBe(true);
    expect(mine.filter((r) => r.values.kind === 'No score')).toHaveLength(2);
    expect((await runPlan('admin', DETAIL)).body.rows).toHaveLength(14);
    await markSteppedUp(tenantPrisma, token.admin!);
    const saved = (await api('admin', 'post', '/analytics/reports').send({ name: `Scores ${run}`, plan: plan({ source: 'performance.reviews', measures: ['perf.average_score'] }) }).expect(201)).body;
    expect(saved.sensitivity).toBe('Confidential');
    const count = (await api('admin', 'post', '/analytics/reports').send({ name: `Released ${run}`, plan: plan({ source: 'performance.reviews', measures: ['perf.reviews_released'] }) }).expect(201)).body;
    expect(count.sensitivity).toBe('Internal');
  });

  it('pay: approved payslips only, with the payroll reports key; every pay report is Confidential', async () => {
    const PAY = { source: 'pay.payslips', measures: ['pay.gross', 'pay.employer_cost', 'pay.average_gross'] };
    const g = groups((await runPlan('payroll', PAY)).body);
    expect(g.Operations).toEqual({ 'pay.gross': 400000, 'pay.employer_cost': 448000, 'pay.average_gross': 50000 });
    // Rows (gross, net and cost per payslip) are Confidential even with no Confidential column.
    await markSteppedUp(tenantPrisma, token.payroll!);
    const saved = (await api('payroll', 'post', '/analytics/reports').send({ name: `Payslips ${run}`, plan: plan({ source: 'pay.payslips', kind: 'detail', measures: [], groupBy: [], columns: ['employee', 'day', 'kind', 'weight'] }) }).expect(201)).body;
    expect(saved.sensitivity).toBe('Confidential');
    const rows = (await runPlan('payroll', { source: 'pay.payslips', kind: 'detail', measures: [], groupBy: [], columns: ['employee', 'kind', 'weight'] })).body.rows as { values: Record<string, unknown> }[];
    expect(rows).toHaveLength(24);
    expect(rows.some((r) => r.values.weight === 1)).toBe(false);
    // Negative: no payroll reports key, no pay source; another company sees none of A's pay.
    expect((await runPlan('figures', PAY, 403)).body.message).toMatch(/key you do not hold/);
    expect((await runPlan('admin', PAY, 403)).body.message).toMatch(/key you do not hold/);
    expect((await runPlan('adminB', PAY, 403)).body.message).toMatch(/key you do not hold/);
  });

  it('desk: tickets on the desks the viewer reports on only; figures, never rows', async () => {
    const DESK = { source: 'desk.tickets', measures: ['desk.tickets_created', 'desk.solved_rate', 'desk.first_response_hours'], groupBy: [] };
    type Total = { total: { hidden: boolean; values?: Record<string, number | null> } };
    const total = async (who: Who) => ((await runPlan(who, DESK)).body as Total).total;
    // The IT lead: the IT desk's 9 tickets (the customer's included), 6 solved, first replies after 2 hours.
    expect((await total('deskLead')).values).toEqual({ 'desk.tickets_created': 9, 'desk.solved_rate': 66.7, 'desk.first_response_hours': 2 });
    // Every desk with the desk set-up key.
    expect((await total('admin')).values).toMatchObject({ 'desk.tickets_created': 15 });
    // By department: Operations' 8 (the customer has no department, so no group); Sales' HR tickets are not the lead's.
    const g = groups((await runPlan('deskLead', { ...DESK, groupBy: ['department'] })).body);
    expect(g.Operations).toEqual({ 'desk.tickets_created': 8, 'desk.solved_rate': 75, 'desk.first_response_hours': 2 });
    // Sales: no tickets on the lead's desks, so nobody behind the figure: no number.
    expect(g.Sales).toBeUndefined();
    // Negative: the key without a seat reads no desk; rows are never offered; company B sees none of A's tickets.
    expect((await total('noSeat')).hidden).toBe(true);
    expect((await runPlan('deskLead', { ...DESK, kind: 'detail', measures: [], columns: ['employee'] }, 403)).body.message).toMatch(/figures only/);
    // (Company B has nobody, so its total is under the minimum: no number at all.)
    expect((await runPlan('adminB', DESK)).body.total.hidden).toBe(true);
  });

  it('security review MUST: one released review, or one off-cycle payslip, in a department of 8 shows no number', async () => {
    const APRIL = { from: '2026-04', to: '2026-04' };
    const perf = (await api('figures', 'post', '/analytics/reports/run').send({ plan: { ...plan({ source: 'performance.reviews', measures: ['perf.average_score'] }), period: APRIL } }).expect(200)).body;
    expect(perf.total.hidden).toBe(true);
    expect(perf.groups).toEqual([]);
    await forget('payroll');
    const pay = (await api('payroll', 'post', '/analytics/reports/run').send({ plan: { ...plan({ source: 'pay.payslips', measures: ['pay.average_gross', 'pay.gross'], groupBy: [], chart: 'line' }), period: APRIL } }).expect(200)).body;
    expect(pay.total.hidden).toBe(true);
    expect(JSON.stringify(pay)).not.toContain('90000');
    // The metric explorer too, with the company-wide month exception (the admin's people key is company-wide).
    const ex = (await api('payroll', 'get', '/metrics/series?metric=pay.average_gross&from=2026-04&to=2026-04').expect(200)).body;
    expect(JSON.stringify(ex)).not.toContain('90000');
  });

  it('security review SHOULD: where the company asks two-step verification of everyone, a seat opens no desk in a session without it', async () => {
    await tenantPrisma.forTenant(asA(), (tx) => tx.tenantSecurityPolicy.upsert({ where: { organizationId: org.A.id }, update: { mfaScope: 'all' }, create: { organizationId: org.A.id, mfaScope: 'all' } }));
    invalidateTenantSecurityPolicy(org.A.id);
    try {
      const DESK = { source: 'desk.tickets', measures: ['desk.tickets_created'], groupBy: [] };
      expect((await runPlan('deskLead', DESK)).body.total.hidden).toBe(true);
      // The desk set-up key reads every desk without a seat (as the desk's own reports do).
      expect((await runPlan('admin', DESK)).body.total.values).toMatchObject({ 'desk.tickets_created': 15 });
    } finally {
      await tenantPrisma.forTenant(asA(), (tx) => tx.tenantSecurityPolicy.deleteMany({ where: { organizationId: org.A.id } }));
      invalidateTenantSecurityPolicy(org.A.id);
    }
  });

  it('verify MUST 1: the report routes keep the two-step floor and the salary re-check (password-only sessions refused)', async () => {
    const PAY = { source: 'pay.payslips', measures: ['pay.gross'], groupBy: [] };
    const fresh = async () => (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `payroll-${run}@rb5.test`, password: PASSWORD }).expect(200)).body.accessToken as string;
    const as = (t: string, method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${t}`);
    // Two-step for everyone: a password-only session is refused on run and on export (before any report is looked up).
    await tenantPrisma.forTenant(asA(), (tx) => tx.tenantSecurityPolicy.upsert({ where: { organizationId: org.A.id }, update: { mfaScope: 'all' }, create: { organizationId: org.A.id, mfaScope: 'all' } }));
    invalidateTenantSecurityPolicy(org.A.id);
    const due = (d: Date) => tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.user.update({ where: { id: users.payroll! }, data: { mfaEnrolmentDueAt: d } }));
    await due(new Date('2026-01-01T00:00:00Z')); // past the enrolment grace
    try {
      const t = await fresh();
      expect((await as(t, 'post', '/analytics/reports/run').send({ plan: plan(PAY) }).expect(403)).body.code).toBe(MFA_REQUIRED_CODE);
      expect((await as(t, 'get', `/analytics/reports/${randomUUID()}/export?format=csv`).expect(403)).body.code).toBe(MFA_REQUIRED_CODE);
      expect((await as(t, 'get', '/analytics/reports/builder').expect(403)).body.code).toBe(MFA_REQUIRED_CODE);
    } finally {
      await tenantPrisma.forTenant(asA(), (tx) => tx.tenantSecurityPolicy.deleteMany({ where: { organizationId: org.A.id } }));
      invalidateTenantSecurityPolicy(org.A.id);
      await due(new Date(Date.now() + 14 * 86_400_000));
    }
    // The salary re-check (on by default): Payslips need a recent "Confirm it's you"; then they open.
    enableSalaryRecheck();
    const t = await fresh();
    await forget('payroll');
    expect((await as(t, 'post', '/analytics/reports/run').send({ plan: plan(PAY) }).expect(403)).body.message).toMatch(/Confirm it is you/);
    await markSteppedUp(tenantPrisma, t);
    await as(t, 'post', '/analytics/reports/run').send({ plan: plan(PAY) }).expect(200);
    // Negative control: a person with no salary key is not asked to confirm (the perf analyst runs reviews as before).
    await runPlan('figures', { source: 'performance.reviews', measures: ['perf.reviews_released'], groupBy: [] });
  });
});
