// Letters here come from the dev-fake PDF converter, as in the other letter specs (CI runs no Gotenberg).
process.env.LETTER_PDF_CONVERTER = 'dev-fake';
process.env.SD_SCANNER = 'dev-fake'; // uploaded documents pass the (fake) virus check before they open
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { OrgSecretsCryptoService, PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { hashValue, sealValue } from '../src/people/profile.service';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { AccountService } from '../src/account/account.service';
import { addDays, todayIst } from '../src/org-structure/org-validation';
import { markSteppedUp } from './fixtures/step-up';

// Item 106 security review of 1b0672d7e, against the real database (forced RLS, the app role). Each case failed on
// that commit: an opening that lowers the level but widens the reach passed as a closing; a waiting opening blocked
// every closing; caps could be written without a change; a decision in between was overwritten; a viewer matching no
// audience and a role without the field's key escaped the caps; and EVERY endpoint that returns a governed value is
// read under a Hidden cap and must carry none of the seeded values (the profile, the personal edit's answer, the
// person record, the people list and its export, the change request queue and form, the same-person check, work
// authorisation, the directory, reveal, raising a change and letters).
jest.setTimeout(400_000);

describe('Item 106: field access, security review', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'admin2' | 'admin3' | 'hr' | 'hr2' | 'arjunU' | 'divyaU';
  const org = { id: '', slug: '' };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'patch', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const up = (who: Who) => markSteppedUp(tenantPrisma, token[who]!);
  const asA = () => ({ organizationId: org.id, isSuperAdmin: false });
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asA(), fn);
  const PHONE = `98${String(Date.now()).slice(-8)}`;
  const EMAIL = `arjun.home-${run}@fa.test`;
  const LEGAL = `Arjun Kumar ${run}`;
  const NEW_LEGAL = `Arjun Kumaraswamy ${run}`;
  const ask = async (who: Who, body: Record<string, unknown>, expect = 201) => {
    await up(who);
    return api(who, 'post', '/access/field-access/changes').send({ reason: 'Shift leads need to call their team.', ...body }).expect(expect);
  };
  const approve = async (who: Who, id: string) => {
    await up(who);
    return api(who, 'post', `/access/field-access/changes/${id}/approve`);
  };
  const role = (k: string) => `role:${ids[k]}`;
  /** Every value seeded for Arjun that field access governs. */
  const SHIRT = `XL-${run}`;
  const KITNOTE = `kitnote-${run}`;
  const SECRETS = () => [PHONE.slice(-9), EMAIL, '1994-05-17', '12 Lake Road', '560001', LEGAL, NEW_LEGAL, '234F', '0248', SHIRT, KITNOTE];
  const leaks = (body: unknown) => {
    const s = typeof body === 'string' ? body : JSON.stringify(body);
    return SECRETS().filter((x) => s.includes(x));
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
    planId = (await prisma.plan.create({ data: { name: `far-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const o = await prisma.organization.create({ data: { name: `FAR ${run}`, slug: `far-${run}`, planId } });
    Object.assign(org, { id: o.id, slug: o.slug });
    await inA(async (tx) => {
      const x = { organizationId: org.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...x, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...x, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      const id = randomUUID();
      await tx.department.create({ data: { ...x, id, name: 'OPS', code: 'OPS', path: `/${id}/`, parentId: null } });
      ids.ops = id;
      ids.analyst = (await tx.designation.create({ data: { ...x, name: 'Analyst', code: 'AN' } })).id;
      ids.g2 = (await tx.grade.create({ data: { ...x, name: 'G2', code: 'G2', rank: 2 } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...x, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const profile = async (name: string, keys: string[]) => (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.id, name, permissionsJson: JSON.stringify(keys) } }))).id;
    const HR_KEYS = ['employee.profile.view', 'employee.personal.view', 'employee.identity.view', 'employee.identity.manage', 'employee.identity.approve', 'employee.profile.edit', 'employee.change.manage', 'employee.change.approve', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage', 'org.structure.view', 'letter.issue', 'desk.ticket.work', 'document.view', 'document.manage', 'obj.kitr.view'];
    ids.hrRole = await profile(`HR ${run}`, HR_KEYS);
    ids.hr2Role = await profile(`HR two ${run}`, HR_KEYS);
    ids.teamLead = await profile(`Team lead ${run}`, ['employee.profile.view', 'employee.personal.view']);
    ids.viewer = await profile(`Viewer ${run}`, ['employee.profile.view']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, string, string | null][] = [
      ['admin', 'org_admin', null],
      ['admin2', 'org_admin', null],
      ['admin3', 'org_admin', null], // never steps up (send back needs the security key)
      ['hr', 'panel', ids.hrRole],
      ['hr2', 'panel', ids.hr2Role],
      ['arjunU', 'panel', null],
      ['divyaU', 'panel', null],
    ];
    for (const [who, r, permissionProfileId] of roster) {
      users[who] = (await inA((tx) => tx.user.create({ data: { organizationId: org.id, email: `${who}-${run}@far.test`, name: `${who} ${run}`, passwordHash, role: r, permissionProfileId } }))).id;
    }
    const hire = async (given: string, who: Who, managerEmployeeId: string | null) => {
      await up('hr2');
      const res = await api('hr2', 'post', '/people/employees')
        .send({ legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', overrideReason: 'Migrated from the old system', joinedOn: addDays(todayIst(), -400), givenName: given, workEmail: `${who}-${run}@far.test`, userId: users[who], assignment: { locationId: ids.blr, departmentId: ids.ops, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId }, compensation: { currency: 'INR', annualCtc: '500000' } });
      if (res.status !== 201) throw new Error(`hire ${given}: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.id as string;
    };
    const login = async (who: Who) => (token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.slug, email: `${who}-${run}@far.test`, password: PASSWORD }).expect(200)).body.accessToken);
    await login('hr2');
    ids.divya = await hire('Divya', 'divyaU', null);
    ids.arjun = await hire('Arjun', 'arjunU', ids.divya);
    // Divya: a team lead (the personal key over her reports) who also holds a role with no personal key (review 7).
    await inA(async (tx) => {
      const g = { organizationId: org.id, userId: users.divyaU!, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Team lead' };
      await tx.roleGrant.create({ data: { ...g, permissionProfileId: ids.teamLead, scopeType: 'all_reports' } });
      await tx.roleGrant.create({ data: { ...g, permissionProfileId: ids.viewer, scopeType: 'tenant' } });
    });
    for (const who of roster.map((x) => x[0])) await login(who);
    const saved = await api('arjunU', 'put', `/people/employees/${ids.arjun}/personal`).send({ personalPhone: PHONE, personalEmail: EMAIL, dateOfBirth: '1994-05-17', gender: 'male', addressLine1: '12 Lake Road', city: 'Bengaluru', stateCode: 'IN-KA', country: 'IN', postalCode: '560001' });
    if (saved.status !== 200) throw new Error(`personal: ${saved.status} ${JSON.stringify(saved.body)}`);
    const crypto = moduleRef.get(OrgSecretsCryptoService);
    const seal = (kind: string, v: string) => ({ [`${kind}Enc`]: sealValue(crypto, org.id, ids.arjun, v), [`${kind}Hash`]: hashValue(crypto, org.id, kind, v), [`${kind}Last4`]: v.slice(-4) });
    await inA(async (tx) => {
      await tx.employeeIdentifiers.create({ data: { organizationId: org.id, employeeId: ids.arjun, legalName: LEGAL, ...seal('pan', 'ABCPK1234F'), ...seal('aadhaar', '468135790248') } });
      // The person's main email and phone, as joining copies them from the personal ones (review 4).
      const e = await tx.employee.findFirstOrThrow({ where: { id: ids.arjun }, select: { personId: true } });
      ids.arjunPerson = e.personId!;
      await tx.person.update({ where: { id: e.personId! }, data: { primaryEmail: EMAIL, primaryPhone: `+91${PHONE}` } });
      // A company field of the Personal class with Arjun's value (answer 3061).
      ids.shirt = (await tx.customFieldDefinition.create({ data: { organizationId: org.id, entityType: 'employee', key: `shirt_${run}`, label: 'T-shirt size', fieldType: 'text', dataClass: 'personal' } })).id;
      await tx.customFieldValue.create({ data: { organizationId: org.id, definitionId: ids.shirt, entityType: 'employee', entityId: ids.arjun, valueText: SHIRT } });
    });
    // HR raises a legal name change for Arjun (the proof seen): the queue shows the before and after (review 8).
    await up('hr2');
    const req = await api('hr2', 'post', `/people/employees/${ids.arjun}/profile-requests`).send({ kind: 'legal_name', value: { legalName: NEW_LEGAL }, reason: 'Married name' });
    if (req.status !== 201) throw new Error(`request: ${req.status} ${JSON.stringify(req.body)}`);
    // The address proof letter (it carries the home address), made live by the admin (review 9).
    const t = (await api('admin', 'post', '/letters/templates/starter').send({ letterType: 'address_proof' }).expect(201)).body;
    // No scanner runs in the e2e app (CI): mark the starter's file clean, as the other upload specs do.
    await inA(async (tx) => tx.file.updateMany({ where: { id: (await tx.letterTemplate.findFirstOrThrow({ where: { id: t.id } })).fileId, scanStatus: 'pending' }, data: { scanStatus: 'clean', scannedAt: new Date() } }));
    // Shows the refusal's own message if the preview is refused (it differed on CI once).
    { const r = await api('admin', 'get', `/letters/templates/${t.id}/preview`); expect(r.status === 200 ? 'ok' : `${r.status} ${JSON.stringify(r.body)}`).toBe('ok'); }
    await api('admin', 'post', `/letters/templates/${t.id}/activate`).expect(200);
    ids.tplAddress = t.id;
    // A custom object about the person (item 103): its Personal field is a governed field like the record's own.
    await api('admin', 'post', '/objects').send({ key: 'kitr', label: 'Kit', pluralLabel: 'Kits', scopeModel: 'follows_person', personField: 'who', titleField: 'item' }).expect(201);
    const kv = (await api('admin', 'get', '/objects/kitr').expect(200)).body.version;
    await api('admin', 'put', '/objects/kitr/draft').send({ label: 'Kit', pluralLabel: 'Kits', scopeModel: 'follows_person', personField: 'who', titleField: 'item', version: kv, definition: { sections: [{ id: 's1', columns: 1, fields: [{ key: 'who', type: 'person', label: 'Employee', required: true }, { key: 'item', type: 'text', label: 'Item', required: true }, { key: 'note', type: 'text', label: 'Note', dataClass: 'personal' }] }], rules: [] } }).expect(200);
    await api('admin', 'post', '/objects/kitr/publish').expect(200);
    ids.kitr = (await api('admin', 'post', '/objects/kitr/records').send({ values: { who: ids.arjun, item: 'Helmet', note: KITNOTE } }).expect(201)).body.id;
    // Arjun's PAN card (answer 3067: it follows the PAN's field access), uploaded by HR two.
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    ids.panDoc = (await api('hr2', 'post', `/documents/people/${ids.arjunPerson}/pan_card`).attach('file', PNG, 'pan.png').expect(201)).body.id;
    await inA(async (tx) => tx.file.updateMany({ where: { organizationId: org.id, scanStatus: 'pending' }, data: { scanStatus: 'clean', scannedAt: new Date() } }));
    // Divya's birthday is today (answer 3069): 1992 is a leap year, so any day of the year is a real date.
    ids.divyaPerson = (await inA((tx) => tx.employee.findFirstOrThrow({ where: { id: ids.divya }, select: { personId: true } }))).personId!;
    const dv = await api('divyaU', 'put', `/people/employees/${ids.divya}/personal`).send({ dateOfBirth: `1992-${todayIst().slice(5)}`, personalPhone: '9123456780', gender: 'female', addressLine1: '3 Hill Road', city: 'Bengaluru', stateCode: 'IN-KA', country: 'IN', postalCode: '560002' });
    if (dv.status !== 200) throw new Error(`divya personal: ${dv.status} ${JSON.stringify(dv.body)}`);
    // An address proof letter for Arjun's own employment, waiting to be made (review 9: the register and the file).
    const job = await inA((tx) => tx.employment.findFirstOrThrow({ where: { organizationId: org.id, employeeId: ids.arjun } }));
    ids.letter = (await inA((tx) => tx.letterIssue.create({ data: { organizationId: org.id, templateId: t.id, templateVersion: 1, letterType: 'address_proof', title: 'Address proof', personId: ids.arjunPerson, employmentId: job.id, legalEntityId: ids.kf, dataEnc: 'x', status: 'rendering', personSigns: false } }))).id;
    // The Service Desk: an IT desk with HR as an agent (review 4: the desk's people search and people list).
    const desk = (await api('admin', 'post', '/desk/desks').send({ name: 'IT help', key: 'IT', kind: 'it' }).expect(201)).body.id as string;
    await api('admin', 'post', `/desk/desks/${desk}/members`).send({ userId: users.hr, role: 'agent' }).expect(201);
  }, 400_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({ where: { id: org.id } });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  /** Every endpoint that returns a governed value of Arjun, as `who`. */
  const everyEndpoint = async (who: Who) => {
    const out: Record<string, unknown> = {};
    out.profile = (await api(who, 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body;
    out.customFields = (await api(who, 'get', `/people/employees/${ids.arjun}/custom-fields`).expect(200)).body;
    out.personalAnswer = (await api(who, 'put', `/people/employees/${ids.arjun}/personal`).send({}).expect(200)).body;
    out.person = (await api(who, 'get', `/people/employees/${ids.arjun}/person`).expect(200)).body;
    out.list = (await api(who, 'get', '/people/workforce').expect(200)).body;
    out.export = (await api(who, 'post', '/people/workforce/export').send({ columns: ['name', 'email', 'phone'], format: 'csv' }).expect(200)).text;
    out.queue = (await api(who, 'get', '/people/profile-requests').expect(200)).body;
    out.samePerson = (await api(who, 'get', '/people/same-person').expect(200)).body;
    out.workAuth = (await api(who, 'get', `/people/employees/${ids.arjun}/work-authorisations`).expect(200)).body;
    out.directory = (await api(who, 'get', '/people/directory').expect(200)).body;
    out.deskSearch = (await api(who, 'get', '/desk/people?search=Arjun').expect(200)).body;
    out.letterRegister = (await api(who, 'get', `/letters/issued?personId=${ids.arjunPerson}`).expect(200)).body;
    out.documents = (await api(who, 'get', `/documents/people/${ids.arjunPerson}`).expect(200)).body;
    out.objectList = (await api(who, 'get', '/objects/kitr/records').expect(200)).body;
    out.objectRecord = (await api(who, 'get', `/objects/kitr/records/${ids.kitr}`).expect(200)).body;
    return out;
  };

  it('control: without caps HR sees the values on these endpoints (so the Hidden check below is not empty)', async () => {
    const seen = await everyEndpoint('hr');
    expect(leaks(seen.profile)).toEqual(expect.arrayContaining([PHONE.slice(-9), EMAIL, '1994-05-17', '12 Lake Road', LEGAL]));
    expect(leaks(seen.personalAnswer)).toContain(EMAIL);
    expect(leaks(seen.customFields)).toContain(SHIRT);
    expect(leaks(seen.objectRecord)).toContain(KITNOTE);
    expect(leaks(seen.objectList)).toContain(KITNOTE);
    // Answer 3067: the PAN card is listed with its file and opens; answer 3069: Divya's birthday shows.
    expect((seen.documents as { documents: { typeKey: string; file: unknown }[] }).documents.find((d) => d.typeKey === 'pan_card')?.file).toBeTruthy();
    await api('hr', 'get', `/documents/${ids.panDoc}/file`).expect(200);
    expect((await api('hr', 'get', '/engage/my/celebrations').expect(200)).body.map((x: { id: string }) => x.id)).toContain(`b-${ids.divya}`);
    expect((await api('hr', 'get', `/people/employees/${ids.divya}/profile`).expect(200)).body.birthday).toBe(todayIst().slice(5));
    expect(leaks(seen.person)).toEqual(expect.arrayContaining([PHONE.slice(-9), EMAIL]));
    expect(leaks(seen.list)).toContain(PHONE.slice(-9));
    expect(leaks(seen.export)).toContain(PHONE.slice(-9));
    expect(leaks(seen.queue)).toEqual(expect.arrayContaining([LEGAL, NEW_LEGAL]));
    // The letter with the home address is not refused by field access (it may still lack details the letter needs).
    expect((await api('hr', 'post', '/letters/preview').send({ letterType: 'address_proof', personId: ids.arjunPerson })).status).not.toBe(403);
  });

  it('review 1: View on own records to Masked for the whole company is an opening (a second person), in the API and the database', async () => {
    expect((await ask('admin', { field: 'personalPhone', audience: role('hr2Role'), level: 'view', reach: 'own' })).body.status).toBe('applied');
    const r = (await ask('admin', { field: 'personalPhone', audience: role('hr2Role'), level: 'masked', reach: 'company' })).body;
    expect(r.status).toBe('pending');
    ids.pendingPhone = r.id;
    await expect(inA((tx) => tx.fieldAccessChange.create({ data: { organizationId: org.id, fieldSource: 'builtin', fieldKey: 'personalPhone', audience: 'manager', fromLevel: 'view', fromReach: 'own', toLevel: 'masked', toReach: 'company', reason: 'x', status: 'applied', raisedBy: users.admin!, decidedBy: users.admin! } }))).rejects.toThrow();
  });

  it('review 2: a waiting opening does not block a closing; the opening then fails its "changed since" check', async () => {
    expect((await ask('admin', { field: 'personalPhone', audience: role('hr2Role'), level: 'hidden', reach: 'own' })).body.status).toBe('applied');
    expect((await approve('admin2', ids.pendingPhone)).status).toBe(409);
    expect((await inA((tx) => tx.fieldAccessRule.findFirst({ where: { organizationId: org.id, fieldKey: 'personalPhone', audience: role('hr2Role') } })))?.level).toBe('hidden');
  });

  it('a cap changes only through an applied change: the database refuses a direct write', async () => {
    await expect(inA((tx) => tx.fieldAccessRule.create({ data: { organizationId: org.id, fieldSource: 'builtin', fieldKey: 'gender', audience: role('hr2Role'), level: 'view', reach: 'company' } }))).rejects.toThrow(/applied field access change/);
    const applied = await inA((tx) => tx.fieldAccessChange.findFirstOrThrow({ where: { organizationId: org.id, fieldKey: 'personalPhone', audience: role('hr2Role'), status: 'applied', toLevel: 'hidden' } }));
    // A real change id with other values is refused too.
    await expect(inA((tx) => tx.fieldAccessRule.update({ where: { organizationId_fieldSource_fieldKey_audience: { organizationId: org.id, fieldSource: 'builtin', fieldKey: 'personalPhone', audience: role('hr2Role') } }, data: { level: 'edit', changeId: applied.id } }))).rejects.toThrow(/applied field access change/);
  });

  it('review 10: an approval and a closing at the same moment never leave a cap that its latest change does not say', async () => {
    await ask('admin', { field: 'gender', audience: role('hr2Role'), level: 'hidden', reach: 'own' });
    const open = (await ask('admin', { field: 'gender', audience: role('hr2Role'), level: 'view', reach: 'company' })).body;
    await up('admin2');
    await up('admin');
    const [a, b] = await Promise.all([
      api('admin2', 'post', `/access/field-access/changes/${open.id}/approve`),
      api('admin', 'post', '/access/field-access/changes').send({ field: 'gender', audience: role('hr2Role'), level: 'hidden', reach: 'own', reason: 'Close it again now.' }),
    ]);
    expect([200, 409]).toContain(a.status);
    expect([201, 400]).toContain(b.status); // 400: the approval had not applied yet, so "hidden" was no change
    const rule = await inA((tx) => tx.fieldAccessRule.findFirstOrThrow({ where: { organizationId: org.id, fieldKey: 'gender', audience: role('hr2Role') } }));
    const last = await inA((tx) => tx.fieldAccessChange.findFirstOrThrow({ where: { organizationId: org.id, fieldKey: 'gender', audience: role('hr2Role'), status: 'applied' }, orderBy: { decidedAt: 'desc' } }));
    expect(rule).toMatchObject({ level: last.toLevel, reach: last.toReach, changeId: last.id });
  });

  it('N1: a role without the key capped Hidden changes nothing for a System Admin; the System Admin row does', async () => {
    const before = (await api('admin2', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body.fields as Record<string, string>;
    const field = ['personalEmail', 'dateOfBirth', 'legalName', 'passport', 'uan', 'esic'].find((f) => before[f] !== 'hidden');
    expect(field).toBeDefined();
    // A role holding no key for the field, capped Hidden: the preview says nothing changes, and nothing does.
    const pv = (await api('admin', 'post', '/access/field-access/preview').send({ field, audience: role('viewer'), level: 'hidden', reach: 'own' }).expect(200)).body;
    expect(pv.note).toMatch(/holds no key/);
    await ask('admin', { field: field!, audience: role('viewer'), level: 'hidden', reach: 'own' });
    await ask('admin', { field: field!, audience: role('hr2Role'), level: 'hidden', reach: 'own' }); // another role's cap is not the admin's either
    expect((await api('admin2', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body.fields[field!]).toBe(before[field!]);
    // The System Admin row is listed and applies to System Admins with no role.
    expect((await api('admin', 'get', '/access/field-access').expect(200)).body.audiences.map((a: { id: string }) => a.id)).toContain('admin');
    await ask('admin', { field: field!, audience: 'admin', level: 'hidden', reach: 'own' });
    expect((await api('admin2', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body.fields[field!]).toBe('hidden');
  });

  it('N2: a cap must carry the latest applied change; the app cannot delete a cap', async () => {
    const a = (await ask('admin', { field: 'esic', audience: role('hr2Role'), level: 'masked', reach: 'company' })).body; // closing (no cap before)
    await ask('admin', { field: 'esic', audience: role('hr2Role'), level: 'hidden', reach: 'own' });
    const where = { organizationId_fieldSource_fieldKey_audience: { organizationId: org.id, fieldSource: 'builtin', fieldKey: 'esic', audience: role('hr2Role') } };
    await expect(inA((tx) => tx.fieldAccessRule.update({ where, data: { level: 'masked', reach: 'company', changeId: a.id } }))).rejects.toThrow(/latest one/);
    await expect(inA((tx) => tx.fieldAccessRule.delete({ where }))).rejects.toThrow(/permission denied/);
    expect((await inA((tx) => tx.fieldAccessRule.findUniqueOrThrow({ where }))).level).toBe('hidden');
  });

  it('the System Admin row on a statutory field can be closed and opened again (No limit is always allowed)', async () => {
    expect((await ask('admin', { field: 'pan', audience: 'admin', level: 'hidden', reach: 'own' })).body.status).toBe('applied');
    await ask('admin', { field: 'pan', audience: 'admin', level: 'view', reach: 'company' }, 400); // past the floor: refused
    const r = (await ask('admin', { field: 'pan', audience: 'admin', level: 'edit', reach: 'company', reason: 'Back to what their keys open.' })).body;
    expect(r.status).toBe('pending');
    expect((await approve('admin2', r.id)).status).toBe(200);
    expect(await inA((tx) => tx.fieldAccessRule.findFirst({ where: { organizationId: org.id, fieldKey: 'pan', audience: 'admin' } }))).toMatchObject({ level: 'edit', reach: 'company' });
  });

  it("a change's times are the database's own (an app server's clock cannot reorder changes)", async () => {
    const ch = await inA((tx) => tx.fieldAccessChange.create({ data: { organizationId: org.id, fieldSource: 'builtin', fieldKey: 'uan', audience: 'manager', fromLevel: 'edit', fromReach: 'company', toLevel: 'hidden', toReach: 'own', reason: 'clock', status: 'applied', raisedBy: users.admin!, decidedBy: users.admin2!, raisedAt: new Date('2000-01-01T00:00:00Z'), decidedAt: new Date('2000-01-01T00:00:00Z') } }));
    expect(ch.decidedAt!.getUTCFullYear()).toBeGreaterThan(2000);
    expect(ch.raisedAt.getUTCFullYear()).toBeGreaterThan(2000);
  });

  it('sending back needs the security key, like asking and approving', async () => {
    const r = (await ask('admin', { field: 'esic', audience: role('hr2Role'), level: 'view', reach: 'company' })).body;
    expect(r.status).toBe('pending');
    expect([401, 403]).toContain((await api('admin3', 'post', `/access/field-access/changes/${r.id}/send-back`).send({ note: 'Not like this.' })).status);
    await up('admin3');
    await api('admin3', 'post', `/access/field-access/changes/${r.id}/send-back`).send({ note: 'Not like this.' }).expect(200);
  });

  it("review 7: a role without the field's key does not cancel the manager's cap; the preview says so", async () => {
    await ask('admin', { field: 'personalEmail', audience: 'manager', level: 'hidden', reach: 'own' });
    await ask('admin', { field: 'personalEmail', audience: role('teamLead'), level: 'hidden', reach: 'own' });
    const p = (await api('divyaU', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body;
    expect(p.personal.personalEmail).toBeNull();
    expect(leaks(p)).not.toContain(EMAIL);
    const pv = (await api('admin', 'post', '/access/field-access/preview').send({ field: 'personalEmail', audience: role('viewer'), level: 'hidden', reach: 'own' }).expect(200)).body;
    expect(pv.note).toMatch(/holds no key that shows Personal email/);
  });

  it('masked dates, choices and addresses show a fixed mark, never part of the value', async () => {
    for (const field of ['gender', 'dateOfBirth', 'address']) expect((await ask('admin', { field, audience: role('hrRole'), level: 'masked', reach: 'company' })).body.status).toBe('applied');
    const p = (await api('hr', 'get', `/people/employees/${ids.arjun}/profile`).expect(200)).body;
    expect(p.personal).toMatchObject({ gender: '••••', dateOfBirth: '••••', addressLine1: '••••', postalCode: null, city: null });
  });

  it('answer 3067 and 3069: under a Masked cap a document shows it exists but its file stays closed; no birthday', async () => {
    expect((await ask('admin', { field: 'pan', audience: role('hrRole'), level: 'masked', reach: 'company' })).body.status).toBe('applied');
    const docs = (await api('hr', 'get', `/documents/people/${ids.arjunPerson}`).expect(200)).body.documents as { typeKey: string; file: unknown; masked?: boolean }[];
    expect(docs.find((d) => d.typeKey === 'pan_card')).toMatchObject({ masked: true, file: null });
    expect((await api('hr', 'get', `/documents/${ids.panDoc}/file`).expect(403)).body.message).toMatch(/shows you this person's PAN masked, so the document's file stays closed/);
    const queue = (await api('hr', 'get', '/documents/queue').expect(200)).body as { id: string; file: unknown; masked?: boolean }[];
    expect(queue.find((d) => d.id === ids.panDoc)).toMatchObject({ masked: true, file: null });
    expect((await api('hr', 'post', `/documents/${ids.panDoc}/decision`).send({ decision: 'verify', version: 1 }).expect(403)).body.message).toMatch(/someone else verifies it/);
    // The date of birth is Masked for HR (the test above): Divya's birthday is not shown in celebrations or on her record.
    expect((await api('hr', 'get', '/engage/my/celebrations').expect(200)).body.map((x: { id: string }) => x.id)).not.toContain(`b-${ids.divya}`);
    expect((await api('hr', 'get', `/people/employees/${ids.divya}/profile`).expect(200)).body.birthday).toBeNull();
    // The person always sees their own.
    expect(((await api('arjunU', 'get', '/documents/me').expect(200)).body.documents as { typeKey: string; file: unknown }[]).find((d) => d.typeKey === 'pan_card')?.file).toBeTruthy();
    expect((await api('divyaU', 'get', `/people/employees/${ids.divya}/profile`).expect(200)).body.birthday).toBe(todayIst().slice(5));
  });

  it('answer 3083: a new copy of a document needs View on the field it proves; answer 3082: a Masked type stays due', async () => {
    // HR is capped Masked on the PAN (above): a new PAN card from HR is refused; HR two (no cap) uploads one.
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    expect((await api('hr', 'post', `/documents/people/${ids.arjunPerson}/pan_card`).attach('file', PNG, 'pan2.png').expect(403)).body.message).toMatch(/does not show you this person's PAN, so you cannot upload a copy of it/);
    await api('hr2', 'post', `/documents/people/${ids.arjunPerson}/pan_card`).attach('file', PNG, 'pan2.png').expect(201);
    // A re-verification rule for the PAN card: Masked still lists the row (no file is shown there).
    await api('hr2', 'post', '/documents/reverification/rules').send({ legalEntityId: ids.kf, typeKey: 'pan_card', everyMonths: 12, validFrom: addDays(todayIst(), -500) }).expect(201);
    const due = (await api('hr', 'get', '/documents/reverification/due').expect(200)).body.rows as { employeeId: string; typeName: string }[];
    expect(due.filter((r) => r.employeeId === ids.arjun).map((r) => r.typeName)).toEqual(['PAN card']);
  });

  it('review 3, 4, 5, 8, 9: under a Hidden cap on every field, no endpoint carries any governed value', async () => {
    const all = ['personalEmail', 'personalPhone', 'address', 'dateOfBirth', 'gender', 'legalName', 'passport', 'pan', 'uan', 'esic', 'bankAccount', 'aadhaar'];
    for (const field of [...all, `custom:${ids.shirt}`, 'obj:kitr.note']) await ask('admin', { field, audience: role('hrRole'), level: 'hidden', reach: 'own' });
    const seen = await everyEndpoint('hr');
    for (const [k, body] of Object.entries(seen)) expect([k, leaks(body)]).toEqual([k, []]);
    expect(seen.profile).toMatchObject({ personal: { gender: null }, identity: { pan: null, aadhaar: null } });
    // Answer 3067: Hidden leaves the PAN card out of the list and the queue, and its file is refused, saying why.
    expect((seen.documents as { documents: { typeKey: string }[] }).documents.map((d) => d.typeKey)).not.toContain('pan_card');
    expect(((await api('hr', 'get', '/documents/queue').expect(200)).body as { id: string }[]).map((d) => d.id)).not.toContain(ids.panDoc);
    expect((await api('hr', 'get', `/documents/${ids.panDoc}/file`).expect(403)).body.message).toMatch(/does not show you this person's PAN, so this document stays closed/);
    // Reveal, raising a change (Edit is what raises it, answer 3060) and a letter with the home address are refused.
    await up('hr');
    await api('hr', 'post', `/people/employees/${ids.arjun}/identity/reveal`).send({ field: 'pan' }).expect(403);
    expect((await api('hr', 'post', `/people/employees/${ids.arjun}/profile-requests`).send({ kind: 'pan', value: { pan: 'ABCPK9999Z' }, reason: 'Typo' }).expect(403)).body.message).toMatch(/field access does not let you change: PAN/);
    expect((await api('hr', 'post', '/letters/preview').send({ letterType: 'address_proof', personId: ids.arjunPerson }).expect(403)).body.message).toMatch(/home address, which your company's field access does not show you in full/);
    expect((await api('hr', 'post', '/letters/issue').send({ letterType: 'address_proof', personId: ids.arjunPerson }).expect(403)).body.message).toMatch(/home address/);
    // Another HR's letter in the register: listed without merged values; its file is refused for this HR, saying why.
    const reg = seen.letterRegister as { id: string }[] | { letters: { id: string }[] };
    expect((Array.isArray(reg) ? reg : reg.letters).map((l) => l.id)).toContain(ids.letter);
    expect((await api('hr', 'get', `/letters/${ids.letter}/file`).expect(403)).body.message).toMatch(/This letter shows home address/);
    // HR two is not capped on the address: not refused by field access (the letter is not made yet).
    expect((await api('hr2', 'get', `/letters/${ids.letter}/file`)).status).toBe(404);
    // The Service Desk shows a colleague by their work email, never the personal one, in search and the people list.
    expect(JSON.stringify(seen.deskSearch)).toContain(`arjunU-${run}@far.test`);
    expect(leaks(await api('admin', 'get', '/desk/people-list?search=Arjun').expect(200).then((x) => x.body))).toEqual([]);
  });

  it('answer 3082: under a Hidden cap the re-verification due list leaves the type out and asking for it is refused', async () => {
    expect(((await api('hr', 'get', '/documents/reverification/due').expect(200)).body.rows as { employeeId: string }[]).map((r) => r.employeeId)).not.toContain(ids.arjun);
    const due = (await api('hr2', 'get', '/documents/reverification/due').expect(200)).body.rows as { employeeId: string; ruleId: string }[];
    const row = due.find((r) => r.employeeId === ids.arjun)!;
    expect(row).toBeDefined(); // HR two is not capped: the row is there
    await api('hr', 'post', '/documents/reverification/ask').send({ ruleId: row.ruleId, employeeId: ids.arjun }).expect(404);
    // Security review: the record's "Coming up" leaves the PAN card line out for HR (Hidden); HR two still sees it.
    const coming = async (who: Who) => (await api(who, 'get', `/documents/reverification/person/${ids.arjun}`).expect(200)).body.items as { typeName?: string }[];
    expect((await coming('hr2')).map((x) => x.typeName)).toContain('PAN card');
    expect((await coming('hr')).map((x) => x.typeName)).not.toContain('PAN card');
    // Asking for a PAN card is refused under Hidden, whether or not the person has one (nothing says it exists).
    expect((await api('hr', 'post', '/documents/requests').send({ personIds: [ids.arjunPerson], typeKey: 'pan_card' }).expect(403)).body.message).toMatch(/does not show you this person's PAN, so you cannot ask for it/);
  });

  it("the person's own change form follows the self cap", async () => {
    await ask('admin', { field: 'legalName', audience: 'self', level: 'hidden', reach: 'own' });
    const f = (await api('arjunU', 'get', '/people/me/change-form').expect(200)).body;
    expect(f.current.legal_name).toBeNull();
    expect(leaks(f)).not.toContain(LEGAL);
  });

  it('answer 3080: a Special company field is sealed, opened only with its key (recorded), masked for the person, floored', async () => {
    const BLOOD = `B-NEG-${run}`;
    const grant = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.id, name: `Special fields ${run}`, permissionsJson: JSON.stringify(['employee.special_fields.view']) } }))).id;
    await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.id, userId: users.hr2!, permissionProfileId: grant, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Medical team', scopeType: 'tenant' } }));
    token.hr2 = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.slug, email: `hr2-${run}@far.test`, password: PASSWORD }).expect(200)).body.accessToken;
    const field = (await api('admin', 'post', '/people/custom-fields').send({ entityType: 'employee', label: 'Blood group', fieldType: 'text', dataClass: 'special' }).expect(201)).body.id as string;
    const set = (await api('hr2', 'put', `/people/employees/${ids.arjun}/custom-fields`).send({ values: { [field]: BLOOD } }).expect(200)).body.fields as { id: string; value: unknown }[];
    expect(set.find((f) => f.id === field)?.value).toBe(BLOOD); // the key holder reads it in full
    const [row] = await inA((tx) => tx.$queryRawUnsafe<{ t: string | null; e: string; m: string }[]>(`SELECT value_text AS t, value_encrypted AS e, value_mask AS m FROM custom_field_values WHERE definition_id = '${field}'`));
    expect(row.t).toBeNull();
    expect(row.e).not.toContain(BLOOD);
    expect(row.m).toBe(`•••• ${BLOOD.slice(-4)}`);
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'employee.custom_fields.special_viewed', actorUserId: users.hr2 } }))).toBeGreaterThan(0);
    // HR without the key: not shown at all; the person: masked; acting for the key holder: never in full.
    const of = async (who: Who | string) => ((await request(server()).get(`/api/v1/people/employees/${ids.arjun}/custom-fields`).set('Authorization', `Bearer ${token[who as Who] ?? who}`).expect(200)).body.fields as { id: string; value: unknown }[]).find((f) => f.id === field);
    expect(await of('hr')).toBeUndefined();
    expect((await of('arjunU'))?.value).toBe(`•••• ${BLOOD.slice(-4)}`);
    await up('admin');
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.hr2}`).expect(200)).body.accessToken as string;
    const asActing = await request(server()).get(`/api/v1/people/employees/${ids.arjun}/custom-fields`).set('Authorization', `Bearer ${acting}`);
    expect([200, 404]).toContain(asActing.status); // acting reaches no more than the person could, and never the key
    expect(JSON.stringify(asActing.body)).not.toContain(BLOOD);
    // The floor: nobody without the key can be given more than Masked; a Special field never goes down a class.
    expect((await ask('admin', { field: `custom:${field}`, audience: role('hrRole'), level: 'view', reach: 'company' }, 400)).body.message).toMatch(/Special data/);
    expect((await api('admin', 'put', `/people/custom-fields/${field}`).send({ dataClass: 'internal' }).expect(400)).body.message).toMatch(/stays Special/);
    // Raising a field to Special seals the values it already has.
    const badge = (await api('admin', 'post', '/people/custom-fields').send({ entityType: 'employee', label: 'Badge', fieldType: 'text', dataClass: 'internal' }).expect(201)).body.id as string;
    await api('hr2', 'put', `/people/employees/${ids.arjun}/custom-fields`).send({ values: { [badge]: `BADGE-${run}` } }).expect(200);
    await api('admin', 'put', `/people/custom-fields/${badge}`).send({ dataClass: 'special' }).expect(200);
    const [b] = await inA((tx) => tx.$queryRawUnsafe<{ t: string | null; e: string | null }[]>(`SELECT value_text AS t, value_encrypted AS e FROM custom_field_values WHERE definition_id = '${badge}'`));
    expect(b.t).toBeNull();
    expect(b.e).toBeTruthy();
    expect((await of('hr2'))?.value).toBe(BLOOD);
    expect(((await api('hr2', 'get', `/people/employees/${ids.arjun}/custom-fields`).expect(200)).body.fields as { id: string; value: unknown }[]).find((f) => f.id === badge)?.value).toBe(`BADGE-${run}`);
    // The whole-company export carries neither the sealed value nor its mask, nor the value in the clear.
    const { tables } = await app.get(AccountService).readTables({ organizationId: org.id, isSuperAdmin: false, userId: users.admin } as never);
    const cfv = JSON.stringify(tables.custom_field_values ?? []);
    expect(cfv).not.toContain(BLOOD);
    expect(cfv).not.toContain(`BADGE-${run}`);
    expect(cfv).not.toContain('value_encrypted');
    expect(cfv).not.toContain('value_mask');
  });

  it('security review 3080: making Special twice at once loses nothing; a save racing it is sealed; the database refuses plain values', async () => {
    const LOCKER = `LOCKER-${run}`;
    const read = async (id: string) => ((await api('hr2', 'get', `/people/employees/${ids.arjun}/custom-fields`).expect(200)).body.fields as { id: string; value: unknown }[]).find((f) => f.id === id)?.value;
    const locker = (await api('admin', 'post', '/people/custom-fields').send({ entityType: 'employee', label: 'Locker', fieldType: 'text', dataClass: 'internal' }).expect(201)).body.id as string;
    await api('hr2', 'put', `/people/employees/${ids.arjun}/custom-fields`).send({ values: { [locker]: LOCKER } }).expect(200);
    const both = await Promise.all([1, 2].map(() => api('admin', 'put', `/people/custom-fields/${locker}`).send({ dataClass: 'special' })));
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(await read(locker)).toBe(LOCKER); // was an empty sealed value when the second change sealed the first one's result
    // A value saved while the field becomes Special: whichever goes first, the stored value is sealed.
    const desk = (await api('admin', 'post', '/people/custom-fields').send({ entityType: 'employee', label: 'Desk', fieldType: 'text', dataClass: 'internal' }).expect(201)).body.id as string;
    await Promise.all([api('hr2', 'put', `/people/employees/${ids.arjun}/custom-fields`).send({ values: { [desk]: `DESK-${run}` } }), api('admin', 'put', `/people/custom-fields/${desk}`).send({ dataClass: 'special' })]);
    const [d] = await inA((tx) => tx.$queryRawUnsafe<{ t: string | null; e: string | null }[]>(`SELECT value_text AS t, value_encrypted AS e FROM custom_field_values WHERE definition_id = '${desk}'`));
    expect(d.t).toBeNull();
    expect(d.e).toBeTruthy();
    // The database itself refuses a plain value for a Special field.
    await expect(inA((tx) => tx.$executeRawUnsafe(`UPDATE custom_field_values SET value_encrypted = NULL, value_mask = NULL, value_text = 'plain' WHERE definition_id = '${locker}'`))).rejects.toThrow(/kept only sealed/);
    // A candidate or job field is never Special: a clear 400, not a server error.
    for (const entityType of ['candidate', 'job']) expect((await api('admin', 'post', '/custom-fields').send({ entityType, label: `Medical ${entityType}`, fieldType: 'text', dataClass: 'special' }).expect(400)).body.message).toMatch(/Only a field about people/);
    const job = (await api('admin', 'post', '/custom-fields').send({ entityType: 'job', label: `Grade band ${run}`, fieldType: 'text' }).expect(201)).body.id as string;
    expect((await api('admin', 'patch', `/custom-fields/${job}`).send({ dataClass: 'special' }).expect(400)).body.message).toMatch(/Only a field about people/);
    // The person's "Who accessed my data" shows the full views of their Special fields, like Aadhaar.
    const log = (await api('arjunU', 'get', '/people/me/access-log').expect(200)).body.entries as { what: string; className: string }[];
    expect(log).toEqual(expect.arrayContaining([expect.objectContaining({ what: 'Special company fields', className: 'special' })]));
  });
});
