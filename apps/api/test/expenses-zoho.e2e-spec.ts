import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { ExpenseSavedReminders } from '../src/expenses/saved-reminders';
import type Redis from 'ioredis';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { LOGIN_PROTECTION_REDIS } from '../src/auth/login-protection.service';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';

// Expenses from the Zoho Expense hands-on (answers 3303 and 3313) end to end against the real database (forced RLS,
// the app role). Every item is off by default behind a company setting; each test turns its setting on and back off.
process.env.EXPENSE_OCR_ADAPTER = 'dev-fake';
process.env.SD_SCANNER = 'dev-fake';

describe('Expenses: Zoho hands-on items (answers 3303, 3313)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'adminA' | 'adminB' | 'head' | 'mgr' | 'ravi' | 'sita' | 'fin';
  const users = {} as Record<Who, string>;
  const token = {} as Record<Who, string>;
  const emp = {} as Record<string, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) => request(server())[method](`/api/v1/expenses${path}`).set('Authorization', `Bearer ${token[who]}`);
  const decide = (who: Who, taskId: string) => request(server()).post(`/api/v1/workflow/approvals/tasks/${taskId}/decide`).set('Authorization', `Bearer ${token[who]}`).send({ decision: 'approve' });
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const d = (n: number) => new Date(new Date(`${today}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const lastMonth = (() => {
    const [y, m] = today.slice(0, 7).split('-').map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  })();
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const png = () => Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), Buffer.from(randomUUID())]);
  type Line = { id: string; version: number; hasReceipt: boolean; receiptType: 'image' | 'pdf' | null };
  type Claim = { id: string; version: number; status: string; lines: Line[]; flags: { kind: string }[] };
  type TeamRow = { id: string; person: string; status: string; overLimit: number; canOpen: boolean; claimedTotal: string };
  const clean = async () => {
    for (let i = 0; i < 60 && (await inA((tx) => tx.file.count({ where: { organizationId: org.A.id, scanStatus: 'pending' } }))); i++) await new Promise((r) => setTimeout(r, 150));
  };
  const bill = async (who: Who, claimId: string, name: string, body: Record<string, unknown>) => {
    const c = (await api(who, 'post', `/claims/${claimId}/receipts`).attach('file', png(), { filename: name, contentType: 'image/png' }).expect(201)).body as Claim;
    const l = c.lines[c.lines.length - 1];
    return (await api(who, 'put', `/claims/${claimId}/lines/${l.id}`).send({ payMode: 'personal', ...body, version: l.version }).expect(200)).body as Claim;
  };
  const setting = (key: string, value: string) => request(server()).put('/api/v1/org/settings').set('Authorization', `Bearer ${token.adminA}`).send({ key, scopeType: 'tenant', value });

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
    const redis = moduleRef.get<Redis>(LOGIN_PROTECTION_REDIS);
    const ipKeys = await redis.keys('auth:otp:ip:*');
    if (ipKeys.length) await redis.del(...ipKeys);

    planId = (await prisma.plan.create({ data: { name: `expzh-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `ExpZh Org ${k}`, slug: `expzh-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string[] | null][] = [
      ['adminA', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['head', 'A', 'panel', []],
      ['mgr', 'A', 'panel', []],
      ['ravi', 'A', 'panel', []],
      ['sita', 'A', 'panel', []],
      ['fin', 'A', 'panel', ['expense.payout.manage', 'expense.finance.review']],
    ];
    for (const [who, k, role, keys] of roster) {
      const o = org[k].id;
      const at = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
      const permissionProfileId = keys ? (await at((tx) => tx.permissionProfile.create({ data: { organizationId: o, name: `${who}-${run}`, permissionsJson: JSON.stringify(keys) } }))).id : null;
      users[who] = (await at((tx) => tx.user.create({ data: { organizationId: o, email: `${who}@expzh-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@expzh-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const x = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...x, name: 'Sea Foods Pvt Ltd', shortName: `SF${run.slice(0, 4).toUpperCase()}`, isDefault: true } })).id;
      ids.mum = (await tx.location.create({ data: { ...x, legalEntityId: ids.entity, name: 'Mumbai', code: 'MUM', address: {}, country: 'IN', state: 'IN-MH', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...x, id: deptId, name: 'Sales', code: 'SAL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...x, name: 'Executive', code: 'EX' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...x, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const hire = async (who: Who, given: string, code: string, manager: string | null) =>
      (await request(server()).post('/api/v1/people/employees').set('Authorization', `Bearer ${token.adminA}`).send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: given, familyName: run, employeeCode: code, joinedOn: '2026-04-06', userId: users[who], workEmail: `${who}@expzh-${run}.test`, assignment: { locationId: ids.mum, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: manager } }).expect(201)).body.id as string;
    emp.head = await hire('head', 'Arun', 'SF-001', null);
    emp.mgr = await hire('mgr', 'Divya', 'SF-002', emp.head);
    emp.ravi = await hire('ravi', 'Neha', 'SF-003', emp.mgr);
    emp.sita = await hire('sita', 'Sita', 'SF-004', emp.mgr);
    emp.fin = await hire('fin', 'Meena', 'SF-006', emp.head);
    await api('adminA', 'post', '/setup/from-starter').expect(201);
    await api('adminA', 'post', '/fx-rates').send({ rows: [{ base: 'AED', quote: 'INR', rateDate: d(-6), rate: '22.75' }] }).expect(201);
    expect((await setting('expense.finance_audit', 'all')).status).toBe(200);
  }, 180_000);

  afterAll(async () => {
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      for (const k of ['A', 'B'] as const) await tx.organization.delete({ where: { id: org[k].id } }).catch(() => undefined);
    });
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  /** A draft claim with one self-declared meal (no receipt needed under 500). */
  const meal = async (who: Who, title: string, body: Record<string, unknown> = {}) => {
    const c = (await api(who, 'post', '/claims').send({ title: `${title} ${randomUUID().slice(0, 4)}`, ...body }).expect(201)).body as Claim;
    return (await api(who, 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-2), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true }).expect(201)).body as Claim;
  };
  const send = async (who: Who, c: Claim) => (await api(who, 'post', `/claims/${c.id}/submit`).send({ version: c.version }).expect(200)).body as Claim;

  it('answer 3303 (1): withdraw after the first approval: allowed by default; blocked once the company says so', async () => {
    const twoSteps = async () => {
      const c = await send('ravi', await meal('ravi', 'Lunch'));
      await api('mgr', 'post', `/claims/${c.id}/decide`).send({ decision: 'approve' }).expect(200);
      return (await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as Omit<Claim, 'lines'> & { can: { withdraw: boolean; withdrawLocked: boolean } };
    };
    // Default (allowed): still with finance after the manager's approval, the employee withdraws it.
    const a = await twoSteps();
    expect(a).toMatchObject({ status: 'submitted', can: { withdraw: true, withdrawLocked: false } });
    expect((await api('ravi', 'post', `/claims/${a.id}/withdraw`).expect(200)).body.status).toBe('draft');
    // Blocked: refused (409) with the reason, and the view says so; before any approval it still withdraws.
    expect((await setting('expense.claim.withdraw_after_approval', 'blocked')).status).toBe(200);
    try {
      const b = await twoSteps();
      expect(b.can).toMatchObject({ withdraw: false, withdrawLocked: true });
      expect((await api('ravi', 'post', `/claims/${b.id}/withdraw`).expect(409)).body.message).toMatch(/already approved this claim/);
      const fresh = await send('ravi', await meal('ravi', 'Lunch'));
      expect((await api('ravi', 'post', `/claims/${fresh.id}/withdraw`).expect(200)).body.status).toBe('draft');
      await setting('expense.claim.withdraw_after_approval', 'sometimes').expect(400);
    } finally {
      await setting('expense.claim.withdraw_after_approval', 'allowed').expect(200);
    }
  });

  it('answer 3303 (2): a trip claim line outside the trip dates is flagged only when the company turned it on, with its grace days', async () => {
    const job = await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.ravi }, select: { id: true, legalEntityId: true } }));
    const trip = await inA((tx) => tx.trip.create({ data: { organizationId: org.A.id, employeeId: emp.ravi, employmentId: job.id, legalEntityId: job.legalEntityId, purpose: 'Pune plant visit', fromOn: new Date(`${d(-10)}T00:00:00Z`), toOn: new Date(`${d(-6)}T00:00:00Z`), currency: 'INR', status: 'approved' } }));
    ids.trip = trip.id;
    const c = await meal('ravi', 'Pune', { tripId: trip.id });
    const kinds = async () => ((await api('ravi', 'post', `/claims/${c.id}/check`).expect(200)).body.flags as { kind: string }[]).map((f) => f.kind);
    // Off by default: the line four days after the trip is not flagged.
    expect(await kinds()).not.toContain('outside_trip');
    try {
      await setting('expense.trip.date_grace_days', '1').expect(200);
      const flags = (await api('ravi', 'post', `/claims/${c.id}/check`).expect(200)).body.flags as { kind: string; detail: string }[];
      expect(flags.find((f) => f.kind === 'outside_trip')?.detail).toBe(`Line 1 is dated ${d(-2)}, outside the trip (${d(-10)} to ${d(-6)}, 1 day either side allowed).`);
      // Seven grace days cover it: no flag.
      await setting('expense.trip.date_grace_days', '7').expect(200);
      expect(await kinds()).not.toContain('outside_trip');
      await setting('expense.trip.date_grace_days', '5').expect(400);
    } finally {
      await setting('expense.trip.date_grace_days', 'off').expect(200);
    }
  });

  it('answer 3303 (4): an old bill goes to the finance check by default; with "refused" the claim cannot be sent', async () => {
    const old = async () => {
      const c = (await api('ravi', 'post', '/claims').send({ title: `Old lunch ${randomUUID().slice(0, 4)}` }).expect(201)).body as Claim;
      return (await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-70), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true }).expect(201)).body as Claim;
    };
    // Default (60 days, finance check): flagged, and it still goes.
    const a = await old();
    const r = (await api('ravi', 'post', `/claims/${a.id}/check`).expect(200)).body as { blockers: { text: string }[]; flags: { kind: string }[] };
    expect(r.flags.map((f) => f.kind)).toContain('old_receipt');
    expect(r.blockers).toEqual([]);
    try {
      await setting('expense.claim_window_days', 'refuse_60').expect(200);
      const b = await old();
      const res = await api('ravi', 'post', `/claims/${b.id}/submit`).send({ version: b.version }).expect(400);
      expect(res.body.blockers[0].text).toBe("Line 1: the bill is more than 60 days old; your company does not accept bills that old.");
      expect(((await api('ravi', 'post', `/claims/${b.id}/check`).expect(200)).body.flags as { kind: string }[]).map((f) => f.kind)).not.toContain('old_receipt');
      // A recent bill under "refused" still goes.
      expect((await send('ravi', await meal('ravi', 'Lunch'))).status).toBe('submitted');
      await setting('expense.claim_window_days', 'refuse_45').expect(400);
    } finally {
      await setting('expense.claim_window_days', '60').expect(200);
    }
  });

  it('answer 3303 (9): a category that asks for a description blocks a bill without one; with one it goes; other categories are not asked', async () => {
    const cats = (await api('adminA', 'get', '/categories').expect(200)).body as { id: string; code: string; descriptionRequired: boolean; version: number }[];
    const meals = cats.find((x) => x.code === 'meals')!;
    expect(meals.descriptionRequired).toBe(false);
    const { id, descriptionRequired: _d, ...rest } = meals as typeof meals & Record<string, unknown>;
    const put = (on: boolean, version: number) => api('adminA', 'put', `/categories/${id}`).send({ ...rest, starterKey: undefined, shownName: undefined, descriptionRequired: on, version }).expect(200);
    const saved = (await put(true, meals.version)).body as { version: number; descriptionRequired: boolean };
    expect(saved.descriptionRequired).toBe(true);
    try {
      const c = await meal('ravi', 'Lunch');
      const res = await api('ravi', 'post', `/claims/${c.id}/submit`).send({ version: c.version }).expect(400);
      expect(res.body.blockers[0].text).toBe('Line 1: your company asks for a description on every Meals bill. Say what it was for.');
      const withWords = (await api('ravi', 'post', '/claims').send({ title: 'Lunch with words' }).expect(201)).body as Claim;
      const w = (await api('ravi', 'post', `/claims/${withWords.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-2), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true, description: 'Team lunch after the audit' }).expect(201)).body as Claim;
      expect((await send('ravi', w)).status).toBe('submitted');
      // Another category is not asked.
      const other = (await api('ravi', 'post', '/claims').send({ title: 'Cab' }).expect(201)).body as Claim;
      const o = (await api('ravi', 'post', `/claims/${other.id}/lines`).send({ categoryCode: 'local_conveyance', spentOn: d(-2), merchant: 'Cab', amount: '200.00', payMode: 'personal', selfDeclared: true }).expect(201)).body as Claim;
      expect((await send('ravi', o)).status).toBe('submitted');
    } finally {
      await put(false, saved.version);
    }
  });

  it('answer 3303 (8): names of who attended save on a category that asks; refused on one that does not', async () => {
    const cats = (await api('adminA', 'get', '/categories').expect(200)).body as ({ id: string; code: string; version: number } & Record<string, unknown>)[];
    const client = cats.find((x) => x.code === 'client_entertainment')!;
    const { id, starterKey: _s, shownName: _n, ...rest } = client;
    const put = (on: boolean, version: number) => api('adminA', 'put', `/categories/${id}`).send({ ...rest, askAttendees: on, version }).expect(200);
    const saved = (await put(true, client.version)).body as { version: number; askAttendees: boolean };
    expect(saved.askAttendees).toBe(true);
    try {
      const c = (await api('ravi', 'post', '/claims').send({ title: 'Client dinner' }).expect(201)).body as Claim;
      const withNames = (await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'client_entertainment', spentOn: d(-2), merchant: 'Grill', amount: '1800.00', payMode: 'personal', selfDeclared: true, attendees: [' Asha Rao ', 'Vikram (Acme Foods)', ''] }).expect(201)).body as Omit<Claim, 'lines'> & { lines: { id: string; attendees: string[]; version: number }[] };
      expect(withNames.lines[0].attendees).toEqual(['Asha Rao', 'Vikram (Acme Foods)']);
      // A save that leaves the names out keeps them.
      const again = (await api('ravi', 'put', `/claims/${c.id}/lines/${withNames.lines[0].id}`).send({ categoryCode: 'client_entertainment', spentOn: d(-2), merchant: 'Grill', amount: '1800.00', payMode: 'personal', selfDeclared: true, justification: 'Signing dinner', version: withNames.lines[0].version }).expect(200)).body as typeof withNames;
      expect(again.lines[0].attendees).toEqual(['Asha Rao', 'Vikram (Acme Foods)']);
      // Meals does not ask: names are refused.
      const res = await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-2), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true, attendees: ['Asha Rao'] }).expect(400);
      expect(res.body.message).toBe('Meals does not take attendees.');
    } finally {
      await put(false, saved.version);
    }
  });

  it('answer 3303 (6): a trip with less notice than asked is flagged (domestic and international apart), never blocked', async () => {
    const body = (country: string) => ({ purpose: `Visit ${randomUUID().slice(0, 4)}`, fromOn: d(3), toOn: d(5), estimate: '20000', advanceRequested: '0', bookingNeeded: false, legs: [{ fromCity: 'Mumbai', toCity: country === 'IN' ? 'Pune' : 'Dubai', country, departOn: d(3), mode: 'air', stayNights: 2 }] });
    type T = { id: string; version: number; status: string; lateNotice: { kind: string; needed: number; given: number } | null; route: unknown };
    // Off by default.
    const off = (await api('ravi', 'post', '/trips').send(body('IN')).expect(201)).body as T;
    expect(off.lateNotice).toBeNull();
    try {
      await setting('expense.trip.notice_days_domestic', '7').expect(200);
      const t = (await api('ravi', 'post', '/trips').send(body('IN')).expect(201)).body as T;
      expect(t.lateNotice).toEqual({ kind: 'domestic', needed: 7, given: 3 });
      const sent = (await api('ravi', 'post', `/trips/${t.id}/submit`).send({ version: t.version }).expect(200)).body as T & { wfRequestId?: string };
      expect(sent.status).toBe('submitted');
      const req = await inA((tx) => tx.trip.findFirstOrThrow({ where: { id: t.id }, select: { wfRequestId: true } }).then((x) => tx.wfRequest.findFirstOrThrow({ where: { id: x.wfRequestId! }, select: { summary: true } })));
      expect(JSON.stringify(req.summary)).toContain("3 days' notice; the company asks for 7 for domestic trips");
      // The international number is separate: off, so a trip abroad is not flagged.
      expect(((await api('ravi', 'post', '/trips').send(body('AE')).expect(201)).body as T).lateNotice).toBeNull();
      await setting('expense.trip.notice_days_international', '14').expect(200);
      expect(((await api('ravi', 'post', '/trips').send(body('AE')).expect(201)).body as T).lateNotice).toEqual({ kind: 'international', needed: 14, given: 3 });
      // Enough notice: nothing.
      await setting('expense.trip.notice_days_domestic', '3').expect(200);
      expect(((await api('ravi', 'post', '/trips').send(body('IN')).expect(201)).body as T).lateNotice).toBeNull();
      await setting('expense.trip.notice_days_domestic', '5').expect(400);
    } finally {
      await setting('expense.trip.notice_days_domestic', 'off').expect(200);
      await setting('expense.trip.notice_days_international', 'off').expect(200);
    }
  });

  it("answer 3303 (11): the company's forex mark-up is added to a foreign bill the employee paid at the company rate, and only there", async () => {
    type FxLine = { claimed: string; fx: { source: string; markupPct: string | null } };
    const add = async (body: Record<string, unknown>) => {
      const c = (await api('ravi', 'post', '/claims').send({ title: `Dubai ${randomUUID().slice(0, 4)}` }).expect(201)).body as Claim;
      return ((await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-2), merchant: 'Souk', payMode: 'personal', selfDeclared: true, ...body }).expect(201)).body.lines as FxLine[])[0];
    };
    // Off by default: 10 AED at 22.75.
    expect(await add({ fx: { currency: 'AED', amount: '10.00' } })).toMatchObject({ claimed: '227.50', fx: { source: 'company_table', markupPct: null } });
    try {
      await setting('expense.fx.markup_pct', '3.5').expect(200);
      expect(await add({ fx: { currency: 'AED', amount: '10.00' } })).toMatchObject({ claimed: '235.46', fx: { markupPct: '3.5' } });
      // A rate typed from the card statement already has the bank's mark-up in it.
      expect(await add({ fx: { currency: 'AED', amount: '10.00', rate: '23.00' } })).toMatchObject({ claimed: '230.00', fx: { source: 'manual', markupPct: null } });
      // The company paid it: the employee bore no mark-up.
      expect(await add({ payMode: 'company_paid', fx: { currency: 'AED', amount: '10.00' } })).toMatchObject({ claimed: '227.50', fx: { markupPct: null } });
      await setting('expense.fx.markup_pct', '7').expect(400);
    } finally {
      await setting('expense.fx.markup_pct', 'off').expect(200);
    }
  });

  it('answer 3303 (5): saved spends not yet claimed get a weekly reminder only when the company turns it on; once a week', async () => {
    const reminders = app.get(ExpenseSavedReminders);
    await api('sita', 'post', '/me/items').field('spentOn', d(-3)).field('amount', '250.00').field('merchant', 'Stationery').expect(201);
    const now = new Date();
    // Off by default: nobody is reminded.
    expect(await reminders.remindOrg(org.A.id, now)).toBe(0);
    try {
      await setting('expense.saved_items.reminder', 'weekly').expect(200);
      expect(await reminders.remindOrg(org.A.id, now)).toBe(1);
      const note = await inA((tx) => tx.userNotification.findFirst({ where: { type: 'expense.saved.reminder' }, orderBy: { createdAt: 'desc' }, select: { recipientUserId: true, linkPath: true } }));
      expect(note).toEqual({ recipientUserId: users.sita, linkPath: '/yx/expenses' });
      // Again the same week: nothing; a week later: again.
      expect(await reminders.remindOrg(org.A.id, new Date(now.getTime() + 2 * 86_400_000))).toBe(0);
      expect(await reminders.remindOrg(org.A.id, new Date(now.getTime() + 8 * 86_400_000))).toBe(1);
      await setting('expense.saved_items.reminder', 'daily').expect(400);
    } finally {
      await setting('expense.saved_items.reminder', 'off').expect(200);
    }
  });

  it('answer 3303 (3): the per diem comes from the trip legs and city tiers when turned on; once; days can go down, not up', async () => {
    const job = await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.ravi }, select: { id: true, legalEntityId: true } }));
    const trip = await inA(async (tx) => {
      const t = await tx.trip.create({ data: { organizationId: org.A.id, employeeId: emp.ravi, employmentId: job.id, legalEntityId: job.legalEntityId, purpose: 'Pune and Delhi', fromOn: new Date(`${d(-9)}T00:00:00Z`), toOn: new Date(`${d(-4)}T00:00:00Z`), currency: 'INR', status: 'approved' } });
      await tx.tripLeg.createMany({ data: [
        { organizationId: org.A.id, tripId: t.id, seq: 1, fromCity: 'Mumbai', toCity: 'Pune', country: 'IN', departOn: new Date(`${d(-9)}T00:00:00Z`), mode: 'road' },
        { organizationId: org.A.id, tripId: t.id, seq: 2, fromCity: 'Pune', toCity: 'Delhi', country: 'IN', departOn: new Date(`${d(-7)}T00:00:00Z`), mode: 'air' },
        { organizationId: org.A.id, tripId: t.id, seq: 3, fromCity: 'Delhi', toCity: 'Mumbai', country: 'IN', departOn: new Date(`${d(-4)}T00:00:00Z`), mode: 'air' },
      ] });
      return t;
    });
    type PdClaim = Omit<Claim, 'lines'> & { can: { perDiemFromTrip: boolean }; lines: { id: string; city: string; origin: string; spentOn: string; claimed: string; version: number; perDiem: { fullDays: number; maxDays: number } }[] };
    const c = (await api('ravi', 'post', '/claims').send({ title: 'Pune and Delhi', tripId: trip.id }).expect(201)).body as PdClaim;
    // Off by default: not offered, and refused.
    expect(c.can.perDiemFromTrip).toBe(false);
    expect((await api('ravi', 'post', `/claims/${c.id}/per-diem-from-trip`).expect(409)).body.message).toMatch(/not turned on per diem from trips/);
    try {
      await setting('expense.trip.per_diem_auto', 'on').expect(200);
      expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as PdClaim).can.perDiemFromTrip).toBe(true);
      // Someone else's claim: not theirs to change.
      await api('sita', 'post', `/claims/${c.id}/per-diem-from-trip`).expect(404);
      const made = (await api('ravi', 'post', `/claims/${c.id}/per-diem-from-trip`).expect(200)).body as PdClaim;
      expect(made.lines.map((l) => [l.city, l.origin, l.spentOn, l.perDiem.fullDays, l.perDiem.maxDays])).toEqual([
        ['Pune', 'trip', d(-9), 2, 2],
        ['Delhi', 'trip', d(-7), 4, 4],
      ]);
      expect(made.can.perDiemFromTrip).toBe(false);
      await api('ravi', 'post', `/claims/${c.id}/per-diem-from-trip`).expect(409);
      // Lower the Delhi days: allowed; raise them: refused.
      const delhi = made.lines[1];
      const put = (days: number, version: number) => api('ravi', 'put', `/claims/${c.id}/lines/${delhi.id}`).send({ categoryCode: 'per_diem', spentOn: delhi.spentOn, city: 'Delhi', country: 'IN', payMode: 'personal', perDiem: { fullDays: days, partialDays: 0 }, version });
      expect((await put(5, delhi.version).expect(400)).body.message).toBe('The per diem from the trip covers 4 days here; you can lower it, not raise it.');
      const lowered = (await put(3, delhi.version).expect(200)).body as PdClaim;
      expect(lowered.lines[1].perDiem).toMatchObject({ fullDays: 3, maxDays: 4 });
      // A claim with no trip is refused.
      const plain = (await api('ravi', 'post', '/claims').send({ title: 'No trip' }).expect(201)).body as Claim;
      await api('ravi', 'post', `/claims/${plain.id}/per-diem-from-trip`).expect(400);
    } finally {
      await setting('expense.trip.per_diem_auto', 'off').expect(200);
    }
  });

  it('answer 3303 (12): a rate supplement adds to the per diem; covered categories are per diem only on trips, or either per day', async () => {
    const tiers = (await api('adminA', 'get', '/tiers').expect(200)).body as { id: string; cities: string[]; country: string | null }[];
    const other = tiers.find((t) => t.country === 'IN' && !t.cities.length)!;
    // A supplement with a name but no amount is refused; then 50 % of the day rate.
    await api('adminA', 'post', '/per-diem-rates').send({ tierId: other.id, ratePerDay: '800.00', currency: 'INR', partialDayRule: 'half_after_hours', supplement: { label: 'Own stay' }, validFrom: d(-30) }).expect(400);
    await api('adminA', 'post', '/per-diem-rates').send({ tierId: other.id, ratePerDay: '800.00', currency: 'INR', partialDayRule: 'half_after_hours', supplement: { label: 'Own stay', pct: 50 }, validFrom: d(-30) }).expect(201);
    const job = await inA((tx) => tx.employment.findFirstOrThrow({ where: { employeeId: emp.ravi }, select: { id: true, legalEntityId: true } }));
    const trip = await inA((tx) => tx.trip.create({ data: { organizationId: org.A.id, employeeId: emp.ravi, employmentId: job.id, legalEntityId: job.legalEntityId, purpose: 'Nashik', fromOn: new Date(`${d(-6)}T00:00:00Z`), toOn: new Date(`${d(-5)}T00:00:00Z`), currency: 'INR', status: 'approved' } }));
    const c = (await api('ravi', 'post', '/claims').send({ title: 'Nashik', tripId: trip.id }).expect(201)).body as Omit<Claim, 'lines'> & { perDiemSupplements: string[]; lines: { claimed: string; perDiem: { supplement?: { label: string; amount: string } } }[] };
    expect(c.perDiemSupplements).toEqual(['Own stay']);
    const pd = (await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'per_diem', spentOn: d(-6), city: 'Nashik', country: 'IN', payMode: 'personal', perDiem: { fullDays: 2, partialDays: 0, supplement: true } }).expect(201)).body as typeof c;
    expect(pd.lines[0]).toMatchObject({ claimed: '2400.00', perDiem: { supplement: { label: 'Own stay', amount: '800.00' } } });
    // Without asking for it, no supplement; and a place without one refuses it.
    const plain = (await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'per_diem', spentOn: d(-6), city: 'Nashik', country: 'IN', payMode: 'personal', perDiem: { fullDays: 1, partialDays: 0 } }).expect(201)).body as typeof c;
    expect(plain.lines[1].claimed).toBe('800.00');
    await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'per_diem', spentOn: d(-6), city: 'Mumbai', country: 'IN', payMode: 'personal', perDiem: { fullDays: 1, partialDays: 0, supplement: true } }).expect(400);
    // Meals covered by the per diem.
    const cats = (await api('adminA', 'get', '/categories').expect(200)).body as ({ id: string; code: string; version: number } & Record<string, unknown>)[];
    const meals = cats.find((x) => x.code === 'meals')!;
    const { id: mealsId, starterKey: _s, shownName: _n, ...rest } = meals;
    const covered = (await api('adminA', 'put', `/categories/${mealsId}`).send({ ...rest, perDiemCovers: true, version: meals.version }).expect(200)).body as { version: number };
    try {
      await api('ravi', 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-5), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true }).expect(201);
      // Per diem only (default): the meals bill on the trip claim is refused.
      let r = (await api('ravi', 'post', `/claims/${c.id}/check`).expect(200)).body as { blockers: { text: string }[] };
      expect(r.blockers.map((b) => b.text)).toContain('Line 3: Meals on a trip is covered by the per diem. Claim the per diem instead.');
      // A meals bill on a claim without a trip is fine.
      const own = await meal('ravi', 'Lunch');
      expect(((await api('ravi', 'post', `/claims/${own.id}/check`).expect(200)).body.blockers as unknown[]).length).toBe(0);
      // Either, per day: the per diem covers that day, so the bill is refused; on a day it does not cover, the bill goes.
      await setting('expense.trip.per_diem_or_actuals', 'either').expect(200);
      r = (await api('ravi', 'post', `/claims/${c.id}/check`).expect(200)).body;
      expect(r.blockers.map((b) => b.text)).toContain(`Line 3: the per diem already covers ${d(-5)}. Claim either the per diem or the Meals bills for that day.`);
      // The per diem on another claim counts too; a day no per diem covers is fine.
      const later = (await api('ravi', 'post', '/claims').send({ title: 'Nashik meals', tripId: trip.id }).expect(201)).body as Claim;
      await api('ravi', 'post', `/claims/${later.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-5), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true }).expect(201);
      expect(((await api('ravi', 'post', `/claims/${later.id}/check`).expect(200)).body.blockers as { text: string }[]).map((b) => b.text)).toEqual([`Line 1: the per diem already covers ${d(-5)}. Claim either the per diem or the Meals bills for that day.`]);
      const free = (await api('ravi', 'post', '/claims').send({ title: 'Nashik meals 2', tripId: trip.id }).expect(201)).body as Claim;
      await api('ravi', 'post', `/claims/${free.id}/lines`).send({ categoryCode: 'meals', spentOn: d(-3), merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true }).expect(201);
      expect(((await api('ravi', 'post', `/claims/${free.id}/check`).expect(200)).body.blockers as unknown[]).length).toBe(0);
    } finally {
      await setting('expense.trip.per_diem_or_actuals', 'per_diem_only').expect(200);
      await api('adminA', 'put', `/categories/${mealsId}`).send({ ...rest, perDiemCovers: false, version: covered.version }).expect(200);
    }
  });
});
