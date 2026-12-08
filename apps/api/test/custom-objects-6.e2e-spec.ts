// Item 103 part 6 (PLT-25, design note custom-objects-design.md section 5 "Packages") against the real database
// (forced RLS, the app role): a bundle of object definitions exported from one company (the sandbox) and added to
// another as a package; its diff; promotion asked for by one System Admin and done by a second; never records.
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { ObjectPackagesService } from '../src/custom-objects/object-packages.service';

describe('Item 103: custom objects, part 6 (packages)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let packages: ObjectPackagesService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'admin2' | 'sandbox' | 'settings';
  const org = { A: { id: '', slug: '' }, S: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asOrg = (k: 'A' | 'S') => ({ organizationId: org[k].id, isSuperAdmin: false });
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), dataClass: 'internal', ...o });
  const section = (fields: unknown[]) => ({ sections: [{ id: 's1', columns: 1, fields }], rules: [] });
  const define = async (who: Who, key: string, settings: Record<string, unknown>, fields: unknown[]) => {
    const made = (await api(who, 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, scopeModel: 'entity', ...settings }).expect(201)).body;
    await api(who, 'put', `/objects/${key}/draft`).send({ label: key, pluralLabel: `${key}s`, scopeModel: 'entity', ...settings, definition: section(fields), version: made.version }).expect(200);
    await api(who, 'post', `/objects/${key}/publish`).expect(200);
  };
  const audits = (k: 'A' | 'S', action: string) => tenantPrisma.forTenant(asOrg(k), (tx) => tx.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } }));
  let bundle: Record<string, unknown> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    packages = moduleRef.get(ObjectPackagesService);
    planId = (await prisma.plan.create({ data: { name: `co6-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'S'] as const) {
      const o = await prisma.organization.create({ data: { name: `CO6 ${k} ${run}`, slug: `co6-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'S', string][] = [['admin', 'A', 'org_admin'], ['admin2', 'A', 'org_admin'], ['sandbox', 'S', 'org_admin'], ['settings', 'A', 'panel']];
    for (const [who, k, role] of roster) users[who] = (await tenantPrisma.forTenant(asOrg(k), (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@co6.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    for (const [who, k] of roster) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@co6.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // A staff user with the settings key who is not a System Admin.
    await tenantPrisma.forTenant(asOrg('A'), async (tx) => {
      const p = await tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `Settings ${run}`, permissionsJson: JSON.stringify(['org.settings.manage']) } });
      await tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.settings!, permissionProfileId: p.id, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } });
      await tx.legalEntity.create({ data: { organizationId: org.A.id, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } });
    });
    await tenantPrisma.forTenant(asOrg('S'), (tx) => tx.legalEntity.create({ data: { organizationId: org.S.id, name: 'Sandbox', shortName: 'SBX', isDefault: true } }));
    // The sandbox: a driver object and a van linking to it; production already has a van (Confidential owner note).
    await define('sandbox', 'driver', { titleField: 'name' }, [f('name')]);
    await define('sandbox', 'van', { titleField: 'plate' }, [f('plate'), f('owner_note'), f('driver', { type: 'record', relation: { to: 'driver' } })]);
    await api('sandbox', 'post', '/objects/van/records').send({ values: { plate: `KA01-${run}`, owner_note: `secret-${run}` } }).expect(201);
    await define('admin', 'van', { titleField: 'plate' }, [f('plate'), f('owner_note', { dataClass: 'confidential' })]);
  });

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.S.id] } } });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('export: the published definitions, never records; System Admins only; an unknown object is a 404', async () => {
    bundle = (await api('sandbox', 'post', '/object-packages/export').send({ keys: ['van', 'driver'], name: 'Fleet', version: '2026.12.1' }).expect(200)).body;
    expect(bundle).toMatchObject({ format: 'yukthix.objects', formatVersion: 1, name: 'Fleet', version: '2026.12.1' });
    expect((bundle.objects as { key: string }[]).map((o) => o.key)).toEqual(['driver', 'van']);
    const text = JSON.stringify(bundle);
    expect(text).not.toContain(`secret-${run}`);
    expect(text).not.toContain(`KA01-${run}`);
    expect(text).not.toContain(org.S.id);
    await api('sandbox', 'post', '/object-packages/export').send({ keys: ['nope'], name: 'Fleet', version: '1' }).expect(404);
    await api('settings', 'post', '/object-packages/export').send({ keys: ['van'], name: 'Fleet', version: '1' }).expect(403);
    await api('sandbox', 'post', '/object-packages/export').send({ keys: ['van'], name: 'Fleet', version: '<1>' }).expect(400);
    expect(await audits('S', 'custom_object.package_exported')).toHaveLength(1);
  });

  it('add: checked as a draft would be; the diff names new and changed objects field by field and what publish will need', async () => {
    const bad = (b: unknown) => api('admin', 'post', '/object-packages').send({ bundle: b });
    expect((await bad({ ...bundle, format: 'x' }).expect(400)).body.message).toMatch(/not a YukthiX objects package/);
    const objects = bundle.objects as Record<string, unknown>[];
    const tampered = { ...bundle, objects: [{ ...objects[0], definition: section([f('aadhaar_number', { label: 'Aadhaar number' })]) }] };
    await bad(tampered).expect(400);
    await api('settings', 'post', '/object-packages').send({ bundle }).expect(403); // the key without being a System Admin
    const { id } = (await api('admin', 'post', '/object-packages').send({ bundle }).expect(201)).body;
    const p = (await api('admin', 'get', `/object-packages/${id}`).expect(200)).body;
    expect(p).toMatchObject({ name: 'Fleet', version: '2026.12.1', status: 'Draft', objects: 2, changes: 2, author: `admin ${run}` });
    const by = (k: string) => p.diff.find((d: { key: string }) => d.key === k);
    expect(by('driver')).toMatchObject({ change: 'new', refused: [] });
    expect(by('van').change).toBe('changed');
    expect(by('van').rows).toEqual(expect.arrayContaining([{ field: 'Field · owner note', before: 'owner note · text · confidential', after: 'owner note · text · internal' }, { field: 'Field · driver', before: null, after: 'record · internal · links to driver' }]));
    expect(by('van').secondPerson).toEqual(['"owner note" goes from confidential to internal']);
    expect((await api('admin', 'get', '/object-packages').expect(200)).body).toEqual([expect.objectContaining({ id, status: 'Draft', changes: 2 })]);
  });

  it('promotion: asked by one System Admin, promoted by another; drafts written, nothing published; audited; once only', async () => {
    const { id } = (await api('admin', 'post', '/object-packages').send({ bundle }).expect(201)).body;
    await api('admin2', 'post', `/object-packages/${id}/promote`).expect(409); // ask first
    await api('admin', 'post', `/object-packages/${id}/request`).expect(200);
    await api('admin', 'post', `/object-packages/${id}/request`).expect(409);
    expect((await api('admin', 'post', `/object-packages/${id}/promote`).expect(403)).body.message).toMatch(/can't approve your own promotion/);
    await api('settings', 'post', `/object-packages/${id}/promote`).expect(403);
    const vanBefore = (await api('admin', 'get', '/objects/van').expect(200)).body;
    const done = (await api('admin2', 'post', `/object-packages/${id}/promote`).expect(200)).body;
    expect(done).toMatchObject({ status: 'Promoted', created: ['driver'], updated: ['van'], skipped: [] });
    await api('admin2', 'post', `/object-packages/${id}/promote`).expect(409);
    // Drafts only: the van stays at its published version (owner note still Confidential) until someone publishes.
    const van = (await api('admin', 'get', '/objects/van').expect(200)).body;
    expect(van).toMatchObject({ status: 'active', publishedVersion: vanBefore.publishedVersion });
    expect(van.version).toBe(vanBefore.version + 1);
    expect((await api('admin', 'get', '/objects/driver').expect(200)).body).toMatchObject({ status: 'draft', publishedVersion: null });
    // Publishing goes through the usual rules: the driver first (the van links to it), then the van's loosening needs a second person.
    await api('admin', 'post', '/objects/driver/publish').expect(200);
    expect((await api('admin', 'post', '/objects/van/publish').expect(200)).body.pending.reasons).toEqual(['"owner note" goes from confidential to internal']);
    await api('admin2', 'post', '/objects/van/publish').expect(200);
    const promoted = await audits('A', 'custom_object.package_promoted');
    expect(promoted).toEqual([expect.objectContaining({ entityId: id, actorUserId: users.admin2 })]);
    expect(JSON.parse(promoted[0]!.metadataJson ?? '{}')).toMatchObject({ requestedBy: users.admin, created: ['driver'], updated: ['van'] });
    // The same package again: nothing changes now, so it cannot be asked for.
    const again = (await api('admin', 'post', '/object-packages').send({ bundle }).expect(201)).body.id;
    expect((await api('admin', 'post', `/object-packages/${again}/request`).expect(409)).body.message).toMatch(/Nothing in this package changes/);
  });

  it('withdraw and reject; another company sees none of it', async () => {
    const changed = { ...bundle, version: '2026.12.2', objects: [{ ...(bundle.objects as Record<string, unknown>[])[0], label: 'Driver card' }] };
    const { id } = (await api('admin', 'post', '/object-packages').send({ bundle: changed }).expect(201)).body;
    await api('admin', 'post', `/object-packages/${id}/request`).expect(200);
    await api('admin', 'post', `/object-packages/${id}/decline`).expect(200);
    expect((await api('admin', 'get', `/object-packages/${id}`).expect(200)).body).toMatchObject({ status: 'Rejected', approver: `admin ${run}` });
    await api('admin2', 'post', `/object-packages/${id}/promote`).expect(409);
    await api('admin', 'post', `/object-packages/${id}/request`).expect(409);
    // The sandbox company: no such package, every route.
    await api('sandbox', 'get', `/object-packages/${id}`).expect(404);
    for (const a of ['request', 'promote', 'decline']) await api('sandbox', 'post', `/object-packages/${id}/${a}`).expect(404);
    expect((await api('sandbox', 'get', '/object-packages').expect(200)).body).toEqual([]);
    // The database refuses a promotion by the one who asked, whatever the code does.
    await expect(tenantPrisma.forTenant(asOrg('A'), (tx) => tx.customObjectPackage.update({ where: { id }, data: { status: 'promoted', decidedBy: users.admin } }))).rejects.toThrow(/custom_object_packages_maker_checker/);
  });
  it('review B, C, D, E, G: settings rows in the diff; a package no longer valid is a 400, never a 500; size cap; draft edits kept; sandbox ids never exported', async () => {
    const objects = bundle.objects as Record<string, unknown>[];
    const van = objects.find((o) => o.key === 'van')!;
    // B: self-service and the plural name are rows of the diff.
    const b = { ...bundle, version: '2026.12.3', objects: [{ ...van, selfService: true, pluralLabel: 'Fleet vans' }] };
    const { id } = (await api('admin', 'post', '/object-packages').send({ bundle: b }).expect(201)).body;
    const p = (await api('admin', 'get', `/object-packages/${id}`).expect(200)).body;
    expect(p.invalid).toBeNull();
    expect(p.diff[0].rows).toEqual(expect.arrayContaining([{ field: 'Setting · people add their own records', before: 'Off', after: 'On' }, { field: 'Object · plural name', before: 'vans', after: 'Fleet vans' }]));
    expect((await api('admin', 'get', '/object-packages').expect(200)).body.find((r: { id: string }) => r.id === id)).toMatchObject({ changes: 1 });
    // E: the van has a draft edit not yet published: promotion is refused and the diff says why.
    const cur = (await api('admin', 'get', '/objects/van').expect(200)).body;
    await api('admin', 'put', '/objects/van/draft').send({ label: cur.label, pluralLabel: cur.pluralLabel, scopeModel: cur.scopeModel, personField: cur.personField, titleField: cur.titleField, definition: { ...cur.draft, sections: [{ ...cur.draft.sections[0], fields: [...cur.draft.sections[0].fields, f('colour')] }] }, version: cur.version }).expect(200);
    expect((await api('admin', 'get', `/object-packages/${id}`).expect(200)).body.diff[0].refused).toEqual(expect.arrayContaining([expect.stringMatching(/draft changes not yet published/)]));
    await api('admin', 'post', `/object-packages/${id}/request`).expect(200);
    expect((await api('admin2', 'post', `/object-packages/${id}/promote`).expect(409)).body.message).toMatch(/draft changes not yet published/);
    expect((await api('admin', 'get', '/objects/van').expect(200)).body.draft.sections[0].fields.map((x: { key: string }) => x.key)).toContain('colour'); // kept
    // C: a stored package a newer check refuses: the list and the package still open; asking and promoting are a 400.
    const bad = (await api('admin', 'post', '/object-packages').send({ bundle: { ...bundle, version: '2026.12.4' } }).expect(201)).body.id;
    await tenantPrisma.forTenant(asOrg('A'), (tx) => tx.customObjectPackage.update({ where: { id: bad }, data: { bundle: { ...bundle, objects: [{ ...van, definition: section([f('aadhaar_number', { label: 'Aadhaar number' })]) }] } as never } }));
    expect((await api('admin', 'get', '/object-packages').expect(200)).body.map((r: { id: string }) => r.id)).toContain(bad);
    expect((await api('admin', 'get', `/object-packages/${bad}`).expect(200)).body).toMatchObject({ diff: [], invalid: expect.stringMatching(/no longer valid/) });
    await api('admin', 'post', `/object-packages/${bad}/request`).expect(400);
    await tenantPrisma.forTenant(asOrg('A'), (tx) => tx.customObjectPackage.update({ where: { id: bad }, data: { status: 'requested', requestedBy: users.admin } }));
    expect((await api('admin2', 'post', `/object-packages/${bad}/promote`).expect(400)).body.message).toMatch(/no longer valid/);
    // D: a package over 1 MB is refused before it is read.
    const me = { userId: users.admin!, role: 'org_admin' } as never;
    await expect(packages.add({ organizationId: org.A.id, isSuperAdmin: false, userId: users.admin! }, me, { ...bundle, padding: 'x'.repeat(1_000_001) })).rejects.toThrow(/at most 1 MB/);
    // G: a form rule holding a record id of the sandbox is never exported; without it, the object exports.
    await define('sandbox', 'trip', { titleField: 'note' }, [f('note'), f('who', { type: 'person' })]);
    const trip = (await api('sandbox', 'get', '/objects/trip').expect(200)).body;
    const rules = [{ id: 'r1', when: { id: 'g', join: 'and', items: [{ id: 'c', field: 'who', operator: 'is', value: randomUUID() }] }, then: [{ action: 'require', field: 'note' }] }];
    await api('sandbox', 'put', '/objects/trip/draft').send({ label: trip.label, pluralLabel: trip.pluralLabel, scopeModel: trip.scopeModel, titleField: trip.titleField, definition: { ...trip.draft, rules }, version: trip.version }).expect(200);
    await api('sandbox', 'post', '/objects/trip/publish').expect(200);
    expect((await api('sandbox', 'post', '/object-packages/export').send({ keys: ['trip'], name: 'Trips', version: '1' }).expect(400)).body.message).toMatch(/form rule compares "who" with a value from this company/);
    await api('sandbox', 'post', '/object-packages/export').send({ keys: ['driver'], name: 'Drivers', version: '1' }).expect(200);
  });
});
