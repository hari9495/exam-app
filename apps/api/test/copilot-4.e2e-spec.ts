import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { DateTime } from 'luxon';
import { AiApiKeyResolverService, AiNotConfiguredError, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { addDays } from '../src/time/time-maths';
import { CopilotService, sign } from '../src/copilot/copilot.service';
import { markSteppedUp } from './fixtures/step-up';

// Copilot part 4 (PLT-63 / PLT-64, copilot-design 3.3; answer 3099) against the real database (forced RLS, the app role),
// with a scripted fake model: plans of up to 8 steps approved as a whole, run in order through the same confirm path;
// the first failure stops the rest; a step its module cannot undo opens its own screen; Undo takes back only what the
// plan did while the module allows it; the manager's team leave read shows only their team, never why.

jest.setTimeout(300_000);

describe('Copilot part 4: plans of several steps, Undo and the manager read', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let copilot: CopilotService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'hr' | 'mgr' | 'emp' | 'adminB' | 'aud';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const fake: { prompts: string[]; replies: unknown[] } = { prompts: [], replies: [] };
  const script = (...replies: unknown[]) => {
    fake.prompts = [];
    fake.replies = replies;
  };
  const tool = (name: string, args: Record<string, unknown> = {}) => ({ kind: 'tool', tool: name, args });
  const answer = (text: string) => ({ kind: 'answer', answer: text });
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string, as = token[who]) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${as}`);
  type Tx = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inA = <T>(fn: (tx: Tx) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const ZONE = 'Asia/Kolkata';
  const today = DateTime.now().setZone(ZONE).toISODate()!;
  const d = (n: number) => addDays(today, n);
  /** "Thu 8 Oct 2026", as the drawn card writes a day. */
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '');
  const Y = Number(today.slice(0, 4));
  const ask = (who: Who, question: string) => api(who, 'post', '/copilot/ask').send({ question });
  const setting = (key: string, value: string) => api('admin', 'put', '/org/settings').send({ key, scopeType: 'tenant', value });
  const copilotAudits = async () => (await inA((tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action: { startsWith: 'copilot.' } }, orderBy: { createdAt: 'asc' } }))).map((a) => ({ action: a.action, entityId: a.entityId, metadata: JSON.parse(a.metadataJson ?? '{}') as Record<string, unknown> }));
  type Card = { id: string; tool: string; title: string; changes: { field: string; value: string }[]; status: string; ref: string | null; reason: string | null; dataUsed: string[] };
  /** Ask with a scripted model; the cards the answer prepared. */
  const prepare = async (who: Who, ...replies: unknown[]) => {
    script(...replies);
    const out = (await ask(who, 'Please do this for me').expect(200)).body;
    return out.conversation.messages.at(-1).proposals as Card[];
  };
  const proposal = (id: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.findUniqueOrThrow({ where: { id } }));
  const leaveOf = (id: string) => inA((tx) => tx.leaveRequest.findUnique({ where: { id } }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService)
      .useValue({ send: jest.fn(async () => ({ success: true })) })
      .overrideProvider(AiApiKeyResolverService)
      .useValue({
        resolve: async () => ({
          ping: async () => undefined,
          generateStructured: async (r: { prompt: string }) => {
            fake.prompts.push(r.prompt);
            if (!fake.replies.length) throw new AiNotConfiguredError('the script ran out');
            return fake.replies.shift();
          },
        }),
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    copilot = moduleRef.get(CopilotService);

    planId = (await prisma.plan.create({ data: { name: `cop4-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1000, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `Cop4 Org ${k}`, slug: `cop4-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const hrKeys = ROLE_TEMPLATES.find((t) => t.key === 'hr_admin')!.permissions;
    const roster: [Who, 'A' | 'B', string, boolean][] = [
      ['admin', 'A', 'org_admin', false],
      ['hr', 'A', 'panel', true],
      ['mgr', 'A', 'panel', false],
      ['emp', 'A', 'panel', false],
      ['adminB', 'B', 'org_admin', false],
      ['aud', 'A', 'panel', false],
    ];
    for (const [who, k, role, hr] of roster) {
      const o = org[k].id;
      const permissionProfileId = hr ? (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `hr-${run}`, permissionsJson: JSON.stringify(hrKeys) } }))).id : null;
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@cop4-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@cop4-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await markSteppedUp(tenantPrisma, token.admin);
    await markSteppedUp(tenantPrisma, token.adminB);
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Cop4 Foods', shortName: `CP4-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Chennai office', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: ZONE } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Quality', code: 'QA', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      await tx.locationAttendanceRule.create({ data: { ...o, locationId: ids.loc, validFrom: new Date('2024-01-01T00:00:00Z'), shiftStart: 570, shiftEnd: 1110, weeklyOffs: [] } });
      // An auditor for this legal entity only (review 2).
      const role = await tx.permissionProfile.create({ data: { ...o, name: `aud-${run}`, permissionsJson: JSON.stringify(['audit.view']) } });
      await tx.roleGrant.create({ data: { ...o, userId: users.aud, permissionProfileId: role.id, scopeType: 'legal_entity', legalEntityId: ids.entity, validFrom: new Date('2020-01-01T00:00:00Z'), status: 'active', reason: 'Entity auditor', grantedBy: users.admin } });
    });
    const hire = async (who: Who, manager: string | null) =>
      (await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before this year (test data)', givenName: who, familyName: run, joinedOn: `${Y - 1}-01-01`, userId: users[who], workEmail: `${who}@cop4-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).expect(201)).body.id as string;
    ids.mgrEmp = await hire('mgr', null);
    ids.empEmp = await hire('emp', ids.mgrEmp);
    ids.CL = (await api('hr', 'post', '/time/setup/types').send({ code: 'CL', name: 'Casual leave', kind: 'other', paid: true, rules: { halfDays: true } }).expect(201)).body.id;
    ids.policy = (await api('hr', 'post', '/time/setup/policies').send({ name: 'Staff' }).expect(201)).body.id;
    await api('hr', 'post', `/time/setup/policies/${ids.policy}/versions`).send({ validFrom: `${Y - 1}-01-01`, lines: [{ leaveTypeId: ids.CL, annualDays: 0, frequency: 'yearly', proRata: false, rounding: 0.5, carryForwardMax: 5 }] }).expect(201);
    await api('hr', 'post', `/time/setup/policies/${ids.policy}/assign`).send({ scopeType: 'legal_entity', scopeId: ids.entity, validFrom: `${Y - 1}-01-01` }).expect(201);
    await api('hr', 'post', `/time/people/${ids.empEmp}/adjust`).send({ leaveTypeId: ids.CL, days: 10, reason: 'Opening balance' }).expect(201);
    ids.waiting = (await api('emp', 'post', '/time/me/leave').send({ leaveTypeId: ids.CL, from: d(14), to: d(14), reason: 'Family function' }).expect(201)).body.id;
    ids.desk = (await api('admin', 'post', '/desk/desks').send({ name: 'Facilities', key: 'FAC', kind: 'facilities' }).expect(201)).body.id;
    await setting('copilot.enabled', 'on').expect(200);
  }, 300_000);


  // Many questions in one run: the hourly question limit is not what these tests are about.
  beforeEach(async () => {
    await inA((tx) => tx.copilotUsage.deleteMany({ where: { organizationId: org.A.id } }));
  });
  afterAll(async () => {
    await app?.close();
  });

  type Step = { id: string; tool: string; title: string; status: string; step: number; undoable: boolean; href: string | null; reason: string | null; ref: string | null };
  type PlanView = { id: string; status: string; steps: Step[]; undone?: number; refused?: { step: number; reason: string }[] };
  const plan = (...steps: [string, Record<string, unknown>][]) => ({ kind: 'plan', steps: steps.map(([t, args]) => ({ tool: t, args })) });
  /** Ask with a scripted model; the plan the answer prepared (or null). */
  const preparePlan = async (who: Who, ...replies: unknown[]) => {
    script(...replies);
    const out = (await ask(who, 'Please do these for me').expect(200)).body;
    return out.conversation.messages.at(-1).plan as PlanView | null;
  };
  const leave = (from: string, to = from) => ['leave.apply', { type: 'Casual leave', from, to, reason: `Plan ${run}` }] as [string, Record<string, unknown>];
  const leaveOn = (from: string) => inA((tx) => tx.leaveRequest.findFirst({ where: { organizationId: org.A.id, fromOn: new Date(`${from}T00:00:00Z`) }, orderBy: { createdAt: 'desc' } }));
  const tickets = () => inA((tx) => tx.sdTicket.count({ where: { organizationId: org.A.id } }));

  it('a plan over 8 steps is refused (nothing prepared); one of 2 to 8 action steps is prepared in order, nothing run', async () => {
    const nine = Array.from({ length: 9 }, (_, i) => leave(d(100 + i)));
    expect(await preparePlan('emp', plan(...nine), answer('That is too many.'))).toBeNull();
    expect(fake.prompts[0]).toContain('kind "plan"');
    expect(fake.prompts[1]).toContain('at most 8 steps in a plan');
    expect(await inA((tx) => tx.copilotProposal.count({ where: { organizationId: org.A.id, planId: { not: null } } }))).toBe(0);
    // Negative: a read tool is not a plan step, and one bad step refuses the whole plan, naming the step.
    expect(await preparePlan('emp', plan(leave(d(100)), ['leave.balance', {}]), answer('no'))).toBeNull();
    expect(fake.prompts[1]).toContain('step 2 (leave.balance): not an action you may prepare');
    expect(await preparePlan('emp', plan(leave(d(100)), ['leave.apply', { type: 'Sabbatical', from: d(101), to: d(101) }]), answer('no'))).toBeNull();
    expect(fake.prompts[1]).toContain('step 2 (leave.apply): There is no leave type called');

    const p = (await preparePlan('emp', plan(leave(d(20), d(21)), leave(d(23)), ['request.raise', { desk: 'Facilities', subject: `Chair ${run}`, description: `Chair at desk 4 is broken ${run}` }]), answer('I prepared a plan; approve it.')))!;
    expect(p).toMatchObject({ status: 'proposed' });
    expect(p.steps.map((s) => [s.step, s.tool, s.status, s.undoable])).toEqual([
      [1, 'leave.apply', 'proposed', true],
      [2, 'leave.apply', 'proposed', true],
      [3, 'request.raise', 'proposed', false],
    ]);
    expect(await leaveOn(d(20))).toBeNull();
    // A step is never confirmed, cancelled or edited on its own.
    await api('emp', 'post', `/copilot/proposals/${p.steps[0].id}/confirm`).expect(409);
    await api('emp', 'post', `/copilot/proposals/${p.steps[2].id}/edit`).expect(409);
    ids.plan1 = p.id;
  });

  it('approve: steps run in order as the person, once; the always-confirm step is not run but waits on its own screen', async () => {
    const before = await tickets();
    const out = (await api('emp', 'post', `/copilot/plans/${ids.plan1}/approve`).expect(200)).body as PlanView;
    expect(out.status).toBe('finished');
    expect(out.steps.map((s) => s.status)).toEqual(['confirmed', 'confirmed', 'edited']);
    expect((await leaveOn(d(20)))!.status).toBe('pending');
    expect((await leaveOn(d(23)))!.status).toBe('pending');
    // The request was not raised: it opens the desk's own form, filled in, for the person to send there.
    expect(await tickets()).toBe(before);
    expect(out.steps[2].href).toBe(`/yx/desk/help?new=1&copilot=${out.steps[2].id}`);
    expect((await api('emp', 'get', `/copilot/proposals/${out.steps[2].id}/draft`).expect(200)).body).toMatchObject({ tool: 'request.raise' });
    // Once: a second approval runs nothing.
    await api('emp', 'post', `/copilot/plans/${ids.plan1}/approve`).expect(409);
    const audits = await copilotAudits();
    expect(audits.filter((a) => a.action === 'copilot.plan_approved' && a.entityId === ids.plan1)).toHaveLength(1);
    expect(audits.filter((a) => a.action === 'copilot.confirmed' && a.metadata.plan === ids.plan1).map((a) => a.metadata.step)).toEqual([1, 2]);
    // PLT-48: the steps show as approved through the plan.
    const log = (await api('admin', 'get', '/copilot/actions').expect(200)).body.rows as { confirmation: string; result: string; action: string }[];
    expect(log.filter((r) => r.confirmation === 'Plan approved' && r.result === 'Done')).toHaveLength(2);
  });

  it('Undo takes back only what this plan did, while the module allows it; a request decided meanwhile is refused', async () => {
    const outside = (await api('emp', 'post', '/time/me/leave').send({ leaveTypeId: ids.CL, from: d(26), to: d(26), reason: 'Not in the plan' }).expect(201)).body.id as string;
    // The second leave was withdrawn in the app meanwhile: its module no longer lets it be withdrawn.
    const second = (await leaveOn(d(23)))!;
    await api('emp', 'post', `/time/me/leave/${second.id}/withdraw`).expect(200);
    const out = (await api('emp', 'post', `/copilot/plans/${ids.plan1}/undo`).expect(200)).body as PlanView;
    expect(out.undone).toBe(1);
    expect(out.refused).toEqual([{ step: 2, reason: expect.stringContaining('Only a request still waiting for approval') }]);
    expect(out.steps.map((s) => s.status)).toEqual(['undone', 'confirmed', 'edited']);
    expect((await leaveOn(d(20)))!.status).toBe('withdrawn');
    expect((await leaveOf(outside))!.status).toBe('pending');
    expect((await leaveOf(ids.waiting))!.status).toBe('pending');
    // Again: nothing more to take back; the refused one is refused again, nothing else is touched.
    const again = (await api('emp', 'post', `/copilot/plans/${ids.plan1}/undo`).expect(200)).body as PlanView;
    expect(again.undone).toBe(0);
    expect((await leaveOf(outside))!.status).toBe('pending');
    const audits = await copilotAudits();
    expect(audits.filter((a) => a.action === 'copilot.undone')).toHaveLength(1);
    expect(audits.filter((a) => a.action === 'copilot.undo_refused').length).toBeGreaterThanOrEqual(1);
    await api('emp', 'post', `/time/me/leave/${outside}/withdraw`).expect(200);
  });

  it('a failing step stops the plan: the steps after it are skipped and the plan says which step failed and why', async () => {
    const p = (await preparePlan('emp', plan(leave(d(30)), leave(d(30)), leave(d(40))), answer('ok')))!;
    const out = (await api('emp', 'post', `/copilot/plans/${p.id}/approve`).expect(200)).body as PlanView;
    expect(out.steps.map((s) => s.status)).toEqual(['confirmed', 'failed', 'skipped']);
    expect(out.steps[1].reason).toBeTruthy();
    expect(await leaveOn(d(40))).toBeNull();
    const audits = await copilotAudits();
    expect(audits.find((a) => a.action === 'copilot.skipped' && a.metadata.plan === p.id)?.metadata).toMatchObject({ step: 3, after: 2 });
    // Undo takes back the step that ran.
    expect((await api('emp', 'post', `/copilot/plans/${p.id}/undo`).expect(200)).body).toMatchObject({ undone: 1, refused: [] });
    expect((await leaveOn(d(30)))!.status).toBe('withdrawn');
  });

  it('cancel closes every step and nothing runs; an expired or changed plan is refused and nothing runs', async () => {
    const c = (await preparePlan('emp', plan(leave(d(60)), leave(d(61))), answer('ok')))!;
    expect((await api('emp', 'post', `/copilot/plans/${c.id}/cancel`).expect(200)).body).toMatchObject({ status: 'cancelled' });
    await api('emp', 'post', `/copilot/plans/${c.id}/approve`).expect(409);
    expect(await leaveOn(d(60))).toBeNull();

    const e = (await preparePlan('emp', plan(leave(d(62)), leave(d(63))), answer('ok')))!;
    await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.updateMany({ where: { planId: e.id }, data: { expiresAt: new Date(Date.now() - 1000) } }));
    // The expiry is signed: moving it back is a change, so the plan is refused as changed; either way nothing runs.
    await api('emp', 'post', `/copilot/plans/${e.id}/approve`).expect(409);
    expect(await leaveOn(d(62))).toBeNull();

    const x = (await preparePlan('emp', plan(leave(d(64)), leave(d(65))), answer('ok')))!;
    const row = await proposal(x.steps[1].id);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.update({ where: { id: row.id }, data: { payload: { ...(row.payload as object), to: d(69) } } }));
    expect((await api('emp', 'post', `/copilot/plans/${x.id}/approve`).expect(409)).body.message).toContain('changed after it was prepared');
    expect(await leaveOn(d(64))).toBeNull();
    // Reordering the steps is a change too.
    const y = (await preparePlan('emp', plan(leave(d(66)), leave(d(67))), answer('ok')))!;
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      await tx.copilotProposal.update({ where: { id: y.steps[0].id }, data: { planStep: 8 } });
    });
    await api('emp', 'post', `/copilot/plans/${y.id}/approve`).expect(409);
    expect(await leaveOn(d(66))).toBeNull();
  });

  it('an expired plan (time passed, signature intact) is 410 and runs nothing', async () => {
    const e = (await preparePlan('emp', plan(leave(d(70)), leave(d(71))), answer('ok')))!;
    const rows = await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.findMany({ where: { planId: e.id } }));
    const past = new Date(Date.now() - 1000);
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      for (const r of rows) await tx.copilotProposal.update({ where: { id: r.id }, data: { expiresAt: past, signature: sign({ ...r, expiresAt: past }) } });
    });
    await api('emp', 'post', `/copilot/plans/${e.id}/approve`).expect(410);
    expect(await leaveOn(d(70))).toBeNull();
    expect((await api('emp', 'get', '/copilot').expect(200)).body.conversation.messages.at(-1).plan.status).toBe('expired');
  });

  it('another company: 404 for approve, cancel and undo; acting for someone, or a support session, is refused', async () => {
    const p = (await preparePlan('emp', plan(leave(d(80)), leave(d(81))), answer('ok')))!;
    for (const how of ['approve', 'cancel', 'undo']) await api('adminB', 'post', `/copilot/plans/${p.id}/${how}`).expect(404);
    // Someone else in the same company: not theirs, 404 as well.
    await api('mgr', 'post', `/copilot/plans/${p.id}/approve`).expect(404);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.emp}`).expect(200)).body.accessToken as string;
    await api('emp', 'post', `/copilot/plans/${p.id}/approve`, acting).expect(403);
    const support = { ...(await tenantPrisma.forTenant(SUPER, async () => ({ organizationId: org.A.id, userId: users.emp, isSuperAdmin: false as const }))), supportSessionId: randomUUID() };
    await expect(copilot.approvePlan(support as never, { userId: users.emp, organizationId: org.A.id } as never, p.id)).rejects.toThrow();
    expect(await leaveOn(d(80))).toBeNull();
    expect((await api('emp', 'post', `/copilot/plans/${p.id}/cancel`).expect(200)).body.status).toBe('cancelled');
  });

  it('a chat app is never offered a plan', async () => {
    script(plan(leave(d(90)), leave(d(91))), answer('Do it in the app.'));
    await copilot.askInChat({ organizationId: org.A.id, userId: users.emp }, 'slack', 'Two leaves please');
    expect(fake.prompts[0]).not.toContain('kind "plan"');
    expect(fake.prompts[1]).toContain('plans are not offered here');
    expect(await inA((tx) => tx.copilotProposal.count({ where: { organizationId: org.A.id, planId: { not: null }, channel: 'slack' } }))).toBe(0);
  });

  it('team.leave_calendar (3099): a manager sees only their team, who is off and when, never why; others get nothing', async () => {
    const from = d(14);
    const to = d(16);
    // The manager: their report, the day off, and neither the leave type nor the reason.
    script(tool('team.leave_calendar', { from, to }), answer('Emp is off.'));
    await ask('mgr', 'Who in my team is off next week?').expect(200);
    expect(fake.prompts[1]).toContain(`emp ${run}`);
    expect(fake.prompts[1]).toContain(d(14));
    expect(fake.prompts[1]).not.toContain('Casual leave');
    expect(fake.prompts[1]).not.toContain('Family function');
    expect(fake.prompts[1]).not.toContain(`mgr ${run}`);
    // HR holds leave.view for the whole company, but that is not a team: nothing.
    script(tool('team.leave_calendar', { from, to }), answer('none'));
    await ask('hr', 'Who in my team is off?').expect(200);
    expect(fake.prompts[1]).not.toContain(`emp ${run}`);
    expect(fake.prompts[1]).toContain('has no team');
    // An employee with no reports: nothing.
    script(tool('team.leave_calendar', { from, to }), answer('none'));
    await ask('emp', 'Who in my team is off?').expect(200);
    expect(fake.prompts[1]).toContain('has no team');
  });
});
