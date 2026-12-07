// Item 103 part 3 (custom objects): the public API, webhooks and the other part 3 channels.
// The dev scanner is not used here: uploads stay pending (as with no scanner configured).
process.env.SD_SCANNER = 'none';
delete process.env.SD_CLAMD_HOST;
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { newKey } from '../src/integrations/developers.service';
import { markSteppedUp } from './fixtures/step-up';

describe('Item 103: custom objects, part 3', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'adminB' | 'hr';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const keys: Record<string, { id: string; key: string }> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const pub = (k: string, method: 'get' | 'post' | 'patch', path: string) => request(server())[method](`/api/v1/public${path}`).set('Authorization', `Bearer ${keys[k].key}`);
  const asOrg = (k: 'A' | 'B') => ({ organizationId: org[k].id, isSuperAdmin: false });
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asOrg('A'), fn);
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
  const define = async (who: 'admin' | 'adminB', key: string, settings: Record<string, unknown>, fields: unknown[]) => {
    await api(who, 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, ...settings }).expect(201);
    const o = (await api(who, 'get', `/objects/${key}`).expect(200)).body;
    await api(who, 'put', `/objects/${key}/draft`).send({ label: key, pluralLabel: `${key}s`, ...settings, definition: { sections: [{ id: 's1', columns: 1, fields }], rules: [] }, version: o.version }).expect(200);
    const res = await api(who, 'post', `/objects/${key}/publish`);
    if (res.status !== 200) throw new Error(`publish ${key}: ${res.status} ${JSON.stringify(res.body)}`);
  };
  /** A named key straight in the table (the Developers page is tested separately below). */
  const makeKey = async (name: string, k: 'A' | 'B', scopes: string[]) => {
    const n = newKey();
    const row = await tenantPrisma.forTenant(asOrg(k), (tx) => tx.apiKey.create({ data: { organizationId: org[k].id, name, prefix: n.prefix, keyHash: n.keyHash, scopes, expiresAt: new Date(Date.now() + 30 * 86_400_000) } }));
    keys[name] = { id: row.id, key: n.key };
  };
  const deliveries = (event: string) => inA((tx) => tx.webhookDelivery.findMany({ where: { organizationId: org.A.id, eventType: event }, orderBy: { createdAt: 'asc' } }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `co3-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CO3 ${k} ${run}`, slug: `co3-${k.toLowerCase()}-${run}`, planId, webhookUrl: k === 'A' ? 'https://hooks.example.com/yx' : null } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
    });
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['adminB', 'B', 'org_admin'], ['hr', 'A', 'panel']];
    for (const [who, k, role] of roster) users[who] = (await tenantPrisma.forTenant(asOrg(k), (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@co3.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    for (const [who, k] of roster) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@co3.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // van: a vehicle per place, with an Internal colour, a Confidential note and a permit file.
    await define('admin', 'van', { scopeModel: 'entity', titleField: 'plate' }, [f('plate', { required: true, unique: true, indexed: true }), f('site', { type: 'location', required: true }), f('colour', { dataClass: 'internal' }), f('owner_note', { dataClass: 'confidential' }), f('permit', { type: 'file', dataClass: 'internal' })]);
    await define('adminB', 'van', { scopeModel: 'entity', titleField: 'plate' }, [f('plate', { required: true })]);
    ids.van1 = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `KA01-${run}`, site: ids.blr, colour: 'White', owner_note: `secret-${run}` } }).expect(201)).body.id;
    await makeKey('full', 'A', ['obj.van.view', 'obj.van.create', 'obj.van.edit']);
    await makeKey('reader', 'A', ['obj.van.view']);
    await makeKey('exams', 'A', ['exams.read']);
    await makeKey('other', 'B', ['obj.van.view', 'obj.van.edit']);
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

  it('public API: reads Public and Internal fields only (never Confidential or files), paged', async () => {
    const list = (await pub('reader', 'get', '/objects/van/records?pageSize=10').expect(200)).body;
    expect(list).toMatchObject({ page: 1, pageSize: 10, total: 1 });
    expect(list.data[0]).toMatchObject({ id: ids.van1, object: 'van', values: { plate: `KA01-${run}`, site: ids.blr, colour: 'White' } });
    expect(list.data[0].values).not.toHaveProperty('owner_note');
    expect(list.data[0].values).not.toHaveProperty('permit');
    expect(JSON.stringify(list)).not.toContain(`secret-${run}`);
    const one = (await pub('reader', 'get', `/objects/van/records/${ids.van1}`).expect(200)).body;
    expect(one.values).toEqual({ plate: `KA01-${run}`, site: ids.blr, colour: 'White' });
  });

  it('public API: a missing scope is refused (403); another company sees nothing (404); a bad key is 401', async () => {
    expect((await pub('reader', 'post', '/objects/van/records').send({ values: { plate: 'X', site: ids.blr } }).expect(403)).body.message).toMatch(/obj\.van\.create/);
    await pub('exams', 'get', '/objects/van/records').expect(403);
    await pub('other', 'get', `/objects/van/records/${ids.van1}`).expect(404); // company B has its own van object, not this record
    await pub('other', 'patch', `/objects/van/records/${ids.van1}`).send({ values: { plate: 'B' }, version: 1 }).expect(404);
    await request(server()).get('/api/v1/public/objects/van/records').set('Authorization', 'Bearer yx_live_nope').expect(401);
    await pub('full', 'get', '/objects/nothing/records').expect(403); // the key names no such object
  });

  it('public API: adds and changes records with the same checks as the screens; Confidential and files are never written', async () => {
    const res = await pub('full', 'post', '/objects/van/records').send({ values: { plate: `KA02-${run}`, site: ids.blr, colour: 'Blue' } }).expect(201);
    ids.van2 = res.body.id;
    expect((await pub('full', 'post', '/objects/van/records').send({ values: { plate: `KA03-${run}`, site: ids.blr, owner_note: 'x' } }).expect(403)).body.message).toMatch(/owner note/);
    await pub('full', 'post', '/objects/van/records').send({ values: { plate: `KA04-${run}` } }).expect(400); // site is required
    await pub('full', 'post', '/objects/van/records').send({ values: { plate: `KA02-${run}`, site: ids.blr } }).expect(409); // unique plate
    const got = (await pub('full', 'get', `/objects/van/records/${ids.van2}`).expect(200)).body;
    await pub('full', 'patch', `/objects/van/records/${ids.van2}`).send({ values: { colour: 'Red' }, version: got.version }).expect(200);
    await pub('full', 'patch', `/objects/van/records/${ids.van2}`).send({ values: { colour: 'Green' }, version: got.version }).expect(409); // stale version
    await pub('reader', 'patch', `/objects/van/records/${ids.van2}`).send({ values: { colour: 'Green' }, version: got.version + 1 }).expect(403);
    const audit = await inA((tx) => tx.auditLog.findFirst({ where: { action: 'custom_record.created', entityId: ids.van2 } }));
    expect(audit?.metadataJson).toContain(keys.full.id);
    expect(audit?.metadataJson).toContain('"via":"api"');
  });

  it('webhooks: object.<key>.created / updated / deleted with field keys and Public or Internal values only', async () => {
    const created = (await deliveries('object.van.created')).map((d) => JSON.parse(d.payloadJson));
    expect(created.find((p) => p.recordId === ids.van1)).toMatchObject({ object: 'van', recordId: ids.van1, values: { plate: `KA01-${run}`, colour: 'White' } });
    expect(created.find((p) => p.recordId === ids.van1).values).not.toHaveProperty('owner_note');
    expect(created.find((p) => p.recordId === ids.van1).fields).toEqual(expect.arrayContaining(['owner_note'])); // the key only
    expect(JSON.stringify(created)).not.toContain(`secret-${run}`);
    const updated = (await deliveries('object.van.updated')).map((d) => JSON.parse(d.payloadJson));
    expect(updated.find((p) => p.recordId === ids.van2)).toMatchObject({ fields: ['colour'], values: { colour: 'Red' } });
    const spare = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `KA09-${run}`, site: ids.blr } }).expect(201)).body.id;
    await api('admin', 'post', `/objects/van/records/${spare}/delete`).expect(200);
    const deleted = (await deliveries('object.van.deleted')).map((d) => JSON.parse(d.payloadJson));
    expect(deleted).toEqual([expect.objectContaining({ recordId: spare, fields: [], values: {} })]);
    // Another company's writes never reach this company's webhook.
    await api('adminB', 'post', '/objects/van/records').send({ values: { plate: `B-${run}` } }).expect(201);
    expect(await tenantPrisma.forTenant(asOrg('B'), (tx) => tx.webhookDelivery.count({ where: { organizationId: org.B.id } }))).toBe(0); // B has no webhook
  });

  it('field access: a key is an audience; a field hidden for the key is neither read nor written through it', async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const view = (await api('admin', 'get', '/access/field-access').expect(200)).body;
    expect(view.audiences.map((a: { id: string }) => a.id)).toEqual(expect.arrayContaining([`apikey:${keys.full.id}`, `apikey:${keys.reader.id}`]));
    expect(view.audiences.map((a: { id: string }) => a.id)).not.toContain(`apikey:${keys.exams.id}`); // no object scope
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'colour', audience: `apikey:${keys.full.id}`, level: 'hidden', reach: 'company', reason: 'Not for the fleet tool.' }).expect(400); // object fields only
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:van.colour', audience: `apikey:${keys.full.id}`, level: 'hidden', reach: 'own', reason: 'Not for the fleet tool.' }).expect(400);
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:van.colour', audience: `apikey:${keys.full.id}`, level: 'hidden', reach: 'company', reason: 'Not for the fleet tool.' }).expect(201);
    const got = (await pub('full', 'get', `/objects/van/records/${ids.van2}`).expect(200)).body;
    expect(got.values).not.toHaveProperty('colour');
    expect((await pub('reader', 'get', `/objects/van/records/${ids.van2}`).expect(200)).body.values.colour).toBe('Red'); // the other key is not capped
    await pub('full', 'patch', `/objects/van/records/${ids.van2}`).send({ values: { colour: 'Black' }, version: got.version }).expect(403);
  });

  it('Developers: a key carries object scopes only for live objects the maker holds; restricted objects never', async () => {
    await define('admin', 'club', { scopeModel: 'restricted', titleField: 'name' }, [f('name', { required: true })]);
    await markSteppedUp(tenantPrisma, token.admin!);
    const listed = (await api('admin', 'get', '/organizations/integrations/api-keys').expect(200)).body;
    expect(listed.scopes).toEqual(expect.arrayContaining(['obj.van.view', 'obj.van.create', 'obj.van.edit']));
    expect(listed.scopes).not.toContain('obj.club.view');
    expect(listed.labels['obj.van.view']).toBe('vans: read');
    const made = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Fleet tool', scopes: ['obj.van.view'], days: 30 }).expect(201)).body;
    expect(made.key).toMatch(/^yx_live_/);
    await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Club tool', scopes: ['obj.club.view'], days: 30 }).expect(400);
    await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Bad', scopes: ['obj.van.delete'], days: 30 }).expect(400);
    await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Ghost', scopes: ['obj.ghost.view'], days: 30 }).expect(400);
  });
});
