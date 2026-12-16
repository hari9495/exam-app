process.env.SD_SCANNER = 'dev-fake'; // uploaded files must pass the (fake) virus check; CI has no .env
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { renderToken, WEB_FORM_LIMITS } from '../src/web-forms/web-forms.service';

// Answer 3332 (2): web forms, against the real database (forced RLS, the app role). A System Admin publishes a public
// link that sends entries for a custom object or a request type. Off by default; the public side sees the form's own
// words only and gets a plain "received"; bots (honeypot, too fast) are answered the same and nothing is kept; consent,
// an end date or a response limit, a per-form hourly cap; files wait for the virus scanner; HR accepts (the real record
// is made as the reviewer) or rejects; nothing crosses companies by swapping the company id, the token or an entry id.

jest.setTimeout(300_000);

describe('Web forms (answer 3332 part 2)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'mgr' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const forms: Record<string, { id: string; token: string; org: string }> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const pub = (method: 'get' | 'post', o: string, t: string) => request(server())[method](`/api/v1/public/web-forms/${o}/${t}`);
  type TxOf = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inOrg = <T>(k: 'A' | 'B', fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, fn);
  const sys = <T>(fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant(SUPER, fn);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const setting = (k: 'A' | 'B', value: string) =>
    inOrg(k, async (tx) => {
      await tx.setting.deleteMany({ where: { organizationId: org[k].id, key: 'custom.webforms.enabled' } });
      await tx.setting.create({ data: { organizationId: org[k].id, scopeType: 'tenant', scopeId: org[k].id, key: 'custom.webforms.enabled', value } });
    });
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
  const define = async (who: 'admin' | 'adminB', key: string, fields: unknown[]) => {
    const settings = { scopeModel: 'restricted', titleField: 'company' };
    await api(who, 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, ...settings }).expect(201);
    const o = (await api(who, 'get', `/objects/${key}`).expect(200)).body;
    await api(who, 'put', `/objects/${key}/draft`).send({ label: key, pluralLabel: `${key}s`, ...settings, definition: { sections: [{ id: 's1', columns: 1, fields }], rules: [] }, version: o.version }).expect(200);
    const res = await api(who, 'post', `/objects/${key}/publish`);
    if (res.status !== 200) throw new Error(`publish ${key}: ${res.status} ${JSON.stringify(res.body)}`);
    return o.id as string;
  };
  const FORM = { consentText: 'I agree that you may contact me about this enquiry.', privacyText: 'We keep your answers for 12 months to reply to you. Write to privacy@example.in to see or delete them.' };
  const makeForm = async (name: string, body: Record<string, unknown>, who: 'admin' | 'adminB' = 'admin') => {
    const id = (await api(who, 'post', '/web-forms').send({ name, ...FORM, ...body }).expect(201)).body.id as string;
    const row = await sys((tx) => tx.webForm.findFirstOrThrow({ where: { id } }));
    forms[name] = { id, token: row.token, org: row.organizationId };
    return forms[name];
  };
  /** A render token from 5 seconds ago (a person, not a bot). */
  const human = (formId: string) => renderToken(formId, Date.now() - 5_000);
  const send = (name: string, body: Record<string, unknown>) => pub('post', forms[name].org, forms[name].token).send({ consent: true, renderToken: human(forms[name].id), ...body });
  const entriesOf = (formId: string) => sys((tx) => tx.webFormEntry.findMany({ where: { formId }, orderBy: { createdAt: 'asc' } }));
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n').toString('base64');

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `wf-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `WF Org ${k}`, slug: `wf-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['emp', 'A', 'panel'], ['mgr', 'A', 'panel'], ['adminB', 'B', 'org_admin']];
    for (const [who, k, role] of roster) {
      users[who] = (await inOrg(k, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@wf-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@wf-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inOrg('A', async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'WF Foods', shortName: `WF-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    // The reviewer raises requests for others, so they are an employee too(the requests service needs a raiser).
    ids.adminEmployee = (await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'Anand', familyName: `Admin${run}`, joinedOn: today, workEmail: `admin@wf-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect((r) => { if (r.status !== 201) throw new Error(`admin employee: ${r.status} ${JSON.stringify(r.body)}`); })).body.id;
    // Nobody links their own login (the API refuses it), so the test links it directly.
    await sys((tx) => tx.employee.update({ where: { id: ids.adminEmployee }, data: { userId: users.admin } }));
    // HR raises requests for others with request.raise_on_behalf over that person (here: the whole company).
    await inOrg('A', async (tx) => {
      const hr = await tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `wf-hr-${run}`, permissionsJson: JSON.stringify(['request.raise_on_behalf']) } });
      await tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.admin!, permissionProfileId: hr.id, scopeType: 'tenant', validFrom: new Date('2020-01-01T00:00:00Z'), status: 'active', reason: 'HR', grantedBy: users.admin } });
    });
    // The person's manager approves the raised request (the raiser never approves their own).
    ids.mgrEmployee = (await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'Divya', familyName: `Manager${run}`, joinedOn: today, userId: users.mgr, workEmail: `mgr@wf-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201)).body.id;
    ids.employee = (
      await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'Meenakshi', familyName: `Sundaram${run}`, joinedOn: today, userId: users.emp, workEmail: `emp@wf-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: ids.mgrEmployee } }).expect((r) => { if (r.status !== 201) throw new Error(`employee: ${r.status} ${JSON.stringify(r.body)}`); })
    ).body.id;
    ids.person = (await inOrg('A', (tx) => tx.employee.findFirstOrThrow({ where: { id: ids.employee } }))).personId;
    ids.object = await define('admin', 'enquiry', [f('company', { required: true }), f('email', { type: 'email', dataClass: 'personal' }), f('note', { type: 'textarea' }), f('secret', { dataClass: 'confidential' }), f('site', { type: 'location' }), f('brochure', { type: 'file' })]);
    ids.objectB = await define('adminB', 'enquiry', [f('company', { required: true })]);
    ids.type = (await api('admin', 'post', '/request-types').send({ name: `Alumni letter ${run}` }).expect(201)).body.id;
    await api('admin', 'put', `/request-types/${ids.type}`).send({ name: `Alumni letter ${run}`, risk: 'low', raisedBy: 'self_proxy', mobile: true, attachments: false, form: { sections: [{ id: 's1', columns: 1, fields: [{ key: 'purpose', type: 'text', label: 'Purpose of the letter', required: true }] }], rules: [] }, version: 1 }).expect(200);
    await api('admin', 'post', `/request-types/${ids.type}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'put', `/workflow/policies/custom.${ids.type}`).send({ version: 0, steps: [{ name: 'Letters', approver: 'users', mode: 'any', userIds: [users.mgr] }] }).expect(200);
  }, 300_000);

  afterAll(async () => {
    await sys(async (tx) => {
      const all = Object.values(users) as string[];
      await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
      await tx.session.deleteMany({ where: { userId: { in: all } } });
      await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
    }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('set-up: a System Admin picks a target and its public fields; lookups, protected fields and a missing end are refused', async () => {
    const list = (await api('admin', 'get', '/web-forms').expect(200)).body;
    expect(list.on).toBe(false);
    const obj = list.targets.find((t: { id: string }) => t.id === ids.object);
    // A lookup (location) and a Confidential field are never offered; plain and file fields are.
    expect(obj.fields.map((x: { key: string }) => x.key)).toEqual(['company', 'email', 'note', 'brochure']);
    expect(list.targets.some((t: { id: string }) => t.id === ids.type)).toBe(true);
    const body = { name: 'Become a vendor', targetKind: 'object', targetId: ids.object, fieldKeys: ['company', 'email', 'brochure'], responseLimit: 50, ...FORM };
    await api('emp', 'post', '/web-forms').send(body).expect(403);
    await api('emp', 'get', '/web-forms').expect(403);
    for (const bad of [{ fieldKeys: ['company', 'site'] }, { fieldKeys: ['company', 'secret'] }, { fieldKeys: ['email'] }, { responseLimit: undefined }, { endsOn: '2020-01-01', responseLimit: undefined }]) await api('admin', 'post', '/web-forms').send({ ...body, ...bad }).expect(400);
    await api('admin', 'post', '/web-forms').send({ ...body, consentText: 'ok' }).expect(400);
    await api('admin', 'post', '/web-forms').send({ ...body, privacyText: '' }).expect(400);
    // Another company's object is not a target here.
    await api('adminB', 'post', '/web-forms').send(body).expect(400);
    await makeForm('Become a vendor', body);
    await makeForm('Alumni', { targetKind: 'request_type', targetId: ids.type, fieldKeys: ['purpose'], endsOn: today });
    await makeForm('Vendors B', { ...body, targetId: ids.objectB, fieldKeys: ['company'] }, 'adminB');
    const audit = await inOrg('A', (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'web_form.created', entityId: forms['Become a vendor'].id } }));
    expect(audit?.actorUserId).toBe(users.admin);
    const row = (await api('admin', 'get', '/web-forms').expect(200)).body.forms.find((x: { id: string }) => x.id === forms['Become a vendor'].id);
    expect(row.path).toBe(`/yx/forms/${org.A.id}/${forms['Become a vendor'].token}`);
  });

  it('off by default: the link answers "No such form." and nothing is kept', async () => {
    const v = forms['Become a vendor'];
    expect((await pub('get', v.org, v.token).expect(404)).body.message).toBe('No such form.');
    await send('Become a vendor', { answers: { company: 'Kaveri' } }).expect(404);
    expect(await entriesOf(v.id)).toHaveLength(0);
  });

  it('switched on: the public page gets the form\'s own words only (no company data, no lookups)', async () => {
    await setting('A', 'on');
    await setting('B', 'on');
    const v = forms['Become a vendor'];
    const body = (await pub('get', v.org, v.token).expect(200)).body;
    expect(Object.keys(body).sort()).toEqual(['consentText', 'fields', 'maxFileMb', 'name', 'privacyText', 'renderToken']);
    expect(body.fields.map((x: { key: string }) => x.key)).toEqual(['company', 'email', 'brochure']);
    expect(JSON.stringify(body)).not.toMatch(new RegExp(`WF Org|WF Foods|${org.A.slug}|Hosur|Meenakshi`));
    await pub('get', v.org, 'x'.repeat(32)).expect(404);
    await pub('get', v.org, 'not-a-token').expect(404);
  });

  it('the public POST: consent, a signed fill time, answers checked; bots get "received" and nothing is kept', async () => {
    const v = forms['Become a vendor'];
    expect((await send('Become a vendor', { answers: { company: 'Kaveri' }, consent: false }).expect(400)).body.message).toMatch(/consent/);
    expect((await send('Become a vendor', { answers: { company: 'Kaveri' }, renderToken: `${Date.now() - 5000}.${'0'.repeat(64)}` }).expect(400)).body.message).toMatch(/too old/);
    expect((await send('Become a vendor', { answers: { company: 'Kaveri' }, renderToken: renderToken(forms.Alumni.id, Date.now() - 5000) }).expect(400)).body.message).toMatch(/too old/);
    expect((await send('Become a vendor', { answers: { email: 'not an email' } }).expect(400)).body.errors).toMatchObject({ company: 'Answer this question.', email: expect.any(String) });
    expect((await send('Become a vendor', { answers: { company: 'Kaveri', secret: 'x' } }).expect(400)).body.errors).toHaveProperty('secret');
    // A file must belong to a file question, and a file question needs its file.
    await send('Become a vendor', { answers: { company: 'Kaveri' }, files: [{ ref: randomUUID(), name: 'b.pdf', data: PDF }] }).expect(400);
    await send('Become a vendor', { answers: { company: 'Kaveri', brochure: randomUUID() } }).expect(400);
    // An HTML file renamed .pdf is refused by the upload pipeline.
    const ref = randomUUID();
    await send('Become a vendor', { answers: { company: 'Kaveri', brochure: ref }, files: [{ ref, name: 'b.pdf', data: Buffer.from('<html><script>x</script></html>').toString('base64') }] }).expect(400);
    // Bots: the honeypot, or sent sooner than a person can fill it in.
    expect((await send('Become a vendor', { answers: { company: 'Bot' }, website: 'http://spam.example' }).expect(200)).body).toEqual({ received: true });
    expect((await send('Become a vendor', { answers: { company: 'Bot' }, renderToken: renderToken(v.id) }).expect(200)).body).toEqual({ received: true });
    expect(await entriesOf(v.id)).toHaveLength(0);
  });

  it('a person\'s entry: a plain "received", kept "to review" with the consent time; its file waits for the scanner', async () => {
    const v = forms['Become a vendor'];
    const ref = randomUUID();
    const res = await send('Become a vendor', { answers: { company: 'Kaveri Packaging', email: 'Sales@Kaveri.example', brochure: ref }, files: [{ ref, name: 'brochure.pdf', data: PDF }] }).expect(200);
    expect(res.body).toEqual({ received: true });
    const [e] = await entriesOf(v.id);
    expect(e).toMatchObject({ status: 'to_review', organizationId: org.A.id, answers: { company: 'Kaveri Packaging', email: 'sales@kaveri.example' } });
    expect(e.consentAt).toBeInstanceOf(Date);
    expect(e.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(e.fileIds).toHaveLength(1);
    expect((e.answers as Record<string, string>).brochure).toBe(e.fileIds[0]);
    const file = await sys((tx) => tx.file.findFirstOrThrow({ where: { id: e.fileIds[0] } }));
    expect(file).toMatchObject({ organizationId: org.A.id, area: 'web-form', uploadedBy: null });
    ids.entry = e.id;
    ids.file = e.fileIds[0];
    const audit = await inOrg('A', (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'web_form.entry_received', entityId: e.id } }));
    expect(JSON.parse(audit?.metadataJson ?? '{}')).toEqual({ formId: v.id, fields: ['company', 'email', 'brochure'], files: 1 });
    expect(audit?.metadataJson).not.toMatch(/Kaveri/);
  });

  it('nothing crosses companies: swapping the company id, the token or an entry id finds nothing', async () => {
    const a = forms['Become a vendor'];
    const b = forms['Vendors B'];
    // A's token under B's company id, and B's token under A's company id.
    await pub('get', org.B.id, a.token).expect(404);
    await pub('post', org.B.id, a.token).send({ consent: true, renderToken: human(a.id), answers: { company: 'Cross' } }).expect(404);
    await pub('post', org.A.id, b.token).send({ consent: true, renderToken: human(b.id), answers: { company: 'Cross' } }).expect(404);
    // B's form id signed, sent to A's form.
    await pub('post', org.A.id, a.token).send({ consent: true, renderToken: human(b.id), answers: { company: 'Cross' } }).expect(400);
    expect(await sys((tx) => tx.webFormEntry.count({ where: { organizationId: org.B.id } }))).toBe(0);
    expect(await sys((tx) => tx.webFormEntry.count({ where: { answers: { path: ['company'], equals: 'Cross' } } }))).toBe(0);
    // B's reviewer cannot list, open or decide A's entry.
    expect((await api('adminB', 'get', '/web-forms/entries').expect(200)).body.entries).toEqual([]);
    await api('adminB', 'get', `/web-forms/entries/${ids.entry}`).expect(404);
    await api('adminB', 'post', `/web-forms/entries/${ids.entry}/accept`).send({}).expect(404);
    await api('adminB', 'post', `/web-forms/entries/${ids.entry}/reject`).send({}).expect(404);
    await api('adminB', 'get', `/web-forms/entries/${ids.entry}/files/${ids.file}`).expect(404);
    expect((await api('adminB', 'get', '/web-forms').expect(200)).body.forms.map((x: { id: string }) => x.id)).toEqual([b.id]);
  });

  it('review: nobody opens or accepts a file until it is clean; an infected one is never opened', async () => {
    await api('emp', 'get', '/web-forms/entries').expect(403);
    const list = (await api('admin', 'get', '/web-forms/entries').expect(200)).body.entries;
    expect(list).toEqual([expect.objectContaining({ id: ids.entry, form: 'Become a vendor', status: 'to_review', files: 1, summary: 'company: Kaveri Packaging · email: sales@kaveri.example' })]);
    // A verdict is final in the database, so the waiting and infected cases use a second entry with its own file.
    const v = forms['Become a vendor'];
    const pend = await sys(async (tx) => {
      const { id: _id, ...row } = await tx.file.findFirstOrThrow({ where: { id: ids.file } });
      const f = await tx.file.create({ data: { ...row, scanStatus: 'pending' } as never });
      const e = await tx.webFormEntry.create({ data: { organizationId: org.A.id, formId: v.id, answers: { company: 'Pending Co', brochure: f.id }, fileIds: [f.id], consentAt: new Date(), ipHash: '0'.repeat(64) } });
      return { file: f.id, entry: e.id };
    });
    const d = (await api('admin', 'get', `/web-forms/entries/${pend.entry}`).expect(200)).body;
    expect(d.files).toEqual([{ id: pend.file, name: 'brochure.pdf', scan: 'pending' }]);
    expect((await api('admin', 'get', `/web-forms/entries/${pend.entry}/files/${pend.file}`).expect(400)).body.message).toMatch(/still being checked/);
    expect((await api('admin', 'post', `/web-forms/entries/${pend.entry}/accept`).send({}).expect(409)).body.message).toMatch(/still being checked/);
    await sys((tx) => tx.file.update({ where: { id: pend.file }, data: { scanStatus: 'infected' } }));
    expect((await api('admin', 'get', `/web-forms/entries/${pend.entry}/files/${pend.file}`).expect(400)).body.message).toMatch(/failed the virus check/);
    expect((await api('admin', 'post', `/web-forms/entries/${pend.entry}/accept`).send({}).expect(409)).body.message).toMatch(/failed the virus check/);
    expect(await inOrg('A', (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'web_form.file_opened' } }))).toBe(0);
    await api('admin', 'post', `/web-forms/entries/${pend.entry}/reject`).send({ reason: 'Infected file' }).expect(200);
    // The real entry's file: scanned after the entry was kept (the test scanner calls it clean), then it opens, audited.
    for (let i = 0; i < 40 && (await sys((tx) => tx.file.findFirstOrThrow({ where: { id: ids.file } }))).scanStatus === 'pending'; i++) await new Promise((r) => setTimeout(r, 250));
    expect((await sys((tx) => tx.file.findFirstOrThrow({ where: { id: ids.file } }))).scanStatus).toBe('clean');
    await api('admin', 'get', `/web-forms/entries/${ids.entry}/files/${ids.file}`).expect(200);
    expect(await inOrg('A', (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'web_form.file_opened' } }))).toBe(1);
  });

  it('accept: the record is made through the records service as the reviewer, with the file; audited; once only', async () => {
    const out = (await api('admin', 'post', `/web-forms/entries/${ids.entry}/accept`).send({}).expect(200)).body;
    expect(out).toMatchObject({ status: 'accepted', resultId: expect.any(String) });
    const rec = (await api('admin', 'get', `/objects/enquiry/records/${out.resultId}`).expect(200)).body.record;
    expect(rec.values).toMatchObject({ company: 'Kaveri Packaging', email: 'sales@kaveri.example' });
    expect(await sys((tx) => tx.file.findFirstOrThrow({ where: { id: ids.file } }))).toMatchObject({ area: 'custom-object', uploadedBy: users.admin });
    const made = await inOrg('A', (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'custom_record.created', entityId: out.resultId } }));
    expect(made?.actorUserId).toBe(users.admin);
    const audit = await inOrg('A', (tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'web_form.entry_accepted', entityId: ids.entry } }));
    expect(audit?.actorUserId).toBe(users.admin);
    expect(JSON.parse(audit?.metadataJson ?? '{}')).toMatchObject({ resultId: out.resultId, targetKind: 'object' });
    await api('admin', 'post', `/web-forms/entries/${ids.entry}/accept`).send({}).expect(409);
    await api('admin', 'post', `/web-forms/entries/${ids.entry}/reject`).send({}).expect(409);
  });

  it('reject: nothing is made; the reason is kept; audited', async () => {
    await send('Become a vendor', { answers: { company: 'Spam Co' } }).expect(200);
    const e = (await entriesOf(forms['Become a vendor'].id)).find((x) => (x.answers as Record<string, string>).company === 'Spam Co')!;
    const before = await sys((tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'custom_record.created' } }));
    await api('emp', 'post', `/web-forms/entries/${e.id}/reject`).send({}).expect(403);
    expect((await api('admin', 'post', `/web-forms/entries/${e.id}/reject`).send({ reason: 'Not a vendor' }).expect(200)).body).toEqual({ id: e.id, status: 'rejected' });
    expect(await sys((tx) => tx.webFormEntry.findFirstOrThrow({ where: { id: e.id } }))).toMatchObject({ status: 'rejected', rejectReason: 'Not a vendor', reviewedBy: users.admin });
    expect(await sys((tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'custom_record.created' } }))).toBe(before);
    expect(await inOrg('A', (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'web_form.entry_rejected', entityId: e.id } }))).toBe(1);
    await api('admin', 'post', `/web-forms/entries/${e.id}/accept`).send({}).expect(409);
  });

  it('a request type entry: the reviewer picks the person it is for; the request is raised as the reviewer', async () => {
    await send('Alumni', { answers: { purpose: 'Visa application' } }).expect(200);
    const [e] = await entriesOf(forms.Alumni.id);
    expect((await api('admin', 'post', `/web-forms/entries/${e.id}/accept`).send({}).expect(400)).body.message).toBe('Choose the person this request is for.');
    // A person of another company is refused by the requests service, and the entry waits again.
    await api('admin', 'post', `/web-forms/entries/${e.id}/accept`).send({ personId: randomUUID() }).expect(403);
    expect((await sys((tx) => tx.webFormEntry.findFirstOrThrow({ where: { id: e.id } }))).status).toBe('to_review');
    const out = (await api('admin', 'post', `/web-forms/entries/${e.id}/accept`).send({ personId: ids.person }).expect((r) => { if (r.status !== 200) throw new Error(`accept: ${r.status} ${JSON.stringify(r.body)}`); })).body;
    const req = await sys((tx) => tx.customRequest.findFirstOrThrow({ where: { id: out.resultId } }));
    expect(req).toMatchObject({ organizationId: org.A.id, typeId: ids.type, personId: ids.person, raisedByUserId: users.admin, answers: { purpose: 'Visa application' } });
  });

  it('closed forms refuse with a plain message: past the end date, or at the response limit', async () => {
    const ended = forms.Alumni;
    await sys((tx) => tx.webForm.update({ where: { id: ended.id }, data: { endsOn: new Date(Date.now() - 2 * 86_400_000) } }));
    expect((await pub('get', ended.org, ended.token).expect(410)).body.message).toBe('This form is no longer taking responses.');
    await send('Alumni', { answers: { purpose: 'Late' } }).expect(410);
    const lim = await makeForm('Two only', { targetKind: 'object', targetId: ids.object, fieldKeys: ['company'], responseLimit: 2 });
    for (const c of ['One', 'Two']) await send('Two only', { answers: { company: c } }).expect(200);
    expect((await send('Two only', { answers: { company: 'Three' } }).expect(410)).body.message).toBe('This form is no longer taking responses.');
    await pub('get', lim.org, lim.token).expect(410);
    expect(await entriesOf(lim.id)).toHaveLength(2);
    // Switched off: no such form.
    const row = (await api('admin', 'get', '/web-forms').expect(200)).body.forms.find((x: { id: string }) => x.id === lim.id);
    await api('admin', 'put', `/web-forms/${lim.id}`).send({ name: row.name, targetKind: 'object', targetId: ids.object, fieldKeys: ['company'], responseLimit: 5, ...FORM, version: row.version, active: false }).expect(200);
    await pub('get', lim.org, lim.token).expect(404);
  });

  it('a busy form: past the per-form hourly cap entries wait (429), whoever sends them', async () => {
    const busy = await makeForm('Busy', { targetKind: 'object', targetId: ids.object, fieldKeys: ['company'], responseLimit: 1000 });
    await sys((tx) => tx.webFormEntry.createMany({ data: Array.from({ length: WEB_FORM_LIMITS.perFormPerHour }, () => ({ organizationId: org.A.id, formId: busy.id, answers: { company: 'x' }, consentAt: new Date(), ipHash: '0'.repeat(64) })) }));
    expect((await send('Busy', { answers: { company: 'One more' } }).expect(429)).body.message).toMatch(/busy/);
  });
});
