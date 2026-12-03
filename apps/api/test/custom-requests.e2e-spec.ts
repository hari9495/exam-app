import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// Platform tools group 1 part 2 (raising a company request type) against the real database (forced RLS, the app role):
// the types a person may raise (for themselves; for others with request.raise_on_behalf in scope), answers checked by the
// forms engine on the published version (a changed form refused), the company's own people, locations and cost centres,
// files of the person's own uploads (scanned before anyone opens them), Sensitive answers kept apart (P02) and shown only
// to the person, the raiser and those who may see personal data; the route of the type's policy; My requests and the
// approver's inbox; another company 404.

jest.setTimeout(300_000);

describe('Platform tools group 1 part 2: custom requests', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'colleague' | 'approver' | 'hrBlr' | 'outsider' | 'adminB' | 'empB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);
  const png = () => Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), Buffer.from(randomUUID())]);
  const upload = async (who: Who) => (await api(who, 'post', '/custom-requests/files').attach('file', png(), { filename: 'shoes.png', contentType: 'image/png' }).expect(201)).body as { id: string; name: string };
  const clean = (id: string) => inA((tx) => tx.file.updateMany({ where: { id, scanStatus: 'pending' }, data: { scanStatus: 'clean', scannedAt: new Date() } }));

  const FORM = {
    sections: [
      {
        id: 's1',
        title: 'What you need',
        columns: 1,
        fields: [
          { key: 'item', type: 'choice', label: 'Item', required: true, options: [{ value: 'shirt', label: 'Shirt' }, { value: 'shoes', label: 'Safety shoes' }] },
          { key: 'quantity', type: 'number', label: 'Quantity', required: true, min: 1, max: 10 },
          { key: 'medical', type: 'textarea', label: 'Medical reason', sensitive: true },
          { key: 'site', type: 'location', label: 'Site' },
          { key: 'buddy', type: 'person', label: 'Collected by' },
          { key: 'cc', type: 'cost_centre', label: 'Cost centre' },
          { key: 'photo', type: 'file', label: 'Photo' },
        ],
      },
    ],
    rules: [],
  };
  const typeWith = async (name: string, raisedBy: 'self' | 'self_proxy', form = FORM) => {
    const id = (await api('admin', 'post', '/request-types').send({ name }).expect(201)).body.id as string;
    await api('admin', 'put', `/request-types/${id}`).send({ name, risk: 'normal', raisedBy, mobile: true, attachments: true, form, version: 1 }).expect(200);
    await api('admin', 'post', `/request-types/${id}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'put', `/workflow/policies/custom.${id}`).send({ version: 0, steps: [{ name: 'Stores', approver: 'users', mode: 'any', userIds: [users.approver] }] }).expect(200);
    return id;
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
    planId = (await prisma.plan.create({ data: { name: `crq-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CRQ Org ${k}`, slug: `crq-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [
      ['admin', 'A', 'org_admin'],
      ['emp', 'A', 'panel'],
      ['colleague', 'A', 'panel'],
      ['approver', 'A', 'panel'],
      ['hrBlr', 'A', 'panel'],
      ['outsider', 'A', 'panel'],
      ['adminB', 'B', 'org_admin'],
      ['empB', 'B', 'panel'],
    ];
    for (const [who, k, role] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@crq-${run}.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@crq-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    for (const k of ['A', 'B'] as const) {
      await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, async (tx) => {
        const o = { organizationId: org[k].id };
        ids[`entity${k}`] = (await tx.legalEntity.create({ data: { ...o, name: `CRQ Foods ${k}`, shortName: `CRQ${k}-${run}`, isDefault: true } })).id;
        ids[`blr${k}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name: 'Bengaluru office', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
        ids[`maa${k}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name: 'Chennai office', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
        const deptId = randomUUID();
        ids[`dept${k}`] = (await tx.department.create({ data: { ...o, id: deptId, name: 'Quality', code: 'QA', path: `/${deptId}/` } })).id;
        ids[`desig${k}`] = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
        ids[`perm${k}`] = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
        ids[`cc${k}`] = (await tx.costCentre.create({ data: { ...o, legalEntityId: ids[`entity${k}`], name: 'Engineering', code: `CC-${k}` } })).id;
      });
    }
    const Y = new Date().getUTCFullYear();
    const hire = async (admin: 'admin' | 'adminB', who: Who, k: 'A' | 'B', loc: string) =>
      (
        await api(admin, 'post', '/people/employees')
          .send({ legalEntityId: ids[`entity${k}`], status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before this year (test data)', givenName: who, familyName: run, joinedOn: `${Y - 1}-06-01`, userId: users[who], workEmail: `${who}@crq-${run}.test`, assignment: { locationId: loc, departmentId: ids[`dept${k}`], designationId: ids[`desig${k}`], employmentTypeId: ids[`perm${k}`], managerEmployeeId: null } })
          .expect(201)
      ).body.id as string;
    ids.empEmp = await hire('admin', 'emp', 'A', ids.blrA);
    ids.colleagueEmp = await hire('admin', 'colleague', 'A', ids.maaA);
    ids.approverEmp = await hire('admin', 'approver', 'A', ids.blrA);
    ids.hrBlrEmp = await hire('admin', 'hrBlr', 'A', ids.blrA);
    ids.empBEmp = await hire('adminB', 'empB', 'B', ids.blrB);
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      for (const e of ['empEmp', 'colleagueEmp']) ids[`${e}Person`] = (await tx.employee.findFirstOrThrow({ where: { id: ids[e] }, select: { personId: true } })).personId;
      // Bengaluru HR: raises requests for people there and may see their personal data.
      const hr = await tx.permissionProfile.create({ data: { ...o, name: `crq-blr-hr-${run}`, permissionsJson: JSON.stringify(['request.raise_on_behalf', 'employee.personal.view', 'employee.profile.view']) } });
      await tx.roleGrant.create({ data: { ...o, userId: users.hrBlr!, permissionProfileId: hr.id, scopeType: 'location', locationId: ids.blrA, validFrom: new Date('2020-01-01T00:00:00Z'), status: 'active', reason: 'Bengaluru HR', grantedBy: users.admin } });
    });
    ids.empBPerson = await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, async (tx) => (await tx.employee.findFirstOrThrow({ where: { id: ids.empBEmp }, select: { personId: true } })).personId);
    ids.proxyType = await typeWith('Uniform request', 'self_proxy');
    ids.selfType = await typeWith('Locker request', 'self', { sections: [{ id: 's1', columns: 1, fields: [{ key: 'reason', type: 'text', label: 'Reason', required: true }] }], rules: [] } as unknown as typeof FORM);
  }, 300_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const all = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
        await tx.session.deleteMany({ where: { userId: { in: all } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('who may raise: the person for themselves; HR for people in scope on a type open to them; no employee record, only that', async () => {
    const mine = (await api('emp', 'get', '/custom-requests/types').expect(200)).body.types;
    expect(mine.map((t: { name: string }) => t.name)).toEqual(['Locker request', 'Uniform request']);
    expect(mine.every((t: { forOthers: boolean; forSelf: boolean }) => t.forSelf && !t.forOthers)).toBe(true);
    const hr = (await api('hrBlr', 'get', '/custom-requests/types').expect(200)).body.types;
    expect(hr.find((t: { name: string }) => t.name === 'Uniform request')).toMatchObject({ forOthers: true });
    expect(hr.find((t: { name: string }) => t.name === 'Locker request')).toMatchObject({ forOthers: false });
    expect((await api('outsider', 'get', '/custom-requests/types').expect(200)).body.types).toEqual([]);
    await api('outsider', 'get', `/custom-requests/types/${ids.proxyType}`).expect(404);
    const form = (await api('emp', 'get', `/custom-requests/types/${ids.proxyType}`).expect(200)).body;
    expect(form).toMatchObject({ name: 'Uniform request', version: 1, forSelf: true, forOthers: false });
    // On behalf: only people in the HR's scope (Bengaluru), by name.
    const people = (await api('hrBlr', 'get', '/custom-requests/on-behalf?q=').expect(200)).body.map((p: { label: string }) => p.label);
    expect(people).toContain(`emp ${run}`);
    expect(people).not.toContain(`colleague ${run}`);
    expect((await api('emp', 'get', '/custom-requests/on-behalf?q=').expect(200)).body).toEqual([]);
    expect((await api('adminB', 'get', '/custom-requests/types').expect(200)).body.types).toEqual([]);
  });

  it('raising: answers checked on the version shown; Sensitive answers kept apart; the route and the inboxes', async () => {
    const photo = await upload('emp');
    await clean(photo.id);
    const answers = { item: 'shoes', quantity: 2, medical: 'Plantar fasciitis', site: ids.blrA, buddy: ids.colleagueEmpPerson, cc: ids.ccA, photo: photo.id };
    const made = (await api('emp', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 1, answers }).expect(201)).body;
    ids.req = made.id;
    const row = await inA((tx) => tx.customRequest.findFirstOrThrow({ where: { id: made.id } }));
    expect(row).toMatchObject({ version: 1, personId: ids.empEmpPerson, requesterUserId: users.emp, raisedByUserId: users.emp, wfRequestId: made.requestId });
    expect(row.answers).not.toHaveProperty('medical');
    expect(row.sensitiveAnswers).toEqual({ medical: 'Plantar fasciitis' });
    const wf = await inA((tx) => tx.wfRequest.findFirstOrThrow({ where: { id: made.requestId } }));
    expect(wf).toMatchObject({ requestType: `custom.${ids.proxyType}`, title: 'Uniform request', status: 'pending' });
    expect(JSON.stringify(wf.summary)).not.toContain('Plantar');
    expect(JSON.stringify(wf.payload)).not.toContain('Plantar');
    expect(JSON.stringify(wf.summary)).toContain('Safety shoes');
    // My requests and the approver's inbox show it like a built-in request.
    const mine = (await api('emp', 'get', '/workflow/approvals/mine').expect(200)).body;
    expect(JSON.stringify(mine)).toContain(made.requestId);
    const inbox = (await api('approver', 'get', '/workflow/approvals/inbox').expect(200)).body;
    expect(JSON.stringify(inbox)).toContain('Uniform request');
    expect(JSON.stringify(inbox)).not.toContain('Plantar');
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { entityType: 'custom_request', entityId: made.id } }));
    expect(audits.map((a) => a.action)).toEqual(['custom_request.submitted']);
    expect(JSON.stringify(audits[0].metadataJson)).not.toContain('Plantar');
  });

  it('negative: tampered answers, other companies\' ids, someone else\'s file and a changed form are refused', async () => {
    const send = (answers: Record<string, unknown>, extra: Record<string, unknown> = {}) => api('emp', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 1, answers, ...extra });
    const base = { item: 'shirt', quantity: 1 };
    expect((await send({ ...base, salary: 1 }).expect(400)).body.errors).toMatchObject({ salary: 'This question is not on the form.' });
    expect((await send({ ...base, quantity: 50 }).expect(400)).body.errors).toHaveProperty('quantity');
    expect((await send({ ...base, item: 'gold' }).expect(400)).body.errors).toHaveProperty('item');
    expect((await send({ quantity: 1 }).expect(400)).body.errors).toMatchObject({ item: 'Answer this question.' });
    expect((await send({ ...base, site: ids.blrB }).expect(400)).body.errors).toMatchObject({ site: 'Choose from the list.' });
    expect((await send({ ...base, buddy: ids.empBPerson }).expect(400)).body.errors).toHaveProperty('buddy');
    expect((await send({ ...base, cc: ids.ccB }).expect(400)).body.errors).toHaveProperty('cc');
    expect((await send({ ...base, site: 'not-an-id' }).expect(400)).body.errors).toHaveProperty('site');
    const theirs = await upload('colleague');
    expect((await send({ ...base, photo: theirs.id }).expect(400)).body.errors).toMatchObject({ photo: 'Attach a file you uploaded for this request.' });
    const bad = await upload('emp');
    await inA((tx) => tx.file.update({ where: { id: bad.id }, data: { scanStatus: 'infected' } }));
    expect((await send({ ...base, photo: bad.id }).expect(400)).body.errors).toMatchObject({ photo: 'This file failed the virus check. Attach another one.' });
    await api('emp', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 1, answers: base, extra: 1 }).expect(400);
    await api('emp', 'post', '/custom-requests').send({ typeId: randomUUID(), version: 1, answers: base }).expect(404);
    // A new version is published: a request with the old one is refused; the one made earlier keeps version 1.
    const t = (await api('admin', 'get', `/request-types/${ids.proxyType}`).expect(200)).body;
    await api('admin', 'put', `/request-types/${ids.proxyType}`).send({ name: 'Uniform request', risk: 'normal', raisedBy: 'self_proxy', mobile: true, attachments: true, form: { ...FORM, sections: [{ ...FORM.sections[0], title: 'What you need now' }] }, version: t.version }).expect(200);
    await api('admin', 'post', `/request-types/${ids.proxyType}/publish`).send({ version: t.version + 1 }).expect(200);
    expect((await send(base).expect(409)).body).toMatchObject({ code: 'FORM_CHANGED', version: 2 });
    await send(base, { version: 2 }).expect(201);
    expect((await api('emp', 'get', `/custom-requests/${ids.req}`).expect(200)).body).toMatchObject({ version: 1 });
  });

  it('negative: raising for someone else needs a type open to it and request.raise_on_behalf for that person', async () => {
    await api('emp', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 2, answers: { item: 'shirt', quantity: 1 }, personId: ids.colleagueEmpPerson }).expect(403);
    await api('hrBlr', 'post', '/custom-requests').send({ typeId: ids.selfType, version: 1, answers: { reason: 'Needs one' }, personId: ids.empEmpPerson }).expect(403);
    await api('hrBlr', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 2, answers: { item: 'shirt', quantity: 1 }, personId: ids.colleagueEmpPerson }).expect(403);
    await api('outsider', 'post', '/custom-requests').send({ typeId: ids.selfType, version: 1, answers: { reason: 'Needs one' } }).expect(403);
    const made = (await api('hrBlr', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 2, answers: { item: 'shirt', quantity: 1, medical: 'Allergy to the fabric' }, personId: ids.empEmpPerson }).expect(201)).body;
    const row = await inA((tx) => tx.customRequest.findFirstOrThrow({ where: { id: made.id } }));
    expect(row).toMatchObject({ personId: ids.empEmpPerson, requesterUserId: users.emp, raisedByUserId: users.hrBlr });
    const wf = await inA((tx) => tx.wfRequest.findFirstOrThrow({ where: { id: made.requestId } }));
    expect(wf.title).toBe(`Uniform request for emp ${run}`);
    ids.proxyReq = made.id;
  });

  it('scope: who reads the answers (P02): the person, the raiser and personal-data holders all; the approver not the Sensitive ones; others 404', async () => {
    const all = (await api('emp', 'get', `/custom-requests/${ids.req}`).expect(200)).body;
    expect(all).toMatchObject({ sensitiveHidden: false, answers: expect.objectContaining({ medical: 'Plantar fasciitis', item: 'shoes' }) });
    expect(all.form.sections[0].fields.map((f: { key: string }) => f.key)).toContain('medical');
    const hr = (await api('hrBlr', 'get', `/custom-requests/${ids.req}`).expect(200)).body;
    expect(hr.answers.medical).toBe('Plantar fasciitis');
    const appr = (await api('approver', 'get', `/custom-requests/${ids.req}`).expect(200)).body;
    expect(appr).toMatchObject({ sensitiveHidden: true });
    expect(appr.answers).not.toHaveProperty('medical');
    expect(JSON.stringify(appr)).not.toContain('Plantar');
    expect(appr.form.sections[0].fields.map((f: { key: string }) => f.key)).not.toContain('medical');
    await api('colleague', 'get', `/custom-requests/${ids.req}`).expect(404);
    await api('outsider', 'get', `/custom-requests/${ids.req}`).expect(404);
    await api('adminB', 'get', `/custom-requests/${ids.req}`).expect(404);
    // The raiser reads what they entered for the person.
    expect((await api('hrBlr', 'get', `/custom-requests/${ids.proxyReq}`).expect(200)).body.answers.medical).toBe('Allergy to the fabric');
    // Files: only to those who may read that answer, and only once clean.
    const photo = all.answers.photo as string;
    await api('approver', 'get', `/custom-requests/${ids.req}/files/${photo}`).expect(200);
    await api('colleague', 'get', `/custom-requests/${ids.req}/files/${photo}`).expect(404);
    await api('approver', 'get', `/custom-requests/${ids.req}/files/${randomUUID()}`).expect(404);
    // A fresh upload goes through the scanner (FilesService.bytes refuses anything not clean); attaching it straight away works.
    const fresh = await upload('emp');
    await api('emp', 'post', '/custom-requests').send({ typeId: ids.proxyType, version: 2, answers: { item: 'shirt', quantity: 1, photo: fresh.id } }).expect(201);
    expect(['pending', 'clean']).toContain((await inA((tx) => tx.file.findFirstOrThrow({ where: { id: fresh.id } }))).scanStatus);
  });

  it('negative: pickers list only the company\'s own; a bad kind is refused', async () => {
    const locs = (await api('emp', 'get', '/custom-requests/pick?kind=locations&q=').expect(200)).body.map((x: { id: string }) => x.id);
    expect(locs).toEqual(expect.arrayContaining([ids.blrA, ids.maaA]));
    expect(locs).not.toContain(ids.blrB);
    await api('emp', 'get', '/custom-requests/pick?kind=salaries&q=').expect(400);
  });
});
