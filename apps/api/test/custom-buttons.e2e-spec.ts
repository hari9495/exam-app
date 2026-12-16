import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { WorkflowRunner } from '../src/workflows/runner.service';
import { markSteppedUp } from './fixtures/step-up';

// Answer 3332 (1): custom buttons, against the real database (forced RLS, the app role). A System Admin puts a button
// on person records that starts a published workflow with the manual trigger. Off by default; shown only to the
// button's roles on a record they can open; a press runs as the presser (a webhook step needs their integrations key)
// and sends only plain work fields, never pay, bank or ID numbers; every press is audited with the run id.

jest.setTimeout(300_000);

describe('Custom buttons (answer 3332)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  let runner: WorkflowRunner;
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const run = randomUUID().slice(0, 8);
  const SUPER: TenantContext = { organizationId: null, isSuperAdmin: true };
  const server = () => app.getHttpServer();
  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  type Who = 'admin' | 'emp' | 'nobutton' | 'stranger' | 'adminB';
  const token: Partial<Record<Who, string>> = {};
  const users: Partial<Record<Who, string>> = {};
  const ids: Record<string, string> = {};
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  type TxOf = Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0];
  const inA = <T>(fn: (tx: TxOf) => Promise<T>, o = org.A.id) => tenantPrisma.forTenant({ organizationId: o, isSuperAdmin: false }, fn);
  const sys = <T>(fn: (tx: TxOf) => Promise<T>) => tenantPrisma.forTenant(SUPER, fn);
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const setting = (value: string) =>
    inA(async (tx) => {
      await tx.setting.deleteMany({ where: { organizationId: org.A.id, key: 'workflow.custom_buttons' } });
      await tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'workflow.custom_buttons', value } });
    });
  const workflow = async (name: string, definition: unknown) => {
    const id = (await api('admin', 'post', '/workflows').send({ name, recordType: 'person' }).expect(201)).body.id as string;
    const saved = (await api('admin', 'put', `/workflows/${id}`).send({ name, definition, version: 1 }).expect(200)).body;
    expect(saved.problems).toEqual([]);
    await api('admin', 'post', `/workflows/${id}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'post', `/workflows/${id}/status`).send({ status: 'active', version: 3 }).expect(200);
    return id;
  };
  const shown = (who: Who) => api(who, 'get', `/custom-buttons/for-record?recordType=person&recordId=${ids.person}`).expect(200).then((r) => (r.body.buttons as { label: string }[]).map((b) => b.label));
  const press = (who: Who, button = ids.button, recordId = ids.person) => api(who, 'post', `/custom-buttons/${button}/press`).send({ recordId });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn(async () => ({ success: true })) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);
    runner = moduleRef.get(WorkflowRunner);
    planId = (await prisma.plan.create({ data: { name: `cb-plan-${run}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const o = await prisma.organization.create({ data: { name: `CB Org ${k}`, slug: `cb-${k.toLowerCase()}-${run}`, planId } });
      org[k] = { id: o.id, slug: o.slug };
    }
    // The button's role (a person may press it) and a role without it; the integrations key is added later.
    ids.pressRole = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `Presses ${run}`, permissionsJson: JSON.stringify(['employee.profile.view.self']) } }))).id;
    ids.otherRole = (await inA((tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name: `Other ${run}`, permissionsJson: JSON.stringify([]) } }))).id;
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['admin', 'A', 'org_admin', null],
      ['emp', 'A', 'panel', ids.pressRole],
      ['nobutton', 'A', 'panel', ids.otherRole],
      ['stranger', 'A', 'panel', ids.pressRole],
      ['adminB', 'B', 'org_admin', null],
    ];
    for (const [who, k, role, permissionProfileId] of roster) {
      users[who] = (await tenantPrisma.forTenant({ organizationId: org[k].id, isSuperAdmin: false }, (tx) => tx.user.create({ data: { organizationId: org[k].id, email: `${who}@cb-${run}.test`, name: `${who} ${run}`, passwordHash, role, permissionProfileId } }))).id;
      token[who] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: `${who}@cb-${run}.test`, password: PASSWORD }).expect(200)).body.accessToken;
    }
    await inA(async (tx) => {
      const o = { organizationId: org.A.id };
      ids.entity = (await tx.legalEntity.create({ data: { ...o, name: 'CB Foods', shortName: `CB-${run}`, isDefault: true } })).id;
      ids.loc = (await tx.location.create({ data: { ...o, legalEntityId: ids.entity, name: 'Hosur plant', code: 'HSR', address: {}, country: 'IN', state: 'IN-TN', timezone: 'Asia/Kolkata' } })).id;
      const deptId = randomUUID();
      ids.dept = (await tx.department.create({ data: { ...o, id: deptId, name: 'Plant', code: 'PL', path: `/${deptId}/` } })).id;
      ids.desig = (await tx.designation.create({ data: { ...o, name: 'Operator', code: 'OP' } })).id;
      ids.perm = (await tx.employmentType.create({ data: { ...o, name: 'Permanent', code: 'PERM', category: 'permanent' } })).id;
      ids.hook = (await tx.automationWebhook.create({ data: { ...o, name: 'Payroll partner', url: 'https://hooks.example.com/in', secretEncrypted: 'not-used-here' } })).id;
    });
    ids.person = (
      await api('admin', 'post', '/people/employees').send({ legalEntityId: ids.entity, status: 'confirmed', reason: 'Joined', givenName: 'Meenakshi', familyName: `Sundaram${run}`, joinedOn: today, userId: users.emp, workEmail: `emp@cb-${run}.test`, assignment: { locationId: ids.loc, departmentId: ids.dept, designationId: ids.desig, employmentTypeId: ids.perm, managerEmployeeId: null } }).expect(201)
    ).body.id;
    ids.manual = await workflow('Send to the payroll partner', { trigger: { type: 'manual' }, start: 'hook', steps: [{ id: 'hook', kind: 'action', title: 'Send the person', action: { type: 'webhook', webhookId: ids.hook }, next: null }] });
  }, 300_000);

  afterAll(async () => {
    await sys(async (tx) => {
      const all = Object.values(users) as string[];
      await tx.refreshToken.deleteMany({ where: { userId: { in: all } } });
      await tx.session.deleteMany({ where: { userId: { in: all } } });
      await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
    }).catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  it('the studio offers the manual trigger; a button only starts a switched-on manual workflow, set up by a System Admin', async () => {
    const schema = (await api('admin', 'get', `/workflows/${ids.manual}`).expect(200)).body.schema;
    expect(schema.triggers).toEqual([{ value: 'manual', label: 'A person presses a custom button on the record', time: false }]);
    const body = { label: 'Send to payroll', workflowId: ids.manual, profileIds: [ids.pressRole], confirmText: 'Send this person to the payroll partner?' };
    await api('emp', 'post', '/custom-buttons').send(body).expect(403);
    await api('adminB', 'post', '/custom-buttons').send(body).expect(400); // another company's workflow is not in the list
    await api('admin', 'post', '/custom-buttons').send({ ...body, profileIds: [] }).expect(400);
    await api('admin', 'post', '/custom-buttons').send({ ...body, profileIds: [randomUUID()] }).expect(400);
    await api('admin', 'post', '/custom-buttons').send({ ...body, label: 'x'.repeat(41) }).expect(400);
    ids.button = (await api('admin', 'post', '/custom-buttons').send(body).expect(201)).body.id;
    const list = (await api('admin', 'get', '/custom-buttons').expect(200)).body;
    expect(list).toMatchObject({ on: false, buttons: [{ label: 'Send to payroll', workflow: 'Send to the payroll partner', recordType: 'Person' }] });
    expect(list.workflows.map((w: { id: string }) => w.id)).toEqual([ids.manual]);
    await api('emp', 'get', '/custom-buttons').expect(403);
    expect((await api('adminB', 'get', '/custom-buttons').expect(200)).body.buttons).toEqual([]);
    const audit = await inA((tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'custom_button.created', entityId: ids.button } }));
    expect(audit?.actorUserId).toBe(users.admin);
  });

  it('off by default: no button shows and a press is refused', async () => {
    expect(await shown('emp')).toEqual([]);
    await press('emp').expect(404);
  });

  it('switched on: only the button roles see it, only on a record they can open; another company never', async () => {
    await setting('on');
    expect(await shown('emp')).toEqual(['Send to payroll']);
    expect(await shown('nobutton')).toEqual([]);
    await press('nobutton').expect(404);
    // The button's role, but not their record to open (not the person, not HR).
    expect(await shown('stranger')).toEqual([]);
    expect((await press('stranger').expect(404)).body.message).toBe('No such record.');
    await press('adminB').expect(404);
    await press('emp', ids.button, randomUUID()).expect(404);
    expect(await inA((tx) => tx.workflowRun.count({ where: { workflowId: ids.manual } }))).toBe(0);
  });

  it('the run never does more than the presser could: a webhook step needs their integrations key', async () => {
    expect((await press('emp').expect(403)).body.message).toMatch(/integrations permission/);
    expect(await inA((tx) => tx.workflowRun.count({ where: { workflowId: ids.manual } }))).toBe(0);
  });

  it('a press starts the run as the presser, audited with the run id; the webhook gets plain work fields only, never pay', async () => {
    await inA((tx) => tx.permissionProfile.update({ where: { id: ids.pressRole }, data: { permissionsJson: JSON.stringify(['employee.profile.view.self', 'desk.integration.manage']) } }));
    const { runId } = (await press('emp').expect(200)).body as { runId: string };
    const r = await inA((tx) => tx.workflowRun.findFirstOrThrow({ where: { id: runId } }));
    expect(r).toMatchObject({ trigger: 'manual', recordType: 'person', recordId: ids.person, startedByUserId: users.emp });
    // The presser has no salary field access, and the payload is the four plain work fields: no salary, bank or ID.
    const fields = (r.context as { fields: Record<string, unknown> }).fields;
    expect(Object.keys(fields).sort()).toEqual(['employee_code', 'joined_on', 'name', 'work_email']);
    expect(fields).toMatchObject({ name: `Meenakshi Sundaram${run}`, work_email: `emp@cb-${run}.test`, joined_on: today });
    expect(JSON.stringify(fields)).not.toMatch(/salary|ctc|bank|pan|aadhaar|uan/i);
    const audit = await inA((tx) => tx.auditLog.findFirst({ where: { organizationId: org.A.id, action: 'custom_button.pressed', entityId: ids.button } }));
    expect(audit?.actorUserId).toBe(users.emp);
    expect(JSON.parse(audit?.metadataJson ?? '{}')).toMatchObject({ runId, recordId: ids.person, workflowId: ids.manual });
    // The webhook step is queued with the engine's signed delivery (no error), and the run finishes.
    for (let i = 0; i < 20; i++) {
      await runner.dispatch();
      for (const m of await sys((tx) => tx.workflowMove.findMany({ where: { runId, status: { in: ['pending', 'claimed'] } } }))) await runner.runMove(org.A.id, m.id);
      if ((await sys((tx) => tx.workflowRun.findFirstOrThrow({ where: { id: runId } }))).status === 'done') break;
      await new Promise((res) => setTimeout(res, 300));
    }
    expect((await sys((tx) => tx.workflowRun.findFirstOrThrow({ where: { id: runId } }))).status).toBe('done');
    const step = await sys((tx) => tx.workflowRunStep.findFirstOrThrow({ where: { runId, stepId: 'hook' } }));
    expect(step.status).toBe('done');
    // A second press while it runs is fine once done; a switched-off button shows nowhere.
    await api('admin', 'put', `/custom-buttons/${ids.button}`).send({ label: 'Send to payroll', workflowId: ids.manual, profileIds: [ids.pressRole], version: 1, active: false }).expect(200);
    expect(await shown('emp')).toEqual([]);
    await press('emp').expect(404);
    await api('admin', 'put', `/custom-buttons/${ids.button}`).send({ label: 'Send to payroll', workflowId: ids.manual, profileIds: [ids.pressRole], version: 1, active: true }).expect(409);
  });

  it('a custom object record: the press sends the record fields the presser reads; a field hidden from them is left out', async () => {
    // An object the presser's role owns records in (owner scope); Confidential and file fields are never sent.
    const fields = [{ key: 'name', type: 'text', label: 'Name', required: true }, { key: 'cost', type: 'number', label: 'Cost' }, { key: 'route', type: 'text', label: 'Route', dataClass: 'public' }, { key: 'secret', type: 'text', label: 'Secret', dataClass: 'confidential' }];
    const settings = { scopeModel: 'owner', titleField: 'name' };
    await api('admin', 'post', '/objects').send({ key: 'parcel', label: 'Parcel', pluralLabel: 'Parcels', ...settings }).expect(201);
    const o = (await api('admin', 'get', '/objects/parcel').expect(200)).body;
    await api('admin', 'put', '/objects/parcel/draft').send({ label: 'Parcel', pluralLabel: 'Parcels', ...settings, definition: { sections: [{ id: 's1', columns: 1, fields }], rules: [] }, version: o.version }).expect(200);
    await api('admin', 'post', '/objects/parcel/publish').expect(200);
    await inA((tx) => tx.permissionProfile.update({ where: { id: ids.pressRole }, data: { permissionsJson: JSON.stringify(['employee.profile.view.self', 'desk.integration.manage', 'obj.parcel.view', 'obj.parcel.create']) } }));
    const recordId = (await api('emp', 'post', '/objects/parcel/records').send({ values: { name: 'Box 7', cost: 450, route: 'Hosur to Chennai', secret: 'gate code 1234' } }).expect(201)).body.id as string;
    const wfId = (await api('admin', 'post', '/workflows').send({ name: 'Send the parcel', recordType: 'object_record', scopeId: o.id }).expect(201)).body.id as string;
    const saved = (await api('admin', 'put', `/workflows/${wfId}`).send({ name: 'Send the parcel', definition: { trigger: { type: 'manual' }, start: 'hook', steps: [{ id: 'hook', kind: 'action', title: 'Send the parcel', action: { type: 'webhook', webhookId: ids.hook }, next: null }] }, version: 1 }).expect(200)).body;
    expect(saved.problems).toEqual([]);
    await api('admin', 'post', `/workflows/${wfId}/publish`).send({ version: 2 }).expect(200);
    await api('admin', 'post', `/workflows/${wfId}/status`).send({ status: 'active', version: 3 }).expect(200);
    const buttonId = (await api('admin', 'post', '/custom-buttons').send({ label: 'Send parcel', workflowId: wfId, profileIds: [ids.pressRole] }).expect(201)).body.id as string;
    const runFields = async () => {
      const { runId } = (await press('emp', buttonId, recordId).expect(200)).body as { runId: string };
      const r = await inA((tx) => tx.workflowRun.findFirstOrThrow({ where: { id: runId } }));
      expect(r).toMatchObject({ trigger: 'manual', recordType: 'object_record', recordId, startedByUserId: users.emp });
      // Run it to the end (one run per record at a time), as the person test does.
      for (let i = 0; i < 20; i++) {
        await runner.dispatch();
        for (const m of await sys((tx) => tx.workflowMove.findMany({ where: { runId, status: { in: ['pending', 'claimed'] } } }))) await runner.runMove(org.A.id, m.id);
        if ((await sys((tx) => tx.workflowRun.findFirstOrThrow({ where: { id: runId } }))).status === 'done') break;
        await new Promise((res) => setTimeout(res, 300));
      }
      expect((await sys((tx) => tx.workflowRun.findFirstOrThrow({ where: { id: runId } }))).status).toBe('done');
      return (r.context as { fields: Record<string, unknown> }).fields;
    };
    // Positive: the plain fields the presser reads; never the Confidential one.
    expect(await runFields()).toEqual({ name: 'Box 7', cost: 450, route: 'Hosur to Chennai' });
    // Negative: the company closes "cost" for the presser's role; the next press leaves it out.
    await markSteppedUp(tenantPrisma, token.admin!); // a field access change needs a recent second factor
    expect((await api('admin', 'post', '/access/field-access/changes').send({ field: 'obj:parcel.cost', audience: `role:${ids.pressRole}`, level: 'hidden', reach: 'own', reason: 'Costs are finance only.' }).expect(201)).body.status).toBe('applied');
    expect((await api('emp', 'get', `/objects/parcel/records/${recordId}`).expect(200)).body.record.values).not.toHaveProperty('cost');
    const after = await runFields();
    expect(after).toEqual({ name: 'Box 7', route: 'Hosur to Chennai' });
    expect(JSON.stringify(after)).not.toMatch(/450|gate code/);
    // Another company never: the same button and record ids are nothing there.
    await press('adminB', buttonId, recordId).expect(404);
    await api('admin', 'delete', `/custom-buttons/${buttonId}`).expect(200);
  });

  it('a manual workflow never starts from an event, and a removed button is gone', async () => {
    await api('admin', 'put', `/people/employees/${ids.person}/code`).send({ employeeCode: `CB${run}`, reason: 'Fix' }).catch(() => undefined);
    expect(await inA((tx) => tx.workflowRun.count({ where: { workflowId: ids.manual, trigger: { not: 'manual' } } }))).toBe(0);
    await api('adminB', 'delete', `/custom-buttons/${ids.button}`).expect(404);
    await api('admin', 'delete', `/custom-buttons/${ids.button}`).expect(200);
    await api('admin', 'delete', `/custom-buttons/${ids.button}`).expect(404);
  });
});
