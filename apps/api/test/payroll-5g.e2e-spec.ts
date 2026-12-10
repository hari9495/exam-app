// The F&F statement letter: the template preview passes the (fake) virus check and letters are made by the fake converter.
process.env.SD_SCANNER = 'dev-fake';
process.env.LETTER_PDF_CONVERTER = 'dev-fake';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { readFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { BlobStorageService, OrgSecretsCryptoService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { loadRuleSets, type RuleFileSet } from '../src/statutory/load-rule-file';
import { StatutoryRulesService } from '../src/statutory/statutory.service';
import { freezeSettlementIn } from '../src/lifecycle/settlement';
import { FnfService, moneyText } from '../src/payroll/fnf.service';
import { ArrearsJobs } from '../src/payroll/arrears-jobs';
import { MODULE_COMPONENTS } from '../src/payroll/starter';
import { serviceYears } from '../src/statutory/evaluator';
import type { CompanyContext } from '../src/org-structure/org-structure.service';
import { payReady } from './fixtures/pay-ready';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';
import { markSteppedUp } from './fixtures/step-up';

// Payroll batch 5g end to end against the real database: an off-cycle bonus run on the same engine and approval, which
// never touches the regular payslip; arrears per month and component (corrected − as-paid) after a past-dated raise,
// paid in an arrears run (PF, ESI, PT and LWF come from the worksheet only); a month with no payslip asks for a base, and what was overpaid becomes a
// recovery the employee agrees to, written off only by someone else; rule-change proposals accepted or dismissed; F&F
// made from lifecycle's hand-off with the deadline over a weekend and a holiday, retrenchment lines held without the
// government's permission and paid in a second run; death in service split by shares; another company apart.
describe('Payroll batch 5g (off-cycle, arrears, F&F)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let fnf: FnfService;
  let jobs: ArrearsJobs;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'payAdmin' | 'approver1' | 'approver2' | 'emp1' | 'emp2' | 'emp3' | 'payAdminB';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'patch', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const scoped = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) =>
    inA(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.pay_entities', ${`{${ids.entity}}`}, true)`;
      return fn(tx);
    });
  const stepUp = (who: Who) => markSteppedUp(tenantPrisma, token[who]);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const plus = (d: string, n: number) => iso(new Date(new Date(`${d}T00:00:00Z`).getTime() + n * 86_400_000));
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const first = `${month}-01`;
  const prevMonth = iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 2, 1))).slice(0, 7);
  const prevFirst = `${prevMonth}-01`;
  const short = () => `P5G-${run}`.toUpperCase();

  /** Waive missing bank details and calculate. */
  const calculate = async (runId: string) => {
    const ready = (await api('payAdmin', 'get', `/payroll/runs/${runId}/readiness`).expect(200)).body;
    for (const b of ready.checks.filter((c: { checkKey: string; waived: boolean }) => c.checkKey === 'bank_missing' && !c.waived))
      await api('payAdmin', 'post', `/payroll/runs/${runId}/validations/${b.id}/waive`).send({ reason: 'Bank details come next week' }).expect(200);
    await api('payAdmin', 'post', `/payroll/runs/${runId}/calculate`).expect(202);
    let r = (await api('payAdmin', 'get', `/payroll/runs/${runId}`)).body;
    for (let i = 0; i < 160 && r.status === 'calculating'; i++) {
      await new Promise((ok) => setTimeout(ok, 250));
      r = (await api('payAdmin', 'get', `/payroll/runs/${runId}`)).body;
    }
    if (r.status !== 'calculated') throw new Error(`run ${runId}: ${JSON.stringify((await api('payAdmin', 'get', `/payroll/runs/${runId}/progress`)).body)}`);
    return r;
  };
  /** Calculate, submit, and both approvers approve with the phrase. */
  const approveRun = async (runId: string) => {
    const r = await calculate(runId);
    await api('payAdmin', 'post', `/payroll/runs/${runId}/submit`).send({}).expect(200);
    for (const who of ['approver1', 'approver2'] as const) {
      await stepUp(who);
      await api(who, 'post', `/payroll/runs/${runId}/decision`)
        .send({ decision: 'approve', confirmation: { phrase: `APPROVE ${short()} ${r.month}`, impact: [] } })
        .expect(200);
    }
    return (await api('payAdmin', 'get', `/payroll/runs/${runId}/payslips`).expect(200)).body as { id: string; employeeId: string; net: string; held: boolean; status: string }[];
  };
  /** E3: waits for the arrears job (bounded: 120 tries a quarter-second apart). */
  const until = async <T>(fn: () => Promise<T | null | undefined | false>): Promise<T> => {
    for (let i = 0; i < 120; i++) {
      const r = await fn();
      if (r) return r;
      await new Promise((ok) => setTimeout(ok, 250));
    }
    throw new Error('the arrears job did not finish');
  };
  const linesOf = (payslipId: string) => api('payAdmin', 'get', `/payroll/payslips/${payslipId}`).expect(200);

  /** An accepted company exit recorded straight in lifecycle's table, then the payroll hand-off frozen (as lifecycle does). */
  const exitCase = async (employeeId: string, exitType: string, lwd: string, extra: Record<string, unknown> = {}) => {
    const c = { organizationId: org.A.id, isSuperAdmin: false, userId: users.adminA } as unknown as CompanyContext;
    const id = await inA(async (tx) => {
      const e = await tx.employee.findFirstOrThrow({ where: { id: employeeId } });
      const em = await tx.employment.findFirstOrThrow({ where: { employeeId } });
      const k = await tx.exitCase.create({
        data: {
          organizationId: org.A.id,
          employmentId: em.id,
          employeeId,
          personId: e.personId!,
          exitType,
          initiatedBy: 'company',
          reasonText: 'Test exit',
          submittedOn: new Date(`${today}T00:00:00Z`),
          noticePeriod: '0d',
          standardLwd: new Date(`${lwd}T00:00:00Z`),
          approvedLwd: new Date(`${lwd}T00:00:00Z`),
          status: 'accepted',
          acceptedAt: new Date(),
          ...extra,
        },
      });
      await freezeSettlementIn(tx, c, k.id, 'accepted');
      return k.id;
    });
    await fnf.fromInputs(org.A.id, id);
    const list = (await api('payAdmin', 'get', '/payroll/fnf').expect(200)).body as { id: string; exitCaseId: string }[];
    return list.find((f) => f.exitCaseId === id)!.id;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .overrideProvider(BlobStorageService)
      .useValue(createFakeBlobStorage())
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    fnf = moduleRef.get(FnfService);
    jobs = moduleRef.get(ArrearsJobs);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`;
      const staff = async (email: string) => (await tx.user.findFirstOrThrow({ where: { email, organizationId: null } })).id;
      const pack = (f: string) => (JSON.parse(readFileSync(join(__dirname, '..', 'src', 'statutory', 'packs', f), 'utf8')) as { ruleSets: RuleFileSet[] }).ruleSets;
      await loadRuleSets(tx, [...pack('in-tax.json'), ...pack('in-exit.json'), ...pack('in-bank-formats.json')], await staff('super@platform.test'), await staff('rules@platform.test'));
    });
    (moduleRef.get(StatutoryRulesService) as unknown as { cache: null }).cache = null;
    planId = (await prisma.plan.create({ data: { name: `pay5g-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Pay5G Org ${k}`, slug: `pay5g-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    // Founder 21 Oct 2026 (option A): only HR changes pay. These pay tests' payroll fixture also plays the HR person who
    // sets the pay (the job-change key); payroll itself is refused a pay change (people-increment.e2e-spec.ts).
    // Founder 28 Oct 2026: only HR approves job changes; the approver fixture also plays the HR approver who sees pay
    // (payroll itself is refused: employee-history.e2e-spec.ts).
    const template = (key: string) => [...ROLE_TEMPLATES.find((t) => t.key === key)!.permissions, ...(key === 'payroll_admin' ? ['employee.change.manage'] : key === 'payroll_approver' ? ['employee.change.approve'] : [])];
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, readonly string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['payAdmin', 'A', 'panel', [...template('payroll_admin'), 'employee.change.retro']],
      ['approver1', 'A', 'panel', [...template('payroll_approver'), 'employee.change.retro']],
      ['approver2', 'A', 'panel', [...template('payroll_approver'), 'employee.change.retro']],
      ['emp1', 'A', 'panel', null],
      ['emp2', 'A', 'panel', null],
      ['emp3', 'A', 'panel', null],
      ['payAdminB', 'B', 'panel', template('payroll_admin')],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys
        ? (
            await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) =>
              tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }),
            )
          ).id
        : null;
      users[who] = (
        await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) =>
          tx.user.create({ data: { organizationId: o, email: `${who}@pay5g-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }),
        )
      ).id;
      token[who] = (
        await request(server())
          .post('/api/v1/auth/staff/login')
          .send({ organizationSlug: org[k].slug, email: `${who}@pay5g-${run}.test`, password: PASSWORD })
          .expect(200)
      ).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Pay5G Mills', shortName: `P5G-${run}`, isDefault: true } })).id;
      ids.loc = (
        await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata', minWageZone: '1' } })
      ).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Finance', code: 'FIN', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    // Batch H A2: approval needs the entity's TAN, PAN and PT registrations.
    await payReady(tenantPrisma, org.A.id, ids.entity);
    const hire = async (who: Who, code: string, joinedOn: string) =>
      (
        await api('adminA', 'post', '/people/employees')
          .send({
            legalEntityId: ids.entity,
            status: 'confirmed',
            reason: 'Joined',
            givenName: who,
            familyName: run,
            employeeCode: code,
            joinedOn,
            userId: users[who],
            workEmail: `${who}@pay5g-${run}.test`,
            assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null },
          })
          .expect(201)
      ).body.id as string;
    // E3: arrears draft themselves after a back-dated salary change; off here so the hand-made worksheets below are the only
    // ones (the E3 test switches it on). Off before the hires, so their joining events draft nothing whenever they run.
    await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'payroll.arrears.auto_draft', value: 'off' } }));
    ids.emp1 = await hire('emp1', 'P5G-001', first);
    ids.emp2 = await hire('emp2', 'P5G-002', first);
    ids.emp3 = await hire('emp3', 'P5G-003', prevFirst);
    // The outbox dispatcher takes the oldest 200 events of every company each 5 s, so behind other files' leftovers these
    // joining events could reach the arrears trigger only after the E3 test switches it on: it would then draft emp3's
    // joining arrears itself (made by adminA) before the test's own trigger, which gets null (CI 46084069126). Marked as
    // handled here, the E3 test's trigger is the only one.
    await tenantPrisma.forTenant(SUPER, (tx) => tx.eventOutbox.updateMany({ where: { organizationId: org.A.id, eventType: 'employee.joined', automationAt: null }, data: { automationAt: new Date() } }));
    await api('payAdmin', 'post', '/payroll/components/starter').expect(201);
    ids.version = ((await api('payAdmin', 'get', '/payroll/templates').expect(200)).body as { versions: { id: string }[] }[])[0].versions[0].id;
    ids.group = (await api('payAdmin', 'post', '/payroll/pay-groups').send({ legalEntityId: ids.entity, name: 'Monthly', cutOffDay: 25, payDay: 0 }).expect(201)).body.id;
    await api('payAdmin', 'post', `/payroll/pay-groups/${ids.group}/members`)
      .send({ employeeIds: [ids.emp1, ids.emp2], from: first })
      .expect(201);
    await api('payAdmin', 'post', `/payroll/pay-groups/${ids.group}/members`)
      .send({ employeeIds: [ids.emp3], from: prevFirst })
      .expect(201);
    for (const [emp, ctc, from] of [
      [ids.emp1, '600000', first],
      [ids.emp2, '240000', first],
      [ids.emp3, '360000', prevFirst],
    ]) {
      const ch = (
        await api('payAdmin', 'post', `/payroll/employees/${emp}/compensation-changes`)
          .send({ employeeId: emp, effectiveDate: from, templateVersionId: ids.version, entryMode: 'ctc', annualCtc: ctc, reason: 'Joining salary' })
          .expect(201)
      ).body;
      await stepUp('approver1');
      await api('approver1', 'post', `/people/changes/${ch.changeId}/approve`).send({ confirmRebase: true }).expect(201);
    }
    ids.run = (await api('payAdmin', 'post', '/payroll/runs').send({ payGroupId: ids.group, month }).expect(201)).body.id;
    await approveRun(ids.run);
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.payPeriod.updateMany({ where: { organizationId: { in: [org.A.id, org.B.id] } }, data: { stage: 'open' } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('every 5g table has forced RLS, tenant isolation, the support exclusion and the pay guard', async () => {
    const tables = ['arrears_worksheets', 'arrears_worksheet_lines', 'statutory_arrears_proposals', 'fnf_settlements', 'overpayment_recoveries'];
    const rows = await prisma.$queryRaw<{ t: string; ok: boolean }[]>`
      SELECT c.relname AS t, (c.relrowsecurity AND c.relforcerowsecurity
        AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'tenant_isolation')
        AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'support_session_excluded' AND NOT p.polpermissive)
        AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'pay_guard' AND NOT p.polpermissive)) AS ok
      FROM pg_class c WHERE c.relname = ANY(${tables}::text[])`;
    expect(
      rows
        .filter((r) => r.ok)
        .map((r) => r.t)
        .sort(),
    ).toEqual([...tables].sort());
  });

  it('an off-cycle bonus run: its items only, the same approval, the regular payslip untouched; others cannot add to it', async () => {
    const off = (await api('payAdmin', 'post', '/payroll/runs').send({ payGroupId: ids.group, month, offcycleKind: 'bonus' }).expect(201)).body;
    expect(off).toMatchObject({ runType: 'offcycle', offcycleKind: 'bonus' });
    // The regular run of a locked month is refused; the off-cycle one is not.
    await api('payAdmin', 'post', '/payroll/runs').send({ payGroupId: ids.group, month }).expect(409);
    await api('payAdminB', 'post', `/payroll/runs/${off.id}/items`).send({ employeeId: ids.emp1, componentCode: 'bonus', amount: '20000', reason: 'Diwali bonus' }).expect(404);
    await api('emp1', 'post', `/payroll/runs/${off.id}/items`).send({ employeeId: ids.emp1, componentCode: 'bonus', amount: '20000', reason: 'Diwali bonus' }).expect(403);
    await api('payAdmin', 'post', `/payroll/runs/${off.id}/items`).send({ employeeId: ids.emp1, componentCode: 'pf_employee', amount: '20000', reason: 'Wrong' }).expect(400);
    await api('payAdmin', 'post', `/payroll/runs/${off.id}/items`)
      .send({ employeeId: ids.emp1, componentCode: 'bonus', amount: '20000', reason: 'Diwali bonus', label: 'Diwali bonus 2026.' })
      .expect(201);
    // PAY-11 Bonus: the run's own lines for the design's table; another company and an employee see none.
    expect((await api('payAdmin', 'get', `/payroll/runs/${off.id}/items`).expect(200)).body).toEqual([expect.objectContaining({ employeeId: ids.emp1, componentCode: 'bonus', amount: '20000.00', label: 'Diwali bonus 2026.', held: null })]);
    await api('payAdminB', 'get', `/payroll/runs/${off.id}/items`).expect(404);
    await api('emp1', 'get', `/payroll/runs/${off.id}/items`).expect(403);
    await api('payAdmin', 'get', '/payroll/runs/not-a-uuid/items').expect(400);
    const slips = await approveRun(off.id);
    expect(slips).toHaveLength(1);
    const lines = (await linesOf(slips[0].id)).body.lines as { code: string; amount: string; explanation: string }[];
    expect(lines.find((l) => l.code === 'bonus')).toMatchObject({ amount: '20000.00', explanation: 'Diwali bonus 2026.' });
    expect(lines.some((l) => l.code === 'basic' || l.code === 'pt')).toBe(false);
    const regular = await scoped((tx) => tx.payslip.findMany({ where: { employeeId: ids.emp1, runType: 'regular' } }));
    expect(regular.map((s) => s.status)).toEqual(['approved']);
    expect((await api('payAdmin', 'get', `/payroll/runs/${off.id}`).expect(200)).body.status).toBe('approved');
  });

  it('arrears after a past-dated raise: corrected − as-paid per component, approved by someone else, paid in an arrears run with PF', async () => {
    // PAY-12 Arrears: the preview of a back-dated revision lists the months already paid with the monthly gross difference.
    const pre = (await api('payAdmin', 'post', '/payroll/compensations/preview').send({ employeeId: ids.emp1, effectiveDate: first, templateVersionId: ids.version, entryMode: 'ctc', annualCtc: '720000' }).expect(200)).body;
    const daysIn = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
    expect(pre.arrears).toEqual([expect.objectContaining({ month, days: daysIn, of: daysIn })]);
    expect(Number(pre.arrears[0].amount)).toBeGreaterThan(0);
    const ch = (
      await api('payAdmin', 'post', `/payroll/employees/${ids.emp1}/compensation-changes`)
        .send({ employeeId: ids.emp1, effectiveDate: first, templateVersionId: ids.version, entryMode: 'ctc', annualCtc: '720000', reason: 'Raise from the start of the month' })
        .expect(201)
    ).body;
    await stepUp('approver1');
    await api('approver1', 'post', `/people/changes/${ch.changeId}/approve`).send({ confirmRebase: true }).expect(201);
    const w = (await api('payAdmin', 'post', '/payroll/arrears-worksheets').send({ employeeId: ids.emp1, from: month, to: month, reason: 'Raise approved late', changeId: ch.changeId }).expect(201))
      .body;
    expect(w).toMatchObject({ source: 'change', status: 'draft', missing: 0 });
    const basic = w.lines.find((l: { componentCode: string }) => l.componentCode === 'basic');
    expect(basic.base).toBe('payslip');
    expect(Number(basic.difference)).toBeCloseTo(Number(basic.corrected) - Number(basic.asPaid), 2);
    expect(Number(basic.difference)).toBeGreaterThan(0);
    expect(Number(w.total)).toBeGreaterThan(0);
    await api('payAdminB', 'get', `/payroll/arrears-worksheets/${w.id}`).expect(404);
    // The maker cannot approve; nor can whoever approved the salary change (2850): a third person does. The month is
    // locked, so it is paid in an arrears run.
    expect(w.changeApprovedBy).toBe(users.approver1);
    expect((await api('payAdmin', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(403)).body.message).toMatch(/Someone other/);
    expect((await api('approver1', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(403)).body.message).toMatch(/You approved the salary change, so a third person approves its arrears/);
    await api('approver2', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({ payMonth: month }).expect(409);
    const arrearsRun = (await api('payAdmin', 'post', '/payroll/runs').send({ payGroupId: ids.group, month, offcycleKind: 'arrears' }).expect(201)).body.id;
    // From 17 Sep 2026 the PF ceiling is 25,000: the raise (basic 20,000 to 24,000) owes 480 more employee PF, which is
    // recovered only with the employee's consent (5g-D6). Under the old 15,000 ceiling both months paid the same PF.
    expect((await api('approver2', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({ runId: arrearsRun }).expect(200)).body).toMatchObject({ status: 'approved', overpaid: '480.00' });
    const slips = await approveRun(arrearsRun);
    const lines = (await linesOf(slips[0].id)).body.lines as { code: string; amount: string; explanation: string }[];
    expect(lines.find((l) => l.code === 'basic')).toMatchObject({ amount: Number(basic.difference).toFixed(2), explanation: `Arrears for ${month}.` });
    // E3 review item 8: the PF difference is the worksheet's (480, recovered with consent), so the run takes no PF on it again.
    expect(w.lines.find((l: { componentCode: string }) => l.componentCode === 'pf_employee')).toMatchObject({ kind: 'deduction', difference: '480.00' });
    for (const code of ['pf_employee', 'pf_employer', 'esi_employee', 'pt', 'lwf_employee']) expect(Number(lines.find((l) => l.code === code)?.amount ?? 0)).toBe(0);
    // A second worksheet for the same month owes nothing more (arrears approved earlier count as paid).
    const again = (await api('payAdmin', 'post', '/payroll/arrears-worksheets').send({ employeeId: ids.emp1, from: month, to: month, reason: 'Check again' }).expect(201)).body;
    expect(Number(again.total)).toBe(0);
    // Nothing to pay: discarded, so it holds no months open (E3 review item 1). E3 review item 9: only with a reason, kept.
    await api('payAdmin', 'post', `/payroll/arrears-worksheets/${again.id}/cancel`).send({}).expect(400);
    await api('payAdmin', 'post', `/payroll/arrears-worksheets/${again.id}/cancel`).send({ reason: 'short' }).expect(400);
    expect((await api('payAdmin', 'post', `/payroll/arrears-worksheets/${again.id}/cancel`).send({ reason: 'Nothing owed after all' }).expect(200)).body).toEqual({ id: again.id, status: 'discarded' });
    expect((await api('payAdmin', 'get', `/payroll/arrears-worksheets/${again.id}`).expect(200)).body).toMatchObject({ status: 'discarded', discardReason: 'Nothing owed after all' });
    await api('payAdmin', 'post', `/payroll/arrears-worksheets/${again.id}/cancel`).send({ reason: 'Nothing owed after all' }).expect(409);
  });

  it('a month with no payslip asks for a base; what was overpaid becomes a recovery the employee agrees to', async () => {
    const w = (await api('payAdmin', 'post', '/payroll/arrears-worksheets').send({ employeeId: ids.emp3, from: prevMonth, to: prevMonth, reason: 'Paid by the old system' }).expect(201)).body;
    expect(w.missing).toBeGreaterThan(0);
    expect(w.lines.every((l: { base: string; asPaid: string | null }) => l.base === 'missing' && l.asPaid === null)).toBe(true);
    await api('approver1', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(409);
    const lines = w.lines.map((l: { componentCode: string; corrected: string }) => ({
      componentCode: l.componentCode,
      // 5g-D6: PF was under-deducted by 100 (employee and employer share alike).
      asPaid: l.componentCode === 'special' ? (Number(l.corrected) + 1000).toFixed(2) : ['pf_employee', 'pf_employer'].includes(l.componentCode) ? (Number(l.corrected) - 100).toFixed(2) : l.corrected,
    }));
    const confirmed = (await api('payAdmin', 'post', `/payroll/arrears-worksheets/${w.id}/confirm-base`).send({ period: prevMonth, lines, reason: 'From the old payroll register' }).expect(200)).body;
    expect(confirmed).toMatchObject({ missing: 0, total: '-1100.00', employerCost: '100.00' });
    expect(w.lines.find((l: { componentCode: string }) => l.componentCode === 'pf_employee').kind).toBe('deduction');
    const ok = (await api('approver1', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(200)).body;
    expect(ok).toMatchObject({ overpaid: '1100.00' });
    // The employee sees and answers only their own plan.
    // emp1's only plan is the employee PF on their own raise (above); emp3's is not among them.
    expect((await api('emp1', 'get', '/payroll/me/overpayments').expect(200)).body).toEqual([expect.objectContaining({ origin: 'arrears', status: 'proposed', amount: '480.00', balance: '480.00' })]);
    const mine = (await api('emp3', 'get', '/payroll/me/overpayments').expect(200)).body;
    expect(mine).toEqual([expect.objectContaining({ id: ok.recoveryId, status: 'proposed', amount: '1100.00', balance: '1100.00' })]);
    await api('emp1', 'post', `/payroll/me/overpayments/${ok.recoveryId}/answer`).send({ agree: true }).expect(404);
    expect((await api('emp3', 'post', `/payroll/me/overpayments/${ok.recoveryId}/answer`).send({ agree: true }).expect(200)).body.status).toBe('active');
    await api('emp3', 'post', `/payroll/me/overpayments/${ok.recoveryId}/answer`).send({ agree: true }).expect(409);
    ids.recovery = ok.recoveryId;
  });

  it('E3 review item 4: arrears never go into a month whose run is calculated or in review; by default they roll on', async () => {
    const next = iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1))).slice(0, 7);
    const after = iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) + 1, 1))).slice(0, 7);
    const ch = (await api('payAdmin', 'post', `/payroll/employees/${ids.emp2}/compensation-changes`).send({ employeeId: ids.emp2, effectiveDate: first, templateVersionId: ids.version, entryMode: 'ctc', annualCtc: '720000', reason: 'Raise from the start of the month' }).expect(201)).body;
    await stepUp('approver1');
    await api('approver1', 'post', `/people/changes/${ch.changeId}/approve`).send({ confirmRebase: true }).expect(201);
    const w = (await api('payAdmin', 'post', '/payroll/arrears-worksheets').send({ employeeId: ids.emp2, from: month, to: month, reason: 'Raise approved late', changeId: ch.changeId }).expect(201)).body;
    expect(Number(w.total)).toBeGreaterThan(0);
    // Next month's run is already calculated: arrears approved now would never be paid by it.
    const r = (await api('payAdmin', 'post', '/payroll/runs').send({ payGroupId: ids.group, month: next }).expect(201)).body.id;
    await calculate(r);
    // PT follow-up to E3 review item 8: emp1's earlier worksheet arrears (paid in an arrears run) are no PT wage of this month.
    const ptCodes = (await scoped((tx) => tx.payComponent.findMany({ where: { ptWage: true, kind: 'earning' }, select: { code: true } }))).map((x) => x.code);
    const earlier = await scoped((tx) => tx.payslip.findMany({ where: { employeeId: ids.emp1, status: 'approved', periodStart: { lt: new Date(`${next}-01`) } }, select: { id: true } }));
    const ptLines = await scoped((tx) => tx.payslipLine.findMany({ where: { payslipId: { in: earlier.map((x) => x.id) }, componentCode: { in: ptCodes }, kind: 'earning' } }));
    const sheetPays = new Set((await scoped((tx) => tx.oneTimePay.findMany({ where: { employeeId: ids.emp1, source: 'arrears', sourceRef: { not: null } }, select: { id: true } }))).map((x) => x.id));
    const arrearsPt = ptLines.filter((l) => l.sourceRef && sheetPays.has(l.sourceRef)).reduce((t, l) => t + Number(l.amount), 0);
    expect(arrearsPt).toBeGreaterThan(0);
    const fy = Number(next.slice(5)) >= 4 ? `${next.slice(0, 4)}-04-01` : `${Number(next.slice(0, 4)) - 1}-04-01`;
    const fyIds = new Set((await scoped((tx) => tx.payslip.findMany({ where: { id: { in: earlier.map((x) => x.id) }, periodStart: { gte: new Date(fy) } }, select: { id: true } }))).map((x) => x.id));
    const wantPt = ptLines.filter((l) => fyIds.has(l.payslipId) && !(l.sourceRef && sheetPays.has(l.sourceRef))).reduce((t, l) => t + Number(l.amount), 0);
    const slip1 = await scoped((tx) => tx.payslip.findFirstOrThrow({ where: { runId: r, employeeId: ids.emp1 } }));
    const snap1 = await scoped((tx) => tx.payslipSnapshot.findFirstOrThrow({ where: { payslipId: slip1.id } }));
    expect(Number((snap1.inputs as { ytd: { ptWage: string } }).ytd.ptWage)).toBeCloseTo(wantPt, 2);
    // approver2: approver1 approved the salary change, so they do not approve its arrears (2850).
    expect((await api('approver2', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({ payMonth: next }).expect(409)).body.message).toMatch(/already calculated/);
    // By default they roll past this (locked) month and next month's calculated run, to the month after.
    expect((await api('approver2', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(200)).body).toMatchObject({ status: 'approved', payMonth: after });
    const paid = await scoped((tx) => tx.oneTimePay.findMany({ where: { sourceRef: w.id, source: 'arrears' } }));
    expect(paid.length).toBeGreaterThan(0);
    expect(paid.every((o) => o.periodStart.toISOString().startsWith(after))).toBe(true);
    await api('payAdmin', 'post', `/payroll/runs/${r}/void`).send({ reason: 'Test run, not paid' });
  });

  it('E3 review item 1: never two open drafts over the same months; a draft made stale by a later approval is refused', async () => {
    const sheet = (reason: string) => api('payAdmin', 'post', '/payroll/arrears-worksheets').send({ employeeId: ids.emp2, from: prevMonth, to: month, reason });
    const a = (await sheet('First look at the two months').expect(201)).body;
    expect((await sheet('Second look at the same months').expect(409)).body.message).toMatch(/open draft worksheet already covers/);
    // A worksheet for the same months approved after this draft was made (possible before this fix): the draft is refused.
    const row = await scoped((tx) => tx.arrearsWorksheet.findFirstOrThrow({ where: { id: a.id } }));
    await scoped((tx) =>
      tx.arrearsWorksheet.create({ data: { organizationId: row.organizationId, legalEntityId: row.legalEntityId, employeeId: row.employeeId, employmentId: row.employmentId, source: 'manual', fromMonth: row.toMonth, toMonth: row.toMonth, reason: 'Approved elsewhere', status: 'approved', createdBy: users.payAdmin, approvedBy: users.approver1, approvedAt: new Date(Date.now() + 1000) } }),
    );
    expect((await api('approver1', 'post', `/payroll/arrears-worksheets/${a.id}/approve`).send({}).expect(409)).body.message).toMatch(/approved after this draft was made/);
    // Taken off so the later tests start clean.
    await api('payAdmin', 'post', `/payroll/arrears-worksheets/${a.id}/cancel`).send({ reason: 'Out of date: drafted again later' }).expect(200);
  });

  it('YX-ORG-10: E3: a back-dated raise drafts arrears by itself (once, by who asked, switched-on components only); a re-draft keeps confirmed bases', async () => {
    await inA((tx) => tx.setting.updateMany({ where: { organizationId: org.A.id, key: 'payroll.arrears.auto_draft' }, data: { value: 'on' } }));
    await scoped((tx) => tx.payComponent.updateMany({ where: { organizationId: org.A.id, code: 'hra' }, data: { arrearsOnSalaryChange: false } }));
    const em = await scoped((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: ids.emp3 } }));
    const raise = async (from: string, ctc: string) => {
      const ch = (await api('payAdmin', 'post', `/payroll/employees/${ids.emp3}/compensation-changes`).send({ employeeId: ids.emp3, effectiveDate: from, templateVersionId: ids.version, entryMode: 'ctc', annualCtc: ctc, reason: 'Back-dated raise' }).expect(201)).body;
      await stepUp('approver1');
      await api('approver1', 'post', `/people/changes/${ch.changeId}/approve`).send({ confirmRebase: true }).expect(201);
      return ch.changeId as string;
    };
    type RunRow = { id: string; ref: string; status: string };
    type Sheet = { id: string; sourceRef: string; status: string; source: string; createdBy: string; lines: { componentCode: string; period: string; base: string; asPaid: string | null; corrected: string; confirmReason: string | null }[] };
    const doneRun = (ref: string) => until(async () => ((await api('approver1', 'get', '/payroll/arrears-runs').expect(200)).body as RunRow[]).find((r) => r.ref === ref && r.status === 'done'));
    const sheetOf = async (ref: string) => ((await api('approver1', 'get', '/payroll/arrears-worksheets').expect(200)).body as Sheet[]).find((w) => w.sourceRef === ref && w.status === 'draft')!;
    const changeId = await raise(first, '480000');
    expect(await doneRun(changeId)).toMatchObject({ kind: 'change', mode: 'draft', people: 1, done: 1, skipped: [] });
    const w = await sheetOf(changeId);
    // Review item 3: the person who asked for the change is the maker, so they cannot approve these arrears.
    expect(w).toMatchObject({ source: 'salary', createdBy: users.payAdmin });
    expect(w.lines.some((l) => l.componentCode === 'basic')).toBe(true);
    expect(w.lines.some((l) => l.componentCode === 'hra')).toBe(false);
    expect((await api('payAdmin', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(403)).body.message).toMatch(/Someone other/);
    // 2850: whoever approved the change (approver1) is refused too; the worksheet names them.
    expect((await api('approver1', 'get', `/payroll/arrears-worksheets/${w.id}`).expect(200)).body.changeApprovedBy).toBe(users.approver1);
    expect((await api('approver1', 'post', `/payroll/arrears-worksheets/${w.id}/approve`).send({}).expect(403)).body.message).toMatch(/third person/);
    // Keyed on the change: the event again, or a retried job, drafts nothing more.
    expect(await jobs.fromTrigger(org.A.id, 'change', changeId, em.id, first, users.payAdmin)).toBeNull();
    expect(await scoped((tx) => tx.arrearsWorksheet.count({ where: { sourceRef: changeId } }))).toBe(1);
    // Negative: another company sees none of the jobs; someone without the arrears key is refused.
    expect((await api('payAdminB', 'get', '/payroll/arrears-runs').expect(200)).body).toEqual([]);
    await api('emp1', 'get', '/payroll/arrears-runs').expect(403);
    // A joining date reaching back to last month: drafts both months, replacing the salary draft over this month.
    expect(await jobs.fromTrigger(org.A.id, 'join', em.id, em.id, prevFirst, users.payAdmin)).toEqual(expect.any(String));
    await doneRun(em.id);
    const j = await sheetOf(em.id);
    expect(j).toMatchObject({ source: 'joining', createdBy: users.payAdmin });
    expect((await api('approver1', 'get', `/payroll/arrears-worksheets/${w.id}`).expect(200)).body).toMatchObject({ status: 'discarded', discardReason: expect.stringMatching(/Replaced by a newer draft/) });
    // Last month has no payslip: someone confirms what was paid, by hand.
    const missing = j.lines.filter((l) => l.period.startsWith(prevMonth) && l.base === 'missing');
    expect(missing.length).toBeGreaterThan(0);
    const basicPaid = (Number(missing.find((l) => l.componentCode === 'basic')!.corrected) - 100).toFixed(2);
    await api('approver1', 'post', `/payroll/arrears-worksheets/${j.id}/confirm-base`)
      .send({ period: prevMonth, lines: missing.map((l) => ({ componentCode: l.componentCode, asPaid: l.componentCode === 'basic' ? basicPaid : l.corrected })), reason: 'From the old payroll register' })
      .expect(200);
    // E3: a later back-dated raise drafts again over both months; the base confirmed by hand is kept, not wiped.
    const again = await raise(prevFirst, '500000');
    await doneRun(again);
    const k = await sheetOf(again);
    expect(k.source).toBe('salary');
    expect(k.lines.find((l) => l.period.startsWith(prevMonth) && l.componentCode === 'basic')).toMatchObject({ base: 'confirmed', asPaid: basicPaid, confirmReason: 'From the old payroll register' });
    expect((await api('approver1', 'get', `/payroll/arrears-worksheets/${j.id}`).expect(200)).body.status).toBe('discarded');
    // Taken off so the later tests start clean.
    await api('approver1', 'post', `/payroll/arrears-worksheets/${k.id}/cancel`).send({ reason: 'Test drafts, not to be paid' }).expect(200);
    await inA((tx) => tx.setting.updateMany({ where: { organizationId: org.A.id, key: 'payroll.arrears.auto_draft' }, data: { value: 'off' } }));
  }, 180_000);

  it('E3: ESI on arrears for a raise back-dated to 1 April keeps the coverage April really had (no refund)', async () => {
    const april = `${today.slice(5, 7) >= '04' ? today.slice(0, 4) : Number(today.slice(0, 4)) - 1}-04`;
    const emp4 = (
      await api('adminA', 'post', '/people/employees')
        .send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'emp4', familyName: run, employeeCode: 'P5G-004', joinedOn: `${april}-01`, workEmail: `emp4@pay5g-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } })
        .expect(201)
    ).body.id as string;
    const grp = (await api('payAdmin', 'post', '/payroll/pay-groups').send({ legalEntityId: ids.entity, name: `April ${run}`, cutOffDay: 25, payDay: 0 }).expect(201)).body.id;
    await api('payAdmin', 'post', `/payroll/pay-groups/${grp}/members`).send({ employeeIds: [emp4], from: `${april}-01` }).expect(201);
    const pay = async (ctc: string, reason: string) => {
      const ch = (await api('payAdmin', 'post', `/payroll/employees/${emp4}/compensation-changes`).send({ employeeId: emp4, effectiveDate: `${april}-01`, templateVersionId: ids.version, entryMode: 'ctc', annualCtc: ctc, reason }).expect(201)).body;
      await stepUp('approver1');
      await api('approver1', 'post', `/people/changes/${ch.changeId}/approve`).send({ confirmRebase: true }).expect(201);
    };
    // 2,16,000 a year: about 18,000 a month, under the ESI wage ceiling, so April is covered.
    await pay('216000', 'Joining salary');
    const aprilRun = (await api('payAdmin', 'post', '/payroll/runs').send({ payGroupId: grp, month: april }).expect(201)).body.id;
    const slips = await approveRun(aprilRun);
    const esiPaid = Number(((await linesOf(slips[0]!.id)).body.lines as { code: string; amount: string }[]).find((l) => l.code === 'esi_employee')?.amount ?? 0);
    expect(esiPaid).toBeGreaterThan(0);
    // A raise back-dated to 1 April takes the wage over the ceiling: April's coverage still holds for the period.
    await pay('360000', 'Raise back-dated to 1 April');
    const w = (await api('payAdmin', 'post', '/payroll/arrears-worksheets').send({ employeeId: emp4, from: april, to: april, reason: 'Raise approved late' }).expect(201)).body;
    const esi = (w.lines as { componentCode: string; corrected: string; difference: string | null }[]).find((l) => l.componentCode === 'esi_employee');
    expect(Number(esi?.corrected ?? 0)).toBeGreaterThan(esiPaid);
    expect(Number(esi?.difference ?? 0)).toBeGreaterThan(0);
    await api('payAdmin', 'post', `/payroll/arrears-worksheets/${w.id}/cancel`).send({ reason: 'Test sheet, not to be paid' }).expect(200);
  }, 180_000);

  it('write-off: someone other than who raised it, with step-up; cross-year recoveries are listed for tax', async () => {
    await api('payAdmin', 'post', `/payroll/overpayments/${ids.recovery}/write-off`).send({ reason: 'Not worth recovering' }).expect(403);
    await stepUp('approver1');
    expect((await api('approver1', 'post', `/payroll/overpayments/${ids.recovery}/write-off`).send({ reason: 'Not worth recovering' }).expect(200)).body).toMatchObject({
      status: 'written_off',
      balance: '0.00',
      writtenOff: '1100.00',
    });
    const own = (
      await api('approver1', 'post', '/payroll/overpayments').send({ employeeId: ids.emp1, amount: '3000', instalment: '1000', reason: 'Paid twice in March', taxYear: '2024-25' }).expect(201)
    ).body;
    await stepUp('approver1');
    expect((await api('approver1', 'post', `/payroll/overpayments/${own.id}/write-off`).send({ reason: 'Mine to forgive' }).expect(403)).body.message).toMatch(/Someone other/);
    const cross = (await api('approver2', 'get', '/payroll/overpayments?crossYear=true').expect(200)).body;
    expect(cross).toEqual([expect.objectContaining({ id: own.id, crossYear: true, originTaxYear: '2024-25' })]);
    await api('payAdminB', 'get', '/payroll/overpayments').expect(200).expect([]);
  });

  it('a rule-change proposal: dismissed only with a reason; accepted, it makes worksheets for someone else to approve', async () => {
    const make = (version: string) =>
      scoped((tx) =>
        tx.statutoryArrearsProposal.create({
          data: { organizationId: org.A.id, legalEntityId: ids.entity, statute: 'IN.PT', jurisdiction: 'IN-KA', ruleVersion: version, periods: [month], employees: [ids.emp1], employeeCount: 1 },
        }),
      );
    const p1 = await make(`T1-${run}`);
    const p2 = await make(`T2-${run}`);
    const list = (await api('approver1', 'get', '/statutory/arrears-proposals').expect(200)).body;
    expect(list.map((p: { id: string }) => p.id)).toEqual(expect.arrayContaining([p1.id, p2.id]));
    await api('approver1', 'post', `/statutory/arrears-proposals/${p1.id}/dismiss`).send({ reason: 'no' }).expect(400);
    expect((await api('approver1', 'post', `/statutory/arrears-proposals/${p1.id}/dismiss`).send({ reason: 'Already settled by hand' }).expect(200)).body.status).toBe('dismissed');
    // E3 (answer 2787): the preview works out the people, total and largest change on the arrears job; nothing is drafted.
    expect((await api('approver1', 'post', `/statutory/arrears-proposals/${p2.id}/accept`).expect(409)).body.message).toMatch(/Work out the impact first/);
    expect((await api('approver1', 'post', `/statutory/arrears-proposals/${p2.id}/preview`).expect(200)).body).toEqual({ id: p2.id, impactStatus: 'running' });
    const impact = await until(async () => ((await api('approver1', 'get', '/statutory/arrears-proposals').expect(200)).body as { id: string; impact: { status: string } | null }[]).find((p) => p.id === p2.id && p.impact?.status === 'ready'));
    expect(impact).toMatchObject({ impact: { status: 'ready', people: 1 } });
    expect(await scoped((tx) => tx.arrearsWorksheet.count({ where: { sourceRef: p2.id } }))).toBe(0);
    // Accepted, the same job drafts in chunks (E3 review item 6); the acceptor is the maker.
    const acc = (await api('approver1', 'post', `/statutory/arrears-proposals/${p2.id}/accept`).expect(200)).body;
    expect(acc).toMatchObject({ id: p2.id, status: 'accepted', runId: expect.any(String) });
    const sheetId = await until(async () => (await scoped((tx) => tx.arrearsWorksheet.findFirst({ where: { sourceRef: p2.id, source: 'rule' }, select: { id: true } })))?.id);
    expect((await api('payAdmin', 'get', `/payroll/arrears-worksheets/${sheetId}`).expect(200)).body).toMatchObject({ source: 'rule', sourceRef: p2.id, createdBy: users.approver1 });
    await api('approver1', 'post', `/statutory/arrears-proposals/${p2.id}/accept`).expect(409);
    await api('payAdminB', 'post', `/statutory/arrears-proposals/${p1.id}/accept`).expect(404);
  });

  it('F&F from the hand-off: deadline over a weekend and a holiday; retrenchment lines held without permission, paid in a second run', async () => {
    // PPL-22: the company switches on the starter F&F statement and names who signs for the entity.
    const tpl = (await api('adminA', 'post', '/letters/templates/starter').send({ letterType: 'fnf_statement' }).expect(201)).body.id;
    await api('adminA', 'get', `/letters/templates/${tpl}/preview`).expect(200);
    await api('adminA', 'post', `/letters/templates/${tpl}/activate`).expect(200);
    await stepUp('adminA');
    await api('adminA', 'post', '/letters/signatories').field('legalEntityId', ids.entity).field('userId', users.adminA).field('title', 'Director').expect(201);
    let friday = plus(today, 1);
    while (new Date(`${friday}T00:00:00Z`).getUTCDay() !== 5) friday = plus(friday, 1);
    await inA(async (tx) => {
      const cal = await tx.holidayCalendar.create({ data: { organizationId: org.A.id, name: 'Company holidays' } });
      await tx.holiday.create({ data: { organizationId: org.A.id, calendarId: cal.id, holidayOn: new Date(`${plus(friday, 3)}T00:00:00Z`), name: 'Test holiday' } });
    });
    const id = await exitCase(ids.emp2, 'retrenchment', friday, { retrenchment: { selectionBasis: 'Last in, first out', noticeMode: 'pay_in_lieu', workers: 350 } });
    const f = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    // Friday, then Saturday, Sunday, the Monday holiday: Tuesday and Wednesday are the two working days.
    expect(f).toMatchObject({ lwd: friday, deadline: plus(friday, 5), status: 'open', runStatus: 'draft', runReference: `FNF-${today.slice(0, 4)}-0001` });
    const notice = f.items.find((i: { componentCode: string }) => i.componentCode === 'notice_pay');
    expect(notice.held).toMatch(/permission/);
    // PAY-11 Retrenchment: the run shows that the permission is needed and none is recorded in People › Exits yet.
    expect(f.permission).toEqual({ needed: true, workers: 350, granted: false, status: null, reference: null });
    expect(f.items.find((i: { componentCode: string }) => i.componentCode === 'reskilling_fund').held).toMatch(/permission/);
    await api('emp2', 'get', `/payroll/fnf/${id}`).expect(403);
    await api('payAdminB', 'get', `/payroll/fnf/${id}`).expect(404);
    // The leaver is paid in the F&F run, not the next regular run.
    const slips = await approveRun(f.runId);
    expect(slips.map((s) => s.employeeId)).toEqual([ids.emp2]);
    // The approval asks for the F&F statement letter; it is issued once into the person's letters with the net.
    const personOf = async (employeeId: string) => (await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: employeeId } }))).personId!;
    const person = await personOf(ids.emp2);
    expect(await inA((tx) => tx.eventOutbox.count({ where: { organizationId: org.A.id, eventType: 'payroll.fnf.run_approved', payload: { path: ['runId'], equals: f.runId } } }))).toBe(1);
    const statements = () => inA((tx) => tx.letterIssue.findMany({ where: { personId: person, letterType: 'fnf_statement' }, orderBy: { createdAt: 'asc' } }));
    // The outbox worker may get there first: asking again is harmless (once per run), so ask until it is issued.
    const statementFor = async (runId: string) => {
      for (let i = 0; i < 40; i++) {
        await fnf.issueStatement(org.A.id, id, runId).catch(() => undefined);
        if ((await statements()).some((l) => l.subjectId === runId && l.status === 'issued')) return;
        await new Promise((ok) => setTimeout(ok, 250));
      }
    };
    await statementFor(f.runId);
    await statementFor(f.runId);
    const crypto = app.get(OrgSecretsCryptoService);
    const dataOf = (enc: string) => JSON.parse(crypto.decrypt(enc)) as Record<string, string>;
    const inr = (v: string) => {
      const [i, d] = Number(v).toFixed(2).split('.');
      return `₹${i.length > 3 ? `${i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${i.slice(-3)}` : i}.${d}`;
    };
    const [first1] = await statements();
    expect(await statements()).toHaveLength(1);
    expect(first1).toMatchObject({ status: 'issued', subjectType: 'payroll_run', subjectId: f.runId, referenceNo: expect.stringMatching(/\/FNF\//) });
    expect(dataOf(first1.dataEnc)).toMatchObject({ fnf_run: `FNF-${today.slice(0, 4)}-0001`, fnf_net_label: 'Net payable to you', fnf_net: inr(slips[0].net) });
    // The leaver sees it among their letters; another employee cannot open it.
    expect(((await api('emp2', 'get', '/letters/me').expect(200)).body.letters as { id: string }[]).map((l) => l.id)).toContain(first1.id);
    await api('emp1', 'get', `/letters/${first1.id}/file`).expect(403);
    const lines = (await linesOf(slips[0].id)).body.lines as { code: string }[];
    expect(lines.some((l) => l.code === 'notice_pay')).toBe(false);
    // The permission came: the held lines are released and paid in the second run.
    const after = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    expect(after.status).toBe('open');
    await api('payAdmin', 'post', `/payroll/fnf/${id}/second-run`).expect(409);
    const held = after.items.filter((i: { held: string | null }) => i.held).map((i: { id: string }) => ({ id: i.id, holdReason: null }));
    // Founder 26 Oct 2026: a wage line can't be put on hold by hand (due in 2 working days).
    await api('payAdmin', 'patch', `/payroll/fnf/${id}`).send({ version: after.version, reason: 'Dispute', items: [{ id: held[0].id, holdReason: 'Dispute' }] }).expect(400);
    await api('payAdmin', 'patch', `/payroll/fnf/${id}`).send({ version: after.version, reason: 'Government permission granted', items: held }).expect(200);
    const second = (await api('payAdmin', 'post', `/payroll/fnf/${id}/second-run`).expect(201)).body;
    expect(second.lines).toBe(held.length);
    // PAY-11: released by hand, the retrenchment lines still wait for the permission in People › Exits: approval is refused
    // (not waivable); once it is recorded as granted, the run shows its reference and goes through.
    await calculate(second.runId);
    expect((await api('payAdmin', 'post', `/payroll/runs/${second.runId}/submit`).send({}).expect(409)).body.message).toMatch(/government's permission/);
    const blocks = ((await api('payAdmin', 'get', `/payroll/runs/${second.runId}/readiness`).expect(200)).body.checks as { checkKey: string; waivable: boolean; id: string }[]).filter((c) => c.checkKey === 'retrenchment_permission');
    expect(blocks).toEqual([expect.objectContaining({ waivable: false })]);
    await api('payAdmin', 'post', `/payroll/runs/${second.runId}/validations/${blocks[0].id}/waive`).send({ reason: 'Trying to skip it' }).expect(409);
    await inA(async (tx) => {
      const p = await tx.irPermissionRequest.create({ data: { organizationId: org.A.id, legalEntityId: ids.entity, kind: 'retrenchment', workersAffected: 1, reasons: 'Line closed', appliedOn: new Date(`${today}T00:00:00Z`), authority: 'Labour Commissioner, Karnataka', status: 'granted', decidedOn: new Date(`${today}T00:00:00Z`), orderNumber: 'LC/KA/2026/118' } });
      await tx.exitCase.update({ where: { id: f.exitCaseId }, data: { irPermissionId: p.id } });
    });
    expect((await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body.permission).toEqual({ needed: true, workers: 350, granted: true, status: 'granted', reference: `Labour Commissioner, Karnataka, order no. LC/KA/2026/118, granted on ${new Date(`${today}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}` });
    // Gap-free per company and year: the second F&F run takes the next number; another company starts at 1.
    expect((await api('payAdmin', 'get', `/payroll/runs/${second.runId}`).expect(200)).body.reference).toBe(`FNF-${today.slice(0, 4)}-0002`);
    expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => (fnf as unknown as { runReference: (t: unknown, o: string) => Promise<string> }).runReference(tx, org.B.id))).toBe(`FNF-${today.slice(0, 4)}-0001`);
    expect(((await api('payAdmin', 'get', `/payroll/runs/${second.runId}/readiness`).expect(200)).body.checks as { checkKey: string }[]).some((c) => c.checkKey === 'retrenchment_permission')).toBe(false);
    const s2 = await approveRun(second.runId);
    // The second run's statement supersedes the first and covers both runs.
    await statementFor(second.runId);
    const [old, fresh] = await statements();
    expect(old.status).toBe('superseded');
    expect(fresh).toMatchObject({ status: 'issued', supersedesId: old.id, subjectId: second.runId });
    expect(dataOf(fresh.dataEnc)).toMatchObject({ fnf_run: `FNF-${today.slice(0, 4)}-0001 and FNF-${today.slice(0, 4)}-0002`, fnf_net: inr(String(Number(slips[0].net) + Number(s2[0].net))) });
    expect((await linesOf(s2[0].id)).body.lines.find((l: { code: string }) => l.code === 'notice_pay')).toBeTruthy();
    expect((await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body.status).toBe('settled');
  });

  it('an unserved resignation notice is recovered by the company policy; HR waives it for one person with a reason', async () => {
    const lwd = plus(today, 10);
    // An approved expense claim queued for payroll and not paid yet (M05): the settlement pays it in its own run.
    const claimLine = await scoped(async (tx) => {
      const em = await tx.employment.findFirstOrThrow({ where: { employeeId: ids.emp1 } });
      await tx.payComponent.createMany({ data: MODULE_COMPONENTS.filter((m) => m.code === 'exp_reimb').map((s) => ({ organizationId: org.A.id, ...s, taxable: s.taxable ?? true, statutory: null, createdBy: null })), skipDuplicates: true });
      const claim = await tx.expenseClaim.create({ data: { organizationId: org.A.id, employeeId: ids.emp1, employmentId: em.id, legalEntityId: ids.entity, title: 'Travel to Mysuru', currency: 'INR', status: 'approved', paymentStatus: 'in_payroll', route: 'payroll' } });
      const otp = await tx.oneTimePay.create({
        data: { organizationId: org.A.id, legalEntityId: ids.entity, employeeId: ids.emp1, employmentId: em.id, componentCode: 'exp_reimb', amount: '3450.00', periodStart: new Date(`${first}T00:00:00Z`), source: 'm05', sourceRef: `${claim.id}:r`, reason: 'Expense claim: Travel to Mysuru', status: 'approved', createdBy: users.adminA },
      });
      await tx.expensePayment.create({ data: { organizationId: org.A.id, claimId: claim.id, legalEntityId: ids.entity, employeeId: ids.emp1, route: 'payroll', payMonth: new Date(`${first}T00:00:00Z`), oneTimePayIds: [otp.id], amount: '3450.00', status: 'queued' } });
      return otp.id;
    });
    const id = await exitCase(ids.emp1, 'resignation', lwd, { initiatedBy: 'employee', noticePeriod: '30d', standardLwd: new Date(`${plus(today, 30)}T00:00:00Z`) });
    const f = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    const line = f.items.find((i: { componentCode: string }) => i.componentCode === 'notice_recovery');
    expect(line.label).toMatch(/^Notice not served: 20 days/);
    // PPL-22: each line is explained and tagged; the claim is pulled into the F&F run.
    expect(line).toMatchObject({ kind: 'deduction', title: 'Notice period recovery', how: moneyText(line.label), wage: false, auto: false, claim: false, byPayroll: false, held: null });
    const claim = f.items.find((i: { id: string }) => i.id === claimLine);
    expect(claim).toMatchObject({ kind: 'earning', amount: '3450.00', title: 'Pending reimbursement: Travel to Mysuru', auto: true, claim: true, wage: false, inRun: f.runId, byPayroll: false });
    // Before the run is calculated: only the settlement lines are counted; salary, TDS and net wait for the run.
    expect(f.salary).toBeNull();
    const paise = (xs: { amount: string }[]) => xs.reduce((t, x) => t + Math.round(Number(x.amount) * 100), 0);
    const rupee = (p: number) => (p / 100).toFixed(2);
    const earned = f.items.filter((i: { kind: string }) => i.kind === 'earning');
    const wages = f.items.filter((i: { wage: boolean }) => i.wage);
    expect(wages.every((i: { componentCode: string }) => ['leave_encashment', 'bonus', 'notice_pay'].includes(i.componentCode))).toBe(true);
    expect(f.totals).toEqual({ earnings: rupee(paise(earned)), wageLines: rupee(paise(wages)), recoveries: line.amount, tds: null, statutory: null, rounding: null, net: null, held: '0.00' });
    // Joined this month: gratuity needs 5 years; it falls due 30 days after the last day.
    expect(f.gratuity).toEqual({ eligible: false, years: 0, months: serviceYears(first, lwd).months, counted: 0, minYears: 5, dueBy: plus(lwd, 30) });
    // Working days to the deadline: weekdays after today up to it, less the company's holidays.
    const off = new Set((await inA((tx) => tx.holiday.findMany({ where: { organizationId: org.A.id } }))).map((h) => iso(h.holidayOn)));
    let left = 0;
    for (let d = today; d < f.deadline; ) {
      d = plus(d, 1);
      if (![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !off.has(d)) left++;
    }
    expect(f.workingDaysLeft).toBe(left);
    // Calculated: salary to the last day and the statutory lines come from the run's payslip, and the totals add up to it.
    await calculate(f.runId);
    const c = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    const slip = ((await api('payAdmin', 'get', `/payroll/runs/${f.runId}/payslips`).expect(200)).body as { id: string; employeeId: string; net: string }[]).find((s) => s.employeeId === ids.emp1)!;
    const slipLines = (await linesOf(slip.id)).body.lines as { code: string; amount: string; kind: string; explanation: string }[];
    // The payslip's earnings that are not settlement lines: salary to the last day.
    const salaryEarn = slipLines.filter((l) => l.kind === 'earning' && !earned.some((i: { componentCode: string }) => i.componentCode === l.code));
    expect(c.salary.filter((l: { group: string }) => l.group === 'earning')).toEqual(salaryEarn.map((l) => expect.objectContaining({ code: l.code, amount: l.amount, how: moneyText(l.explanation) })));
    expect(Math.round(Number(c.totals.earnings) * 100)).toBe(paise(salaryEarn) + paise(earned));
    expect(c.totals.wageLines).toBe(rupee(paise(salaryEarn) + paise(wages)));
    expect(c.totals.recoveries).toBe(line.amount);
    expect(c.totals.tds).toBe(rupee(paise(slipLines.filter((l) => l.code === 'tds'))));
    // A deficit the payslip carries forward is what the leaver owes: the settlement shows it as a negative net.
    const carried = paise(slipLines.filter((l) => l.code === 'negative_net'));
    expect(Math.round(Number(c.totals.net) * 100)).toBe(Math.round(Number(slip.net) * 100) - carried);
    expect(Math.round(Number(c.totals.net) * 100)).toBe(Math.round(Number(c.totals.earnings) * 100) - Math.round(Number(c.totals.recoveries) * 100) - Math.round(Number(c.totals.tds) * 100) - Math.round(Number(c.totals.statutory) * 100) + Math.round(Number(c.totals.rounding) * 100));
    // Another company and the employee never see it.
    await api('emp1', 'get', '/payroll/fnf').expect(403);
    expect(((await api('payAdminB', 'get', '/payroll/fnf').expect(200)).body as { id: string }[]).some((x) => x.id === id)).toBe(false);
    // 5j-D2: its own key (HR Admin and Payroll Admin), not the approver's.
    await api('approver1', 'post', `/payroll/fnf/${id}/waive-notice`).send({ reason: 'Leaving to care for a parent' }).expect(403);
    await api('payAdmin', 'post', `/payroll/fnf/${id}/waive-notice`).send({ reason: 'ok' }).expect(400);
    // YX-LC-06 / YX-LC-07: leave taken beyond the balance and a training bond inside its 12 months are pulled in when the
    // settlement is worked out again; a cancelled bonded course and a bond that has run its course are not.
    const lwdAt = new Date(`${lwd}T00:00:00Z`);
    const daysBefore = (n: number) => new Date(lwdAt.getTime() - n * 86_400_000);
    await scoped(async (tx) => {
      const o = { organizationId: org.A.id };
      const lt = await tx.leaveType.create({ data: { ...o, code: `P5GC${run.slice(0, 4).toUpperCase()}`, name: 'Casual leave', kind: 'casual' } });
      await tx.leaveLedgerEntry.create({ data: { ...o, employeeId: ids.emp1, leaveTypeId: lt.id, entryOn: daysBefore(3), kind: 'adjustment', days: -2, reason: 'Leave beyond the balance' } });
      const course = await tx.learningCourse.create({ data: { ...o, title: 'Food safety lead auditor', cost: '36500.00' } });
      const gone = await tx.learningCourse.create({ data: { ...o, title: 'Cancelled bonded course', cost: '30000.00' } });
      await tx.learningEnrolment.create({ data: { ...o, employeeId: ids.emp1, courseId: course.id, source: 'self', assignedOn: daysBefore(60), status: 'completed', completedAt: daysBefore(40), bondAcceptedAt: daysBefore(60) } });
      await tx.learningEnrolment.create({ data: { ...o, employeeId: ids.emp1, courseId: gone.id, source: 'self', assignedOn: daysBefore(30), status: 'cancelled', bondAcceptedAt: daysBefore(30) } });
      await tx.learningExternalRequest.create({ data: { ...o, employeeId: ids.emp1, title: 'Old certification', provider: 'Board', cost: '40000.00', reason: 'Growth', status: 'approved', bondAcceptedAt: daysBefore(400) } });
    });
    const waived = (await api('payAdmin', 'post', `/payroll/fnf/${id}/waive-notice`).send({ reason: 'Leaving to care for a parent' }).expect(200)).body;
    expect(waived.noticeWaived).toMatchObject({ by: users.payAdmin, reason: 'Leaving to care for a parent' });
    expect(waived.items.some((i: { componentCode: string }) => i.componentCode === 'notice_recovery')).toBe(false);
    // The payslip still recovers the waived notice: it is no longer current until the run is calculated again.
    expect(waived.salary).toBeNull();
    // Worked out again (as when the exit inputs get a new revision): the notice stays waived, the LC-06/07 lines come in.
    await scoped((tx) => tx.fnfSettlement.update({ where: { id }, data: { inputRevision: 0 } }));
    await fnf.fromInputs(org.A.id, waived.exitCaseId);
    const again = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    expect(again.items.some((i: { componentCode: string }) => i.componentCode === 'notice_recovery')).toBe(false);
    const extra = again.items.filter((i: { componentCode: string }) => i.componentCode === 'fnf_recovery');
    expect(extra.map((i: { label: string }) => i.label).sort()).toEqual([expect.stringMatching(/^Casual leave: 2\.00 days taken beyond the balance at ₹[\d.]+ a day\.$/), expect.stringMatching(/^Training bond: Food safety lead auditor \(left within 12 months/)]);
    const bond = extra.find((i: { label: string }) => i.label.startsWith('Training bond'));
    expect(bond.held).toBe('HR confirms or waives the training bond recovery.');
    expect(Number(bond.amount)).toBeCloseTo((36500 * 305) / 365, -2);
    expect(waived.totals).toMatchObject({ earnings: rupee(paise(earned)), net: null });
    await api('payAdmin', 'post', `/payroll/fnf/${id}/waive-notice`).send({ reason: 'Leaving to care for a parent' }).expect(409);
  });

  it('death in service: the bank file pays each payee by share; exit exemptions come off the taxed pay', async () => {
    const id = await exitCase(ids.emp3, 'death', today);
    const f = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    const payees = (a: string, b: string) => [
      { kind: 'nominee', name: 'Lakshmi', relation: 'Spouse', sharePercent: a, accountNumber: '123456789012', ifsc: 'HDFC0001234' },
      { kind: 'nominee', name: 'Arjun', relation: 'Son', sharePercent: b, accountNumber: '998877665544', ifsc: 'SBIN0000456' },
    ];
    // Bank accounts of payees need a fresh second sign-in step.
    await api('payAdmin', 'post', `/payroll/fnf/${id}/payees`)
      .send({ version: f.version, reason: 'Nominees from Form F', payees: payees('60', '40') })
      .expect(403);
    await stepUp('payAdmin');
    expect(
      (
        await api('payAdmin', 'post', `/payroll/fnf/${id}/payees`)
          .send({ version: f.version, reason: 'Nominees from Form F', payees: payees('60', '30') })
          .expect(400)
      ).body.message,
    ).toMatch(/100%/);
    const withPayees = (
      await api('payAdmin', 'post', `/payroll/fnf/${id}/payees`)
        .send({ version: f.version, reason: 'Nominees from Form F', payees: payees('60', '40') })
        .expect(200)
    ).body;
    await api('payAdmin', 'patch', `/payroll/fnf/${id}`)
      .send({ version: f.version, reason: 'Gratuity on death', add: [{ componentCode: 'gratuity', amount: '50000', label: 'Gratuity on death (any length of service).' }] })
      .expect(409);
    await api('payAdmin', 'patch', `/payroll/fnf/${id}`)
      .send({ version: withPayees.version, reason: 'Gratuity on death', add: [{ componentCode: 'gratuity', amount: '50000', label: 'Gratuity on death (any length of service).' }] })
      .expect(200);
    expect(withPayees.payees[0]).toMatchObject({ name: 'Lakshmi', accountLast4: '9012' });
    const stored = await scoped((tx) => tx.fnfSettlement.findFirstOrThrow({ where: { id } }));
    expect(JSON.stringify(stored.payees)).not.toContain('123456789012');
    const slips = await approveRun(f.runId);
    expect(slips[0].held).toBe(false);
    const exempt = (await linesOf(slips[0].id)).body.lines.find((l: { code: string }) => l.code === 'gratuity_exempt');
    expect(exempt).toMatchObject({ amount: '50000.00', explanation: expect.stringMatching(/exempt from income tax/) });
    const done = (await api('payAdmin', 'get', `/payroll/fnf/${id}`).expect(200)).body;
    expect(Number(done.net)).toBeGreaterThan(0);
    expect(done.taxNote).toMatch(/verify/);
    expect(done.payees.map((p: { amount: string }) => p.amount)).toEqual([(Number(done.net) * 0.6).toFixed(2), (Number(done.net) * 0.4).toFixed(2)]);
    const bank = (await api('payAdmin', 'post', `/payroll/runs/${f.runId}/bank-files`).send({ debitAccount: '0050200012345678' }).expect(201)).body;
    expect(bank).toMatchObject({ rows: 2, total: done.net, excluded: [] });
  });
  // PAY-01 "Due this month" (round 2): the statutory hubs of the month before and this month, in the person's scope.
  it('Payroll home dues: statutory.filing.view only, own entities only, read only; refused without the key', async () => {
    const [y, m] = month.split('-').map(Number);
    const before = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
    const mine = (await api('payAdmin', 'get', `/statutory/home-dues?month=${month}`).expect(200)).body as { entityId: string; month: string; cards: Record<string, unknown>[]; tds: { amount: string } }[];
    const ours = mine.filter((d) => d.entityId === ids.entity);
    expect(ours.map((d) => d.month).sort()).toEqual([before, month]);
    const pf = ours.find((d) => d.month === month)!.cards.find((c) => c.statute === 'IN.PF')!;
    expect(Number(pf.amount)).toBeGreaterThan(0);
    // Internal ids never leave: the home links to the hub.
    expect(pf).not.toHaveProperty('filingId');
    expect(pf).not.toHaveProperty('verifyDueDate');
    // One legal entity by the top bar; an unknown or another company's entity is empty, never someone else's data.
    expect((await api('payAdmin', 'get', `/statutory/home-dues?month=${month}&legalEntityId=${ids.entity}`).expect(200)).body).toHaveLength(2);
    expect((await api('payAdmin', 'get', `/statutory/home-dues?month=${month}&legalEntityId=${randomUUID()}`).expect(200)).body).toEqual([]);
    const other = (await api('payAdminB', 'get', `/statutory/home-dues?month=${month}`).expect(200)).body as { entityId: string }[];
    expect(other.some((d) => d.entityId === ids.entity)).toBe(false);
    // Negative: no key, a bad month.
    await api('emp1', 'get', `/statutory/home-dues?month=${month}`).expect(403);
    await api('payAdmin', 'get', '/statutory/home-dues?month=2026-13').expect(400);
  });
});
