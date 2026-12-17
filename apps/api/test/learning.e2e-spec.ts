import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { PrismaService, TenantPrismaService } from '@exam-platform/shared';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { addDays, todayIst } from '../src/org-structure/org-validation';
import { LearningAssignService } from '../src/learning/learning-assign.service';
import { LearningFeedbackService } from '../src/learning/learning-feedback.service';
import { verifyElsewhere } from '../src/documents/verify-code';

// Learning core against the real database (forced RLS): courses (LRN-03), assignment rules (LRN-07), My learning and
// the player with completion and certificate (LRN-01, 02), reminders and escalation, compliance in scope (LRN-08), the
// manager's team and the person's Learning tab (PPL-03). Each with its key, scope and company boundary.
describe('Learning: courses, rules, completion, certificates, reminders, compliance (LRN-01, 02, 03, 07, 08)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantPrisma: TenantPrismaService;
  const SUPER = { organizationId: null, isSuperAdmin: true };
  const PASSWORD = 'Corr3ct-Horse-Battery';
  const runId = randomUUID().slice(0, 8);
  const server = () => app.getHttpServer();
  const today = todayIst();
  const joined = addDays(today, -400);

  let planId: string;
  const org = { A: { id: '', slug: '' }, B: { id: '', slug: '' } };
  const users: Record<string, string> = {};
  const token: Record<string, string> = {};
  type Who = 'hrA' | 'ldA' | 'hrTn' | 'mgrU' | 'arjunU' | 'imranU' | 'nobodyA' | 'adminB';
  const api = (who: Who, method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) => request(server())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token[who]}`);
  const ids: Record<string, string> = {};
  const ctx = (k: 'A' | 'B') => ({ organizationId: org[k].id, isSuperAdmin: false });
  const email = (who: string) => `${who}-${runId}@learn.test`;
  const audits = (action: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.findMany({ where: { organizationId: org.A.id, action } }));
  const bells = (who: Who, type: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.userNotification.count({ where: { recipientUserId: users[who], type } }));
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

  beforeAll(async () => {
    process.env.SD_SCANNER = process.env.SD_SCANNER ?? 'dev-fake';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(EmailService).useValue({ send: jest.fn().mockResolvedValue({ success: true }) }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = moduleRef.get(PrismaService);
    tenantPrisma = moduleRef.get(TenantPrismaService);

    planId = (await prisma.plan.create({ data: { name: `learn-plan-${runId}`, candidateLimit: 1, aiCreditLimit: 1, proctoringMinutesLimit: 1 } })).id;
    for (const k of ['A', 'B'] as const) {
      const created = await prisma.organization.create({ data: { name: `Learn Org ${k}`, slug: `learn-${k.toLowerCase()}-${runId}`, planId } });
      org[k] = { id: created.id, slug: created.slug };
    }
    const masters = async (k: 'A' | 'B', tag: string, isDefault: boolean) =>
      tenantPrisma.forTenant(ctx(k), async (tx) => {
        const o = { organizationId: org[k].id };
        ids[`le${tag}`] = (await tx.legalEntity.create({ data: { ...o, name: `Entity ${tag}`, shortName: tag, isDefault, employeeCodePrefix: tag } })).id;
        ids[`loc${tag}`] = (await tx.location.create({ data: { ...o, legalEntityId: ids[`le${tag}`], name: `Site ${tag}`, code: tag, address: {}, country: 'IN', state: 'IN-KA', timezone: 'Asia/Kolkata' } })).id;
        const id = randomUUID();
        await tx.department.create({ data: { ...o, id, name: `Quality ${tag}`, code: `Q${tag}`, path: `/${id}/` } });
        ids[`dept${tag}`] = id;
        ids[`des${tag}`] = (await tx.designation.create({ data: { ...o, name: `Line Operator ${tag}`, code: `LO${tag}` } })).id;
        ids[`type${tag}`] = (await tx.employmentType.create({ data: { ...o, name: `Permanent ${tag}`, code: `P${tag}`, category: 'permanent' } })).id;
      });
    await masters('A', 'KF', true);
    await masters('A', 'TN', false);
    await masters('B', 'BB', true);

    const profile = (keys: string[], name: string) => tenantPrisma.forTenant(ctx('A'), (tx) => tx.permissionProfile.create({ data: { organizationId: org.A.id, name, permissionsJson: JSON.stringify(keys) } })).then((p) => p.id);
    const hr = await profile(['employee.profile.view', 'employee.change.manage', 'employee.change.retro', 'employee.change.retro_override'], 'HR');
    const ld = await profile(['learning.manage', 'learning.report.view'], 'L&D');
    ids.reports = await profile(['learning.report.view'], 'Training reports');
    const passwordHash = await argon2.hash(PASSWORD);
    const roster: [Who, 'A' | 'B', string, string | null][] = [
      ['hrA', 'A', 'panel', hr],
      ['ldA', 'A', 'panel', ld],
      ['hrTn', 'A', 'panel', null],
      ['mgrU', 'A', 'panel', null],
      ['arjunU', 'A', 'panel', null],
      ['imranU', 'A', 'panel', null],
      ['nobodyA', 'A', 'panel', null],
      ['adminB', 'B', 'org_admin', null],
    ];
    for (const [name, k, role, permissionProfileId] of roster) {
      users[name] = (await tenantPrisma.forTenant(ctx(k), (tx) => tx.user.create({ data: { organizationId: org[k].id, email: email(name), passwordHash, role, permissionProfileId } }))).id;
    }
    // Training reports for the TN entity only.
    await tenantPrisma.forTenant(ctx('A'), (tx) =>
      tx.roleGrant.create({ data: { organizationId: org.A.id, userId: users.hrTn, permissionProfileId: ids.reports, scopeType: 'legal_entity', legalEntityId: ids.leTN, validFrom: new Date(`${addDays(today, -30)}T00:00:00Z`), status: 'active', reason: 'Plant HR' } }),
    );
    for (const [name, k] of roster.map((r) => [r[0], r[1]] as const)) {
      token[name] = (await request(server()).post('/api/v1/auth/staff/login').send({ organizationSlug: org[k].slug, email: email(name), password: PASSWORD }).expect(200)).body.accessToken;
    }
    const hire = async (tag: string, givenName: string, code: string, user: Who, manager: string | null) => {
      const id = (
        await api('hrA', 'post', '/people/employees')
          .send({ legalEntityId: ids[`le${tag}`], employeeCode: code, givenName, status: 'confirmed', reason: 'Joined', overrideReason: 'Joined before go-live', joinedOn: joined, assignment: { locationId: ids[`loc${tag}`], departmentId: ids[`dept${tag}`], designationId: ids[`des${tag}`], employmentTypeId: ids[`type${tag}`], managerEmployeeId: manager } })
          .expect(201)
      ).body.id as string;
      await tenantPrisma.forTenant(SUPER, (tx) => tx.employee.update({ where: { id }, data: { userId: users[user] } }));
      return id;
    };
    ids.divya = await hire('KF', 'Divya', 'KF0001', 'mgrU', null);
    ids.arjun = await hire('KF', 'Arjun', 'KF0142', 'arjunU', ids.divya);
    ids.imran = await hire('TN', 'Imran', 'TN0001', 'imranU', ids.divya);
  }, 180_000);

  afterAll(async () => {
    await tenantPrisma
      .forTenant(SUPER, async (tx) => {
        await tx.refreshToken.deleteMany({ where: { userId: { in: Object.values(users) } } });
        await tx.session.deleteMany({ where: { userId: { in: Object.values(users) } } });
        await tx.organization.deleteMany({ where: { id: { in: [org.A.id, org.B.id] } } });
        await tx.user.deleteMany({ where: { id: { in: Object.values(users) } } });
      })
      .catch(() => undefined);
    await prisma.plan.delete({ where: { id: planId } }).catch(() => undefined);
    await app.close();
  });

  const course = { title: 'Fire safety and evacuation', source: 'company', durationMinutes: 45, cost: 0, mandatory: true, needsApproval: false, certificate: true, certificateMonths: 12, skills: ['Fire safety'] };

  it('L&D builds a course: items in order, at least one required to publish; nobody else may', async () => {
    await api('arjunU', 'get', '/learning/admin/courses').expect(403);
    await api('hrTn', 'post', '/learning/admin/courses').send(course).expect(403);
    ids.course = (await api('ldA', 'post', '/learning/admin/courses').send(course).expect(201)).body.id;
    await api('ldA', 'post', '/learning/admin/courses').send(course).expect(409);
    // Publishing needs a required item.
    await api('ldA', 'post', `/learning/admin/courses/${ids.course}/status`).send({ status: 'published', version: 1 }).expect(400);
    await api('ldA', 'post', `/learning/admin/courses/${ids.course}/items`).send({ title: 'Evacuation map', kind: 'link', minutes: 5, required: true, url: 'http://example.test/map' }).expect(400);
    ids.link = (await api('ldA', 'post', `/learning/admin/courses/${ids.course}/items`).send({ title: 'Evacuation map', kind: 'link', minutes: 5, required: true, url: 'https://example.test/map' }).expect(201)).body.id;
    ids.pdf = (await api('ldA', 'post', `/learning/admin/courses/${ids.course}/items`).field('title', 'Fire safety handbook').field('kind', 'pdf').field('minutes', '20').field('required', 'false').attach('file', PDF, 'handbook.pdf').expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${ids.course}/items`).field('title', 'Not a PDF').field('kind', 'pdf').field('minutes', '1').field('required', 'false').attach('file', Buffer.from('<html></html>'), 'x.pdf').expect(400);
    await api('ldA', 'patch', `/learning/admin/courses/${ids.course}/items/${ids.pdf}`).send({ move: 'up' }).expect(200);
    expect((await api('ldA', 'get', `/learning/admin/courses/${ids.course}`).expect(200)).body.items.map((i: { title: string }) => i.title)).toEqual(['Fire safety handbook', 'Evacuation map']);
    await api('ldA', 'post', `/learning/admin/courses/${ids.course}/status`).send({ status: 'published', version: 1 }).expect(200);
    // Another company: nothing of A.
    expect((await api('adminB', 'get', '/learning/admin/courses').expect(200)).body).toEqual([]);
    await api('adminB', 'get', `/learning/admin/courses/${ids.course}`).expect(404);
    expect(await audits('learning.course.published')).toHaveLength(1);
  });

  it('answer 3328: a course description is formatted text only; the 2,000 characters count the words, not the tags', async () => {
    const saved = async (id: string) => (await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCourse.findUniqueOrThrow({ where: { id } }))).description;
    const html = '<p><strong>Who:</strong> every <span data-type="mention" data-id="7f3c2a10-0000-4000-8000-000000000001" data-label="Divya">@Divya</span></p><img src="/api/v1/x" data-file-id="7f3c2a10-0000-4000-8000-000000000002"><script>alert(1)</script>';
    const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Ladder safety', description: html }).expect(201)).body.id as string;
    const d = await saved(id);
    expect(d).toContain('<strong>Who:</strong>');
    expect(d).toContain('@Divya');
    expect(d).not.toMatch(/data-type="mention"|<img|script/);
    // 300 bold words: over 2,000 characters of HTML, under 2,000 of words.
    const bold = `<p>${'<strong>ladder</strong> '.repeat(250)}</p>`;
    await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Ladder safety 2', description: bold }).expect(201);
    await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Ladder safety 3', description: `<p>${'a'.repeat(2001)}</p>` }).expect(400);
    // Older plain text stays as written; an empty box clears it.
    const plain = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Ladder safety 4', description: 'Steps < 3 & rungs' }).expect(201)).body.id as string;
    expect(await saved(plain)).toBe('Steps < 3 & rungs');
    const empty = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Ladder safety 5', description: '<p></p>' }).expect(201)).body.id as string;
    expect(await saved(empty)).toBeNull();
  });

  it('an assignment rule enrols who it covers, with the due date; preview first; never twice', async () => {
    const rule = { name: 'Fire safety for KF plant', courseId: ids.course, legalEntityIds: [ids.leKF], locationIds: [ids.locKF], departmentIds: [], designation: 'operator', dueDays: 30, repeatMonths: 12, active: true };
    await api('hrTn', 'post', '/learning/rules/preview').send(rule).expect(403);
    await api('ldA', 'post', '/learning/rules/preview').send({ ...rule, legalEntityIds: [randomUUID()] }).expect(400);
    const preview = (await api('ldA', 'post', '/learning/rules/preview').send(rule).expect(200)).body;
    expect(preview).toMatchObject({ matches: 2, toEnrol: 2 });
    expect(preview.people.sort()).toEqual(['Arjun', 'Divya']);
    const made = (await api('ldA', 'post', '/learning/rules').send(rule).expect(201)).body;
    expect(made.enrolled).toBe(2);
    ids.rule = made.id;
    // The daily check makes no second enrolment.
    expect((await app.get(LearningAssignService).sweep()).enrolled).toBe(0);
    const list = (await api('ldA', 'get', '/learning/rules').expect(200)).body;
    expect(list[0]).toMatchObject({ name: 'Fire safety for KF plant', course: 'Fire safety and evacuation', population: 'Entity KF · Site KF · designation has "operator"', matches: 2, active: true });
    // A course with an active rule can't be retired.
    await api('ldA', 'post', `/learning/admin/courses/${ids.course}/status`).send({ status: 'retired', version: 2 }).expect(409);
  });

  it('the learner: My learning with the due date; the player; the required item completes it and issues the certificate', async () => {
    const me = (await api('arjunU', 'get', '/learning/me').expect(200)).body;
    expect(me.catalogue.map((c: { title: string }) => c.title)).toEqual(['Fire safety and evacuation']);
    expect(me.enrolments).toHaveLength(1);
    expect(me.enrolments[0]).toMatchObject({ status: 'Enrolled', source: 'Assigned by rule', due: addDays(today, 30), progress: 0 });
    ids.arjunEnrol = me.enrolments[0].id;
    // Nobody else opens Arjun's enrolment.
    await api('imranU', 'get', `/learning/enrolments/${ids.arjunEnrol}`).expect(404);
    await api('adminB', 'get', `/learning/enrolments/${ids.arjunEnrol}`).expect(404);
    const player = (await api('arjunU', 'get', `/learning/enrolments/${ids.arjunEnrol}`).expect(200)).body;
    expect(player.items.map((i: { kind: string; required: boolean }) => [i.kind, i.required])).toEqual([['PDF', false], ['Link', true]]);
    // The PDF opens for the enrolled learner (inline), not for someone who isn't.
    await api('arjunU', 'get', `/learning/items/${ids.pdf}/file`).expect(200);
    await api('imranU', 'get', `/learning/items/${ids.pdf}/file`).expect(404);
    // The optional item starts it; the required one completes it.
    expect((await api('arjunU', 'post', `/learning/enrolments/${ids.arjunEnrol}/items/${ids.pdf}/done`).expect(200)).body).toEqual({ completed: false, certificateId: null });
    expect((await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments[0].status).toBe('In progress');
    const done = (await api('arjunU', 'post', `/learning/enrolments/${ids.arjunEnrol}/items/${ids.link}/done`).expect(200)).body;
    expect(done.completed).toBe(true);
    ids.cert = done.certificateId;
    const after = (await api('arjunU', 'get', '/learning/me').expect(200)).body;
    expect(after.certificates).toEqual([{ id: ids.cert, title: 'Fire safety and evacuation', issued: today, expires: expect.any(String), renewal: null }]);
    // The certificate: the holder and the manager download it; another employee does not; its code verifies publicly.
    const pdf = await api('arjunU', 'get', `/learning/certificates/${ids.cert}/pdf`).expect(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    await api('mgrU', 'get', `/learning/certificates/${ids.cert}/pdf`).expect(200);
    await api('imranU', 'get', `/learning/certificates/${ids.cert}/pdf`).expect(404);
    const code = (await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCertificate.findUniqueOrThrow({ where: { id: ids.cert } }))).verifyCode;
    expect(await verifyElsewhere(code)).toMatchObject({ company: 'Learn Org A', name: 'Arjun', issuedOn: today, status: 'current' });
    expect(await audits('learning.certificate.issued')).toHaveLength(1);
  });

  it('self-enrolment once; a course needing approval is asked for; nobody without an employee record enrols', async () => {
    const r = (await api('imranU', 'post', `/learning/courses/${ids.course}/enrol`).expect(201)).body;
    expect(r.status).toBe('Enrolled');
    ids.imranEnrol = r.id;
    await api('imranU', 'post', `/learning/courses/${ids.course}/enrol`).expect(409);
    await api('nobodyA', 'post', `/learning/courses/${ids.course}/enrol`).expect(403);
    const paid = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Lean six sigma', mandatory: false, needsApproval: true, certificate: false, source: 'provider', provider: 'Kaizen Institute', cost: 24000 }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${paid}/items`).send({ title: 'Course page', kind: 'link', minutes: 600, required: true, url: 'https://example.test/lean' }).expect(201);
    await api('ldA', 'post', `/learning/admin/courses/${paid}/status`).send({ status: 'published', version: 1 }).expect(200);
    expect((await api('arjunU', 'post', `/learning/courses/${paid}/enrol`).expect(201)).body.status).toBe('Requested');
    await api('adminB', 'post', `/learning/courses/${paid}/enrol`).expect(403);
  });

  it('a course needing approval: the manager, then L&D, decide in Approvals; a refusal can be asked again; the bond is accepted', async () => {
    const inbox = async (who: Who) => (await api(who, 'get', '/workflow/approvals/inbox').expect(200)).body as { taskId: string; title: string; step: { name: string } }[];
    const decide = (who: Who, taskId: string, decision: 'approve' | 'reject') => api(who, 'post', `/workflow/approvals/tasks/${taskId}/decide`).send({ decision, reason: decision === 'reject' ? 'Not this quarter' : undefined });
    const status = async () => ((await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments as { course: { title: string }; status: string }[]).find((e) => e.course.title === 'Lean six sigma')?.status;
    // Arjun asked for Lean six sigma (the self-enrolment test): his manager first, then L&D.
    expect(await status()).toBe('Requested');
    expect((await inbox('ldA')).filter((t) => t.title === 'Arjun: Lean six sigma')).toEqual([]);
    const mgrTask = (await inbox('mgrU')).find((t) => t.title === 'Arjun: Lean six sigma')!;
    expect(mgrTask.step.name).toBe('Manager');
    await decide('mgrU', mgrTask.taskId, 'approve').expect(200);
    expect(await status()).toBe('Requested');
    const ldTask = (await inbox('ldA')).find((t) => t.title === 'Arjun: Lean six sigma')!;
    expect(ldTask.step.name).toBe('L&D');
    // Nobody else decides it; the person never does.
    await decide('arjunU', ldTask.taskId, 'approve').expect((r) => expect([403, 404]).toContain(r.status));
    await decide('ldA', ldTask.taskId, 'approve').expect(200);
    expect(await status()).toBe('Enrolled');
    // A bond course: the bond must be accepted; a refusal leaves it declined, and the person may ask again.
    const cert = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Certified quality auditor', mandatory: false, needsApproval: true, certificate: false, cost: 32000 }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${cert}/items`).send({ title: 'Course page', kind: 'link', minutes: 60, required: true, url: 'https://example.test/cqa' }).expect(201);
    await api('ldA', 'post', `/learning/admin/courses/${cert}/status`).send({ status: 'published', version: 1 }).expect(200);
    await api('imranU', 'post', `/learning/courses/${cert}/enrol`).send({}).expect(400);
    await api('imranU', 'post', `/learning/courses/${cert}/enrol`).send({ acceptBond: true }).expect(201);
    expect((await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findFirstOrThrow({ where: { courseId: cert } }))).bondAcceptedAt).not.toBeNull();
    const t2 = (await inbox('mgrU')).find((t) => t.title === 'Imran: Certified quality auditor')!;
    await decide('mgrU', t2.taskId, 'reject').expect(200);
    expect((await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findFirstOrThrow({ where: { courseId: cert } }))).status).toBe('declined');
    expect(((await api('imranU', 'get', '/learning/me').expect(200)).body.enrolments as { course: { title: string } }[]).some((e) => e.course.title === 'Certified quality auditor')).toBe(false);
    await api('imranU', 'post', `/learning/courses/${cert}/enrol`).send({ acceptBond: true }).expect(201);
    expect(await audits('learning.enrolment.approved')).toHaveLength(1);
    expect(await audits('learning.enrolment.declined')).toHaveLength(1);
  });

  it('external training: asked with its provider, fees and reason; the bond above the threshold; the manager, then L&D', async () => {
    const ask = { title: 'Certified Quality Auditor preparation', provider: 'Deccan Quality Institute', cost: 32000, reason: 'Supplier audits are 40% of my goals this year.' };
    await api('arjunU', 'post', '/learning/me/external').send({ ...ask, reason: 'short' }).expect(400);
    await api('arjunU', 'post', '/learning/me/external').send(ask).expect(400);
    await api('nobodyA', 'post', '/learning/me/external').send({ ...ask, acceptBond: true }).expect(403);
    const { id } = (await api('arjunU', 'post', '/learning/me/external').send({ ...ask, acceptBond: true }).expect(201)).body;
    const mine = () => api('arjunU', 'get', '/learning/me').expect(200).then((r) => r.body.external as { id: string; status: string }[]);
    expect(await mine()).toEqual([expect.objectContaining({ id, title: ask.title, provider: ask.provider, cost: 32000, status: 'Requested' })]);
    const inbox = async (who: Who) => (await api(who, 'get', '/workflow/approvals/inbox').expect(200)).body as { taskId: string; title: string; summary: { label: string; value: string }[] }[];
    const t1 = (await inbox('mgrU')).find((t) => t.title === `Arjun: ${ask.title} (external)`)!;
    expect(t1.summary.map((x) => x.label)).toEqual(['Training', 'Fees', 'Why', 'Training bond']);
    await api('mgrU', 'post', `/workflow/approvals/tasks/${t1.taskId}/decide`).send({ decision: 'approve' }).expect(200);
    const t2 = (await inbox('ldA')).find((t) => t.title === `Arjun: ${ask.title} (external)`)!;
    await api('ldA', 'post', `/workflow/approvals/tasks/${t2.taskId}/decide`).send({ decision: 'approve' }).expect(200);
    expect((await mine())[0].status).toBe('Approved');
    // Another company's people see none of it.
    expect((await api('adminB', 'get', '/learning/me').expect(200)).body.external).toEqual([]);
    expect(await audits('learning.external.approved')).toHaveLength(1);
  });

  it('sessions: trainers, a seat or the waitlist, withdraw moves the next up, decline with a reason, QR check-in, confirm gives results', async () => {
    await api('arjunU', 'get', '/learning/trainers').expect(403);
    await api('ldA', 'post', '/learning/trainers').send({ external: false, employeeId: randomUUID() }).expect(400);
    const internal = (await api('ldA', 'post', '/learning/trainers').send({ external: false, employeeId: ids.divya }).expect(201)).body.id;
    await api('ldA', 'post', '/learning/trainers').send({ external: false, employeeId: ids.divya }).expect(409);
    await api('ldA', 'post', '/learning/trainers').send({ external: true, name: 'Ramesh Kamath', orgName: 'Safe Works Training' }).expect(201);
    expect((await api('ldA', 'get', '/learning/trainers').expect(200)).body.map((t: { name: string; external: boolean }) => [t.name, t.external])).toEqual([['Divya', false], ['Ramesh Kamath', true]]);
    // A classroom course: no content item needed; half the slots complete it.
    const forklift = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Forklift refresher', type: 'classroom', attendancePct: 50, mandatory: false }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${forklift}/status`).send({ status: 'published', version: 1 }).expect(200);
    const at = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
    const slots = [{ startsAt: at(24), endsAt: at(26) }, { startsAt: at(48), endsAt: at(50) }];
    await api('ldA', 'post', '/learning/sessions').send({ courseId: ids.course, mode: 'classroom', venue: 'Room 2', trainerId: internal, seats: 1, slots, costLines: [] }).expect(400);
    await api('ldA', 'post', '/learning/sessions').send({ courseId: forklift, mode: 'classroom', venue: 'Room 2', trainerId: internal, seats: 1, slots: [slots[1], slots[0]], costLines: [] }).expect(400);
    const sid = (await api('ldA', 'post', '/learning/sessions').send({ courseId: forklift, mode: 'classroom', venue: 'Hosur plant, training room 2', trainerId: internal, seats: 1, slots, costLines: [{ label: 'Trainer fee', amount: 12000 }, { label: 'Materials', amount: 1800 }] }).expect(201)).body.id;
    await api('adminB', 'get', `/learning/sessions/${sid}`).expect(404);
    await api('arjunU', 'get', `/learning/sessions/${sid}`).expect(404);
    // Nominations: L&D anyone; one seat, so the second waits. Someone with no learning key and no team may not.
    await api('hrTn', 'post', `/learning/sessions/${sid}/nominate`).send({ employeeIds: [ids.arjun] }).expect(403);
    expect((await api('ldA', 'post', `/learning/sessions/${sid}/nominate`).send({ employeeIds: [ids.arjun, ids.imran] }).expect(200)).body.result).toEqual([
      { name: 'Arjun', result: 'Enrolled' },
      { name: 'Imran', result: 'Waitlist, position 1' },
    ]);
    expect(await bells('imranU', 'learning.nominated')).toBe(1);
    let page = (await api('ldA', 'get', `/learning/sessions/${sid}`).expect(200)).body;
    expect([page.enrolled.map((e: { name: string }) => e.name), page.waitlist.map((e: { name: string }) => e.name)]).toEqual([['Arjun'], ['Imran']]);
    // Withdrawing Arjun moves Imran up and tells him.
    const arjunSeat = page.enrolled[0].enrolmentId;
    expect((await api('ldA', 'post', `/learning/sessions/${sid}/withdraw`).send({ enrolmentId: arjunSeat }).expect(200)).body).toEqual({ promoted: 'Imran' });
    expect(await bells('imranU', 'learning.waitlist_promoted')).toBe(1);
    // His manager (Divya, also the trainer) nominates Arjun again: the waitlist. He declines with a reason; she is told.
    expect((await api('mgrU', 'post', `/learning/sessions/${sid}/nominate`).send({ employeeIds: [ids.arjun] }).expect(200)).body.result).toEqual([{ name: 'Arjun', result: 'Waitlist, position 1' }]);
    const arjunEnrol = ((await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments as { id: string; course: { title: string }; status: string }[]).find((e) => e.course.title === 'Forklift refresher')!;
    expect(arjunEnrol.status).toBe('Waitlisted');
    await api('arjunU', 'post', `/learning/enrolments/${arjunEnrol.id}/decline`).send({ reason: 'short' }).expect(400);
    await api('arjunU', 'post', `/learning/enrolments/${arjunEnrol.id}/decline`).send({ reason: 'I am on leave the whole week of the session.' }).expect(200);
    expect(await bells('mgrU', 'learning.nomination_declined')).toBe(1);
    // A mandatory course's nomination can't be declined.
    const fire = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Fire drill', type: 'classroom' }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${fire}/status`).send({ status: 'published', version: 1 }).expect(200);
    const fs = (await api('ldA', 'post', '/learning/sessions').send({ courseId: fire, mode: 'classroom', venue: 'Yard', trainerId: internal, seats: 5, slots: [slots[0]], costLines: [] }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/sessions/${fs}/nominate`).send({ employeeIds: [ids.arjun] }).expect(200);
    const drill = ((await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments as { id: string; course: { title: string } }[]).find((e) => e.course.title === 'Fire drill')!;
    await api('arjunU', 'post', `/learning/enrolments/${drill.id}/decline`).send({ reason: 'I am on leave the whole week of the session.' }).expect(409);
    await api('ldA', 'post', `/learning/admin/courses/${fire}/status`).send({ status: 'retired', version: 2 }).expect(200);
    // Attendance: the trainer shows the code; Imran checks in with it; a stale code and people without a seat are refused.
    page = (await api('ldA', 'get', `/learning/sessions/${sid}`).expect(200)).body;
    const [slot1, slot2] = page.session.slots.map((x: { id: string }) => x.id);
    const shown = (await api('mgrU', 'get', `/learning/sessions/${sid}/slots/${slot1}/code`).expect(200)).body;
    expect(shown).toMatchObject({ closed: false, code: expect.stringMatching(/^\d{6}$/), expected: [{ name: 'Imran' }], present: [] });
    await api('imranU', 'post', '/learning/check-in').send({ sessionId: sid, slotId: slot1, code: shown.code === '000000' ? '111111' : '000000', via: 'qr' }).expect(400);
    await api('arjunU', 'post', '/learning/check-in').send({ sessionId: sid, slotId: slot1, code: shown.code, via: 'qr' }).expect(404);
    expect((await api('imranU', 'post', '/learning/check-in').send({ sessionId: sid, slotId: slot1, code: shown.code, via: 'qr' }).expect(200)).body.status).toMatch(/Present|Late/);
    await api('mgrU', 'post', `/learning/sessions/${sid}/slots/${slot1}/close`).expect(200);
    await api('imranU', 'post', '/learning/check-in').send({ sessionId: sid, slotId: slot1, code: shown.code, via: 'qr' }).expect(409);
    await api('mgrU', 'post', `/learning/sessions/${sid}/slots/${slot2}/attendance`).send({ marks: [{ enrolmentId: page.enrolled[0].enrolmentId, status: 'absent' }] }).expect(200);
    await api('arjunU', 'post', `/learning/sessions/${sid}/slots/${slot2}/attendance`).send({ marks: [] }).expect(404);
    // Confirm only after the last slot; then 1 of 2 slots at 50% completes it, with the certificate.
    await api('ldA', 'post', `/learning/sessions/${sid}/confirm`).send({ version: page.session.version }).expect(409);
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      await tx.$executeRaw`UPDATE learning_session_slots SET starts_at = starts_at - interval '60 hours', ends_at = ends_at - interval '60 hours' WHERE session_id = ${sid}::uuid`;
    });
    expect((await api('ldA', 'post', `/learning/sessions/${sid}/confirm`).send({ version: page.session.version }).expect(200)).body).toEqual({ completed: 1, no_show: 0, failed: 0 });
    await api('ldA', 'post', `/learning/sessions/${sid}/confirm`).send({ version: page.session.version + 1 }).expect(409);
    page = (await api('ldA', 'get', `/learning/sessions/${sid}`).expect(200)).body;
    expect(page.results).toEqual([{ name: 'Imran', status: 'Completed', reason: 'Attended 1 of 2 slots' }]);
    expect(page.attendance[0]).toMatchObject({ name: 'Imran', method: expect.stringContaining('QR') });
    expect(((await api('imranU', 'get', '/learning/me').expect(200)).body.certificates as { title: string }[]).map((x) => x.title)).toContain('Forklift refresher');
    expect(await audits('learning.attendance.confirmed')).toHaveLength(1);
    ids.forkliftSession = sid;
  });

  it('LRN-12 and 2608: attendees rate a confirmed session once; the trainer sees no results; the manager is asked later, once', async () => {
    const sid = ids.forkliftSession;
    // 2608: Divya trains the session but is not L&D: attendance, never results.
    const trainerView = (await api('mgrU', 'get', `/learning/sessions/${sid}`).expect(200)).body;
    expect(trainerView.results).toEqual([]);
    expect(trainerView.attendance[0]).toMatchObject({ name: 'Imran' });
    expect(await bells('imranU', 'learning.rate_session')).toBe(1);
    expect((await api('imranU', 'get', '/learning/feedback/due').expect(200)).body).toEqual([expect.objectContaining({ sessionId: sid, course: 'Forklift refresher', trainer: 'Divya' })]);
    expect((await api('arjunU', 'get', '/learning/feedback/due').expect(200)).body).toEqual([]);
    await api('imranU', 'post', `/learning/sessions/${sid}/reaction`).send({ overall: 6, trainer: 4 }).expect(400);
    await api('arjunU', 'post', `/learning/sessions/${sid}/reaction`).send({ overall: 4, trainer: 4 }).expect(404);
    await api('adminB', 'post', `/learning/sessions/${sid}/reaction`).send({ overall: 4, trainer: 4 }).expect(404);
    await api('imranU', 'post', `/learning/sessions/${sid}/reaction`).send({ overall: 4, trainer: 5, comment: 'Good drills' }).expect(200);
    expect((await api('imranU', 'post', `/learning/sessions/${sid}/reaction`).send({ overall: 4, trainer: 5 }).expect(409)).body.code).toBe('LEARNING_RATED');
    expect((await api('imranU', 'get', '/learning/feedback/due').expect(200)).body).toEqual([]);
    expect((await api('ldA', 'get', `/learning/sessions/${sid}`).expect(200)).body.feedback).toEqual({ responses: 1, overall: 4, trainer: 5, comments: ['Good drills'] });
    // The manager's check: only after the company's days (60), only about their own reports, once; asked once.
    const feedback = app.get(LearningFeedbackService);
    expect((await api('mgrU', 'get', '/learning/checks').expect(200)).body).toEqual([]);
    await feedback.askChecks();
    expect(await bells('mgrU', 'learning.training_check')).toBe(0);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.learningSession.update({ where: { id: sid }, data: { attendanceConfirmedAt: new Date(Date.now() - 61 * 86_400_000) } }));
    const due = (await api('mgrU', 'get', '/learning/checks').expect(200)).body;
    expect(due).toEqual([expect.objectContaining({ person: 'Imran', course: 'Forklift refresher', trainer: 'Divya' })]);
    expect((await api('arjunU', 'get', '/learning/checks').expect(200)).body).toEqual([]);
    await api('arjunU', 'post', `/learning/checks/${due[0].enrolmentId}`).send({ applying: 'yes' }).expect(404);
    await api('mgrU', 'post', `/learning/checks/${due[0].enrolmentId}`).send({ applying: 'maybe' }).expect(400);
    await feedback.askChecks();
    expect(await bells('mgrU', 'learning.training_check')).toBe(1);
    await feedback.askChecks();
    expect(await bells('mgrU', 'learning.training_check')).toBe(1);
    await api('mgrU', 'post', `/learning/checks/${due[0].enrolmentId}`).send({ applying: 'partly', comment: 'Uses the checklist' }).expect(200);
    await api('mgrU', 'post', `/learning/checks/${due[0].enrolmentId}`).send({ applying: 'yes' }).expect(404);
    expect(await audits('learning.session.checked')).toHaveLength(1);
  });

  it('a classroom course completes only by attending: its items alone never complete it; new courses take the company share', async () => {
    await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'learning.attendance_share', value: '90' } }));
    const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Crane signals', type: 'classroom', mandatory: false }).expect(201)).body.id;
    expect((await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCourse.findUniqueOrThrow({ where: { id } }))).attendancePct).toBe(90);
    const item = (await api('ldA', 'post', `/learning/admin/courses/${id}/items`).send({ title: 'Hand signals chart', kind: 'link', url: 'https://example.com/signals', minutes: 5, required: true }).expect(201)).body.id;
    const e = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.create({ data: { organizationId: org.A.id, employeeId: ids.arjun, courseId: id, source: 'self', assignedOn: new Date(`${today}T00:00:00Z`), status: 'enrolled' } }));
    expect((await api('arjunU', 'post', `/learning/enrolments/${e.id}/items/${item}/done`).expect(200)).body).toEqual({ completed: false, certificateId: null });
    expect((await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findUniqueOrThrow({ where: { id: e.id } }))).status).toBe('in_progress');
  });

  it('reminders 7 and 2 days ahead; the learner the day after; answer 2609: the manager after 7 days, HR after 14 (company settings); each once', async () => {
    const remind = app.get(LearningAssignService);
    const setDue = (id: string, day: string) => tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.update({ where: { id }, data: { dueOn: new Date(`${day}T00:00:00Z`) } }));
    const run = () => remind.remind(today, { organizationId: org.A.id, enrolmentIds: [ids.imranEnrol] });
    await setDue(ids.imranEnrol, addDays(today, 2));
    expect(await run()).toBe(1);
    expect(await run()).toBe(0);
    expect(await bells('imranU', 'learning.before_2')).toBe(1);
    // The day after: only the learner.
    await setDue(ids.imranEnrol, addDays(today, -1));
    expect(await run()).toBe(1);
    expect(await bells('imranU', 'learning.overdue')).toBe(1);
    expect(await bells('mgrU', 'learning.overdue_manager')).toBe(0);
    // 6 days late: nobody new; 7 days: the manager.
    await setDue(ids.imranEnrol, addDays(today, -6));
    expect(await run()).toBe(0);
    await setDue(ids.imranEnrol, addDays(today, -7));
    expect(await run()).toBe(1);
    expect(await bells('mgrU', 'learning.overdue_manager')).toBe(1);
    // HR after 14 by default; a company that set 21 days waits.
    const hrDays = await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'learning.overdue.hr_days', value: '21' } }));
    await setDue(ids.imranEnrol, addDays(today, -14));
    expect(await run()).toBe(0);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.delete({ where: { id: hrDays.id } }));
    expect(await run()).toBe(1);
    // Training reports over Imran: the company-wide L&D and the TN reporter.
    expect(await bells('ldA', 'learning.overdue_hr')).toBe(1);
    expect(await bells('hrTn', 'learning.overdue_hr')).toBe(1);
    expect(await bells('arjunU', 'learning.overdue_hr')).toBe(0);
  });

  it('compliance: by department for people in scope; overdue and the export; Remind overdue; nothing for others', async () => {
    await api('arjunU', 'get', '/learning/compliance').expect(403);
    const all = (await api('ldA', 'get', '/learning/compliance').expect(200)).body;
    expect(all.courses).toEqual(['Fire safety and evacuation']);
    expect(all.rows).toEqual([
      { dept: 'Quality KF', done: [1], assigned: [2], size: 2 },
      { dept: 'Quality TN', done: [0], assigned: [1], size: 1 },
    ]);
    expect(all.overdue).toMatchObject([{ name: 'Imran', dept: 'Quality TN', course: 'Fire safety and evacuation', manager: 'Divya' }]);
    // The TN reporter sees TN only; the entity switcher narrows L&D too.
    expect((await api('hrTn', 'get', '/learning/compliance').expect(200)).body.rows.map((r: { dept: string }) => r.dept)).toEqual(['Quality TN']);
    expect((await api('ldA', 'get', `/learning/compliance?entityId=${ids.leKF}`).expect(200)).body.rows.map((r: { dept: string }) => r.dept)).toEqual(['Quality KF']);
    const csv = (await api('ldA', 'get', '/learning/compliance/export').expect(200)).text;
    expect(csv).toContain('Arjun,Quality KF,Line Operator KF,Fire safety and evacuation,Compliant');
    expect(csv).toContain('Imran,Quality TN,Line Operator TN,Fire safety and evacuation,Overdue');
    expect((await api('hrTn', 'post', '/learning/compliance/remind').expect(200)).body).toEqual({ reminded: 1 });
    expect(await bells('imranU', 'learning.overdue')).toBe(2); // the sweep's own note, then Remind overdue
    expect((await api('adminB', 'get', '/learning/compliance').expect(200)).body.rows).toEqual([]);
    expect(await audits('learning.report.exported')).toHaveLength(1);
  });

  it('YX-SEC-26: the manager sees their team; the Learning tab is for the person, their manager or training reports in scope', async () => {
    const team = (await api('mgrU', 'get', '/learning/team').expect(200)).body;
    expect(team.people.map((p: { name: string; cells: string[] }) => [p.name, p.cells])).toEqual([
      ['Arjun', ['Completed']],
      ['Imran', ['Overdue']],
    ]);
    expect((await api('arjunU', 'get', '/learning/team').expect(200)).body.people).toEqual([]);
    const tab = (await api('mgrU', 'get', `/learning/people/${ids.arjun}`).expect(200)).body;
    expect(tab.map((r: { course: string; status: string }) => [r.course, r.status])).toEqual(expect.arrayContaining([['Fire safety and evacuation', 'Completed'], ['Lean six sigma', 'Enrolled']]));
    await api('arjunU', 'get', `/learning/people/${ids.arjun}`).expect(200);
    await api('ldA', 'get', `/learning/people/${ids.arjun}`).expect(200);
    await api('imranU', 'get', `/learning/people/${ids.arjun}`).expect(404);
    await api('hrTn', 'get', `/learning/people/${ids.arjun}`).expect(404);
    await api('hrTn', 'get', `/learning/people/${ids.imran}`).expect(200);
    await api('adminB', 'get', `/learning/people/${ids.arjun}`).expect(404);
    // Answer 2608: results for the person, their manager chain and L&D; training reports (HR in scope) see status only.
    const forklift = (rows: { course: string }[]) => rows.find((r) => r.course === 'Forklift refresher') as Record<string, unknown> | undefined;
    for (const who of ['imranU', 'mgrU', 'ldA'] as const) expect(forklift((await api(who, 'get', `/learning/people/${ids.imran}`).expect(200)).body)).toMatchObject({ status: 'Completed', result: 'Attended 1 of 2 slots' });
    const hr = forklift((await api('hrTn', 'get', `/learning/people/${ids.imran}`).expect(200)).body);
    expect(hr).toMatchObject({ status: 'Completed' });
    expect(hr).not.toHaveProperty('result');
  });
  it('G3d skills: a completed course suggests its library skills; the person or their manager decides once; the manager assesses; the team matrix', async () => {
    const skill = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const domain = await tx.companySkill.create({ data: { organizationId: org.A.id, name: 'Safety', kind: 'domain' } });
      const s = await tx.companySkill.create({ data: { organizationId: org.A.id, name: 'Forklift handling', kind: 'skill', parentId: domain.id } });
      const k = await tx.competency.create({ data: { organizationId: org.A.id, companySkillId: s.id, group: 'functional' } });
      await tx.roleCompetencyMap.create({ data: { organizationId: org.A.id, designationId: ids.desKF, competencyId: k.id, expectedLevel: 3, validFrom: new Date('2020-01-01T00:00:00Z') } });
      return s.id;
    });
    const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Forklift basics', mandatory: false, certificate: false, cost: 5000, skills: ['forklift handling', 'Not in the library'] }).expect(201)).body.id;
    const item = (await api('ldA', 'post', `/learning/admin/courses/${id}/items`).send({ title: 'Walk-round video link', kind: 'link', minutes: 10, required: true, url: 'https://example.test/walk' }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${id}/status`).send({ status: 'published', version: 1 }).expect(200);
    const enrol = (await api('arjunU', 'post', `/learning/courses/${id}/enrol`).send({}).expect(201)).body;
    const enrolmentId = enrol.id ?? enrol.enrolmentId;
    expect((await api('arjunU', 'post', `/learning/enrolments/${enrolmentId}/items/${item}/done`).expect(200)).body.completed).toBe(true);
    const mine = (await api('arjunU', 'get', '/learning/skills/me').expect(200)).body;
    expect(mine.skills).toEqual([expect.objectContaining({ id: skill, name: 'Forklift handling', level: null, required: 3, source: 'Not assessed' })]);
    expect(mine.suggestions).toEqual([expect.objectContaining({ skill: 'Forklift handling', level: 2, evidence: 'Forklift basics' })]);
    expect(mine.canAssess).toBe(false);
    // Others: 404; the manager (Divya) sees and may assess; L&D sees but neither decides nor assesses.
    await api('imranU', 'get', `/learning/skills/people/${ids.arjun}`).expect(404);
    await api('adminB', 'get', `/learning/skills/people/${ids.arjun}`).expect(404);
    expect((await api('mgrU', 'get', `/learning/skills/people/${ids.arjun}`).expect(200)).body).toMatchObject({ canAssess: true, canDecide: true });
    expect((await api('ldA', 'get', `/learning/skills/people/${ids.arjun}`).expect(200)).body).toMatchObject({ canAssess: false, canDecide: false, suggestions: [] });
    await api('ldA', 'post', `/learning/skills/suggestions/${mine.suggestions[0].id}`).send({ confirm: true }).expect(404);
    await api('imranU', 'post', `/learning/skills/suggestions/${mine.suggestions[0].id}`).send({ confirm: true }).expect(404);
    await api('arjunU', 'post', `/learning/skills/suggestions/${mine.suggestions[0].id}`).send({ confirm: true }).expect(200);
    await api('mgrU', 'post', `/learning/skills/suggestions/${mine.suggestions[0].id}`).send({ confirm: false }).expect(409);
    expect((await api('arjunU', 'get', '/learning/skills/me').expect(200)).body.skills[0]).toMatchObject({ level: 2, source: 'Course', evidence: 'Forklift basics' });
    // Assessing: the manager only, levels 1-5, library skills only.
    await api('arjunU', 'post', `/learning/skills/people/${ids.arjun}/assess`).send({ skillId: skill, level: 5 }).expect(403);
    await api('mgrU', 'post', `/learning/skills/people/${ids.arjun}/assess`).send({ skillId: skill, level: 6 }).expect(400);
    await api('mgrU', 'post', `/learning/skills/people/${ids.arjun}/assess`).send({ skillId: randomUUID(), level: 3 }).expect(400);
    await api('mgrU', 'post', `/learning/skills/people/${ids.arjun}/assess`).send({ skillId: skill, level: 4 }).expect(200);
    const team = (await api('mgrU', 'get', '/learning/skills/team').expect(200)).body;
    expect(team.skills).toEqual(['Forklift handling']);
    expect(team.people.find((p: { name: string }) => p.name === 'Arjun')).toMatchObject({ levels: [4], required: [3] });
    expect((await api('arjunU', 'get', '/learning/skills/team').expect(200)).body.people).toEqual([]);
    ids.forkliftBasics = id;
    ids.forkliftSkill = skill;
  });

  it('G3d needs and budgets: L&D only; a need is for a person or a department; a plan needs its course; spent follows completions', async () => {
    await api('arjunU', 'get', '/learning/needs').expect(403);
    await api('mgrU', 'post', '/learning/budgets').send({ departmentId: ids.deptKF, year: 2026, amount: 100000 }).expect(403);
    const need = { title: 'Forklift refresher for Arjun', source: 'skill_gap', priority: 'high', estCost: 5000, skillId: ids.forkliftSkill };
    await api('ldA', 'post', '/learning/needs').send({ ...need, employeeId: ids.arjun, departmentId: ids.deptKF }).expect(400);
    await api('ldA', 'post', '/learning/needs').send(need).expect(400);
    await api('ldA', 'post', '/learning/needs').send({ ...need, employeeId: ids.arjun, priority: 'urgent' }).expect(400);
    const nid = (await api('ldA', 'post', '/learning/needs').send({ ...need, employeeId: ids.arjun }).expect(201)).body.id;
    await api('ldA', 'patch', '/learning/needs').send({ ids: [nid], status: 'planned' }).expect(400);
    await api('ldA', 'patch', '/learning/needs').send({ ids: [nid, randomUUID()], status: 'closed' }).expect(404);
    await api('ldA', 'patch', '/learning/needs').send({ ids: [nid], status: 'planned', courseId: ids.forkliftBasics }).expect(200);
    expect((await api('ldA', 'get', '/learning/needs').expect(200)).body).toEqual([expect.objectContaining({ who: 'Arjun', source: 'Skill gap', skill: 'Forklift handling', priority: 'High', status: 'Planned', plan: 'Forklift basics', estCost: 5000 })]);
    expect((await api('adminB', 'get', '/learning/needs').expect(200)).body).toEqual([]);
    const fy = Number(today.slice(5, 7)) >= 4 ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1;
    await api('ldA', 'post', '/learning/budgets').send({ departmentId: ids.deptKF, year: fy, amount: -1 }).expect(400);
    await api('ldA', 'post', '/learning/budgets').send({ departmentId: randomUUID(), year: fy, amount: 1 }).expect(400);
    await api('ldA', 'post', '/learning/budgets').send({ departmentId: ids.deptKF, year: fy, amount: 4000 }).expect(200);
    const b = (await api('ldA', 'get', `/learning/budgets?year=${fy}`).expect(200)).body;
    // Spent: completed courses (Forklift basics, 5000) plus approved external training of people in the department.
    const external = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningExternalRequest.findMany({ where: { organizationId: org.A.id, status: 'approved', employeeId: { in: [ids.arjun, ids.divya] } } }));
    expect(b.rows.find((r: { dept: string }) => r.dept === 'Quality KF')).toMatchObject({ planned: 4000, spent: 5000 + external.reduce((a, x) => a + Number(x.cost), 0) });
    expect((await api('adminB', 'get', '/learning/budgets').expect(200)).body.rows).toEqual([]);
    // Answer 2676: the export, L&D only, audited.
    await api('arjunU', 'get', `/learning/budgets/export?year=${fy}`).expect(403);
    const csv = (await api('ldA', 'get', `/learning/budgets/export?year=${fy}`).expect(200)).text;
    expect(csv.split('\r\n')[0]).toBe(`Department,Budget FY ${fy}-${String(fy + 1).slice(2)},Spent,Committed,Left`);
    expect(csv).toContain('Quality KF,4000,');
    expect(await audits('learning.budgets.exported')).toHaveLength(1);
  });

  it('answers 2620 and 2624: HR counts of the committees (company-wide training reports only, none below 5); POSH course completions count', async () => {
    await tenantPrisma.forTenant(SUPER, (tx) => tx.speakupTeamMember.create({ data: { organizationId: org.A.id, team: 'ic', userId: users.mgrU, role: 'presiding', woman: true } }));
    const posh = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'POSH awareness', mandatory: false, certificate: false, skills: [], poshAwareness: true }).expect(201)).body.id;
    const item = (await api('ldA', 'post', `/learning/admin/courses/${posh}/items`).send({ title: 'What the law says', kind: 'link', minutes: 10, required: true, url: 'https://example.test/posh' }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${posh}/status`).send({ status: 'published', version: 1 }).expect(200);
    const e = (await api('imranU', 'post', `/learning/courses/${posh}/enrol`).send({}).expect(201)).body;
    await api('imranU', 'post', `/learning/enrolments/${e.id ?? e.enrolmentId}/items/${item}/done`).expect(200);
    // 2624: the committee's annual report counts the completion next to the sessions logged by hand.
    expect((await api('mgrU', 'get', '/desk/speakup/ic').expect(200)).body.reports[0]).toMatchObject({ committee: 'Whole company', sessions: 0, trainings: 1 });
    // 2620: training reports for the whole company see counts; fewer than 5 complaints show none.
    await api('arjunU', 'get', '/desk/speakup/ic/counts').expect(403);
    await api('hrTn', 'get', '/desk/speakup/ic/counts').expect(403);
    const counts = (await api('ldA', 'get', '/desk/speakup/ic/counts').expect(200)).body;
    expect(counts).toEqual({ minimum: 5, committees: [expect.objectContaining({ committee: 'Whole company', shown: false, received: null, disposed: null, pendingOver90: null, trainings: 1 })] });
    expect(JSON.stringify(counts)).not.toMatch(/Divya|Imran/);
    expect((await api('adminB', 'get', '/desk/speakup/ic/counts').expect(200)).body.committees).toEqual([]);
  });

  it('answers 2672, 2673, 2675: a course gives its level per skill; a self-added skill waits for the manager; the manager raises a need', async () => {
    // 2672: each course skill gives its own level; the levels must match the skills.
    const reach = await tenantPrisma.forTenant(SUPER, async (tx) => (await tx.companySkill.create({ data: { organizationId: org.A.id, name: 'Reach truck', kind: 'skill', parentId: (await tx.companySkill.findFirstOrThrow({ where: { organizationId: org.A.id, name: 'Safety', kind: 'domain' } })).id } })).id);
    const base = { ...course, title: 'Reach truck advanced', mandatory: false, certificate: false, skills: ['Reach truck', 'Forklift handling'] };
    await api('ldA', 'post', '/learning/admin/courses').send({ ...base, skillLevels: [4] }).expect(400);
    await api('ldA', 'post', '/learning/admin/courses').send({ ...base, skillLevels: [6, 2] }).expect(400);
    const cid = (await api('ldA', 'post', '/learning/admin/courses').send({ ...base, skillLevels: [4, 5] }).expect(201)).body.id;
    const item = (await api('ldA', 'post', `/learning/admin/courses/${cid}/items`).send({ title: 'Video', kind: 'link', minutes: 5, required: true, url: 'https://example.test/reach' }).expect(201)).body.id;
    await api('ldA', 'post', `/learning/admin/courses/${cid}/status`).send({ status: 'published', version: 1 }).expect(200);
    const e = (await api('imranU', 'post', `/learning/courses/${cid}/enrol`).send({}).expect(201)).body;
    await api('imranU', 'post', `/learning/enrolments/${e.id ?? e.enrolmentId}/items/${item}/done`).expect(200);
    const imran = (await api('imranU', 'get', '/learning/skills/me').expect(200)).body.suggestions.map((x: { skill: string; level: number }) => [x.skill, x.level]);
    expect(imran).toEqual(expect.arrayContaining([['Reach truck', 4], ['Forklift handling', 5]]));

    // 2673: Arjun adds a skill to his own profile; only his manager decides it.
    await api('arjunU', 'post', '/learning/skills/me').send({ skillId: randomUUID(), level: 3 }).expect(400);
    await api('arjunU', 'post', '/learning/skills/me').send({ skillId: reach, level: 0 }).expect(400);
    await api('arjunU', 'post', '/learning/skills/me').send({ skillId: ids.forkliftSkill, level: 3 }).expect(400); // he holds level 4 already
    expect((await api('arjunU', 'post', '/learning/skills/me').send({ skillId: reach, level: 3, note: 'Drove one for two years' }).expect(201)).body.manager).toBe(true);
    await api('arjunU', 'post', '/learning/skills/me').send({ skillId: reach, level: 3 }).expect(409);
    const mine = (await api('arjunU', 'get', '/learning/skills/me').expect(200)).body.suggestions.find((x: { skill: string }) => x.skill === 'Reach truck');
    expect(mine).toMatchObject({ level: 3, from: 'Added by the person', evidence: 'Drove one for two years', canDecide: false });
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.userNotification.count({ where: { recipientUserId: users.mgrU, type: 'learning.skill_added', entityId: mine.id } }))).toBe(1);
    await api('arjunU', 'post', `/learning/skills/suggestions/${mine.id}`).send({ confirm: true }).expect(403);
    await api('imranU', 'post', `/learning/skills/suggestions/${mine.id}`).send({ confirm: true }).expect(404);
    expect((await api('mgrU', 'get', `/learning/skills/people/${ids.arjun}`).expect(200)).body.suggestions.find((x: { id: string }) => x.id === mine.id)).toMatchObject({ canDecide: true });
    await api('mgrU', 'post', `/learning/skills/suggestions/${mine.id}`).send({ confirm: true }).expect(200);
    expect((await api('arjunU', 'get', '/learning/skills/me').expect(200)).body.skills.find((x: { name: string }) => x.name === 'Reach truck')).toMatchObject({ level: 3, source: 'Self, confirmed by the manager' });
    expect(await audits('learning.skill.self_added')).toHaveLength(1);

    // 2675: the manager raises a training need for his report from the team skills; L&D sees it in Needs.
    const team = (await api('mgrU', 'get', '/learning/skills/team').expect(200)).body;
    expect(team.skillIds).toEqual([ids.forkliftSkill]);
    const need = { employeeId: ids.arjun, skillId: ids.forkliftSkill, title: 'Forklift handling for Arjun', priority: 'medium' };
    await api('arjunU', 'post', '/learning/skills/team/needs').send(need).expect(403);
    await api('ldA', 'post', '/learning/skills/team/needs').send(need).expect(403);
    await api('imranU', 'post', '/learning/skills/team/needs').send(need).expect(404);
    await api('adminB', 'post', '/learning/skills/team/needs').send(need).expect(404);
    await api('mgrU', 'post', '/learning/skills/team/needs').send({ ...need, priority: 'urgent' }).expect(400);
    // The planned need from L&D for this skill is still open, so a second one is refused; another skill is fine.
    await api('mgrU', 'post', '/learning/skills/team/needs').send(need).expect(409);
    const nid = (await api('mgrU', 'post', '/learning/skills/team/needs').send({ ...need, skillId: reach, title: 'Reach truck for Arjun' }).expect(201)).body.id;
    expect((await api('ldA', 'get', '/learning/needs').expect(200)).body.find((n: { id: string }) => n.id === nid)).toMatchObject({ who: 'Arjun', source: 'Skill gap', skill: 'Reach truck', priority: 'Medium', status: 'New', estCost: 0 });
    expect(await audits('learning.need.raised')).toHaveLength(1);
  });

  it('answer 3309: only an enrolled or started enrolment progresses; every other status is a 409 and earns no certificate', async () => {
    // One open enrolment per person and course (learning_enrolments_open_key): the previous test row goes first.
    let last: string | null = null;
    const make = (status: string) =>
      tenantPrisma.forTenant(SUPER, async (tx) => {
        if (last) await tx.learningEnrolment.delete({ where: { id: last } });
        const e = await tx.learningEnrolment.create({ data: { organizationId: org.A.id, employeeId: ids.arjun, courseId: ids.course, source: 'self', assignedOn: new Date(`${today}T00:00:00Z`), status } });
        last = e.id;
        return e;
      });
    const certs = () => tenantPrisma.forTenant(SUPER, (tx) => tx.learningCertificate.count({ where: { organizationId: org.A.id, employeeId: ids.arjun } }));
    const before = await certs();
    const expected: Record<string, RegExp> = { requested: /waiting for approval/, cancelled: /was cancelled/, declined: /was declined/, waitlisted: /on the waitlist/, no_show: /marked absent/, failed: /not passed/ };
    for (const [status, message] of Object.entries(expected)) {
      const e = await make(status);
      expect({ status, message: (await api('arjunU', 'post', `/learning/enrolments/${e.id}/items/${ids.link}/done`).expect(409)).body.message }).toEqual({ status, message: expect.stringMatching(message) });
      const row = await tenantPrisma.forTenant(SUPER, async (tx) => ({ e: await tx.learningEnrolment.findUniqueOrThrow({ where: { id: e.id } }), progress: await tx.learningItemProgress.count({ where: { enrolmentId: e.id } }) }));
      expect({ status, now: row.e.status, version: row.e.version, progress: row.progress }).toEqual({ status, now: status, version: 1, progress: 0 });
    }
    expect(await certs()).toBe(before);
    // Positive: a course already in progress still completes and issues its certificate.
    const started = await make('in_progress');
    const done = (await api('arjunU', 'post', `/learning/enrolments/${started.id}/items/${ids.link}/done`).expect(200)).body;
    expect(done).toMatchObject({ completed: true, certificateId: expect.any(String) });
    expect(await certs()).toBe(before + 1);
  });
  // Answer 3300 (11): course categories from the company's list, and learning plans (ordered courses with due days)
  // assigned by a rule; the enrolments keep their plan and step; nobody else builds plans; another company sees none.
  it('3300 (11): categories from the list; a plan of ordered courses assigned by a rule, each step due on its day', async () => {
    expect((await api('arjunU', 'get', '/learning/categories').expect(200)).body.categories).toEqual(['Compliance', 'Technical', 'Leadership', 'Soft skills', 'Safety', 'Onboarding']);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'learning.categories', value: 'Safety,Plant skills' } }));
    await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Wrong category', category: 'Leadership' }).expect(400);
    const publish = async (title: string, category: string) => {
      const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title, category }).expect(201)).body.id as string;
      await api('ldA', 'post', `/learning/admin/courses/${id}/items`).send({ title: 'Read this', kind: 'link', minutes: 5, required: true, url: 'https://example.test/x' }).expect(201);
      await api('ldA', 'post', `/learning/admin/courses/${id}/status`).send({ status: 'published', version: 1 }).expect(200);
      return id;
    };
    const one = await publish('Plant walk', 'plant skills');
    const two = await publish('Machine guarding', 'Safety');
    const draft = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: 'Draft only' }).expect(201)).body.id as string;
    expect((await api('ldA', 'get', `/learning/admin/courses/${one}`).expect(200)).body.course.category).toBe('Plant skills');
    // Plans: only L&D; ordered due days; no repeats; every course published to turn it on.
    const plan = { name: `Plant starter ${runId}`, steps: [{ courseId: one, dueDays: 7 }, { courseId: two, dueDays: 21 }], active: true };
    await api('arjunU', 'post', '/learning/plans').send(plan).expect(403);
    await api('ldA', 'post', '/learning/plans').send({ ...plan, steps: [{ courseId: one, dueDays: 21 }, { courseId: two, dueDays: 7 }] }).expect(400);
    await api('ldA', 'post', '/learning/plans').send({ ...plan, steps: [{ courseId: one, dueDays: 7 }, { courseId: one, dueDays: 9 }] }).expect(400);
    await api('ldA', 'post', '/learning/plans').send({ ...plan, steps: [...plan.steps, { courseId: draft, dueDays: 30 }] }).expect(400);
    await api('ldA', 'post', '/learning/plans').send({ ...plan, steps: [] }).expect(400);
    const planId = (await api('ldA', 'post', '/learning/plans').send(plan).expect(201)).body.id as string;
    await api('ldA', 'post', '/learning/plans').send(plan).expect(409);
    expect((await api('adminB', 'get', '/learning/plans').expect(200)).body).toEqual([]);
    await api('adminB', 'patch', `/learning/plans/${planId}`).send({ ...plan, version: 1 }).expect(404);
    // A rule assigns the plan: course or plan, never both or neither.
    const rule = { name: 'Plant starter for operators', legalEntityIds: [ids.leKF], locationIds: [ids.locKF], departmentIds: [], designation: 'operator', dueDays: 30, repeatMonths: 12, active: true };
    await api('ldA', 'post', '/learning/rules').send({ ...rule, courseId: one, planId }).expect(400);
    await api('ldA', 'post', '/learning/rules').send(rule).expect(400);
    expect((await api('ldA', 'post', '/learning/rules/preview').send({ ...rule, planId }).expect(200)).body).toMatchObject({ matches: 2, toEnrol: 2 });
    expect((await api('ldA', 'post', '/learning/rules').send({ ...rule, planId }).expect(201)).body.enrolled).toBe(4);
    const rows = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findMany({ where: { organizationId: org.A.id, planId }, orderBy: { planStep: 'asc' } }));
    expect(rows.map((r) => [r.planStep, r.dueOn!.toISOString().slice(0, 10)])).toEqual([[1, addDays(today, 7)], [1, addDays(today, 7)], [2, addDays(today, 21)], [2, addDays(today, 21)]]);
    expect((await api('ldA', 'get', '/learning/rules').expect(200)).body.find((r: { planId: string | null }) => r.planId === planId)).toMatchObject({ course: `Plan: ${plan.name}`, courseId: null, repeatMonths: 0 });
    const mine = (await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments.find((e: { course: { id: string } }) => e.course.id === two);
    expect(mine.plan).toEqual({ name: plan.name, step: 2, steps: 2 });
    // The daily check makes no second enrolment; another company's L&D sees none of it.
    expect((await app.get(LearningAssignService).sweep()).enrolled).toBe(0);
    expect(await tenantPrisma.forTenant(ctx('B'), (tx) => tx.learningEnrolment.count({ where: { planId } }))).toBe(0);
    expect((await audits('learning.plan.created')).length).toBe(1);
  });

  it('answers 3324 (1), 3310 (13): L&D assigns anyone, a manager only the team, with a due date; told, audited, never twice; setting off stops managers', async () => {
    const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: `Assigned ${runId}` }).expect(201)).body.id as string;
    await api('ldA', 'post', `/learning/admin/courses/${id}/items`).send({ title: 'Read this', kind: 'link', minutes: 5, required: true, url: 'https://example.test/x' }).expect(201);
    const dueOn = addDays(today, 20);
    // A draft course can't be assigned yet.
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn }).expect(404);
    await api('ldA', 'post', `/learning/admin/courses/${id}/status`).send({ status: 'published', version: 1 }).expect(200);
    // Bad input: no people, a past or far date, not a date.
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [], dueOn }).expect(400);
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn: today }).expect(400);
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn: addDays(today, 400) }).expect(400);
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn: '2026-02-30' }).expect(400);
    // Managers: only their own team; someone with no team, or nobody at all, is refused.
    await api('mgrU', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.divya], dueOn }).expect(403);
    await api('arjunU', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.imran], dueOn }).expect(403);
    await api('nobodyA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn }).expect(403);
    // Another company sees no such course.
    await api('adminB', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn }).expect(404);
    expect((await api('mgrU', 'get', '/learning/team').expect(200)).body.canAssign).toBe(true);
    expect((await api('mgrU', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn }).expect(200)).body.result).toEqual([{ name: 'Arjun', result: 'Assigned' }]);
    // L&D assigns both: Arjun already has it open, so only Imran is added.
    expect((await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun, ids.imran], dueOn }).expect(200)).body.result).toEqual([
      { name: 'Arjun', result: 'Already enrolled' },
      { name: 'Imran', result: 'Assigned' },
    ]);
    const rows = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findMany({ where: { organizationId: org.A.id, courseId: id } }));
    expect(rows.map((r) => [r.source, r.status, r.dueOn!.toISOString().slice(0, 10)])).toEqual([['assigned', 'enrolled', dueOn], ['assigned', 'enrolled', dueOn]]);
    expect(await bells('arjunU', 'learning.assigned')).toBe(1);
    expect(await bells('imranU', 'learning.assigned')).toBe(1);
    expect((await audits('learning.assigned')).length).toBe(2);
    // In My learning with its due date, and in the reminders like any other assignment.
    expect((await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments.find((e: { course: { id: string } }) => e.course.id === id)).toBeTruthy();
    // The company turns manager assigning off: managers are refused, L&D is not.
    const off = await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'learning.managers_assign', value: 'off' } }));
    expect((await api('mgrU', 'get', '/learning/team').expect(200)).body.canAssign).toBe(false);
    await api('mgrU', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.imran], dueOn }).expect(403);
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.imran], dueOn }).expect(200);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.delete({ where: { id: off.id } }));
  });

  it('answer 3310 (9): a course report for people in scope: statuses, progress, items, funnel; the CSV is audited; nobody else', async () => {
    const id = (await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCourse.findFirstOrThrow({ where: { organizationId: org.A.id, title: `Assigned ${runId}` } }))).id;
    const item = (await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCourseItem.findFirstOrThrow({ where: { courseId: id } }))).id;
    // Arjun finishes the one required item: completed.
    const mine = (await api('arjunU', 'get', '/learning/me').expect(200)).body.enrolments.find((e: { course: { id: string } }) => e.course.id === id);
    await api('arjunU', 'post', `/learning/enrolments/${mine.id}/items/${item}/done`).expect(200);
    const r = (await api('ldA', 'get', `/learning/courses/${id}/report`).expect(200)).body;
    expect(r.funnel).toEqual({ enrolled: 2, started: 1, completed: 1 });
    expect(r.statuses).toEqual({ Completed: 1, Enrolled: 1 });
    expect(r.averageProgress).toBe(50);
    expect(r.items).toEqual([{ id: item, title: 'Read this', required: true, done: 1 }]);
    expect(r.people.map((p: { name: string; status: string; progress: number }) => [p.name, p.status, p.progress])).toEqual([['Arjun', 'Completed', 100], ['Imran', 'Enrolled', 0]]);
    // Training reports for the TN entity see only Imran.
    expect((await api('hrTn', 'get', `/learning/courses/${id}/report`).expect(200)).body.people.map((p: { name: string }) => p.name)).toEqual(['Imran']);
    const csv = (await api('ldA', 'get', `/learning/courses/${id}/report/export`).expect(200)).text;
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(3);
    expect(csv).toContain('Arjun');
    expect((await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'learning.report.exported', entityId: id } })))).toBe(1);
    // Negative: no training reports, a manager, another company, a course that is not there.
    await api('arjunU', 'get', `/learning/courses/${id}/report`).expect(403);
    await api('mgrU', 'get', `/learning/courses/${id}/report/export`).expect(403);
    await api('adminB', 'get', `/learning/courses/${id}/report`).expect(404);
    await api('ldA', 'get', `/learning/courses/${randomUUID()}/report`).expect(404);
  });

  it('answers 3310 (15), 3324 (3): a learner rates a finished course once; the manager is asked N days later and rates once; both in the report; settings off by default', async () => {
    const id = (await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCourse.findFirstOrThrow({ where: { organizationId: org.A.id, title: `Assigned ${runId}` } }))).id;
    const arjun = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findFirstOrThrow({ where: { courseId: id, employeeId: ids.arjun } }));
    const imran = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findFirstOrThrow({ where: { courseId: id, employeeId: ids.imran } }));
    // Off by default: no rating offered, a rating is refused, nobody is asked.
    expect((await api('arjunU', 'get', `/learning/enrolments/${arjun.id}`).expect(200)).body.canRate).toBe(false);
    await api('arjunU', 'post', `/learning/enrolments/${arjun.id}/rating`).send({ overall: 4 }).expect(403);
    expect(await app.get(LearningFeedbackService).askManagerRatings()).toBe(0);
    const on = await tenantPrisma.forTenant(SUPER, (tx) =>
      tx.setting.createManyAndReturn({ data: ['learning.course_rating', 'learning.manager_rating'].map((key) => ({ organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key, value: 'on' })) }),
    );
    // The learner: only a finished course, only their own, 1-5, once.
    expect((await api('arjunU', 'get', `/learning/enrolments/${arjun.id}`).expect(200)).body.canRate).toBe(true);
    await api('imranU', 'post', `/learning/enrolments/${imran.id}/rating`).send({ overall: 4 }).expect(409);
    await api('imranU', 'post', `/learning/enrolments/${arjun.id}/rating`).send({ overall: 4 }).expect(404);
    await api('arjunU', 'post', `/learning/enrolments/${arjun.id}/rating`).send({ overall: 6 }).expect(400);
    await api('arjunU', 'post', `/learning/enrolments/${arjun.id}/rating`).send({ overall: 4, comment: 'Short and useful' }).expect(200);
    await api('arjunU', 'post', `/learning/enrolments/${arjun.id}/rating`).send({ overall: 5 }).expect(409);
    expect((await api('arjunU', 'get', `/learning/enrolments/${arjun.id}`).expect(200)).body.canRate).toBe(false);
    // The manager: nothing until asked; finished 30 days ago (the default), Divya is asked once.
    expect((await api('mgrU', 'get', '/learning/ratings').expect(200)).body).toEqual([]);
    await api('mgrU', 'post', `/learning/ratings/${arjun.id}`).send({ score: 4 }).expect(404);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.update({ where: { id: arjun.id }, data: { completedAt: new Date(Date.now() - 31 * 86_400_000) } }));
    expect(await app.get(LearningFeedbackService).askManagerRatings()).toBe(1);
    expect(await app.get(LearningFeedbackService).askManagerRatings()).toBe(0);
    expect(await bells('mgrU', 'learning.rate_report')).toBe(1);
    expect((await api('mgrU', 'get', '/learning/ratings').expect(200)).body).toEqual([{ enrolmentId: arjun.id, person: 'Arjun', course: `Assigned ${runId}`, completedOn: expect.any(String) }]);
    // Only Arjun's manager rates, 1-5, once; Arjun can't rate himself as manager.
    await api('arjunU', 'post', `/learning/ratings/${arjun.id}`).send({ score: 4 }).expect(404);
    await api('mgrU', 'post', `/learning/ratings/${arjun.id}`).send({ score: 0 }).expect(400);
    await api('mgrU', 'post', `/learning/ratings/${arjun.id}`).send({ score: 4, note: 'Leads the drills now' }).expect(200);
    await api('mgrU', 'post', `/learning/ratings/${arjun.id}`).send({ score: 5 }).expect(404);
    expect((await api('mgrU', 'get', '/learning/ratings').expect(200)).body).toEqual([]);
    // The course report: learners' average without names, the manager's rating by person; the CSV too.
    const r = (await api('ldA', 'get', `/learning/courses/${id}/report`).expect(200)).body;
    expect(r.courseRating).toEqual({ responses: 1, average: 4, comments: ['Short and useful'] });
    expect(r.people.find((p: { name: string }) => p.name === 'Arjun').managerRating).toEqual({ score: 4, note: 'Leads the drills now' });
    expect((await api('ldA', 'get', `/learning/courses/${id}/report/export`).expect(200)).text).toContain('Leads the drills now');
    expect((await audits('learning.course.rated')).length).toBe(1);
    expect((await audits('learning.manager.rated')).length).toBe(1);
    // The database keeps a course or manager rating to 1-5 with no trainer score.
    await expect(tenantPrisma.forTenant(SUPER, (tx) => tx.learningFeedback.create({ data: { organizationId: org.A.id, enrolmentId: imran.id, kind: 'manager', byUserId: users.mgrU, overall: 7 } }))).rejects.toThrow();
    await expect(tenantPrisma.forTenant(SUPER, (tx) => tx.learningFeedback.create({ data: { organizationId: org.A.id, enrolmentId: imran.id, kind: 'reaction', byUserId: users.imranU, overall: 3, trainer: 3 } }))).rejects.toThrow();
    await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.deleteMany({ where: { id: { in: on.map((x) => x.id) } } }));
  });

  it('answers 3310 (10), (11), (12), (16): items in order, hidden from the catalogue, the signatory, the not-started reminder', async () => {
    const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: `In order ${runId}`, itemsInOrder: true, inCatalogue: false, signatoryName: 'Meera Iyer', signatoryTitle: 'Head of L&D' }).expect(201)).body.id as string;
    // A title with no name is refused.
    await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: `No signer ${runId}`, signatoryTitle: 'Head of L&D' }).expect(400);
    for (const title of ['First', 'Second']) await api('ldA', 'post', `/learning/admin/courses/${id}/items`).send({ title, kind: 'link', minutes: 5, required: true, url: 'https://example.test/x' }).expect(201);
    await api('ldA', 'post', `/learning/admin/courses/${id}/status`).send({ status: 'published', version: 1 }).expect(200);
    const view = (await api('ldA', 'get', `/learning/admin/courses/${id}`).expect(200)).body.course;
    expect(view).toMatchObject({ itemsInOrder: true, inCatalogue: false, signatoryName: 'Meera Iyer', signatoryTitle: 'Head of L&D' });
    // Hidden: not in the catalogue, and no self-enrolment; still assigned.
    expect((await api('arjunU', 'get', '/learning/me').expect(200)).body.catalogue.some((x: { id: string }) => x.id === id)).toBe(false);
    await api('arjunU', 'post', `/learning/courses/${id}/enrol`).send({}).expect(404);
    await api('ldA', 'post', `/learning/courses/${id}/assign`).send({ employeeIds: [ids.arjun], dueOn: addDays(today, 10) }).expect(200);
    const e = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.findFirstOrThrow({ where: { courseId: id, employeeId: ids.arjun } }));
    // The not-started reminder: off by default; on at 3 days, once, only for an unstarted course.
    await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.update({ where: { id: e.id }, data: { assignedOn: new Date(`${addDays(today, -4)}T00:00:00Z`) } }));
    expect(await app.get(LearningAssignService).remindNotStarted()).toBe(0);
    const nudge = await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.create({ data: { organizationId: org.A.id, scopeType: 'tenant', scopeId: org.A.id, key: 'learning.not_started_days', value: '3' } }));
    expect(await app.get(LearningAssignService).remindNotStarted()).toBe(1);
    expect(await app.get(LearningAssignService).remindNotStarted()).toBe(0);
    expect(await bells('arjunU', 'learning.not_started')).toBe(1);
    await tenantPrisma.forTenant(SUPER, (tx) => tx.setting.delete({ where: { id: nudge.id } }));
    // In order: the second item is locked until the first is done.
    const items = (await api('arjunU', 'get', `/learning/enrolments/${e.id}`).expect(200)).body.items as { id: string; title: string; locked: boolean; url: string | null }[];
    expect(items.map((i) => [i.title, i.locked, Boolean(i.url)])).toEqual([['First', false, true], ['Second', true, false]]);
    await api('arjunU', 'post', `/learning/enrolments/${e.id}/items/${items[1].id}/done`).expect(409);
    await api('arjunU', 'post', `/learning/enrolments/${e.id}/items/${items[0].id}/done`).expect(200);
    expect((await api('arjunU', 'post', `/learning/enrolments/${e.id}/items/${items[1].id}/done`).expect(200)).body.completed).toBe(true);
    // The certificate carries the signatory.
    const cert = await tenantPrisma.forTenant(SUPER, (tx) => tx.learningCertificate.findFirstOrThrow({ where: { enrolmentId: e.id } }));
    const pdf = await api('arjunU', 'get', `/learning/certificates/${cert.id}/pdf`).buffer(true).parse((res, cb) => { const b: Buffer[] = []; res.on('data', (x: Buffer) => b.push(x)); res.on('end', () => cb(null, Buffer.concat(b))); }).expect(200);
    expect((pdf.body as Buffer).length).toBeGreaterThan(1000);
    // Turning order off and putting it in the catalogue (L&D only).
    await api('arjunU', 'patch', `/learning/admin/courses/${id}`).send({ ...course, title: `In order ${runId}`, itemsInOrder: false, inCatalogue: true, version: view.version }).expect(403);
    expect((await api('ldA', 'patch', `/learning/admin/courses/${id}`).send({ ...course, title: `In order ${runId}`, itemsInOrder: false, inCatalogue: true, version: view.version }).expect(200)).body).toBeTruthy();
    expect((await api('ldA', 'get', `/learning/admin/courses/${id}`).expect(200)).body.course).toMatchObject({ itemsInOrder: false, inCatalogue: true, signatoryName: 'Meera Iyer' });
  });
  it('answer 3310 (14): a published policy as a course item opens in My policies; drafts, unknown articles and other companies are refused', async () => {
    const [live, draft] = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const mk = (n: number, title: string) => tx.policyDocument.create({ data: { organizationId: org.A.id, number: 9000 + n, title, category: 'Safety' } });
      const a = await mk(1, `Fire safety ${runId}`);
      const b = await mk(2, `Draft rule ${runId}`);
      await tx.policyVersion.create({ data: { organizationId: org.A.id, policyId: a.id, number: 1, status: 'published', bodyHtml: '<p>Exits.</p>', bodySha256: 'a'.repeat(64), writtenBy: users.hrA, publishedBy: users.ldA, publishedAt: new Date(), effectiveOn: new Date(`${today}T00:00:00Z`) } });
      await tx.policyVersion.create({ data: { organizationId: org.A.id, policyId: b.id, number: 1, status: 'draft', writtenBy: users.hrA } });
      return [a.id, b.id];
    });
    const lib = (await api('ldA', 'get', '/learning/admin/library').expect(200)).body as { policies: { id: string }[] };
    expect(lib.policies.map((p) => p.id)).toContain(live);
    expect(lib.policies.map((p) => p.id)).not.toContain(draft);
    await api('arjunU', 'get', '/learning/admin/library').expect(403);
    expect(((await api('adminB', 'get', '/learning/admin/library').expect(200)).body as { policies: { id: string }[] }).policies.map((p) => p.id)).not.toContain(live);
    const id = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: `Library ${runId}` }).expect(201)).body.id;
    const add = (who: Who, body: object) => api(who, 'post', `/learning/admin/courses/${id}/items`).send({ minutes: 5, required: true, ...body });
    await add('ldA', { title: 'Fire safety', kind: 'policy' }).expect(400);
    await add('ldA', { title: 'Fire safety', kind: 'policy', refId: draft }).expect(400);
    await add('ldA', { title: 'Exits', kind: 'article', refId: randomUUID() }).expect(400);
    await add('arjunU', { title: 'Fire safety', kind: 'policy', refId: live }).expect(403);
    await add('adminB', { title: 'Fire safety', kind: 'policy', refId: live }).expect(404);
    await add('ldA', { title: 'Fire safety', kind: 'policy', refId: live }).expect(201);
    expect((await api('ldA', 'get', `/learning/admin/courses/${id}`).expect(200)).body.items).toEqual([expect.objectContaining({ title: 'Fire safety', kind: 'Policy', url: `/yx/desk/policies?policy=${live}`, removed: false })]);
    // A help article item; once the article is retired the builder warns and the learner sees it was removed.
    const article = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const space = await tx.sdKbSpace.create({ data: { organizationId: org.A.id, slug: `lib-${runId}`, name: 'Library', audience: 'requesters' } });
      return tx.sdKbArticle.create({ data: { organizationId: org.A.id, spaceId: space.id, number: 9001, slug: `exits-${runId}`, audience: 'requesters', state: 'published', publishedVersion: 1, title: 'Fire exits' } });
    });
    await add('ldA', { title: 'Fire exits', kind: 'article', refId: article.id }).expect(201);
    await api('ldA', 'post', `/learning/admin/courses/${id}/status`).send({ status: 'published', version: (await api('ldA', 'get', `/learning/admin/courses/${id}`).expect(200)).body.course.version }).expect(200);
    const enrol = (await tenantPrisma.forTenant(SUPER, (tx) => tx.learningEnrolment.create({ data: { organizationId: org.A.id, employeeId: ids.arjun, courseId: id, source: 'self', assignedOn: new Date(`${today}T00:00:00Z`), status: 'enrolled' } }))).id;
    const items = async () => (await api('arjunU', 'get', `/learning/enrolments/${enrol}`).expect(200)).body.items as { title: string; url: string | null; removed: boolean }[];
    expect((await items()).find((i) => i.title === 'Fire exits')).toMatchObject({ url: '/yx/desk/help?article=9001', removed: false });
    await tenantPrisma.forTenant(SUPER, (tx) => tx.sdKbArticle.update({ where: { id: article.id }, data: { state: 'retired' } }));
    expect((await items()).find((i) => i.title === 'Fire exits')).toMatchObject({ url: null, removed: true });
    expect(((await api('ldA', 'get', `/learning/admin/courses/${id}`).expect(200)).body.items as { title: string; removed: boolean }[]).find((i) => i.title === 'Fire exits')!.removed).toBe(true);
  });
  it('answer 3310 (4): Saved keeps what I may read (article, policy, course), only mine; drafts, unknowns and other companies are refused', async () => {
    const [policy, draft, article, draftArticle] = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const mk = (n: number, title: string) => tx.policyDocument.create({ data: { organizationId: org.A.id, number: 9100 + n, title, category: 'Safety' } });
      const a = await mk(1, `Saved rule ${runId}`);
      const b = await mk(2, `Saved draft ${runId}`);
      await tx.policyVersion.create({ data: { organizationId: org.A.id, policyId: a.id, number: 1, status: 'published', bodyHtml: '<p>Rule.</p>', bodySha256: 'b'.repeat(64), writtenBy: users.hrA, publishedBy: users.ldA, publishedAt: new Date(), effectiveOn: new Date(`${today}T00:00:00Z`) } });
      await tx.policyVersion.create({ data: { organizationId: org.A.id, policyId: b.id, number: 1, status: 'draft', writtenBy: users.hrA } });
      const space = await tx.sdKbSpace.create({ data: { organizationId: org.A.id, slug: `saved-${runId}`, name: 'Saved', audience: 'requesters' } });
      const art = (n: number, state: string) => tx.sdKbArticle.create({ data: { organizationId: org.A.id, spaceId: space.id, number: n, slug: `saved-${n}-${runId}`, audience: 'requesters', state, publishedVersion: 1, title: `Saved article ${n}` } });
      return [a.id, b.id, (await art(9101, 'published')).id, (await art(9102, 'draft')).id];
    });
    const catalogue = ((await api('arjunU', 'get', '/learning/me').expect(200)).body.catalogue as { id: string; title: string }[])[0];
    expect(catalogue).toBeTruthy();
    const save = (who: Who, kind: string, refId: string, saved = true) => api(who, 'put', '/learning/saved').send({ kind, refId, saved });
    await save('arjunU', 'policy', policy).expect(200, { saved: true });
    await save('arjunU', 'policy', policy).expect(200, { saved: true }); // saving twice keeps one
    await save('arjunU', 'article', article).expect(200);
    await save('arjunU', 'course', catalogue.id).expect(200);
    // Negative: a draft policy or article, an unknown id, a bad kind, another company's caller.
    await save('arjunU', 'policy', draft).expect(404);
    await save('arjunU', 'article', draftArticle).expect(404);
    await save('arjunU', 'course', randomUUID()).expect(404);
    await save('arjunU', 'folder', policy).expect(400);
    await save('adminB', 'policy', policy).expect(404);
    const list = (await api('arjunU', 'get', '/learning/saved').expect(200)).body as { kind: string; id: string; title: string; href: string }[];
    expect(list.map((i) => i.kind).sort()).toEqual(['article', 'course', 'policy']);
    expect(list.find((i) => i.kind === 'policy')).toMatchObject({ id: policy, href: `/yx/desk/policies?policy=${policy}` });
    expect(list.find((i) => i.kind === 'article')).toMatchObject({ title: 'KB-9101 · Saved article 9101', href: '/yx/desk/help?article=9101' });
    // Only mine: L&D and the other company see none of it.
    expect(((await api('ldA', 'get', '/learning/saved').expect(200)).body as { id: string }[]).map((i) => i.id)).not.toContain(policy);
    expect((await api('adminB', 'get', '/learning/saved').expect(200)).body).toEqual([]);
    // A retired article drops out of the list by itself; unsaving removes the rest.
    await tenantPrisma.forTenant(SUPER, (tx) => tx.sdKbArticle.update({ where: { id: article }, data: { state: 'retired' } }));
    expect(((await api('arjunU', 'get', '/learning/saved').expect(200)).body as { kind: string }[]).map((i) => i.kind).sort()).toEqual(['course', 'policy']);
    await save('arjunU', 'policy', policy, false).expect(200, { saved: false });
    await save('arjunU', 'course', catalogue.id, false).expect(200);
    expect((await api('arjunU', 'get', '/learning/saved').expect(200)).body).toEqual([]);
  });
  it('answer 3310 (8): shared tags: writers tag their own kind; everyone sees only the tagged items they may open', async () => {
    const catalogue = ((await api('arjunU', 'get', '/learning/me').expect(200)).body.catalogue as { id: string; title: string }[])[0];
    const put = (who: Who, kind: string, refId: string, names: string[]) => api(who, 'put', '/content-tags/of').send({ kind, refId, names });
    // L&D tags a course; duplicates by case and spaces fold into one; an existing name is reused whatever the case.
    expect((await put('ldA', 'course', catalogue.id, [' Fire  safety ', 'fire safety', `Induction ${runId}`]).expect(200)).body).toEqual([`Fire safety`, `Induction ${runId}`].sort((a, b) => a.localeCompare(b)));
    // Negative: no writer key, another company's writer, a kind L&D does not write, a bad kind, too many tags, too long.
    await put('arjunU', 'course', catalogue.id, ['x']).expect(403);
    await put('adminB', 'course', catalogue.id, ['x']).expect(404);
    await put('ldA', 'policy', randomUUID(), ['x']).expect(403);
    await put('ldA', 'folder', catalogue.id, ['x']).expect(400);
    await put('ldA', 'course', catalogue.id, Array.from({ length: 11 }, (_, i) => `t${i}`)).expect(400);
    await put('ldA', 'course', catalogue.id, ['x'.repeat(41)]).expect(400);
    await put('ldA', 'course', randomUUID(), ['x']).expect(404);
    // Documents: one in a folder for everyone, one for the document managers only, both tagged Fire safety.
    const tag = ((await api('arjunU', 'get', '/content-tags').expect(200)).body as { id: string; name: string }[]).find((t) => t.name === 'Fire safety')!;
    const [open, hidden] = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const doc = async (audience: string, title: string) => {
        const folder = await tx.companyDocFolder.create({ data: { organizationId: org.A.id, name: `${audience} ${runId}`, audience, createdBy: users.hrA } });
        const file = await tx.file.create({ data: { organizationId: org.A.id, area: 'documents', storageRef: `tags/${randomUUID()}`, fileName: 'a.pdf', mime: 'application/pdf', size: 10, sha256: '0'.repeat(64), uploadedVia: 'staff' } });
        const d = await tx.companyDocument.create({ data: { organizationId: org.A.id, folderId: folder.id, title, fileId: file.id, uploadedBy: users.hrA } });
        await tx.contentTagLink.create({ data: { organizationId: org.A.id, tagId: tag.id, kind: 'document', refId: d.id } });
        return d.id;
      };
      return [await doc('everyone', `Evacuation map ${runId}`), await doc('managers', `Drill results ${runId}`)];
    });
    const items = (await api('arjunU', 'get', `/content-tags/${tag.id}`).expect(200)).body.items as { kind: string; id: string }[];
    expect(items.map((i) => i.id)).toEqual(expect.arrayContaining([catalogue.id, open]));
    expect(items.map((i) => i.id)).not.toContain(hidden);
    expect((await api('arjunU', 'get', `/content-tags/of?kind=course&refId=${catalogue.id}`).expect(200)).body).toContain('Fire safety');
    // Negative: another company sees neither the tag nor the item; an unknown tag is 404; a hidden document's tags are not shown.
    expect(((await api('adminB', 'get', '/content-tags').expect(200)).body as { name: string }[]).map((t) => t.name)).not.toContain(`Induction ${runId}`);
    await api('adminB', 'get', `/content-tags/${tag.id}`).expect(404);
    await api('arjunU', 'get', `/content-tags/${randomUUID()}`).expect(404);
    await api('arjunU', 'get', `/content-tags/of?kind=document&refId=${hidden}`).expect(404);
    // Clearing the tags removes them from the item; the audit keeps before and after.
    expect((await put('ldA', 'course', catalogue.id, []).expect(200)).body).toEqual([]);
    expect(await tenantPrisma.forTenant(SUPER, (tx) => tx.auditLog.count({ where: { organizationId: org.A.id, action: 'content.tags_set', entityId: catalogue.id } }))).toBe(2);
  });
  it('answer 3310 (8): two writers adding the same new tag at the same moment both succeed, with one tag', async () => {
    const ids = await Promise.all([1, 2].map(async (n) => (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: `Race ${n} ${runId}` }).expect(201)).body.id as string));
    const name = `Race tag ${runId}`;
    const both = await Promise.all(ids.map((refId, i) => api('ldA', 'put', '/content-tags/of').send({ kind: 'course', refId, names: [i ? name.toUpperCase() : name] })));
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const rows = await tenantPrisma.forTenant(SUPER, (tx) => tx.contentTag.findMany({ where: { organizationId: org.A.id, name: { equals: name, mode: 'insensitive' } }, include: { _count: { select: { links: true } } } }));
    expect(rows).toHaveLength(1);
    expect(rows[0]!._count.links).toBe(2);
  });

  it('answers 3310 (4), (8): deleting an article, course, policy or document removes its Saved entries and tag links (no orphans)', async () => {
    const courseId = (await api('ldA', 'post', '/learning/admin/courses').send({ ...course, title: `Orphan ${runId}` }).expect(201)).body.id as string;
    const refs = await tenantPrisma.forTenant(SUPER, async (tx) => {
      const space = await tx.sdKbSpace.create({ data: { organizationId: org.A.id, slug: `orphan-${runId}`, name: 'Orphans', audience: 'requesters' } });
      const article = await tx.sdKbArticle.create({ data: { organizationId: org.A.id, spaceId: space.id, number: 9201, slug: `orphan-${runId}`, audience: 'requesters', state: 'published', publishedVersion: 1, title: 'Orphan article' } });
      const binned = await tx.sdKbArticle.create({ data: { organizationId: org.A.id, spaceId: space.id, number: 9202, slug: `binned-${runId}`, audience: 'requesters', state: 'published', publishedVersion: 1, title: 'Binned article' } });
      const policy = await tx.policyDocument.create({ data: { organizationId: org.A.id, number: 9201, title: `Orphan policy ${runId}`, category: 'Safety' } });
      const folder = await tx.companyDocFolder.create({ data: { organizationId: org.A.id, name: `Orphans ${runId}`, createdBy: users.hrA } });
      const file = await tx.file.create({ data: { organizationId: org.A.id, area: 'documents', storageRef: `orphans/${randomUUID()}`, fileName: 'a.pdf', mime: 'application/pdf', size: 10, sha256: '0'.repeat(64), uploadedVia: 'staff' } });
      const doc = await tx.companyDocument.create({ data: { organizationId: org.A.id, folderId: folder.id, title: 'Orphan doc', fileId: file.id, uploadedBy: users.hrA } });
      const tag = await tx.contentTag.create({ data: { organizationId: org.A.id, name: `Orphans ${runId}` } });
      const all = [['article', article.id], ['article', binned.id], ['course', courseId], ['policy', policy.id], ['document', doc.id]] as const;
      for (const [kind, refId] of all) {
        // Documents are tagged, not saved (Saved keeps articles, policies and courses).
        if (kind !== 'document') await tx.savedItem.create({ data: { organizationId: org.A.id, userId: users.arjunU, kind, refId } });
        await tx.contentTagLink.create({ data: { organizationId: org.A.id, tagId: tag.id, kind, refId } });
      }
      return { article: article.id, binned: binned.id, policy: policy.id, doc: doc.id };
    });
    const left = (refId: string) => tenantPrisma.forTenant(SUPER, async (tx) => (await tx.savedItem.count({ where: { refId } })) + (await tx.contentTagLink.count({ where: { refId } })));
    expect(await left(refs.article)).toBe(2);
    await tenantPrisma.forTenant(SUPER, async (tx) => {
      await tx.sdKbArticle.delete({ where: { id: refs.article } });
      await tx.learningCourse.delete({ where: { id: courseId } });
      await tx.companyDocument.update({ where: { id: refs.doc }, data: { removedAt: new Date(), removedBy: users.hrA } });
      // In the recycle bin an article can still come back, so it keeps its Saved entry and tags.
      await tx.sdKbArticle.update({ where: { id: refs.binned }, data: { deletedAt: new Date() } });
    });
    for (const refId of [refs.article, courseId, refs.doc]) expect(await left(refId)).toBe(0);
    // Policies are never deleted (the app has no DELETE on them), so their Saved entries and tags stay; the trigger covers any other path.
    expect(await left(refs.policy)).toBe(2);
    expect(await left(refs.binned)).toBe(2);
  });
});
