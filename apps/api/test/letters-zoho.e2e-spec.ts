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
import { OTP_SMS_SENDER, type OtpSmsRequest } from '../src/auth/otp-sender';
import { buildDocx } from '../src/documents/letters/docx';
import { LettersService } from '../src/documents/letters/letters.service';
import { addDays } from '../src/lifecycle/journey-rules';
import { ROLE_TEMPLATES } from '../src/access/role-templates';
import { createFakeBlobStorage } from './fixtures/fake-blob-storage';

// Letters after the Zoho Sign hands-on (answers 3318, 3325, 3327), against the real database (forced RLS, the app role)
// and Redis: an accept-by date with reminders and the overdue notice to HR; the acceptance code by SMS; recall before
// anyone signs (409 after); extending the accept-by date; a scanned paper-signed copy; extra signers in a fixed order,
// each seeing only their own step. Every one is off until HR switches it on. PDFs come from the dev-fake converter.
process.env.LETTER_PDF_CONVERTER = 'dev-fake';
process.env.SD_SCANNER = 'dev-fake';

jest.setTimeout(300_000);

describe('Letters: Zoho Sign follow-ups (answers 3318, 3325, 3327)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let letters: LettersService;
  let redis: Redis;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'hr' | 'emp' | 'emp2' | 'adminB';
  const token = {} as Record<Who, string>;
  const users = {} as Record<Who, string>;
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type TxOf = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inOrg = <T>(k: 'A' | 'B', fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, fn);
  const sys = <T>(fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant(SUPER, fn);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const email = { send: jest.fn(async (_m: { to: string; subject: string; html?: string }) => ({ success: true })) };
  const texts: OtpSmsRequest[] = [];
  const sms = { channels: new Set(['sms'] as const), routable: async () => true, send: async (r: OtpSmsRequest) => (texts.push(r), { delivered: true as const }) };
  const setting = (key: string, value: string) =>
    inOrg('A', async (tx) => {
      await tx.setting.deleteMany({ where: { organizationId: org.A.id, key } });
      await tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key, value } });
    });
  const codeFor = async (to: string) => {
    for (let i = 0; i < 60; i++) {
      const m = [...email.send.mock.calls].reverse().find(([x]) => x.to === to && /^\d{6}/.test(x.subject));
      if (m) return m[0].subject.slice(0, 6);
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`no code for ${to}`);
  };
  /** The resend wait is production behaviour; asking again later in the test starts clean. */
  const noCooldown = async () => {
    const keys = [...(await redis.keys('auth:otp:cool:*')), ...(await redis.keys('auth:otp:sends:*'))];
    if (keys.length) await redis.del(...keys);
  };
  const template = async (name: string, extra: Record<string, string> = {}) => {
    let r = api('admin', 'post', '/letters/templates').field('letterType', 'custom_note').field('name', name).field('requiresApproval', 'false').field('personSigns', 'true');
    for (const [k, v] of Object.entries(extra)) r = r.field(k, v);
    const t = (await r.attach('file', buildDocx([{ runs: [{ text: 'Dear {{employee_name}}, please accept this note.' }] }]), 'note.docx').expect((x) => { if (x.status !== 201) throw new Error(`template: ${x.status} ${JSON.stringify(x.body)}`); })).body;
    await api('admin', 'get', `/letters/templates/${t.id}/preview`).expect(200);
    await api('admin', 'post', `/letters/templates/${t.id}/activate`).expect(200);
    return t.id as string;
  };
  const issue = async (personId: string, templateId: string, extra: Record<string, unknown> = {}) => {
    const l = (await api('hr', 'post', '/letters/issue').send({ letterType: 'custom_note', personId, templateId, ...extra }).expect((x) => { if (x.status !== 201) throw new Error(`issue: ${x.status} ${JSON.stringify(x.body)}`); })).body;
    expect(l.status).toBe('issued');
    return l as { id: string; referenceNo: string; acceptBy: string | null };
  };
  const letter = (id: string) => sys((tx) => tx.letterIssue.findFirstOrThrow({ where: { id } }));
  const audits = (action: string, entityId: string) => inOrg('A', (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action, entityId } }));
  const accept = async (who: Who, id: string, mail: string, status = 200) => {
    await noCooldown();
    email.send.mockClear();
    await api(who, 'post', `/letters/${id}/sign/code`).expect(200);
    return (await api(who, 'post', `/letters/${id}/sign`).send({ code: await codeFor(mail), accept: true, disclosureAccepted: true }).expect(status)).body;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue(email).overrideProvider(BlobStorageService).useValue(createFakeBlobStorage()).overrideProvider(OTP_SMS_SENDER).useValue(sms).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    letters = moduleRef.get(LettersService);
    redis = moduleRef.get<Redis>(LOGIN_PROTECTION_REDIS);
    const ipKeys = await redis.keys('auth:otp:ip:*');
    if (ipKeys.length) await redis.del(...ipKeys);
    planId = (await prisma.plan.create({ data: { name: `lz-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `LZ Org ${k}`, slug: `lz-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const hrKeys = [...ROLE_TEMPLATES.find((t) => t.key === 'hr_admin')!.permissions];
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['hr', 'A', 'panel'], ['emp', 'A', 'panel'], ['emp2', 'A', 'panel'], ['adminB', 'B', 'org_admin']];
    for (const [who, k, role] of roster) {
      const permissionProfileId = who === 'hr' ? (await inOrg(k, (tx) => tx.permissionProfile.create({ data: { organizationId: org[k].id, name: `hr-${run}`, permissionsJson: JSON.stringify(hrKeys) } }))).id : null;
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@lz-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@lz-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inOrg('A', async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods Pvt Ltd', shortName: `KF${run.slice(0, 4).toUpperCase()}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const hire = async (who: 'emp' | 'emp2', given: string) => {
      const e = (await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: given, familyName: `Rao${run}`, joinedOn: today, userId: users[who], workEmail: `${who}@lz-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect((r) => { if (r.status !== 201) throw new Error(`employee: ${r.status} ${JSON.stringify(r.body)}`); })).body.id;
      return (await inOrg('A', (tx) => tx.employee.findFirstOrThrow({ where: { id: e } }))).personId;
    };
    ids.person = await hire('emp', 'Meena');
    ids.person2 = await hire('emp2', 'Ravi');
    ids.tpl = await template('Note');
  }, 300_000);

  afterAll(async () => {
    await sys(async (tx) => {
      const all = Object.values(users);
      await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
      await tx.session.deleteMany({ where: { userId: { in: all } } });
      await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
    }).catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  // ------------------------------------------------------------------------------------------ 3318 (1) accept-by date

  it('3318 (1) off by default: no accept-by date and no reminders', async () => {
    const l = await issue(ids.person, ids.tpl);
    expect(l.acceptBy).toBeNull();
    await letters.acceptSweep(addDays(today, 30));
    expect((await letter(l.id)).remindedAt).toBeNull();
    expect(await audits('letter.reminded', l.id)).toBe(0);
    ids.plain = l.id;
  });

  it('3318 (1) on: accept by in 14 days, a reminder every 3 days, HR told once when it is overdue; accepting is never blocked', async () => {
    await setting('letters.accept.reminders', 'on');
    const l = await issue(ids.person2, ids.tpl);
    expect(l.acceptBy).toBe(addDays(today, 14));
    // Not yet: two days after issue.
    expect(await letters.acceptSweep(addDays(today, 2))).toMatchObject({ reminded: 0 });
    expect((await letter(l.id)).remindedAt).toBeNull();
    // Three days after: one reminder, then none again the same day.
    await letters.acceptSweep(addDays(today, 3));
    expect((await letter(l.id)).remindedAt).not.toBeNull();
    await letters.acceptSweep(addDays(today, 3));
    expect(await audits('letter.reminded', l.id)).toBe(1);
    // Past the date: HR is told once, and no more reminders go.
    await letters.acceptSweep(addDays(today, 15));
    await letters.acceptSweep(addDays(today, 16));
    expect(await audits('letter.overdue', l.id)).toBe(1);
    expect(await audits('letter.reminded', l.id)).toBe(1);
    // The register says overdue once the date has really passed.
    await sys((tx) => tx.letterIssue.update({ where: { id: l.id }, data: { acceptBy: new Date(`${addDays(today, -1)}T00:00:00Z`) } }));
    expect((await api('hr', 'get', '/letters/issued').expect(200)).body.find((x: { id: string }) => x.id === l.id)).toMatchObject({ overdue: true });
    // Negative: the date never blocks acceptance; accepted, it is no longer overdue nor reminded.
    await accept('emp2', l.id, `emp2@lz-${run}.test`);
    expect((await api('hr', 'get', '/letters/issued').expect(200)).body.find((x: { id: string }) => x.id === l.id)).toMatchObject({ overdue: false });
    await letters.acceptSweep(addDays(today, 30));
    expect(await audits('letter.reminded', l.id)).toBe(1);
    // Switched off again: the letter issued before keeps its date, but nothing reminds.
    await setting('letters.accept.reminders', 'off');
    await letters.acceptSweep(addDays(today, 6));
    expect(await audits('letter.reminded', ids.plain)).toBe(0);
  });

  // ------------------------------------------------------------------------------------------ 3318 (2) code by SMS

  it('3318 (2) the code goes by text message to the verified mobile when the company chose it; never kept in plain text', async () => {
    const mobile = `+9198${String(Number.parseInt(run.slice(0, 6), 16) % 100_000_000).padStart(8, '0')}`;
    await sys((tx) => tx.user.update({ where: { id: users.emp }, data: { mobileNumber: mobile, mobileVerifiedAt: new Date() } }));
    // Email stays the default.
    await noCooldown();
    expect((await api('emp', 'post', `/letters/${ids.plain}/sign/code`).expect(200)).body).toMatchObject({ channel: 'email' });
    // The email goes out asynchronously: wait for it, so it cannot land after the mockClear below (flaked in CI 17 Dec 2026).
    for (let i = 0; i < 50 && !email.send.mock.calls.some(([m]) => /^\d{6}/.test(m.subject)); i++) await new Promise((r) => setTimeout(r, 100));
    await setting('letters.accept.code_channel', 'sms');
    await noCooldown();
    email.send.mockClear();
    const sent = (await api('emp', 'post', `/letters/${ids.plain}/sign/code`).expect(200)).body;
    expect(sent).toEqual({ sent: true, channel: 'sms', to: `••••••${mobile.slice(-4)}` });
    const text = texts.at(-1)!;
    expect(text).toMatchObject({ to: mobile, channel: 'sms', organizationId: org.A.id });
    // The text-message code is never also emailed (other codes from earlier steps may still be in flight, so match this one).
    expect(email.send.mock.calls.some(([m]) => String(m.subject).includes(text.code) || String(m.html ?? '').includes(text.code))).toBe(false);
    // The store keeps a keyed hash, never the code.
    const kept = await redis.hgetall(`letter-sign:${org.A.id}:${ids.plain}:${ids.person}`);
    expect(kept.channel).toBe('sms');
    expect(Object.values(kept)).not.toContain(text.code);
    // Negative: a wrong code is refused; the right one accepts, and the evidence says it went by text message.
    const wrong = text.code === '000000' ? '111111' : '000000';
    await api('emp', 'post', `/letters/${ids.plain}/sign`).send({ code: wrong, accept: true, disclosureAccepted: true }).expect(401);
    await api('emp', 'post', `/letters/${ids.plain}/sign`).send({ code: text.code, accept: true, disclosureAccepted: true }).expect(200);
    const sr = await inOrg('A', (tx) => tx.signatureRequest.findFirstOrThrow({ where: { letterIssueId: ids.plain } }));
    expect(sr.evidence).toMatchObject({ channel: 'sms' });
    // Negative: no verified mobile (Ravi) means email, even with the setting on.
    const other = await issue(ids.person2, ids.tpl);
    await noCooldown();
    expect((await api('emp2', 'post', `/letters/${other.id}/sign/code`).expect(200)).body).toMatchObject({ channel: 'email' });
    ids.ravi = other.id;
  });

  it('3318 (2) negative: too many wrong tries burn the code (the same limits as every one-time code), and resends are limited', async () => {
    const l = await issue(ids.person, ids.tpl);
    await noCooldown();
    await api('emp', 'post', `/letters/${l.id}/sign/code`).expect(200);
    const right = texts.at(-1)!.code;
    const wrong = right === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await api('emp', 'post', `/letters/${l.id}/sign`).send({ code: wrong, accept: true }).expect(401);
    await api('emp', 'post', `/letters/${l.id}/sign`).send({ code: right, accept: true }).expect(401);
    expect((await letter(l.id)).acceptedAt).toBeNull();
    // An immediate second send waits for the resend cooldown.
    await api('emp', 'post', `/letters/${l.id}/sign/code`).expect(429);
    ids.burned = l.id;
    await setting('letters.accept.code_channel', 'email');
  });

  // ------------------------------------------------------------------------------------------ 3325 (1) recall

  it('3325 (1) recall: off by default; on, HR recalls a waiting letter with a reason; the person can no longer accept or open it', async () => {
    const recall = (who: Who, id: string, reason = 'Issued with the wrong grade') => api(who, 'post', `/letters/${id}/recall`).send({ reason });
    expect((await recall('hr', ids.ravi).expect(403)).body.message).toMatch(/switched off/);
    await setting('letters.recall.enabled', 'on');
    expect((await api('hr', 'get', '/letters/templates').expect(200)).body.switches).toMatchObject({ recall: true });
    // Negative: no key, another company, a reason too short.
    await recall('emp2', ids.ravi).expect(403);
    await recall('adminB', ids.ravi).expect(403);
    await recall('hr', ids.ravi, 'no').expect(400);
    const code = await codeFor(`emp2@lz-${run}.test`); // the code sent in the SMS test, still waiting
    const r = (await recall('hr', ids.ravi).expect(200)).body;
    expect(r.status).toBe('recalled');
    expect(await audits('letter.recalled', ids.ravi)).toBe(1);
    // The person sees it as recalled; the code they had no longer accepts it; the file is not theirs to open any more.
    const mine = (await api('emp2', 'get', '/letters/me').expect(200)).body.letters.find((x: { id: string }) => x.id === ids.ravi);
    expect(mine).toMatchObject({ status: 'recalled', recall: null, verifyCode: null });
    expect((await api('emp2', 'post', `/letters/${ids.ravi}/sign`).send({ code, accept: true, disclosureAccepted: true }).expect(409)).body.message).toMatch(/not waiting/);
    await api('emp2', 'get', `/letters/${ids.ravi}/file`).expect(404);
    // HR's register says who recalled it and why; the public check no longer finds it.
    const row = (await api('hr', 'get', '/letters/issued').expect(200)).body.find((x: { id: string }) => x.id === ids.ravi);
    expect(row.recall).toMatchObject({ reason: 'Issued with the wrong grade', by: `hr ${run}` });
    const issued = await letter(ids.ravi);
    await request(server()).get(`/api/v1/public/pay/verify/${issued.verifyCode}`).expect(404);
    // Recalled is final, also in the database.
    await recall('hr', ids.ravi).expect(409);
    await expect(inOrg('A', (tx) => tx.letterIssue.update({ where: { id: ids.ravi }, data: { recallReason: 'changed' } }))).rejects.toThrow(/never changes/);
  });

  it('3325 (1) negative: a letter accepted with no extra signer is final: no recall (409), also not straight in the database', async () => {
    expect((await api('hr', 'post', `/letters/${ids.plain}/recall`).send({ reason: 'Changed our mind' }).expect(409)).body.message).toMatch(/Nobody is still to sign/);
    await expect(inOrg('A', (tx) => tx.letterIssue.update({ where: { id: ids.plain }, data: { status: 'recalled', recallReason: 'x' } }))).rejects.toThrow(/recalled before it is final/);
    expect((await letter(ids.plain)).status).toBe('issued');
  });

  // ------------------------------------------------------------------------------------------ 3325 (2) extend

  it('3325 (2) extend: off by default; on, HR moves the accept-by date later; the overdue mark clears and reminders go on', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const extend = (who: Who, id: string, acceptBy: string) => api(who, 'post', `/letters/${id}/accept-by`).send({ acceptBy });
    await setting('letters.accept.reminders', 'on');
    const l = await issue(ids.person, ids.tpl);
    expect((await extend('hr', l.id, day(20)).expect(403)).body.message).toMatch(/switched off/);
    await setting('letters.extend.enabled', 'on');
    // It went overdue; HR was told.
    await sys((tx) => tx.letterIssue.update({ where: { id: l.id }, data: { acceptBy: new Date(`${day(-1)}T00:00:00Z`) } }));
    await letters.acceptSweep();
    expect((await letter(l.id)).overdueToldAt).not.toBeNull();
    // Negative: today or earlier, not a date, more than a year, no key, another company.
    await extend('hr', l.id, day(0)).expect(400);
    await extend('hr', l.id, '2026-02-30').expect(400);
    await extend('hr', l.id, 'soon').expect(400);
    await extend('hr', l.id, day(400)).expect(400);
    await extend('emp', l.id, day(10)).expect(403);
    await extend('adminB', l.id, day(10)).expect(403);
    const r = (await extend('hr', l.id, day(10)).expect(200)).body;
    expect(r).toMatchObject({ acceptBy: day(10), overdue: false });
    expect((await letter(l.id)).overdueToldAt).toBeNull();
    expect(await audits('letter.accept_by_extended', l.id)).toBe(1);
    // Negative: not later than the date it has now.
    expect((await extend('hr', l.id, day(9)).expect(400)).body.message).toMatch(new RegExp(`after ${day(10)}`));
    // Negative: accepted or recalled letters keep their date (409).
    await extend('hr', ids.plain, day(30)).expect(409);
    await extend('hr', ids.ravi, day(30)).expect(409);
    ids.extended = l.id;
  });

  // ------------------------------------------------------------------------------------------ 3325 (3) paper copy

  it('3325 (3) paper copy: off by default; on, a scanned copy closes the waiting acceptance as signed on paper, kept once', async () => {
    const pdf = (await api('hr', 'get', `/letters/${ids.extended}/file`).buffer(true).expect(200)).body as Buffer;
    const paper = (who: Who, id: string, data: Buffer = pdf, name = 'signed.pdf') => api(who, 'post', `/letters/${id}/paper-copy`).attach('file', data, name);
    expect((await paper('hr', ids.extended).expect(403)).body.message).toMatch(/switched off/);
    await setting('letters.paper_copy.enabled', 'on');
    // Negative: no file, a file of the wrong kind, no key, another company.
    await api('hr', 'post', `/letters/${ids.extended}/paper-copy`).expect(400);
    await paper('hr', ids.extended, Buffer.from('MZ not a scan'), 'signed.exe').expect(400);
    await paper('emp', ids.extended).expect(403);
    await paper('adminB', ids.extended).expect(403);
    // The person still holds a code from before; it stops working once the paper copy is kept.
    await noCooldown();
    await api('emp', 'post', `/letters/${ids.extended}/sign/code`).expect(200);
    const code = await codeFor(`emp@lz-${run}.test`);
    const r = (await paper('hr', ids.extended).expect(200)).body;
    expect(r.paperAt).toBeTruthy();
    const l = await letter(ids.extended);
    expect(l.acceptedAt).not.toBeNull();
    expect(l.acceptanceFileId).toBeNull();
    const sr = await inOrg('A', (tx) => tx.signatureRequest.findFirstOrThrow({ where: { letterIssueId: ids.extended } }));
    expect(sr).toMatchObject({ status: 'signed', evidence: expect.objectContaining({ channel: 'paper', fileId: l.paperFileId }) });
    expect(await audits('letter.paper_copy', ids.extended)).toBe(1);
    expect((await api('emp', 'post', `/letters/${ids.extended}/sign`).send({ code, accept: true }).expect(409)).body.message).toMatch(/not waiting/);
    // Opened once scanned clean; audited when HR opens it.
    const file = await api('hr', 'get', `/letters/${ids.extended}/file?which=paper`).buffer(true).expect(200);
    expect(file.headers['content-type']).toMatch(/application\/pdf/);
    expect(file.headers['content-disposition']).toMatch(/signed-on-paper\.pdf/);
    // Negative: a second copy, and a change straight in the database, are refused.
    expect((await paper('hr', ids.extended).expect(409)).body.message).toMatch(/already has/);
    await expect(inOrg('A', (tx) => tx.letterIssue.update({ where: { id: ids.extended }, data: { paperAt: new Date() } }))).rejects.toThrow(/kept once/);
  });

  it('3325 (3) negative: a letter accepted in YukthiX needs no paper copy (409); a recalled one gets none; an infected scan never opens', async () => {
    const pdf = (await api('hr', 'get', `/letters/${ids.plain}/file`).buffer(true).expect(200)).body as Buffer;
    expect((await api('hr', 'post', `/letters/${ids.plain}/paper-copy`).attach('file', pdf, 's.pdf').expect(409)).body.message).toMatch(/already accepted/);
    await api('hr', 'post', `/letters/${ids.ravi}/paper-copy`).attach('file', pdf, 's.pdf').expect(409);
    // A scan the virus check refuses stays closed (the dev scanner knows the EICAR test file).
    const l = await issue(ids.person, ids.tpl);
    const eicar = Buffer.concat([pdf, Buffer.from('\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*\n')]);
    await api('hr', 'post', `/letters/${l.id}/paper-copy`).attach('file', eicar, 's.pdf').expect(200);
    expect((await api('hr', 'get', `/letters/${l.id}/file?which=paper`).expect(409)).body.message).toMatch(/failed the virus check/);
    await api('hr', 'get', `/letters/${ids.plain}/file?which=paper`).expect(404);
  });

  // ------------------------------------------------------------------------------------------ 3327 extra signers

  const linkFor = (to: string) => {
    const m = [...email.send.mock.calls].reverse().find(([x]) => x.to === to && /\/yx\/sign\//.test(x.html ?? ''));
    const hit = m?.[0].html!.match(/\/yx\/sign\/([0-9a-f-]{36})\/([A-Za-z0-9_-]{40,60})/);
    if (!hit) throw new Error(`no signing link for ${to}`);
    return { org: hit[1], token: hit[2] };
  };
  const pub = (method: 'get' | 'post', l: { org: string; token: string }, tail = '') => request(server())[method](`/api/v1/public/letters/sign/${l.org}/${l.token}${tail}`);
  const MGR = `mgr-${run}@lz.test`;
  const WIT = `wit-${run}@lz.test`;
  const signers = [{ name: 'Divya Menon', email: MGR }, { name: 'Kiran Shah', email: WIT, mobile: '+91 98450 12345' }];

  it('3327 template roles: off by default; on, up to 2 roles in order on a template the person accepts', async () => {
    ids.tplS = await template('With signers');
    const roles = (who: Who, r: string[]) => api(who, 'post', `/letters/templates/${ids.tplS}/cosigners`).send({ roles: r });
    expect((await roles('admin', ['Reporting manager']).expect(403)).body.message).toMatch(/switched off/);
    await setting('letters.cosigners.enabled', 'on');
    await roles('admin', ['A', 'B', 'C']).expect(400);
    await roles('admin', ['Witness', 'witness']).expect(400);
    await roles('emp', ['Witness']).expect(403);
    await roles('adminB', ['Witness']).expect(404);
    expect((await roles('admin', ['Reporting manager', 'Witness']).expect(200)).body.cosignerRoles).toEqual(['Reporting manager', 'Witness']);
    expect(await audits('letter.template.cosigners', ids.tplS)).toBe(1);
    // Issuing needs every signer, named in order.
    const send = (cosigners?: unknown) => api('hr', 'post', '/letters/issue').send({ letterType: 'custom_note', personId: ids.person2, templateId: ids.tplS, ...(cosigners ? { cosigners } : {}) });
    expect((await send().expect(400)).body.message).toMatch(/Name the Reporting manager and the Witness/);
    await send([signers[0]]).expect(400);
    await send([signers[0], { name: 'X', email: 'not-an-email' }]).expect(400);
  });

  it('3327 each signer gets a link only after the one before; each signature adds a page; final when all have signed', async () => {
    const l = await issue(ids.person2, ids.tplS, { cosigners: signers });
    ids.cosigned = l.id;
    const row = () => api('hr', 'get', '/letters/issued').expect(200).then((r) => r.body.find((x: { id: string }) => x.id === l.id));
    expect((await row()).cosigners.map((s: { status: string }) => s.status)).toEqual(['waiting', 'waiting']);
    expect(email.send.mock.calls.some(([m]) => m.to === MGR)).toBe(false);
    // Negative: before the person accepts, no step can be used.
    await sys((tx) => tx.letterCosigner.findMany({ where: { letterIssueId: l.id } })).then((s) => s.forEach((x) => expect(x.tokenHash).toBeNull()));
    await accept('emp2', l.id, `emp2@lz-${run}.test`);
    const one = linkFor(MGR);
    expect(email.send.mock.calls.some(([m]) => m.to === WIT)).toBe(false);
    const view = (await pub('get', one).expect(200)).body;
    expect(view).toMatchObject({ company: expect.any(String), letter: { referenceNo: l.referenceNo }, signer: { name: 'Divya Menon', role: 'Reporting manager', step: 1, steps: 2 }, status: 'open' });
    // They see only that letter: the view has no person record, no other letter.
    expect(Object.keys(view).sort()).toEqual(['company', 'letter', 'signedAt', 'signer', 'status']);
    const copy = (await pub('get', one, '/file').buffer(true).expect(200)).body as Buffer;
    // Negative: a wrong token, another company's id, a wrong code.
    await pub('get', { org: one.org, token: 'x'.repeat(43) }).expect(404);
    await pub('get', { org: org.B.id, token: one.token }).expect(404);
    await pub('get', { org: 'not-a-uuid', token: one.token }).expect(404);
    await noCooldown();
    await pub('post', one, '/code').expect(200);
    const code = await codeFor(MGR);
    await pub('post', one, '/sign').send({ code: code === '000000' ? '111111' : '000000', accept: true }).expect(401);
    await pub('post', one, '/sign').send({ code, accept: false }).expect(400);
    expect((await pub('post', one, '/sign').send({ code, accept: true }).expect(200)).body).toMatchObject({ signed: true, final: false });
    expect(await audits('letter.cosigned', l.id)).toBe(1);
    // Signed is final: no second signature, no decline.
    await pub('post', one, '/sign').send({ code, accept: true }).expect(409);
    await pub('post', one, '/decline').send({ reason: 'Changed my mind' }).expect(409);
    expect((await pub('get', one).expect(200)).body.status).toBe('signed');
    // Step 2 opens only now.
    const two = linkFor(WIT);
    await noCooldown();
    await pub('post', two, '/code').expect(200);
    expect((await pub('post', two, '/sign').send({ code: await codeFor(WIT), accept: true }).expect(200)).body).toMatchObject({ final: true });
    const done = await letter(l.id);
    expect(done.completedAt).not.toBeNull();
    expect(done.finalFileId).not.toBeNull();
    expect(await audits('letter.completed', l.id)).toBe(1);
    expect((await row()).cosigners.map((s: { status: string }) => s.status)).toEqual(['signed', 'signed']);
    // The accepted copy is now the one with both certificate pages; the issued letter is untouched.
    const { PDFDocument } = await import('pdf-lib');
    const final = (await api('hr', 'get', `/letters/${l.id}/file?which=acceptance`).buffer(true).expect(200)).body as Buffer;
    expect((await PDFDocument.load(final)).getPageCount()).toBe((await PDFDocument.load(copy)).getPageCount() + 2);
    expect(done.sha256).toBe((await letter(l.id)).sha256);
    await expect(inOrg('A', (tx) => tx.letterCosigner.updateMany({ where: { letterIssueId: l.id, step: 1 }, data: { name: 'Someone else' } }))).rejects.toThrow(/never changes/);
    await expect(inOrg('A', (tx) => tx.letterIssue.update({ where: { id: l.id }, data: { completedAt: new Date() } }))).rejects.toThrow(/final/);
    // Answer 3327: once the last signer signed the letter is final: no recall, from the API (409) or the database.
    await setting('letters.recall.enabled', 'on');
    expect((await api('hr', 'post', `/letters/${l.id}/recall`).send({ reason: 'Wrong grade after all' }).expect(409)).body.message).toMatch(/Nobody is still to sign/);
    await expect(inOrg('A', (tx) => tx.letterIssue.update({ where: { id: l.id }, data: { status: 'recalled', recallReason: 'x' } }))).rejects.toThrow(/recalled before it is final/);
    expect((await letter(l.id)).status).toBe('issued');
  });

  it('3327 negative: another employee cannot sign; a decline stops the letter, cancels the next step and tells HR', async () => {
    const l = await issue(ids.person2, ids.tplS, { cosigners: signers });
    // Another employee (Meena) has no way in: the letter is not hers, and the signer link is not hers either.
    await api('emp', 'post', `/letters/${l.id}/sign/code`).expect(404);
    await api('emp', 'post', `/letters/${l.id}/sign`).send({ code: '123456', accept: true }).expect(409);
    await accept('emp2', l.id, `emp2@lz-${run}.test`);
    const one = linkFor(MGR);
    await pub('post', one, '/decline').send({ reason: 'no' }).expect(400);
    await pub('post', one, '/decline').send({ reason: 'This is not my team member' }).expect(200);
    expect(await audits('letter.cosign_declined', l.id)).toBe(1);
    const steps = await sys((tx) => tx.letterCosigner.findMany({ where: { letterIssueId: l.id }, orderBy: { step: 'asc' } }));
    expect(steps.map((s) => s.status)).toEqual(['declined', 'cancelled']);
    expect(steps[0].declineReason).toBe('This is not my team member');
    const told = await inOrg('A', (tx) => tx.userNotification.findFirst({ where: { organizationId: org.A.id, recipientUserId: users.hr, type: 'letter.cosign_declined', entityId: l.id } }));
    expect(told?.contextText).toMatch(/not my team member/);
    // The link no longer works; the letter is not final.
    await pub('get', one).expect(404);
    expect((await letter(l.id)).completedAt).toBeNull();
    // Nobody is still to sign a declined letter, so it is not recalled.
    await api('hr', 'post', `/letters/${l.id}/recall`).send({ reason: 'Too late' }).expect(409);
  });

  it('3327 recall applies to every step: after the person accepted, while a signer waits, HR recalls; waiting links stop; who signed is told', async () => {
    await setting('letters.recall.enabled', 'on');
    // Signer 1 waits.
    const a = await issue(ids.person2, ids.tplS, { cosigners: signers });
    await accept('emp2', a.id, `emp2@lz-${run}.test`);
    const one = linkFor(MGR);
    await pub('get', one).expect(200);
    await api('hr', 'post', `/letters/${a.id}/recall`).send({ reason: 'no' }).expect(400);
    await api('emp', 'post', `/letters/${a.id}/recall`).send({ reason: 'Wrong grade' }).expect(403);
    const r = (await api('hr', 'post', `/letters/${a.id}/recall`).send({ reason: 'Wrong grade on page 1' }).expect(200)).body;
    expect(r.status).toBe('recalled');
    await pub('get', one).expect(404);
    await pub('post', one, '/code').expect(404);
    const steps = await sys((tx) => tx.letterCosigner.findMany({ where: { letterIssueId: a.id }, orderBy: { step: 'asc' } }));
    expect(steps.map((s) => [s.status, s.tokenHash])).toEqual([['cancelled', null], ['cancelled', null]]);
    expect(await audits('letter.recalled', a.id)).toBe(1);
    // The person is told.
    const told = await inOrg('A', (tx) => tx.userNotification.findFirst({ where: { organizationId: org.A.id, recipientUserId: users.emp2, type: 'letter.recalled', entityId: a.id } }));
    expect(told?.contextText).toMatch(/Wrong grade on page 1/);
    // Signer 1 signed, signer 2 waits: signer 2's link stops, signer 1 is emailed.
    const b = await issue(ids.person2, ids.tplS, { cosigners: signers });
    await accept('emp2', b.id, `emp2@lz-${run}.test`);
    const b1 = linkFor(MGR);
    await noCooldown();
    await pub('post', b1, '/code').expect(200);
    await pub('post', b1, '/sign').send({ code: await codeFor(MGR), accept: true }).expect(200);
    const b2 = linkFor(WIT);
    email.send.mockClear();
    await api('hr', 'post', `/letters/${b.id}/recall`).send({ reason: 'Witness changed' }).expect(200);
    await pub('get', b2).expect(404);
    expect(email.send.mock.calls.some(([m]) => m.to === MGR && /recalled/i.test(m.subject))).toBe(true);
    expect(email.send.mock.calls.some(([m]) => m.to === WIT)).toBe(false);
    expect((await sys((tx) => tx.letterCosigner.findMany({ where: { letterIssueId: b.id }, orderBy: { step: 'asc' } }))).map((s) => s.status)).toEqual(['signed', 'cancelled']);
    // A recalled letter stays recalled.
    await api('hr', 'post', `/letters/${b.id}/recall`).send({ reason: 'Again' }).expect(409);
  });

  it('3327 each waiting signer step has its own accept-by date, reminder and overdue notice; extend works on it', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10);
    await setting('letters.accept.reminders', 'on');
    await setting('letters.extend.enabled', 'on');
    const l = await issue(ids.person2, ids.tplS, { cosigners: signers });
    await accept('emp2', l.id, `emp2@lz-${run}.test`);
    const step1 = () => sys((tx) => tx.letterCosigner.findFirstOrThrow({ where: { letterIssueId: l.id, step: 1 } }));
    // The step's own date: 14 days from when its link went out; the register shows it while the step waits.
    expect((await step1()).acceptBy?.toISOString().slice(0, 10)).toBe(day(14));
    const row = () => api('hr', 'get', '/letters/issued').expect(200).then((r) => r.body.find((x: { id: string }) => x.id === l.id));
    expect(await row()).toMatchObject({ acceptBy: day(14), overdue: false });
    // Overdue: HR is told once, for that step.
    await sys((tx) => tx.letterCosigner.updateMany({ where: { letterIssueId: l.id, step: 1 }, data: { acceptBy: new Date(`${day(-1)}T00:00:00Z`) } }));
    await letters.acceptSweep();
    await letters.acceptSweep();
    expect((await step1()).overdueToldAt).not.toBeNull();
    expect(await inOrg('A', (tx) => tx.userNotification.count({ where: { organizationId: org.A.id, recipientUserId: users.hr, type: 'letter.overdue', entityId: l.id } }))).toBe(1);
    expect(await row()).toMatchObject({ overdue: true });
    // Extend on the step. Negative: more than a year (400), not a later day (400), no key (403).
    const extend = (who: Who, acceptBy: string) => api(who, 'post', `/letters/${l.id}/accept-by`).send({ acceptBy });
    expect((await extend('hr', day(366)).expect(400)).body.message).toMatch(/within a year/);
    await extend('hr', day(0)).expect(400);
    await extend('emp', day(20)).expect(403);
    expect((await extend('hr', day(20)).expect(200)).body).toMatchObject({ acceptBy: day(20), overdue: false });
    expect((await step1()).acceptBy?.toISOString().slice(0, 10)).toBe(day(20));
    expect((await step1()).overdueToldAt).toBeNull();
    expect((await letter(l.id)).acceptBy?.toISOString().slice(0, 10)).not.toBe(day(20)); // the person's date is untouched
    // A reminder after the interval sends a fresh link; the old one stops.
    const old = linkFor(MGR);
    await sys((tx) => tx.letterCosigner.updateMany({ where: { letterIssueId: l.id, step: 1 }, data: { remindedAt: new Date(Date.now() - 4 * 86_400_000) } }));
    await letters.acceptSweep();
    const fresh = linkFor(MGR);
    expect(fresh.token).not.toBe(old.token);
    await pub('get', old).expect(404);
    await pub('get', fresh).expect(200);
    expect((await step1()).acceptBy?.toISOString().slice(0, 10)).toBe(day(20)); // a reminder keeps the date
  });

  it('3327 negative: a letter recalled before acceptance never opens a signer step; extra signers off means none', async () => {
    const l = await issue(ids.person2, ids.tplS, { cosigners: signers });
    await api('hr', 'post', `/letters/${l.id}/recall`).send({ reason: 'Wrong grade' }).expect(200);
    expect((await sys((tx) => tx.letterCosigner.findMany({ where: { letterIssueId: l.id } }))).map((s) => s.status)).toEqual(['cancelled', 'cancelled']);
    await setting('letters.cosigners.enabled', 'off');
    expect((await api('hr', 'post', '/letters/issue').send({ letterType: 'custom_note', personId: ids.person2, templateId: ids.tplS, cosigners: signers }).expect(400)).body.message).toMatch(/no extra signers/);
    const plain = await issue(ids.person2, ids.tplS);
    expect(await sys((tx) => tx.letterCosigner.count({ where: { letterIssueId: plain.id } }))).toBe(0);
  });
});
