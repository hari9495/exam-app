import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import type Redis from 'ioredis';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { LOGIN_PROTECTION_REDIS } from '../src/auth/login-protection.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { addDays } from '../src/lifecycle/journey-rules';
import { LastDayService } from '../src/lifecycle/last-day.service';
import { ExitExtrasService } from '../src/lifecycle/exit-extras.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';
import { markSteppedUp } from './fixtures/step-up';

// Lifecycle batch 6e end to end against the real database (forced RLS, the app role): rehire on the same record with
// the policy and a per-rehire override (Priya), a campus batch whose new day moves every member, the buddy (never the
// manager; the day-30 check-in goes to them), death in service (nominations 60 / 40 become the payees in the hand-off;
// without a nomination nothing settles until legal heirs with a certificate are recorded; the family's login and
// letter), the absconding timeline (Anil's day 3 / 7 / 14 / 21; stopped on return), contract-end reminders at 30 and
// 7 days with auto-exit only by policy, the retirement exit opening months ahead, retrenchment at a 350-worker
// establishment blocked until the government's permission, VRS, the in-app letter editor and the bulk letter wizard.
process.env.LETTER_PDF_CONVERTER = 'dev-fake';
process.env.SD_SCANNER = 'dev-fake'; // uploaded and generated files must pass the (fake) virus check before they open

describe('Lifecycle batch 6e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let lastDay: LastDayService;
  let extras: ExitExtrasService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'hr' | 'hr2' | 'mgr' | 'buddy' | 'lata' | 'plantHr' | 'entHr';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const emp: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const email = { send: jest.fn(async (_m: { to: string; subject: string }) => ({ success: true })) };
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const codeFor = async (to: string) => {
    for (let i = 0; i < 60; i++) {
      const m = [...email.send.mock.calls].reverse().find(([x]) => x.to === to && /^\d{6}/.test(x.subject));
      if (m) return m[0].subject.slice(0, 6);
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`no code for ${to}`);
  };
  const decideAs = async (who: Who, decision: 'approve' | 'reject' = 'approve', expect = 200) => {
    const task = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { assigneeUserId: users[who], status: 'open' }, orderBy: { createdAt: 'desc' } }));
    return api(who, 'post', `/workflow/approvals/tasks/${task.id}/decide`).send({ decision }).expect(expect);
  };
  const place = () => ({ legalEntityId: ids.entity, locationId: ids.blr, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm });
  const hire = async (given: string, code: string, opts: { userId?: string; joinedOn?: string; entity?: string; location?: string; manager?: string | null } = {}) =>
    (await api('adminA', 'post', '/people/employees').send({ legalEntityId: opts.entity ?? ids.entity, status: 'confirmed', reason: 'Joined', givenName: given, familyName: run, employeeCode: code, joinedOn: opts.joinedOn ?? '2026-04-06', ...(opts.userId ? { userId: opts.userId, workEmail: (await inA((tx) => tx.user.findFirstOrThrow({ where: { id: opts.userId } }))).email } : {}), assignment: { locationId: opts.location ?? ids.blr, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: opts.manager === undefined ? emp.mgr ?? null : opts.manager } }).expect(201)).body.id as string;
  const dob = (employeeId: string, on: string) => inA((tx) => tx.employeePersonalDetails.upsert({ where: { organizationId_employeeId: { organizationId: org.A.id, employeeId } }, update: { dateOfBirth: new Date(`${on}T00:00:00Z`) }, create: { organizationId: org.A.id, employeeId, dateOfBirth: new Date(`${on}T00:00:00Z`) } }));
  const yearsAgo = (y: number, plusDays = 0) => addDays(`${Number(today.slice(0, 4)) - y}${today.slice(4)}`, plusDays);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue(email).overrideProvider(BlobStorageService).useValue(createFakeBlobStorage()).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    lastDay = moduleRef.get(LastDayService);
    extras = moduleRef.get(ExitExtrasService);
    const redis = moduleRef.get<Redis>(LOGIN_PROTECTION_REDIS);
    const ipKeys = await redis.keys('auth:otp:ip:*');
    if (ipKeys.length) await redis.del(...ipKeys);

    planId = (await prisma.plan.create({ data: { name: `life6e-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Life6E Org ${k}`, slug: `life6e-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const tpl = (key: string) => [...ROLE_TEMPLATES.find((t) => t.key === key)!.permissions];
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hr', 'A', 'panel', [...tpl('hr_admin'), 'employee.change.manage']],
      ['hr2', 'A', 'panel', tpl('hr_admin')],
      ['mgr', 'A', 'panel', []],
      ['buddy', 'A', 'panel', []],
      ['lata', 'A', 'panel', []],
      ['plantHr', 'A', 'panel', null],
      ['entHr', 'A', 'panel', null],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const permissionProfileId = keys ? (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@life6e-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@life6e-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Special Foods Pvt Ltd', shortName: `SF${run.slice(0, 4).toUpperCase()}`, isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      ids.plant = (await tx.legalEntity.create({ data: { ...o, name: 'Special Plant Pvt Ltd', shortName: `SP${run.slice(0, 4).toUpperCase()}` } })).id;
      ids.hosur = (await tx.location.create({ data: { ...o, legalEntityId: ids.plant, name: 'Hosur', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Production', code: 'PROD', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    emp.mgr = await hire('Divya', 'SF-001', { userId: users.mgr, manager: null });
    emp.buddy = await hire('Bala', 'SF-002', { userId: users.buddy });
    await api('adminA', 'post', '/lifecycle/journey-templates/from-starter').send({ starterKey: 'onboarding_standard' }).expect(201);
    await api('adminA', 'post', '/lifecycle/journey-templates/from-starter').send({ starterKey: 'offboarding_standard' }).expect(201);
    for (const letterType of ['letter_of_intent', 'condolence', 'absconding_notice', 'relieving', 'experience', 'employment_certificate', 'appointment']) {
      const t = (await api('adminA', 'post', '/letters/templates/starter').send({ letterType }).expect(201)).body;
      await api('adminA', 'get', `/letters/templates/${t.id}/preview`).expect(200);
      await api('adminA', 'post', `/letters/templates/${t.id}/activate`).expect(200);
    }
    await markSteppedUp(tenantPrisma, token.adminA);
    for (const le of [ids.entity, ids.plant]) await api('adminA', 'post', '/letters/signatories').field('legalEntityId', le).field('userId', users.hr).field('title', 'Head of HR').expect(201);
  }, 300_000);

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

  it('YX-ORG-19: rehire (Priya): the same record and code, no probation after a short break, one option overridden with a reason', async () => {
    emp.priya = await hire('Priya', 'SF-010');
    const old = await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.priya } }));
    // PPL-28: an appointment letter is "one per person" for each employment. Instant and not e-signed here, to keep it short.
    await inA((tx) => tx.letterTemplate.updateMany({ where: { letterType: 'appointment' }, data: { requiresApproval: false, personSigns: false } }));
    const priyaPerson = (await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: emp.priya } }))).personId;
    const appoint = () => api('hr', 'post', '/letters/issue').send({ letterType: 'appointment', personId: priyaPerson });
    const first = (await appoint().expect(201)).body;
    expect(first).toMatchObject({ status: 'issued' });
    expect((await appoint().expect(409)).body.message).toBe(`Already issued: ${first.referenceNo}. Use Issue a correction to replace it.`);
    // She left (absconding is recorded at once with a past day; rehire is off until HR says otherwise).
    const k = (await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.priya, exitType: 'absconding', lwd: addDays(today, -10), reasonText: 'Stopped coming' }).expect(201)).body;
    await lastDay.sweepCase(org.A.id, k.id, new Date());
    await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'rehire.probation', value: 'skip_if_break_lt_6m' } }));
    const personId = (await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: emp.priya } }))).personId;
    const j = (await api('hr', 'post', '/lifecycle/joiners').send({ givenName: 'Priya', familyName: run, personId, joiningOn: today, ...place(), managerEmployeeId: emp.mgr }).expect(201)).body;
    const r = (await api('hr', 'get', `/lifecycle/joiners/${j.id}/rehire`).expect(200)).body;
    expect(r.previous).toMatchObject({ employeeCode: 'SF-010', rehireEligible: false });
    expect(r.options.find((o: { key: string }) => o.key === 'probation')).toMatchObject({ policy: 'skip_if_break_lt_6m', value: 'skip_if_break_lt_6m' });
    await api('hr', 'put', `/lifecycle/joiners/${j.id}/rehire`).send({ overrides: { gratuity: { value: 'add_prior' } }, version: r.version }).expect(400);
    const after = (await api('hr', 'put', `/lifecycle/joiners/${j.id}/rehire`).send({ overrides: { gratuity: { value: 'add_prior', reason: 'Gratuity was not paid out' } }, version: r.version }).expect(200)).body;
    expect(after.options.find((o: { key: string }) => o.key === 'gratuity')).toMatchObject({ value: 'add_prior', overridden: true });
    const pb = await inA((tx) => tx.preboarding.findFirstOrThrow({ where: { id: j.id } }));
    const joined = (await api('hr', 'post', `/lifecycle/joiners/${j.id}/join`).send({ identityAttested: true, status: 'probation', version: pb.version }).expect(200)).body;
    expect(joined).toMatchObject({ employeeId: emp.priya, employeeCode: 'SF-010' });
    const fresh = await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.priya, exitedOn: null } }));
    expect(fresh.rehireOf).toBe(old.id);
    // The new job gets its own appointment letter without a correction; a second one for it is still refused.
    const second = (await appoint().expect(201)).body;
    expect(second).toMatchObject({ status: 'issued' });
    expect((await inA((tx) => tx.letterIssue.findFirstOrThrow({ where: { id: second.id } }))).employmentId).toBe(fresh.id);
    expect((await inA((tx) => tx.letterIssue.findFirstOrThrow({ where: { id: first.id } }))).status).toBe('issued');
    expect((await appoint().expect(409)).body.message).toBe(`Already issued: ${second.referenceNo}. Use Issue a correction to replace it.`);
    const st = await inA((tx) => tx.employmentStatusPeriod.findFirstOrThrow({ where: { employmentId: fresh.id, supersededAt: null } }));
    expect(st.status).toBe('confirmed');
    expect(await inA((tx) => tx.probation.count({ where: { employmentId: fresh.id } }))).toBe(0);
    expect(((await inA((tx) => tx.preboarding.findFirstOrThrow({ where: { id: j.id } }))).rehireOptions as Record<string, { value: string; reason: string }>).gratuity).toMatchObject({ value: 'add_prior', reason: 'Gratuity was not paid out' });
  });

  it('YX-LC-24 / YX-LC-33: campus batch: a new batch day moves every member and their checklists; letters of intent; the buddy is never the manager', async () => {
    const add = async (n: string) => (await api('hr', 'post', '/lifecycle/joiners').send({ givenName: n, familyName: run, email: `${n.toLowerCase()}-${run}@mail.test`, joiningOn: addDays(today, 40), ...place(), managerEmployeeId: emp.mgr }).expect(201)).body as { id: string; journeyId: string };
    const a = await add('Asha');
    const b = await add('Bhanu');
    const batch = (await api('hr', 'post', '/lifecycle/batches').send({ name: `Campus ${run}`, legalEntityId: ids.entity, joiningOn: addDays(today, 30), touchpoints: [{ title: 'Welcome call', on: addDays(today, 10) }] }).expect(201)).body;
    expect((await api('hr', 'post', `/lifecycle/batches/${batch.id}/members`).send({ preboardingIds: [a.id, b.id] }).expect(200)).body.added).toBe(2);
    const list = (await api('hr', 'get', '/lifecycle/batches').expect(200)).body.rows.find((x: { id: string }) => x.id === batch.id);
    expect(list.members.map((m: { joiningOn: string }) => m.joiningOn)).toEqual([addDays(today, 30), addDays(today, 30)]);
    await api('hr', 'put', `/lifecycle/batches/${batch.id}`).send({ name: `Campus ${run}`, legalEntityId: ids.entity, joiningOn: addDays(today, 45), version: list.version }).expect(400);
    const moved = (await api('hr', 'put', `/lifecycle/batches/${batch.id}`).send({ name: `Campus ${run}`, legalEntityId: ids.entity, joiningOn: addDays(today, 45), reason: 'Exams postponed', version: list.version }).expect(200)).body;
    expect(moved).toMatchObject({ moved: 2, emailed: 0 });
    const dateMail = () => email.send.mock.calls.filter(([m]) => /your joining day is now/.test(m.subject) && m.to.endsWith(`-${run}@mail.test`));
    expect(dateMail()).toHaveLength(0);
    for (const x of [a, b]) {
      expect((await inA((tx) => tx.preboarding.findFirstOrThrow({ where: { id: x.id } }))).joiningOn.toISOString().slice(0, 10)).toBe(addDays(today, 45));
      expect((await inA((tx) => tx.journey.findFirstOrThrow({ where: { id: x.journeyId } }))).anchorOn.toISOString().slice(0, 10)).toBe(addDays(today, 45));
    }
    const loi = (await api('hr', 'post', `/lifecycle/batches/${batch.id}/loi`).expect(200)).body;
    expect(loi).toMatchObject({ issued: 2, failed: [] });
    // PPL-14 "Offers issued": no appointment letter yet; the issued letters of intent are counted per batch.
    const after = (await api('hr', 'get', '/lifecycle/batches').expect(200)).body.rows.find((x: { id: string }) => x.id === batch.id);
    const intents = await inA((tx) => tx.letterIssue.count({ where: { personId: { in: after.members.map((m: { personId: string }) => m.personId) }, letterType: 'letter_of_intent', status: 'issued' } }));
    expect(after).toMatchObject({ offersIssued: 0, lettersOfIntent: intents });
    // Change date (PPL-14): the open checklist tasks a new day moves, counted per batch.
    const open = await inA((tx) => tx.journeyTask.count({ where: { journeyId: { in: [a.journeyId, b.journeyId] }, status: { in: ['waiting', 'open'] } } }));
    expect(open).toBeGreaterThan(0);
    expect(after.openTasks).toBe(open);
    // A member who came from an accepted offer in Hiring counts as offered, not as "still on letter of intent".
    await inA((tx) => tx.preboarding.update({ where: { id: a.id }, data: { offerId: randomUUID() } }));
    const offered = (await api('hr', 'get', '/lifecycle/batches').expect(200)).body.rows.find((x: { id: string }) => x.id === batch.id);
    expect(offered).toMatchObject({ offersIssued: 1, lettersOfIntent: 1 });
    // "Email the members their new date" ticked: each waiting member with a personal email hears the new day.
    const mail = (await api('hr', 'put', `/lifecycle/batches/${batch.id}`).send({ name: `Campus ${run}`, legalEntityId: ids.entity, joiningOn: addDays(today, 50), reason: 'Hostel not ready', notify: true, version: offered.version }).expect(200)).body;
    expect(mail).toMatchObject({ moved: 2, emailed: 2 });
    expect(dateMail().map(([m]) => m.to).sort()).toEqual([`asha-${run}@mail.test`, `bhanu-${run}@mail.test`]);
    expect(dateMail()[0][0].subject).toMatch(/your joining day is now \d{1,2} [A-Z][a-z]{2} \d{4}$/);
    await api('hr', 'put', `/lifecycle/batches/${batch.id}`).send({ name: `Campus ${run}`, legalEntityId: ids.entity, joiningOn: addDays(today, 50), notify: 'yes', version: offered.version + 1 }).expect(400);
    // The buddy: not the manager; the day-30 check-in then goes to the buddy.
    const pa = await inA((tx) => tx.preboarding.findFirstOrThrow({ where: { id: a.id } }));
    await api('hr', 'put', `/lifecycle/joiners/${a.id}/buddy`).send({ employeeId: emp.mgr, version: pa.version }).expect(400);
    await api('hr', 'put', `/lifecycle/joiners/${a.id}/buddy`).send({ employeeId: emp.buddy, version: pa.version }).expect(200);
    const checkin = await inA((tx) => tx.journeyTask.findFirstOrThrow({ where: { journeyId: a.journeyId, key: 'buddy_checkin' } }));
    expect(checkin).toMatchObject({ assigneeUserId: users.buddy, dueOn: new Date(`${addDays(today, 80)}T00:00:00Z`) }); // day 30 after the batch day (moved to today + 50)
    const mine = (await api('buddy', 'get', '/lifecycle/my-tasks').expect(200)).body.tasks.find((t: { id: string }) => t.id === checkin.id);
    // PPL-47: each task names whose checklist it is, so HR can upload or issue the letter from My checklist tasks.
    expect(mine).toMatchObject({ personId: expect.any(String), subject: { type: expect.any(String), id: expect.any(String) } });
  });

  it('N6 batches by scope: a plant (location) HR sees only batches with her joiners, read-only; an entity HR manages her entity only', async () => {
    // HR Executive for the Hosur location (in Special Plant), and HR Executive for the Special Foods entity.
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const role = await tx.permissionProfile.create({ data: { ...o, name: `hr-exec-${run}`, permissionsJson: JSON.stringify([...ROLE_TEMPLATES.find((t) => t.key === 'hr_executive')!.permissions]) } });
      const g = { ...o, permissionProfileId: role.id, validFrom: new Date('2026-01-01T00:00:00Z'), status: 'active', grantedBy: users.adminA };
      await tx.roleGrant.create({ data: { ...g, userId: users.plantHr, scopeType: 'location', locationId: ids.hosur, reason: 'Plant HR' } });
      await tx.roleGrant.create({ data: { ...g, userId: users.entHr, scopeType: 'legal_entity', legalEntityId: ids.entity, reason: 'Entity HR' } });
    });
    for (const who of ['plantHr', 'entHr'] as const) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `${who}@life6e-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    const joiner = async (n: string, at: object) => (await api('hr', 'post', '/lifecycle/joiners').send({ givenName: n, familyName: run, joiningOn: addDays(today, 40), departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: emp.mgr, ...at }).expect(201)).body.id as string;
    const batch = async (name: string, legalEntityId: string, members: string[]) => {
      const b = (await api('hr', 'post', '/lifecycle/batches').send({ name: `${name} ${run}`, legalEntityId, joiningOn: addDays(today, 30) }).expect(201)).body;
      if (members.length) await api('hr', 'post', `/lifecycle/batches/${b.id}/members`).send({ preboardingIds: members }).expect(200);
      return b.id as string;
    };
    const foods = await batch('Foods campus', ids.entity, [await joiner('Chitra', place())]);
    const plant = await batch('Plant campus', ids.plant, [await joiner('Dinesh', { legalEntityId: ids.plant, locationId: ids.hosur })]);
    const plantEmpty = await batch('Plant empty', ids.plant, []);
    const list = async (who: Who) => (await api(who, 'get', '/lifecycle/batches').expect(200)).body as { rows: { id: string; canManage: boolean; members: unknown[] }[]; createIn: string[] };
    // Plant HR: the plant batch (one of its members is at Hosur) read-only; never another entity's batch or an empty one.
    const p = await list('plantHr');
    expect(p.rows.map((r) => r.id).filter((x) => [foods, plant, plantEmpty].includes(x))).toEqual([plant]);
    expect(p.rows.find((r) => r.id === plant)).toMatchObject({ canManage: false, members: [expect.anything()] });
    expect(p.createIn).toEqual([]);
    const refused = 'You cannot manage joiners of that legal entity.';
    expect((await api('plantHr', 'post', '/lifecycle/batches').send({ name: `Plant new ${run}`, legalEntityId: ids.plant, joiningOn: addDays(today, 30) }).expect(403)).body.message).toBe(refused);
    const pv = (await list('hr')).rows.find((r) => r.id === plant) as unknown as { version: number };
    expect((await api('plantHr', 'put', `/lifecycle/batches/${plant}`).send({ name: `Plant campus ${run}`, legalEntityId: ids.plant, joiningOn: addDays(today, 31), reason: 'Exams', version: pv.version }).expect(403)).body.message).toBe(refused);
    expect((await api('plantHr', 'post', `/lifecycle/batches/${plant}/loi`).expect(403)).body.message).toBe(refused);
    // Entity HR: her entity's batch, managed; the plant entity's batches neither listed nor changeable (not even by naming her entity).
    const e = await list('entHr');
    expect(e.rows.map((r) => r.id).filter((x) => [foods, plant, plantEmpty].includes(x))).toEqual([foods]);
    expect(e.rows.find((r) => r.id === foods)).toMatchObject({ canManage: true });
    expect(e.createIn).toEqual([ids.entity]);
    const fv = (await list('hr')).rows.find((r) => r.id === foods) as unknown as { version: number };
    await api('entHr', 'put', `/lifecycle/batches/${foods}`).send({ name: `Foods campus 2027 ${run}`, legalEntityId: ids.entity, joiningOn: addDays(today, 30), version: fv.version }).expect(200);
    expect((await api('entHr', 'put', `/lifecycle/batches/${plant}`).send({ name: 'Taken', legalEntityId: ids.entity, joiningOn: addDays(today, 30), version: pv.version }).expect(403)).body.message).toBe(refused);
    expect((await api('entHr', 'post', '/lifecycle/batches').send({ name: `Plant new ${run}`, legalEntityId: ids.plant, joiningOn: addDays(today, 30) }).expect(403)).body.message).toBe(refused);
    // Company-wide HR: every batch, all manageable, creates in every entity.
    const h = await list('hr');
    expect(h.rows.filter((r) => [foods, plant, plantEmpty].includes(r.id)).every((r) => r.canManage)).toBe(true);
    expect(h.createIn.sort()).toEqual([ids.entity, ids.plant].sort());
  });

  it('death in service: nominations 60 / 40 become the payees in the hand-off; the family signs in and reads the letter', async () => {
    // Answer 3307: Suresh had a login; nothing may go to it after his death.
    const sureshUser = (await inA((tx) => tx.user.create({ data: { organizationId: org.A.id, email: `suresh@life6e-${run}.test`, name: `Suresh ${run}`, passwordHash: 'x', role: 'panel' } }))).id;
    emp.suresh = await hire('Suresh', 'SF-020', { userId: sureshUser });
    await inA((tx) => tx.employeeNomination.createMany({ data: [['Meera', 'Wife', '60'], ['Arjun', 'Son', '40']].map(([name, relation, share]) => ({ organizationId: org.A.id, employeeId: emp.suresh, scheme: 'gratuity', name, relation, sharePercent: share, source: 'hr' })) }));
    const k = (await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.suresh, exitType: 'death', lwd: addDays(today, -1), reasonText: 'Passed away' }).expect(201)).body;
    expect(k.interview).toBeNull();
    expect(k.clearance.map((i: { title: string }) => i.title)).toEqual(expect.arrayContaining([expect.stringMatching(/Form 5 IF/), expect.stringMatching(/Form 10D/), expect.stringMatching(/Form 20/)]));
    const p = (await api('hr', 'get', `/lifecycle/exits/${k.id}/payees`).expect(200)).body;
    expect(p).toMatchObject({ total: '100.00', complete: true });
    // The family's email for the nominee login.
    await api('hr', 'put', `/lifecycle/exits/${k.id}/payees`).send({ payees: [{ kind: 'nominee', name: 'Meera', relation: 'Wife', sharePercent: '60', email: `meera-${run}@mail.test` }, { kind: 'nominee', name: 'Arjun', relation: 'Son', sharePercent: '30' }] }).expect(400);
    await api('hr', 'put', `/lifecycle/exits/${k.id}/payees`).send({ payees: [{ kind: 'nominee', name: 'Meera', relation: 'Wife', sharePercent: '60', email: `meera-${run}@mail.test` }, { kind: 'nominee', name: 'Arjun', relation: 'Son', sharePercent: '40' }] }).expect(200);
    const h = (await api('hr', 'get', `/lifecycle/exits/${k.id}/handoff`).expect(200)).body;
    expect(h.current.payees).toEqual([expect.objectContaining({ name: 'Meera', sharePercent: '60.00' }), expect.objectContaining({ name: 'Arjun', sharePercent: '40.00' })]);
    await lastDay.sweepCase(org.A.id, k.id, new Date());
    const steps = Object.fromEntries(((await api('hr', 'get', `/lifecycle/exits/${k.id}/steps`).expect(200)).body as { handler: string; status: string }[]).map((s) => [s.handler, s.status]));
    expect(steps['letters.condolence']).toBe('done');
    expect(steps['letters.relieving']).toBeUndefined();
    const mail = `meera-${run}@mail.test`;
    // Answer 3307: the letter's notice goes to the family contact (HR) and to the first payee, never to the deceased.
    const sent = email.send.mock.calls.map(([m]) => m);
    expect(sent.some((m) => m.to === `suresh@life6e-${run}.test`)).toBe(false);
    expect(sent.filter((m) => m.to === mail)).toEqual([expect.objectContaining({ subject: `Life6E Org A: a letter for you` })]);
    expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: sureshUser } }))).toBe(0);
    const contact = (await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { id: k.id } }))).familyContactUserId!;
    expect(await inA((tx) => tx.userNotification.findMany({ where: { recipientUserId: contact, type: 'letter.ready', entityId: k.id }, select: { linkPath: true } }))).toEqual([{ linkPath: `/yx/people/exits/${k.id}` }]);
    // The shared notification path drops the deceased's login whoever sends; others in the same notice still get it.
    await app.get(NotificationsService).notifySystem({ organizationId: org.A.id, isSuperAdmin: false }, [sureshUser, users.hr2], 'exit.case.update', { entityType: 'exit_case', entityId: k.id, contextText: 'Check', linkPath: '/yx/people/exits' }, null);
    expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: sureshUser } }))).toBe(0);
    expect(await inA((tx) => tx.userNotification.count({ where: { recipientUserId: users.hr2, entityId: k.id, contextText: 'Check' } }))).toBe(1);
    email.send.mockClear();
    await request(server()).post(`/api/v1/portal/alumni/${org.A.slug}/code`).send({ email: mail }).expect(200);
    const t = (await request(server()).post(`/api/v1/portal/alumni/${org.A.slug}/verify`).send({ email: mail, code: await codeFor(mail) }).expect(200)).body.token;
    const me = (await request(server()).get(`/api/v1/portal/alumni/${org.A.slug}/me`).set('X-Alumni-Portal', t).expect(200)).body;
    expect(me).toMatchObject({ nominee: 'Meera' });
    expect(me.letters.map((l: { title: string }) => l.title.split(':')[0])).toContain('Letter to the family (death in service)');
  });

  it('death without a nomination: nothing settles until legal heirs with a succession certificate make 100 %', async () => {
    emp.deepak = await hire('Deepak', 'SF-021');
    const k = (await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.deepak, exitType: 'death', lwd: addDays(today, -1), reasonText: 'Passed away' }).expect(201)).body;
    await lastDay.sweepCase(org.A.id, k.id, new Date());
    expect((await api('hr', 'post', `/lifecycle/exits/${k.id}/settled-outside`).send({ settledOn: today, reason: 'Paid' }).expect(409)).body.code).toBe('PAYEES_NEEDED');
    const personId = (await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: emp.deepak } }))).personId;
    await api('hr', 'put', `/lifecycle/exits/${k.id}/payees`).send({ payees: [{ kind: 'legal_heir', name: 'Kamala', relation: 'Mother', sharePercent: '100' }] }).expect(400);
    const doc = (await api('hr', 'post', `/documents/people/${personId}/succession_certificate`).attach('file', Buffer.from('%PDF-1.4\n%%EOF'), { filename: 'heir.pdf', contentType: 'application/pdf' }).expect(201)).body;
    await api('hr', 'put', `/lifecycle/exits/${k.id}/payees`).send({ payees: [{ kind: 'legal_heir', name: 'Kamala', relation: 'Mother', sharePercent: '100', documentId: doc.id }] }).expect(200);
    await api('hr', 'post', `/lifecycle/exits/${k.id}/settled-outside`).send({ settledOn: today, reason: 'Paid to the legal heir' }).expect(200);
  });

  it('PPL-23: the flow’s facts; the family contact is someone who may run the case; payees get their login by email', async () => {
    emp.ravi = await hire('Ravi', 'SF-022');
    const k = (await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.ravi, exitType: 'death', lwd: addDays(today, -1), reasonText: 'Passed away' }).expect(201)).body;
    const d = (await api('hr', 'get', `/lifecycle/exits/${k.id}/death`).expect(200)).body;
    expect(d).toMatchObject({ contactUserId: expect.any(String), certificate: null });
    expect(d.claimItemIds).toHaveLength(5);
    expect(d.contacts.map((c: { value: string }) => c.value)).toEqual(expect.arrayContaining([users.hr, users.hr2]));
    expect(d.contacts.map((c: { value: string }) => c.value)).not.toContain(users.mgr);
    await api('mgr', 'get', `/lifecycle/exits/${k.id}/death`).expect(403);
    await api('adminB', 'get', `/lifecycle/exits/${k.id}/death`).expect(404);
    await api('hr', 'put', `/lifecycle/exits/${k.id}/death/contact`).send({ userId: users.mgr }).expect(400);
    await api('hr', 'put', `/lifecycle/exits/${k.id}/death/contact`).send({ userId: 'not-a-user' }).expect(400);
    await api('hr', 'put', `/lifecycle/exits/${k.id}/death/contact`).send({ userId: users.hr2 }).expect(200);
    expect((await api('hr', 'get', `/lifecycle/exits/${k.id}/death`).expect(200)).body.contactUserId).toBe(users.hr2);
    await api('hr', 'post', `/lifecycle/exits/${k.id}/payees/access`).expect(400);
    const mail = `uma-${run}@mail.test`;
    await api('hr', 'put', `/lifecycle/exits/${k.id}/payees`).send({ payees: [{ kind: 'nominee', name: 'Uma', relation: 'Wife', sharePercent: '100', email: mail }] }).expect(200);
    email.send.mockClear();
    expect((await api('hr', 'post', `/lifecycle/exits/${k.id}/payees/access`).expect(200)).body).toEqual({ sent: 1 });
    expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: mail, html: expect.stringContaining(`/yx/alumni/${org.A.slug}`) }));
  });

  it("absconding (Anil): day 3 / 7 / 14 / 21 steps, deemed abandonment with LWD = last day present; a timeline stops on return", async () => {
    emp.anil = await hire('Anil', 'SF-030');
    const lastPresent = addDays(today, -22);
    const t = (await api('hr', 'post', '/lifecycle/absconding').send({ employeeId: emp.anil, lastPresentOn: lastPresent }).expect(201)).body;
    let row = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t.id);
    expect(row.steps.map((s: { dueOn: string }) => s.dueOn)).toEqual([addDays(lastPresent, 3), addDays(lastPresent, 7), addDays(lastPresent, 14), addDays(lastPresent, 21)]);
    await extras.runTimeline(org.A.id, t.id, today);
    row = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t.id);
    expect(row.status).toBe('abandoned');
    expect(row.steps.every((s: { doneAt: string | null }) => s.doneAt)).toBe(true);
    // The header (PPL-24 design): role and place, first day absent (no attendance: the next day), policy, salary hold.
    expect(row).toMatchObject({ designation: 'Operator', location: 'Bengaluru', firstAbsentOn: addDays(lastPresent, 1), policy: 'Starter template v1', salaryHeldSince: addDays(lastPresent, 3), salaryReleased: false });
    const k = (await api('hr', 'get', `/lifecycle/exits/${row.exitCaseId}`).expect(200)).body;
    // The last day is in the past, so the last-day sweep may already have moved the case on to exited.
    expect(k).toMatchObject({ exitType: 'absconding', lastDay: lastPresent });
    expect(['accepted', 'exited']).toContain(k.status);
    expect(k.hr.rehireEligible).toBe(false);
    const anilPerson = (await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: emp.anil } }))).personId;
    expect(await inA((tx) => tx.letterIssue.count({ where: { letterType: 'absconding_notice', personId: anilPerson, status: 'issued' } }))).toBe(2);
    await api('hr', 'put', `/lifecycle/absconding/${t.id}/steps/notice_1/dispatch`).send({ ref: 'RP123456789IN', version: row.version }).expect(200);
    // A second timeline stops on return: nothing more happens.
    emp.ajay = await hire('Ajay', 'SF-031');
    const t2 = (await api('hr', 'post', '/lifecycle/absconding').send({ employeeId: emp.ajay, lastPresentOn: addDays(today, -4) }).expect(201)).body;
    await extras.runTimeline(org.A.id, t2.id, today);
    // Attendance names the first day absent; the entity's own days make the policy company-edited.
    await inA(async (tx) => {
      await tx.attendanceDay.create({ data: { organizationId: org.A.id, employeeId: emp.ajay, workOn: new Date(`${addDays(today, -2)}T00:00:00Z`), mode: 'punch', status: 'absent' } });
      await tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'legal_entity', scopeId: ids.entity, key: 'absconding.days', value: '3,7,14,21' } });
    });
    let r2 = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t2.id);
    expect(r2.steps.map((s: { doneAt: string | null }) => Boolean(s.doneAt))).toEqual([true, false, false, false]);
    expect(r2).toMatchObject({ firstAbsentOn: addDays(today, -2), policy: 'Starter template v1 (company-edited)', salaryHeldSince: addDays(today, -1) });
    // Day 3 places a real payroll hold; stopping on return releases it (founder 25 Oct 2026).
    const hold = () => inA(async (tx) => { await tx.$executeRaw`SELECT set_config('app.pay_entities', ${`{${ids.entity}}`}, true)`; return tx.payrollWithhold.findFirst({ where: { employeeId: emp.ajay, reasonCode: 'absconding' } }); });
    expect(await hold()).toMatchObject({ trigger: 'exit', releasedAt: null });
    await api('hr', 'post', `/lifecycle/absconding/${t2.id}/stop`).send({ reason: 'Came back, was in hospital', version: r2.version }).expect(200);
    expect((await hold())?.releasedAt).toBeTruthy();
    await extras.runTimeline(org.A.id, t2.id, addDays(today, 30));
    r2 = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t2.id);
    expect(r2).toMatchObject({ status: 'stopped', exitCaseId: null, salaryHeldSince: null, salaryReleased: true });
    // Resumed (still absent): the hold comes back.
    await api('hr', 'post', `/lifecycle/absconding/${t2.id}/resume`).send({ version: r2.version }).expect((r) => expect([200, 201]).toContain(r.status));
    expect(await inA(async (tx) => { await tx.$executeRaw`SELECT set_config('app.pay_entities', ${`{${ids.entity}}`}, true)`; return tx.payrollWithhold.count({ where: { employeeId: emp.ajay, reasonCode: 'absconding', releasedAt: null } }); })).toBe(1);
  });

  it('absconding negatives (PPL-24 start and dispatch proof): wrong role, other company, bad dates, repeats, stale version', async () => {
    emp.aru = await hire('Aru', 'SF-032');
    // Start: only lifecycle.exit.manage; a last day present today or later, or a bad date, is refused.
    await api('mgr', 'post', '/lifecycle/absconding').send({ employeeId: emp.aru, lastPresentOn: addDays(today, -5) }).expect(403);
    const notBefore = await api('hr', 'post', '/lifecycle/absconding').send({ employeeId: emp.aru, lastPresentOn: today }).expect(400);
    expect(notBefore.body.message).toBe('The last day present must be before today.');
    await api('hr', 'post', '/lifecycle/absconding').send({ employeeId: emp.aru, lastPresentOn: '05-10-2026' }).expect(400);
    // Another company cannot start one for this person.
    await api('adminB', 'post', '/lifecycle/absconding').send({ employeeId: emp.aru, lastPresentOn: addDays(today, -5) }).expect((r) => expect([403, 404]).toContain(r.status));
    const t = (await api('hr', 'post', '/lifecycle/absconding').send({ employeeId: emp.aru, lastPresentOn: addDays(today, -8) }).expect(201)).body;
    // A repeat start is a conflict.
    await api('hr', 'post', '/lifecycle/absconding').send({ employeeId: emp.aru, lastPresentOn: addDays(today, -8) }).expect(409);
    let row = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t.id);
    // Dispatch proof: not before the notice has gone out.
    await api('hr', 'put', `/lifecycle/absconding/${t.id}/steps/notice_1/dispatch`).send({ ref: 'RK 4471 2291 IN', version: row.version }).expect(400);
    await extras.runTimeline(org.A.id, t.id, today);
    row = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t.id);
    const put = (who: 'hr' | 'mgr' | 'adminB', body: object, key = 'notice_1') => api(who, 'put', `/lifecycle/absconding/${t.id}/steps/${key}/dispatch`).send(body);
    await put('mgr', { ref: 'RK 4471 2291 IN', version: row.version }).expect(403);
    await put('adminB', { ref: 'RK 4471 2291 IN', version: row.version }).expect(404);
    await put('hr', { ref: 'RK', version: row.version }).expect(400);
    await put('hr', { ref: 'RK 4471 2291 IN', version: row.version }, 'hold').expect(400);
    await put('hr', { ref: 'RK 4471 2291 IN', version: row.version - 1 }).expect(409);
    await put('hr', { ref: 'RK 4471 2291 IN', version: row.version }).expect(200);
    row = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t.id);
    expect(row.steps.find((x: { key: string }) => x.key === 'notice_1').dispatchRef).toBe('RK 4471 2291 IN');
    // The same proof again with the old version: someone else saved first.
    await put('hr', { ref: 'RK 4471 2291 IN', version: row.version - 1 }).expect(409);
    // PPL-22: once deemed abandoned, the F&F is recovery-only: held until Aru claims it, no wage deadline, never overdue.
    await extras.runTimeline(org.A.id, t.id, addDays(today, 30));
    row = (await api('hr', 'get', '/lifecycle/absconding').expect(200)).body.rows.find((r: { id: string }) => r.id === t.id);
    expect(row.status).toBe('abandoned');
    const settlement = await inA(async (tx) => {
      const e = await tx.employment.findFirstOrThrow({ where: { employeeId: emp.aru } });
      await tx.$executeRaw`SELECT set_config('app.pay_entities', ${`{${e.legalEntityId}}`}, true)`;
      const made = await tx.fnfSettlement.findFirst({ where: { exitCaseId: row.exitCaseId } });
      if (made) return tx.fnfSettlement.update({ where: { id: made.id }, data: { deadline: new Date(`${addDays(today, -6)}T00:00:00Z`), status: 'open' } });
      return tx.fnfSettlement.create({ data: { organizationId: org.A.id, legalEntityId: e.legalEntityId, employeeId: emp.aru, employmentId: e.id, exitCaseId: row.exitCaseId, exitType: 'absconding', inputRevision: 1, lwd: new Date(`${addDays(today, -8)}T00:00:00Z`), deadline: new Date(`${addDays(today, -6)}T00:00:00Z`), status: 'open' } });
    });
    // Payroll's read (payroll.fnf.manage): hr2 gets the key for this check.
    await inA(async (tx) => {
      const u = await tx.user.findFirstOrThrow({ where: { id: users.hr2 } });
      const prof = await tx.permissionProfile.findFirstOrThrow({ where: { id: u.permissionProfileId! } });
      await tx.permissionProfile.update({ where: { id: prof.id }, data: { permissionsJson: JSON.stringify([...JSON.parse(prof.permissionsJson), 'payroll.fnf.manage']) } });
    });
    await markSteppedUp(tenantPrisma, token.hr2);
    const view = (await api('hr2', 'get', `/payroll/fnf/${settlement.id}`).expect(200)).body;
    expect(view).toMatchObject({ exitType: 'absconding', heldForClaim: true, overdue: false });
    await api('mgr', 'get', `/payroll/fnf/${settlement.id}`).expect(403);
    // Company B never reads company A's settlement (its admin has no F&F key: 403; with one it would be 404).
    await api('adminB', 'get', `/payroll/fnf/${settlement.id}`).expect((r) => expect([403, 404]).toContain(r.status));
  });

  it('contract end: reminders at 30 and 7 days, an exit only when the policy says so; retirement opens months ahead', async () => {
    emp.kavi = await hire('Kavi', 'SF-040');
    const end = addDays(today, 30);
    await api('hr', 'put', `/lifecycle/contracts/${emp.kavi}`).send({ action: 'set', contractEndOn: end, reason: 'Fixed-term project' }).expect(200);
    await extras.policySweepOrg(org.A.id, today);
    const e1 = await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.kavi } }));
    expect(e1.contractReminded).toEqual([30]);
    await extras.policySweepOrg(org.A.id, addDays(today, 23));
    expect((await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.kavi } }))).contractReminded).toEqual([30, 7]);
    expect(await inA((tx) => tx.exitCase.count({ where: { employeeId: emp.kavi } }))).toBe(0);
    await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'contract_end.action', value: 'auto_exit' } }));
    await extras.policySweepOrg(org.A.id, addDays(today, 23));
    const k = await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { employeeId: emp.kavi } }));
    expect(k).toMatchObject({ exitType: 'end_of_contract', status: 'accepted' });
    expect(k.approvedLwd?.toISOString().slice(0, 10)).toBe(end);
    // Retirement: 58 at the end of the month two months from now; the exit opens 6 months ahead.
    emp.ravi = await hire('Ravi', 'SF-041');
    await dob(emp.ravi, yearsAgo(58, 60));
    await extras.policySweepOrg(org.A.id, today);
    const r = await inA((tx) => tx.exitCase.findFirstOrThrow({ where: { employeeId: emp.ravi } }));
    expect(r.exitType).toBe('retirement');
    expect(r.approvedLwd!.toISOString().slice(0, 10)).toMatch(new RegExp(`^${yearsAgo(0, 60).slice(0, 7)}`));
    // Answer 3307: the notice is on the exit case (it carried the company id before); the contract one on the employment.
    const on = (where: object) => inA((tx) => tx.userNotification.count({ where: { type: 'exit.case.update', ...where } }));
    for (let i = 0; i < 50 && !(await on({ entityId: r.id })); i++) await new Promise((ok) => setTimeout(ok, 100));
    expect(await on({ entityType: 'exit_case', entityId: r.id, contextText: { startsWith: 'A retirement exit opened' } })).toBeGreaterThan(0);
    expect(await on({ entityType: 'employment', entityId: e1.id, contextText: { startsWith: 'A fixed-term contract ends' } })).toBeGreaterThan(0);
    expect(await on({ entityId: org.A.id })).toBe(0);
  });

  it('YX-LC-32: retrenchment at a 350-worker establishment waits for the government permission; VRS', async () => {
    // 349 more workers on the plant's rolls (only the count matters here).
    await inA((tx) => tx.$executeRaw`
      WITH p AS (INSERT INTO persons (organization_id, given_name, family_name) SELECT ${org.A.id}::uuid, 'Worker', 'W' || g FROM generate_series(1, 349) g RETURNING id),
           e AS (INSERT INTO employees (organization_id, person_id, given_name) SELECT ${org.A.id}::uuid, p.id, 'Worker' FROM p RETURNING id)
      INSERT INTO employments (organization_id, employee_id, legal_entity_id, employee_code, code_scope_key, joined_on)
      SELECT ${org.A.id}::uuid, e.id, ${ids.plant}::uuid, 'W' || row_number() OVER (), ${ids.plant}::uuid, '2020-01-01' FROM e`);
    emp.mohan = await hire('Mohan', 'SP-001', { entity: ids.plant, location: ids.hosur, joinedOn: '2026-04-06' });
    const perm = (await api('hr', 'post', '/lifecycle/ir-permissions').send({ legalEntityId: ids.plant, kind: 'retrenchment', workersAffected: 1, reasons: 'Line closed', appliedOn: today, authority: 'Labour Department, Tamil Nadu' }).expect(201)).body;
    await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.mohan, exitType: 'retrenchment', lwd: addDays(today, 30), reasonText: 'Line closed' }).expect(400);
    const k = (await api('hr', 'post', '/lifecycle/exits').send({ employeeId: emp.mohan, exitType: 'retrenchment', lwd: addDays(today, 30), reasonText: 'Line closed', selectionBasis: 'Last come, first go in the operator category', noticeMode: 'pay_in_lieu', irPermissionId: perm.id }).expect(201)).body;
    expect(k.status).toBe('submitted');
    const refused = await decideAs('hr2', 'approve', 409);
    expect(refused.body.code).toBe('IR_PERMISSION_NEEDED');
    const p = (await api('hr', 'get', '/lifecycle/ir-permissions').expect(200)).body;
    expect(p.workers[ids.plant]).toBe(350);
    // Founder 2 Nov 2026: an optional government order number with a grant, validated and audited; never with a refusal
    // or a deemed grant; the wrong role and another company cannot decide.
    const decide = (who: 'hr' | 'mgr' | 'adminB', body: Record<string, unknown>) => api(who, 'post', `/lifecycle/ir-permissions/${perm.id}/decide`).send({ status: 'granted', decidedOn: today, version: 1, ...body });
    await decide('hr', { orderNumber: '<script>' }).expect(400);
    await decide('hr', { orderNumber: 'X'.repeat(61) }).expect(400);
    await decide('hr', { orderNumber: '   ' }).expect(400);
    expect((await decide('hr', { status: 'deemed', orderNumber: 'L-1/2026' }).expect(400)).body.message).toMatch(/granted permission only/);
    await decide('mgr', { orderNumber: 'L-42011/12/2026-IR(M)' }).expect(403);
    await decide('adminB', { orderNumber: 'L-42011/12/2026-IR(M)' }).expect(404);
    await decide('hr', { orderNumber: ' L-42011/12/2026-IR(M) ' }).expect(200);
    await decide('hr', { orderNumber: 'L-2' }).expect(409); // decided already
    expect((await api('hr', 'get', '/lifecycle/ir-permissions').expect(200)).body.requests.find((r: { id: string }) => r.id === perm.id)).toMatchObject({ status: 'granted', orderNumber: 'L-42011/12/2026-IR(M)' });
    const logged = await inA((tx) => tx.auditLog.findFirstOrThrow({ where: { action: 'ir.permission.granted', entityId: perm.id } }));
    expect(JSON.parse(logged.metadataJson ?? '{}')).toMatchObject({ orderNumber: 'L-42011/12/2026-IR(M)', decidedOn: today });
    await decideAs('hr2');
    expect((await api('hr', 'get', `/lifecycle/exits/${k.id}`).expect(200)).body.status).toBe('accepted');
    // VRS: open to 40+; Lata (45) applies and HR accepts.
    emp.lata = await hire('Lata', 'SF-050', { userId: users.lata });
    await dob(emp.lata, yearsAgo(45));
    await api('hr', 'post', '/lifecycle/vrs-schemes').send({ name: `VRS ${run}`, opensOn: today, closesOn: addDays(today, 30), minAge: 40, minServiceYears: 0 }).expect(201);
    // PPL-40: a second scheme for 50+ is listed as not eligible with her age and years; no estimate without pay on record.
    await api('hr', 'post', '/lifecycle/vrs-schemes').send({ name: `VRS 50 ${run}`, opensOn: today, closesOn: addDays(today, 30), minAge: 50, minServiceYears: 0 }).expect(201);
    await api('mgr', 'post', '/lifecycle/vrs-schemes').send({ name: `VRS x ${run}`, opensOn: today, closesOn: addDays(today, 30), minAge: 50, minServiceYears: 0 }).expect(403);
    const listed = (await api('lata', 'get', '/lifecycle/me/vrs').expect(200)).body.schemes as { id: string; name: string; eligible: boolean }[];
    expect(listed.find((x) => x.name === `VRS 50 ${run}`)).toMatchObject({ eligible: false, minAge: 50, age: 45, serviceYears: 0, estimate: null });
    const mine = listed.filter((x) => x.name === `VRS ${run}`);
    expect(mine[0]).toMatchObject({ eligible: true, age: 45, estimate: null });
    // Not eligible: applying is refused with the rule.
    const refusedVrs = await api('lata', 'post', '/lifecycle/me/vrs').send({ schemeId: listed.find((x) => x.name === `VRS 50 ${run}`)!.id, requestedLwd: addDays(today, 60) }).expect(400);
    expect(refusedVrs.body.message).toMatch(/aged 50 or more/);
    // Someone else's employee cannot apply for her.
    await api('adminB', 'post', '/lifecycle/me/vrs').send({ schemeId: mine[0].id, requestedLwd: addDays(today, 60) }).expect((r) => expect([403, 404]).toContain(r.status));
    await api('lata', 'post', '/lifecycle/me/vrs').send({ schemeId: mine[0].id, requestedLwd: addDays(today, 60) }).expect(201);
    const task = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { status: 'open', assigneeUserId: { in: [users.hr, users.hr2] } }, orderBy: { createdAt: 'desc' } }));
    await api(task.assigneeUserId === users.hr ? 'hr' : 'hr2', 'post', `/workflow/approvals/tasks/${task.id}/decide`).send({ decision: 'approve' }).expect(200);
    expect((await api('lata', 'get', '/lifecycle/me/resignation').expect(200)).body.current).toMatchObject({ exitType: 'vrs', status: 'accepted', lastDay: addDays(today, 60) });
  });

  it('the letter editor saves Word without a new library; the bulk wizard issues to many', async () => {
    const compose = (letterType: string, paragraphs: object[]) => api('adminA', 'post', '/letters/templates/compose').send({ letterType, name: 'Notice', requiresApproval: false, personSigns: false, paragraphs });
    const paragraphs = [
      { kind: 'heading', runs: [{ text: '{{legal_entity}}' }] },
      { kind: 'normal', runs: [{ text: 'Dear ' }, { text: '{{employee_name}}', bold: true }, { text: ',' }] },
      { kind: 'bullet', level: 0, runs: [{ text: 'Read the ', italic: true }, { text: 'policies', link: 'https://kaveri.example/policies' }] },
      { kind: 'numbered', level: 1, runs: [{ text: 'Thank you.', underline: true, strike: true, color: '#2F5496', highlight: '#00FFFF', size: 14 }] },
      { kind: 'quote', runs: [{ text: 'Quoted' }] },
    ];
    const t = (await compose('notice_board', paragraphs).expect(201)).body;
    expect(t).toMatchObject({ source: 'editor', status: 'draft', fields: expect.arrayContaining(['legal_entity', 'employee_name']) });
    const back = (await api('adminA', 'get', `/letters/templates/${t.id}/paragraphs`).expect(200)).body;
    expect(back.paragraphs).toEqual(paragraphs);
    await compose('bad_one', [{ runs: [{ text: 'Dear {{emp_nme}}' }] }]).expect(400);
    // An emptied editor still sends one blank paragraph (founder test 27 Oct 2026): refused, no new version.
    expect((await compose('notice_board', [{ kind: 'normal', runs: [] }, { kind: 'normal', runs: [{ text: '  ' }] }]).expect(400)).body.message).toMatch(/empty/);
    for (const [run, why] of [[{ color: '#123456' }, /Text colour/], [{ size: 72 }, /Font size/], [{ link: 'http://kaveri.example' }, /https/], [{ font: 'Comic Sans' }, /font should not exist/]] as const) {
      expect(JSON.stringify((await compose('bad_one', [{ runs: [{ text: 'x', ...run }] }]).expect(400)).body.message)).toMatch(why);
    }
    const people = await inA((tx) => tx.employee.findMany({ where: { id: { in: [emp.buddy, emp.kavi] } }, select: { personId: true } }));
    const cert = (await api('hr', 'get', '/letters/templates').expect(200)).body.templates.find((x: { letterType: string; status: string }) => x.letterType === 'employment_certificate' && x.status === 'active');
    const bulk = (await api('hr', 'post', '/letters/bulk').send({ templateId: cert.id, source: 'people', personIds: people.map((x) => x.personId), confirm: 'ISSUE 2 LETTERS' }).expect(200)).body;
    expect(bulk).toMatchObject({ issued: 2, failed: [] });
  });

  it('two companies apart', async () => {
    expect((await api('adminB', 'get', '/lifecycle/batches').expect(200)).body.rows).toHaveLength(0);
    expect((await api('adminB', 'get', '/lifecycle/absconding').expect(200)).body.rows).toHaveLength(0);
    expect((await api('adminB', 'get', '/lifecycle/ir-permissions').expect(200)).body.requests).toHaveLength(0);
    expect(await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.exitPayee.count())).toBe(0);
  });
});
