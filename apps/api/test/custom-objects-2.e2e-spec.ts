process.env.SD_SCANNER = 'none'; // no scanner: an upload stays "being checked" until the test marks it clean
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
import { markSteppedUp } from './fixtures/step-up';
import { CustomObjectsService } from '../src/custom-objects/custom-objects.service';
import { AccountService } from '../src/account/account.service';
import { FileStore } from '../src/documents/file-store';

// Item 103 part 2 (custom objects), against the real database (forced RLS, the app role): link fields reach only records
// the writer may open, never another company's; a linked record shows its title only to those who may open it; delete
// is refused while records link here; file fields take only the writer's own unheld upload and open only with the
// field's access and a clean scan; page layouts save with a version check and lock fields for everyone but a System
// admin; top-bar search and the CSV export keep each object's scope and field access. Positive and negative each.
jest.setTimeout(400_000);

describe('Item 103: custom objects, part 2', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'adminB' | 'hrAll' | 'hrChennai' | 'noKey';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who | string, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who as Who] ?? who}`);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asA(), fn);
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
  const pdf = (tag: string) => Buffer.from(`%PDF-1.7\n${run} ${tag}\n%%EOF`);
  const define = async (who: 'admin' | 'adminB', key: string, settings: Record<string, unknown>, fields: unknown[]) => {
    await api(who, 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, ...settings }).expect(201);
    const o = (await api(who, 'get', `/objects/${key}`).expect(200)).body;
    await api(who, 'put', `/objects/${key}/draft`).send({ label: key, pluralLabel: `${key}s`, ...settings, definition: { sections: [{ id: 's1', columns: 1, fields }], rules: [] }, version: o.version }).expect(200);
    const res = await api(who, 'post', `/objects/${key}/publish`);
    if (res.status !== 200) throw new Error(`publish ${key}: ${res.status} ${JSON.stringify(res.body)}`);
  };
  const add = async (who: Who, key: string, values: Record<string, unknown>, expect = 201) => {
    const res = await api(who, 'post', `/objects/${key}/records`).send({ values });
    if (res.status !== expect) throw new Error(`${who} add ${key}: ${res.status} ${JSON.stringify(res.body)}`);
    return res;
  };
  const upload = (who: Who | string, key: string, tag: string) => api(who, 'post', `/objects/${key}/files`).attach('file', pdf(tag), { filename: `${tag}.pdf`, contentType: 'application/pdf' });
  const clean = (fileId: string) => inA((tx) => tx.file.updateMany({ where: { id: fileId, scanStatus: 'pending' }, data: { scanStatus: 'clean', scannedAt: new Date() } }));
  const one = async (who: Who, key: string, id: string) => (await api(who, 'get', `/objects/${key}/records/${id}`).expect(200)).body;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `co2-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CO2 ${k} ${run}`, slug: `co2-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      ids.maa = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Chennai', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
    });
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['adminB', 'B', 'org_admin'], ['hrAll', 'A', 'panel'], ['hrChennai', 'A', 'panel'], ['noKey', 'A', 'panel']];
    for (const [who, k, role] of roster) users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@co2.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    const login = async (who: Who, k: 'A' | 'B' = 'A') => (token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@co2.test`, password: PASSWORD }).expect(200)).body.accessToken);
    await login('admin');
    await login('adminB', 'B');
    // van: vehicles per place; trip: links a van, holds a permit file and a note (per place too).
    await define('admin', 'van', { scopeModel: 'entity', titleField: 'plate' }, [f('plate', { required: true, unique: true, indexed: true }), f('site', { type: 'location', required: true }), f('owner_note', { dataClass: 'confidential' })]);
    await define('admin', 'trip', { scopeModel: 'entity', titleField: 'name' }, [f('name', { required: true }), f('site', { type: 'location', required: true }), f('van', { type: 'record', relation: { to: 'van' } }), f('permit', { type: 'file', dataClass: 'internal' }), f('note')]);
    await define('adminB', 'van', { scopeModel: 'entity', titleField: 'plate' }, [f('plate', { required: true })]);
    const grant = async (who: Who, keys: string[], scope: { scopeType: string; locationId?: string }) => {
      const role = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${who} role ${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
      await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users[who]!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', ...scope } }));
      return role;
    };
    const keys = (objs: string[], acts: string[]) => objs.flatMap((o) => acts.map((a) => `obj.${o}.${a}`));
    ids.hrAllRole = await grant('hrAll', [...keys(['van', 'trip'], ['view', 'create', 'edit', 'delete']), 'employee.personal.view'], { scopeType: 'tenant' });
    ids.hrChennaiRole = await grant('hrChennai', keys(['van', 'trip'], ['view', 'create', 'edit']), { scopeType: 'location', locationId: ids.maa });
    for (const who of ['hrAll', 'hrChennai', 'noKey'] as Who[]) await login(who);
    ids.vanBlr = (await add('hrAll', 'van', { plate: `KA01-${run}`, site: ids.blr, owner_note: `secret-${run}` })).body.id;
    ids.vanMaa = (await add('hrChennai', 'van', { plate: `TN01-${run}`, site: ids.maa })).body.id;
    await api('adminB', 'post', '/objects/van/records').send({ values: { plate: `B-${run}` } }).expect(201).then((r) => (ids.vanB = r.body.id));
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

  it('definitions: a link names another live object of the company; a link or file is never Special', async () => {
    await api('admin', 'post', '/objects').send({ key: 'bad2', label: 'Bad2', pluralLabel: 'Bad2s', scopeModel: 'entity' }).expect(201);
    const draft = async (fields: unknown[]) => {
      const o = (await api('admin', 'get', '/objects/bad2').expect(200)).body;
      await api('admin', 'put', '/objects/bad2/draft').send({ label: 'Bad2', pluralLabel: 'Bad2s', scopeModel: 'entity', definition: { sections: [{ id: 's', columns: 1, fields }], rules: [] }, version: o.version }).expect(200);
      return api('admin', 'post', '/objects/bad2/publish');
    };
    expect((await draft([f('x', { type: 'record', relation: { to: 'nowhere' } })])).status).toBe(400);
    expect((await draft([f('x', { type: 'record', relation: { to: 'bad2' } })])).status).toBe(400); // not itself
    expect((await draft([f('x', { type: 'file', dataClass: 'special' })])).body.message).toMatch(/at most Confidential/);
  });

  it('links: to a record the writer may open (positive); a record out of scope, another company\'s or made up is refused', async () => {
    ids.tripBlr = (await add('hrAll', 'trip', { name: `Run ${run}`, site: ids.blr, van: ids.vanBlr })).body.id;
    await add('hrChennai', 'trip', { name: 'X', site: ids.maa, van: ids.vanBlr }, 400); // the Bengaluru van is outside their scope
    await add('hrAll', 'trip', { name: 'X', site: ids.blr, van: ids.vanB }, 400); // another company's record
    await add('hrAll', 'trip', { name: 'X', site: ids.blr, van: randomUUID() }, 400);
    await add('hrAll', 'trip', { name: 'X', site: ids.blr, van: 'not-a-uuid' }, 400);
    const r = await one('hrAll', 'trip', ids.tripBlr);
    expect(r.record.links.van).toEqual({ id: ids.vanBlr, object: 'van', title: `KA01-${run}`, visible: true });
    expect(await inA((tx) => tx.customRecordLink.count({ where: { recordId: ids.tripBlr, toId: ids.vanBlr } }))).toBe(1);
  });

  it('a linked record the viewer cannot open shows no title; related lists show only what the viewer may open', async () => {
    ids.tripMaa = (await add('hrAll', 'trip', { name: `Chennai run ${run}`, site: ids.maa, van: ids.vanBlr })).body.id;
    const seen = await one('hrChennai', 'trip', ids.tripMaa);
    expect(seen.record.links.van).toMatchObject({ visible: false, title: null });
    expect(JSON.stringify(seen)).not.toContain(`KA01-${run}`);
    const van = await one('hrAll', 'van', ids.vanBlr);
    expect(van.related).toEqual([expect.objectContaining({ object: expect.objectContaining({ key: 'trip' }), field: 'van' })]);
    expect(van.related[0].rows.map((x: { id: string }) => x.id).sort()).toEqual([ids.tripBlr, ids.tripMaa].sort());
    expect(van.activity).toEqual([expect.objectContaining({ action: 'added this record' })]);
  });

  it('delete is refused while records link here (409), allowed once the links are gone', async () => {
    expect((await api('hrAll', 'post', `/objects/van/records/${ids.vanBlr}/delete`).expect(409)).body.message).toMatch(/2 records link to this one/);
    for (const id of [ids.tripBlr, ids.tripMaa]) {
      const r = (await one('hrAll', 'trip', id)).record;
      await api('hrAll', 'put', `/objects/trip/records/${id}`).send({ values: { van: null }, version: r.version }).expect(200);
    }
    const spare = (await add('hrAll', 'van', { plate: `KA09-${run}`, site: ids.blr })).body.id;
    await api('hrAll', 'post', `/objects/van/records/${spare}/delete`).expect(200);
    const r = (await one('hrAll', 'trip', ids.tripBlr)).record;
    await api('hrAll', 'put', `/objects/trip/records/${ids.tripBlr}`).send({ values: { van: ids.vanBlr }, version: r.version }).expect(200);
  });

  it('files: the writer\'s own upload attaches once; others\' uploads, held files and bad types are refused', async () => {
    await upload('noKey', 'trip', 'nokey').expect(403);
    await api('hrAll', 'post', '/objects/trip/files').attach('file', Buffer.from('MZ not a pdf'), { filename: 'x.exe', contentType: 'application/octet-stream' }).expect(400);
    await api('hrAll', 'post', '/objects/van/files').attach('file', pdf('van'), { filename: 'v.pdf', contentType: 'application/pdf' }).expect(400); // van has no file field
    const mine = (await upload('hrAll', 'trip', 'permit').expect(201)).body;
    expect(mine).toMatchObject({ name: 'permit.pdf', scan: 'pending' });
    const theirs = (await upload('hrChennai', 'trip', 'other').expect(201)).body;
    const r = (await one('hrAll', 'trip', ids.tripBlr)).record;
    await api('hrAll', 'put', `/objects/trip/records/${ids.tripBlr}`).send({ values: { permit: theirs.id }, version: r.version }).expect(400); // not their upload
    await api('hrAll', 'put', `/objects/trip/records/${ids.tripBlr}`).send({ values: { permit: mine.id }, version: r.version }).expect(200);
    await add('hrAll', 'trip', { name: 'Twice', site: ids.blr, permit: mine.id }, 400); // already held by a record
    ids.permit = mine.id;
  });

  it('a file opens only clean, only with the field read in full, and is audited', async () => {
    await api('hrAll', 'get', `/objects/trip/records/${ids.tripBlr}/files/permit`).expect(400); // still being scanned
    await clean(ids.permit);
    const res = await api('hrAll', 'get', `/objects/trip/records/${ids.tripBlr}/files/permit`).expect(200);
    expect(res.headers['content-disposition']).toContain('permit.pdf');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'custom_record.file_opened', entityId: ids.tripBlr, actorUserId: users.hrAll } }))).toBe(1);
    await api('hrChennai', 'get', `/objects/trip/records/${ids.tripBlr}/files/permit`).expect(404); // the record is out of scope
    await api('hrAll', 'get', `/objects/trip/records/${ids.tripBlr}/files/note`).expect(404); // not a file field
    await api('adminB', 'get', `/objects/trip/records/${ids.tripBlr}/files/permit`).expect(404);
    await markSteppedUp(tenantPrisma, token.admin!);
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:trip.permit', audience: `role:${ids.hrAllRole}`, level: 'hidden', reach: 'own', reason: 'Permits are the transport desk only.' }).expect(201);
    await api('hrAll', 'get', `/objects/trip/records/${ids.tripBlr}/files/permit`).expect(403);
    expect((await one('hrAll', 'trip', ids.tripBlr)).record.files).toEqual({});
  });

  it('layouts: System admins save with a version check; a required field is never hidden; a locked field is the admin\'s', async () => {
    await api('hrAll', 'get', '/objects/trip/layouts').expect(403);
    const l = (await api('admin', 'get', '/objects/trip/layouts').expect(200)).body;
    expect(l.desk).toMatchObject({ version: 0, saved: false });
    const sections = [{ id: 'main', title: 'Trip', columns: 2, fields: [{ key: 'name' }, { key: 'site' }, { key: 'van' }] }, { id: 'more', title: 'Papers', columns: 1, fields: [{ key: 'permit' }, { key: 'note', locked: true }] }];
    await api('hrAll', 'put', '/objects/trip/layouts/desk').send({ sections, version: 0 }).expect(403);
    await api('admin', 'put', '/objects/trip/layouts/tablet').send({ sections, version: 0 }).expect(400);
    expect((await api('admin', 'put', '/objects/trip/layouts/desk').send({ sections: [{ id: 'a', title: 'A', fields: [{ key: 'name', hidden: true }] }], version: 0 }).expect(400)).body.message).toMatch(/required/);
    const saved = (await api('admin', 'put', '/objects/trip/layouts/desk').send({ sections, version: 0 }).expect(200)).body;
    expect(saved).toMatchObject({ version: 1, saved: true });
    await api('admin', 'put', '/objects/trip/layouts/desk').send({ sections, version: 0 }).expect(409); // someone saved first
    await api('admin', 'put', '/objects/trip/layouts/desk').send({ sections, version: 1 }).expect(200);
    expect((await api('hrAll', 'get', '/objects/trip/records').expect(200)).body.layouts.desk.sections.map((s: { id: string }) => s.id)).toEqual(['main', 'more']);
    const r = (await one('hrAll', 'trip', ids.tripBlr)).record;
    expect((await api('hrAll', 'put', `/objects/trip/records/${ids.tripBlr}`).send({ values: { note: 'x' }, version: r.version }).expect(403)).body.message).toMatch(/Locked on this object's page layout/);
    await api('hrAll', 'put', `/objects/trip/records/${ids.tripBlr}`).send({ values: { name: `Run ${run}` }, version: r.version }).expect(200); // the rest stays open
    const r2 = (await one('admin', 'trip', ids.tripBlr)).record;
    await api('admin', 'put', `/objects/trip/records/${ids.tripBlr}`).send({ values: { note: `by admin ${run}` }, version: r2.version }).expect(200);
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'custom_object.layout_saved' } }))).toBe(2);
  });

  it('search: titles within each object\'s scope only; nothing for no key, another company or a support session', async () => {
    const hits = async (who: Who) => (await api(who, 'get', `/workspace/search?q=${run}`).expect(200)).body.records as { id: string; href: string }[];
    expect((await hits('hrAll')).map((h) => h.id)).toEqual(expect.arrayContaining([ids.vanBlr, ids.vanMaa, ids.tripBlr]));
    const maa = (await hits('hrChennai')).map((h) => h.id);
    expect(maa).toContain(ids.vanMaa);
    expect(maa).not.toContain(ids.vanBlr);
    expect(await hits('noKey')).toEqual([]);
    expect((await hits('adminB')).map((h) => h.id)).toEqual([ids.vanB]);
    expect((await hits('hrAll')).find((h) => h.id === ids.vanBlr)!.href).toBe(`/yx/objects/van?id=${ids.vanBlr}`);
    await api('hrAll', 'get', '/workspace/search?q=%25').expect(200).then((r) => expect(r.body.records).toEqual([])); // % is a literal, not a wildcard
  });

  it('export: the list\'s scope and field access, formula text defused, audited with counts only', async () => {
    const res = await api('hrChennai', 'get', '/objects/van/records/export').expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    const csv = res.text;
    expect(csv).toContain(`TN01-${run}`);
    expect(csv).not.toContain(`KA01-${run}`);
    expect(csv.split('\r\n')[0]).toContain('owner note'); // Confidential on a record with no person: shown (part 1 rule)
    expect(csv).toContain(`TN01-${run},Chennai,`); // the place by name, not its id
    expect(csv).not.toContain(ids.maa);
    expect((await one('hrChennai', 'van', ids.vanMaa)).record.names).toEqual({ site: 'Chennai' }); // the screens show names too
    const trips = (await api('hrAll', 'get', '/objects/trip/records/export').expect(200)).text;
    expect(trips).not.toContain('permit.pdf'); // hidden by field access for this role: the cell is empty
    const all = (await api('hrAll', 'get', '/objects/van/records/export').expect(200)).text;
    expect(all).toContain(`secret-${run}`);
    await add('hrAll', 'van', { plate: `=HYPERLINK("x")${run}`.slice(0, 40), site: ids.blr });
    expect((await api('hrAll', 'get', '/objects/van/records/export').expect(200)).text).toContain(`"'=HYPERLINK(""x"")`);
    await api('noKey', 'get', '/objects/van/records/export').expect(403);
    await api('adminB', 'get', '/objects/trip/records/export').expect(404);
    const logs = await inA((tx) => tx.auditLog.findMany({ where: { action: 'custom_record.exported', actorUserId: users.hrChennai } }));
    expect(logs).toHaveLength(1);
    expect(logs[0].metadataJson).not.toContain(`TN01-${run}`);
  });

  it('the menu: objects a person may open; none without a key', async () => {
    expect((await api('hrAll', 'get', '/objects/available').expect(200)).body.map((o: { key: string }) => o.key).sort()).toEqual(['trip', 'van']);
    expect((await api('noKey', 'get', '/objects/available').expect(200)).body).toEqual([]);
  });

  it('acting for someone never uploads', async () => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.hrAll}`).expect(200)).body.accessToken as string;
    await upload(acting, 'trip', 'acting').expect(403);
  });

  it('review: two saves racing with one new file never give a 500 (one wins, the other is a plain refusal)', async () => {
    const file = (await upload('admin', 'trip', 'race').expect(201)).body;
    const both = await Promise.all([1, 2].map((i) => api('admin', 'post', '/objects/trip/records').send({ values: { name: `Race ${i} ${run}`, site: ids.blr, permit: file.id } })));
    const codes = both.map((r) => r.status).sort();
    expect(codes[0]).toBe(201);
    expect([400, 409]).toContain(codes[1]); // 409 when both reach the insert, 400 when the second already sees the holder
    expect(await inA((tx) => tx.customRecordLink.count({ where: { toId: file.id } }))).toBe(1);
  });

  it('review: files no record holds are purged a day after upload (rows and bytes); held files stay; a stale upload is not attached', async () => {
    const lone = (await upload('admin', 'trip', 'lone').expect(201)).body.id as string;
    const first = (await upload('admin', 'trip', 'first').expect(201)).body.id as string;
    const second = (await upload('admin', 'trip', 'second').expect(201)).body.id as string;
    const rec = (await add('admin', 'trip', { name: `Replace ${run}`, site: ids.blr, permit: first })).body;
    const r = (await one('admin', 'trip', rec.id)).record;
    await api('admin', 'put', `/objects/trip/records/${rec.id}`).send({ values: { permit: second }, version: r.version }).expect(200); // `first` is now held by nothing
    const old = new Date(Date.now() - 2 * 24 * 3_600_000);
    await inA((tx) => tx.file.updateMany({ where: { id: { in: [lone, first, second, ids.permit] } }, data: { createdAt: old } }));
    const refs = await inA((tx) => tx.file.findMany({ where: { id: { in: [lone, first] } }, select: { storageRef: true } }));
    // A day-old upload nobody holds is not attached any more (it is due for the purge): upload it again.
    const stale = (await upload('admin', 'trip', 'stale').expect(201)).body.id as string;
    await inA((tx) => tx.file.updateMany({ where: { id: stale }, data: { createdAt: new Date(Date.now() - 23.5 * 3_600_000) } }));
    await add('admin', 'trip', { name: `Stale ${run}`, site: ids.blr, permit: stale }, 400);
    // Batches: one row a run here (the cap is 200), so the two orphans clear over two runs.
    const gone = async () => 2 - (await inA((tx) => tx.file.count({ where: { id: { in: [lone, first] } } })));
    await app.get(CustomObjectsService).purgeOrphanFiles(1, 1);
    expect(await gone()).toBe(1);
    await app.get(CustomObjectsService).purgeOrphanFiles(1, 1);
    expect(await gone()).toBe(2);
    await app.get(CustomObjectsService).purgeOrphanFiles();
    const left = (await inA((tx) => tx.file.findMany({ where: { id: { in: [lone, first, second, ids.permit, stale] } }, select: { id: true } }))).map((x) => x.id).sort();
    expect(left).toEqual([second, ids.permit, stale].sort()); // held files stay; the 23.5-hour upload is not due yet
    for (const { storageRef } of refs) await expect(app.get(FileStore).get(storageRef)).rejects.toThrow();
    await expect(tenantPrisma.forTenant({ organizationId: org.B.id, isSuperAdmin: false }, (tx) => tx.$queryRawUnsafe(`SELECT * FROM purge_custom_object_files('${org.A.id}'::uuid, 200)`))).rejects.toThrow(/its own company/);
  });

  it('review: the purge function resolves names safely (pg_temp last, tables fully qualified)', async () => {
    const [fn] = await prisma.$queryRawUnsafe<{ config: string[]; src: string }[]>(`SELECT proconfig AS config, prosrc AS src FROM pg_proc WHERE proname = 'purge_custom_object_files'`);
    expect(fn.config).toEqual(['search_path=public, pg_temp']);
    expect(fn.src).toContain('public.custom_record_links');
    expect(fn.src).toContain('DELETE FROM public.files');
    expect(fn.src).not.toMatch(/FROM (files|custom_record_links)/);
  });

  it('review: the whole-company export leaves custom-object file rows out (a file name never ties to its record)', async () => {
    const { tables } = await app.get(AccountService).readTables({ organizationId: org.A.id, isSuperAdmin: false, userId: users.admin } as never);
    expect((tables.files ?? []).filter((x) => x.area === 'custom-object')).toEqual([]);
    expect(JSON.stringify(tables, (_k, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain('permit.pdf');
  });

  it('review: search finds a title with % and _ as typed', async () => {
    const id = (await add('hrAll', 'van', { plate: `50%_off-${run}`, site: ids.blr })).body.id;
    const res = await api('hrAll', 'get', `/workspace/search?q=${encodeURIComponent(`50%_off-${run}`)}`).expect(200);
    expect(res.body.records.map((h: { id: string }) => h.id)).toEqual([id]);
  });

  it('review: titles and links follow the one "may open this object" rule (an owner-model record of their own, but no key)', async () => {
    await define('admin', 'gear', { scopeModel: 'owner', titleField: 'name' }, [f('name', { required: true })]);
    await define('admin', 'loan', { scopeModel: 'entity', titleField: 'name' }, [f('name', { required: true }), f('site', { type: 'location', required: true }), f('gear', { type: 'record', relation: { to: 'gear' } })]);
    const role = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `loan role ${run}`, permissionsJson: JSON.stringify(['obj.loan.view', 'obj.loan.create']) } }))).id;
    await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.noKey!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } }));
    const gearId = (await inA((tx) => tx.customObject.findFirst({ where: { organizationId: org.A.id, key: 'gear' } })))!.id;
    // Their own gear record (owner model) — yet they hold no gear key, so they may not open gear at all.
    const [mine] = await inA((tx) => tx.$queryRawUnsafe<{ id: string }[]>(`INSERT INTO custom_records (organization_id, object_id, schema_version, data, title, owner_user_id) VALUES ('${org.A.id}', '${gearId}', 1, '{"name":"Drill ${run}"}', 'Drill ${run}', '${users.noKey}') RETURNING id::text AS id`));
    await add('noKey', 'loan', { name: 'X', site: ids.blr, gear: mine.id }, 400);
    const loan = (await add('admin', 'loan', { name: `Loan ${run}`, site: ids.blr, gear: mine.id })).body.id;
    const seen = await one('noKey', 'loan', loan);
    expect(seen.record.links.gear).toMatchObject({ visible: false, title: null });
    expect(JSON.stringify(seen)).not.toContain(`Drill ${run}`);
    expect((await one('admin', 'loan', loan)).record.links.gear).toMatchObject({ visible: true, title: `Drill ${run}` });
  });

  it('review: publish is blocked while a now-required field is hidden or locked on a saved layout', async () => {
    await define('admin', 'pub', { scopeModel: 'entity', titleField: 'name' }, [f('name', { required: true }), f('site', { type: 'location', required: true }), f('extra')]);
    await api('admin', 'put', '/objects/pub/layouts/desk').send({ sections: [{ id: 'a', title: 'A', fields: [{ key: 'name' }, { key: 'site' }, { key: 'extra', hidden: true }] }], version: 0 }).expect(200);
    const o = (await api('admin', 'get', '/objects/pub').expect(200)).body;
    await api('admin', 'put', '/objects/pub/draft').send({ label: 'pub', pluralLabel: 'pubs', scopeModel: 'entity', titleField: 'name', definition: { sections: [{ id: 's1', columns: 1, fields: [f('name', { required: true }), f('site', { type: 'location', required: true }), f('extra', { required: true })] }], rules: [] }, version: o.version }).expect(200);
    expect((await api('admin', 'post', '/objects/pub/publish').expect(400)).body.message).toMatch(/"extra" is now required but is hidden or locked on the desk page layout/);
  });

  it('RLS: another company cannot read or write the link and layout rows', async () => {
    const asB = { organizationId: org.B.id, isSuperAdmin: false };
    expect(await tenantPrisma.forTenant(asB, (tx) => tx.customRecordLink.count({ where: { recordId: ids.tripBlr } }))).toBe(0);
    expect(await tenantPrisma.forTenant(asB, (tx) => tx.customObjectLayout.count())).toBe(0);
    await expect(tenantPrisma.forTenant(asB, (tx) => tx.$executeRawUnsafe(`INSERT INTO custom_record_links (organization_id, record_id, field_key, to_type, to_id) VALUES ('${org.A.id}', '${ids.tripBlr}', 'van', 'record', '${ids.vanBlr}')`))).rejects.toThrow();
  });
});
