import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { AccountService } from '../src/account/account.service';
import { addDays, todayIst } from '../src/org-structure/org-validation';
import { markSteppedUp } from './fixtures/step-up';

// Item 103 part 1 (custom objects), against the real database (forced RLS, the app role): another company is a 404; no
// key is a 403; each scope model (follows the person, owner, entity, restricted) reaches only its records; each data
// class reaches each audience as field access says (masks cut on the server, the floor for Special and statutory);
// filters cannot infer a hidden value; acting never writes or widens; a unique value races to one 409; RLS refuses
// another company's writes even with real ids. Records are read only through the scope predicate.
jest.setTimeout(400_000);

describe('Item 103: custom objects, part 1', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let planId = '';
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  type Who = 'admin' | 'admin2' | 'adminB' | 'hrAll' | 'hrChennai' | 'special' | 'noKey' | 'divyaU' | 'arjunU' | 'meenaU' | 'clubber' | 'hirer';
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Partial<Record<Who, string>> = {};
  const token: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who | string, method: 'get' | 'post' | 'put', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who as Who] ?? who}`);
  const up = (who: Who) => markSteppedUp(tenantPrisma, token[who]!);
  const asA = () => ({ organizationId: org.A.id, isSuperAdmin: false });
  const inA = <T,>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant(asA(), fn);
  const NOTE = `note-${run}`;
  const BLOOD = `B-POS-${run}`;
  const PAN = `ABCPK${run.slice(0, 4).toUpperCase()}F`;
  const f = (key: string, o: Record<string, unknown> = {}) => ({ key, type: 'text', label: key.replace(/_/g, ' '), ...o });
  const KIT = {
    sections: [{ id: 's1', columns: 1, fields: [
      f('who', { type: 'person', label: 'Employee', required: true }),
      f('item', { required: true, indexed: true }),
      f('serial', { unique: true }),
      f('note', { dataClass: 'personal', indexed: true }),
      f('deposit', { type: 'number', dataClass: 'confidential' }),
      f('blood', { label: 'Blood group', dataClass: 'special' }),
      f('pan', { label: 'PAN', dataClass: 'confidential', statutory: true }),
    ] }],
    rules: [],
  };
  const define = async (key: string, settings: Record<string, unknown>, definition: unknown) => {
    await api('admin', 'post', '/objects').send({ key, label: key, pluralLabel: `${key}s`, ...settings }).expect(201);
    const o = (await api('admin', 'get', `/objects/${key}`).expect(200)).body;
    await api('admin', 'put', `/objects/${key}/draft`).send({ label: key, pluralLabel: `${key}s`, ...settings, definition, version: o.version }).expect(200);
    await api('admin', 'post', `/objects/${key}/publish`).expect(200);
  };
  const add = async (who: Who, key: string, values: Record<string, unknown>, expect = 201) => {
    const res = await api(who, 'post', `/objects/${key}/records`).send({ values });
    if (res.status !== expect) throw new Error(`${who} add ${key}: ${res.status} ${JSON.stringify(res.body)}`);
    return res;
  };
  const list = async (who: Who | string, key: string, q = '') => (await api(who, 'get', `/objects/${key}/records${q}`).expect(200)).body;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `co-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CO ${k} ${run}`, slug: `co-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.kf = (await tx.legalEntity.create({ data: { ...o, name: 'Kaveri Foods', shortName: 'KFPL', isDefault: true } })).id;
      ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Bengaluru', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
      ids.maa = (await tx.location.create({ data: { ...o, legalEntityId: ids.kf, name: 'Chennai', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const id = randomUUID();
      await tx.department.create({ data: { ...o, id, name: 'OPS', code: 'OPS', path: `/${id}/`, parentId: null } });
      ids.ops = id;
      ids.analyst = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
      ids.g2 = (await tx.grade.create({ data: { ...o, name: 'G2', code: 'G2', rank: 2 } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
    });
    const profile = async (name: string, keys: string[]) => (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `${name} ${run}`, permissionsJson: JSON.stringify(keys) } }))).id;
    ids.hirerRole = await profile('HR hiring', ['employee.profile.view', 'employee.change.manage', 'employee.change.retro', 'employee.change.retro_override', 'employee.salary.view', 'employee.salary.manage', 'employee.personal.view', 'employee.profile.edit', 'employee.identity.view', 'org.structure.view']);
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null], ['admin2', 'A', 'org_admin', null], ['adminB', 'B', 'org_admin', null],
      ['hrAll', 'A', 'panel', null], ['hrChennai', 'A', 'panel', null], ['special', 'A', 'panel', null], ['noKey', 'A', 'panel', null],
      ['divyaU', 'A', 'panel', null], ['arjunU', 'A', 'panel', null], ['meenaU', 'A', 'panel', null], ['clubber', 'A', 'panel', null], ['hirer', 'A', 'panel', ids.hirerRole],
    ];
    for (const [who, k, role, permissionProfileId] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}-${run}@co.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
    }
    const login = async (who: Who, k: 'A' | 'B' = 'A') => (token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}-${run}@co.test`, password: PASSWORD }).expect(200)).body.accessToken);
    await login('hirer');
    const hire = async (given: string, who: Who, locationId: string, managerEmployeeId: string | null) => {
      await up('hirer');
      const res = await api('hirer', 'post', '/people/employees')
        .send({ legalEntityId: ids.kf, status: 'confirmed', reason: 'Joined', overrideReason: 'Migrated from the old system', joinedOn: addDays(todayIst(), -400), givenName: given, workEmail: `${who}-${run}@co.test`, userId: users[who], assignment: { locationId, departmentId: ids.ops, designationId: ids.analyst, gradeId: ids.g2, employmentTypeId: ids.perm, managerEmployeeId }, compensation: { currency: 'INR', annualCtc: '500000' } });
      if (res.status !== 201) throw new Error(`hire ${given}: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.id as string;
    };
    ids.divya = await hire('Divya', 'divyaU', ids.blr, null);
    ids.arjun = await hire('Arjun', 'arjunU', ids.blr, ids.divya);
    ids.meena = await hire('Meena', 'meenaU', ids.maa, null);
    for (const [who, k] of roster.map(([w, kk]) => [w, kk] as const)) await login(who, k);
    // Objects: kit follows the person; van is per place (a location field); club is restricted; task is by owner.
    await define('kit', { scopeModel: 'follows_person', personField: 'who', titleField: 'item' }, KIT);
    await define('van', { scopeModel: 'entity', titleField: 'plate' }, { sections: [{ id: 's1', columns: 1, fields: [f('plate', { required: true, unique: true, indexed: true }), f('site', { type: 'location', required: true })] }], rules: [] });
    await define('club', { scopeModel: 'restricted', titleField: 'name' }, { sections: [{ id: 's1', columns: 1, fields: [f('name', { required: true })] }], rules: [] });
    await define('task', { scopeModel: 'owner', titleField: 'name' }, { sections: [{ id: 's1', columns: 1, fields: [f('name', { required: true })] }], rules: [] });
    // Roles with the generated keys (Roles & access offers them): company-wide HR, HR for Chennai, Special readers, a team lead.
    const grant = async (who: Who, keys: string[], scope: { scopeType: string; locationId?: string }) => {
      const role = await profile(`${who} role`, keys);
      await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users[who]!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', ...scope } }));
      return role;
    };
    const ALL = ['view', 'create', 'edit', 'delete'].flatMap((a) => ['kit', 'van', 'club', 'task'].map((o) => `obj.${o}.${a}`));
    ids.hrAllRole = await grant('hrAll', [...ALL, 'employee.personal.view', 'employee.profile.view'], { scopeType: 'tenant' });
    await grant('hrChennai', ['obj.van.view', 'obj.van.create', 'obj.van.edit'], { scopeType: 'location', locationId: ids.maa });
    await grant('special', ['obj.kit.view', 'obj.kit.create', 'obj.kit.special', 'employee.personal.view'], { scopeType: 'tenant' });
    await grant('divyaU', ['obj.kit.view'], { scopeType: 'all_reports' });
    await grant('clubber', ['obj.club.view', 'obj.club.create'], { scopeType: 'tenant' });
    await grant('noKey', ['obj.club.view'], { scopeType: 'tenant' }); // a key, but not a member of the club
    for (const who of ['hrAll', 'hrChennai', 'special', 'divyaU', 'clubber', 'noKey'] as Who[]) await login(who);
    // Records.
    // Special and statutory values are written only by holders of obj.kit.special (the floor applies to writing too).
    ids.kitArjun = (await add('special', 'kit', { who: ids.arjun, item: 'Helmet', serial: `S1-${run}`, note: NOTE, deposit: 1500, blood: BLOOD, pan: PAN })).body.id;
    ids.kitMeena = (await add('hrAll', 'kit', { who: ids.meena, item: 'Gloves', serial: `S2-${run}` })).body.id;
    ids.vanBlr = (await add('hrAll', 'van', { plate: `KA01-${run}`, site: ids.blr })).body.id;
    ids.vanMaa = (await add('hrChennai', 'van', { plate: `TN01-${run}`, site: ids.maa })).body.id;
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

  it('definitions: a draft is published as a frozen version; a Special field cannot be filtered; the keys are offered in Roles & access', async () => {
    const o = (await api('admin', 'get', '/objects/kit').expect(200)).body;
    expect(o).toMatchObject({ status: 'active', publishedVersion: 1, versions: [{ version: 1 }] });
    await expect(inA((tx) => tx.customObjectVersion.updateMany({ where: { objectId: o.id }, data: { publishedBy: null } }))).rejects.toThrow(/never changes/);
    await api('admin', 'post', '/objects').send({ key: 'bad', label: 'Bad', pluralLabel: 'Bads', scopeModel: 'entity' }).expect(201);
    const b = (await api('admin', 'get', '/objects/bad').expect(200)).body;
    await api('admin', 'put', '/objects/bad/draft').send({ label: 'Bad', pluralLabel: 'Bads', scopeModel: 'entity', definition: { sections: [{ id: 's', columns: 1, fields: [f('blood', { dataClass: 'special', indexed: true })] }], rules: [] }, version: b.version }).expect(200);
    expect((await api('admin', 'post', '/objects/bad/publish').expect(400)).body.message).toMatch(/below Confidential can be filtered/);
    const keys = (await api('admin', 'get', '/organizations/permission-profiles/assignable-permissions').expect(200)).body.map((k: { key: string }) => k.key);
    expect(keys).toEqual(expect.arrayContaining(['obj.kit.view', 'obj.kit.special', 'obj.van.create']));
    await api('hrAll', 'get', '/objects').expect(403); // definitions are the System admin's
  });

  it('another company: every route is a 404; a record of one object through another object\'s route is a 404', async () => {
    await api('adminB', 'get', '/objects/kit').expect(404);
    await api('adminB', 'get', '/objects/kit/records').expect(404);
    await api('adminB', 'get', `/objects/kit/records/${ids.kitArjun}`).expect(404);
    await api('adminB', 'put', `/objects/kit/records/${ids.kitArjun}`).send({ values: { item: 'x' }, version: 1 }).expect(404);
    await api('admin', 'get', `/objects/van/records/${ids.kitArjun}`).expect(404);
  });

  it('no key: 403; a key reaches only its scope (entity model: Chennai sees Chennai)', async () => {
    await api('noKey', 'get', '/objects/kit/records').expect(403);
    await add('noKey', 'van', { plate: `X-${run}`, site: ids.blr }, 403);
    const maa = await list('hrChennai', 'van');
    expect(maa.rows.map((r: { id: string }) => r.id)).toEqual([ids.vanMaa]);
    await api('hrChennai', 'get', `/objects/van/records/${ids.vanBlr}`).expect(404);
    await add('hrChennai', 'van', { plate: `KA02-${run}`, site: ids.blr }, 403); // outside the grant
    expect((await list('admin', 'van')).rows).toHaveLength(2); // a System admin, company-wide
  });

  it('follows the person: the person their own (read only, self-service off), a team lead their team, not others', async () => {
    const mine = await list('arjunU', 'kit');
    expect(mine.rows.map((r: { id: string }) => r.id)).toEqual([ids.kitArjun]);
    expect(mine.rows[0].canEdit).toBe(false);
    await add('arjunU', 'kit', { who: ids.arjun, item: 'Mask' }, 403); // self-service is off by default (3073)
    const team = await list('divyaU', 'kit');
    expect(team.rows.map((r: { id: string }) => r.id)).toEqual([ids.kitArjun]);
    await api('divyaU', 'get', `/objects/kit/records/${ids.kitMeena}`).expect(404);
  });

  it('restricted: only named members; owner: the owner and their managers', async () => {
    await api('admin', 'put', '/objects/club/members').send({ userIds: [users.clubber] }).expect(200);
    const id = (await add('clubber', 'club', { name: `Chess ${run}` })).body.id;
    expect((await list('clubber', 'club')).rows.map((r: { id: string }) => r.id)).toEqual([id]);
    expect((await list('noKey', 'club')).rows).toEqual([]); // the key without membership
    const t = (await add('hrAll', 'task', { name: `Audit ${run}` })).body.id;
    await api('hrAll', 'get', `/objects/task/records/${t}`).expect(200);
    expect((await list('arjunU', 'task').catch(() => ({ rows: [] }))).rows ?? []).toEqual([]);
  });

  it('each class to each audience: the person, a colleague with the key, HR with the personal key, a Special reader', async () => {
    const as = async (who: Who) => (await api(who, 'get', `/objects/kit/records/${ids.kitArjun}`).expect(200)).body.record.values;
    const self = await as('arjunU');
    expect(self).toMatchObject({ item: 'Helmet', note: NOTE, deposit: 1500, pan: PAN });
    expect(self.blood).toBe(`•••• ${run.slice(-4)}`); // Special: the person sees it masked
    const lead = await as('divyaU'); // the key, no personal key
    expect(lead).not.toHaveProperty('note');
    expect(lead.blood).toBe(`•••• ${run.slice(-4)}`);
    expect(lead).not.toHaveProperty('pan'); // Confidential (statutory) needs the personal key first (review 4)
    const hr = await as('hrAll');
    expect(hr.pan).toBe(`•••• ${PAN.slice(-4)}`); // statutory: Masked without obj.kit.special (the floor)
    expect(hr).toMatchObject({ note: NOTE, deposit: 1500 });
    expect(JSON.stringify(hr)).not.toContain(BLOOD);
    const sp = await as('special');
    expect(sp).toMatchObject({ blood: BLOOD, pan: PAN });
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'custom_record.protected_viewed', entityId: ids.kitArjun, actorUserId: users.special } }))).toBe(1);
    // Masks never carry more than the last four; the Special value is sealed at rest.
    const stored = await inA((tx) => tx.$queryRawUnsafe<{ p: string }[]>(`SELECT protected::text AS p FROM custom_records WHERE id = '${ids.kitArjun}'`));
    expect(stored[0].p).not.toContain(BLOOD);
  });

  it('field access caps object fields: closing hides at once; opening waits for a second person; the floor holds', async () => {
    await up('admin');
    const close = (await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:kit.deposit', audience: `role:${ids.hrAllRole}`, level: 'hidden', reach: 'own', reason: 'Deposits are finance only.' }).expect(201)).body;
    expect(close.status).toBe('applied');
    expect((await api('hrAll', 'get', `/objects/kit/records/${ids.kitArjun}`).expect(200)).body.record.values).not.toHaveProperty('deposit');
    const open = (await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:kit.deposit', audience: `role:${ids.hrAllRole}`, level: 'view', reach: 'company', reason: 'HR needs the deposit again.' }).expect(201)).body;
    expect(open.status).toBe('pending');
    expect((await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:kit.blood', audience: `role:${ids.hrAllRole}`, level: 'view', reach: 'company', reason: 'Not without the key.' }).expect(400)).body.message).toMatch(/Special data/);
    const v = (await api('admin', 'get', '/access/field-access').expect(200)).body;
    expect(v.fields.map((x: { key: string }) => x.key)).toEqual(expect.arrayContaining(['obj:kit.note', 'obj:kit.blood']));
  });

  it('no inference through filters or sorts: only filterable fields the viewer reads', async () => {
    await api('divyaU', 'get', `/objects/kit/records?filterField=note&filterValue=${NOTE}`).expect(403); // Personal, no personal key
    await api('hrAll', 'get', '/objects/kit/records?filterField=deposit&filterValue=1500').expect(400); // not filterable
    await api('hrAll', 'get', '/objects/kit/records?sort=blood').expect(400);
    const hit = await list('hrAll', 'kit', `?filterField=item&filterValue=Helmet`);
    expect(hit.rows.map((r: { id: string }) => r.id)).toEqual([ids.kitArjun]);
  });

  it('acting for someone never writes and never widens', async () => {
    await up('admin');
    const acting = (await api('admin', 'post', `/auth/impersonate/${users.special}`).expect(200)).body.accessToken as string;
    const r = (await api(acting, 'get', `/objects/kit/records/${ids.kitArjun}`).expect(200)).body.record.values;
    expect(JSON.stringify(r)).not.toContain(BLOOD); // the Special reader's key does not work while acting
    await api(acting, 'post', '/objects/kit/records').send({ values: { who: ids.meena, item: 'Boots' } }).expect(403);
  });

  it('unique values race to one 409; unknown keys and another company\'s person are refused', async () => {
    const serial = `RACE-${run}`;
    const [a, b] = await Promise.all([api('hrAll', 'post', '/objects/kit/records').send({ values: { who: ids.meena, item: 'A', serial } }), api('hrAll', 'post', '/objects/kit/records').send({ values: { who: ids.meena, item: 'B', serial } })]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect([a, b].find((x) => x.status === 409)!.body.message).toBe('This serial is already used. Use another.'); // names no record
    await add('hrAll', 'kit', { who: ids.meena, item: 'C', colour: 'red' }, 400);
    await add('hrAll', 'kit', { who: randomUUID(), item: 'D' }, 400);
  });

  it('RLS: another company cannot read or write these rows even with their ids', async () => {
    const asB = { organizationId: org.B.id, isSuperAdmin: false };
    expect(await tenantPrisma.forTenant(asB, (tx) => tx.$queryRawUnsafe<unknown[]>(`SELECT id FROM custom_records WHERE id = '${ids.kitArjun}'`))).toEqual([]);
    const objId = (await api('admin', 'get', '/objects/kit').expect(200)).body.id;
    await expect(tenantPrisma.forTenant(asB, (tx) => tx.$executeRawUnsafe(`INSERT INTO custom_records (organization_id, object_id, schema_version) VALUES ('${org.A.id}', '${objId}', 1)`))).rejects.toThrow();
    expect(await tenantPrisma.forTenant(asB, (tx) => tx.$executeRawUnsafe(`UPDATE custom_records SET title = 'x' WHERE id = '${ids.kitArjun}'`))).toBe(0);
  });

  it('delete is soft and needs the delete key; the record is then gone from lists', async () => {
    await api('divyaU', 'post', `/objects/kit/records/${ids.kitArjun}/delete`).expect(404);
    await api('hrAll', 'post', `/objects/kit/records/${ids.kitMeena}/delete`).expect(200);
    expect((await list('hrAll', 'kit')).rows.map((r: { id: string }) => r.id)).not.toContain(ids.kitMeena);
    expect(await inA((tx) => tx.auditLog.count({ where: { action: 'custom_record.deleted', entityId: ids.kitMeena } }))).toBe(1);
  });

  // ---------------------------------------------------------------- independent review of 776f056a5 (MUST 1, 2; SHOULD 3-7)

  it('review MUST 1: the owner model needs the action key to create, edit or delete; owning a record is not enough', async () => {
    await add('arjunU', 'task', { name: `Mine ${run}` }, 403); // no obj.task.create: was 201
    const objId = (await api('admin', 'get', '/objects/task').expect(200)).body.id;
    const [row] = await inA((tx) => tx.$queryRawUnsafe<{ id: string }[]>(`INSERT INTO custom_records (organization_id, object_id, schema_version, data, title, owner_user_id) VALUES ('${org.A.id}', '${objId}', 1, '{"name":"Owned"}', 'Owned', '${users.arjunU}') RETURNING id::text AS id`));
    await api('arjunU', 'get', `/objects/task/records/${row.id}`).expect(403); // no task key at all: the object stays closed
    await api('arjunU', 'put', `/objects/task/records/${row.id}`).send({ values: { name: 'Changed' }, version: 1 }).expect(404);
    await api('arjunU', 'post', `/objects/task/records/${row.id}/delete`).expect(404);
    expect((await inA((tx) => tx.$queryRawUnsafe<{ d: string }[]>(`SELECT data->>'name' AS d FROM custom_records WHERE id = '${row.id}' AND deleted_at IS NULL`)))[0].d).toBe('Owned');
  });

  it('review MUST 2: a draft pointing the title at a Special field never copies the value into the title column', async () => {
    const o = (await api('admin', 'get', '/objects/kit').expect(200)).body;
    await api('admin', 'put', '/objects/kit/draft').send({ label: o.label, pluralLabel: o.pluralLabel, scopeModel: 'follows_person', personField: 'who', titleField: 'blood', definition: KIT, version: o.version }).expect(200);
    const secret = `T-${BLOOD}`;
    const id = (await add('special', 'kit', { who: ids.arjun, item: 'Visor', blood: secret })).body.id;
    expect((await api('admin', 'get', '/objects/kit').expect(200)).body.titleField).toBe('item'); // locked once published (re-verification 1)
    const [stored] = await inA((tx) => tx.$queryRawUnsafe<{ t: string | null }[]>(`SELECT title AS t FROM custom_records WHERE id = '${id}'`));
    expect(stored.t).toBe('Visor'); // was the Special value in plain text
    expect(JSON.stringify((await list('hrAll', 'kit')).rows)).not.toContain(secret);
    const o2 = (await api('admin', 'get', '/objects/kit').expect(200)).body;
    await api('admin', 'put', '/objects/kit/draft').send({ label: o2.label, pluralLabel: o2.pluralLabel, scopeModel: 'follows_person', personField: 'who', titleField: 'item', definition: KIT, version: o2.version }).expect(200);
  });

  it('review 4: Confidential needs at least the Personal rule (a team lead with the view key sees neither)', async () => {
    const lead = (await api('divyaU', 'get', `/objects/kit/records/${ids.kitArjun}`).expect(200)).body.record.values;
    expect(lead).not.toHaveProperty('note');
    expect(lead).not.toHaveProperty('deposit'); // was 1500
  });

  it('review 7: an edit cannot move a record to a location outside the writer\'s scope', async () => {
    const r = (await api('hrChennai', 'get', `/objects/van/records/${ids.vanMaa}`).expect(200)).body.record;
    await api('hrChennai', 'put', `/objects/van/records/${ids.vanMaa}`).send({ values: { site: ids.blr }, version: r.version }).expect(403); // same entity, other location: was 200
    expect((await api('hrChennai', 'get', `/objects/van/records/${ids.vanMaa}`).expect(200)).body.record.values.site).toBe(ids.maa);
  });

  it('nice: a short Special value is stored and shown as a fixed mark, never its last four', async () => {
    const id = (await add('special', 'kit', { who: ids.arjun, item: 'Tag', blood: 'O+' })).body.id;
    expect((await api('arjunU', 'get', `/objects/kit/records/${id}`).expect(200)).body.record.values.blood).toBe('••••'); // was "•••• O+"
    const [p] = await inA((tx) => tx.$queryRawUnsafe<{ p: string }[]>(`SELECT protected::text AS p FROM custom_records WHERE id = '${id}'`));
    expect(p.p).toContain('"enc"'); expect(p.p).not.toContain('"O+"'); // ciphertext is base64 and may itself contain O+ (flaky before)
  });

  it('review 6: the whole-company export leaves out deleted records, protected values and slots, through the redaction', async () => {
    const { tables } = await app.get(AccountService).readTables({ organizationId: org.A.id, isSuperAdmin: false, userId: users.admin } as never);
    const rows = tables.custom_records as Record<string, unknown>[];
    expect(rows.map((r) => r.id)).toContain(ids.kitArjun);
    expect(rows.map((r) => r.id)).not.toContain(ids.kitMeena); // deleted above
    expect(tables).not.toHaveProperty('custom_record_uniques');
    const arjun = rows.find((r) => r.id === ids.kitArjun)!;
    expect(Object.keys(arjun)).not.toEqual(expect.arrayContaining(['protected']));
    expect(Object.keys(arjun).filter((k) => k.startsWith('idx_'))).toEqual([]);
    expect(arjun.data).toMatchObject({ item: 'Helmet', note: NOTE });
    expect(JSON.stringify(rows)).not.toContain(BLOOD);
    expect(JSON.stringify(rows)).not.toContain(PAN);
  });

  it('review 3: the title follows the title field\'s access; sorting by it needs that field', async () => {
    await up('admin');
    await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:kit.item', audience: `role:${ids.hrAllRole}`, level: 'hidden', reach: 'own', reason: 'Items are stores only.' }).expect(201);
    const rows = (await list('hrAll', 'kit')).rows as { id: string; title: string | null; values: Record<string, unknown> }[];
    const arjun = rows.find((r) => r.id === ids.kitArjun)!;
    expect(arjun.values).not.toHaveProperty('item');
    expect(arjun.title).toBeNull(); // was "Helmet"
    await api('hrAll', 'get', '/objects/kit/records?sort=title').expect(403);
  });

  // ---------------------------------------------------------------- re-verification of a671dc726

  it('re-verification 3: an edit keeps the record\'s place unless its person or a location field sets it', async () => {
    const role = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `task editor ${run}`, permissionsJson: JSON.stringify(['obj.task.view', 'obj.task.create', 'obj.task.edit']) } }))).id;
    await inA((tx) => tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.arjunU!, permissionProfileId: role, validFrom: new Date('2025-01-01T00:00:00Z'), status: 'active', reason: 'Test', scopeType: 'tenant' } }));
    token.arjunU = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `arjunU-${run}@co.test`, password: PASSWORD }).expect(200)).body.accessToken;
    const id = (await add('hrAll', 'task', { name: `Placed ${run}` })).body.id; // hrAll has no employee record: no place
    const r = (await api('arjunU', 'get', `/objects/task/records/${id}`).expect(200)).body.record;
    await api('arjunU', 'put', `/objects/task/records/${id}`).send({ values: { name: `Renamed ${run}` }, version: r.version }).expect(200);
    const [row] = await inA((tx) => tx.$queryRawUnsafe<{ le: string | null; loc: string | null }[]>(`SELECT legal_entity_id::text AS le, location_id::text AS loc FROM custom_records WHERE id = '${id}'`));
    expect(row).toEqual({ le: null, loc: null }); // was moved to Arjun's own entity and location
  });

  it('re-verification 2: the export still works after an object with records is retired; its records say so', async () => {
    await api('admin', 'post', '/objects/club/retire').expect(200);
    const { tables } = await app.get(AccountService).readTables({ organizationId: org.A.id, isSuperAdmin: false, userId: users.admin } as never); // threw 404
    const club = (tables.custom_records as Record<string, unknown>[]).filter((r) => r.object_key === 'club');
    expect(club.length).toBeGreaterThan(0);
    expect(club.every((r) => r.retired === true)).toBe(true);
  });
});
