import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { addDays } from '../src/lifecycle/journey-rules';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';
import { lwdOnWorkingDay } from '../src/lifecycle/exit-rules';
import { LastDayService } from '../src/lifecycle/last-day.service';
import { OffboardingService } from '../src/lifecycle/offboarding.service';

// Exit follow-ups from the Zoho People hands-on (answers 3308 and 3323 (2)), end to end against the real database
// (forced RLS, the app role). Each rule is a company setting with a default; positive and negative cases per item.

describe('Exit: Zoho follow-ups (3308, 3323 (2))', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'hr' | 'hr2' | 'mgr' | 'it' | 'ravi' | 'sita' | 'arun' | 'meena' | 'kiran' | 'fin' | 'agent' | 'deskAgent' | 'otherAgent';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const emp = {} as Record<string, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const email = { send: jest.fn(async () => ({ success: true })) };
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const decide = async (who: Who, decision: 'approve' | 'reject' = 'approve') => {
    const task = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { assigneeUserId: users[who], status: 'open' }, orderBy: { createdAt: 'desc' } }));
    await api(who, 'post', `/workflow/approvals/tasks/${task.id}/decide`).send({ decision }).expect(200);
  };
  const statusToday = (employeeId: string) =>
    inA(async (tx) => {
      const e = await tx.employment.findFirstOrThrow({ where: { employeeId } });
      return (await tx.employmentStatusPeriod.findFirstOrThrow({ where: { employmentId: e.id, supersededAt: null, validFrom: { lte: new Date(`${today}T00:00:00Z`) }, OR: [{ validTo: null }, { validTo: { gte: new Date(`${today}T00:00:00Z`) } }] } })).status;
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue(email).overrideProvider(BlobStorageService).useValue(createFakeBlobStorage()).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);

    planId = (await prisma.plan.create({ data: { name: `exitz-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `ExitZ Org ${k}`, slug: `exitz-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const tpl = (key: string) => [...ROLE_TEMPLATES.find((t) => t.key === key)!.permissions];
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hr', 'A', 'panel', [...tpl('hr_admin'), 'asset.manage']],
      ['hr2', 'A', 'panel', tpl('hr_admin')],
      ['it', 'A', 'panel', tpl('it_admin_coordinator')],
      ['mgr', 'A', 'panel', []],
      ['ravi', 'A', 'panel', []],
      ['sita', 'A', 'panel', []],
      ['arun', 'A', 'panel', []],
      ['meena', 'A', 'panel', []],
      ['kiran', 'A', 'panel', []],
      // IT assets part 1 (answer 2711): Finance sees money on assets; an IT desk agent with asset.view only does not.
      ['fin', 'A', 'panel', tpl('finance')],
      ['agent', 'A', 'panel', ['asset.view']],
      // IT assets part 2 (answer 2722): Helpdesk agents who also see assets, each on their own IT desk.
      ['deskAgent', 'A', 'panel', [...tpl('desk_agent'), 'asset.view']],
      ['otherAgent', 'A', 'panel', [...tpl('desk_agent'), 'asset.view']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys ? (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@exitz-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@exitz-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Exit Foods Pvt Ltd', shortName: `EX${run.slice(0, 4).toUpperCase()}`, isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Production', code: 'PROD', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      // The notice policy is dated (YX-LC-04): 45 days today, 2 months from tomorrow.
      await tx.setting.create({ data: { ...o, scopeType: 'tenant', scopeId: org.A.id, key: 'exit.notice.confirmed', value: '30d', validFrom: new Date('2026-01-01T00:00:00Z') } });
      // The company calendar has a holiday on the standard last day of a resignation given today (30 days on).
      const cal = await tx.holidayCalendar.create({ data: { ...o, name: 'Company 2026-27' } });
      await tx.holiday.create({ data: { ...o, calendarId: cal.id, holidayOn: new Date(`${addDays(today, 30)}T00:00:00Z`), name: 'Founders day' } });
    });
    const hire = async (who: Who | 'none', given: string, code: string, status: 'confirmed' | 'probation', joinedOn: string, manager: string | null) =>
      (await api('adminA', 'post', '/people/employees').send({ legalEntityId: ids.entity, status, reason: 'Joined', givenName: given, familyName: run, employeeCode: code, joinedOn, userId: who === 'none' ? undefined : users[who], workEmail: who === 'none' ? `${code.toLowerCase()}@exitz-${run}.test` : `${who}@exitz-${run}.test`, assignment: { locationId: ids.blr, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).then((r) => { if (r.status !== 201) throw new Error(`hire ${code}: ${JSON.stringify(r.body)}`); return r; })).body.id as string;
    emp.mgr = await hire('mgr', 'Divya', 'EX-001', 'confirmed', '2026-04-06', null);
    emp.ravi = await hire('ravi', 'Ravi', 'EX-002', 'confirmed', '2026-04-06', emp.mgr);
    emp.sita = await hire('sita', 'Sita', 'EX-003', 'confirmed', '2026-04-06', emp.mgr);
    emp.arun = await hire('arun', 'Arun', 'EX-004', 'probation', addDays(today, -60), emp.mgr);
    emp.meena = await hire('meena', 'Meena', 'EX-005', 'confirmed', '2026-04-06', emp.mgr);
    emp.kiran = await hire('kiran', 'Kiran', 'EX-006', 'confirmed', '2026-04-06', emp.mgr);
    await api('adminA', 'post', '/lifecycle/journey-templates/from-starter').send({ starterKey: 'offboarding_standard' }).expect(201);
  }, 240_000);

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

  const setting = (key: string, value: string) => api('adminA', 'put', '/org/settings').send({ key, scopeType: 'tenant', value }).expect(200);
  const mails = (to: Who) => email.send.mock.calls.map((c) => JSON.stringify(c)).filter((c) => c.includes(`${to}@exitz-${run}.test`));

  it('3323 (2): a last working day on a holiday moves to the previous working day by default; keep and next as set', async () => {
    const std = addDays(today, 30);
    const lwd = async () => (await api('ravi', 'get', '/lifecycle/me/resignation').expect(200)).body.notice.standardLwd as string;
    const hol = new Set([std]);
    const before = await lwd();
    expect(before).toBe(lwdOnWorkingDay(std, 'previous', hol));
    expect(before < std).toBe(true);
    await setting('exit.lwd.non_working', 'next');
    expect(await lwd()).toBe(lwdOnWorkingDay(std, 'next', hol));
    expect((await lwd()) > std).toBe(true);
    // Negative: "keep" leaves the date on the holiday; a value outside the list is refused.
    await setting('exit.lwd.non_working', 'keep');
    expect(await lwd()).toBe(std);
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.lwd.non_working', scopeType: 'tenant', value: 'sunday' }).expect(400);
    await setting('exit.lwd.non_working', 'previous');
  });

  it('3308 (2): company exit reasons, each voluntary or involuntary; a resignation takes one of them and keeps its mark', async () => {
    const mine = async (who: Who) => (await api(who, 'get', '/lifecycle/me/resignation').expect(200)).body;
    expect((await mine('sita')).reasons).toHaveLength(10);
    // Negative: a reason without its mark, or a duplicate, is refused.
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.reasons', scopeType: 'tenant', value: 'Own business' }).expect(400);
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.reasons', scopeType: 'tenant', value: 'Own business:voluntary,own business:voluntary' }).expect(400);
    await setting('exit.reasons', 'Own business:voluntary,Moving abroad:voluntary,Misconduct:involuntary');
    expect((await mine('sita')).reasons).toEqual(['Own business', 'Moving abroad', 'Misconduct']);
    // Negative: a reason the company does not list (a retired default included).
    await api('sita', 'post', '/lifecycle/me/resignation').send({ reasonCode: 'Higher studies', reasonText: 'Off to study.' }).expect(400);
    await api('sita', 'post', '/lifecycle/me/resignation').send({ reasonCode: 'better_opportunity', reasonText: 'A new role.' }).expect(400);
    const r = (await api('sita', 'post', '/lifecycle/me/resignation').send({ reasonCode: 'own BUSINESS', reasonText: 'Starting a bakery.' }).expect(201)).body;
    ids.sitaCase = r.id;
    expect(r.current).toMatchObject({ reasonCode: 'Own business' });
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.exitCase.findUniqueOrThrow({ where: { id: r.id } }))).toMatchObject({ reasonCode: 'Own business', reasonKind: 'voluntary' });
    // The company's list stays even after the reason is renamed: the case keeps what it was given.
    await setting('exit.reasons', 'Own venture:voluntary,Misconduct:involuntary');
    expect((await mine('sita')).current).toMatchObject({ reasonCode: 'Own business' });
  });

  it('3308 (8): the exits list keeps withdrawn and not-accepted cases, filtered by status, exit type and year', async () => {
    const list = async (q = '') => (await api('hr', 'get', `/lifecycle/exits${q}`).expect(200)).body.rows as { id: string; status: string }[];
    expect((await list()).map((r) => r.id)).toContain(ids.sitaCase);
    await api('sita', 'post', '/lifecycle/me/resignation/withdraw').send({ reason: 'Staying on after all.' }).expect(200);
    // As before by default: open and left cases only.
    expect((await list()).map((r) => r.id)).not.toContain(ids.sitaCase);
    expect((await list('?status=withdrawn')).map((r) => [r.id, r.status])).toEqual([[ids.sitaCase, 'withdrawn']]);
    expect((await list('?status=all')).map((r) => r.id)).toContain(ids.sitaCase);
    expect((await list('?status=open')).map((r) => r.id)).not.toContain(ids.sitaCase);
    const year = Number(today.slice(0, 4));
    // The last day is a month or so away, so this year or next.
    const yearOf = (await list(`?status=withdrawn&exitType=resignation&year=${year}`)).length ? year : year + 1;
    expect((await list(`?status=withdrawn&exitType=resignation&year=${yearOf}`)).map((r) => r.id)).toEqual([ids.sitaCase]);
    expect(await list(`?status=withdrawn&year=${yearOf - 5}`)).toEqual([]);
    expect(await list('?status=withdrawn&exitType=termination')).toEqual([]);
    // Negative: unknown status, exit type or year are refused; someone without exit access sees none of it.
    await api('hr', 'get', '/lifecycle/exits?status=gone').expect(400);
    await api('hr', 'get', '/lifecycle/exits?exitType=holiday').expect(400);
    await api('hr', 'get', '/lifecycle/exits?year=nineteen').expect(400);
    expect(((await api('ravi', 'get', '/lifecycle/exits?status=all').expect(200)).body.rows as unknown[]).length).toBe(0);
  });

  it('3308 (7): "clearance complete" goes to the leaver, manager and HR; on the last day the leaver hears the staff login closes (alumni sign-in); off sends neither', async () => {
    const lastDay = app.get(LastDayService);
    const resign = async (who: Who) => (await api(who, 'post', '/lifecycle/me/resignation').send({ reasonCode: 'Own venture', reasonText: 'Moving on.' }).expect(201)).body.id as string;
    const meena = await resign('meena');
    email.send.mockClear();
    await lastDay.runStepsOf(org.A.id, meena, ['cleared', 'at_lwd']);
    expect(mails('meena').some((m) => m.includes('Your exit clearance is complete'))).toBe(true);
    expect(mails('mgr').some((m) => m.includes('Clearance complete for Meena'))).toBe(true);
    expect(mails('hr').some((m) => m.includes('Clearance complete for Meena'))).toBe(true);
    expect(mails('meena').some((m) => m.includes('Your staff login closes after your last day') && m.includes(`/yx/alumni/${org.A.slug}`))).toBe(true);
    // Once only: a second run sends nothing more.
    email.send.mockClear();
    await lastDay.runStepsOf(org.A.id, meena, ['cleared', 'at_lwd']);
    expect(mails('meena')).toEqual([]);
    // Negative: notices off.
    await setting('exit.notices', 'off');
    const kiran = await resign('kiran');
    email.send.mockClear();
    await lastDay.runStepsOf(org.A.id, kiran, ['cleared', 'at_lwd']);
    expect([...mails('kiran'), ...mails('mgr')].filter((m) => m.includes('Clearance complete') || m.includes('clearance is complete') || m.includes('staff login closes'))).toEqual([]);
    const handlers = ((await api('hr', 'get', `/lifecycle/exits/${kiran}/steps`).expect(200)).body as { handler: string }[]).map((x) => x.handler);
    expect(handlers.filter((h) => h.startsWith('notice.'))).toEqual([]);
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.notices', scopeType: 'tenant', value: 'sometimes' }).expect(400);
    await setting('exit.notices', 'on');
  });

  it('3308 (4): the company clearance list (owner team, due days); overdue items remind their owner once a week; HR reopens a signed-off item with an audited reason', async () => {
    // Negative: a team or due day outside the rules is refused.
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.clearance.items', scopeType: 'tenant', value: 'Laptop back:Security:0' }).expect(400);
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.clearance.items', scopeType: 'tenant', value: 'Laptop back:IT:soon' }).expect(400);
    await api('adminA', 'put', '/org/settings').send({ key: 'exit.clearance.items', scopeType: 'tenant', value: 'Laptop back:IT:400' }).expect(400);
    await setting('exit.clearance.items', 'Laptop and charger back:IT:-2,Work handed over:Manager:0,Advance settled:Finance:5');
    const caseId = (await api('ravi', 'post', '/lifecycle/me/resignation').send({ reasonCode: 'Own venture', reasonText: 'Starting up.' }).expect(201)).body.id as string;
    await decide('mgr');
    const hrTask = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { status: 'open', assigneeUserId: { in: [users.hr, users.hr2] } } }));
    await api(hrTask.assigneeUserId === users.hr ? 'hr' : 'hr2', 'post', `/workflow/approvals/tasks/${hrTask.id}/decide`).send({ decision: 'approve' }).expect(200);
    const k = (await api('hr', 'get', `/lifecycle/exits/${caseId}`).expect(200)).body;
    expect(k.status).toBe('accepted');
    const listed = (k.clearance as { title: string; department: string; dueDays: number | null; id: string; version: number; status: string }[]).filter((i) => i.department !== 'asset');
    expect(listed.map((i) => [i.title, i.department, i.dueDays])).toEqual([['Laptop and charger back', 'it', -2], ['Work handed over', 'manager_handover', 0], ['Advance settled', 'finance', 5]]);
    // Overdue: nothing yet; ten days after the last day the IT and manager items remind their owners, once.
    const sweeper = app.get(OffboardingService);
    const at = (iso: string) => new Date(`${iso}T06:00:00Z`);
    // The sweep covers every company; this case's items are read back to stay clear of other data in the database.
    const reminded = async () => (await inA((tx) => tx.clearanceItem.findMany({ where: { exitCaseId: caseId, dueDays: { not: null } }, orderBy: { createdAt: 'asc' } }))).map((i) => i.remindedOn?.toISOString().slice(0, 10) ?? null);
    await sweeper.overdueSweep(at(today));
    expect(await reminded()).toEqual([null, null, null]);
    email.send.mockClear();
    const later = addDays(k.lastDay, 10);
    await sweeper.overdueSweep(at(later));
    expect(await reminded()).toEqual([later, later, later]);
    expect(mails('mgr').filter((m) => m.includes('Clearance overdue for Ravi'))).toHaveLength(1);
    await sweeper.overdueSweep(at(later));
    await sweeper.overdueSweep(at(addDays(later, 3)));
    expect(await reminded()).toEqual([later, later, later]);
    expect(mails('mgr').filter((m) => m.includes('Clearance overdue for Ravi'))).toHaveLength(1);
    await sweeper.overdueSweep(at(addDays(later, 7)));
    expect(await reminded()).toEqual([addDays(later, 7), addDays(later, 7), addDays(later, 7)]);
    // Reopen: the manager signs the handover off; HR reopens it with a reason.
    const handover = listed.find((i) => i.department === 'manager_handover')!;
    await api('mgr', 'post', `/lifecycle/clearance/${handover.id}/sign-off`).send({ action: 'clear', note: 'All files moved', version: handover.version }).expect(200);
    // Negative: the manager cannot reopen (no key), HR needs a reason, an open item cannot be reopened, an old version is refused.
    await api('mgr', 'post', `/lifecycle/clearance/${handover.id}/reopen`).send({ reason: 'Files missing', version: handover.version + 1 }).expect(403);
    await api('hr', 'post', `/lifecycle/clearance/${handover.id}/reopen`).send({ reason: 'x', version: handover.version + 1 }).expect(400);
    await api('hr', 'post', `/lifecycle/clearance/${handover.id}/reopen`).send({ reason: 'Files missing', version: handover.version }).expect(409);
    const it = listed.find((i) => i.department === 'it')!;
    await api('hr', 'post', `/lifecycle/clearance/${it.id}/reopen`).send({ reason: 'Not signed off yet', version: it.version }).expect(409);
    await api('adminB', 'post', `/lifecycle/clearance/${handover.id}/reopen`).send({ reason: 'Files missing', version: handover.version + 1 }).expect(404);
    await api('hr', 'post', `/lifecycle/clearance/${handover.id}/reopen`).send({ reason: 'Files missing from the shared drive', version: handover.version + 1 }).expect(200);
    const again = ((await api('hr', 'get', `/lifecycle/exits/${caseId}`).expect(200)).body.clearance as { id: string; status: string; reopenReason: string | null; signedOffAt: string | null }[]).find((i) => i.id === handover.id)!;
    expect(again).toMatchObject({ status: 'open', reopenReason: 'Files missing from the shared drive', signedOffAt: null });
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'exit.clearance.reopened', entityId: caseId } }))).toBe(1);
    await setting('exit.clearance.items', 'Work and files handed over:Manager:0,Accounts closed; devices and data handed back:IT:0,Access card; keys and seat handed back:Admin:0,Advances; loans and expense claims settled:Finance:0,Documents and exit formalities done:HR:0');
    ids.raviCase = caseId;
  });

  it('3308 (3): HR publishes a company exit interview form as version 2; new exits get it with its intro and thank-you; earlier ones keep version 1; answers stay HR-only', async () => {
    const forms = async () => (await api('hr', 'get', '/lifecycle/exit-interview-forms').expect(200)).body;
    const start = await forms();
    expect(start.current.version).toBe(1);
    expect(start.versions.map((x: { version: number }) => x.version)).toEqual([1]);
    const form = { sections: [{ id: 'q', fields: [{ key: 'why', type: 'textarea', label: 'Why are you leaving?', required: true }, { key: 'again', type: 'choice', label: 'Would you come back?', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] }] }], rules: [] };
    const body = { form, intro: 'Tell us honestly. Only HR reads this.', thanks: 'Thank you for telling us.', basedOn: 1 };
    // Negative: no key, no questions, a form the engine refuses, a stale base version.
    await api('mgr', 'get', '/lifecycle/exit-interview-forms').expect(403);
    await api('mgr', 'post', '/lifecycle/exit-interview-forms').send(body).expect(403);
    await api('hr', 'post', '/lifecycle/exit-interview-forms').send({ ...body, form: { sections: [{ id: 'q', fields: [] }], rules: [] } }).expect(400);
    await api('hr', 'post', '/lifecycle/exit-interview-forms').send({ ...body, form: { sections: 'nope' } }).expect(400);
    await api('hr', 'post', '/lifecycle/exit-interview-forms').send({ ...body, intro: ' ' }).expect(400);
    await api('hr', 'post', '/lifecycle/exit-interview-forms').send({ ...body, basedOn: 4 }).expect(409);
    expect((await api('hr', 'post', '/lifecycle/exit-interview-forms').send(body).expect(201)).body).toEqual({ version: 2 });
    await api('hr', 'post', '/lifecycle/exit-interview-forms').send(body).expect(409);
    const after = await forms();
    expect(after.current).toMatchObject({ version: 2, intro: body.intro, thanks: body.thanks });
    expect(after.versions.map((x: { version: number; questions: number }) => [x.version, x.questions])).toEqual([[2, 2], [1, 5]]);
    // Kiran's resignation (waiting since the notices test) is accepted now: version 2.
    await decide('mgr');
    const hrTask = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { status: 'open', assigneeUserId: { in: [users.hr, users.hr2] } }, orderBy: { createdAt: 'desc' } }));
    await api(hrTask.assigneeUserId === users.hr ? 'hr' : 'hr2', 'post', `/workflow/approvals/tasks/${hrTask.id}/decide`).send({ decision: 'approve' }).expect(200);
    const mine = (await api('kiran', 'get', '/lifecycle/me/exit-interview').expect(200)).body;
    expect(mine).toMatchObject({ formVersion: 2, intro: body.intro, thanks: body.thanks, status: 'sent' });
    expect(mine.form.sections[0].fields.map((f: { key: string }) => f.key)).toEqual(['why', 'again']);
    // Ravi's interview was sent before: it stays on the starter form.
    expect((await api('ravi', 'get', '/lifecycle/me/exit-interview').expect(200)).body.formVersion).toBe(1);
    await api('kiran', 'put', '/lifecycle/me/exit-interview').send({ answers: { again: 'yes' } }).expect(400);
    await api('kiran', 'put', '/lifecycle/me/exit-interview').send({ answers: { why: 'Starting my own shop.', again: 'yes' } }).expect(200);
    const kCase = await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { employeeId: emp.kiran }, orderBy: { createdAt: 'desc' } }));
    const hrView = (await api('hr', 'get', `/lifecycle/exits/${kCase.id}/interview`).expect(200)).body;
    expect(hrView).toMatchObject({ formVersion: 2, answers: { why: 'Starting my own shop.', again: 'yes' } });
    await api('mgr', 'get', `/lifecycle/exits/${kCase.id}/interview`).expect(403);
    // Stored encrypted: the raw column never holds the words.
    const raw = await tenantPrisma.forTenant(SUPER, async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.lifecycle_confidential', 'on', true)`;
      return tx.exitInterviewAnswers.findMany({ where: { organizationId: org.A.id } });
    });
    expect(raw.every((r) => !r.answersEnc.includes('own shop'))).toBe(true);
  });

  it('3308 (6): HR records a resignation received by email with the letter (off by default); another HR person decides; the employee disputes it', async () => {
    const sita = await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: emp.sita } }));
    const doc = (await api('hr', 'post', `/documents/people/${sita.personId}/resignation_letter`).attach('file', Buffer.from('%PDF-1.4\n%%EOF'), { filename: 'resignation.pdf', contentType: 'application/pdf' }).expect(201)).body;
    const receivedOn = addDays(today, -3);
    const body = { employeeId: emp.sita, receivedVia: 'email', receivedOn, documentId: doc.id, reasonCode: 'Own venture', reasonText: 'Email of 13 Dec: leaving to start a bakery.' };
    // Off by default.
    expect((await api('hr', 'get', '/lifecycle/exits').expect(200)).body.record).toBeNull();
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send(body).expect(403);
    await setting('exit.resignation.hr_recorded', 'on');
    expect((await api('hr', 'get', '/lifecycle/exits').expect(200)).body.record.reasons).toContain('Own venture');
    // Negative: no key, a day ahead or too far back, a document that is not this person's letter, an unknown reason.
    await api('mgr', 'post', '/lifecycle/exits/recorded-resignation').send(body).expect(403);
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send({ ...body, receivedOn: addDays(today, 1) }).expect(400);
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send({ ...body, receivedOn: addDays(today, -61) }).expect(400);
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send({ ...body, documentId: randomUUID() }).expect(400);
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send({ ...body, reasonCode: 'Bored' }).expect(400);
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send({ ...body, receivedVia: 'fax' }).expect(400);
    // Another company: its own setting is off, so it is refused before any lookup (nothing about company A shows).
    await api('adminB', 'post', '/lifecycle/exits/recorded-resignation').send(body).expect(403);
    // Isolation: company B turns it on and asks for company A's employee and letter by id: 404, nothing of A's in reply.
    await api('adminB', 'put', '/org/settings').send({ key: 'exit.resignation.hr_recorded', scopeType: 'tenant', value: 'on' }).expect(200);
    const fromB = await api('adminB', 'post', '/lifecycle/exits/recorded-resignation').send(body).expect(404);
    expect(fromB.body.message).toBe('No such employee.');
    expect(JSON.stringify(fromB.body)).not.toMatch(new RegExp(`${emp.sita}|${doc.id}|Sita`));
    expect(await inA((tx) => tx.exitCase.count({ where: { employeeId: emp.sita, recordedBy: { not: null } } }))).toBe(0);
    await api('adminB', 'put', '/org/settings').send({ key: 'exit.resignation.hr_recorded', scopeType: 'tenant', value: 'off' }).expect(200);
    email.send.mockClear();
    const caseId = (await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send(body).expect(201)).body.id as string;
    const k = await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { id: caseId } }));
    expect(k).toMatchObject({ status: 'submitted', initiatedBy: 'employee', recordedBy: users.hr, receivedVia: 'email', letterDocumentId: doc.id, reasonCode: 'Own venture' });
    expect(k.submittedOn.toISOString().slice(0, 10)).toBe(receivedOn);
    expect(mails('sita').some((m) => m.includes('HR recorded your resignation'))).toBe(true);
    await api('hr', 'post', '/lifecycle/exits/recorded-resignation').send(body).expect(409);
    // The HR step goes to another HR person than the one who recorded it.
    await decide('mgr');
    const hrTask = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { status: 'open', assigneeUserId: { in: [users.hr, users.hr2] } }, orderBy: { createdAt: 'desc' } }));
    expect(hrTask.assigneeUserId).toBe(users.hr2);
    const mine = (await api('sita', 'get', '/lifecycle/me/resignation').expect(200)).body;
    expect(mine.current.recorded).toMatchObject({ via: 'email', receivedOn, disputedAt: null });
    // Dispute: only one's own recorded resignation, with a reason.
    await api('ravi', 'post', '/lifecycle/me/resignation/dispute').send({ reason: 'Not me' }).expect(404);
    await api('sita', 'post', '/lifecycle/me/resignation/dispute').send({ reason: 'x' }).expect(400);
    email.send.mockClear();
    expect((await api('sita', 'post', '/lifecycle/me/resignation/dispute').send({ reason: 'I never sent that email.' }).expect(200)).body).toEqual({ status: 'withdrawn' });
    const after = await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { id: caseId } }));
    expect(after).toMatchObject({ status: 'withdrawn', disputeReason: 'I never sent that email.' });
    expect(after.disputedAt).not.toBeNull();
    expect(mails('hr').some((m) => m.includes('disputes the recorded resignation'))).toBe(true);
    expect(await inA((tx) => tx.wfTask.count({ where: { id: hrTask.id, status: 'open' } }))).toBe(0);
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'exit.case.disputed', entityId: caseId } }))).toBe(1);
    await api('sita', 'post', '/lifecycle/me/resignation/dispute').send({ reason: 'Again' }).expect(404);
    await setting('exit.resignation.hr_recorded', 'off');
  });

  it('3308 (1): with exit.death.confirm on, a death waits for another HR person before it is accepted and the nominees become payees', async () => {
    await inA((tx) => tx.employeeNomination.createMany({ data: [{ organizationId: org.A.id, employeeId: emp.arun, scheme: 'gratuity', name: 'Lakshmi', relation: 'Mother', sharePercent: '100', source: 'hr' }] }));
    expect((await api('hr', 'get', '/lifecycle/exits').expect(200)).body.deathConfirm).toBe(false);
    await setting('exit.death.confirm', 'on');
    expect((await api('hr', 'get', '/lifecycle/exits').expect(200)).body.deathConfirm).toBe(true);
    const k = (await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.arun, exitType: 'death', lwd: addDays(today, -1), reasonText: 'Passed away in hospital.' }).expect(201)).body;
    expect(k.status).toBe('submitted');
    expect(await inA((tx) => tx.exitPayee.count({ where: { exitCaseId: k.id } }))).toBe(0);
    // Negative: the recorder has no task to confirm it; the manager neither.
    const wf = (await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { id: k.id } }))).wfRequestId!;
    expect(await inA((tx) => tx.wfTask.count({ where: { requestId: wf, status: 'open', assigneeUserId: { in: [users.hr, users.mgr] } } }))).toBe(0);
    expect(await inA((tx) => tx.wfTask.count({ where: { requestId: wf, status: 'open', assigneeUserId: users.hr2 } }))).toBe(1);
    await decide('hr2');
    const after = await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { id: k.id } }));
    expect(after.status).toBe('accepted');
    expect(await inA((tx) => tx.exitPayee.findMany({ where: { exitCaseId: k.id }, select: { name: true } }))).toEqual([{ name: 'Lakshmi' }]);
    await setting('exit.death.confirm', 'off');
  });
});
