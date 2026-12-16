import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { MetricAlertsService } from '../src/metrics/metric-alerts.service';
import { ShownSetsService } from '../src/metrics/shown-sets.service';
import { markSteppedUp } from './fixtures/step-up';
import { giveStaffRoles } from './fixtures/staff-roles';

// Report builder part 1 (report-builder-design.md §2, §5; answers 3074-3079) against the real database (forced RLS, the
// app role). Security first: (1) every figure is built only from rows in the viewer's scope for the metric's key; (2) a
// split or filter on a governed field (gender, age, a company field) passes the ONE field-access gate for every person
// behind it (masked is not enough), else it is refused with the reason; (3) no inference: the whole result, each month
// and each group under the company's minimum (5, raised, never lowered) show no number, with secondary suppression;
// (4) never while acting for someone or in a support session. Headcount and attrition are the same numbers as
// People › Headcount and attrition. Fixed months (January to March 2026): nothing depends on today's date.

jest.setTimeout(400_000);

describe('Report builder part 1: the metric layer and the metric explorer', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  let staffId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'admin2' | 'hirer' | 'analyst' | 'opsAnalyst' | 'emp' | 'adminB' | 'entAdmin' | 'hr3' | 'exitAnalyst' | 'analyst2';
  const token: Record<string, string> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const people: Record<string, string[]> = { ops: [], qa: [], sales: [] };
  const P = { from: '2026-01', to: '2026-03' };
  const api = (who: string, method: 'get' | 'post' | 'put' | 'patch', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who] ?? who}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  // These checks are about one view at a time, so the differencing history (report builder part 3, tested in the
  // reports e2e) is cleared before each.
  const forget = (who: string) => (users[who as Who] ? tenantPrisma.forTenant(asA(), (tx) => tx.analyticsShownSet.deleteMany({ where: { organizationId: org.A.id, userId: users[who as Who]! } })) : Promise.resolve());
  const series = async (who: string, q: Record<string, string>, expect = 200) => (await forget(who), api(who, 'get', `/metrics/series?${new URLSearchParams({ ...P, ...q })}`).expect(expect));
  type Series = { total: { hidden: boolean; size?: number; value?: number | null }; groups: { id: string | null; name: string; hidden: boolean; size?: number; value?: number | null }[]; months: { month: string; value: number | null; hidden: boolean }[]; minGroup: number; scope: { people: number | null; companyWide: boolean } };
  const shown = (s: Series) => Object.fromEntries(s.groups.filter((g) => !g.hidden).map((g) => [g.name, g.value]));
  const hidden = (s: Series) => s.groups.filter((g) => g.hidden).map((g) => g.name).sort();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rb1-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RB1 ${k} ${run}`, slug: `rb1-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      for (const [k, name] of [['ops', 'Operations'], ['qa', 'Quality'], ['sales', 'Sales']] as const) {
        const id = randomUUID();
        await tx.department.create({ data: { ...o, id, name, code: k.toUpperCase(), path: `/${id}/`, parentId: null } });
        ids[k] = id;
      }
      ids.analystDesig = (await tx.designation.create({ data: { ...o, name: 'Associate', code: 'AS' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const profile = async (name: string, keys: string[]) => (await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name, permissionsJson: JSON.stringify(keys) } }))).id;
    ids.hirerRole = await profile(`Hirer ${run}`, ['employee.profile.view', 'employee.change.manage', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage', 'employee.personal.view', 'employee.profile.edit', 'employee.identity.view', 'org.structure.view']);
    ids.analystRole = await profile(`Analyst ${run}`, ['people.analytics.view', 'employee.profile.view', 'employee.personal.view']);
    // The people analytics key is company-wide or per legal entity only; attendance is scoped like people's records.
    ids.opsRole = await profile(`Ops attendance ${run}`, ['attendance.view']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null],
      ['admin2', 'A', 'org_admin', null],
      ['hirer', 'A', 'panel', ids.hirerRole],
      ['analyst', 'A', 'panel', ids.analystRole],
      ['opsAnalyst', 'A', 'panel', null],
      ['emp', 'A', 'panel', null],
      ['entAdmin', 'A', 'panel', null],
      ['adminB', 'B', 'org_admin', null],
    ];
    for (const [who, k, role, permissionProfileId] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@rb1.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
    }
    // A metric manager for one legal entity only (part 4 review MUST 1: metrics are company-wide, so not enough).
    ids.metricMgr = await profile(`Metric manager ${run}`, ['analytics.metrics.manage', 'people.analytics.view']);
    await tenantPrisma.forTenant(asA(), (tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.entAdmin!, permissionProfileId: ids.metricMgr, scopeType: 'legal_entity', legalEntityId: ids.kf, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Kaveri Foods metrics' } }));
    // The attendance key for Operations only (a department-scoped grant).
    await tenantPrisma.forTenant(asA(), (tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.opsAnalyst!, permissionProfileId: ids.opsRole, scopeType: 'department_subtree', departmentId: ids.ops, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Operations analyst' } }));
    for (const [who, k] of roster.map(([w, kk]) => [w, kk] as const)) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@rb1.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // 12 in Operations, 3 in Quality, 6 in Sales, all joined in June 2025 (before the months asked about).
    const hire = async (dept: 'ops' | 'qa' | 'sales', i: number) => {
      await markSteppedUp(tenantPrisma, token.hirer!);
      const res = await api('hirer', 'post', '/people/employees').send({ legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', overrideReason: 'Migrated from the old system', joinedOn: '2025-06-01', givenName: `${dept}${i}`, familyName: run, workEmail: `${dept}${i}-${run}@rb1.test`, assignment: { locationId: ids.blr, departmentId: ids[dept], designationId: ids.analystDesig, employmentTypeId: ids.perm, managerEmployeeId: null }, compensation: { currency: 'INR', annualCtc: '500000' } });
      if (res.status !== 201) throw new Error(`hire ${dept}${i}: ${res.status} ${JSON.stringify(res.body)}`);
      people[dept]!.push(res.body.id as string);
    };
    for (const [dept, n] of [['ops', 12], ['qa', 3], ['sales', 6]] as const) for (let i = 0; i < n; i++) await hire(dept, i);
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      // Gender: Operations 8 female and 4 male; Quality and Sales all female. A company field "Shift" (Personal) and
      // a Confidential "Band" (read only with the identity key).
      const all = [...people.ops!, ...people.qa!, ...people.sales!];
      for (const [i, e] of all.entries()) {
        const gender = people.ops!.indexOf(e) >= 8 ? 'male' : 'female';
        await tx.employeePersonalDetails.upsert({ where: { organizationId_employeeId: { organizationId: org.A.id, employeeId: e } }, update: { gender }, create: { ...o, employeeId: e, gender } });
        void i;
      }
      ids.shift = (await tx.customFieldDefinition.create({ data: { ...o, entityType: 'employee', key: `shift_${run}`, label: 'Shift', fieldType: 'select', optionsJson: JSON.stringify(['Day', 'Night']), dataClass: 'personal' } })).id;
      ids.band = (await tx.customFieldDefinition.create({ data: { ...o, entityType: 'employee', key: `band_${run}`, label: 'Band', fieldType: 'select', optionsJson: JSON.stringify(['A', 'B']), dataClass: 'confidential' } })).id;
      ids.health = (await tx.customFieldDefinition.create({ data: { ...o, entityType: 'employee', key: `health_${run}`, label: 'Health', fieldType: 'select', optionsJson: JSON.stringify(['Fit', 'Unfit']), dataClass: 'special' } })).id;
      for (const [i, e] of all.entries()) {
        await tx.customFieldValue.create({ data: { ...o, definitionId: ids.shift, entityType: 'employee', entityId: e, valueText: i % 2 ? 'Night' : 'Day' } });
        await tx.customFieldValue.create({ data: { ...o, definitionId: ids.band, entityType: 'employee', entityId: e, valueText: 'A' } });
      }
      // Two exits in Operations in February (one resigned, one with no exit case) and one in Quality.
      for (const e of [people.ops![0]!, people.ops![1]!, people.qa![0]!]) await tx.employment.updateMany({ where: { organizationId: org.A.id, employeeId: e }, data: { exitedOn: new Date('2026-02-15T00:00:00Z') } });
      // Absent days: 5 in Operations (January), 2 in Quality.
      for (const [e, day] of [[people.ops![2]!, '2026-01-05'], [people.ops![3]!, '2026-01-06'], [people.ops![4]!, '2026-01-07'], [people.ops![5]!, '2026-01-08'], [people.ops![6]!, '2026-01-09'], [people.qa![1]!, '2026-01-05'], [people.qa![2]!, '2026-01-06']] as const)
        await tx.attendanceDay.create({ data: { ...o, employeeId: e, workOn: new Date(`${day}T00:00:00Z`), mode: 'punch', status: 'absent' } });
    });
  }, 400_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = [...(Object.values(users) as string[]), ...(staffId ? [staffId] : [])];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('scope first: the whole company for the admin, Operations only for a department-scoped analyst, nothing of company A for company B', async () => {
    const all = (await series('admin', { metric: 'workforce.headcount', by: 'department' })).body as Series;
    // January to March: 21 people in January, 18 at the end of February and March (three left on 15 February).
    expect(all.total).toMatchObject({ hidden: false, value: 19 });
    expect(all.scope).toMatchObject({ companyWide: true });
    // Quality (2-3 people) is hidden; secondary suppression hides the smallest shown group (Sales) too.
    expect(shown(all)).toEqual({ Operations: 10.7 });
    expect(hidden(all)).toEqual(['Quality', 'Sales']);
    // Absent days for an analyst whose key reaches Operations only: Quality's two absences are not theirs to count.
    const ops = (await series('opsAnalyst', { metric: 'time.absent_days', by: 'department' })).body as Series;
    expect(ops.total).toMatchObject({ hidden: false, value: 5, size: 10.7 });
    expect(ops.scope).toMatchObject({ companyWide: false });
    expect(ops.groups.map((g) => g.name)).toEqual(['Operations']);
    // And no people analytics key at all: workforce metrics are refused.
    await series('opsAnalyst', { metric: 'workforce.headcount' }, 403);
    const b = (await series('adminB', { metric: 'workforce.headcount', by: 'department' })).body as Series;
    // Company B is under the minimum: its admin sees B's own whole-company figure (answer check 3103), never a split.
    expect(b.total).toMatchObject({ hidden: false });
    expect(b.total).toHaveProperty('size', expect.any(Number));
    expect((b.total as { size: number }).size).toBeLessThan(5);
    expect(b.scope).toMatchObject({ companyWide: true });
    expect(b.groups).toEqual([]);
  });

  it('headcount and attrition are the same numbers as People › Headcount and attrition', async () => {
    const old = (await api('admin', 'get', `/people/attrition?from=${P.from}&to=${P.to}&by=department`).expect(200)).body;
    const rate = (await series('admin', { metric: 'workforce.attrition_rate', by: 'department' })).body as Series;
    const head = (await series('admin', { metric: 'workforce.headcount', by: 'department' })).body as Series;
    expect(rate.total.value).toBe(old.total.rate);
    expect(head.total.value).toBe(old.total.avgHeadcount);
    expect(hidden(rate)).toEqual(old.groups.filter((g: { hidden: boolean }) => g.hidden).map((g: { name: string }) => g.name).sort());
  });

  it('the one redaction step: a governed split or filter needs View on that field for everyone behind the figures', async () => {
    // No caps: the analyst (personal key, company-wide) may split by gender and by a Personal company field.
    const g = (await series('analyst', { metric: 'workforce.headcount', by: 'gender' })).body as Series;
    // Allowed; 4 men are under 5, and with one group hidden the other is hidden too (else women = total - men).
    expect(hidden(g)).toEqual(['Female', 'Male']);
    expect(g.total).toMatchObject({ hidden: false, value: 19 });
    expect(((await series('analyst', { metric: 'workforce.headcount', by: `custom:${ids.shift}` })).body as Series).groups.length).toBe(2);
    // A Confidential company field needs the identity key: refused, with the reason.
    expect((await series('analyst', { metric: 'workforce.headcount', by: `custom:${ids.band}` }, 400)).body.message).toMatch(/can't split by Band: it is hidden or masked/);
    // The department-scoped analyst has no personal key: gender is refused as a split and as a filter.
    expect((await series('opsAnalyst', { metric: 'time.absent_days', by: 'gender' }, 400)).body.message).toMatch(/can't split by Gender/);
    expect((await series('opsAnalyst', { metric: 'time.absent_days', by: 'department', where: 'gender:Female' }, 400)).body.message).toMatch(/can't filter by Gender/);
    // Not offered either: a split or filter hidden to the viewer never appears in the choices, and Special data never does.
    const dims = async (who: string) => ((await api(who, 'get', '/metrics').expect(200)).body.dims as { key: string }[]).map((d) => d.key);
    const mine = await dims('analyst');
    expect(mine).toEqual(expect.arrayContaining(['department', 'gender', 'age_band', `custom:${ids.shift}`]));
    expect(mine).not.toContain(`custom:${ids.band}`);
    const ops = await dims('opsAnalyst');
    expect(ops).toContain('department');
    for (const k of ['gender', 'age_band', `custom:${ids.shift}`, `custom:${ids.band}`]) expect(ops).not.toContain(k);
    // A Special company field (3080) is never offered, even to the System admin, and is refused when typed in.
    expect(await dims('admin')).not.toContain(`custom:${ids.health}`);
    expect((await series('admin', { metric: 'workforce.headcount', by: `custom:${ids.health}` }, 400)).body.message).toMatch(/Special data is never used/);
    expect((await series('admin', { metric: 'workforce.headcount', by: 'department', where: `custom:${ids.health}:Fit` }, 400)).body.message).toMatch(/Special data is never used/);
    // Aadhaar (Special) typed in by hand is refused as a split and as a filter.
    expect((await series('analyst', { metric: 'workforce.headcount', by: 'aadhaar' }, 400)).body.message).toMatch(/Choose a split from the list/);
    expect((await series('analyst', { metric: 'workforce.headcount', by: 'department', where: 'aadhaar:1234' }, 400)).body.message).toMatch(/Choose a filter from the list/);
    // The company caps gender at Masked for the analyst's role: refused from the next run (nothing cached).
    await markSteppedUp(tenantPrisma, token.admin!);
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'gender', audience: `role:${ids.analystRole}`, level: 'masked', reach: 'company', reason: 'Analysts do not need gender.' }).expect(201);
    expect((await series('analyst', { metric: 'workforce.headcount', by: 'gender' }, 400)).body.message).toMatch(/can't split by Gender: it is hidden or masked/);
    expect((await series('analyst', { metric: 'workforce.headcount', by: 'department', where: 'gender:Male' }, 400)).body.message).toMatch(/can't filter by Gender/);
    // Age bands read the date of birth: the same gate.
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'dateOfBirth', audience: `role:${ids.analystRole}`, level: 'hidden', reach: 'company', reason: 'Analysts do not need ages.' }).expect(201);
    expect((await series('analyst', { metric: 'workforce.headcount', by: 'age_band' }, 400)).body.message).toMatch(/can't split by Age band/);
    // A capped company field (Shift) is refused too; place splits never touch the gate.
    await api('admin', 'post', '/access/field-access/changes').send({ field: `custom:${ids.shift}`, audience: `role:${ids.analystRole}`, level: 'hidden', reach: 'company', reason: 'Not for analysts.' }).expect(201);
    await series('analyst', { metric: 'workforce.headcount', by: `custom:${ids.shift}` }, 400);
    await series('analyst', { metric: 'workforce.headcount', by: 'department' }, 200);
  });

  it('no inference: filters that leave fewer than 5 people, small months and small groups show no number; a raised minimum is used; a lower one is refused', async () => {
    // Quality alone (3 people, then 2): the whole figure is suppressed, every month too.
    const qa = (await series('admin', { metric: 'workforce.headcount', by: 'location', where: `department:${ids.qa}` })).body as Series;
    expect(qa.total).toEqual({ hidden: true });
    expect(qa.months.every((m) => m.hidden && m.value === null)).toBe(true);
    // Men in the company (4): suppressed; men in Operations by location: suppressed.
    expect(((await series('admin', { metric: 'workforce.headcount', by: 'department', where: 'gender:Male' })).body as Series).total).toEqual({ hidden: true });
    // Exits filtered to Quality: the single person who left cannot be singled out.
    const qaExits = (await series('admin', { metric: 'workforce.exits', by: 'department', where: `department:${ids.qa}` })).body as Series;
    expect(qaExits.total).toEqual({ hidden: true });
    // Women split by department: Operations 8, Sales 6 shown; Quality 3 hidden and so Sales too (secondary).
    const women = (await series('admin', { metric: 'workforce.headcount', by: 'department', where: 'gender:Female' })).body as Series;
    expect(hidden(women)).toEqual(['Quality', 'Sales']);
    // The company raises the minimum to 10: Operations women (8) are hidden now; the whole of Sales (6) is hidden.
    await markSteppedUp(tenantPrisma, token.admin!);
    await api('admin', 'put', '/org/settings').send({ key: 'analytics.min_group', scopeType: 'tenant', value: '10' }).expect(200);
    const raised = (await series('admin', { metric: 'workforce.headcount', by: 'department' })).body as Series;
    expect(raised.minGroup).toBe(10);
    expect(shown(raised)).toEqual({ Operations: 10.7 });
    expect(((await series('admin', { metric: 'workforce.headcount', by: 'department', where: 'gender:Female' })).body as Series).groups.every((g) => g.hidden)).toBe(true);
    // Never lower than 5 (answer 3074).
    await api('admin', 'put', '/org/settings').send({ key: 'analytics.min_group', scopeType: 'tenant', value: '3' }).expect(400);
    await api('admin', 'put', '/org/settings').send({ key: 'analytics.min_group', scopeType: 'tenant', value: '5' }).expect(200);
  });

  it('acting for someone and support sessions see no figures', async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.analyst}`).expect(200)).body.accessToken as string;
    const a = await api(acting, 'get', `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}`).expect(403);
    expect(JSON.stringify(a.body)).not.toMatch(/"value":\d/);
    await api(acting, 'get', '/metrics').expect(403);
    // YukthiX staff inside the company in an approved support session.
    const staffHash = await argon2.hash('SuperPassw0rd!');
    staffId = (await tenantPrisma.forTenant(SUPER, (tx) => tx.user.create({ data: { email: `rb1-staff-${run}@platform.test`, passwordHash: staffHash, role: 'super_admin', organizationId: null } }))).id;
    await giveStaffRoles(staffId, ['support_agent']);
    const now = Date.now();
    await tenantPrisma.forTenant(asA(), (tx) => tx.supportSession.create({ data: { organizationId: org.A.id, requestedBy: staffId, requestedByName: 'CI staff', requestedByEmail: `rb1-staff-${run}@platform.test`, reason: 'Metrics checks', hours: 2, status: 'approved', decidedBy: users.admin!, decidedByName: 'CI admin', decidedAt: new Date(now), startsAt: new Date(now), endsAt: new Date(now + 2 * 3_600_000) } }));
    const staff = (await request(server()).post('/api/v1/auth/platform/login').send({ email: `rb1-staff-${run}@platform.test`, password: 'SuperPassw0rd!' }).expect(200)).body.accessToken as string;
    await markSteppedUp(tenantPrisma, staff);
    const inside = (await request(server()).post(`/api/v1/auth/super-admin/switch-into/${org.A.id}`).set('Authorization', `Bearer ${staff}`).expect(200)).body.accessToken as string;
    const r = await api(inside, 'get', `/metrics/series?metric=workforce.headcount&from=${P.from}&to=${P.to}`);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toMatch(/"value":\d/);
  });

  it('keys, the run cap and the audit: no key no metric; runs audited without values; 60 an hour per person', async () => {
    await api('emp', 'get', '/metrics').expect(403);
    await series('emp', { metric: 'workforce.headcount' }, 403);
    // The ops analyst sees the attendance metrics only (no people analytics or leave key).
    expect(((await api('opsAnalyst', 'get', '/metrics').expect(200)).body.metrics as { key: string }[]).map((m) => m.key)).toEqual(['time.absent_days', 'time.late_days']);
    await series('opsAnalyst', { metric: 'leave.days_taken' }, 403);
    await series('admin', { metric: 'workforce.nonsense' }, 404);
    await series('admin', { metric: 'workforce.headcount', by: 'salary' }, 400);
    await series('admin', { metric: 'workforce.headcount', by: `custom:${randomUUID()}` }, 400);
    // The audit row: metric, split, filter dimension and period; never the filter's value.
    await series('analyst', { metric: 'workforce.headcount', by: 'department', where: `department:${ids.ops}` });
    const row = await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'analytics.metric.run', actorUserId: users.analyst }, orderBy: { createdAt: 'desc' } }));
    expect(JSON.parse(row!.metadataJson ?? '{}')).toMatchObject({ metric: 'workforce.headcount', by: 'department', filter: 'department', from: P.from, to: P.to });
    expect(row!.metadataJson).not.toContain(ids.ops);
    // The run cap (answer 3077).
    const done = await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'analytics.metric.run', actorUserId: users.analyst, createdAt: { gte: new Date(Date.now() - 3_600_000) } } }));
    await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.createMany({ data: Array.from({ length: 60 - done }, () => ({ organizationId: org.A.id, actorUserId: users.analyst!, action: 'analytics.metric.run', entityType: 'organization', entityId: org.A.id, metadataJson: '{}' })) }));
    expect((await series('analyst', { metric: 'workforce.headcount' }, 429)).body.message).toMatch(/60 reports in the last hour/);
    await series('admin', { metric: 'workforce.headcount' }, 200); // another person is not capped by it
  });

  it('time and leave metrics: their own sources and keys, suppressed the same way', async () => {
    const absent = (await series('admin', { metric: 'time.absent_days', by: 'department' })).body as Series;
    expect(absent.total).toMatchObject({ hidden: false, value: 7 });
    expect(shown(absent)).toEqual({ Operations: 5 });
    expect(hidden(absent)).toEqual(['Quality', 'Sales']);
    const leave = (await series('admin', { metric: 'leave.days_taken', by: 'department', compare: 'last_year' })).body as Series & { compare: unknown[] };
    // Part 5 verify SHOULD: leave days are an event figure: none taken means nobody behind it, so no number.
    expect(leave.total).toMatchObject({ hidden: true });
    expect(leave.compare).toBeNull(); // and no last-year comparison beside a hidden figure
  });
  it('part 4: calculated metrics: the one parser, one area, publish and pin, a second person for Confidential, scope and keys as any metric', async () => {
    const defs = (who: string) => api(who, 'get', '/metrics/definitions');
    const create = (who: string, body: object) => api(who, 'post', '/metrics/definitions').send({ unit: 'number', ...body });
    const act = (who: string, id: string, what: string, body: object) => api(who, 'post', `/metrics/definitions/${id}/${what}`).send(body);
    // Keys: the analyst reads the catalogue (its own metrics only) and cannot add one; the employee holds no metric key.
    const seen = (await defs('analyst').expect(200)).body as { can: { manage: boolean }; metrics: { key: string }[] };
    expect(seen.can.manage).toBe(false);
    expect(seen.metrics.map((m) => m.key)).toContain('workforce.headcount');
    expect(seen.metrics.map((m) => m.key)).not.toContain('leave.days_taken');
    await create('analyst', { name: 'Nope', formula: 'workforce.exits + 1' }).expect(403);
    await defs('emp').expect(403);
    // The one parser: no names outside the standard list, no functions or SQL, one area (with Headcount beside any).
    for (const formula of ['salary.total + 1', 'max(workforce.exits)', 'workforce.exits; DROP TABLE users', 'leave.days_taken + time.absent_days', '(workforce.exits'])
      expect((await create('admin', { name: `Bad ${formula.length}`, formula }).expect(400)).body.message).toBeTruthy();
    // A draft: not in the explorer until published, and not shown to people who do not manage metrics.
    const absent = (await create('admin', { name: 'Absent per ten', formula: 'time.absent_days × 10 ÷ workforce.headcount', description: 'Absent days for every ten people.' }).expect(201)).body as { id: string; key: string; rowVersion: number };
    expect(absent.key).toBe('custom.absent_per_ten');
    await create('admin2', { name: 'Absent per ten', formula: 'time.absent_days + 1' }).expect(409);
    await series('admin', { metric: absent.key }, 404);
    expect(((await defs('analyst')).body.metrics as { key: string }[]).map((m) => m.key)).not.toContain(absent.key);
    // The preview: last month's figure in the person's own scope, through the same steps. No absences after January, so
    // no one is behind the absent days: no number (part 5 verify: a calculated metric is as thin as its inputs).
    const pre = (await api('admin', 'post', '/metrics/definitions/preview').send({ formula: 'time.absent_days × 10 ÷ workforce.headcount', unit: 'number' }).expect(200)).body;
    expect(pre).toMatchObject({ total: { hidden: true }, inherited: 'Internal' });
    // Publish (Internal: at once), then it runs like any metric, from the very same rows as its inputs.
    expect((await act('admin', absent.id, 'publish', { version: absent.rowVersion, note: 'First' }).expect(200)).body.status).toBe('published');
    const one = async (metric: string) => ((await series('admin', { metric, by: 'department' })).body as Series).total.value!;
    const [days, heads, calc] = [await one('time.absent_days'), await one('workforce.headcount'), await one(absent.key)];
    expect(calc).toBe(Math.round(((days * 10) / heads) * 100) / 100);
    const split = (await series('admin', { metric: absent.key, by: 'department' })).body as Series;
    // Suppressed like any metric: Quality (3 people) and, by secondary suppression, the next smallest are hidden.
    expect(hidden(split)).toEqual(['Quality', 'Sales']);
    // Its keys: every input's. The ops analyst (attendance only) neither sees nor runs it; company B knows nothing of it.
    expect(((await api('opsAnalyst', 'get', '/metrics').expect(200)).body.metrics as { key: string }[]).map((m) => m.key)).not.toContain(absent.key);
    await series('opsAnalyst', { metric: absent.key }, 403);
    expect(((await defs('adminB').expect(200)).body.metrics as { key: string }[]).map((m) => m.key)).not.toContain(absent.key);
    await series('adminB', { metric: absent.key }, 404);
    // In the report builder: a figure of the attendance source, saved with the version it pins.
    await forget('admin');
    const plan = { v: 1, source: 'time.attendance', kind: 'grouped', measures: [absent.key], groupBy: [], period: P, chart: 'table' };
    const before = (await api('admin', 'post', '/analytics/reports/run').send({ plan }).expect(200)).body.total.values[absent.key];
    expect(before).toBe(calc);
    await api('admin', 'post', '/analytics/reports/run').send({ plan: { ...plan, source: 'leave.days' } }).expect(400);
    const saved = (await api('admin', 'post', '/analytics/reports').send({ name: `Absence ${run}`, plan }).expect(201)).body as { id: string };
    const ver = await tenantPrisma.forTenant(asA(), (tx) => tx.reportVersion.findFirst({ where: { organizationId: org.A.id, reportId: saved.id } }));
    expect(ver!.metricVersions).toEqual({ [absent.key]: 1 });
    // A new definition never changes a saved number silently: the report keeps v1 and says a newer one exists.
    const cur = ((await defs('admin')).body.metrics as { key: string; rowVersion: number }[]).find((m) => m.key === absent.key)!;
    await api('admin', 'patch', `/metrics/definitions/${absent.id}`).send({ name: 'Absent per ten', formula: 'time.absent_days × 100 ÷ workforce.headcount', unit: 'number', version: cur.rowVersion }).expect(200);
    await act('admin', absent.id, 'publish', { version: cur.rowVersion + 1 }).expect(200);
    expect((await api('admin', 'get', `/analytics/reports/${saved.id}`).expect(200)).body.newerDefinition).toBe(true);
    await forget('admin');
    expect((await api('admin', 'post', `/analytics/reports/${saved.id}/run`).expect(200)).body.total.values[absent.key]).toBe(before);
    // Published versions are frozen in the database too.
    await expect(tenantPrisma.forTenant(asA(), (tx) => tx.metricVersion.updateMany({ where: { organizationId: org.A.id }, data: { note: 'changed' } }))).rejects.toThrow(/cannot change/);
    // Maker-checker: a Confidential metric waits for a second person; the maker cannot approve it.
    const conf = (await create('admin', { name: 'Exits per ten', formula: 'workforce.exits × 10 ÷ workforce.headcount', sensitivity: 'Confidential' }).expect(201)).body as { id: string; key: string; rowVersion: number };
    expect((await act('admin', conf.id, 'publish', { version: conf.rowVersion }).expect(200)).body.status).toBe('waiting');
    await series('admin', { metric: conf.key }, 404);
    await act('admin', conf.id, 'approve', { version: conf.rowVersion + 1 }).expect(403);
    await act('admin2', conf.id, 'approve', { version: conf.rowVersion + 1 }).expect(200);
    const v1 = await tenantPrisma.forTenant(asA(), async (tx) => tx.metricVersion.findFirst({ where: { organizationId: org.A.id, metricId: conf.id } }));
    expect(v1).toMatchObject({ sensitivity: 'Confidential', madeBy: users.admin, approvedBy: users.admin2 });
    // ...and in the database: a Confidential version without a second person is refused.
    await expect(tenantPrisma.forTenant(asA(), (tx) => tx.metricVersion.create({ data: { organizationId: org.A.id, metricId: conf.id, version: 9, formula: 'workforce.exits', unit: 'number', sensitivity: 'Confidential', madeBy: users.admin!, approvedBy: users.admin! } }))).rejects.toThrow();
    // Turned down: the request ends with a reason; the maker is told on the bell.
    const conf2 = (await create('admin2', { name: 'Exits per hundred', formula: 'workforce.exits × 100 ÷ workforce.headcount', sensitivity: 'Confidential' }).expect(201)).body as { id: string; rowVersion: number };
    await act('admin2', conf2.id, 'publish', { version: conf2.rowVersion }).expect(200);
    await act('admin', conf2.id, 'reject', { version: conf2.rowVersion + 1, reason: 'Use average headcount' }).expect(200);
    const told = await tenantPrisma.forTenant(asA(), (tx) => tx.userNotification.findFirst({ where: { organizationId: org.A.id, recipientUserId: users.admin2, type: 'analytics.metric.decided' } }));
    expect(told?.contextText).toMatch(/Use average headcount/);
    // Stale writes are refused; retiring keeps saved reports running on their pinned version.
    await act('admin', absent.id, 'retire', { version: 1 }).expect(409);
    const now = ((await defs('admin')).body.metrics as { key: string; rowVersion: number }[]).find((m) => m.key === absent.key)!;
    await act('admin', absent.id, 'retire', { version: now.rowVersion }).expect(200);
    expect(((await api('admin', 'get', '/metrics').expect(200)).body.metrics as { key: string }[]).map((m) => m.key)).not.toContain(absent.key);
    await forget('admin');
    await api('admin', 'post', `/analytics/reports/${saved.id}/run`).expect(200);
    // The audit: created, published (with maker and checker), rejected, retired; formulas and keys, never a figure.
    const acts = (await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action: { startsWith: 'analytics.metric.' }, NOT: { action: 'analytics.metric.run' } }, select: { action: true } }))).map((a) => a.action);
    expect(acts).toEqual(expect.arrayContaining(['analytics.metric.created', 'analytics.metric.published', 'analytics.metric.publish_requested', 'analytics.metric.rejected', 'analytics.metric.retired']));
    // Never while acting for someone.
    await markSteppedUp(tenantPrisma, token.admin!);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.analyst}`).expect(200)).body.accessToken as string;
    await api(acting, 'get', '/metrics/definitions').expect(403);
  });
  it('part 4 review: company-wide managers only, the second person is neither author nor sender, one decision wins, no silent lowering', async () => {
    const create = (who: string, body: object) => api(who, 'post', '/metrics/definitions').send({ unit: 'number', ...body });
    const act = (who: string, id: string, what: string, body: object) => api(who, 'post', `/metrics/definitions/${id}/${what}`).send(body);
    type Made = { id: string; key: string; rowVersion: number };
    // MUST 1: a manager for one legal entity reads the catalogue but adds, publishes and approves nothing.
    expect((await api('entAdmin', 'get', '/metrics/definitions').expect(200)).body.can.manage).toBe(false);
    await create('entAdmin', { name: `Ent ${run}`, formula: 'workforce.exits + 1' }).expect(403);
    const c3 = (await create('admin', { name: 'Exit share review', formula: 'workforce.exits × 100 ÷ workforce.headcount', sensitivity: 'Confidential' }).expect(201)).body as Made;
    await act('entAdmin', c3.id, 'publish', { version: c3.rowVersion }).expect(403);
    // SHOULD 2: A drafts, B sends it, A may not approve it.
    await act('admin2', c3.id, 'publish', { version: c3.rowVersion }).expect(200);
    await act('entAdmin', c3.id, 'approve', { version: c3.rowVersion + 1 }).expect(403);
    await act('admin', c3.id, 'approve', { version: c3.rowVersion + 1 }).expect(403);
    // The catalogue names the draft's author, so the screen hides Approve for them.
    expect(((await api('admin2', 'get', '/metrics/definitions').expect(200)).body.metrics as { key: string; draftBy?: string }[]).find((m) => m.key === c3.key)?.draftBy).toBe(users.admin);
    // SHOULD 4: approve and turn down at the same moment: exactly one decision goes through.
    const c4 = (await create('admin', { name: 'Exit share race', formula: 'workforce.exits × 10 ÷ workforce.headcount', sensitivity: 'Confidential' }).expect(201)).body as Made;
    await act('admin', c4.id, 'publish', { version: c4.rowVersion }).expect(200);
    const both = await Promise.all([act('admin2', c4.id, 'approve', { version: c4.rowVersion + 1 }), act('admin2', c4.id, 'reject', { version: c4.rowVersion + 1, reason: 'Race' })]);
    expect(both.filter((r) => r.status === 200)).toHaveLength(1);
    expect(both.filter((r) => r.status !== 200).every((r) => [400, 409].includes(r.status))).toBe(true);
    // The version records its author, who sent it and the second person.
    const c5 = (await create('admin', { name: 'Exit share kept', formula: 'workforce.exits ÷ workforce.headcount', sensitivity: 'Confidential' }).expect(201)).body as Made;
    await act('admin', c5.id, 'publish', { version: c5.rowVersion }).expect(200);
    await act('admin2', c5.id, 'approve', { version: c5.rowVersion + 1 }).expect(200);
    const v5 = await tenantPrisma.forTenant(asA(), (tx) => tx.metricVersion.findFirst({ where: { organizationId: org.A.id, metricId: c5.id } }));
    expect(v5).toMatchObject({ madeBy: users.admin, requestedBy: users.admin, approvedBy: users.admin2 });
    // SHOULD 3, in the database: a Confidential metric never turns Internal without a second person.
    const lower = (approvedBy: string | null) => tenantPrisma.forTenant(asA(), (tx) => tx.metricVersion.create({ data: { organizationId: org.A.id, metricId: c5.id, version: 2, formula: 'workforce.exits', unit: 'number', sensitivity: 'Internal', madeBy: users.admin!, approvedBy } }));
    await expect(lower(null)).rejects.toThrow(/second person/);
    // ...and through the API the lowering waits for a second person too.
    const now = ((await api('admin', 'get', '/metrics/definitions').expect(200)).body.metrics as { key: string; rowVersion: number }[]).find((m) => m.key === c5.key)!;
    await api('admin', 'patch', `/metrics/definitions/${c5.id}`).send({ name: 'Exit share kept', formula: 'workforce.exits ÷ workforce.headcount', unit: 'number', sensitivity: 'Internal', version: now.rowVersion }).expect(200);
    expect((await act('admin', c5.id, 'publish', { version: now.rowVersion + 1 }).expect(200)).body.status).toBe('waiting');
  });

  it('answers 3315 (1), (3) and 3317 (1), (3): hires, growth, retention, early turnover, probation, length of service, leaving reasons, regrettable and leave utilisation', async () => {
    const o = { organizationId: org.A.id };
    const setting = (key: string, value: string) => api('hr3', 'put', '/org/settings').send({ key, scopeType: 'tenant', value }).expect(200);
    // People with fewer keys: exits but not the confidential exit key; and people analytics alone.
    const exitRole = await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { ...o, name: `Exit analyst ${run}`, permissionsJson: JSON.stringify(['people.analytics.view', 'lifecycle.exit.view']) } }));
    // A second HR admin of its own, so the hourly run cap of the earlier checks is not reached.
    for (const [who, role, profileId] of [['hr3', 'org_admin', null], ['exitAnalyst', 'panel', exitRole.id], ['analyst2', 'panel', ids.analystRole]] as const) {
      users[who] = (await tenantPrisma.forTenant(asA(), async (tx) => tx.user.create({ data: { ...o, email: `${who}-${run}@rb1.test`, name: `${who} ${run}`, passwordHash: await argon2.hash(PASSWORD), role, permissionProfileId: profileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `${who}-${run}@rb1.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    // Exits in March: five in Sales (pay; four regretted) and five in Operations (their manager; none regretted); Quality's
    // February leaver gave health. Five in Operations on probation all quarter; leave given and taken there in January.
    await tenantPrisma.forTenant(asA(), async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.lifecycle_confidential', 'on', true)`;
      const leave = async (e: string, day: string, reasonCode: string, regretted: boolean | null) => {
        const em = (await tx.employment.findFirst({ where: { ...o, employeeId: e } }))!;
        await tx.employment.update({ where: { id: em.id }, data: { exitedOn: new Date(`${day}T00:00:00Z`) } });
        const k = await tx.exitCase.create({ data: { ...o, employmentId: em.id, employeeId: e, personId: (await tx.employee.findUniqueOrThrow({ where: { id: e } })).personId, exitType: 'resignation', initiatedBy: 'employee', submittedOn: new Date('2026-01-05T00:00:00Z'), noticePeriod: '30d', standardLwd: new Date(`${day}T00:00:00Z`), approvedLwd: new Date(`${day}T00:00:00Z`), status: 'exited', reasonCode } });
        if (regretted !== null) await tx.exitCaseHr.create({ data: { ...o, exitCaseId: k.id, regretted } });
      };
      for (const [i, e] of people.sales!.slice(0, 5).entries()) await leave(e, '2026-03-10', 'compensation', i < 4);
      for (const e of people.ops!.slice(7, 12)) await leave(e, '2026-03-20', 'manager', false);
      const qa0 = (await tx.employment.findFirst({ where: { ...o, employeeId: people.qa![0]! } }))!;
      await tx.exitCase.create({ data: { ...o, employmentId: qa0.id, employeeId: people.qa![0]!, personId: (await tx.employee.findUniqueOrThrow({ where: { id: people.qa![0]! } })).personId, exitType: 'resignation', initiatedBy: 'employee', submittedOn: new Date('2026-01-05T00:00:00Z'), noticePeriod: '30d', standardLwd: new Date('2026-02-15T00:00:00Z'), approvedLwd: new Date('2026-02-15T00:00:00Z'), status: 'exited', reasonCode: 'health' } });
      const el = await tx.leaveType.create({ data: { ...o, code: `EL${run.slice(0, 6).toUpperCase()}`, name: 'Earned leave', kind: 'earned' } });
      ids.el = el.id;
      for (const e of people.ops!.slice(2, 7)) {
        const em = (await tx.employment.findFirst({ where: { ...o, employeeId: e } }))!;
        await tx.probation.create({ data: { ...o, employmentId: em.id, startOn: new Date('2025-06-01T00:00:00Z'), originalEndOn: new Date('2026-12-31T00:00:00Z'), plannedEndOn: new Date('2026-12-31T00:00:00Z') } });
        await tx.leaveLedgerEntry.create({ data: { ...o, employeeId: e, leaveTypeId: el.id, entryOn: new Date('2026-01-01T00:00:00Z'), kind: 'opening', days: 10, reason: 'Opening' } });
        await tx.leaveLedgerEntry.create({ data: { ...o, employeeId: e, leaveTypeId: el.id, entryOn: new Date('2026-01-20T00:00:00Z'), kind: 'taken', days: -3, reason: 'Taken' } });
      }
    });
    const value = async (metric: string, q: Record<string, string> = {}) => ((await series('hr3', { metric, ...q })).body as Series).total.value;
    // (1) Joiners: all 21 joined in June 2025. Heads 21, 18 and 8 at the three month-ends; 13 exits.
    expect(await value('workforce.hires', { from: '2025-06', to: '2025-06' })).toBe(21);
    expect(await value('workforce.hires')).toBe(0);
    expect(await value('workforce.exits')).toBe(13); // joiners are never counted as exits
    expect(await value('workforce.net_growth_rate')).toBe(-83);
    expect(await value('workforce.retention_rate')).toBe(38.1);
    // Early turnover follows the company's months: nobody left within 6 months; all within 12.
    expect(await value('workforce.early_turnover')).toBe(0);
    await setting('analytics.early_turnover_months', '12');
    expect(await value('workforce.early_turnover')).toBe(100);
    await setting('analytics.early_turnover_months', '6');
    expect(await value('workforce.on_probation')).toBe(5);
    // (3) Length of service, by the company's bands (8 to 10 months of service in the quarter).
    const service = (await series('hr3', { metric: 'workforce.headcount', by: 'service' })).body as Series;
    expect(shown(service)).toEqual({ 'Under 1 year': 15.7 });
    await setting('analytics.service_bands', '0.5,1,2,5');
    expect(shown((await series('hr3', { metric: 'workforce.headcount', by: 'service' })).body as Series)).toEqual({ '6 months–1 year': 15.7 });
    await setting('analytics.service_bands', '1,3,5,10');
    await api('hr3', 'put', '/org/settings').send({ key: 'analytics.service_bands', scopeType: 'tenant', value: '3,1' }).expect(400);
    // 3317 (1): leaving reasons, each over the whole headcount; reasons with fewer than 5 leavers show no number.
    const why = (await series('hr3', { metric: 'workforce.exits', by: 'exit_reason' })).body as Series;
    expect(shown(why)).toEqual({ 'My manager': 5, 'Pay and benefits': 5 });
    expect(hidden(why)).toEqual(['Health', 'Not set']);
    expect(why.groups.find((g) => g.name === 'Pay and benefits')!.size).toBe(5); // sized by its leavers
    // An exit split is refused on other figures and as a filter; it needs an exit key.
    expect((await series('hr3', { metric: 'workforce.headcount', by: 'exit_reason' }, 400)).body.message).toMatch(/Leaving reason splits only exits/);
    expect((await series('hr3', { metric: 'workforce.exits', where: 'exit_reason:Pay and benefits' }, 400)).body.message).toMatch(/a split, not a filter/);
    const dimsOf = async (who: string) => ((await api(who, 'get', '/metrics').expect(200)).body.dims as { key: string }[]).map((d) => d.key);
    expect(await dimsOf('analyst2')).not.toContain('exit_reason');
    await series('analyst2', { metric: 'workforce.exits', by: 'exit_reason' }, 400);
    // Regrettable: off unless the company turns it on; then only with the confidential exit key.
    expect(await dimsOf('hr3')).not.toContain('regrettable');
    await series('hr3', { metric: 'workforce.exits', by: 'regrettable' }, 400);
    await setting('exit.regrettable', 'on');
    // Being the company admin is not enough: the confidential exit facts need their own key.
    expect(await dimsOf('hr3')).not.toContain('regrettable');
    const exitHr = await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { ...o, name: `Exit HR ${run}`, permissionsJson: JSON.stringify(['lifecycle.exit.view', 'lifecycle.exit.confidential.view']) } }));
    await tenantPrisma.forTenant(asA(), (tx) => tx.roleGrant.create({ data: { ...o, userId: users.hr3!, permissionProfileId: exitHr.id, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Exit HR', scopeType: 'tenant' } }));
    expect(await dimsOf('hr3')).toContain('regrettable');
    const reg = (await series('hr3', { metric: 'workforce.exits', by: 'regrettable' })).body as Series;
    expect(shown(reg)).toEqual({ 'Not regrettable': 6 });
    expect(hidden(reg)).toEqual(['Not set', 'Regrettable']); // 4 regretted leavers is fewer than 5
    expect(await dimsOf('exitAnalyst')).toEqual(expect.arrayContaining(['exit_reason']));
    expect(await dimsOf('exitAnalyst')).not.toContain('regrettable');
    await series('exitAnalyst', { metric: 'workforce.exits', by: 'regrettable' }, 400);
    await setting('exit.regrettable', 'off');
    // 3317 (3): leave utilisation by leave type (15 of 50 days).
    const used = (await series('hr3', { metric: 'leave.utilisation_rate', by: 'leave_type', from: '2026-01', to: '2026-01' })).body as Series;
    expect(used.total.value).toBe(30);
    expect(shown(used)).toEqual({ 'Earned leave': 30 });
    // Records an exit (and the setting) as company settings: never for someone without the settings key.
    await api('analyst2', 'put', '/org/settings').send({ key: 'exit.regrettable', scopeType: 'tenant', value: 'on' }).expect(403);
  });

  it('answer 3315 (2): the same period last year beside the figure, each group and each report figure, hidden by the same rules', async () => {
    // Last year's figures are the very figures of June 2025 asked for on their own (all 21 joined in June 2025).
    const june = { from: '2026-06', to: '2026-06' };
    const before = { from: '2025-06', to: '2025-06' };
    type G = { name: string; hidden: boolean; value?: number | null; lastYear?: number | null };
    type LySeries = Omit<Series, 'groups'> & { lastYear: { hidden: boolean; value?: number } | null; groups: G[]; findings: string[] };
    const now = (await series('hr3', { metric: 'workforce.headcount', by: 'department', ...june })).body as LySeries;
    const then = (await series('hr3', { metric: 'workforce.headcount', by: 'department', ...before })).body as LySeries;
    expect(then.total.value).toBe(21);
    const s1 = (await series('hr3', { metric: 'workforce.headcount', by: 'department', compare: 'last_year', ...june })).body as LySeries;
    expect(s1.total.value).toBe(now.total.value);
    expect(s1.lastYear).toMatchObject({ hidden: false, value: 21 });
    const thenOf = (name: string) => then.groups.find((x) => x.name === name && !x.hidden)?.value ?? null;
    const shownNow = s1.groups.filter((x) => !x.hidden);
    expect(shownNow.length).toBeGreaterThan(0);
    for (const x of shownNow) expect(x.lastYear).toBe(thenOf(x.name));
    // A hidden group carries nothing of last year.
    for (const x of s1.groups.filter((y) => y.hidden)) expect(x).not.toHaveProperty('lastYear');
    // Answer 3316 (2): the findings say the change, and never name a hidden group.
    const d = (now.total.value ?? 0) - 21;
    expect(s1.findings).toContain(d === 0 ? 'The same as the same period last year.' : `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} on the same period last year (21).`);
    for (const x of s1.groups.filter((y) => y.hidden)) expect(s1.findings.join(' ')).not.toContain(x.name);
    // Without the comparison nothing of last year is sent.
    expect(now.lastYear).toBeNull();
    expect(now.groups.every((x) => !('lastYear' in x))).toBe(true);
    // A governed split is not carried to last year (its gate was for this period's people): no group figures of last year.
    const g = (await series('hr3', { metric: 'workforce.headcount', by: 'gender', compare: 'last_year', ...june })).body as { groups: object[] };
    expect(g.groups.every((x) => !('lastYear' in x))).toBe(true);
    // The report builder: the figure and each shown group beside last year; rows are never compared.
    await forget('hr3');
    const plan = { v: 1, source: 'people.employees', kind: 'grouped', measures: ['workforce.headcount'], groupBy: ['department'], period: june, chart: 'table', compare: 'last_year' };
    const r = (await api('hr3', 'post', '/analytics/reports/run').send({ plan }).expect(200)).body as { lastYear: { values: Record<string, number> }; groups: { names: string[]; lastYear: Record<string, number> | null }[]; findings: string[] };
    expect(r.lastYear.values['workforce.headcount']).toBe(21);
    expect(r.groups.length).toBeGreaterThan(0);
    for (const x of r.groups) expect(x.lastYear?.['workforce.headcount'] ?? null).toBe(thenOf(x.names[0]!));
    expect(r.findings.length).toBeGreaterThan(0);
    expect((await api('hr3', 'post', '/analytics/reports/run').send({ plan: { ...plan, kind: 'detail', measures: [], groupBy: [], columns: ['employee'] } }).expect(400)).body.message).toMatch(/Rows are not compared/);
  });

  it('answer 3315 (2): last year never costs a view the person could see before; it is left out with a note', async () => {
    const NOTE = 'Last year not shown: groups too small to compare safely.';
    const june = { from: '2026-06', to: '2026-06' };
    const get = (q: Record<string, string>) => api('hr3', 'get', `/metrics/series?${new URLSearchParams({ ...P, ...q })}`).expect(200);
    await forget('hr3');
    // An earlier result this person saw: last June's Operations but one (11 of the 12 who joined in June 2025). Last
    // June's Operations group is then 1 person from it, under the minimum of 5, so last year may not be shown beside it.
    const shownSets = app.get(ShownSetsService);
    const plant = () => tenantPrisma.forTenant(asA(), (tx) => shownSets.guard(tx as never, { organizationId: org.A.id, isSuperAdmin: false, userId: users.hr3! }, { planted: run }, [{ people: people.ops!.slice(1), span: '2025-06..2025-06' }], 5));
    await plant();
    const lastJuneSets = () => tenantPrisma.forTenant(asA(), (tx) => tx.analyticsShownSet.count({ where: { organizationId: org.A.id, userId: users.hr3!, span: '2025-06..2025-06' } }));
    const recorded = await lastJuneSets();
    // The view without last year (as before the comparison was added) still passes.
    const plain = (await get({ metric: 'workforce.headcount', by: 'department', ...june })).body;
    expect(plain.compareNote).toBeNull();
    // With the comparison: the same figures, no last year, and the note; never a refusal.
    const s = (await get({ metric: 'workforce.headcount', by: 'department', compare: 'last_year', ...june })).body;
    expect(s.total).toEqual(plain.total);
    expect(s.groups).toEqual(plain.groups);
    expect(s.lastYear).toBeNull();
    expect(s.compare).toBeNull();
    expect(s.compareNote).toBe(NOTE);
    // The refused try with last year recorded nothing (no June 2025 set was added): only the figures actually shown are
    // remembered, so later views needing only this period's figures still pass.
    expect(await lastJuneSets()).toBe(recorded);
    expect((await get({ metric: 'workforce.headcount', by: 'department', ...june })).body.groups).toEqual(plain.groups);
    expect((await get({ metric: 'workforce.headcount', by: 'department', compare: 'last_year', ...june })).body.compareNote).toBe(NOTE);
    expect(await lastJuneSets()).toBe(recorded);
    // The report builder the same way: the figures stay, last year goes, the note says why. (A fresh history with only
    // the planted result, so the report is not compared with the explorer views above.)
    await forget('hr3');
    await plant();
    const plan = { v: 1, source: 'people.employees', kind: 'grouped', measures: ['workforce.headcount'], groupBy: ['department'], period: june, chart: 'table' };
    const before = (await api('hr3', 'post', '/analytics/reports/run').send({ plan }).expect(200)).body;
    const rr = await api('hr3', 'post', '/analytics/reports/run').send({ plan: { ...plan, compare: 'last_year' } });
    expect([rr.status, rr.body.message]).toEqual([200, undefined]);
    const r = rr.body;
    expect(r.total).toEqual(before.total);
    expect(r.groups).toEqual(before.groups);
    expect(r.lastYear).toBeNull();
    expect(r.compareNote).toBe(NOTE);
    expect(await lastJuneSets()).toBe(recorded);
  });

  it('answers 3316 (1) and 3317 (4): metric alerts: off by default, HR sets them, people follow what they see, a hidden figure never alerts', async () => {
    const setting = (key: string, value: string) => api('hr3', 'put', '/org/settings').send({ key, scopeType: 'tenant', value }).expect(200);
    const rule = { name: 'Headcount check', metric: 'workforce.headcount', period: 'last_1', operator: 'above', threshold: 0, checkDay: 'daily', checkHour: 8, onlyIfChanged: true };
    const del = (who: string, path: string) => request(server()).delete(`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
    // Off by default: nothing can be set.
    expect((await api('hr3', 'get', '/analytics/alerts').expect(200)).body.enabled).toBe(false);
    expect((await api('hr3', 'post', '/analytics/alerts').send(rule).expect(400)).body.message).toMatch(/turned off/);
    await setting('analytics.alerts', 'on');
    // Only the metrics manage key sets rules; a bad rule is refused; no metric key, no alerts at all.
    await api('analyst2', 'post', '/analytics/alerts').send(rule).expect(403);
    await api('hr3', 'post', '/analytics/alerts').send({ ...rule, operator: 'equal' }).expect(400);
    await api('emp', 'get', '/analytics/alerts').expect(403);
    // HR may add only people who can see the metric (the Operations attendance analyst cannot see headcount).
    expect((await api('hr3', 'post', '/analytics/alerts').send({ ...rule, userIds: [users.opsAnalyst] }).expect(400)).body.message).toMatch(/cannot see Headcount/);
    const made = (await api('hr3', 'post', '/analytics/alerts').send({ ...rule, userIds: [users.analyst2] }).expect(201)).body.id as string;
    // Per-user: someone without the metric's key neither sees the rule nor follows it.
    expect(((await api('opsAnalyst', 'get', '/analytics/alerts').expect(200)).body.rules as { id: string }[]).map((r) => r.id)).not.toContain(made);
    await api('opsAnalyst', 'post', `/analytics/alerts/${made}/subscription`).expect(403);
    // An Operations-only rule for the attendance analyst: their figure covers Operations only, under a raised minimum.
    const absent = (await api('hr3', 'post', '/analytics/alerts').send({ ...rule, name: 'Absence check', metric: 'time.absent_days', threshold: -1, onlyIfChanged: false }).expect(201)).body.id as string;
    await api('opsAnalyst', 'post', `/analytics/alerts/${absent}/subscription`).expect(201);
    const followers = (id: string) => tenantPrisma.forTenant(asA(), (tx) => tx.metricAlertSubscription.findMany({ where: { alertId: id } }));
    expect((await followers(absent)).map((x) => x.userId)).toEqual([users.opsAnalyst]);
    await setting('analytics.min_group', '10');
    // Due now, checked as of 10 April 2026 (so March 2026 is read).
    const due = () => tenantPrisma.forTenant(asA(), (tx) => tx.metricAlert.updateMany({ where: { organizationId: org.A.id }, data: { nextCheckAt: new Date('2026-04-10T00:00:00Z') } }));
    const bell = (who: Who, id: string) => tenantPrisma.forTenant(asA(), (tx) => tx.userNotification.count({ where: { recipientUserId: users[who]!, type: 'analytics.metric.alert', entityId: id } }));
    await Promise.all(['analyst2', 'opsAnalyst'].map(forget));
    await due();
    await app.get(MetricAlertsService).checkDue(new Date('2026-04-10T04:00:00Z'));
    // The company-wide headcount is shown, so it alerts; Operations alone is under 10 people, so it never does.
    expect(await bell('analyst2', made)).toBe(1);
    expect(await bell('opsAnalyst', absent)).toBe(0);
    expect((await followers(absent))[0]).toMatchObject({ lastValue: null, lastAlertedAt: null });
    expect((await followers(made))[0]!.lastValue).toBeGreaterThan(0);
    // "Only if it changed": the same figure on the next check does not alert again.
    await Promise.all(['analyst2', 'opsAnalyst'].map(forget));
    await due();
    await app.get(MetricAlertsService).checkDue(new Date('2026-04-10T05:00:00Z'));
    expect(await bell('analyst2', made)).toBe(1);
    // Turned off: nothing is checked (the rule stays).
    await setting('analytics.alerts', 'off');
    await due();
    expect(await app.get(MetricAlertsService).checkDue(new Date('2026-04-10T06:00:00Z'))).toBe(0);
    await setting('analytics.alerts', 'on');
    await setting('analytics.min_group', '5');
    // A follower leaves; HR ends the rule; another company sees none of it.
    await del('analyst2', `/analytics/alerts/${made}/subscription`).expect(200);
    expect(((await api('hr3', 'get', '/analytics/alerts').expect(200)).body.rules as { id: string; subscribers: number }[]).find((r) => r.id === made)!.subscribers).toBe(0);
    await del('analyst2', `/analytics/alerts/${made}`).expect(403);
    await del('hr3', `/analytics/alerts/${made}`).expect(200);
    expect((await api('adminB', 'get', '/analytics/alerts').expect(200)).body.rules).toEqual([]);
    await del('adminB', `/analytics/alerts/${absent}`).expect(404);
  });
});

