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
import { addDays, todayIst } from '../src/org-structure/org-validation';
import { markSteppedUp } from './fixtures/step-up';

// Item 106 (answers 3038, 3060, 3061), against the real database (forced RLS, the app role): field access caps on the
// employee record. With no caps nothing changes; a cap only narrows what keys open (never opens more); closing applies
// at once and opening waits for a second person (own session, security key, audited; never the maker); the floor is
// enforced by the API; the profile, reveal, edits and the person's own data all go through the one gate; another
// company, someone without the key, and a scoped admin are refused; the directory carries no governed value.
jest.setTimeout(400_000);

describe('Item 106: field access', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  let planId = '';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'admin2' | 'adminB' | 'hrbp' | 'recruiter' | 'scoped' | 'arjunU' | 'divyaU' | 'hirer';
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const up = (who: Who) => markSteppedUp(tenantPrisma, token[who]!);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const PHONE = `98${String(Date.now()).slice(-8)}`;
  const ask = async (who: Who, body: Record<string, unknown>, expect = 201) => {
    await up(who);
    return api(who, 'post', '/access/field-access/changes').send({ reason: 'Shift leads need to call their team.', ...body }).expect(expect);
  };
  const profileOf = async (who: Who, employee: string) => (await api(who, 'get', `/people/employees/${employee}/profile`).expect(200)).body;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `fa-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `FA ${k} ${run}`, slug: `fa-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      const id = randomUUID();
      await tx.department.create({ data: { ...o, id, name: 'OPS', code: 'OPS', path: `/${id}/`, parentId: null } });
      ids.ops = id;
      ids.analyst = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
      ids.g2 = (await tx.grade.create({ data: { ...o, name: 'G2', code: 'G2', rank: 2 } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const profile = async (name: string, keys: string[]) => (await tenantPrisma.forTenant(asA(), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name, permissionsJson: JSON.stringify(keys) } }))).id;
    ids.hrbpRole = await profile(`HRBP ${run}`, ['employee.profile.view', 'employee.personal.view', 'employee.identity.view', 'employee.profile.edit', 'employee.change.manage', 'employee.change.approve']);
    ids.recruiterRole = await profile(`Recruiter ${run}`, ['employee.profile.view']);
    ids.accessRole = await profile(`Access admin ${run}`, ['access.role.manage']);
    ids.hirerRole = await profile(`HR hiring ${run}`, ['employee.profile.view', 'employee.change.manage', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage', 'employee.personal.view', 'employee.profile.edit', 'employee.identity.view', 'org.structure.view']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null],
      ['admin2', 'A', 'org_admin', null],
      ['adminB', 'B', 'org_admin', null],
      ['hrbp', 'A', 'panel', ids.hrbpRole],
      ['recruiter', 'A', 'panel', ids.recruiterRole],
      ['scoped', 'A', 'panel', null],
      ['arjunU', 'A', 'panel', null],
      ['divyaU', 'A', 'panel', null],
      ['hirer', 'A', 'panel', ids.hirerRole],
    ];
    for (const [who, k, role, permissionProfileId] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@fa.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@fa.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    // A limited-scope access admin: the key only for one legal entity (field access is company-wide, so refused).
    await tenantPrisma.forTenant(asA(), (tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.scoped!, permissionProfileId: ids.accessRole, scopeType: 'legal_entity', legalEntityId: ids.kf, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Scoped access admin' } }));
    token.scoped = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `scoped-${run}@fa.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // Divya manages Arjun; both have logins. Hired as HR does (the hire's pay is not part of this).
    const hire = async (given: string, who: Who, managerEmployeeId: string | null) => {
      const userId = users[who]!;
      await up('hirer');
      const res = await api('hirer', 'post', '/people/employees')
        .send({ legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', overrideReason: 'Migrated from the old system', joinedOn: addDays(todayIst(), -400), givenName: given, workEmail: `${who}-${run}@fa.test`, userId, assignment: { locationId: ids.blr, departmentId: ids.ops, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId }, compensation: { currency: 'INR', annualCtc: '500000' } });
      if (res.status !== 201) throw new Error(`hire ${given}: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.id as string;
    };
    ids.divya = await hire('Divya', 'divyaU', null);
    ids.arjun = await hire('Arjun', 'arjunU', ids.divya);
    const saved = await api('arjunU', 'put', `/people/employees/${ids.arjun}/personal`).send({ personalPhone: PHONE, personalEmail: `arjun.home-${run}@fa.test`, dateOfBirth: '1994-05-17', gender: 'male', addressLine1: '12 Lake Road', city: 'Bengaluru', stateCode: 'IN-KA', country: 'IN', postalCode: '560001' });
    if (saved.status !== 200) throw new Error(`personal: ${saved.status} ${JSON.stringify(saved.body)}`);
    // Identifiers as the app stores them (sealed, keyed hash, last four).
    const crypto = moduleRef.get(OrgSecretsCryptoService);
    const seal = (kind: string, v: string) => ({ [`${kind}Enc`]: sealValue(crypto, org.A.id, ids.arjun, v), [`${kind}Hash`]: hashValue(crypto, org.A.id, kind, v), [`${kind}Last4`]: v.slice(-4) });
    await tenantPrisma.forTenant(asA(), (tx) => tx.employeeIdentifiers.create({ data: { organizationId: org.A.id, employeeId: ids.arjun, legalName: `Arjun Kumar ${run}`, ...seal('pan', 'ABCPK1234F'), ...seal('aadhaar', '468135790248') } }));
    // The company's own employee fields (answer 3061): a Personal one and a Confidential one, with Arjun's values.
    await tenantPrisma.forTenant(asA(), async (tx) => {
      const def = (key: string, label: string, dataClass: string, archivedAt: Date | null = null) => tx.customFieldDefinition.create({ data: { organizationId: org.A.id, entityType: 'employee', key: `${key}_${run}`, label, fieldType: 'text', dataClass, archivedAt } });
      ids.shirt = (await def('shirt', 'T-shirt size', 'personal')).id;
      ids.blood = (await def('blood', 'Blood group', 'confidential')).id;
      ids.gone = (await def('gone', 'Old field', 'personal', new Date())).id;
      for (const [d, v] of [[ids.shirt, `XL-${run}`], [ids.blood, `B-POS-${run}`]]) await tx.customFieldValue.create({ data: { organizationId: org.A.id, definitionId: d!, entityType: 'employee', entityId: ids.arjun, valueText: v } });
    });
    ids.otherDef = (await tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.customFieldDefinition.create({ data: { organizationId: org.B.id, entityType: 'employee', key: `b_${run}`, label: 'B field', fieldType: 'text', dataClass: 'personal' } }))).id;
  }, 400_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('no caps: nothing changes (HRBP sees the phone, PAN masked, reveal allowed)', async () => {
    const p = await profileOf('hrbp', ids.arjun);
    expect(p.personal.personalPhone).toContain(PHONE.slice(-9));
    expect(p.identity.pan).toBe('•••• 234F');
    expect(p.fields).toMatchObject({ personalPhone: 'edit', pan: 'view', aadhaar: 'masked' });
    await up('hrbp');
    expect((await api('hrbp', 'post', `/people/employees/${ids.arjun}/identity/reveal`).send({ field: 'pan' }).expect(201)).body.value).toBe('ABCPK1234F');
  });

  it('closing applies at once, audited: HRBP no longer sees the phone; PAN masked stops a reveal', async () => {
    const r = (await ask('admin', { field: 'personalPhone', audience: `role:${ids.hrbpRole}`, level: 'hidden', reach: 'own' })).body;
    expect(r.status).toBe('applied');
    expect(await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { action: 'field_access.change.applied', entityId: r.id, actorUserId: users.admin } }))).toBe(1);
    const p = await profileOf('hrbp', ids.arjun);
    expect(p.personal.personalPhone).toBeNull();
    expect(JSON.stringify(p)).not.toContain(PHONE.slice(-9));
    expect((await ask('admin', { field: 'pan', audience: `role:${ids.hrbpRole}`, level: 'masked', reach: 'company' })).body.status).toBe('applied');
    await up('hrbp');
    expect((await api('hrbp', 'post', `/people/employees/${ids.arjun}/identity/reveal`).send({ field: 'pan' }).expect(403)).body.message).toMatch(/masked/);
    expect((await profileOf('hrbp', ids.arjun)).identity.pan).toBe('•••• 234F');
  });

  it('a masked personal field shows only its last four characters, cut on the server', async () => {
    await ask('admin', { field: 'personalEmail', audience: `role:${ids.hrbpRole}`, level: 'masked', reach: 'company' });
    const p = await profileOf('hrbp', ids.arjun);
    expect(p.personal.personalEmail).toBe('•••• test');
    expect(JSON.stringify(p)).not.toContain(`arjun.home-${run}`);
  });

  it('opening waits for a second person: the maker cannot approve; another admin can; then it applies', async () => {
    const r = (await ask('admin', { field: 'personalPhone', audience: `role:${ids.hrbpRole}`, level: 'view', reach: 'company' })).body;
    expect(r.status).toBe('pending');
    expect((await profileOf('hrbp', ids.arjun)).personal.personalPhone).toBeNull();
    await ask('admin', { field: 'personalPhone', audience: `role:${ids.hrbpRole}`, level: 'view', reach: 'entity' }, 409); // one open change per field and role
    await up('admin');
    expect((await api('admin', 'post', `/access/field-access/changes/${r.id}/approve`).expect(403)).body.message).toMatch(/another person/);
    await up('admin2');
    await api('admin2', 'post', `/access/field-access/changes/${r.id}/approve`).expect(200);
    expect((await profileOf('hrbp', ids.arjun)).personal.personalPhone).toContain(PHONE.slice(-9));
    expect(await tenantPrisma.forTenant(asA(), (tx) => tx.auditLog.count({ where: { action: 'field_access.change.approved', entityId: r.id, actorUserId: users.admin2 } }))).toBe(1);
    // The database refuses an opening applied by its own maker.
    await expect(tenantPrisma.forTenant(asA(), (tx) => tx.fieldAccessChange.create({ data: { organizationId: org.A.id, fieldSource: 'builtin', fieldKey: 'gender', audience: 'manager', fromLevel: 'hidden', fromReach: 'own', toLevel: 'view', toReach: 'company', reason: 'x', status: 'applied', raisedBy: users.admin!, decidedBy: users.admin! } }))).rejects.toThrow();
  });

  it('send back: another admin returns it with a note; the cap stays', async () => {
    const r = (await ask('admin', { field: 'pan', audience: `role:${ids.hrbpRole}`, level: 'view', reach: 'company' })).body;
    await api('admin', 'post', `/access/field-access/changes/${r.id}/send-back`).send({ note: 'Use a reason we can audit.' }).expect(403);
    await api('admin2', 'post', `/access/field-access/changes/${r.id}/send-back`).send({ note: 'Use a reason we can audit.' }).expect(200);
    await up('hrbp');
    await api('hrbp', 'post', `/people/employees/${ids.arjun}/identity/reveal`).send({ field: 'pan' }).expect(403);
  });

  it('the floor: Aadhaar past Masked, and PAN for a role or managers without the identity key, are refused by the API', async () => {
    expect((await ask('admin', { field: 'aadhaar', audience: `role:${ids.hrbpRole}`, level: 'view', reach: 'company' }, 400)).body.message).toMatch(/Special data: it never opens past Masked/);
    expect((await ask('admin', { field: 'pan', audience: `role:${ids.recruiterRole}`, level: 'view', reach: 'company' }, 400)).body.message).toMatch(/statutory identity/);
    await ask('admin', { field: 'pan', audience: 'manager', level: 'view', reach: 'team' }, 400);
    await ask('admin', { field: 'aadhaar', audience: 'self', level: 'view', reach: 'own' }, 400);
  });

  it('a cap never opens what keys do not: a manager without the personal key still sees no phone', async () => {
    await ask('admin', { field: 'personalPhone', audience: 'manager', level: 'masked', reach: 'team' });
    const r = (await ask('admin', { field: 'personalPhone', audience: 'manager', level: 'view', reach: 'team' })).body;
    await up('admin2');
    await api('admin2', 'post', `/access/field-access/changes/${r.id}/approve`).expect(200);
    const p = await profileOf('divyaU', ids.arjun);
    expect(p.personal).toBeNull();
    expect(JSON.stringify(p)).not.toContain(PHONE.slice(-9));
  });

  it("the person's own cap: a field they may not edit is refused; others still save; their own data export follows the cap", async () => {
    await ask('admin', { field: 'dateOfBirth', audience: 'self', level: 'view', reach: 'own' });
    expect((await api('arjunU', 'put', `/people/employees/${ids.arjun}/personal`).send({ dateOfBirth: '1994-05-18' }).expect(403)).body.message).toMatch(/Date of birth/);
    await api('arjunU', 'put', `/people/employees/${ids.arjun}/personal`).send({ personalEmail: `arjun.new-${run}@fa.test` }).expect(200);
    await ask('admin', { field: 'gender', audience: 'self', level: 'hidden', reach: 'own' });
    expect((await profileOf('arjunU', ids.arjun)).fields.gender).toBe('hidden');
  });

  it('reach: a cap for the entity hides the field from a role holder with no record in it', async () => {
    await ask('admin', { field: 'address', audience: `role:${ids.hrbpRole}`, level: 'view', reach: 'entity' });
    expect((await profileOf('hrbp', ids.arjun)).fields.address).toBe('hidden'); // HRBP has no employee record: not in the entity
  });

  it('negative: no key, a scoped admin, and another company', async () => {
    await api('hrbp', 'get', '/access/field-access').expect(403);
    await api('scoped', 'get', '/access/field-access').expect(403);
    await up('scoped');
    await api('scoped', 'post', '/access/field-access/changes').send({ field: 'gender', audience: 'manager', level: 'hidden', reach: 'own', reason: 'x' }).expect(403);
    const listB = (await api('adminB', 'get', '/access/field-access').expect(200)).body;
    expect(listB.caps).toEqual([]);
    expect(listB.pending).toEqual([]);
    const pendingA = (await ask('admin', { field: 'gender', audience: 'manager', level: 'masked', reach: 'company' })).body;
    expect(pendingA.status).toBe('applied');
    await up('adminB');
    await api('adminB', 'post', `/access/field-access/changes/${pendingA.id}/approve`).expect(404);
    await ask('admin', { field: 'gender', audience: 'role:00000000-0000-4000-8000-000000000000', level: 'hidden', reach: 'own' }, 400);
  });

  it('the view lists every built-in field, the roles and the caps; preview says who gains or loses', async () => {
    const v = (await api('admin', 'get', '/access/field-access').expect(200)).body;
    expect(v.fields.map((f: { key: string }) => f.key)).toEqual(expect.arrayContaining(['personalPhone', 'pan', 'aadhaar', 'bankAccount']));
    expect(v.audiences.map((a: { id: string }) => a.id)).toEqual(expect.arrayContaining(['self', 'manager', `role:${ids.hrbpRole}`]));
    expect(v.caps.some((c: { field: string; audience: string; level: string }) => c.field === 'personalPhone' && c.audience === `role:${ids.hrbpRole}` && c.level === 'view')).toBe(true);
    const p = (await api('admin', 'post', '/access/field-access/preview').send({ field: 'gender', audience: `role:${ids.hrbpRole}`, level: 'hidden', reach: 'own' }).expect(200)).body;
    expect(p).toMatchObject({ gains: 0, loses: 1, opening: false });
  });

  it('the directory carries none of the governed values', async () => {
    const dir = await api('hrbp', 'get', '/people/directory').expect(200);
    expect(JSON.stringify(dir.body)).not.toContain(PHONE.slice(-9));
    expect(JSON.stringify(dir.body)).not.toContain('234F');
  });

  // ---------------------------------------------------------------- custom fields (answer 3061)
  const customOf = async (who: Who) => (await api(who, 'get', `/people/employees/${ids.arjun}/custom-fields`).expect(200)).body.fields as { id: string; value: string | null; canEdit: boolean }[];
  const cf = (key: string) => `custom:${ids[key]}`;

  it('custom: no caps, nothing changes (HRBP reads and edits the Personal field; the Confidential one masked)', async () => {
    const f = await customOf('hrbp');
    expect(f.find((x) => x.id === ids.shirt)).toMatchObject({ value: `XL-${run}`, canEdit: true });
    expect(f.find((x) => x.id === ids.blood)?.value).toBe(`•••• ${run.slice(-4)}`);
    expect((await customOf('recruiter')).map((x) => x.id)).not.toContain(ids.shirt); // no personal key: a cap never opens it
  });

  it('custom: closing hides the field on the server and stops edits; masked shows the last four', async () => {
    expect((await ask('admin', { field: cf('shirt'), audience: `role:${ids.hrbpRole}`, level: 'masked', reach: 'company' })).body.status).toBe('applied');
    let f = await customOf('hrbp');
    expect(f.find((x) => x.id === ids.shirt)).toMatchObject({ value: `•••• ${run.slice(-4)}`, canEdit: false });
    await api('hrbp', 'put', `/people/employees/${ids.arjun}/custom-fields`).send({ values: { [ids.shirt!]: 'S' } }).expect(403);
    await ask('admin', { field: cf('shirt'), audience: `role:${ids.hrbpRole}`, level: 'hidden', reach: 'own' });
    f = await customOf('hrbp');
    expect(f.map((x) => x.id)).not.toContain(ids.shirt);
    expect(JSON.stringify(f)).not.toContain(`XL-${run}`);
  });

  it('custom: opening waits for a second person; the maker cannot approve; then it applies', async () => {
    const r = (await ask('admin', { field: cf('shirt'), audience: `role:${ids.hrbpRole}`, level: 'view', reach: 'company' })).body;
    expect(r.status).toBe('pending');
    await up('admin');
    await api('admin', 'post', `/access/field-access/changes/${r.id}/approve`).expect(403);
    await up('admin2');
    await api('admin2', 'post', `/access/field-access/changes/${r.id}/approve`).expect(200);
    expect((await customOf('hrbp')).find((x) => x.id === ids.shirt)).toMatchObject({ value: `XL-${run}`, canEdit: false });
    const rule = await tenantPrisma.forTenant(asA(), (tx) => tx.fieldAccessRule.findFirst({ where: { organizationId: org.A.id, fieldSource: 'custom', fieldKey: ids.shirt!, audience: `role:${ids.hrbpRole}` } }));
    expect(rule).toMatchObject({ level: 'view', reach: 'company' });
  });

  it('custom: a Confidential field takes the floor (a role without the identity key, managers); a holder of the key may be capped', async () => {
    expect((await ask('admin', { field: cf('blood'), audience: `role:${ids.recruiterRole}`, level: 'view', reach: 'company' }, 400)).body.message).toMatch(/Blood group is a Confidential company field: it never opens past Masked/);
    await ask('admin', { field: cf('blood'), audience: 'manager', level: 'view', reach: 'team' }, 400);
    expect((await ask('admin', { field: cf('blood'), audience: `role:${ids.hrbpRole}`, level: 'hidden', reach: 'own' })).body.status).toBe('applied');
    expect((await customOf('hrbp')).map((x) => x.id)).not.toContain(ids.blood);
  });

  it("custom: the person's own cap: they still read it but cannot change it", async () => {
    await ask('admin', { field: cf('shirt'), audience: 'self', level: 'view', reach: 'own' });
    expect((await customOf('arjunU')).find((x) => x.id === ids.shirt)).toMatchObject({ value: `XL-${run}`, canEdit: false });
    await api('arjunU', 'put', `/people/employees/${ids.arjun}/custom-fields`).send({ values: { [ids.shirt!]: 'M' } }).expect(403);
  });

  it('custom negatives: an archived field, another company\'s field and an unknown id are refused; a bad key is a 400', async () => {
    for (const id of [ids.gone, ids.otherDef, randomUUID()]) expect((await ask('admin', { field: `custom:${id}`, audience: 'manager', level: 'hidden', reach: 'own' }, 400)).body.message).toBe('No such field.');
    await ask('admin', { field: 'custom:not-a-uuid', audience: 'manager', level: 'hidden', reach: 'own' }, 400);
    const listB = (await api('adminB', 'get', '/access/field-access').expect(200)).body;
    expect(listB.fields.map((f: { key: string }) => f.key)).not.toContain(cf('shirt'));
    expect(listB.history).toEqual([]);
  });

  it('custom: the matrix lists the live company fields with their class and floor; history names them', async () => {
    const v = (await api('admin', 'get', '/access/field-access').expect(200)).body;
    expect(v.fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: cf('shirt'), label: 'T-shirt size', group: 'Additional details', cls: 'personal', statutory: false, custom: true }),
      expect.objectContaining({ key: cf('blood'), cls: 'confidential', statutory: true, floorKey: 'employee.identity.view' }),
    ]));
    expect(v.fields.map((f: { key: string }) => f.key)).not.toContain(cf('gone'));
    expect(v.history.some((h: { field: string }) => h.field === cf('shirt'))).toBe(true);
    expect(v.caps.some((c: { field: string }) => c.field === cf('blood'))).toBe(true);
  });

  it('custom: the directory carries no company field values (no other reader exists: the readers guard)', async () => {
    const dir = await api('admin', 'get', '/people/directory').expect(200);
    expect(JSON.stringify(dir.body)).not.toContain(`XL-${run}`);
    expect(JSON.stringify(dir.body)).not.toContain(`B-POS-${run}`);
  });
});

