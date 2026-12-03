import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// Platform tools group 1 (request types and custom forms) against the real database (forced RLS, the app role).
//  part 1  PLT-24: a company's own request type: a draft form on the P18 forms engine (checked on the server, tampered
//          forms refused), Publish freezes a numbered version that never changes, the approval route is the approval
//          policy 'custom.<id>' (starter route until one is saved), retire; versioned and audited; others 403, another
//          company 404.

jest.setTimeout(300_000);

describe('Platform tools group 1: request types', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'adminB' | 'entityAdmin';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);

  const FORM = {
    sections: [
      {
        id: 's1',
        title: 'What you need',
        columns: 2,
        fields: [
          { key: 'item', type: 'choice', label: 'Item', required: true, options: [{ value: 'shirt', label: 'Shirt' }, { value: 'shoes', label: 'Safety shoes' }] },
          { key: 'size', type: 'choice', label: 'Size', options: [{ value: 's', label: 'S' }, { value: 'm', label: 'M' }, { value: 'l', label: 'L' }] },
          { key: 'quantity', type: 'number', label: 'Quantity', required: true, min: 1, max: 10 },
          { key: 'reason', type: 'textarea', label: 'Reason', max: 500 },
        ],
      },
    ],
    rules: [{ id: 'r1', when: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'item', operator: 'is', value: 'shoes' }] }, then: [{ action: 'hide', field: 'size' }] }],
  };
  const settings = { risk: 'low', raisedBy: 'self_proxy', mobile: true, attachments: false };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rqt-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RQT Org ${k}`, slug: `rqt-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['admin', 'emp', 'adminB'] as Who[]) {
      const k = who === 'adminB' ? 'B' : 'A';
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@rqt-${run}.test`, name: `${who} ${run}`, passwordHash, role: who === 'emp' ? 'panel' : 'org_admin' } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@rqt-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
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

  // ------------------------------------------------------------------------------------------ part 1

  it('PLT-24: a draft type, its form saved and checked on the server, versioned; a duplicate name refused', async () => {
    ids.type = (await api('admin', 'post', '/request-types').send({ name: 'Uniform request', description: 'Uniforms and PPE' }).expect(201)).body.id;
    await api('admin', 'post', '/request-types').send({ name: 'uniform REQUEST' }).expect(409);
    const draft = (await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body;
    expect(draft).toMatchObject({ name: 'Uniform request', status: 'draft', publishedVersion: null, version: 1, effect: 'record', form: { sections: [], rules: [] }, versions: [], route: { starter: true, policyKey: `custom.${ids.type}` } });
    expect(draft.fieldTypes.map((t: { value: string }) => t.value)).not.toContain('asset');
    expect((await api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form: FORM, version: 1 }).expect(200)).body).toEqual({ id: ids.type, version: 2 });
    await api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form: FORM, version: 1 }).expect(409);
    const saved = (await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body;
    expect(saved).toMatchObject({ risk: 'low', raisedBy: 'self_proxy', changed: true });
    expect(saved.form.sections[0].fields.map((f: { key: string }) => f.key)).toEqual(['item', 'size', 'quantity', 'reason']);
    const list = (await api('admin', 'get', '/request-types').expect(200)).body;
    expect(list).toMatchObject({ limit: 50, used: 1, types: [expect.objectContaining({ id: ids.type, status: 'draft', fields: 4, route: 'Reporting manager → HR', updatedBy: `admin ${run}` })] });
  });

  it('negative PLT-24: tampered forms are refused by the forms engine, nothing is saved', async () => {
    const put = (form: unknown) => api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form, version: 2 });
    const field = (f: Record<string, unknown>) => ({ sections: [{ id: 's1', columns: 1, fields: [f] }], rules: [] });
    // A desk-only picker, an unknown part (code smuggled in a field), a key with a path, a bad choice value.
    expect((await put(field({ key: 'laptop', type: 'asset', label: 'Laptop' })).expect(400)).body.message).toMatch(/cannot use this kind of field/);
    expect((await put(field({ key: 'x', type: 'text', label: 'X', onChange: 'fetch("//evil")' })).expect(400)).body.message).toMatch(/unknown part/);
    await put(field({ key: '__proto__.polluted', type: 'text', label: 'X' })).expect(400);
    await put(field({ key: 'item', type: 'choice', label: 'Item', options: [{ value: '<script>', label: 'X' }] })).expect(400);
    // A form rule on a field that is not on the form; a formula on a missing field; over the limits.
    await put({ ...FORM, rules: [{ id: 'r1', when: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'nope', operator: 'is', value: 'x' }] }, then: [{ action: 'hide', field: 'size' }] }] }).expect(400);
    await put(field({ key: 'total', type: 'formula', label: 'Total', formula: { op: 'add', args: [{ field: 'missing' }] } })).expect(400);
    await put({ sections: Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, columns: 1, fields: [] })), rules: [] }).expect(400);
    // The DTO refuses unknown settings and a bad risk.
    await api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, risk: 'none', form: FORM, version: 2 }).expect(400);
    await api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, effect: 'payroll', form: FORM, version: 2 }).expect(400);
    expect((await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body.version).toBe(2);
  });

  it('PLT-24: Publish freezes version 1; a later draft publishes version 2 while version 1 never changes', async () => {
    const empty = (await api('admin', 'post', '/request-types').send({ name: 'Empty form' }).expect(201)).body.id;
    expect((await api('admin', 'post', `/request-types/${empty}/publish`).send({ version: 1 }).expect(400)).body.message).toBe('Add at least one field before you publish.');
    await api('admin', 'post', `/request-types/${empty}/retire`).send({ version: 1 }).expect(409);
    await api('admin', 'post', `/request-types/${ids.type}/publish`).send({ version: 1 }).expect(409);
    expect((await api('admin', 'post', `/request-types/${ids.type}/publish`).send({ version: 2 }).expect(200)).body).toEqual({ id: ids.type, publishedVersion: 1, version: 3 });
    expect((await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body).toMatchObject({ status: 'published', publishedVersion: 1, changed: false, versions: [expect.objectContaining({ version: 1, fields: 4, publishedBy: `admin ${run}` })] });
    const more = { ...FORM, sections: [{ ...FORM.sections[0], fields: [...FORM.sections[0].fields, { key: 'site', type: 'location', label: 'Site' }] }] };
    await api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form: more, version: 3 }).expect(200);
    expect((await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body.changed).toBe(true);
    await api('admin', 'post', `/request-types/${ids.type}/publish`).send({ version: 4 }).expect(200);
    const v = await inA((tx) => tx.requestTypeVersion.findMany({ where: { typeId: ids.type }, orderBy: { version: 'asc' } }));
    expect(v.map((x) => [x.version, (x.form as { sections: { fields: unknown[] }[] }).sections[0].fields.length])).toEqual([
      [1, 4],
      [2, 5],
    ]);
    // A published version is history: the database refuses a change, even from the app role.
    await expect(inA((tx) => tx.requestTypeVersion.update({ where: { id: v[0].id }, data: { form: {} } }))).rejects.toThrow(/cannot change/);
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { entityType: 'request_type', entityId: ids.type }, orderBy: { createdAt: 'asc' } }));
    expect(audits.map((a) => a.action)).toEqual(['request_type.created', 'request_type.draft_saved', 'request_type.published', 'request_type.draft_saved', 'request_type.published']);
  });

  it('PLT-24/PLT-12: the route is the approval policy custom.<id>: starter until saved, rules on its own answers', async () => {
    const key = `custom.${ids.type}`;
    const pol = (await api('admin', 'get', '/workflow/policies').expect(200)).body;
    const t = pol.types.find((x: { key: string }) => x.key === key);
    expect(t).toMatchObject({ label: 'Uniform request', group: 'Custom requests', mode: 'full', version: 0, steps: null, builtIn: 'Reporting manager, then HR (the starter route)' });
    expect(t.fields.map((f: { key: string }) => f.key)).toEqual(['item', 'size', 'quantity', 'reason', 'site']);
    const tryStarter = (await api('admin', 'post', `/workflow/policies/${key}/try`).send({ values: { quantity: 2 } }).expect(200)).body;
    expect(tryStarter.steps.map((s: { name: string }) => s.name)).toEqual(['Reporting manager', 'HR']);
    const rule = { name: 'Many items', when: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'quantity', operator: 'gt', value: 5 }] }, steps: [{ name: 'Stores head', approver: 'hr', mode: 'any' }] };
    await api('admin', 'put', `/workflow/policies/${key}`).send({ version: 0, steps: [{ name: 'Manager', approver: 'manager', mode: 'any' }], rules: [rule] }).expect(200);
    // Negative: a rule on a value the form does not have; a stale version.
    await api('admin', 'put', `/workflow/policies/${key}`).send({ version: 1, steps: [{ name: 'Manager', approver: 'manager', mode: 'any' }], rules: [{ ...rule, when: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'salary', operator: 'gt', value: 5 }] } }] }).expect(400);
    await api('admin', 'put', `/workflow/policies/${key}`).send({ version: 0, steps: [{ name: 'Manager', approver: 'manager', mode: 'any' }] }).expect(409);
    const route = (await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body.route;
    expect(route).toMatchObject({ starter: false, words: 'Manager', rules: 1, policyVersion: 1 });
    const many = (await api('admin', 'post', `/workflow/policies/${key}/try`).send({ values: { quantity: 8 } }).expect(200)).body;
    expect(many).toMatchObject({ rule: 'Many items', steps: [expect.objectContaining({ name: 'Stores head' })] });
    await api('admin', 'get', `/workflow/policies/${key}/requests`).expect(200);
  });

  it('PLT-24: retire stops changes and takes it off the policy editor; its versions stay', async () => {
    await api('admin', 'post', `/request-types/${ids.type}/retire`).send({ version: 4 }).expect(409);
    await api('admin', 'post', `/request-types/${ids.type}/retire`).send({ version: 5 }).expect(200);
    await api('admin', 'post', `/request-types/${ids.type}/retire`).send({ version: 6 }).expect(409);
    await api('admin', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form: FORM, version: 6 }).expect(409);
    await api('admin', 'post', `/request-types/${ids.type}/publish`).send({ version: 6 }).expect(409);
    expect((await api('admin', 'get', '/workflow/policies').expect(200)).body.types.some((x: { key: string }) => x.key === `custom.${ids.type}`)).toBe(false);
    await api('admin', 'put', `/workflow/policies/custom.${ids.type}`).send({ version: 1, steps: [{ name: 'HR', approver: 'hr', mode: 'any' }] }).expect(404);
    expect((await api('admin', 'get', `/request-types/${ids.type}`).expect(200)).body).toMatchObject({ status: 'retired', publishedVersion: 2, versions: [expect.objectContaining({ version: 2 }), expect.objectContaining({ version: 1 })] });
    // A retired name stays taken (its requests keep it); the count of types in use drops.
    await api('admin', 'post', '/request-types').send({ name: 'Uniform request' }).expect(409);
    expect((await api('admin', 'get', '/request-types').expect(200)).body.used).toBe(1);
  });

  it('scope: an admin whose settings key covers one legal entity reads request types but cannot change them', async () => {
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const entity = await tx.legalEntity.create({ data: { ...o, name: `RQT Foods ${run}`, shortName: `RQT-${run}`, isDefault: true } });
      const profile = await tx.permissionProfile.create({ data: { ...o, name: `rqt-entity-settings-${run}`, permissionsJson: JSON.stringify(['org.settings.manage']) } });
      users.entityAdmin = (await tx.user.create({ data: { ...o, email: `entity@rqt-${run}.test`, name: `entity ${run}`, passwordHash: await argon2.hash(PASSWORD), role: 'panel' } })).id;
      await tx.roleGrant.create({ data: { ...o, userId: users.entityAdmin, permissionProfileId: profile.id, scopeType: 'legal_entity', legalEntityId: entity.id, validFrom: new Date('2020-01-01T00:00:00Z'), status: 'active', reason: 'Entity settings', grantedBy: users.admin } });
    });
    token.entityAdmin = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `entity@rqt-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    expect((await api('entityAdmin', 'get', '/request-types').expect(200)).body.types.length).toBeGreaterThan(0);
    expect((await api('entityAdmin', 'post', '/request-types').send({ name: 'Entity only type' }).expect(403)).body.message).toMatch(/company-wide/);
    const empty = (await api('admin', 'get', '/request-types').expect(200)).body.types.find((x: { name: string }) => x.name === 'Empty form');
    await api('entityAdmin', 'put', `/request-types/${empty.id}`).send({ name: 'Empty form', ...settings, form: FORM, version: empty.version }).expect(403);
    await api('entityAdmin', 'post', `/request-types/${empty.id}/publish`).send({ version: empty.version }).expect(403);
    expect((await api('admin', 'get', `/request-types/${empty.id}`).expect(200)).body.version).toBe(empty.version);
  });

  it('negative PLT-24: no settings key 403; another company sees none and gets 404; bad ids 400', async () => {
    await api('emp', 'get', '/request-types').expect(403);
    await api('emp', 'post', '/request-types').send({ name: 'Sneaky type' }).expect(403);
    await api('emp', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form: FORM, version: 7 }).expect(403);
    await api('emp', 'put', `/workflow/policies/custom.${ids.type}`).send({ version: 0, steps: [{ name: 'HR', approver: 'hr', mode: 'any' }] }).expect(403);
    expect((await api('adminB', 'get', '/request-types').expect(200)).body.types).toEqual([]);
    await api('adminB', 'get', `/request-types/${ids.type}`).expect(404);
    await api('adminB', 'put', `/request-types/${ids.type}`).send({ name: 'Uniform request', ...settings, form: FORM, version: 7 }).expect(404);
    await api('adminB', 'post', `/request-types/${ids.type}/publish`).send({ version: 7 }).expect(404);
    const b = (await api('adminB', 'get', '/workflow/policies').expect(200)).body;
    expect(b.types.some((x: { group: string }) => x.group === 'Custom requests')).toBe(false);
    const empty = (await api('admin', 'get', '/request-types').expect(200)).body.types.find((x: { name: string }) => x.name === 'Empty form').id;
    await api('adminB', 'put', `/workflow/policies/custom.${empty}`).send({ version: 0, steps: [{ name: 'HR', approver: 'hr', mode: 'any' }] }).expect(404);
    await api('adminB', 'post', `/workflow/policies/custom.${empty}/try`).send({ values: {} }).expect(404);
    await api('admin', 'get', '/request-types/not-a-uuid').expect(400);
  });
});
