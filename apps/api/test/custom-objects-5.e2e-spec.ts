// Item 103 part 5 (custom objects; design note custom-objects-design.md sections 6 and 7) against the real database
// (forced RLS, the app role): definition changes with data present and their jobs, the second person, copying values
// between fields, restore, retention, removed fields stripped and deleted records purged.
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { CustomObjectsService } from '../src/custom-objects/custom-objects.service';

describe('Item 103: custom objects, part 5', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let objects: CustomObjectsService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'admin2' | 'adminB' | 'clerk' | 'viewer';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asOrg = (k: 'A' | 'B') => ({ organizationId: org[k].id, isSuperAdmin: false });
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asOrg('A'), fn);
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
  const section = (fields: unknown[]) => ({ sections: [{ id: 's1', columns: 1, fields }], rules: [] });
  /** Saves a draft (settings as published unless given) and publishes it; the publish response. */
  const draft = async (who: Who, key: string, fields: unknown[], settings: Record<string, unknown> = {}) => {
    const o = (await api(who, 'get', `/objects/${key}`).expect(200)).body;
    const s = { label: o.label, pluralLabel: o.pluralLabel, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, ...settings };
    await api(who, 'put', `/objects/${key}/draft`).send({ ...s, definition: section(fields), version: o.version }).expect(200);
  };
  const publish = (who: Who, key: string) => api(who, 'post', `/objects/${key}/publish`);
  const raw = (id: string) => inA((tx) => tx.customRecord.findFirstOrThrow({ where: { id } }));
  const read = async (who: Who, key: string, id: string) => (await api(who, 'get', `/objects/${key}/records/${id}`).expect(200)).body.record;
  const add = async (key: string, values: Record<string, unknown>) => { const r = await api('admin', 'post', `/objects/${key}/records`).send({ values }); if (r.status !== 201) throw new Error(`add ${r.status}: ${JSON.stringify(r.body)}`); return r.body.id as string; };
  const jobs = async (key: string) => (await api('admin', 'get', `/objects/${key}`).expect(200)).body.jobs as { id: string; kind: string; status: string; done: number; skipped: number; total: number; error: string | null }[];
  const audits = (action: string) => inA((tx) => tx.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } }));

  // The asset object as first published (each test changes it on from there).
  const ASSET = [f('tag'), f('count', { type: 'number' }), f('bought', { type: 'date' }), f('note', { dataClass: 'confidential' }), f('code', { statutory: true }), f('size_text'), f('size', { type: 'number' })];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    objects = moduleRef.get(CustomObjectsService);
    planId = (await prisma.plan.create({ data: { name: `co5-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CO5 ${k} ${run}`, slug: `co5-${k.toLowerCase()}-${run}`, planId, webhookUrl: k === 'A' ? 'https://hooks.example.com/yx' : null } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string][] = [['admin', 'A', 'org_admin'], ['admin2', 'A', 'org_admin'], ['adminB', 'B', 'org_admin'], ['clerk', 'A', 'panel'], ['viewer', 'A', 'panel']];
    for (const [who, k, role] of roster) users[who] = (await tenantPrisma.forTenant(asOrg(k), (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@co5.test`, name: `${who} ${run}`, passwordHash, role } }))).id;
    for (const [who, k] of roster) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@co5.test`, password: PASSWORD }).expect(200)).body.accessToken;
    // A person who left long ago (retention "after the person leaves").
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      for (const [k, exited] of [['gone', new Date('2001-01-31T00:00:00Z')], ['here', null]] as const) {
        const person = await tx.person.create({ data: { ...o, givenName: k } });
        ids[k] = (await tx.employee.create({ data: { ...o, personId: person.id, givenName: k } })).id;
        await tx.employment.create({ data: { ...o, employeeId: ids[k]!, legalEntityId: ids.kf, employeeCode: `${k}-${run}`, codeScopeKey: ids.kf, joinedOn: new Date('2000-01-03T00:00:00Z'), exitedOn: exited } });
      }
    });
    await api('admin', 'post', '/objects').send({ key: 'asset', label: 'Asset', pluralLabel: 'Assets', scopeModel: 'entity', titleField: 'tag' }).expect(201);
    await draft('admin', 'asset', ASSET);
    await publish('admin', 'asset').expect(200);
    const role = async (name: string, keys: string[], who: Who) => {
      const p = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${name} ${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
      await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users[who]!, permissionProfileId: p, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } }));
    };
    await role('Asset clerk', ['obj.asset.view', 'obj.asset.create', 'obj.asset.edit', 'obj.asset.delete'], 'clerk');
    await role('Asset reader', ['obj.asset.view'], 'viewer');
    // Statutory and Special values need the special key, System Admins too.
    await role('Asset special', ['obj.asset.special'], 'admin');
    await role('Asset special 2', ['obj.asset.special'], 'admin2');
    ids.a1 = await add('asset', { tag: `T1-${run}`, count: 3, bought: '2000-02-01', note: 'kept apart', code: 'C-1', size_text: '12' });
    ids.a2 = await add('asset', { tag: `T2-${run}`, count: 5, bought: '2999-01-01', size_text: '1,200' });
    ids.a3 = await add('asset', { tag: `T2-${run}`, size_text: 'big' }); // the same tag as a2 (not unique yet)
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

  it('a field removed is hidden at once, its values kept through edits; published back, they show again; another type is refused', async () => {
    await draft('admin', 'asset', ASSET.filter((x) => x.key !== 'count'));
    expect((await publish('admin', 'asset').expect(200)).body).toMatchObject({ version: 2 });
    const o = (await api('admin', 'get', '/objects/asset').expect(200)).body;
    expect(o.archivedFields).toEqual([expect.objectContaining({ key: 'count', type: 'number' })]);
    expect((await read('admin', 'asset', ids.a1)).values).not.toHaveProperty('count');
    const r = await read('admin', 'asset', ids.a1);
    await api('admin', 'put', `/objects/asset/records/${ids.a1}`).send({ values: { note: 'edited' }, version: r.version }).expect(200);
    expect((await raw(ids.a1)).data).toMatchObject({ count: 3 }); // kept through the edit
    // Back as text: refused while its number values are kept.
    await draft('admin', 'asset', [...ASSET.filter((x) => x.key !== 'count'), f('count')]);
    expect((await publish('admin', 'asset').expect(400)).body.message).toMatch(/bring it back as number/);
    await draft('admin', 'asset', ASSET);
    await publish('admin', 'asset').expect(200);
    expect((await read('admin', 'asset', ids.a1)).values).toMatchObject({ count: 3 });
    expect((await api('admin', 'get', '/objects/asset').expect(200)).body.archivedFields).toEqual([]);
    const pub = (await audits('custom_object.version_published')).map((a) => JSON.parse(a.metadataJson ?? '{}'));
    expect(pub.at(-2)).toMatchObject({ archived: ['count'] });
    expect(pub.at(-1)).toMatchObject({ restored: ['count'] });
  });

  it('a type changes in place only by a safe widening (a job writes the records again); anything else is refused with the way to do it', async () => {
    await draft('admin', 'asset', ASSET.map((x) => (x.key === 'bought' ? f('bought', { type: 'number' }) : x)));
    expect((await publish('admin', 'asset').expect(400)).body.message).toMatch(/cannot change from date to number in place\. Add a new number field, copy the values into it/);
    await draft('admin', 'asset', ASSET.map((x) => (x.key === 'count' ? f('count') : x)));
    const p = (await publish('admin', 'asset').expect(200)).body;
    expect(p.job).toEqual(expect.any(String));
    await objects.runJobs(org.A.id);
    expect((await jobs('asset'))[0]).toMatchObject({ id: p.job, kind: 'apply', status: 'done', total: 3, done: 3 });
    expect((await raw(ids.a1)).data).toMatchObject({ count: '3' });
    expect((await raw(ids.a1)).schemaVersion).toBe(p.version);
    expect((await read('admin', 'asset', ids.a1)).values).toMatchObject({ count: '3' });
  });

  it('tightening a class is free and moves the values (Special sealed); loosening needs another System Admin', async () => {
    const tight = ASSET.map((x) => (x.key === 'count' ? f('count') : x.key === 'note' ? f('note', { dataClass: 'special' }) : x));
    await draft('admin', 'asset', tight);
    await publish('admin', 'asset').expect(200);
    await objects.runJobs(org.A.id);
    const sealed = (await raw(ids.a1)).protected as Record<string, { enc?: string; tail?: string }>;
    expect(sealed.note?.enc).toEqual(expect.any(String));
    expect(JSON.stringify(sealed)).not.toContain('edited');
    expect((await read('admin', 'asset', ids.a1)).values.note).toBe('edited');
    expect((await read('clerk', 'asset', ids.a1)).values.note).toMatch(/^•/); // masked without obj.asset.special
    // Loosening: the first publish waits; the same person cannot finish it; another System Admin can.
    const loose = tight.map((x) => (x.key === 'note' ? f('note', { dataClass: 'confidential' }) : x.key === 'code' ? f('code') : x));
    await draft('admin', 'asset', loose);
    const first = (await publish('admin', 'asset').expect(200)).body;
    expect(first.pending.reasons).toEqual(['"note" goes from special to confidential', '"code" is no longer statutory']);
    const before = (await api('admin', 'get', '/objects/asset').expect(200)).body;
    expect(before.pendingPublish).toMatchObject({ by: users.admin });
    expect((await publish('admin', 'asset').expect(403)).body.message).toMatch(/Another System Admin publishes this version/);
    await publish('clerk', 'asset').expect(403); // not a settings manager
    const done = (await publish('admin2', 'asset').expect(200)).body;
    expect(done.version).toBe(before.publishedVersion + 1);
    expect(JSON.parse((await audits('custom_object.version_published')).at(-1)!.metadataJson ?? '{}')).toMatchObject({ requestedBy: users.admin, secondPerson: first.pending.reasons });
    expect(await audits('custom_object.publish_requested')).toHaveLength(1);
    await objects.runJobs(org.A.id);
    expect((await raw(ids.a1)).protected).toMatchObject({ note: 'edited' });
    expect((await raw(ids.a1)).data).toMatchObject({ code: 'C-1' });
    // Editing the draft after a request withdraws it (the second person approves the version asked for, nothing else).
    await draft('admin', 'asset', loose.map((x) => (x.key === 'note' ? f('note', { dataClass: 'internal' }) : x)));
    await publish('admin', 'asset').expect(200);
    await draft('admin', 'asset', loose.map((x) => (x.key === 'note' ? f('note', { dataClass: 'personal' }) : x)));
    expect((await api('admin', 'get', '/objects/asset').expect(200)).body.pendingPublish).toBeNull();
    expect((await publish('admin2', 'asset').expect(200)).body.pending).toBeTruthy(); // a new request, by admin2
    await draft('admin', 'asset', loose); // back to the published version: no request needed
    expect((await publish('admin', 'asset').expect(200)).body.pending).toBeUndefined();
  });

  it('a new scope model waits in the draft and needs a second person', async () => {
    const cur = (await api('admin', 'get', '/objects/asset').expect(200)).body;
    const fields = cur.draft.sections[0].fields;
    await draft('admin', 'asset', fields, { scopeModel: 'owner' });
    const o = (await api('admin', 'get', '/objects/asset').expect(200)).body;
    expect(o).toMatchObject({ scopeModel: 'entity', pendingSettings: { scopeModel: 'owner' } });
    expect((await publish('admin', 'asset').expect(200)).body.pending.reasons).toEqual(['who sees the records changes from entity to owner']);
    await publish('admin2', 'asset').expect(200);
    expect((await api('admin', 'get', '/objects/asset').expect(200)).body).toMatchObject({ scopeModel: 'owner', pendingSettings: null });
    await objects.runJobs(org.A.id);
    await draft('admin', 'asset', fields, { scopeModel: 'entity' });
    await publish('admin', 'asset').expect(200);
    await publish('admin2', 'asset').expect(200);
    await objects.runJobs(org.A.id);
    expect((await api('admin', 'get', '/objects/asset').expect(200)).body.scopeModel).toBe('entity');
  });

  it('unique: refused while values repeat (naming them); once fixed, the job builds the uniques and a repeat is a 409', async () => {
    const fields = (await api('admin', 'get', '/objects/asset').expect(200)).body.draft.sections[0].fields as { key: string }[];
    const uniqueTag = fields.map((x) => (x.key === 'tag' ? { ...x, unique: true } : x));
    await draft('admin', 'asset', uniqueTag);
    expect((await publish('admin', 'asset').expect(409)).body.message).toMatch(new RegExp(`"tag" cannot be unique yet: 1 value is used by more than one record \\(t2-${run}\\)`));
    const r3 = await read('admin', 'asset', ids.a3);
    await api('admin', 'put', `/objects/asset/records/${ids.a3}`).send({ values: { tag: `T3-${run}` }, version: r3.version }).expect(200);
    await draft('admin', 'asset', uniqueTag);
    await publish('admin', 'asset').expect(200);
    await objects.runJobs(org.A.id);
    expect(await inA((tx) => tx.customRecordUnique.count({ where: { organizationId: org.A.id, fieldKey: 'tag' } }))).toBe(3);
    await api('admin', 'post', '/objects/asset/records').send({ values: { tag: `t1-${run}` } }).expect(409);
  });

  it('copy values: a dry run lists what would not convert; the job fills empty targets only; never into a lower class; System Admins only', async () => {
    await api('clerk', 'post', '/objects/asset/copy-values').send({ from: 'size_text', to: 'size', dryRun: true }).expect(403);
    expect((await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'note', to: 'size_text', dryRun: true }).expect(400)).body.message).toMatch(/below "note"/);
    await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'size_text', to: 'size_text', dryRun: true }).expect(400);
    await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'size_text', to: 'nothing', dryRun: true }).expect(400);
    const dry = (await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'size_text', to: 'size', dryRun: true }).expect(200)).body;
    expect(dry).toMatchObject({ dryRun: true, copy: 2, notConverted: 1, examples: [{ recordId: ids.a3, title: `T3-${run}`, value: 'big' }] });
    expect(await jobs('asset').then((j) => j.filter((x) => x.kind === 'convert'))).toHaveLength(0); // a dry run starts nothing
    const started = (await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'size_text', to: 'size', dryRun: false }).expect(200)).body;
    await objects.runJobs(org.A.id);
    expect((await jobs('asset')).find((j) => j.id === started.job)).toMatchObject({ status: 'done', done: 2, skipped: 1 });
    expect((await read('admin', 'asset', ids.a1)).values).toMatchObject({ size: 12, size_text: '12' });
    expect((await read('admin', 'asset', ids.a2)).values).toMatchObject({ size: 1200 });
    expect((await read('admin', 'asset', ids.a3)).values.size).toBeNull();
    expect(JSON.parse((await audits('custom_object.job_done')).at(-1)!.metadataJson ?? '{}')).toMatchObject({ kind: 'convert', from: 'size_text', to: 'size' });
  });

  it('restore: a deleted record comes back within 30 days for holders of the delete key; its unique value must be free; audited', async () => {
    await api('clerk', 'post', `/objects/asset/records/${ids.a2}/delete`).expect(200);
    expect((await api('clerk', 'get', '/objects/asset/records/deleted').expect(200)).body).toEqual([expect.objectContaining({ id: ids.a2, title: `T2-${run}` })]);
    expect((await api('viewer', 'get', '/objects/asset/records/deleted').expect(200)).body).toEqual([]); // no delete key
    await api('viewer', 'post', `/objects/asset/records/${ids.a2}/restore`).expect(404);
    await api('adminB', 'post', `/objects/asset/records/${ids.a2}/restore`).expect(404); // another company: no such object
    // Its tag was taken while it was deleted: the restore is refused until it is free again.
    const taker = await add('asset', { tag: `T2-${run}` });
    await api('clerk', 'post', `/objects/asset/records/${ids.a2}/restore`).expect(409);
    await api('admin', 'post', `/objects/asset/records/${taker}/delete`).expect(200);
    await api('clerk', 'post', `/objects/asset/records/${ids.a2}/restore`).expect(200);
    expect((await read('viewer', 'asset', ids.a2)).values.tag).toBe(`T2-${run}`);
    await api('clerk', 'post', `/objects/asset/records/${ids.a2}/restore`).expect(404); // not deleted now
    expect(await audits('custom_record.restored')).toEqual([expect.objectContaining({ entityId: ids.a2, actorUserId: users.clerk })]);
    // Past 30 days it is no longer offered or restorable.
    await inA((tx) => tx.customRecord.update({ where: { id: taker }, data: { deletedAt: new Date(Date.now() - 31 * 86_400_000) } }));
    await api('admin', 'post', `/objects/asset/records/${taker}/restore`).expect(404);
    expect((await api('admin', 'get', '/objects/asset/records/deleted').expect(200)).body.map((r: { id: string }) => r.id)).not.toContain(taker);
  });

  it('retention: from a date field or from when the person left; never under a legal hold; the nightly sweep deletes, strips and purges', async () => {
    await api('admin', 'post', '/objects').send({ key: 'cert', label: 'Cert', pluralLabel: 'Certs', scopeModel: 'follows_person' }).expect(201);
    await draft('admin', 'cert', [f('who', { type: 'person' }), f('name')], { personField: 'who', titleField: 'name' });
    await publish('admin', 'cert').expect(200);
    const gone = await add('cert', { who: ids.gone, name: `old ${run}` });
    const here = await add('cert', { who: ids.here, name: `now ${run}` });
    const cert = (await api('admin', 'get', '/objects/cert').expect(200)).body;
    const set = (key: string, o: Record<string, unknown>, extra: Record<string, unknown>) => api('admin', 'put', `/objects/${key}/draft`).send({ label: o.label, pluralLabel: o.pluralLabel, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, definition: o.draft, version: o.version, ...extra });
    expect((await set('cert', cert, { retentionMonths: 12, retentionFrom: 'name' }).expect(400)).body.message).toMatch(/date field below Confidential/);
    await set('cert', cert, { retentionMonths: 121, retentionFrom: 'person_left' }).expect(400);
    await set('cert', cert, { retentionMonths: 12, retentionFrom: 'person_left' }).expect(200);
    const asset = (await api('admin', 'get', '/objects/asset').expect(200)).body;
    expect((await set('asset', asset, { retentionMonths: 6, retentionFrom: 'note' }).expect(400)).body.message).toMatch(/date field/);
    await set('asset', asset, { retentionMonths: 6, retentionFrom: 'bought' }).expect(200);
    expect((await audits('custom_object.retention_set')).map((a) => JSON.parse(a.metadataJson ?? '{}'))).toEqual([{ object: 'cert', months: 12, from: 'person_left' }, { object: 'asset', months: 6, from: 'bought' }]);
    // A company-wide legal hold stops it all.
    const hold = await inA((tx) => tx.auditLegalHold.create({ data: { organizationId: org.A.id, caseRef: `CASE-${run}`, fromAt: new Date(Date.now() - 86_400_000), toAt: new Date(Date.now() + 86_400_000), reason: 'Litigation', setBy: users.admin! } }));
    await objects.sweepRecords();
    expect((await raw(gone)).deletedAt).toBeNull();
    expect((await raw(ids.a1)).deletedAt).toBeNull();
    await inA((tx) => tx.auditLegalHold.update({ where: { id: hold.id }, data: { releasedAt: new Date(), releasedBy: users.admin! } }));
    await objects.sweepRecords();
    expect((await raw(gone)).deletedAt).not.toBeNull(); // left in 2001
    expect((await raw(here)).deletedAt).toBeNull();
    expect((await raw(ids.a1)).deletedAt).not.toBeNull(); // bought in 2000
    expect((await raw(ids.a2)).deletedAt).toBeNull(); // bought in 2999
    expect(await inA((tx) => tx.customRecordUnique.count({ where: { recordId: ids.a1 } }))).toBe(0);
    expect((await api('admin', 'get', '/objects/cert/records/deleted').expect(200)).body.map((r: { id: string }) => r.id)).toEqual([gone]);
    expect((await audits('custom_record.retention_deleted')).map((a) => JSON.parse(a.metadataJson ?? '{}').records)).toEqual(expect.arrayContaining([[gone], [ids.a1]]));
    // A field removed more than 30 days ago is stripped; a record deleted more than 30 days ago is purged.
    const fields = (await api('admin', 'get', '/objects/asset').expect(200)).body.draft.sections[0].fields as { key: string }[];
    await draft('admin', 'asset', fields.filter((x) => x.key !== 'size_text'));
    await publish('admin', 'asset').expect(200);
    await objects.runJobs(org.A.id);
    expect((await raw(ids.a2)).data).toHaveProperty('size_text');
    await inA(async (tx) => {
      const o = await tx.customObject.findFirstOrThrow({ where: { key: 'asset' } });
      await tx.customObject.update({ where: { id: o.id }, data: { archivedFields: (o.archivedFields as { at: string }[]).map((a) => ({ ...a, at: '2000-01-01T00:00:00.000Z' })) } });
      await tx.customRecord.update({ where: { id: gone }, data: { deletedAt: new Date(Date.now() - 31 * 86_400_000) } });
    });
    await objects.sweepRecords();
    expect((await raw(ids.a2)).data).not.toHaveProperty('size_text');
    expect((await api('admin', 'get', '/objects/asset').expect(200)).body.archivedFields).toEqual([]);
    expect(await inA((tx) => tx.customRecord.count({ where: { id: gone } }))).toBe(0);
    expect(await inA((tx) => tx.customRecord.count({ where: { id: here } }))).toBe(1);
    expect(await audits('custom_object.field_stripped')).toHaveLength(1);
  });

  it('another company never sees the jobs or deleted records; jobs are refused to a second runner while one runs', async () => {
    await api('adminB', 'get', '/objects/asset/records/deleted').expect(404);
    expect(await tenantPrisma.forTenant(asOrg('B'), (tx) => tx.customObjectJob.count())).toBe(0);
    // A copy while a job is open is refused.
    await inA((tx) => tx.customObjectJob.updateMany({ where: { organizationId: org.A.id }, data: { status: 'done' } }));
    const o = await inA((tx) => tx.customObject.findFirstOrThrow({ where: { key: 'asset' } }));
    await inA((tx) => tx.customObjectJob.create({ data: { organizationId: org.A.id, objectId: o.id, kind: 'apply', targetVersion: o.publishedVersion!, status: 'queued' } }));
    await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'tag', to: 'note', dryRun: true }).expect(409);
    await objects.runJobs(org.A.id);
    await api('admin', 'post', '/objects/asset/copy-values').send({ from: 'tag', to: 'note', dryRun: true }).expect(200);
  });
});
