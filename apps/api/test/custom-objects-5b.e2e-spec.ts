// Security review of custom objects part 5 (items 1-14) against the real database (forced RLS, the app role): each fix
// with a positive and a negative case.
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
import { markSteppedUp } from './fixtures/step-up';
import { newKey } from '../src/integrations/developers.service';

describe('Item 103: custom objects, part 5 security review', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let objects: CustomObjectsService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'admin2' | 'hr' | 'clerk';
  const org = { A: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const asA = { organizationId: '', isSuperAdmin: false };
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asA, fn);
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key, ...o });
  const section = (fields: unknown[]) => ({ sections: [{ id: 's1', columns: 1, fields }], rules: [] });
  const draft = async (key: string, fields: unknown[], settings: Record<string, unknown> = {}) => {
    const o = (await api('admin', 'get', `/objects/${key}`).expect(200)).body;
    const s = { label: o.label, pluralLabel: o.pluralLabel, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, ...settings };
    await api('admin', 'put', `/objects/${key}/draft`).send({ ...s, definition: section(fields), version: o.version }).expect(200);
  };
  const make = async (key: string, fields: unknown[], settings: Record<string, unknown> = {}) => {
    const { personField: _p, ...first } = settings;
    await api('admin', 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, scopeModel: 'entity', ...first, titleField: undefined }).expect(201);
    await draft(key, fields, settings);
    await api('admin', 'post', `/objects/${key}/publish`).expect(200);
  };
  const publish = (who: Who, key: string) => api(who, 'post', `/objects/${key}/publish`);
  const raw = (id: string) => inA((tx) => tx.customRecord.findFirstOrThrow({ where: { id } }));
  const add = async (key: string, values: Record<string, unknown>) => {
    const r = await api('admin', 'post', `/objects/${key}/records`).send({ values });
    if (r.status !== 201) throw new Error(`add ${r.status}: ${JSON.stringify(r.body)}`);
    return r.body.id as string;
  };
  const jobs = async (key: string) => (await api('admin', 'get', `/objects/${key}`).expect(200)).body.jobs as { id: string; kind: string; status: string; done: number; skipped: number; error: string | null }[];
  const audits = (action: string) => inA((tx) => tx.auditLog.findMany({ where: { action }, orderBy: { createdAt: 'asc' } }));
  const role = async (name: string, keys: string[], who: Who) => {
    const p = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${name} ${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
    await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users[who]!, permissionProfileId: p, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } }));
    return p;
  };
  /** Holds a row lock on a record for `ms` in another transaction; resolves when it lets go. */
  const holdLock = (id: string, ms: number) =>
    inA(async (tx) => {
      await tx.$queryRaw`SELECT id FROM custom_records WHERE id = ${id}::uuid FOR UPDATE`;
      await new Promise((r) => setTimeout(r, ms));
    });
  const hold = (o: { employeeId?: string } = {}) =>
    inA((tx) => tx.auditLegalHold.create({ data: { organizationId: org.A.id, caseRef: `CASE-${randomUUID().slice(0, 6)}`, fromAt: new Date('2024-01-01T00:00:00Z'), toAt: new Date('2024-12-31T00:00:00Z'), reason: 'Litigation', setBy: users.admin!, ...o } }));
  const closeField = async (body: Record<string, unknown>) => {
    await markSteppedUp(tenantPrisma, token.admin!);
    const r = await api('admin', 'post', '/access/field-access/changes').send(body);
    if (r.status !== 201) throw new Error(`field access ${r.status}: ${JSON.stringify(r.body)}`);
  };
  const release = (id: string) => inA((tx) => tx.auditLegalHold.update({ where: { id }, data: { releasedAt: new Date(), releasedBy: users.admin! } }));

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
    planId = (await prisma.plan.create({ data: { name: `co5b-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    const o = await prisma.organization.create({ data: { name: `CO5B ${run}`, slug: `co5b-${run}`, planId } });
    org.A = { id: o.id, slug: o.slug };
    asA.organizationId = o.id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, string][] = [['admin', 'org_admin'], ['admin2', 'org_admin'], ['hr', 'panel'], ['clerk', 'panel']];
    for (const [who, r] of roster) users[who] = (await inA((tx) => tx.user.create({ data: { organizationId: org.A.id, email: `${who}-${run}@co5b.test`, name: `${who} ${run}`, passwordHash, role: r } }))).id;
    for (const [who] of roster) token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `${who}-${run}@co5b.test`, password: PASSWORD }).expect(200)).body.accessToken;
    await inA(async (tx) => {
      const b = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...b, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.le2 = (await tx.legalEntity.create({ data: { ...b, name: 'Kaveri Exports', shortName: 'KEPL' } })).id;
      for (const [k, le] of [['here', ids.kf], ['other', ids.kf], ['leaver', ids.kf], ['mover', ids.le2]] as const) {
        const person = await tx.person.create({ data: { ...b, givenName: k } });
        ids[k] = (await tx.employee.create({ data: { ...b, personId: person.id, givenName: k } })).id;
        ids[`job_${k}`] = (await tx.employment.create({ data: { ...b, employeeId: ids[k]!, legalEntityId: le!, employeeCode: `${k}-${run}`, codeScopeKey: le!, joinedOn: new Date('2000-01-03T00:00:00Z') } })).id;
      }
      ids.blr = (await tx.location.create({ data: { ...b, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
    });
    // The HR Admin holds org.settings.manage but is not a System Admin.
    await role('HR admin', ['org.settings.manage'], 'hr');
    await role('Specials', ['obj.ld.special', 'obj.box.special', 'access.role.manage', 'obj.pl.view', 'obj.pl.edit'], 'admin');
    await role('Specials 2', ['obj.ld.special', 'obj.box.special'], 'admin2');
    ids.clerkRole = await role('Clerk', ['obj.dl.view', 'obj.dl.delete', 'obj.cp.view'], 'clerk');
  }, 400_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        const u = Object.values(users) as string[];
        await tx.refreshToken.deleteMany({ where: { userId: { in: u } } });
        await tx.session.deleteMany({ where: { userId: { in: u } } });
        await tx.organization.deleteMany({ where: { id: org.A.id } });
        await tx.user.deleteMany({ where: { id: { in: u } } });
      })
      .catch((e) => console.warn('cleanup', e));
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('1, 13: an HR Admin can neither ask for nor be the second person on a loosening; the version keeps who asked, never the publisher', async () => {
    await make('ld', [f('tag'), f('note', { dataClass: 'special' })], { titleField: 'tag' });
    await draft('ld', [f('tag'), f('note', { dataClass: 'confidential' })]);
    expect((await publish('hr', 'ld').expect(403)).body.message).toMatch(/Only a System Admin, in their own session/);
    expect((await api('admin', 'get', '/objects/ld').expect(200)).body.pendingPublish).toBeNull();
    expect((await publish('admin', 'ld').expect(200)).body.pending).toBeTruthy();
    expect((await publish('hr', 'ld').expect(403)).body.message).toMatch(/Only a System Admin/);
    const done = (await publish('admin2', 'ld').expect(200)).body;
    const ld = await inA((tx) => tx.customObject.findFirstOrThrow({ where: { key: 'ld' } }));
    const v = await inA((tx) => tx.customObjectVersion.findFirstOrThrow({ where: { objectId: ld.id, version: done.version } }));
    expect(v).toMatchObject({ requestedBy: users.admin, publishedBy: users.admin2 });
    // The database refuses a version asked for and published by the same person.
    await expect(inA((tx) => tx.customObjectVersion.create({ data: { organizationId: org.A.id, objectId: v.objectId, version: 99, definition: v.definition as object, publishedBy: users.admin!, requestedBy: users.admin! } }))).rejects.toThrow(/maker_checker/);
  });

  it('2, 12, 3: a legal hold of any period blocks retention and the purge; a hold on someone else does not; each purge batch is audited', async () => {
    await make('ret', [f('tag'), f('bought', { type: 'date' })], { titleField: 'tag' });
    const r = await add('ret', { tag: `R-${run}`, bought: '2000-01-01' });
    const o = (await api('admin', 'get', '/objects/ret').expect(200)).body;
    await api('admin', 'put', '/objects/ret/draft').send({ label: o.label, pluralLabel: o.pluralLabel, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, definition: o.draft, version: o.version, retentionMonths: 6, retentionFrom: 'bought' }).expect(200);
    const past = await hold(); // a hold for 2024, still in force
    const someoneElse = await hold({ employeeId: ids.other });
    await objects.sweepRecords();
    expect((await raw(r)).deletedAt).toBeNull();
    await release(past.id);
    await objects.sweepRecords();
    expect((await raw(r)).deletedAt).not.toBeNull(); // the other person's hold does not cover this record
    // A hold placed after the delete still stops the purge on day 30.
    await inA((tx) => tx.customRecord.update({ where: { id: r }, data: { deletedAt: new Date(Date.now() - 31 * 86_400_000) } }));
    const late = await hold();
    await objects.sweepRecords();
    expect(await inA((tx) => tx.customRecord.count({ where: { id: r } }))).toBe(1);
    expect(await audits('custom_record.purged')).toHaveLength(0);
    await release(late.id);
    await objects.sweepRecords();
    expect(await inA((tx) => tx.customRecord.count({ where: { id: r } }))).toBe(0);
    expect((await audits('custom_record.purged')).map((a) => JSON.parse(a.metadataJson ?? '{}'))).toEqual([{ count: 1, records: [r] }]);
    await release(someoneElse.id);
  });

  it('4: a field removed over 30 days ago cannot come back; the strip and retention re-check the object inside their transaction', async () => {
    await make('ar', [f('keep'), f('drop'), f('day', { type: 'date' })], { titleField: 'keep' });
    const r = await add('ar', { keep: 'kept', drop: 'gone', day: '2000-01-01' });
    await draft('ar', [f('keep'), f('day', { type: 'date' })]);
    await publish('admin', 'ar').expect(200);
    await draft('ar', [f('keep'), f('drop'), f('day', { type: 'date' })]);
    await publish('admin', 'ar').expect(200); // within 30 days: it comes back
    await draft('ar', [f('keep'), f('day', { type: 'date' })]);
    await publish('admin', 'ar').expect(200);
    await inA(async (tx) => {
      const o = await tx.customObject.findFirstOrThrow({ where: { key: 'ar' } });
      await tx.customObject.update({ where: { id: o.id }, data: { archivedFields: (o.archivedFields as { at: string }[]).map((x) => ({ ...x, at: '2000-01-01T00:00:00.000Z' })) } });
    });
    await draft('ar', [f('keep'), f('drop'), f('day', { type: 'date' })]);
    expect((await publish('admin', 'ar').expect(400)).body.message).toMatch(/"drop" was removed over 30 days ago/);
    await draft('ar', [f('keep'), f('day', { type: 'date' })]);
    // The sweep's list is stale: it says "keep" was removed long ago and records go after 1 month; the object says neither.
    const orig = tenantPrisma.forTenant.bind(tenantPrisma);
    const spy = jest.spyOn(tenantPrisma, 'forTenant').mockImplementationOnce(((ctx: never, fn: never) =>
      orig(ctx, fn).then((list) =>
        (list as { key: string; organizationId: string; archivedFields: unknown[] }[]).map((o) =>
          o.key === 'ar' && o.organizationId === org.A.id ? { ...o, retentionMonths: 1, retentionFrom: 'day', archivedFields: [...o.archivedFields, { key: 'keep', type: 'text', label: 'keep', dataClass: 'internal', statutory: false, at: '2000-01-01T00:00:00.000Z' }] } : o,
        ),
      )) as never);
    try {
      await objects.sweepRecords();
    } finally {
      spy.mockRestore();
    }
    const row = await raw(r);
    expect(row.data).toMatchObject({ keep: 'kept' }); // not stripped: "keep" is a live field
    expect(row.data).not.toHaveProperty('drop'); // really removed long ago: stripped
    expect(row.deletedAt).toBeNull(); // the object keeps its records
  });

  it('5, 10, 14: copy refuses a target with looser field access; the dry run takes no locks; the copy shows in history', async () => {
    await make('cp', [f('src'), f('dst', { type: 'number' })], { titleField: 'src' });
    const r1 = await add('cp', { src: '12' });
    const r2 = await add('cp', { src: 'many' });
    await closeField({ field: 'obj:cp.src', audience: `role:${ids.clerkRole}`, level: 'hidden', reach: 'company', reason: 'Clerks do not see the source.' });
    expect((await api('admin', 'post', '/objects/cp/copy-values').send({ from: 'src', to: 'dst', dryRun: true }).expect(400)).body.message).toMatch(/looser field-access rules than "src"/);
    await api('admin', 'post', '/objects/cp/copy-values').send({ from: 'src', to: 'dst', dryRun: false }).expect(400);
    await closeField({ field: 'obj:cp.dst', audience: `role:${ids.clerkRole}`, level: 'hidden', reach: 'company', reason: 'Clerks do not see the copy either.' });
    // A dry run while another transaction holds a record finishes without waiting for it.
    let released = false;
    const locked = holdLock(r1, 3000).then(() => (released = true));
    await new Promise((res) => setTimeout(res, 300));
    const dry = (await api('admin', 'post', '/objects/cp/copy-values').send({ from: 'src', to: 'dst', dryRun: true }).expect(200)).body;
    expect(released).toBe(false);
    await locked;
    expect(dry).toMatchObject({ copy: 1, notConverted: 1 });
    await api('admin', 'post', '/objects/cp/copy-values').send({ from: 'src', to: 'dst', dryRun: false }).expect(200);
    await objects.runJobs(org.A.id);
    const changes = await inA((tx) => tx.customRecordChange.findMany({ where: { via: 'copy' } }));
    expect(changes).toEqual([expect.objectContaining({ recordId: r1, changedBy: users.admin })]);
    expect(changes.some((c) => c.recordId === r2)).toBe(false); // not converted: no history
  });

  it('6: the deleted list shows a title only as the title field shows to the viewer', async () => {
    await make('dl', [f('tag')], { titleField: 'tag' });
    const r = await add('dl', { tag: `secret-${run}` });
    await api('admin', 'post', `/objects/dl/records/${r}/delete`).expect(200);
    expect((await api('clerk', 'get', '/objects/dl/records/deleted').expect(200)).body).toEqual([expect.objectContaining({ id: r, title: `secret-${run}` })]);
    await closeField({ field: 'obj:dl.tag', audience: `role:${ids.clerkRole}`, level: 'hidden', reach: 'company', reason: 'Clerks do not see tags.' });
    expect((await api('clerk', 'get', '/objects/dl/records/deleted').expect(200)).body).toEqual([expect.objectContaining({ id: r, title: null })]);
    expect((await api('admin', 'get', '/objects/dl/records/deleted').expect(200)).body).toEqual([expect.objectContaining({ id: r, title: `secret-${run}` })]);
  });

  it('7: an edit while a loosening job has not reached the record keeps the protected value', async () => {
    await make('box', [f('tag'), f('note', { dataClass: 'special' })], { titleField: 'tag' });
    const r = await add('box', { tag: 'b1', note: 'sealed value' });
    await draft('box', [f('tag'), f('note', { dataClass: 'confidential' })]);
    await publish('admin', 'box').expect(200);
    await publish('admin2', 'box').expect(200); // the job is queued, not run yet
    expect((await raw(r)).protected).not.toMatchObject({ note: 'sealed value' });
    await api('admin', 'put', `/objects/box/records/${r}`).send({ values: { tag: 'b1 edited' }, version: (await raw(r)).version }).expect(200);
    await objects.runJobs(org.A.id);
    const row = await raw(r);
    expect(row.data).toMatchObject({ tag: 'b1 edited' });
    expect(row.protected).toMatchObject({ note: 'sealed value' });
  });

  it('8, 9, 11: an apply job waits for a locked record, skips and names a unique clash, and keeps each stored place', async () => {
    await make('lk', [f('tag', { unique: true }), f('n', { type: 'number' }), f('who', { type: 'person' })], { titleField: 'tag', personField: 'who', scopeModel: 'follows_person' });
    const r1 = await add('lk', { tag: 'x', n: 1, who: ids.here });
    const r2 = await add('lk', { tag: 'y', n: 2, who: ids.here });
    // r2 holds r1's value without its unique row (as left by an older version); r1 is placed elsewhere since.
    const d2 = (await raw(r2)).data as object;
    await inA((tx) => tx.customRecord.update({ where: { id: r2 }, data: { data: { ...d2, tag: 'x' } } }));
    await inA((tx) => tx.customRecord.update({ where: { id: r1 }, data: { legalEntityId: ids.le2 } }));
    await draft('lk', [f('tag', { unique: true }), f('n'), f('who', { type: 'person' })]);
    const job = (await publish('admin', 'lk').expect(200)).body.job as string;
    let released = false;
    const locked = holdLock(r1, 1500).then(() => (released = true));
    await new Promise((res) => setTimeout(res, 300));
    await objects.runJobs(org.A.id);
    await locked;
    expect(released).toBe(true);
    const j = (await jobs('lk')).find((x) => x.id === job)!;
    expect(j).toMatchObject({ status: 'done', done: 2, skipped: 1 });
    expect(j.error).toMatch(/1 record keeps a value another record has: /);
    const clashed = [r1, r2].find((id) => j.error!.includes(id))!;
    expect(clashed).toBeDefined();
    expect(await inA((tx) => tx.customRecordUnique.count({ where: { recordId: clashed } }))).toBe(0);
    expect(await inA((tx) => tx.customRecordUnique.count({ where: { recordId: clashed === r1 ? r2 : r1 } }))).toBe(1);
    expect(JSON.parse((await audits('custom_object.job_unique_clash')).at(-1)!.metadataJson ?? '{}')).toMatchObject({ job, records: [clashed] });
    const v = (await api('admin', 'get', '/objects/lk').expect(200)).body.publishedVersion;
    expect((await raw(r1)).schemaVersion).toBe(v); // written once the lock went, not skipped
    expect((await raw(r2)).schemaVersion).toBe(v);
    expect((await raw(r1)).legalEntityId).toBe(ids.le2); // the same person: the stored place stays
    expect((await raw(r2)).legalEntityId).toBe(ids.kf);
  });

  it('I (item 1): an org_admin acting through impersonation is refused (service and API); in their own session they may ask', async () => {
    await make('imp', [f('tag'), f('note', { dataClass: 'special' })], { titleField: 'tag' });
    await draft('imp', [f('tag'), f('note', { dataClass: 'confidential' })]);
    const ctx = { organizationId: org.A.id, isSuperAdmin: false, userId: users.admin2! };
    await expect(objects.publish(ctx, 'imp', { userId: users.admin2!, role: 'org_admin', impersonatorUserId: users.admin! } as never)).rejects.toThrow(/Only a System Admin, in their own session/);
    await markSteppedUp(tenantPrisma, token.admin!);
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.hr}`).expect(200)).body.accessToken as string;
    await request(server()).post('/api/v1/objects/imp/publish').set('Authorization', `Bearer ${acting}`).expect(403);
    expect((await api('admin', 'get', '/objects/imp').expect(200)).body.pendingPublish).toBeNull();
    expect((await objects.publish(ctx, 'imp', { userId: users.admin2!, role: 'org_admin' } as never)).pending).toBeTruthy();
  });

  it('I (item 7): an API edit while the loosening job has not reached the record keeps the protected value', async () => {
    await draft('box', [f('tag'), f('note', { dataClass: 'special' })]);
    await publish('admin', 'box').expect(200); // tightened back (free)
    await objects.runJobs(org.A.id);
    const r = await add('box', { tag: 'b2', note: 'sealed by api' });
    await draft('box', [f('tag'), f('note', { dataClass: 'confidential' })]);
    await publish('admin', 'box').expect(200);
    await publish('admin2', 'box').expect(200); // the loosening job is queued, not run
    const n = newKey();
    await inA((tx) => tx.apiKey.create({ data: { organizationId: org.A.id, name: `Box tool ${run}`, prefix: n.prefix, keyHash: n.keyHash, scopes: ['obj.box.view', 'obj.box.edit'], expiresAt: new Date(Date.now() + 30 * 86_400_000) } }));
    await request(server()).patch(`/api/v1/public/objects/box/records/${r}`).set('Authorization', `Bearer ${n.key}`).send({ values: { tag: 'b2 api' }, version: (await raw(r)).version }).expect(200);
    await objects.runJobs(org.A.id);
    const row = await raw(r);
    expect(row.data).toMatchObject({ tag: 'b2 api' });
    expect(row.protected).toMatchObject({ note: 'sealed by api' });
  });

  it('A (item 11): a leaver with a location field keeps the stored place through a UI edit, an API edit and a job; a new person moves it', async () => {
    await make('pl', [f('tag'), f('who', { type: 'person' }), f('site', { type: 'location' }), f('n', { type: 'number' })], { titleField: 'tag', personField: 'who' });
    const r = await add('pl', { tag: 'p1', who: ids.leaver, n: 1 });
    expect((await raw(r)).legalEntityId).toBe(ids.kf);
    await inA((tx) => tx.employment.update({ where: { id: ids.job_leaver }, data: { exitedOn: new Date('2001-01-31T00:00:00Z') } }));
    // UI edit: the site changes, the person does not.
    await api('admin', 'put', `/objects/pl/records/${r}`).send({ values: { site: ids.blr }, version: (await raw(r)).version }).expect(200);
    expect(await raw(r)).toMatchObject({ legalEntityId: ids.kf, locationId: null });
    // API edit.
    const n = newKey();
    await inA((tx) => tx.apiKey.create({ data: { organizationId: org.A.id, name: `Place tool ${run}`, prefix: n.prefix, keyHash: n.keyHash, scopes: ['obj.pl.view', 'obj.pl.edit'], expiresAt: new Date(Date.now() + 30 * 86_400_000) } }));
    await request(server()).patch(`/api/v1/public/objects/pl/records/${r}`).set('Authorization', `Bearer ${n.key}`).send({ values: { tag: 'p1 api' }, version: (await raw(r)).version }).expect(200);
    expect((await raw(r)).legalEntityId).toBe(ids.kf);
    // A job writing every record again.
    await draft('pl', [f('tag'), f('who', { type: 'person' }), f('site', { type: 'location' }), f('n')]);
    await publish('admin', 'pl').expect(200);
    await objects.runJobs(org.A.id);
    expect((await raw(r)).legalEntityId).toBe(ids.kf);
    // Negative: another person moves it to where that person works.
    await api('admin', 'put', `/objects/pl/records/${r}`).send({ values: { who: ids.mover }, version: (await raw(r)).version }).expect(200);
    expect((await raw(r)).legalEntityId).toBe(ids.le2);
  });
});
