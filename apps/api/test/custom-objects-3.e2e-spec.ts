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
import { PrismaService, TenantPrismaService, invalidateTenantSecurityPolicy } from '@exam-platform/shared';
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
  type Who = 'admin' | 'adminB' | 'hr' | 'clerk' | 'dev';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const keys: Record<string, { id: string; key: string }> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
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
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['adminB', 'B', 'org_admin'], ['hr', 'A', 'panel'], ['clerk', 'A', 'panel'], ['dev', 'A', 'panel']];
    for (const [who, k, role] of roster) users[who] = (await tenantPrisma.forTenant(asOrg(k), (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@co3.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    for (const [who, k] of roster) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@co3.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // van: a vehicle per place, with an Internal colour, a Confidential note and a permit file.
    await define('admin', 'van', { scopeModel: 'entity', titleField: 'plate' }, [f('plate', { required: true, unique: true, indexed: true }), f('site', { type: 'location', required: true }), f('colour', { dataClass: 'internal' }), f('owner_note', { dataClass: 'confidential' }), f('permit', { type: 'file', dataClass: 'internal' })]);
    await define('adminB', 'van', { scopeModel: 'entity', titleField: 'plate' }, [f('plate', { required: true })]);
    ids.van1 = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `KA01-${run}`, site: ids.blr, colour: 'White', owner_note: `secret-${run}` } }).expect(201)).body.id;
    // clerk: a role that adds and changes vans everywhere (the per-role layout tests).
    ids.clerkRole = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `Fleet clerk ${run}`, permissionsJson: JSON.stringify(['obj.van.view', 'obj.van.create', 'obj.van.edit']) } }))).id;
    await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.clerk!, permissionProfileId: ids.clerkRole, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } }));
    // dev: manages integrations and holds the van keys at ONE place (security review MUST 2).
    const grant = async (name: string, keys: string[], at: Record<string, unknown>) => {
      const role = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${name} ${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
      await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.dev!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', ...at } as never }));
    };
    await grant('Integrator', ['integration.manage'], { scopeType: 'tenant' });
    await grant('Bengaluru vans', ['obj.van.view', 'obj.van.edit'], { scopeType: 'location', locationId: ids.blr });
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

  it('webhooks: thin object.<key>.created / updated / deleted events: the record id and changed field keys, never a value', async () => {
    const created = (await deliveries('object.van.created')).map((d) => JSON.parse(d.payloadJson));
    const c1 = created.find((p) => p.recordId === ids.van1);
    expect(c1).toMatchObject({ object: 'van', recordId: ids.van1, event: 'created' });
    expect(c1.fields).toEqual(expect.arrayContaining(['plate', 'colour', 'owner_note'])); // keys only
    expect(c1).not.toHaveProperty('values');
    expect(JSON.stringify(created)).not.toContain(`secret-${run}`);
    expect(JSON.stringify(created)).not.toContain('White');
    const updated = (await deliveries('object.van.updated')).map((d) => JSON.parse(d.payloadJson));
    expect(updated.find((p) => p.recordId === ids.van2)).toEqual(expect.objectContaining({ fields: ['colour'], event: 'updated' }));
    expect(updated.every((p) => !('values' in p))).toBe(true);
    const spare = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `KA09-${run}`, site: ids.blr } }).expect(201)).body.id;
    await api('admin', 'post', `/objects/van/records/${spare}/delete`).expect(200);
    const deleted = (await deliveries('object.van.deleted')).map((d) => JSON.parse(d.payloadJson));
    expect(deleted).toEqual([expect.objectContaining({ recordId: spare, fields: [], event: 'deleted' })]);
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

  it('layouts per role: a role layout wins for its holders; rules require and lock; a layout never opens a field', async () => {
    const lay = (q = '') => api('admin', 'get', `/objects/van/layouts${q}`);
    const base = (await lay().expect(200)).body;
    expect(base.roles.map((r: { id: string }) => r.id)).toContain(ids.clerkRole);
    const mine = (await lay(`?role=${ids.clerkRole}`).expect(200)).body;
    expect(mine.desk).toMatchObject({ inherited: true, saved: false, version: 0 });
    await lay(`?role=${randomUUID()}`).expect(404); // not a role of this company
    // The clerk's desk layout locks the colour and, when the plate starts KA99, requires the owner note's neighbour (colour).
    const sections = mine.desk.sections.map((s: { fields: { key: string }[] }) => ({ ...s, fields: s.fields.map((x) => (x.key === 'colour' ? { ...x, locked: true } : x)) }));
    const when = { id: 'g1', join: 'and', items: [{ id: 'c1', field: 'plate', operator: 'contains', value: 'KA99' }] };
    const save = (body: Record<string, unknown>) => api('admin', 'put', '/objects/van/layouts/desk').send({ sections, version: 0, roleId: ids.clerkRole, ...body });
    expect((await save({ rules: [{ id: 'r1', when, then: [{ action: 'hide', field: 'plate' }] }] }).expect(400)).body.message).toMatch(/required/); // plate is required: never hidden
    expect((await save({ rules: [{ id: 'r1', when, then: [{ action: 'set', field: 'colour', value: 'x' }] }] }).expect(400)).body.message).toMatch(/shows, hides, requires or locks/);
    const saved = (await save({ rules: [{ id: 'r1', when, then: [{ action: 'require', field: 'colour' }] }] }).expect(200)).body;
    expect(saved).toMatchObject({ saved: true, inherited: false, version: 1 });
    await save({ rules: [] }).expect(409); // a second "first save" of the same role and device
    // The clerk's record pages carry their role's layout; the default stays for everyone else.
    const clerkList = (await api('clerk', 'get', '/objects/van/records').expect(200)).body;
    expect(clerkList.layouts.desk.rules).toHaveLength(1);
    expect((await api('admin', 'get', '/objects/van/records').expect(200)).body.layouts.desk.rules).toEqual([]);
    // Lock: the clerk cannot change the colour; the System Admin can.
    const rec = (await api('clerk', 'post', '/objects/van/records').send({ values: { plate: `KA05-${run}`, site: ids.blr } }).expect(201)).body.id;
    const got = (await api('clerk', 'get', `/objects/van/records/${rec}`).expect(200)).body.record;
    expect((await api('clerk', 'put', `/objects/van/records/${rec}`).send({ values: { colour: 'Grey' }, version: got.version }).expect(403)).body.message).toMatch(/Locked on this object's page layout: colour/);
    await api('admin', 'put', `/objects/van/records/${rec}`).send({ values: { colour: 'Grey' }, version: got.version }).expect(200);
    // Require (rule): on the clerk's layout a KA99 plate needs the colour (a lock governs changes, not a new record).
    expect((await api('clerk', 'post', '/objects/van/records').send({ values: { plate: `KA99-${run}`, site: ids.blr } }).expect(400)).body.errors).toHaveProperty('colour');
    await api('clerk', 'post', '/objects/van/records').send({ values: { plate: `KA99-${run}`, site: ids.blr, colour: 'Blue' } }).expect(201);
    await api('admin', 'post', '/objects/van/records').send({ values: { plate: `KA98-${run}`, site: ids.blr } }).expect(201); // the admin's layout is the default (no rule)
    // Preview as role: field access closes the owner note to the clerk's role, and the colour is locked by the layout.
    await markSteppedUp(tenantPrisma, token.admin!);
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:van.owner_note', audience: `role:${ids.clerkRole}`, level: 'hidden', reach: 'own', reason: 'Owner notes are the fleet manager only.' }).expect(201);
    const pv = (await api('admin', 'get', `/objects/van/layouts-preview?role=${ids.clerkRole}&device=desk`).expect(200)).body;
    const byKey = Object.fromEntries(pv.fields.map((x: { key: string }) => [x.key, x]));
    expect(pv).toMatchObject({ role: { id: ids.clerkRole }, layoutOf: 'role', canOpen: true });
    expect(byKey.owner_note).toMatchObject({ level: 'hidden', reason: 'access' });
    expect(byKey.colour).toMatchObject({ level: 'view', locked: true, reason: null });
    expect(byKey.plate).toMatchObject({ level: 'edit', reason: null });
    // A layout that shows the Confidential field does not open it: the gate still hides it for the clerk.
    const shown = sections.map((s: { fields: { key: string }[] }) => ({ ...s, fields: s.fields.map((x) => ({ key: x.key, ...(x.key === 'colour' ? { locked: true } : {}) })) }));
    await api('admin', 'put', '/objects/van/layouts/desk').send({ sections: shown, version: 1, roleId: ids.clerkRole, rules: [] }).expect(200);
    const one = (await api('clerk', 'get', `/objects/van/records/${ids.van1}`).expect(200)).body.record;
    expect(one.values).not.toHaveProperty('owner_note');
    await api('admin', 'get', '/objects/van/layouts-preview').expect(400); // a role is needed
    // Reset: the role goes back to the default; another company cannot reset this company's role layout.
    await api('adminB', 'delete', `/objects/van/layouts/desk?role=${ids.clerkRole}`).expect(404);
    expect((await api('admin', 'delete', `/objects/van/layouts/desk?role=${ids.clerkRole}`).expect(200)).body).toEqual({ reset: true });
    expect((await lay(`?role=${ids.clerkRole}`).expect(200)).body.desk.inherited).toBe(true);
    const got2 = (await api('clerk', 'get', `/objects/van/records/${rec}`).expect(200)).body.record;
    await api('clerk', 'put', `/objects/van/records/${rec}`).send({ values: { colour: 'Teal' }, version: got2.version }).expect(200);
    // Security review (SHOULD 7): a lock on the default layout still holds for someone whose role has its own layout.
    const dflt = (await lay().expect(200)).body.desk;
    const lockColour = (xs: { fields: { key: string }[] }[], on: boolean) => xs.map((s) => ({ ...s, fields: s.fields.map((x) => ({ key: x.key, ...(on && x.key === 'colour' ? { locked: true } : {}) })) }));
    const d1 = (await api('admin', 'put', '/objects/van/layouts/desk').send({ sections: lockColour(dflt.sections, true), version: dflt.version, rules: [] }).expect(200)).body;
    await api('admin', 'put', '/objects/van/layouts/desk').send({ sections: lockColour(dflt.sections, false), version: 0, roleId: ids.clerkRole, rules: [] }).expect(200);
    const got3 = (await api('clerk', 'get', `/objects/van/records/${rec}`).expect(200)).body.record;
    expect((await api('clerk', 'put', `/objects/van/records/${rec}`).send({ values: { colour: 'Plum' }, version: got3.version }).expect(403)).body.message).toMatch(/Locked on this object's page layout: colour/);
    await api('admin', 'put', '/objects/van/layouts/desk').send({ sections: lockColour(dflt.sections, false), version: d1.version, rules: [] }).expect(200);
    await api('admin', 'delete', `/objects/van/layouts/desk?role=${ids.clerkRole}`).expect(200);
    // Security review (SHOULD 6): a rule may not depend on a Personal-or-above answer.
    const onNote = { id: 'g9', join: 'and', items: [{ id: 'c9', field: 'owner_note', operator: 'empty' }] };
    expect((await api('admin', 'put', '/objects/van/layouts/desk').send({ sections: lockColour(dflt.sections, false), version: 0, roleId: ids.clerkRole, rules: [{ id: 'r9', when: onNote, then: [{ action: 'require', field: 'colour' }] }] }).expect(400)).body.message).toMatch(/cannot depend on "owner note"/);
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { action: { in: ['custom_object.layout_saved', 'custom_object.layout_reset'] } } }));
    expect(audits.map((a) => a.action)).toEqual(expect.arrayContaining(['custom_object.layout_saved', 'custom_object.layout_reset']));
  });

  it('history: old and new values field by field; Confidential says "changed"; a field hidden from the viewer has no values', async () => {
    const id = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `KA20-${run}`, site: ids.blr, colour: 'White', owner_note: `n1-${run}` } }).expect(201)).body.id;
    const v1 = (await api('admin', 'get', `/objects/van/records/${id}`).expect(200)).body.record.version;
    await api('admin', 'put', `/objects/van/records/${id}`).send({ values: { colour: 'Red', owner_note: `n2-${run}` }, version: v1 }).expect(200);
    const h = (await api('admin', 'get', `/objects/van/records/${id}`).expect(200)).body.history;
    expect(h).toHaveLength(2);
    expect(h[0].changes).toEqual(expect.arrayContaining([{ field: 'colour', label: 'colour', from: 'White', to: 'Red' }, { field: 'owner_note', label: 'owner note', changed: true }]));
    expect(JSON.stringify(h)).not.toContain(`n1-${run}`);
    expect(JSON.stringify(await inA((tx) => tx.customRecordChange.findMany({ where: { recordId: id } })))).not.toContain(`n2-${run}`); // never stored
    // The clerk's role is capped to Hidden on the colour: their history names the change, without values.
    await markSteppedUp(tenantPrisma, token.admin!);
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:van.colour', audience: `role:${ids.clerkRole}`, level: 'hidden', reach: 'company', reason: 'Fleet clerks do not need it.' }).expect(201);
    const hc = (await api('clerk', 'get', `/objects/van/records/${id}`).expect(200)).body.history;
    expect(hc[0].changes).toEqual(expect.arrayContaining([{ field: 'colour', label: 'colour', changed: true }]));
    expect(JSON.stringify(hc)).not.toContain('White');
    // Another company never reads these rows.
    expect(await tenantPrisma.forTenant(asOrg('B'), (tx) => tx.customRecordChange.count({ where: { recordId: id } }))).toBe(0);
  });

  it('picker: link, place and cost centre options are searched and paged; only records the viewer sees', async () => {
    await define('admin', 'trip', { scopeModel: 'entity', titleField: 'name' }, [f('name', { required: true }), f('site', { type: 'location', required: true }), f('van', { type: 'record', relation: { to: 'van' } }), f('note')]);
    for (let i = 0; i < 21; i++) await api('admin', 'post', '/objects/van/records').send({ values: { plate: `PG${String(i).padStart(2, '0')}-${run}`, site: ids.blr } }).expect(201);
    const p1 = (await api('admin', 'get', '/objects/trip/records/pick?field=van&q=PG').expect(200)).body;
    expect(p1).toMatchObject({ page: 1, more: true });
    expect(p1.options).toHaveLength(20);
    const p2 = (await api('admin', 'get', '/objects/trip/records/pick?field=van&q=PG&page=2').expect(200)).body;
    expect(p2).toMatchObject({ page: 2, more: false });
    expect(p2.options).toHaveLength(1);
    expect(new Set([...p1.options, ...p2.options].map((x: { value: string }) => x.value)).size).toBe(21);
    expect((await api('admin', 'get', '/objects/trip/records/pick?field=van&q=%25_').expect(200)).body.options).toEqual([]); // % and _ are plain text
    expect((await api('admin', 'get', '/objects/trip/records/pick?field=site&q=bengal').expect(200)).body.options).toEqual([{ value: ids.blr, label: 'Bengaluru' }]);
    await api('admin', 'get', '/objects/trip/records/pick?field=note').expect(400); // not a picker field
    await api('hr', 'get', '/objects/trip/records/pick?field=van').expect(403); // cannot open trips
    await api('adminB', 'get', '/objects/trip/records/pick?field=van').expect(404); // another company has no trip object
    // PLT-22 Relationships: the van object lists the trip's link into it.
    expect((await api('admin', 'get', '/objects/van').expect(200)).body.incoming).toEqual([{ key: 'trip', label: 'trip', field: 'van' }]);
  });

  it('list: title search; saved views (own, shared by a System Admin only); a view never widens the list', async () => {
    const found = (await api('admin', 'get', `/objects/van/records?search=${encodeURIComponent(`PG0`)}`).expect(200)).body;
    expect(found.rows.length).toBe(10);
    expect(found.rows.every((r: { title: string }) => r.title.startsWith('PG0'))).toBe(true);
    expect((await api('admin', 'get', '/objects/van/records?search=%25').expect(200)).body.rows).toEqual([]); // % is plain text
    const mine = (await api('clerk', 'post', '/objects/van/records/views').send({ name: 'PG vans', query: { search: 'PG', sort: 'title', dir: 'asc', columns: ['plate', 'site'] } }).expect(201)).body;
    expect(mine).toMatchObject({ name: 'PG vans', shared: false, mine: true, query: { search: 'PG', sort: 'title', dir: 'asc', columns: ['plate', 'site'] } });
    await api('clerk', 'post', '/objects/van/records/views').send({ name: 'PG vans', query: {} }).expect(409);
    await api('clerk', 'post', '/objects/van/records/views').send({ name: 'Everyone', shared: true, query: {} }).expect(403);
    await api('clerk', 'post', '/objects/van/records/views').send({ name: 'Bad', query: { columns: ['ghost'] } }).expect(400);
    await api('clerk', 'post', '/objects/van/records/views').send({ name: 'Bad', query: { filterField: 'colour', filterValue: 'x' } }).expect(400); // not filterable
    await api('clerk', 'post', '/objects/van/records/views').send({ name: 'Bad', query: { evil: 1 } }).expect(400);
    const shared = (await api('admin', 'post', '/objects/van/records/views').send({ name: 'All vans', shared: true, query: { sort: 'updated_at' } }).expect(201)).body;
    const seen = (await api('clerk', 'get', '/objects/van/records/views').expect(200)).body;
    expect(seen.map((v: { name: string }) => v.name)).toEqual(['All vans', 'PG vans']);
    expect((await api('admin', 'get', '/objects/van/records/views').expect(200)).body.map((v: { name: string }) => v.name)).toEqual(['All vans']); // the clerk's own view is theirs
    await api('clerk', 'post', `/objects/van/records/views/${shared.id}/delete`).expect(404); // not theirs
    await api('hr', 'get', '/objects/van/records/views').expect(403);
    await api('clerk', 'post', `/objects/van/records/views/${mine.id}/delete`).expect(200);
    await api('admin', 'post', `/objects/van/records/views/${shared.id}/delete`).expect(200);
  });

  it('import: a dry run checks every row as "New" and saves nothing; an import is all or nothing; limits; audited', async () => {
    const csv = (rows: string[]) => Buffer.from(['plate,site,colour', ...rows].join('\n'));
    const up = (who: Who, body: Buffer, dry = true, name = 'vans.csv') => request(server()).post(`/api/v1/objects/van/records/import?dryRun=${dry}`).set('Authorization', `Bearer ${token[who]}`).attach('file', body, name);
    const before = (await api('admin', 'get', '/objects/van/records').expect(200)).body.total;
    const dry = (await up('admin', csv([`IM1-${run},Bengaluru,Red`, `IM2-${run},BLR,`, `KA01-${run},Bengaluru,Red`, `IM3-${run},Nowhere,Red`, `,Bengaluru,Red`])).expect(201)).body;
    expect(dry).toMatchObject({ rows: 5, ok: 2, saved: 0, dryRun: true });
    expect(dry.errors.map((e: { row: number }) => e.row)).toEqual([4, 5, 6]);
    expect(dry.errors[0].message).toMatch(/already used/); // the unique plate
    expect(dry.errors[1].message).toMatch(/no place named "Nowhere"/);
    expect(dry.errors[2].message).toMatch(/^plate:/);
    expect((await api('admin', 'get', '/objects/van/records').expect(200)).body.total).toBe(before);
    // With errors nothing is saved, even when not a dry run.
    expect((await up('admin', csv([`IM1-${run},Bengaluru,Red`, `IM3-${run},Nowhere,Red`]), false).expect(201)).body).toMatchObject({ ok: 1, saved: 0 });
    expect((await api('admin', 'get', '/objects/van/records').expect(200)).body.total).toBe(before);
    const done = (await up('admin', csv([`IM1-${run},Bengaluru,Red`, `IM2-${run},BLR,`]), false).expect(201)).body;
    expect(done).toMatchObject({ rows: 2, ok: 2, saved: 2, errors: [] });
    expect((await api('admin', 'get', '/objects/van/records').expect(200)).body.total).toBe(before + 2);
    // The same field access as "New": a column the writer may not set fails its rows (the clerk's colour is Hidden).
    expect((await up('clerk', csv([`IM5-${run},Bengaluru,Red`])).expect(201)).body.errors[0].message).toMatch(/You may not set: colour/);
    await up('hr', csv([`IM6-${run},Bengaluru,`])).expect(403); // cannot open vans
    // Limits and bad files.
    expect((await up('admin', Buffer.from('plate,ghost\nX,1')).expect(400)).body.message).toMatch(/ghost/);
    expect((await up('admin', Buffer.from(['plate,site', ...Array.from({ length: 501 }, (_, i) => `L${i},BLR`)].join('\n'))).expect(400)).body.message).toMatch(/500 rows/);
    await up('admin', Buffer.from('plate,site\n')).expect(400);
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { action: { in: ['custom_record.imported', 'custom_record.import_checked'] } } }));
    expect(audits.filter((a) => a.action === 'custom_record.imported')).toHaveLength(1);
    expect(audits.map((a) => a.metadataJson).join()).not.toContain('IM1-'); // counts, never values
    const changes = await inA((tx) => tx.customRecordChange.count({ where: { via: 'import' } }));
    expect(changes).toBe(2);
  });

  it('security review: a hidden value cannot be guessed through a change (screens and API), same 403 right or wrong', async () => {
    // The clerk's role has the owner note closed (layouts test); the full key never reads Confidential.
    const v = (await api('clerk', 'get', `/objects/van/records/${ids.van1}`).expect(200)).body.record;
    expect(v.values).not.toHaveProperty('owner_note');
    const right = (await api('clerk', 'put', `/objects/van/records/${ids.van1}`).send({ values: { owner_note: `secret-${run}` }, version: v.version }).expect(403)).body;
    const wrong = (await api('clerk', 'put', `/objects/van/records/${ids.van1}`).send({ values: { owner_note: 'a wrong guess' }, version: v.version }).expect(403)).body;
    expect(right).toEqual(wrong);
    const g = (await pub('full', 'get', `/objects/van/records/${ids.van1}`).expect(200)).body;
    const apiRight = (await pub('full', 'patch', `/objects/van/records/${ids.van1}`).send({ values: { owner_note: `secret-${run}` }, version: g.version }).expect(403)).body;
    const apiWrong = (await pub('full', 'patch', `/objects/van/records/${ids.van1}`).send({ values: { owner_note: 'a wrong guess' }, version: g.version }).expect(403)).body;
    expect(apiRight).toEqual(apiWrong);
    // Sending a field the key may not edit is refused even when its value is unchanged.
    const v2 = (await pub('full', 'get', `/objects/van/records/${ids.van2}`).expect(200)).body;
    await pub('full', 'patch', `/objects/van/records/${ids.van2}`).send({ values: { colour: 'Red' }, version: v2.version }).expect(403); // colour is hidden for this key
  });

  it('security review: only a System Admin puts object scopes on a key', async () => {
    await markSteppedUp(tenantPrisma, token.dev!);
    expect((await api('dev', 'post', '/organizations/integrations/api-keys').send({ name: 'Place tool', scopes: ['obj.van.view'], days: 30 }).expect(403)).body.message).toMatch(/obj\.van\.view/);
  });

  it('security review: a rotated key keeps its caps; a revoked key loses them', async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const made = (await api('admin', 'post', '/organizations/integrations/api-keys').send({ name: 'Rotating tool', scopes: ['obj.van.view'], days: 30 }).expect(201)).body;
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:van.colour', audience: `apikey:${made.id}`, level: 'hidden', reach: 'company', reason: 'Not for this tool.' }).expect(201);
    const as = (key: string) => request(server()).get(`/api/v1/public/objects/van/records/${ids.van2}`).set('Authorization', `Bearer ${key}`);
    expect((await as(made.key).expect(200)).body.values).not.toHaveProperty('colour');
    const next = (await api('admin', 'post', `/organizations/integrations/api-keys/${made.id}/rotate`).expect(201)).body;
    expect((await as(next.key).expect(200)).body.values).not.toHaveProperty('colour'); // the cap came along
    expect(await inA((tx) => tx.fieldAccessRule.count({ where: { audience: `apikey:${next.id}` } }))).toBe(1);
    await api('admin', 'post', `/organizations/integrations/api-keys/${next.id}/revoke`).expect(201);
    expect(await inA((tx) => tx.fieldAccessRule.count({ where: { audience: `apikey:${next.id}` } }))).toBe(0);
    // A key cap is that key's only: a person still reads the field.
    expect((await api('admin', 'get', `/objects/van/records/${ids.van2}`).expect(200)).body.record.values.colour).toBe('Red');
  });

  it('security review: a Restricted object never sends a webhook', async () => {
    await api('admin', 'post', '/objects/club/records').send({ values: { name: `Chess ${run}` } }).expect(201);
    expect(await deliveries('object.club.created')).toHaveLength(0);
  });
  it('answer 3137: "Send changes to your webhook" per object: on by default; off queues nothing; System Admins only; audited', async () => {
    expect((await api('admin', 'get', '/objects/van').expect(200)).body.sendWebhooks).toBe(true);
    // A role with the settings key is still not a System Admin.
    const role = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `Settings ${run}`, permissionsJson: JSON.stringify(['org.settings.manage']) } }))).id;
    await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.dev!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } }));
    await api('dev', 'put', '/objects/van/webhook').send({ on: false }).expect(403);
    await api('hr', 'put', '/objects/van/webhook').send({ on: false }).expect(403);
    await api('admin', 'put', '/objects/van/webhook').send({ on: 'no' }).expect(400);
    await api('admin', 'put', '/objects/nothing/webhook').send({ on: false }).expect(404);
    expect((await api('admin', 'get', '/objects/van').expect(200)).body.sendWebhooks).toBe(true);
    await api('admin', 'put', '/objects/van/webhook').send({ on: false }).expect(200);
    expect((await api('admin', 'get', '/objects/van').expect(200)).body.sendWebhooks).toBe(false);
    const off = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `OFF-${run}`, site: ids.blr } }).expect(201)).body.id;
    const got = (await api('admin', 'get', `/objects/van/records/${off}`).expect(200)).body.record;
    await api('admin', 'put', `/objects/van/records/${off}`).send({ values: { colour: 'Red' }, version: got.version }).expect(200);
    const sent = async () => [...(await deliveries('object.van.created')), ...(await deliveries('object.van.updated'))].map((d) => JSON.parse(d.payloadJson).recordId);
    expect(await sent()).not.toContain(off);
    await api('admin', 'put', '/objects/van/webhook').send({ on: true }).expect(200);
    const on = (await api('admin', 'post', '/objects/van/records').send({ values: { plate: `ON-${run}`, site: ids.blr } }).expect(201)).body.id;
    expect(await sent()).toContain(on);
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { action: 'custom_object.webhook_switched' }, orderBy: { createdAt: 'asc' } }));
    expect(audits.map((a) => JSON.parse(a.metadataJson ?? '{}').on)).toEqual([false, true]);
    expect(audits.every((a) => a.actorUserId === users.admin)).toBe(true);
  });
  it('security review: two-step for everyone reaches record routes (they declare no keys; ObjectSessionGuard)', async () => {
    const setDue = (due: Date) => inA((tx) => tx.user.update({ where: { id: users.clerk! }, data: { mfaEnrolmentDueAt: due } }));
    const setScope = async (mfaScope: 'all' | 'sensitive_roles') => {
      await inA((tx) => tx.tenantSecurityPolicy.upsert({ where: { organizationId: org.A.id }, create: { organizationId: org.A.id, mfaScope }, update: { mfaScope } }));
      invalidateTenantSecurityPolicy(org.A.id);
    };
    await setDue(new Date(Date.now() - 60_000));
    await setScope('all');
    try {
      const t = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `clerk-${run}@co3.test`, password: PASSWORD }).expect(200)).body.accessToken;
      const as = (method: 'get' | 'post', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${t}`);
      for (const path of [`/objects/van/records/${ids.van1}`, '/objects/van/records', '/objects/van/records/views', '/objects/available']) {
        expect((await as('get', path).expect(403)).body.code).toBe('MFA_REQUIRED');
      }
      expect((await as('post', '/objects/van/files').expect(403)).body.code).toBe('MFA_REQUIRED');
      // Control: the same password-only session reads the record once the company asks two-step of sensitive roles only.
      await setScope('sensitive_roles');
      await as('get', `/objects/van/records/${ids.van1}`).expect(200);
    } finally {
      await setScope('sensitive_roles');
      await setDue(new Date(Date.now() + 86_400_000));
    }
  });
});

