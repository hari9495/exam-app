import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';

// Platform tools group 3 (Settings 1.8 Policies, rules & automations) against the real database (forced RLS, the app
// role): the company-wide rules API for System admins (org.settings.manage).
//  part 1  PLT-35 automations: every module's automations with 30 days of runs and failures, the record with its
//          run log, a dry run that changes nothing, pause and resume (versioned, audited); others 403, another
//          company 404.
//  part 2  PLT-34 lookup tables (dated rows, a new row ends the open one) and PLT-36 validation rules on a new
//          employee: Block refuses the hire unless HR gives a reason (audited), Warn returns the message; the records
//          that fail today are listed; others 403, another company 404.
//  part 3  PLT-37 why a hire is refused, from the rule trace; PLT-33 the impact of a lookup row before it is added (only
//          people the reader may see); PLT-44 lowering a value needs a notice 21 days ahead or a settlement reference.

jest.setTimeout(300_000);

describe('Platform tools group 3: rules admin', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'adminB' | 'scoped';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const inA = <T>(fn: (tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0]) => Promise<T>) => tenantPrisma.forTenant({ organizationId: org.A.id, isSuperAdmin: false }, fn);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    planId = (await prisma.plan.create({ data: { name: `rla-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `RLA Org ${k}`, slug: `rla-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    const passwordHash = await argon2.hash(PASSWORD);
    for (const who of ['admin', 'emp', 'adminB'] as Who[]) {
      const k = who === 'adminB' ? 'B' : 'A';
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@rla-${run}.test`, name: `${who} ${run}`, passwordHash, role: who === 'emp' ? 'panel' : 'org_admin' } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@rla-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    // A Service Desk automation (draft) with a week of runs: 3 done, 1 failed, 2 skipped.
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      const rule = await tx.rule.create({ data: { ...o, ownerModule: 'desk', recordType: 'desk.ticket', scopeId: randomUUID(), name: `Assign laptop tickets ${run}`, status: 'active', createdBy: users.admin } });
      ids.rule = rule.id;
      await tx.ruleVersion.create({ data: { ...o, ruleId: rule.id, version: 1, trigger: { type: 'created' }, condition: { id: 'g0', join: 'and', items: [] }, actions: [{ type: 'add_tag', tag: 'laptop' }], createdBy: users.admin } });
      const at = (h: number) => new Date(Date.now() - h * 3_600_000);
      for (const [outcome, h] of [['matched', 1], ['matched', 5], ['matched', 30], ['failed', 2], ['not_matched', 3], ['not_matched', 4]] as const) {
        await tx.automationRun.create({ data: { ...o, ruleId: rule.id, ruleVersion: 1, recordType: 'desk.ticket', recordId: randomUUID(), trigger: 'created', chainId: randomUUID(), outcome, at: at(h), ...(outcome === 'failed' ? { error: 'The team no longer exists.' } : {}) } });
      }
    });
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

  it('PLT-35: the list across modules with 30 days of runs and failures; a failure in 7 days shows Failing', async () => {
    const body = (await api('admin', 'get', '/rules/automations').expect(200)).body;
    const a = body.items.find((x: { id: string }) => x.id === ids.rule);
    expect(a).toMatchObject({ name: `Assign laptop tickets ${run}`, module: 'Service Desk', trigger: 'A ticket is raised', status: 'Failing', runs30: 3, failures: 1, owner: `admin ${run}`, version: 1 });
    expect(a.lastRun).toEqual(expect.any(String));
    expect(body.runsToday).toEqual(expect.any(Number));
  });

  it('PLT-35: the record (read-only condition, run log), a dry run that changes nothing, pause and resume', async () => {
    const d = (await api('admin', 'get', `/rules/automations/${ids.rule}`).expect(200)).body;
    expect(d).toMatchObject({ id: ids.rule, status: 'active', trigger: 'A ticket is raised', actions: ['add_tag'], owner: `admin ${run}` });
    expect(d.runs).toHaveLength(6);
    // A run on a ticket that is not there (or private) shows that it ran, never the record.
    expect(d.runs.every((r: { record: string | null }) => r.record === null)).toBe(true);
    expect(d.runs.find((r: { outcome: string }) => r.outcome === 'failed').error).toBe('The team no longer exists.');
    const before = await inA((tx) => tx.automationRun.count({ where: { ruleId: ids.rule } }));
    const dry = (await api('admin', 'post', `/rules/automations/${ids.rule}/dry-run`).expect(200)).body;
    expect(dry).toEqual({ checked: 0, matched: 0, records: [] });
    expect(await inA((tx) => tx.automationRun.count({ where: { ruleId: ids.rule } }))).toBe(before);
    expect((await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'paused', version: 1 }).expect(200)).body).toMatchObject({ status: 'paused', version: 2 });
    // A stale version is refused; resume with the new one.
    await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'active', version: 1 }).expect(409);
    await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'active', version: 2 }).expect(200);
    const audits = await inA((tx) => tx.auditLog.findMany({ where: { entityType: 'rule', entityId: ids.rule }, orderBy: { createdAt: 'asc' } }));
    expect(audits.map((x) => x.action)).toEqual(['rule.paused', 'rule.active']);
  });

  it('negative PLT-35: no settings key 403; another company and an unknown id 404; a bad status 400', async () => {
    await api('emp', 'get', '/rules/automations').expect(403);
    await api('emp', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'paused', version: 3 }).expect(403);
    expect((await api('adminB', 'get', '/rules/automations').expect(200)).body.items).toEqual([]);
    await api('adminB', 'get', `/rules/automations/${ids.rule}`).expect(404);
    await api('adminB', 'post', `/rules/automations/${ids.rule}/dry-run`).expect(404);
    await api('admin', 'get', `/rules/automations/${randomUUID()}`).expect(404);
    await api('admin', 'post', `/rules/automations/${ids.rule}/status`).send({ status: 'retired', version: 3 }).expect(400);
  });

  // ------------------------------------------------------------------------------------------ part 2

  describe('part 2: lookup tables and validation rules', () => {
    const Y = new Date().getUTCFullYear();
    const hire = (name: string, loc: string, extra: Record<string, unknown> = {}) =>
      api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before this year (test data)', givenName: name, familyName: run, joinedOn: `${Y - 1}-06-01`, assignment: { locationId: loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null }, ...extra });

    beforeAll(async () => {
      await inA(async (tx) => {
        const o = { organizationId: org.A.id };
        ids.entity = (await tx.legalEntity.create({ data: { ...o, name: `RLA Foods ${run}`, shortName: `RLA-${run}`, isDefault: true } })).id;
        ids.blr = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Bengaluru office', code: 'BLR', address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
        ids.maa = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Chennai office', code: 'MAA', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
        const deptId = randomUUID();
        ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Quality', code: 'QA', path: `/${deptId}/` } })).id;
        ids.desig = (await tx.designation.create({ data: { ...o, name: 'Analyst', code: 'AN' } })).id;
        ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      });
    });

    it('PLT-34: a table, dated rows (a later row ends the open one), its history; bad input refused', async () => {
      ids.table = (await api('admin', 'post', '/rules/lookup-tables').send({ name: 'Per diem by location', keyField: 'location', valueLabel: 'Per diem', valueType: 'number' }).expect(201)).body.id;
      await api('admin', 'post', '/rules/lookup-tables').send({ name: 'Per diem by location', keyField: 'location', valueLabel: 'Per diem', valueType: 'number' }).expect(409);
      await api('admin', 'post', '/rules/lookup-tables').send({ name: 'Bank by PAN', keyField: 'pan', valueLabel: 'Bank', valueType: 'text' }).expect(400);
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '2000', validFrom: `${Y - 2}-01-01` }).expect(201);
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '2400', validFrom: `${Y + 1}-01-01` }).expect(201);
      // Negative: not a number, a key of no location here, a date not after the last row.
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.maa, value: 'lots', validFrom: `${Y - 2}-01-01` }).expect(400);
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: randomUUID(), value: '100', validFrom: `${Y - 2}-01-01` }).expect(400);
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '2100', validFrom: `${Y - 2}-01-01` }).expect(409);
      const t = (await api('admin', 'get', `/rules/lookup-tables/${ids.table}`).expect(200)).body;
      expect(t.keys.map((k: { label: string }) => k.label)).toEqual(['Bengaluru office', 'Chennai office']);
      expect(t.rows).toEqual([
        expect.objectContaining({ key: 'Bengaluru office', value: '2400', validFrom: `${Y + 1}-01-01`, validTo: null }),
        expect.objectContaining({ key: 'Bengaluru office', value: '2000', validFrom: `${Y - 2}-01-01`, validTo: `${Y}-12-31` }),
      ]);
      expect(t.history.map((h: { action: string }) => h.action).sort()).toEqual(['lookup.row.added', 'lookup.row.added', 'lookup.table.created']);
      const list = (await api('admin', 'get', '/rules/lookup-tables').expect(200)).body;
      expect(list.tables).toEqual([expect.objectContaining({ id: ids.table, rows: 2, usedBy: [], owner: `admin ${run}` })]);
    });

    it('PLT-36: a draft rule reads the table; on, it blocks a hire unless HR gives a reason (audited); Warn returns the message', async () => {
      const lk = `lk_${ids.table.replace(/-/g, '')}`;
      const rule = { name: 'Per diem set for the location', condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: lk, operator: 'empty', value: null }] }, message: 'Ask Finance to add a per diem row for this location first.', mode: 'block' };
      // Negative: a field outside the allow-list (no statutory or personal fields) is refused.
      await api('admin', 'post', '/rules/validation').send({ ...rule, condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'pan', operator: 'empty', value: null }] } }).expect(400);
      const made = (await api('admin', 'post', '/rules/validation').send(rule).expect(201)).body;
      ids.vrule = made.id;
      // A draft checks nothing: a Chennai hire goes through.
      await hire('Draft', ids.maa).expect(201);
      expect((await api('admin', 'post', `/rules/validation/${ids.vrule}/status`).send({ status: 'active', version: made.version }).expect(200)).body).toMatchObject({ status: 'active' });
      const blocked = (await hire('Blocked', ids.maa).expect(400)).body;
      expect(blocked).toMatchObject({ code: 'VALIDATION_RULE', message: rule.message });
      await hire('Short', ids.maa, { validationOverride: 'too short' }).expect(400);
      // Bengaluru has a row in force on the joining date.
      await hire('Bengaluru', ids.blr).expect(201);
      const anyway = (await hire('Anyway', ids.maa, { validationOverride: 'Finance adds the Chennai row this week' }).expect(201)).body;
      const audits = await inA((tx) => tx.auditLog.findMany({ where: { action: 'employee.validation_overridden', entityId: anyway.id } }));
      expect(audits).toHaveLength(1);
      expect(JSON.parse(String(audits[0].metadataJson))).toMatchObject({ reason: 'Finance adds the Chennai row this week', rules: [{ id: ids.vrule, name: rule.name }] });
      // The records that fail today are listed (never blocked): the two Chennai hires.
      const one = (await api('admin', 'get', `/rules/validation/${ids.vrule}`).expect(200)).body;
      expect(one.invalidExisting).toBe(2);
      expect(one.invalid.map((x: { name: string }) => x.name).sort()).toEqual([`Anyway ${run}`, `Draft ${run}`]);
      expect((await api('admin', 'get', '/rules/lookup-tables').expect(200)).body.tables[0].usedBy).toEqual([rule.name]);
      // Warn: the hire goes through with the message.
      await api('admin', 'put', `/rules/validation/${ids.vrule}`).send({ ...rule, mode: 'warn', version: made.version }).expect(409);
      await api('admin', 'put', `/rules/validation/${ids.vrule}`).send({ ...rule, mode: 'warn', version: made.version + 1 }).expect(200);
      const warned = (await hire('Warned', ids.maa).expect(201)).body;
      expect(warned.warnings).toEqual([{ rule: rule.name, message: rule.message }]);
      const list = (await api('admin', 'get', '/rules/validation').expect(200)).body;
      expect(list.rules).toEqual([expect.objectContaining({ id: ids.vrule, mode: 'warn', status: 'active', invalidExisting: 3 })]);
      expect(list.fields.map((f: { key: string }) => f.key)).toContain(lk);
      const ruleAudits = await inA((tx) => tx.auditLog.findMany({ where: { entityType: 'rule', entityId: ids.vrule }, orderBy: { createdAt: 'asc' } }));
      expect(ruleAudits.map((x) => x.action)).toEqual(['validation.rule.created', 'validation.rule.on', 'validation.rule.changed']);
      // Automations never list validation rules.
      expect((await api('admin', 'get', '/rules/automations').expect(200)).body.items.some((x: { id: string }) => x.id === ids.vrule)).toBe(false);
    });

    it('negative PLT-34/36: no settings key 403; another company sees none and gets 404', async () => {
      await api('emp', 'get', '/rules/lookup-tables').expect(403);
      await api('emp', 'post', '/rules/validation').send({ name: 'x', condition: {}, message: 'x', mode: 'block' }).expect(403);
      await api('emp', 'post', `/rules/validation/${ids.vrule}/status`).send({ status: 'paused', version: 3 }).expect(403);
      expect((await api('adminB', 'get', '/rules/lookup-tables').expect(200)).body.tables).toEqual([]);
      expect((await api('adminB', 'get', '/rules/validation').expect(200)).body.rules).toEqual([]);
      await api('adminB', 'get', `/rules/lookup-tables/${ids.table}`).expect(404);
      await api('adminB', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '1', validFrom: `${Y + 2}-01-01` }).expect(404);
      await api('adminB', 'get', `/rules/validation/${ids.vrule}`).expect(404);
      await api('adminB', 'post', `/rules/validation/${ids.vrule}/status`).send({ status: 'paused', version: 3 }).expect(404);
    });

    // ---------------------------------------------------------------------------------------- part 3

    it('PLT-37: a refused hire says why, step by step from the rule trace; a run log entry carries its steps', async () => {
      const lk = `lk_${ids.table.replace(/-/g, '')}`;
      const r = (await api('admin', 'post', '/rules/validation').send({ name: 'Chennai joiners need a per diem', condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'location', operator: 'is', value: ids.maa }, { id: 'c2', field: lk, operator: 'empty', value: null }] }, message: 'Add the Chennai per diem first.', mode: 'block' }).expect(201)).body;
      await api('admin', 'post', `/rules/validation/${r.id}/status`).send({ status: 'active', version: r.version }).expect(200);
      const refused = (await hire('Why', ids.maa).expect(400)).body;
      expect(refused.why).toEqual([
        expect.objectContaining({
          ruleName: 'Chennai joiners need a per diem',
          ruleVersion: 'v1',
          steps: [
            { kind: 'rule', text: 'Location is Chennai office: yes (here: Chennai office).' },
            { kind: 'lookup', text: expect.stringMatching(/^Per diem by location \(by location\) is empty: yes \(here: none\)\.$/) },
            { kind: 'rule', text: 'Its conditions hold, so the rule stops the save.' },
          ],
        }),
      ]);
      const after = (await api('admin', 'get', `/rules/validation/${r.id}`).expect(200)).body;
      await api('admin', 'post', `/rules/validation/${r.id}/status`).send({ status: 'paused', version: after.version }).expect(200);
      const d = (await api('admin', 'get', `/rules/automations/${ids.rule}`).expect(200)).body;
      // Fixture runs have no trace and no record that can be opened: steps are empty, never values.
      expect(d.runs.every((x: { steps: unknown[]; version: number }) => Array.isArray(x.steps) && x.version === 1)).toBe(true);
    });

    it('PLT-33/44: the impact of a row before it is added; lowering a value needs a notice 21 days ahead or a settlement', async () => {
      const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
      const today = at(0);
      // Bengaluru: 2400 from next year; the Bengaluru hire holds it.
      const up = (await api('admin', 'post', `/rules/lookup-tables/${ids.table}/impact`).send({ keyId: ids.blr, value: '2600', validFrom: `${Y + 2}-01-01` }).expect(200)).body;
      expect(up).toMatchObject({ valueLabel: 'Per diem', inScope: 1, rows: [expect.objectContaining({ name: `Bengaluru ${run}`, oldValue: '2400', newValue: '2600' })], notice: { required: false, periodDays: 21 } });
      const down = (await api('admin', 'post', `/rules/lookup-tables/${ids.table}/impact`).send({ keyId: ids.blr, value: '1500', validFrom: `${Y + 2}-01-01` }).expect(200)).body;
      expect(down.notice).toMatchObject({ required: true, workersAffected: 1 });
      // Nothing was added by the previews.
      expect((await api('admin', 'get', `/rules/lookup-tables/${ids.table}`).expect(200)).body.rows).toHaveLength(2);
      expect((await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '1500', validFrom: `${Y + 2}-01-01` }).expect(400)).body.code).toBe('NOTICE_REQUIRED');
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '1500', validFrom: `${Y + 2}-01-01`, noticeIssuedOn: at(3) }).expect(400);
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.blr, value: '1500', validFrom: `${Y + 2}-01-01`, noticeIssuedOn: today }).expect(201);
      // Chennai: a lower value in 5 days is too early for a notice issued today; a settlement reference allows it.
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.maa, value: '1800', validFrom: `${Y - 3}-01-01` }).expect(201);
      const early = (await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.maa, value: '1700', validFrom: at(5), noticeIssuedOn: today }).expect(400)).body;
      expect(early).toMatchObject({ code: 'NOTICE_REQUIRED', earliest: expect.any(String) });
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.maa, value: '1700', validFrom: at(5), noticeRef: 'no' }).expect(400);
      await api('admin', 'post', `/rules/lookup-tables/${ids.table}/rows`).send({ keyId: ids.maa, value: '1700', validFrom: at(5), noticeRef: 'Settlement RLA/2026/1' }).expect(201);
      const rows = await inA((tx) => tx.lookupRow.findMany({ where: { tableId: ids.table, value: { in: ['1500', '1700'] } }, orderBy: { value: 'asc' } }));
      expect(rows.map((x) => [x.value, x.noticeIssuedOn ? x.noticeIssuedOn.toISOString().slice(0, 10) : null, x.noticeRef])).toEqual([
        ['1500', today, null],
        ['1700', null, 'Settlement RLA/2026/1'],
      ]);
      // Negative: no settings key 403; another company 404.
      await api('emp', 'post', `/rules/lookup-tables/${ids.table}/impact`).send({ keyId: ids.blr, value: '1', validFrom: `${Y + 3}-01-01` }).expect(403);
      await api('adminB', 'post', `/rules/lookup-tables/${ids.table}/impact`).send({ keyId: ids.blr, value: '1', validFrom: `${Y + 3}-01-01` }).expect(404);
    });

    it('security: an admin whose employee scope is one location sees only those people, by name and by count', async () => {
      // A System admin (settings key company-wide) who may see employee records only at the Bengaluru office.
      await inA(async (tx) => {
        const o = { organizationId: org.A.id };
        const base = await tx.permissionProfile.create({ data: { ...o, name: `rla-settings-${run}`, permissionsJson: JSON.stringify(['org.settings.manage']) } });
        const view = await tx.permissionProfile.create({ data: { ...o, name: `rla-blr-view-${run}`, permissionsJson: JSON.stringify(['employee.profile.view']) } });
        users.scoped = (await tx.user.create({ data: { ...o, email: `scoped@rla-${run}.test`, name: `scoped ${run}`, passwordHash: await argon2.hash(PASSWORD), role: 'panel', permissionProfileId: base.id } })).id;
        await tx.roleGrant.create({ data: { ...o, userId: users.scoped, permissionProfileId: view.id, scopeType: 'location', locationId: ids.blr, validFrom: new Date('2020-01-01T00:00:00Z'), status: 'active', reason: 'Bengaluru HR', grantedBy: users.admin } });
      });
      token.scoped = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org.A.slug, email: `scoped@rla-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
      const chennai = ['Draft', 'Anyway', 'Warned'].map((n) => `${n} ${run}`);
      const never = (body: unknown) => chennai.forEach((n) => expect(JSON.stringify(body)).not.toContain(n));

      // Impact preview: Chennai holders are counted and named for the full admin, never for the scoped one.
      const row = (keyId: string) => ({ keyId, value: '9999', validFrom: `${Y + 5}-01-01` });
      expect((await api('admin', 'post', `/rules/lookup-tables/${ids.table}/impact`).send(row(ids.maa)).expect(200)).body.inScope).toBe(3);
      const outside = (await api('scoped', 'post', `/rules/lookup-tables/${ids.table}/impact`).send(row(ids.maa)).expect(200)).body;
      expect(outside).toMatchObject({ inScope: 0, rows: [], notice: { workersAffected: 0 } });
      never(outside);
      const inside = (await api('scoped', 'post', `/rules/lookup-tables/${ids.table}/impact`).send(row(ids.blr)).expect(200)).body;
      expect(inside.rows.map((r: { name: string }) => r.name)).toEqual([`Bengaluru ${run}`]);

      // "Existing records that fail": a rule everyone fails (all joined last year), counted and listed within scope.
      const all = (await api('admin', 'post', '/rules/validation').send({ name: 'Joined after 2000', condition: { id: 'g0', join: 'and', items: [{ id: 'c1', field: 'joined_on', operator: 'gt', value: '2000-01-01' }] }, message: 'Everyone fails this one.', mode: 'warn' }).expect(201)).body;
      const full = (await api('admin', 'get', `/rules/validation/${all.id}`).expect(200)).body;
      expect(full.invalidExisting).toBe(4);
      const mine = (await api('scoped', 'get', `/rules/validation/${all.id}`).expect(200)).body;
      expect(mine.invalidExisting).toBe(1);
      expect(mine.invalid.map((x: { name: string }) => x.name)).toEqual([`Bengaluru ${run}`]);
      never(mine);
      const list = (await api('scoped', 'get', '/rules/validation').expect(200)).body;
      expect(list.rules.find((x: { id: string }) => x.id === all.id).invalidExisting).toBe(1);
      never(list);

      // Why: a run on a record nobody can open (gone or private) shows its steps without the values it saw.
      await inA((tx) => tx.automationRun.create({ data: { organizationId: org.A.id, ruleId: ids.rule, ruleVersion: 1, recordType: 'desk.ticket', recordId: randomUUID(), trigger: 'created', chainId: randomUUID(), outcome: 'matched', trace: [{ id: 'c1', field: 'subject', label: 'Subject', operator: 'contains', expected: 'laptop', actual: 'Salary of Divya Raman', pass: true }] } }));
      for (const who of ['admin', 'scoped'] as const) {
        const d = (await api(who, 'get', `/rules/automations/${ids.rule}`).expect(200)).body;
        const run1 = d.runs.find((x: { steps: { text: string }[] }) => x.steps.length);
        expect(run1.record).toBeNull();
        expect(run1.steps).toEqual([{ kind: 'rule', text: 'Subject contains laptop: yes.' }]);
        expect(JSON.stringify(d)).not.toContain('Divya');
      }
      // Negative: the employee holds neither key.
      await api('emp', 'post', `/rules/lookup-tables/${ids.table}/impact`).send(row(ids.blr)).expect(403);
    });
  });
});
