import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { ExpenseSavedReminders } from '../src/expenses/saved-reminders';
import { ExpenseClaimWhatsapp } from '../src/expenses/claim-whatsapp';
import { WhatsappService } from '../src/whatsapp/whatsapp.service';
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

  /** A draft claim with one self-declared meal (no receipt needed under 500), each on its own day by default (the meals limit is per day across claims). */
  let mealDay = 0;
  const meal = async (who: Who, title: string, body: Record<string, unknown> = {}, on = d(-(20 + (mealDay++ % 35)))) => {
    const c = (await api(who, 'post', '/claims').send({ title: `${title} ${randomUUID().slice(0, 4)}`, ...body }).expect(201)).body as Claim;
    return (await api(who, 'post', `/claims/${c.id}/lines`).send({ categoryCode: 'meals', spentOn: on, merchant: 'Cafe', amount: '300.00', payMode: 'personal', selfDeclared: true }).expect(201)).body as Claim;
  };
  const send = async (who: Who, c: Claim) => {
    const r = await api(who, 'post', `/claims/${c.id}/submit`).send({ version: c.version });
    expect([r.status, r.status === 200 ? null : r.body]).toEqual([200, null]);
    return r.body as Claim;
  };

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
    const c = await meal('ravi', 'Pune', { tripId: trip.id }, d(-2));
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

  it('answer 3303 (7): petty cash: a named holder, top-ups never approved by the holder, spends with bills, a monthly count with a reason for any difference', async () => {
    type Entry = { id: string; kind: string; status: string; amount: string; hasBill: boolean; canDecide: boolean; difference: string | null; reason: string | null };
    type Box = { id: string; balance: string; currency: string; holder: { id: string }; reconcile: { period: string; expected: string } | null; entries: Entry[]; can: Record<string, boolean> };
    // Off (the default): nothing shows and nothing opens.
    expect((await api('fin', 'get', '/petty-cash').expect(200)).body).toEqual({ enabled: false, finance: false, boxes: [] });
    await api('fin', 'post', '/petty-cash').send({ name: `Off ${run}`, holderEmployeeId: emp.ravi }).expect(409);
    await setting('expense.petty_cash', 'on').expect(200);
    try {
      await api('ravi', 'post', '/petty-cash').send({ name: `Ravi ${run}`, holderEmployeeId: emp.ravi }).expect(403);
      const box = (await api('fin', 'post', '/petty-cash').send({ name: `Site ${run}`, holderEmployeeId: emp.ravi }).expect(201)).body as Box;
      expect(box).toMatchObject({ holder: { id: emp.ravi }, currency: 'INR', balance: '0.00', can: { topUp: true, spend: false, reconcile: true } });
      await api('fin', 'post', '/petty-cash').send({ name: `SITE ${run}`, holderEmployeeId: emp.sita }).expect(409);
      const own = (await api('fin', 'post', '/petty-cash').send({ name: `Finance desk ${run}`, holderEmployeeId: emp.fin }).expect(201)).body as Box;
      // Nobody else sees a box: not listed, not found.
      expect((await api('sita', 'get', '/petty-cash').expect(200)).body.boxes).toEqual([]);
      await api('sita', 'get', `/petty-cash/${box.id}`).expect(404);
      expect(((await api('ravi', 'get', '/petty-cash').expect(200)).body.boxes as { id: string }[]).map((b) => b.id)).toEqual([box.id]);

      // The holder asks for a top-up; they cannot decide it, and nothing can be spent before it is approved.
      let b = (await api('ravi', 'post', `/petty-cash/${box.id}/top-ups`).send({ amount: '2000' }).expect(201)).body as Box;
      const asked = b.entries[0]!;
      expect(asked).toMatchObject({ kind: 'top_up', status: 'pending', canDecide: false });
      await api('ravi', 'post', `/petty-cash/${box.id}/top-ups/${asked.id}/decide`).send({ decision: 'approve' }).expect(403);
      const spend = (who: Who, body: Record<string, string>, withBill = true) => {
        const r = api(who, 'post', `/petty-cash/${box.id}/spends`).field({ amount: '750', onDate: today, categoryCode: 'meals', description: 'Tea for the site visit', ...body });
        return withBill ? r.attach('file', png(), { filename: 'bill.png', contentType: 'image/png' }) : r;
      };
      expect((await spend('ravi', {}).expect(400)).body.message).toBe('The box holds INR 0.00; ask for a top-up first.');
      expect(((await api('fin', 'get', `/petty-cash/${box.id}`).expect(200)).body as Box).entries[0]!.canDecide).toBe(true);
      b = (await api('fin', 'post', `/petty-cash/${box.id}/top-ups/${asked.id}/decide`).send({ decision: 'approve' }).expect(200)).body as Box;
      expect(b.balance).toBe('2000.00');
      await api('adminA', 'post', `/petty-cash/${box.id}/top-ups/${asked.id}/decide`).send({ decision: 'reject' }).expect(409);

      // Finance holding a box cannot approve its own top-up; another finance person can.
      const o = (await api('fin', 'post', `/petty-cash/${own.id}/top-ups`).send({ amount: '500' }).expect(201)).body as Box;
      expect(o.entries[0]!.canDecide).toBe(false);
      expect((await api('fin', 'post', `/petty-cash/${own.id}/top-ups/${o.entries[0]!.id}/decide`).send({ decision: 'approve' }).expect(403)).body.message).toMatch(/^You hold this box/);
      expect(((await api('adminA', 'post', `/petty-cash/${own.id}/top-ups/${o.entries[0]!.id}/decide`).send({ decision: 'approve' }).expect(200)).body as Box).balance).toBe('500.00');

      // Spends: the holder only, with a bill, not in the future, not above what the box holds.
      expect((await spend('ravi', {}, false).expect(400)).body.message).toBe('Add the bill for this spend.');
      expect((await spend('ravi', { onDate: d(1) }).expect(400)).body.message).toBe('The bill date can’t be in the future.');
      expect((await spend('ravi', { amount: '2500' }).expect(400)).body.message).toBe('The box holds INR 2000.00; ask for a top-up first.');
      await spend('fin', {}).expect(403);
      b = (await spend('ravi', {}).expect(201)).body as Box;
      expect(b.balance).toBe('1250.00');
      const spent = b.entries.find((e) => e.kind === 'spend')!;
      expect(spent).toMatchObject({ amount: '750.00', hasBill: true, status: 'recorded' });
      await clean();
      await api('fin', 'get', `/petty-cash/${box.id}/entries/${spent.id}/bill`).expect(200);
      await api('sita', 'get', `/petty-cash/${box.id}/entries/${spent.id}/bill`).expect(404);

      // The count: a difference needs a reason before the month closes; a closed month takes no more spends.
      expect(b.reconcile).toEqual({ period: today.slice(0, 7), expected: '1250.00' });
      const short = (await api('ravi', 'post', `/petty-cash/${box.id}/reconcile`).send({ period: today.slice(0, 7), counted: '1200' }).expect(400)).body;
      expect(short).toMatchObject({ message: 'The count is INR 50.00 short of what the box should hold (INR 1250.00). Give the reason before you close the month.', expected: '1250.00', difference: '-50.00' });
      b = (await api('ravi', 'post', `/petty-cash/${box.id}/reconcile`).send({ period: today.slice(0, 7), counted: '1200', reason: 'Auto fare paid without a bill' }).expect(201)).body as Box;
      expect(b.entries.find((e) => e.kind === 'reconcile')).toMatchObject({ amount: '1200.00', difference: '-50.00', reason: 'Auto fare paid without a bill' });
      expect(b).toMatchObject({ balance: '1200.00', reconcile: null });
      await api('ravi', 'post', `/petty-cash/${box.id}/reconcile`).send({ period: today.slice(0, 7), counted: '1200' }).expect(409);
      expect((await spend('ravi', { amount: '10' }).expect(400)).body.message).toBe(`${today.slice(0, 7)} is already reconciled; it takes no more spends.`);
      // A matching count needs no reason.
      expect(((await api('fin', 'post', `/petty-cash/${own.id}/reconcile`).send({ period: today.slice(0, 7), counted: '500' }).expect(201)).body as Box).entries[0]).toMatchObject({ kind: 'reconcile', difference: '0.00', reason: null });
    } finally {
      await setting('expense.petty_cash', 'off').expect(200);
    }
  });

  it('answer 3303 (10): the claim PDF (lines, GST split, bills) for the person claiming, the approvers and finance only; off by default', async () => {
    const pdfOf = (who: Who, id: string) => api(who, 'get', `/claims/${id}/pdf`).buffer(true).parse((res, cb) => {
      const parts: Buffer[] = [];
      res.on('data', (b: Buffer) => parts.push(b));
      res.on('end', () => cb(null, Buffer.concat(parts)));
    });
    const c = await bill('ravi', (await api('ravi', 'post', '/claims').send({ title: `Audit ${run}` }).expect(201)).body.id, 'taxi.png', { categoryCode: 'local_conveyance', spentOn: d(-2), merchant: 'City Cabs', amount: '400.00', description: 'Client visit' });
    await clean();
    // Off (the default): refused, and the view offers nothing.
    expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as { can: { pdf: boolean } }).can.pdf).toBe(false);
    await pdfOf('ravi', c.id).expect(409);
    expect((await setting('expense.claim.pdf', 'on')).status).toBe(200);
    try {
      expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as { can: { pdf: boolean } }).can.pdf).toBe(true);
      const own = await pdfOf('ravi', c.id).expect(200);
      expect(own.headers['content-type']).toBe('application/pdf');
      const body = own.body as Buffer;
      expect(body.subarray(0, 5).toString()).toBe('%PDF-');
      const { PDFDocument } = await import('pdf-lib');
      // The claim page, then the bill (a photo) on its own page.
      expect((await PDFDocument.load(body)).getPageCount()).toBe(2);
      const sent = await send('ravi', (await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as Claim);
      await pdfOf('mgr', sent.id).expect(200);
      await pdfOf('fin', sent.id).expect(200);
      // Nobody else: not found (they may not even see it).
      await pdfOf('sita', sent.id).expect(404);
      expect(await inA((tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'expense.claim.pdf_downloaded', entityId: sent.id } }))).toBe(3);
    } finally {
      expect((await setting('expense.claim.pdf', 'off')).status).toBe(200);
    }
  });

  it('answer 3303 (13): WhatsApp on approve, reject and paid: company on, the person said yes, a verified mobile, the channel set up; each event once', async () => {
    type Status = { enabled: boolean; connected: boolean; mobile: boolean; optedIn: boolean };
    const wa = app.get(WhatsappService);
    const sent = jest.spyOn(wa, 'send').mockResolvedValue({ success: true });
    const connected = jest.spyOn(wa, 'connected');
    const svc = app.get(ExpenseClaimWhatsapp);
    const c = await send('ravi', await meal('ravi', 'Lunch'));
    const fire = (type = 'expense.claim.approved', id: string = randomUUID()) => svc.onEvent({ id, organizationId: org.A.id, type, payload: { claimId: c.id } });
    try {
      // Off (the default): no card, no opt-in, nothing sent.
      expect((await api('ravi', 'get', '/me/whatsapp').expect(200)).body).toEqual({ enabled: false, connected: false, mobile: false, optedIn: false });
      await api('ravi', 'put', '/me/whatsapp').send({ optedIn: true }).expect(409);
      expect((await setting('expense.whatsapp', 'on')).status).toBe(200);
      connected.mockResolvedValue(false);
      expect((await api('ravi', 'get', '/me/whatsapp').expect(200)).body).toEqual({ enabled: true, connected: false, mobile: false, optedIn: false });
      // Not said yes yet: nothing.
      await fire();
      expect(sent).not.toHaveBeenCalled();
      expect(((await api('ravi', 'put', '/me/whatsapp').send({ optedIn: true }).expect(200)).body as Status).optedIn).toBe(true);
      // Only ever the caller's own choice (no id in the route): Ravi's yes is not Sita's.
      expect(((await api('sita', 'get', '/me/whatsapp').expect(200)).body as Status).optedIn).toBe(false);
      await api('sita', 'put', '/me/whatsapp').send({ optedIn: false }).expect(200);
      expect(((await api('ravi', 'get', '/me/whatsapp').expect(200)).body as Status).optedIn).toBe(true);
      await api('ravi', 'put', '/me/whatsapp').send({ optedIn: 'yes' }).expect(400);
      // Said yes but no verified mobile: nothing.
      await fire();
      expect(sent).not.toHaveBeenCalled();
      await inA((tx) => tx.user.update({ where: { id: users.ravi }, data: { mobileNumber: '+919800000001', mobileVerifiedAt: new Date() } }));
      // No provider set up: nothing sent (logged as not sent).
      await fire();
      expect(sent).not.toHaveBeenCalled();
      // Everything in place: one message per event, never twice for the same event.
      connected.mockResolvedValue(true);
      const once = randomUUID();
      await fire('expense.claim.approved', once);
      await fire('expense.claim.approved', once);
      expect(sent).toHaveBeenCalledTimes(1);
      expect(sent.mock.calls[0]![0]).toMatchObject({ organizationId: org.A.id, to: '+919800000001' });
      expect(sent.mock.calls[0]![0].body).toMatch(/^YukthiX: your expense claim "Lunch .{4}" was approved/);
      await fire('expense.claim.rejected');
      expect(sent.mock.calls[1]![0].body).toMatch(/was rejected\. Open YukthiX to see the approver's note\.$/);
      await fire('expense.claim.paid');
      expect(sent).toHaveBeenCalledTimes(3);
      // Other events are not WhatsApp's business.
      await fire('expense.claim.submitted');
      expect(sent).toHaveBeenCalledTimes(3);
      // The person says no: nothing more.
      expect(((await api('ravi', 'put', '/me/whatsapp').send({ optedIn: false }).expect(200)).body as Status).optedIn).toBe(false);
      await fire('expense.claim.paid');
      expect(sent).toHaveBeenCalledTimes(3);
    } finally {
      sent.mockRestore();
      connected.mockRestore();
      expect((await setting('expense.whatsapp', 'off')).status).toBe(200);
      await inA((tx) => tx.user.update({ where: { id: users.ravi }, data: { mobileNumber: null, mobileVerifiedAt: null } }));
    }
  });

  it('answer 3313 (1): budgets: warn at the percent by default, refuse over the budget when the company says so; finance and the manager see budget against actual', async () => {
    type Row = { id: string; scopeType: string; scopeKey: string; label: string; amount: string; used: string; left: string; pct: number; version: number };
    type List = { mode: string; warnPct: number; canEdit: boolean; budgets: Row[] };
    const on = d(-60);
    const body = { scopeType: 'employee', scopeKey: emp.ravi, fromOn: on, toOn: on, amount: '500' };
    const made: string[] = [];
    try {
      // Who may set budgets: expense.policy.manage only; the inputs are checked.
      await api('fin', 'post', '/budgets').send(body).expect(403);
      await api('adminA', 'post', '/budgets').send({ ...body, toOn: d(-61) }).expect(400);
      await api('adminA', 'post', '/budgets').send({ ...body, scopeKey: randomUUID() }).expect(400);
      await api('adminA', 'post', '/budgets').send({ ...body, scopeType: 'project' }).expect(400);
      await api('adminA', 'post', '/budgets').send({ ...body, amount: '0' }).expect(400);
      const list = (await api('adminA', 'post', '/budgets').send(body).expect(201)).body as List;
      const mine = list.budgets.find((b) => b.scopeKey === emp.ravi && b.scopeType === 'employee')!;
      made.push(mine.id);
      expect(mine).toMatchObject({ amount: '500.00', used: '0.00', left: '500.00', pct: 0 });
      await api('adminA', 'post', '/budgets').send(body).expect(409);
      made.push(...((await api('adminA', 'post', '/budgets').send({ ...body, scopeType: 'category', scopeKey: 'meals' }).expect(201)).body as List).budgets.filter((b) => b.scopeType === 'category' && b.scopeKey === 'meals').map((b) => b.id));
      // One claim at 60 %: under the warning (80 %), no flag. Sent, it counts as used.
      const first = await send('ravi', await meal('ravi', 'Budget one', {}, on));
      const second = await meal('ravi', 'Budget two', {}, on);
      const check = async () => (await api('ravi', 'post', `/claims/${second.id}/check`).expect(200)).body as { blockers: { text: string }[]; flags: { kind: string; detail: string }[] };
      expect(first.status).toBe('submitted');
      // A second claim takes it to 120 %: flagged for the approver (warn is the default), never stopped.
      let r = await check();
      expect(r.blockers).toEqual([]);
      expect(r.flags.filter((f) => f.kind === 'budget').map((f) => f.detail)).toEqual(expect.arrayContaining([expect.stringMatching(/^Over the .* budget .*: INR 600\.00 of INR 500\.00 with this claim \(120 %\)\.$/)]));
      // The company refuses over the budget: the claim can't be sent; the reason says which budget.
      await setting('expense.budget.check', 'block').expect(200);
      r = await check();
      expect(r.blockers.map((b) => b.text)).toEqual(expect.arrayContaining([expect.stringMatching(/^This claim goes over the .* budget/)]));
      await api('ravi', 'post', `/claims/${second.id}/submit`).send({ version: second.version }).expect(400);
      // Off: not checked.
      await setting('expense.budget.check', 'off').expect(200);
      r = await check();
      expect(r.flags.filter((f) => f.kind === 'budget')).toEqual([]);
      // Budget against actual: finance sees every budget, read only; the manager sees their report's, not the category's;
      // someone with no reports and no finance key is refused.
      const fin = (await api('fin', 'get', '/budgets').expect(200)).body as List;
      expect(fin.canEdit).toBe(false);
      expect(fin.budgets.find((b) => b.id === mine.id)).toMatchObject({ used: '300.00', left: '200.00', pct: 60 });
      const mgr = (await api('mgr', 'get', '/budgets').expect(200)).body as List;
      expect(mgr.budgets.map((b) => b.id)).toContain(mine.id);
      expect(mgr.budgets.some((b) => b.scopeType === 'category')).toBe(false);
      await api('sita', 'get', '/budgets').expect(403);
      // Change with the version; a stale version is refused; ending it takes it off the list.
      await api('adminA', 'patch', `/budgets/${mine.id}`).send({ amount: '1000', version: mine.version }).expect(200);
      await api('adminA', 'patch', `/budgets/${mine.id}`).send({ amount: '900', version: mine.version }).expect(409);
      await api('fin', 'patch', `/budgets/${mine.id}`).send({ amount: '900', version: mine.version + 1 }).expect(403);
      const ended = (await api('adminA', 'patch', `/budgets/${mine.id}`).send({ amount: '1000', version: mine.version + 1, action: 'end' }).expect(200)).body as List;
      expect(ended.budgets.map((b) => b.id)).not.toContain(mine.id);
      expect(await inA((tx) => tx.auditLog.count({ where: { entityType: 'expense_budget', entityId: mine.id } }))).toBe(3);
    } finally {
      await setting('expense.budget.check', 'warn').expect(200);
      await inA((tx) => tx.expenseBudget.updateMany({ where: { id: { in: made } }, data: { endedAt: new Date() } }));
    }
  });

  it('answer 3313 (2): one bill split across categories: the parts add up to the bill, each with its own GST and policy check, the shared receipt and invoice are not duplicates', async () => {
    type Part = Line & { lineNo: number; categoryCode: string; claimed: string; billGroupId: string | null; billTotal: string | null };
    const gst = { supplierGstin: '27AAPFU0939F1ZV', invoiceNo: `INV-${randomUUID().slice(0, 6).toUpperCase()}`, invoiceDate: d(-3) };
    try {
      await setting('expense.gst.capture', 'on').expect(200);
      const draft = (await api('ravi', 'post', '/claims').send({ title: `Hotel ${randomUUID().slice(0, 4)}` }).expect(201)).body as Claim;
      const c = await bill('ravi', draft.id, 'hotel.png', { categoryCode: 'lodging', spentOn: d(-3), merchant: 'Hotel Pune', amount: '1200.00', description: 'Two nights', gst });
      const l = c.lines[0]!;
      const items = [
        { categoryCode: 'lodging', amount: '1000.00', description: 'Room', gst: { taxableValue: '900.00', cgst: '50.00', sgst: '50.00' } },
        { categoryCode: 'meals', amount: '200.00', description: 'Dinner' },
      ];
      // Off by default: refused, and the claim does not offer it.
      expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as { can: { itemize: boolean } }).can.itemize).toBe(false);
      await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items }).expect(409);
      await setting('expense.itemize', 'on').expect(200);
      expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as { can: { itemize: boolean } }).can.itemize).toBe(true);
      // Negative: the parts don't add up; one part only; a part of zero; a category not in use; someone else's claim.
      const short = await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items: [items[0], { ...items[1], amount: '150.00' }] }).expect(400);
      expect(short.body.message).toBe('The parts add up to 1150.00; the bill is 1200.00. Make them match.');
      await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items: [items[0]] }).expect(400);
      await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1000', items: [items[0], { ...items[1], amount: '0' }] }).expect(400);
      await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items: [items[0], { ...items[1], categoryCode: 'nope' }] }).expect(400);
      await api('sita', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items }).expect(404);
      expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as Claim).lines).toHaveLength(1);
      // Positive: two lines, same bill, each with its own category, amount and GST; the receipt goes with both.
      const split = (await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items, version: l.version }).expect(201)).body as { lines: Part[] };
      expect(split.lines.map((x) => [x.categoryCode, x.claimed, x.billGroupId, x.billTotal, x.hasReceipt])).toEqual([
        ['lodging', '1000.00', l.id, '1200.00', true],
        ['meals', '200.00', l.id, '1200.00', true],
      ]);
      const rows = await inA((tx) => tx.expenseLine.findMany({ where: { claimId: c.id, removedAt: null }, orderBy: { lineNo: 'asc' } }));
      expect(rows.map((r) => [r.invoiceNo, r.taxableValue?.toFixed(2) ?? null, r.cgst?.toFixed(2) ?? null, r.policyResult !== null])).toEqual([
        [gst.invoiceNo, '900.00', '50.00', true],
        [gst.invoiceNo, null, null, true],
      ]);
      // The shared receipt and invoice are not taken for a second claim of the same bill.
      const check = async () => (await api('ravi', 'post', `/claims/${c.id}/check`).expect(200)).body as { blockers: { text: string }[]; flags: { kind: string }[] };
      let r = await check();
      expect(r.blockers.map((b) => b.text).filter((t) => /already on another claim|already claimed|add up/.test(t))).toEqual([]);
      expect(r.flags.map((f) => f.kind)).not.toContain('same_invoice');
      // Already split: refused. A part removed later: the claim stops until the parts add up again.
      await api('ravi', 'post', `/claims/${c.id}/lines/${l.id}/itemize`).send({ billTotal: '1200', items }).expect(409);
      await api('ravi', 'delete', `/claims/${c.id}/lines/${split.lines[1]!.id}`).expect(200);
      r = await check();
      expect(r.blockers.map((b) => b.text)).toContain('Line 1: the parts of this bill add up to 1000.00; the bill is 1200.00. Make them match.');
      expect(await inA((tx) => tx.auditLog.count({ where: { action: 'expense.line.itemized', entityId: c.id } }))).toBe(1);
    } finally {
      await setting('expense.itemize', 'off').expect(200);
      await setting('expense.gst.capture', 'off').expect(200);
    }
  });

  it('answer 3313 (3): several lines from a grid: each row checked as if added alone; a bad row is shown and never blocks the good ones', async () => {
    type Bulk = { added: number; failed: { row: number; message: string }[]; claim: Claim & { can: { bulk: boolean } } };
    const c = (await api('ravi', 'post', '/claims').send({ title: `Grid ${randomUUID().slice(0, 4)}` }).expect(201)).body as Claim;
    const good = { categoryCode: 'meals', spentOn: d(-70), merchant: 'Cafe', amount: '250.00', payMode: 'personal', selfDeclared: true };
    const rows = [good, { ...good, spentOn: d(3) }, { ...good, amount: '12,00' }, { ...good, categoryCode: 'nope' }, { ...good, spentOn: d(-71), amount: '180.00' }];
    try {
      // Off by default: refused, nothing added, the claim does not offer it.
      expect(((await api('ravi', 'get', `/claims/${c.id}`).expect(200)).body as { can: { bulk: boolean } }).can.bulk).toBe(false);
      await api('ravi', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: rows }).expect(409);
      await setting('expense.bulk_add', 'on').expect(200);
      // The request itself: at least one row, at most 50, each an object; someone else's claim is not found.
      await api('ravi', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: [] }).expect(400);
      await api('ravi', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: Array.from({ length: 51 }, () => good) }).expect(400);
      await api('ravi', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: ['x'] }).expect(400);
      await api('sita', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: rows }).expect(404);
      const r = (await api('ravi', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: rows }).expect(201)).body as Bulk;
      // Rows 1 and 5 added; 2 (future), 3 (amount), 4 (category) refused with the same words as a line added alone.
      expect(r.added).toBe(2);
      expect(r.claim.can.bulk).toBe(true);
      expect(r.failed.map((f) => f.row)).toEqual([2, 3, 4]);
      const alone = async (body: Record<string, unknown>) => (await api('ravi', 'post', `/claims/${c.id}/lines`).send(body).expect(400)).body.message as string | string[];
      const words = (m: string | string[]) => (Array.isArray(m) ? m[0] : m);
      expect(r.failed.map((f) => f.message)).toEqual([words(await alone(rows[1]!)), words(await alone(rows[2]!)), words(await alone(rows[3]!))]);
      const lines = await inA((tx) => tx.expenseLine.findMany({ where: { claimId: c.id, removedAt: null }, orderBy: { lineNo: 'asc' } }));
      expect(lines.map((l) => [l.claimed.toFixed(2), l.policyResult !== null, l.selfDeclared])).toEqual([['250.00', true, true], ['180.00', true, true]]);
      expect(await inA((tx) => tx.auditLog.count({ where: { action: 'expense.lines.bulk_added', entityId: c.id } }))).toBe(1);
      // All rows refused: nothing added, each says why, and no audit of an empty add.
      const none = (await api('ravi', 'post', `/claims/${c.id}/lines/bulk`).send({ lines: [rows[1], rows[3]] }).expect(201)).body as Bulk;
      expect([none.added, none.failed.map((f) => f.row)]).toEqual([0, [1, 2]]);
      expect(await inA((tx) => tx.auditLog.count({ where: { action: 'expense.lines.bulk_added', entityId: c.id } }))).toBe(1);
    } finally {
      await setting('expense.bulk_add', 'off').expect(200);
    }
  });
});
