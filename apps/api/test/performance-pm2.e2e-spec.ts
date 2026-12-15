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
import { PerformanceGoalsService } from '../src/performance/goals.service';

// Performance batch PM2 end to end against the real database (forced RLS, the app role): goal periods and company
// and team goals by goal managers; a person's goals sent to their manager together and approved there (D2); Arjun's
// key result aligned under Priya's goal, under the team goal (U70), with progress worked out from key results and
// rolled up (U71); a typed figure refused; a change to an approved goal only with a reason and the manager's yes;
// alignment in a circle refused; cascade to one's own team only; who sees whose goals; reminders; companies apart.

describe('Performance batch PM2', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'head' | 'priya' | 'arjun' | 'sita' | 'hr';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const emp = {} as Record<string, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1/performance${path}`).set('Authorization', `Bearer ${token[who]}`);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const shift = (iso: string, n: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  type Goal = { id: string; status: string; progress: number; version: number; parentGoalId: string | null; pendingChange: unknown; keyResults: { id: string; progress: number }[]; can: Record<string, boolean> };
  const goal = async (who: Who, id: string) => (await api(who, 'get', `/goals/${id}`).expect(200)).body as Goal;
  /** The approver's open P03 task on the goal's request, decided through the shared approvals route. */
  const decide = async (who: Who, goalId: string, decision: 'approve' | 'reject', reason?: string) => {
    const g = await inA((tx) => tx.goal.findFirstOrThrow({ where: { id: goalId } }));
    const task = await inA((tx) => tx.wfTask.findFirstOrThrow({ where: { requestId: g.wfRequestId!, status: 'open' } }));
    return (await request(server()).post(`/api/v1/workflow/approvals/tasks/${task.id}/decide`).set('Authorization', `Bearer ${token[who]}`).send({ decision, ...(reason ? { reason } : {}) })).status;
  };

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

    planId = (await prisma.plan.create({ data: { name: `pm2-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `PM2 Org ${k}`, slug: `pm2-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['head', 'A', 'panel', []],
      ['priya', 'A', 'panel', []],
      ['arjun', 'A', 'panel', []],
      ['sita', 'A', 'panel', []],
      ['hr', 'A', 'panel', ['perf.goal.view', 'perf.goal.manage']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const at = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
      const permissionProfileId = keys ? (await at((tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await at((tx) => tx.user.create({ data: { organizationId: o, email: `${who}@pm2-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@pm2-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const x = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...x, name: 'Kaveri Foods Pvt Ltd', shortName: `KF${run.slice(0, 4).toUpperCase()}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...x, legalEntityId: ids.entity, name: 'Chennai', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...x, id: deptId, name: 'Sales', code: 'SAL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...x, name: 'Executive', code: 'EX' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...x, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const hire = async (who: Who, given: string, code: string, manager: string | null) =>
      (await request(server()).post('/api/v1/people/employees').set('Authorization', `Bearer ${token.adminA}`).send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: given, familyName: run, employeeCode: code, joinedOn: '2026-04-06', userId: users[who], workEmail: `${who}@pm2-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).expect(201)).body.id as string;
    emp.head = await hire('head', 'Arun', 'KF-001', null);
    emp.priya = await hire('priya', 'Priya', 'KF-002', emp.head);
    emp.arjun = await hire('arjun', 'Arjun', 'KF-003', emp.priya);
    emp.sita = await hire('sita', 'Sita', 'KF-004', emp.priya);
    emp.hr = await hire('hr', 'Meena', 'KF-005', emp.head);
  }, 180_000);

  afterAll(async () => {
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      for (const k of ['A', 'B'] as const) await tx.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
    });
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  const okr = (title: string, o: Record<string, unknown> = {}) => ({ periodId: ids.period, ownerType: 'person', kind: 'okr', title, weight: 60, keyResults: [{ title: 'Close accounts', direction: 'up', start: 0, target: 3 }], ...o });

  it('goal managers open periods and set company and team goals; others cannot (PM-2.01)', async () => {
    await api('arjun', 'post', '/goal-periods').send({ name: `H2 ${run}`, fromOn: shift(today, -30), toOn: shift(today, 150) }).expect(403);
    ids.period = (await api('hr', 'post', '/goal-periods').send({ name: `H2 ${run}`, fromOn: shift(today, -30), toOn: shift(today, 150) }).expect(201)).body.id;
    await api('arjun', 'post', '/goals').send({ periodId: ids.period, ownerType: 'company', kind: 'kpi', title: 'Grow revenue', weight: 0, keyResults: [] }).expect(403);
    const team = (await api('hr', 'post', '/goals').send({ periodId: ids.period, ownerType: 'team', ownerDepartmentId: ids.dept, kind: 'kpi', title: 'Sales team revenue', weight: 0, keyResults: [] }).expect(201)).body as Goal;
    expect(team.status).toBe('active');
    ids.team = team.id;
    await api('hr', 'post', '/goals').send({ periodId: ids.period, ownerType: 'okr', kind: 'okr', title: 'x', weight: 0, keyResults: [] }).expect(400);
    await api('hr', 'post', '/goals').send({ periodId: ids.period, ownerType: 'company', kind: 'okr', title: 'Objective with no key results', weight: 0, keyResults: [] }).expect(400);
  });

  it('a person’s goals go to their manager together; the manager approves (D2); Arjun aligns under Priya, who aligns under the team goal (U70)', async () => {
    let p = (await api('priya', 'post', '/goals').send({ periodId: ids.period, ownerType: 'person', kind: 'kpi', title: 'Grow my team’s revenue', weight: 100, parentGoalId: ids.team, keyResults: [] }).expect(201)).body as Goal;
    ids.priyaGoal = p.id;
    await api('priya', 'post', '/goals/submit').send({ periodId: ids.period }).expect(200);
    expect(await decide('head', ids.priyaGoal, 'approve')).toBe(200);
    p = await goal('priya', ids.priyaGoal);
    expect(p.status).toBe('active');

    const options = (await api('arjun', 'get', `/goals/align-options?period=${ids.period}`).expect(200)).body as { id: string }[];
    expect(options.map((o) => o.id)).toEqual(expect.arrayContaining([ids.team, ids.priyaGoal]));
    await api('arjun', 'post', '/goals').send(okr('Bad target', { keyResults: [{ title: 'Close accounts', direction: 'up', start: 3, target: 3 }] })).expect(400);
    let a = (await api('arjun', 'post', '/goals').send(okr('Close three new accounts', { parentGoalId: ids.priyaGoal })).expect(201)).body as Goal;
    ids.arjunGoal = a.id;
    const mine = (await api('arjun', 'get', `/goals?period=${ids.period}&view=mine`).expect(200)).body;
    expect(mine.totalWeight).toBe(60);
    await api('arjun', 'post', '/goals/submit').send({ periodId: ids.period }).expect(200);
    // The person cannot approve their own goals; their manager does.
    expect(await decide('arjun', ids.arjunGoal, 'approve')).toBeGreaterThanOrEqual(400);
    expect(await decide('priya', ids.arjunGoal, 'approve')).toBe(200);
    a = await goal('arjun', ids.arjunGoal);
    expect(a).toMatchObject({ status: 'active', parentGoalId: ids.priyaGoal });
  });

  it('progress comes from the key results and rolls up; a typed figure is refused (U71)', async () => {
    const a = await goal('arjun', ids.arjunGoal);
    await api('arjun', 'post', `/goals/${a.id}/checkins`).send({ values: [], progress: 80, confidence: 'on_track' }).expect(400);
    const after = (await api('arjun', 'post', `/goals/${a.id}/checkins`).send({ values: [{ keyResultId: a.keyResults[0].id, value: 2 }], confidence: 'on_track', note: 'Two signed' }).expect(201)).body as Goal;
    expect(after.progress).toBe(66.67);
    expect((await goal('priya', ids.priyaGoal)).progress).toBe(66.67);
    expect((await goal('hr', ids.team)).progress).toBe(66.67);
    // Priya, his manager, can check in too; Sita, a peer, cannot even see the goal.
    await api('priya', 'post', `/goals/${a.id}/checkins`).send({ values: [{ keyResultId: a.keyResults[0].id, value: 2 }], confidence: 'at_risk' }).expect(201);
    await api('sita', 'get', `/goals/${a.id}`).expect(404);
  });

  it('an approved goal changes only with a reason and the manager’s yes; a circle is refused', async () => {
    let a = await goal('arjun', ids.arjunGoal);
    const changed = { ...okr('Close four new accounts', { parentGoalId: ids.priyaGoal, keyResults: [{ title: 'Close accounts', direction: 'up', start: 0, target: 4 }] }), version: a.version };
    await api('arjun', 'put', `/goals/${a.id}`).send(changed).expect(400);
    a = (await api('arjun', 'put', `/goals/${a.id}`).send({ ...changed, reason: 'A fourth client joined the pipeline' }).expect(200)).body;
    expect(a.pendingChange).toBeTruthy();
    expect(a.progress).toBe(66.67);
    expect(await decide('priya', a.id, 'reject', 'Keep it at three')).toBe(200);
    a = await goal('arjun', a.id);
    expect(a.pendingChange).toBeNull();
    a = (await api('arjun', 'put', `/goals/${a.id}`).send({ ...changed, version: a.version, reason: 'A fourth client joined the pipeline' }).expect(200)).body;
    expect(await decide('priya', a.id, 'approve')).toBe(200);
    a = await goal('arjun', a.id);
    expect(a.progress).toBe(50);

    const team = await goal('hr', ids.team);
    expect((await api('hr', 'put', `/goals/${team.id}`).send({ periodId: ids.period, ownerType: 'team', ownerDepartmentId: ids.dept, kind: 'kpi', title: 'Sales team revenue', weight: 0, keyResults: [], parentGoalId: ids.arjunGoal, version: team.version }).expect(400)).body.message).toBe('That would make the goals align in a circle.');
  });

  it('cascade reaches only one’s own team; HR sees the company map with what is not aligned', async () => {
    const made = (await api('priya', 'post', `/goals/${ids.priyaGoal}/cascade`).send({ employeeIds: [emp.sita] }).expect(201)).body.created as string[];
    expect((await goal('sita', made[0])).parentGoalId).toBe(ids.priyaGoal);
    await api('priya', 'post', `/goals/${ids.priyaGoal}/cascade`).send({ employeeIds: [emp.head] }).expect(403);
    await api('arjun', 'get', `/goal-map?period=${ids.period}`).expect(403);
    const map = (await api('hr', 'get', `/goal-map?period=${ids.period}`).expect(200)).body as { goals: { id: string }[]; unaligned: string[] };
    expect(map.goals.map((g) => g.id)).toEqual(expect.arrayContaining([ids.team, ids.priyaGoal, ids.arjunGoal]));
    expect(map.unaligned).toEqual([]);
    const team = (await api('priya', 'get', `/goals?period=${ids.period}&view=team`).expect(200)).body.goals as { id: string }[];
    expect(team.map((g) => g.id)).toContain(ids.arjunGoal);
  });

  it('a goal without a check-in for the interval gets one reminder (PM-2.03)', async () => {
    const svc = app.get(PerformanceGoalsService);
    const later = shift(today, 40);
    expect(await svc.sweepOrg(org.A.id, later)).toBeGreaterThan(0);
    expect(await svc.sweepOrg(org.A.id, later)).toBe(0);
  });

  // Batch F item 30 (answer 2575): my own team's people with no goals or goals not updated, and Remind once a day.
  it('the manager sees who in their own team has no goals or stale goals, and reminds once a day', async () => {
    type Gaps = { days: number; team: number; noGoals: { employeeId: string; canRemind: boolean }[]; notUpdated: { employeeId: string }[] };
    // In this period both reports have goals, and Arjun checked in today: nothing to chase.
    const gaps = (await api('priya', 'get', `/goals/team-gaps?period=${ids.period}`).expect(200)).body as Gaps;
    expect(gaps).toMatchObject({ days: 30, team: 2, noGoals: [] });
    expect(gaps.notUpdated.map((x) => x.employeeId)).not.toContain(emp.arjun);
    // A new period: nobody has goals yet.
    const next = (await api('hr', 'post', '/goal-periods').send({ name: `Next ${run}`, fromOn: shift(today, 151), toOn: shift(today, 300) }).expect(201)).body.id as string;
    expect(((await api('priya', 'get', `/goals/team-gaps?period=${next}`).expect(200)).body as Gaps).noGoals.map((x) => x.employeeId).sort()).toEqual([emp.arjun, emp.sita].sort());
    // Someone with no team sees an empty list; another company's period is not found; bad input is refused.
    expect((await api('arjun', 'get', `/goals/team-gaps?period=${ids.period}`).expect(200)).body).toMatchObject({ team: 0, noGoals: [], notUpdated: [] });
    await api('adminB', 'get', `/goals/team-gaps?period=${ids.period}`).expect(404);
    await api('priya', 'get', '/goals/team-gaps?period=nope').expect(400);
    const remind = (who: Who, employeeId: string, kind = 'no_goals') => api(who, 'post', `/goals/team-gaps/${employeeId}/remind`).send({ period: next, kind });
    await remind('priya', emp.sita!, 'later').expect(400);
    await remind('priya', emp.hr!).expect(404);
    await remind('arjun', emp.sita!).expect(404);
    await remind('priya', emp.sita!).expect(200);
    expect((await remind('priya', emp.sita!).expect(409)).body.message).toMatch(/last day/);
    expect(((await api('priya', 'get', `/goals/team-gaps?period=${next}`).expect(200)).body as Gaps).noGoals.find((x) => x.employeeId === emp.sita)!.canRemind).toBe(false);
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'perf.goal.reminded', entityId: emp.sita } }))).toBe(1);
  });

  // Batch F item 32 (answer 2577): private notes about a colleague, seen by the author alone (also in the database).
  it('private notes: only the author reads, changes or deletes them; never about yourself; bad input refused', async () => {
    type Note = { id: string; text: string };
    const list = (who: Who, employeeId: string) => api(who, 'get', `/notes?employeeId=${employeeId}`);
    const n = (await api('priya', 'post', '/notes').send({ employeeId: emp.arjun, text: 'Strong in client calls; nervous in reviews.' }).expect(201)).body as { id: string };
    expect(((await list('priya', emp.arjun!).expect(200)).body as Note[]).map((x) => x.text)).toEqual(['Strong in client calls; nervous in reviews.']);
    // Nobody else: the person, the manager's manager, HR, another company.
    for (const who of ['arjun', 'head', 'hr'] as const) expect((await list(who, emp.arjun!).expect(200)).body).toEqual([]);
    await list('adminB', emp.arjun!).expect(404);
    await api('head', 'put', `/notes/${n.id}`).send({ text: 'Mine now' }).expect(404);
    await api('head', 'delete', `/notes/${n.id}`).expect(404);
    // The database hides it too from a company session that is not the author.
    expect(await inA((tx) => tx.perfPersonNote.count({ where: { id: n.id } }))).toBe(0);
    // Never about yourself; empty, too long and unknown fields refused.
    await api('priya', 'post', '/notes').send({ employeeId: emp.priya, text: 'About me' }).expect(403);
    await api('priya', 'post', '/notes').send({ employeeId: emp.arjun, text: '   ' }).expect(400);
    await api('priya', 'post', '/notes').send({ employeeId: emp.arjun, text: 'x'.repeat(1001) }).expect(400);
    await api('priya', 'post', '/notes').send({ employeeId: emp.arjun, text: 'ok', rating: 5 }).expect(400);
    await api('priya', 'put', `/notes/${n.id}`).send({ text: 'Strong in client calls.' }).expect(200);
    expect(((await list('priya', emp.arjun!).expect(200)).body as Note[])[0]!.text).toBe('Strong in client calls.');
    await api('priya', 'delete', `/notes/${n.id}`).expect(200);
    expect((await list('priya', emp.arjun!).expect(200)).body).toEqual([]);
    // The audit keeps the fact, never the text.
    const rows = await tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: true }, (tx) => tx.auditLog.findMany({ where: { entityId: n.id } }));
    expect(rows.map((r) => r.action).sort()).toEqual(['perf.note.created', 'perf.note.deleted', 'perf.note.updated']);
    expect(rows.map((r) => r.metadataJson ?? '').join(' ')).not.toContain('client calls');
  });

  // Answer check 3109: "my data" gives the author the private notes they wrote; the person they are about never sees them.
  it('my data: the author gets "private notes I wrote"; the colleague written about does not', async () => {
    const myData = (who: Who) => request(server()).get('/api/v1/people/me/data').set('Authorization', `Bearer ${token[who]}`).expect(200);
    const n = (await api('priya', 'post', '/notes').send({ employeeId: emp.arjun, text: 'Ready to lead the next launch.' }).expect(201)).body as { id: string };
    const mine = (await myData('priya')).body;
    expect(mine.privateNotesIWrote).toEqual([expect.objectContaining({ about: `Arjun ${run}`, note: 'Ready to lead the next launch.', writtenOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })]);
    const his = await myData('arjun');
    expect(his.body.privateNotesIWrote).toEqual([]);
    expect(his.text).not.toContain('Ready to lead the next launch.');
    await api('priya', 'delete', `/notes/${n.id}`).expect(200);
    expect((await myData('priya')).body.privateNotesIWrote).toEqual([]);
  });

  it('T2-C 71 (answer 2844): HR keeps goal templates by department or designation; each person sees the ones that fit', async () => {
    type T = { id: string; title: string; kind: string; keyResults: string[]; department: string | null };
    const plantId = randomUUID();
    const other = await inA((tx) => tx.department.create({ data: { organizationId: org.A.id, id: plantId, name: `Plant ${run}`, code: 'PLT', path: `/${plantId}/` } }));
    await api('hr', 'post', '/goal-templates').send({ title: 'Grow revenue', kind: 'kpi', keyResults: [] }).expect(403);
    await api('adminA', 'post', '/goal-templates').send({ title: 'Grow revenue', kind: 'okr', keyResults: [] }).expect(400);
    await api('adminA', 'post', '/goal-templates').send({ title: 'Grow revenue', kind: 'kpi', keyResults: [], departmentId: '00000000-0000-0000-0000-000000000001' }).expect(400);
    const all = (await api('adminA', 'post', '/goal-templates').send({ title: 'Learn one new skill', kind: 'kpi', keyResults: [] }).expect(201)).body as T;
    const sales = (await api('adminA', 'post', '/goal-templates').send({ title: 'Grow my accounts', kind: 'okr', keyResults: ['New accounts', 'Renewals', 'New accounts'], departmentId: ids.dept, designationId: ids.desig }).expect(201)).body as T;
    expect(sales).toMatchObject({ keyResults: ['New accounts', 'Renewals'], department: expect.any(String) });
    const plant = (await api('adminA', 'post', '/goal-templates').send({ title: 'Cut scrap', kind: 'kpi', keyResults: ['ignored for a KPI'], departmentId: other.id }).expect(201)).body as T;
    expect(plant.keyResults).toEqual([]);
    expect(((await api('arjun', 'get', '/goal-templates').expect(200)).body as T[]).map((t) => t.title)).toEqual(['Grow my accounts', 'Learn one new skill']);
    expect(((await api('adminA', 'get', '/goal-templates').expect(200)).body as T[]).map((t) => t.title)).toEqual(['Cut scrap', 'Grow my accounts', 'Learn one new skill']);
    expect((await api('adminB', 'get', '/goal-templates').expect(200)).body).toEqual([]);
    await api('adminA', 'put', `/goal-templates/${all.id}`).send({ title: 'Learn two new skills', kind: 'kpi', keyResults: [] }).expect(200);
    await api('hr', 'delete', `/goal-templates/${plant.id}`).expect(403);
    await api('adminB', 'delete', `/goal-templates/${plant.id}`).expect(404);
    await api('adminA', 'delete', `/goal-templates/${plant.id}`).expect(200);
  });

  it('T2-C 71 (answer 2844): a CSV of goals for people in scope, with a preview and a reason per refused row; all or nothing', async () => {
    const csv = (rows: string[]) => ['employee_code,title,weight,description', ...rows].join('\n');
    const good = csv(['KF-003,Imported goal one,30,From the file', 'KF-004,Imported goal two,,', 'kf-003,Imported goal three,20,']);
    await api('arjun', 'post', '/goals/import').send({ periodId: ids.period, csv: good, preview: true }).expect(403);
    const preview = (await api('hr', 'post', '/goals/import').send({ periodId: ids.period, csv: good, preview: true }).expect(200)).body;
    expect(preview).toMatchObject({ preview: true, problems: [] });
    expect(preview.rows.map((r: { employeeCode: string; title: string }) => [r.employeeCode, r.title])).toEqual([['KF-003', 'Imported goal one'], ['KF-004', 'Imported goal two'], ['KF-003', 'Imported goal three']]);
    // Nothing is saved by a preview.
    expect(await inA((tx) => tx.goal.count({ where: { periodId: ids.period, title: { startsWith: 'Imported goal' } } }))).toBe(0);
    // A file with a bad row is refused whole, each row with its reason.
    const bad = csv(['KF-003,Imported goal four,30,', 'KF-999,Unknown person goal,10,', 'KF-004,No,10,']);
    const refused = (await api('hr', 'post', '/goals/import').send({ periodId: ids.period, csv: bad }).expect(400)).body;
    expect(refused.message).toMatch(/2 rows have problems\. Nothing was imported/);
    expect(refused.problems.map((p: { line: number; problems: string[] }) => [p.line, p.problems[0]])).toEqual([[3, 'No employee with the code KF-999 in this company.'], [4, 'Give a title of 3 to 200 characters.']]);
    await api('hr', 'post', '/goals/import').send({ periodId: ids.period, csv: 'name\nx' }).expect(400);
    expect((await api('hr', 'post', '/goals/import').send({ periodId: ids.period, csv: good }).expect(200)).body).toEqual({ imported: 3 });
    const arjun = (await api('arjun', 'get', `/goals?period=${ids.period}&view=mine`).expect(200)).body.goals as { title: string; status: string }[];
    expect(arjun.filter((g) => g.title.startsWith('Imported goal')).map((g) => g.status)).toEqual(['draft', 'draft']);
    // The same file again: each row already exists for the person.
    const again = (await api('hr', 'post', '/goals/import').send({ periodId: ids.period, csv: good, preview: true }).expect(200)).body;
    expect(again.rows).toEqual([]);
    expect(again.problems[0].problems).toEqual(['This person already has a goal with this title in the period.']);
    // Another company's people are not found.
    const other = (await api('adminB', 'post', '/goals/import').send({ periodId: ids.period, csv: good, preview: true }).expect(400)).body;
    expect(other.message).toMatch(/open goal period/);
  });

  it('answer 3328: goal details and check-in notes are rich text; a mention tells the colleague; files stay with the goal', async () => {
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const upload = async (who: Who) => {
      const id = (await request(server()).post('/api/v1/text-files').set('Authorization', `Bearer ${token[who]}`).attach('file', PNG, { filename: 'plan.png', contentType: 'image/png' }).expect(201)).body.id as string;
      await inA((tx) => tx.file.update({ where: { id }, data: { scanStatus: 'clean' } }));
      return id;
    };
    const mention = (id: string, name: string) => `<span data-type="mention" data-id="${id}" data-label="${name}">@${name}</span>`;
    const img = (goalId: string, id: string) => `<img src="/api/v1/performance/goals/${goalId}/files/${id}" data-file-id="${id}" alt="Plan">`;
    // Sita writes her goal with formatting, a colleague mentioned and someone unknown; the script goes.
    const g = (await api('sita', 'post', '/goals').send(okr('Open the Madurai market', { description: `<p><strong>Plan:</strong> with ${mention(emp.arjun, 'Arjun')} and ${mention(randomUUID(), 'Nobody')}</p><script>alert(1)</script>` })).expect(201)).body as Goal & { description: string };
    expect(g.description).toContain('<strong>Plan:</strong>');
    expect(g.description).toContain(`data-id="${emp.arjun}"`);
    expect(g.description).toContain('@Nobody');
    expect(g.description).not.toContain('script');
    const told = await inA((tx) => tx.userNotification.findMany({ where: { recipientUserId: users.arjun, type: 'text.mention' } }));
    expect(told.map((n) => n.linkPath)).toContain(`/yx/performance/goals/${g.id}`);
    // Too long (words, not tags) is refused; plain text from before still saves as it is.
    await api('sita', 'put', `/goals/${g.id}`).send({ ...okr('Open the Madurai market', { description: `<p>${'a'.repeat(1001)}</p>` }), version: g.version }).expect(400);
    // Her own picture stays; Arjun's upload, put into her text, goes.
    const mine = await upload('sita');
    const his = await upload('arjun');
    const saved = (await api('sita', 'put', `/goals/${g.id}`).send({ ...okr('Open the Madurai market', { description: `<p>Map</p><p>${img(g.id, mine)}</p><p>${img(g.id, his)}</p>` }), version: g.version }).expect(200)).body as { description: string };
    expect(saved.description).toContain(mine);
    expect(saved.description).not.toContain(his);
    // The picture opens for whoever may see the goal (Sita, her manager Priya); not for a peer, nor an id the goal does not hold.
    const file = (who: Who, id: string) => api(who, 'get', `/goals/${g.id}/files/${id}`);
    expect((await file('sita', mine).expect(200)).body).toEqual(PNG);
    await file('priya', mine).expect(200);
    await file('arjun', mine).expect(404);
    await file('sita', his).expect(404);
    await file('sita', randomUUID()).expect(404);
    await api('adminB', 'get', `/goals/${g.id}/files/${mine}`).expect(404);

    // A check-in note: the tags do not count against the 1,000 characters (the column holds the HTML).
    const a = await goal('arjun', ids.arjunGoal);
    const bold = `<p>${'<strong>ok</strong> '.repeat(150)}</p>`;
    await api('arjun', 'post', `/goals/${a.id}/checkins`).send({ values: [{ keyResultId: a.keyResults[0].id, value: 2 }], confidence: 'on_track', note: bold }).expect(201);
    const kept = await inA((tx) => tx.goalCheckin.findFirst({ where: { goalId: a.id }, orderBy: { createdAt: 'desc' } }));
    expect(kept!.note!.length).toBeGreaterThan(1000);
    // A picture in an old check-in still opens after 21 newer ones.
    const old = await upload('arjun');
    await inA(async (tx) => {
      const base = { organizationId: org.A.id, goalId: a.id, values: [], progress: 10, confidence: 'on_track' };
      await tx.goalCheckin.create({ data: { ...base, on: new Date('2026-01-02'), createdAt: new Date('2026-01-02'), note: `<p>${img(a.id, old)}</p>` } });
      await tx.goalCheckin.createMany({ data: Array.from({ length: 21 }, (_, i) => ({ ...base, on: new Date(Date.UTC(2026, 1, i + 1)), note: 'later' })) });
    });
    expect((await api('arjun', 'get', `/goals/${a.id}/files/${old}`).expect(200)).body).toEqual(PNG);
    await api('priya', 'get', `/goals/${a.id}/files/${old}`).expect(200);
    await api('sita', 'get', `/goals/${a.id}/files/${old}`).expect(404);
    await api('arjun', 'get', `/goals/${g.id}/files/${old}`).expect(404);
  });

  it('two companies stay apart', async () => {
    await api('adminB', 'get', `/goals/${ids.arjunGoal}`).expect(404);
    expect((await api('adminB', 'get', '/goal-periods').expect(200)).body).toEqual([]);
  });
});
