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
    await setting('letters.accept.code_channel', 'sms');
    await noCooldown();
    email.send.mockClear();
    const sent = (await api('emp', 'post', `/letters/${ids.plain}/sign/code`).expect(200)).body;
    expect(sent).toEqual({ sent: true, channel: 'sms', to: `••••••${mobile.slice(-4)}` });
    const text = texts.at(-1)!;
    expect(text).toMatchObject({ to: mobile, channel: 'sms', organizationId: org.A.id });
    expect(email.send.mock.calls.some(([m]) => /^\d{6}/.test(m.subject))).toBe(false);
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

  it('3325 (1) negative: a letter already accepted cannot be recalled (409), also not straight in the database', async () => {
    expect((await api('hr', 'post', `/letters/${ids.plain}/recall`).send({ reason: 'Changed our mind' }).expect(409)).body.message).toMatch(/already accepted/);
    await expect(inOrg('A', (tx) => tx.letterIssue.update({ where: { id: ids.plain }, data: { status: 'recalled', recallReason: 'x' } }))).rejects.toThrow(/recalled before it is accepted/);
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
});
