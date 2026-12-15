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

// Copilot part 2 (PLT-47 web, PLT-48) against the real database (forced RLS, the app role), with a scripted fake model.
// An action tool only prepares a card; the person's own Confirm runs it through the app's own service, as them, once.

jest.setTimeout(300_000);

describe('Copilot part 2: confirmed actions and the agent actions log', () => {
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

    planId = (await prisma.plan.create({ data: { name: `cop2-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1000, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `Cop2 Org ${k}`, slug: `cop2-${k.toLowerCase()}-${run}`, planId } });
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
      users[who] = (await tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: o, email: `${who}@cop2-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@cop2-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await markSteppedUp(tenantPrisma, token.admin);
    await markSteppedUp(tenantPrisma, token.adminB);
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Cop2 Foods', shortName: `CP2-${run}`, isDefault: true } })).id;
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
      (await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before this year (test data)', givenName: who, familyName: run, joinedOn: `${Y - 1}-01-01`, userId: users[who], workEmail: `${who}@cop2-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).expect(201)).body.id as string;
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

  // Many questions in one run: the hourly question limit is not what these tests are about (copilot-1 covers it).
  beforeEach(() => tenantPrisma.forTenant(SUPER, (tx) => tx.copilotUsage.deleteMany({ where: { organizationId: org.A.id } })));

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users);
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('leave.apply: a card only (nothing sent) until the person confirms; then the request is theirs, pending, once', async () => {
    const [card] = await prepare('emp', tool('leave.apply', { type: 'Casual leave', from: d(20), to: d(21), reason: `Wedding ${run}` }), answer('I prepared it; press Confirm.'));
    // As drawn (PLT-47 web): the person's name, weekday dates with the count, the approver, the holiday calendar.
    expect(card).toMatchObject({ tool: 'leave.apply', title: `Apply casual leave for emp ${run}`, status: 'proposed' });
    expect(card.changes).toEqual(expect.arrayContaining([{ field: 'Dates', value: `${day(d(20))} – ${day(d(21))} (2 days)` }, { field: 'Leave type', value: 'Casual leave' }, { field: 'Approver', value: `mgr ${run}` }]));
    expect(card.dataUsed).toEqual(expect.arrayContaining(['Your leave balance', expect.stringMatching(/^Holiday calendar/)]));
    // The model is told it is not done yet.
    expect(fake.prompts[1]).toContain('NOT done');
    expect(await inA((tx) => tx.leaveRequest.count({ where: { organizationId: org.A.id, fromOn: new Date(`${d(20)}T00:00:00Z`) } }))).toBe(0);
    const done = (await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(200)).body;
    expect(done).toMatchObject({ status: 'confirmed', ref: `Leave ${d(20)} to ${d(21)}`, message: 'Leave request sent for approval.' });
    const row = await proposal(card.id);
    const leave = await leaveOf(row.resultId!);
    expect(leave).toMatchObject({ employeeId: ids.empEmp, status: 'pending' });
    // A double click runs it once.
    expect((await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(409)).body.message).toMatch(/already confirmed/);
    // The card in the conversation shows it done.
    const state = (await api('emp', 'get', '/copilot').expect(200)).body;
    expect(state.conversation.messages.at(-1).proposals[0]).toMatchObject({ id: card.id, status: 'confirmed' });
  });

  it('leave.withdraw, attendance.regularise, request.raise and expense.draft_claim each run as the person', async () => {
    const [w] = await prepare('emp', tool('leave.withdraw', { from: d(14) }), answer('ok'));
    expect(w).toMatchObject({ title: 'Withdraw a leave request', status: 'proposed' });
    expect(w.changes).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'Dates', value: expect.stringContaining(day(d(14))) })]));
    expect((await api('emp', 'post', `/copilot/proposals/${w.id}/confirm`).expect(200)).body).toMatchObject({ status: 'confirmed' });
    expect((await leaveOf(ids.waiting))!.status).toBe('withdrawn');

    const [fix] = await prepare('emp', tool('attendance.regularise', { on: d(-1), kind: 'full_day', reason: `At a client site ${run}` }), answer('ok'));
    expect(fix).toMatchObject({ title: `Fix attendance on ${day(d(-1))}`, status: 'proposed' });
    const fixed = (await api('emp', 'post', `/copilot/proposals/${fix.id}/confirm`).expect(200)).body;
    expect(fixed).toMatchObject({ status: 'confirmed', ref: `Attendance fix ${d(-1)}` });

    const [req] = await prepare('emp', tool('request.raise', { desk: 'facilities', subject: `Chair broken ${run}`, description: `The chair at desk 4 is broken ${run}` }), answer('ok'));
    expect(req).toMatchObject({ title: 'Raise a request to Facilities', status: 'proposed' });
    const raised = (await api('emp', 'post', `/copilot/proposals/${req.id}/confirm`).expect(200)).body;
    expect(raised).toMatchObject({ status: 'confirmed', ref: expect.stringMatching(/^Request /) });
    const t = await inA(async (tx) => tx.sdTicket.findFirst({ where: { id: (await proposal(req.id)).resultId! } }));
    expect(t).toMatchObject({ deskId: ids.desk, createdBy: users.emp });

    const [claim] = await prepare('emp', tool('expense.draft_claim', { title: `Client visit ${run}` }), answer('ok'));
    const saved = (await api('emp', 'post', `/copilot/proposals/${claim.id}/confirm`).expect(200)).body;
    expect(saved).toMatchObject({ status: 'confirmed', ref: 'Draft claim' });
    const c = await inA(async (tx) => tx.expenseClaim.findFirst({ where: { id: (await proposal(claim.id)).resultId! } }));
    expect(c).toMatchObject({ employeeId: ids.empEmp, status: 'draft', createdBy: users.emp });
  });

  it('only the person: another person, HR, another company or an acting session cannot confirm, cancel or edit it', async () => {
    const [card] = await prepare('emp', tool('expense.draft_claim', { title: 'Taxi' }), answer('ok'));
    for (const who of ['mgr', 'hr', 'adminB'] as const) {
      await api(who, 'post', `/copilot/proposals/${card.id}/confirm`).expect(404);
      await api(who, 'post', `/copilot/proposals/${card.id}/cancel`).expect(404);
    }
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.emp}`).expect(200)).body.accessToken as string;
    await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`, acting).expect(403);
    await api('emp', 'post', '/copilot/proposals/not-a-uuid/confirm').expect(400);
    expect((await proposal(card.id)).status).toBe('proposed');
  });

  it('a payload changed after signing is refused (409), marked failed, and nothing is created', async () => {
    const [card] = await prepare('emp', tool('leave.apply', { type: 'CL', from: d(40), to: d(40) }), answer('ok'));
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      const p = await tx.copilotProposal.findUniqueOrThrow({ where: { id: card.id } });
      await tx.copilotProposal.update({ where: { id: card.id }, data: { payload: { ...(p.payload as object), to: d(49) } } });
    });
    expect((await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(409)).body.message).toMatch(/changed after it was prepared/);
    expect((await proposal(card.id)).status).toBe('failed');
    expect(await inA((tx) => tx.leaveRequest.count({ where: { organizationId: org.A.id, fromOn: new Date(`${d(40)}T00:00:00Z`) } }))).toBe(0);
    expect((await copilotAudits()).filter((a) => a.action === 'copilot.failed' && a.entityId === card.id)).toHaveLength(1);
  });

  it('expiry: shown expired once 15 minutes pass, confirm is 410; the nightly sweep marks the rest expired', async () => {
    const back = async (id: string) =>
      tenantPrisma.forTenant(SUPER, async (tx) => {
        const p = await tx.copilotProposal.findUniqueOrThrow({ where: { id } });
        const expiresAt = new Date(Date.now() - 60_000);
        // Re-signed by the server's own signer, so only the time differs.
        await tx.copilotProposal.update({ where: { id }, data: { expiresAt, signature: sign({ ...p, expiresAt }) } });
      });
    const [a, b] = await prepare('emp', tool('expense.draft_claim', { title: 'Lunch' }), tool('expense.draft_claim', { title: 'Dinner' }), answer('ok'));
    await back(a.id);
    await back(b.id);
    const shown = (await api('emp', 'get', '/copilot').expect(200)).body.conversation.messages.at(-1).proposals as Card[];
    expect(shown.map((p) => p.status)).toEqual(['expired', 'expired']);
    expect((await api('emp', 'post', `/copilot/proposals/${a.id}/confirm`).expect(410)).body.message).toMatch(/expired/);
    expect((await proposal(a.id)).status).toBe('expired');
    expect((await api('emp', 'post', `/copilot/proposals/${b.id}/cancel`).expect(409)).body.message).toMatch(/expired/);
    const swept = await copilot.sweep();
    expect(swept.expired).toBeGreaterThanOrEqual(1);
    expect((await proposal(b.id)).status).toBe('expired');
    expect((await copilotAudits()).filter((x) => x.action === 'copilot.expired').map((x) => x.entityId)).toEqual(expect.arrayContaining([a.id, b.id]));
  });

  it('cancel and edit close it (edit says where the app form is); neither can be confirmed after', async () => {
    const [x, y] = await prepare('emp', tool('attendance.regularise', { on: d(-2), kind: 'missed_in', in: '09:30', reason: 'Forgot to punch in' }), tool('expense.draft_claim', { title: 'Hotel' }), answer('ok'));
    expect((await api('emp', 'post', `/copilot/proposals/${x.id}/edit`).expect(200)).body).toMatchObject({ status: 'edited', href: `/yx/time/attendance?request=regularise&copilot=${x.id}` });
    // The form reads the card's values from the API (the person's own, only once sent to the app), never the address.
    expect((await api('emp', 'get', `/copilot/proposals/${x.id}/draft`).expect(200)).body).toEqual({ tool: 'attendance.regularise', payload: { on: d(-2), kind: 'missed_in', inMinute: 570, reason: 'Forgot to punch in' } });
    await api('mgr', 'get', `/copilot/proposals/${x.id}/draft`).expect(404);
    await api('emp', 'get', `/copilot/proposals/${y.id}/draft`).expect(404);
    expect((await api('emp', 'post', `/copilot/proposals/${y.id}/cancel`).expect(200)).body).toMatchObject({ status: 'cancelled', href: null });
    expect((await api('emp', 'post', `/copilot/proposals/${x.id}/confirm`).expect(409)).body.message).toMatch(/opened in the app/);
    expect((await api('emp', 'post', `/copilot/proposals/${y.id}/confirm`).expect(409)).body.message).toMatch(/cancelled/);
    await api('emp', 'post', `/copilot/proposals/${y.id}/edit`).expect(409);
  });

  it('the app refuses at confirm (the day is taken meanwhile): failed with its reason, shown on the card, audited', async () => {
    const [card] = await prepare('emp', tool('leave.apply', { type: 'Casual leave', from: d(30), to: d(30) }), answer('ok'));
    await api('emp', 'post', '/time/me/leave').send({ leaveTypeId: ids.CL, from: d(30), to: d(30), reason: 'Booked in the app' }).expect(201);
    const out = (await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(200)).body;
    expect(out).toMatchObject({ status: 'failed', reason: expect.any(String), message: null });
    expect(out.reason.length).toBeGreaterThan(5);
    expect(await inA((tx) => tx.leaveRequest.count({ where: { organizationId: org.A.id, employeeId: ids.empEmp, fromOn: new Date(`${d(30)}T00:00:00Z`) } }))).toBe(1);
  });

  it('a bad request is refused at prepare (no card): an unknown type, a desk the person cannot use, a blocked leave', async () => {
    const cards = await prepare('emp', tool('leave.apply', { type: 'Space leave', from: d(50), to: d(50) }), tool('request.raise', { desk: 'Payroll desk', subject: 'Payslip question', description: 'Where is my payslip?' }), tool('leave.apply', { type: 'CL', from: d(60), to: d(90) }), answer('I could not prepare those.'));
    expect(cards).toEqual([]);
    expect(fake.prompts[1]).toContain('no leave type called');
    expect(fake.prompts[2]).toContain('no help desk called');
  });

  it('never approve, pay, file or change pay: such tools are refused; at most 3 prepared actions in one answer', async () => {
    const none = await prepare('emp', tool('leave.approve', { id: ids.waiting }), tool('payroll.run'), tool('expense.pay', { id: randomUUID() }), tool('compensation.change'), answer('I cannot.'));
    expect(none).toEqual([]);
    const turn = (await copilotAudits()).filter((a) => a.action === 'copilot.turn').at(-1)!;
    expect(turn.metadata.refused).toEqual(['unknown', 'unknown', 'unknown', 'unknown']);
    const four = await prepare('emp', ...['a', 'b', 'c', 'd'].map((t) => tool('expense.draft_claim', { title: `Claim ${t}` })), answer('ok'));
    expect(four).toHaveLength(3);
    expect(fake.prompts[4]).toContain('at most 3 prepared actions');
  });

  it('a switched-off module: its action is not offered, and a card prepared before is refused at confirm', async () => {
    const [card] = await prepare('emp', tool('leave.apply', { type: 'CL', from: d(70), to: d(70) }), answer('ok'));
    await inA((tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'org.modules.off', value: 'time' } }));
    try {
      const none = await prepare('emp', tool('leave.apply', { type: 'CL', from: d(71), to: d(71) }), answer('ok'));
      expect(none).toEqual([]);
      expect(fake.prompts[0]).not.toContain('- leave.apply:');
      expect((await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(409)).body.message).toMatch(/switched this part of YukthiX off/);
      expect((await proposal(card.id)).status).toBe('proposed');
    } finally {
      await inA((tx) => tx.setting.deleteMany({ where: { key: 'org.modules.off', scopeType: 'tenant' } }));
    }
  });

  it('the copilot switched off: confirm is refused and nothing runs', async () => {
    const [card] = await prepare('emp', tool('expense.draft_claim', { title: 'Parking' }), answer('ok'));
    await setting('copilot.enabled', 'off').expect(200);
    try {
      await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(409);
      expect((await proposal(card.id)).status).toBe('proposed');
    } finally {
      await setting('copilot.enabled', 'on').expect(200);
    }
  });

  it('PLT-48: the agent actions log needs audit.view; it lists who confirmed what and what happened, never the words', async () => {
    await api('emp', 'get', '/copilot/actions').expect(403);
    await api('mgr', 'get', '/copilot/actions').expect(403);
    const rows = (await api('admin', 'get', '/copilot/actions').expect(200)).body.rows as { person: string; action: string; confirmation: string; result: string; channel: string; undoable: boolean }[];
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ person: `emp ${run}`, action: `Apply leave: Leave ${d(20)} to ${d(21)}`, confirmation: 'Confirmed', result: 'Done', channel: 'Web', undoable: false }),
        expect.objectContaining({ action: 'Withdraw leave: Leave request withdrawn', result: 'Done' }),
        expect.objectContaining({ confirmation: 'Confirmed', result: 'Failed' }),
        expect.objectContaining({ confirmation: 'Cancelled', result: 'Not run' }),
        expect.objectContaining({ confirmation: 'Sent to app', result: 'Not run' }),
        expect.objectContaining({ confirmation: 'Expired', result: 'Not run' }),
      ]),
    );
    // Another company sees none of them.
    expect((await api('adminB', 'get', '/copilot/actions').expect(200)).body.rows).toEqual([]);
    // No reason, subject, description or claim title the person typed is in any copilot audit row.
    expect(JSON.stringify(await copilotAudits())).not.toContain(run);
  });

  it('review 1: the raise card shows the whole description, exactly what is sent; longer than the limit is refused', async () => {
    const long = `Line one ${run}. ` + 'The light over desk 4 flickers all day. '.repeat(40);
    const [card] = await prepare('emp', tool('request.raise', { desk: 'Facilities', subject: 'Light flickers', description: long.trim() }), answer('ok'));
    const shown = card.changes.find((c) => c.field === 'Description')!.value;
    expect(shown).toBe(long.trim());
    expect(((await proposal(card.id)).payload as { description: string }).description).toBe(shown);
    const none = await prepare('emp', tool('request.raise', { desk: 'Facilities', subject: 'Too long', description: 'x'.repeat(2001) }), answer('ok'));
    expect(none).toEqual([]);
  });

  it('review 2: the agent actions log is for whole-company audit readers; an entity-only auditor is refused', async () => {
    expect((await api('aud', 'get', '/copilot/actions').expect(403)).body.message).toMatch(/whole company/);
    await api('admin', 'get', '/copilot/actions').expect(200);
  });

  it('item 9: the log pages (total, page, size) and keeps a date range; a bad page, size or range is refused', async () => {
    await prepare('emp', tool('expense.draft_claim', { title: `Paged ${run}` }), answer('ok'));
    const all = (await api('admin', 'get', '/copilot/actions?pageSize=100').expect(200)).body;
    expect(all.total).toBeGreaterThanOrEqual(1);
    const first = (await api('admin', 'get', '/copilot/actions?page=1&pageSize=10').expect(200)).body;
    expect(first).toMatchObject({ page: 1, pageSize: 10, total: all.total });
    expect(first.rows.length).toBe(Math.min(10, all.total));
    const past = all.total + 10;
    expect((await api('admin', 'get', `/copilot/actions?page=${Math.ceil(past / 10)}&pageSize=10`).expect(200)).body.rows).toEqual([]);
    // A range in the past has none of this run's rows; one around now has them.
    expect((await api('admin', 'get', '/copilot/actions?from=2000-01-01T00:00:00Z&to=2000-01-02T00:00:00Z').expect(200)).body).toMatchObject({ total: 0, rows: [] });
    const now = Date.now();
    const around = (await api('admin', 'get', `/copilot/actions?from=${new Date(now - 3_600_000).toISOString()}&to=${new Date(now + 60_000).toISOString()}&pageSize=100`).expect(200)).body;
    expect(around.total).toBeGreaterThanOrEqual(1);
    await api('admin', 'get', '/copilot/actions?page=0').expect(400);
    await api('admin', 'get', '/copilot/actions?pageSize=500').expect(400);
    await api('admin', 'get', '/copilot/actions?from=yesterday').expect(400);
    expect((await api('admin', 'get', `/copilot/actions?from=${new Date(now).toISOString()}&to=${new Date(now - 86_400_000).toISOString()}`).expect(400)).body.message).toMatch(/after its end/);
  });

  it('review 3: a confirm stuck running is failed by the sweep (result unknown, audited) and then deleted with its chat', async () => {
    const [card] = await prepare('emp', tool('expense.draft_claim', { title: 'Stuck' }), answer('ok'));
    const at = new Date(Date.now() - 2 * 3_600_000);
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      const p = await tx.copilotProposal.findUniqueOrThrow({ where: { id: card.id } });
      await tx.copilotProposal.update({ where: { id: card.id }, data: { status: 'running', expiresAt: at, signature: sign({ ...p, expiresAt: at }) } });
    });
    // A newer running one (within the hour) is left alone.
    const [fresh] = await prepare('emp', tool('expense.draft_claim', { title: 'Running now' }), answer('ok'));
    await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.update({ where: { id: fresh.id }, data: { status: 'running' } }));
    const swept = await copilot.sweep();
    expect(swept.stuck).toBeGreaterThanOrEqual(1);
    expect(await proposal(card.id)).toMatchObject({ status: 'failed', reason: expect.stringMatching(/not known/) });
    expect((await proposal(fresh.id)).status).toBe('running');
    expect((await copilotAudits()).some((a) => a.action === 'copilot.failed' && a.entityId === card.id)).toBe(true);
    const chat = (await proposal(card.id)).conversationId!;
    await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotConversation.delete({ where: { id: chat } }));
    await copilot.sweep();
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.count({ where: { id: card.id } }))).toBe(0);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.update({ where: { id: fresh.id }, data: { status: 'failed' } }));
  });

  it('review 4: the leave card names who it goes to; copilot.confirmed links to the module record', async () => {
    const [card] = await prepare('emp', tool('leave.apply', { type: 'CL', from: d(80), to: d(80) }), answer('ok'));
    expect(card.changes).toEqual(expect.arrayContaining([{ field: 'Approver', value: `mgr ${run}` }]));
    expect(card.changes.map((c: { field: string }) => c.field).slice(0, 2)).toEqual(['Dates', 'Leave type']);
    await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(200);
    const resultId = (await proposal(card.id)).resultId!;
    const confirmed = (await copilotAudits()).find((a) => a.action === 'copilot.confirmed' && a.entityId === card.id)!;
    expect(confirmed.metadata).toMatchObject({ tool: 'leave.apply', resultId });
    expect(await leaveOf(resultId)).toMatchObject({ employeeId: ids.empEmp });
  });

  it('review 5: a card changed after signing (what the person saw) is refused like a changed payload', async () => {
    const [card] = await prepare('emp', tool('expense.draft_claim', { title: 'Shown title' }), answer('ok'));
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      const p = await tx.copilotProposal.findUniqueOrThrow({ where: { id: card.id } });
      await tx.copilotProposal.update({ where: { id: card.id }, data: { preview: { ...(p.preview as object), title: 'Something else' } } });
    });
    await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(409);
    expect((await proposal(card.id)).status).toBe('failed');
  });

  it('review 6: deleting a chat cancels its open cards (audited) and deletes them; another person cannot delete it', async () => {
    const [card] = await prepare('emp', tool('expense.draft_claim', { title: 'Will go' }), answer('ok'));
    const chat = (await proposal(card.id)).conversationId!;
    await api('mgr', 'delete', `/copilot/conversations/${chat}`).expect(404);
    await api('emp', 'delete', `/copilot/conversations/${chat}`).expect(200);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.count({ where: { id: card.id } }))).toBe(0);
    expect((await copilotAudits()).some((a) => a.action === 'copilot.cancelled' && a.entityId === card.id)).toBe(true);
  });

  it('review 7: a fix for a day not yet started is refused at prepare (no card); a past day gets one', async () => {
    const none = await prepare('emp', tool('attendance.regularise', { on: d(3), kind: 'full_day', reason: 'Working from a client site' }), answer('ok'));
    expect(none).toEqual([]);
    expect(fake.prompts[1]).toContain('once it has started');
    const [card] = await prepare('emp', tool('attendance.regularise', { on: d(-3), kind: 'full_day', reason: 'Working from a client site' }), answer('ok'));
    expect(card.status).toBe('proposed');
  });

  it('Edit pre-fills the app form from the card (through the API, never the address), for each action', async () => {
    const cards = await prepare('emp', tool('leave.apply', { type: 'CL', from: d(90), to: d(91), reason: 'Trip' }), tool('request.raise', { desk: 'Facilities', subject: 'Fan noise', description: 'The fan is loud' }), tool('expense.draft_claim', { title: 'Taxi to airport' }), answer('ok'));
    const hrefs = [];
    for (const c of cards) hrefs.push((await api('emp', 'post', `/copilot/proposals/${c.id}/edit`).expect(200)).body.href as string);
    expect(hrefs).toEqual([`/yx/time/leave?copilot=${cards[0].id}`, `/yx/desk/help?new=1&copilot=${cards[1].id}`, `/yx/expenses?new=1&copilot=${cards[2].id}`]);
    for (const h of hrefs) expect(h).not.toMatch(/Trip|Fan|Taxi/);
    expect((await api('emp', 'get', `/copilot/proposals/${cards[0].id}/draft`).expect(200)).body).toEqual({ tool: 'leave.apply', payload: { leaveTypeId: ids.CL, from: d(90), to: d(91), reason: 'Trip' } });
    expect((await api('emp', 'get', `/copilot/proposals/${cards[1].id}/draft`).expect(200)).body.payload).toEqual({ deskId: ids.desk, subject: 'Fan noise', description: 'The fan is loud' });
    expect((await api('emp', 'get', `/copilot/proposals/${cards[2].id}/draft`).expect(200)).body.payload).toEqual({ title: 'Taxi to airport' });
    await api('adminB', 'get', `/copilot/proposals/${cards[2].id}/draft`).expect(404);
  });
  // ---------------------------------------------------------------- part 3: phone and chat (PLT-47; answers 3098, 3105)

  it('part 3, phone: a card asked from the phone confirms and cancels like the web; the log says Mobile', async () => {
    script(tool('leave.apply', { type: 'Casual leave', from: d(60), to: d(60) }), tool('expense.draft_claim', { title: 'Phone cab' }), answer('ok'));
    const out = (await api('emp', 'post', '/copilot/ask').send({ question: 'Leave on that day please', channel: 'phone' }).expect(200)).body;
    const [leave, claim] = out.conversation.messages.at(-1).proposals as Card[];
    expect((await proposal(leave.id)).channel).toBe('phone');
    expect((await api('emp', 'post', `/copilot/proposals/${leave.id}/confirm`).expect(200)).body).toMatchObject({ status: 'confirmed' });
    expect(await leaveOf((await proposal(leave.id)).resultId!)).toMatchObject({ employeeId: ids.empEmp, status: 'pending' });
    expect((await api('emp', 'post', `/copilot/proposals/${claim.id}/cancel`).expect(200)).body).toMatchObject({ status: 'cancelled' });
    await api('emp', 'post', `/copilot/proposals/${claim.id}/confirm`).expect(409);
    const audits = await copilotAudits();
    expect(audits.find((a) => a.action === 'copilot.confirmed' && a.entityId === leave.id)?.metadata.channel).toBe('phone');
    expect(audits.find((a) => a.action === 'copilot.turn' && a.metadata.channel === 'phone')).toBeTruthy();
    const rows = (await api('admin', 'get', '/copilot/actions').expect(200)).body.rows as { action: string; channel: string; confirmation: string }[];
    expect(rows.filter((r) => r.channel === 'Mobile').map((r) => r.confirmation)).toEqual(expect.arrayContaining(['Confirmed', 'Cancelled']));
    // Negative: the browser cannot claim to be a chat app.
    await api('emp', 'post', '/copilot/ask').send({ question: 'Leave please', channel: 'teams' }).expect(400);
  });

  it('part 3, phone: an expired or changed card is refused, and nothing is created', async () => {
    script(tool('leave.apply', { type: 'CL', from: d(62), to: d(62) }), tool('leave.apply', { type: 'CL', from: d(63), to: d(63) }), answer('ok'));
    const [late, changed] = (await api('emp', 'post', '/copilot/ask').send({ question: 'Two days off', channel: 'phone' }).expect(200)).body.conversation.messages.at(-1).proposals as Card[];
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      const p = await tx.copilotProposal.findUniqueOrThrow({ where: { id: late.id } });
      const expiresAt = new Date(Date.now() - 60_000);
      await tx.copilotProposal.update({ where: { id: late.id }, data: { expiresAt, signature: sign({ ...p, expiresAt }) } });
      const q = await tx.copilotProposal.findUniqueOrThrow({ where: { id: changed.id } });
      await tx.copilotProposal.update({ where: { id: changed.id }, data: { payload: { ...(q.payload as object), to: d(69) } } });
    });
    await api('emp', 'post', `/copilot/proposals/${late.id}/confirm`).expect(410);
    expect((await api('emp', 'post', `/copilot/proposals/${changed.id}/confirm`).expect(409)).body.message).toMatch(/changed after it was prepared/);
    for (const day0 of [d(62), d(63)]) expect(await inA((tx) => tx.leaveRequest.count({ where: { organizationId: org.A.id, fromOn: new Date(`${day0}T00:00:00Z`) } }))).toBe(0);
  });

  it('part 3, chat: only chat-safe tools are offered; the card is neutral and confirmed in the app, as the person', async () => {
    script(tool('attendance.regularise', { date: d(-2), kind: 'full_day', reason: 'x' }), tool('leave.apply', { type: 'Casual leave', from: d(65), to: d(66) }), answer('Your casual leave is ready.'));
    const reply = await copilot.askInChat({ organizationId: org.A.id, userId: users.emp }, 'teams', 'Leave on those two days');
    // The model was never told about the action that is not chat-safe, and its try was refused.
    expect(fake.prompts[0]).toContain('leave.apply');
    expect(fake.prompts[0]).not.toContain('attendance.regularise');
    const sent = JSON.stringify(reply.payload);
    expect(reply.channel).toBe('teams');
    expect(sent).toContain('Leave request, 2 days');
    expect(sent).toContain('/yx/home?ask=1');
    expect(sent).not.toMatch(/Casual|casual/);
    const turn = (await copilotAudits()).filter((a) => a.action === 'copilot.turn').at(-1)!;
    expect(turn.metadata).toMatchObject({ channel: 'teams', refused: ['attendance.regularise'] });
    const card = await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.findFirstOrThrow({ where: { userId: users.emp, channel: 'teams' }, orderBy: { createdAt: 'desc' } }));
    expect(card.tool).toBe('leave.apply');
    // The person opens the app and confirms it there, in their own session.
    expect((await api('emp', 'post', `/copilot/proposals/${card.id}/confirm`).expect(200)).body).toMatchObject({ status: 'confirmed' });
    // Another company cannot touch it.
    await api('adminB', 'post', `/copilot/proposals/${card.id}/confirm`).expect(404);
  });

  it('part 3, chat: a card for an action that is not chat-safe is never run, even if one is found; a stranger gets nothing', async () => {
    const id = randomUUID();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const payload = { title: `Slipped in ${run}` };
    const preview = { title: 'Draft claim', changes: [], dataUsed: [] };
    // Written as the platform (the owner-only rule lets only the person or the platform write it).
    await tenantPrisma.forTenant(SUPER, (tx) => tx.copilotProposal.create({ data: { id, organizationId: org.A.id, userId: users.emp, tool: 'expense.draft_claim', channel: 'slack', payload, preview, expiresAt, signature: sign({ id, organizationId: org.A.id, userId: users.emp, tool: 'expense.draft_claim', payload, preview, expiresAt }) } }));
    expect((await api('emp', 'post', `/copilot/proposals/${id}/confirm`).expect(409)).body.message).toMatch(/only in the app/);
    expect((await proposal(id)).status).toBe('failed');
    expect(await inA((tx) => tx.expenseClaim.count({ where: { organizationId: org.A.id, title: payload.title } }))).toBe(0);
    // A chat link to someone of another company, or no one active, answers nothing about anyone.
    script(answer('should not be asked'));
    const stranger = await copilot.askInChat({ organizationId: org.B.id, userId: users.emp }, 'whatsapp', 'my leave?');
    expect(JSON.stringify(stranger.payload)).toMatch(/Open YukthiX/);
    expect(fake.prompts).toHaveLength(0);
  });
});
