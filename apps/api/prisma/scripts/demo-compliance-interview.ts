import { createHash } from 'crypto';
import { PrismaClient } from '@prisma/client';

// Demo data for BFSI and the scorecard (Kaveri Foods, demo-org; 3035, founder 2 Dec 2026). The demo had no compliance
// officer, no BFSI designated person, no code of conduct and no interview, so neither page could be tried:
//   1. hr@ (Lakshmi Venkatesan, HR Admin) gets a company-wide role grant of "Compliance Officer (YX TEST)", which holds
//      compliance.declaration.manage. Not compliance@: that login must set up a second step before it can sign in.
//      Her sign-in, password and MFA set-up are not touched.
//   2. Arjun is a BFSI designated person (on the pre-clearance list).
//   3. A published "Code of conduct (YX TEST)" for everyone, acknowledged by one-time code.
//   4. A confirmed interview of the YX TEST candidate, with panel@ (Divya) on the panel and a scorecard to fill (once she
//      submits it, the next run adds another, so there is always one to fill).
// Adds only, finds its own "YX TEST" rows by name before creating, so it is safe to run again. Each write is audited
// as coming from this script. Run from apps/api:
//   npx ts-node --transpile-only prisma/scripts/demo-compliance-interview.ts
const prisma = new PrismaClient();
const TAG = 'YX TEST';
const SOURCE = { source: 'demo set-up script, 3035, founder 2 Dec 2026' };
const ROLE = `Compliance Officer (${TAG})`;
const POLICY = `Code of conduct (${TAG})`;
const JOB = `${TAG} Relationship manager`;
const CANDIDATE = { name: `${TAG} Meera Iyer`, email: 'yx-test.meera.iyer@example.test' };
const TEMPLATE = `${TAG} Relationship manager · round 1`;
const ITEMS = [
  { label: 'Product knowledge', weight: 40 },
  { label: 'Customer handling', weight: 35 },
  { label: 'Communication', weight: 25 },
];
const BODY = [
  '<p>This is demo text (YX TEST) for trying the sign-off; it is not a real policy.</p>',
  '<p>1. Act honestly and in the interest of customers.</p>',
  '<p>2. Do not trade on unpublished price-sensitive information; designated persons ask for pre-clearance before a trade.</p>',
  '<p>3. Declare holdings and conflicts of interest once a year and whenever they change.</p>',
].join('');

(async () => {
  const log: string[] = [];
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.is_super_admin', 'on', true)`;
    const org = (await tx.organization.findUniqueOrThrow({ where: { slug: 'demo-org' }, select: { id: true } })).id;
    await tx.$executeRaw`SELECT set_config('app.current_org', ${org}, true)`;
    const audit = (action: string, type: string, id: string, meta: object) =>
      tx.$executeRaw`INSERT INTO audit_logs (id, organization_id, action, entity_type, entity_id, metadata_json, created_at)
        VALUES (gen_random_uuid(), ${org}::uuid, ${action}, ${type}, ${id}, ${JSON.stringify({ ...meta, ...SOURCE })}, now())`;
    const user = async (email: string) => (await tx.user.findFirstOrThrow({ where: { organizationId: org, email }, select: { id: true } })).id;
    const admin = await user('admin@demo-org.test');
    const hr = await user('hr@demo-org.test');
    const officer = hr;
    const divya = await user('panel@demo-org.test');
    const recruiter = await user('recruiter@demo-org.test');
    const arjun = await tx.employee.findFirstOrThrow({ where: { organizationId: org, userId: await user('arjun@demo-org.test') }, select: { id: true } });
    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');

    // 1. The compliance officer.
    let role = await tx.permissionProfile.findFirst({ where: { organizationId: org, name: ROLE } });
    if (!role) {
      role = await tx.permissionProfile.create({ data: { organizationId: org, name: ROLE, permissionsJson: JSON.stringify(['compliance.declaration.manage']) } });
      await audit('access.role.created', 'permission_profile', role.id, { name: ROLE, keys: ['compliance.declaration.manage'] });
      log.push(`role "${ROLE}" added`);
    }
    if (!(await tx.roleGrant.findFirst({ where: { organizationId: org, userId: officer, permissionProfileId: role.id, status: 'active' } }))) {
      const g = await tx.roleGrant.create({ data: { organizationId: org, userId: officer, permissionProfileId: role.id, scopeType: 'tenant', validFrom: today, status: 'active', reason: `${TAG}: BFSI compliance officer for the demo`, grantedBy: admin } });
      await audit('access.grant.created', 'role_grant', g.id, { userId: officer, role: ROLE, scopeType: 'tenant' });
      log.push('hr@ (Lakshmi Venkatesan) granted the compliance officer role, company-wide');
    }

    // 2. Arjun on the BFSI designated (pre-clearance) list.
    if (!(await tx.bfsiDesignation.findUnique({ where: { organizationId_employeeId: { organizationId: org, employeeId: arjun.id } } }))) {
      await tx.bfsiDesignation.create({ data: { organizationId: org, employeeId: arjun.id, designatedOn: today, createdBy: officer } });
      await audit('compliance.designation.added', 'employee', arjun.id, {});
      log.push('Arjun designated for BFSI declarations');
    }

    // 3. A published code of conduct, one-time code.
    if (!(await tx.policyDocument.findFirst({ where: { organizationId: org, title: POLICY } }))) {
      const number = ((await tx.policyDocument.aggregate({ where: { organizationId: org }, _max: { number: true } }))._max.number ?? 0) + 1;
      const p = await tx.policyDocument.create({ data: { organizationId: org, number, title: POLICY, category: 'Conduct', method: 'otp', ownerUserId: hr, createdBy: hr } });
      const now = new Date();
      await tx.policyVersion.create({ data: { organizationId: org, policyId: p.id, number: 1, status: 'published', bodyHtml: BODY, bodySha256: createHash('sha256').update(BODY, 'utf8').digest('hex'), changeSummary: `${TAG} demo text`, needsSecondPerson: false, writtenBy: hr, submittedAt: now, publishedBy: admin, publishedAt: now, effectiveOn: today } });
      await audit('policy.published', 'policy_document', p.id, { title: POLICY, method: 'otp', version: 1 });
      log.push(`policy "${POLICY}" published (one-time code)`);
    }

    // 4. One interview with Divya on the panel and a scorecard to fill.
    let template = await tx.scorecardTemplate.findFirst({ where: { organizationId: org, name: TEMPLATE } });
    if (!template) {
      template = await tx.scorecardTemplate.create({ data: { organizationId: org, name: TEMPLATE, scaleMax: 5, passBar: 3, createdBy: recruiter, items: { create: ITEMS.map((i, k) => ({ organizationId: org, position: k, label: i.label, weight: i.weight })) } } });
      await audit('ats.scorecard_template.created', 'scorecard_template', template.id, { items: ITEMS.length, passBar: 3 });
      log.push(`scorecard "${TEMPLATE}" added`);
    }
    let job = await tx.job.findFirst({ where: { organizationId: org, title: JOB } });
    if (!job) {
      job = await tx.job.create({ data: { organizationId: org, title: JOB, createdById: recruiter, recruiterUserId: recruiter, scorecardTemplateId: template.id } });
      await audit('ats.job.created', 'job', job.id, { title: JOB });
      log.push(`job "${JOB}" added`);
    }
    const candidate = (await tx.candidate.findFirst({ where: { organizationId: org, email: CANDIDATE.email } })) ?? (await tx.candidate.create({ data: { organizationId: org, ...CANDIDATE } }));
    const entry = (await tx.pipelineEntry.findFirst({ where: { jobId: job.id, candidateId: candidate.id } })) ?? (await tx.pipelineEntry.create({ data: { organizationId: org, jobId: job.id, candidateId: candidate.id, enteredVia: 'manual' } }));
    // One to fill: a new interview only when Divya has submitted her scorecard on every earlier one.
    const open = await tx.interview.findMany({ where: { organizationId: org, pipelineEntryId: entry.id, status: { not: 'cancelled' } }, select: { id: true } });
    const filled = await tx.scorecard.count({ where: { organizationId: org, interviewId: { in: open.map((i) => i.id) }, panelistUserId: divya, status: 'submitted' } });
    if (filled === open.length) {
      // Held yesterday at 10:00 IST, so the panel has a scorecard to fill now.
      const start = new Date(today.getTime() - 86_400_000 + 4.5 * 3_600_000);
      const iv = await tx.interview.create({ data: { organizationId: org, pipelineEntryId: entry.id, candidateId: candidate.id, status: 'confirmed', location: `${TAG} Chennai office, meeting room 2`, timeZone: 'Asia/Kolkata', sentByUserId: recruiter, sentAt: new Date(), respondedAt: new Date(), scorecardTemplateId: template.id, panelists: { create: [{ organizationId: org, userId: divya }] }, slots: { create: [{ organizationId: org, startsAt: start, endsAt: new Date(start.getTime() + 45 * 60_000) }] } }, include: { slots: true } });
      await tx.interview.update({ where: { id: iv.id }, data: { confirmedSlotId: iv.slots[0].id } });
      await audit('ats.interview.confirmed', 'interview', iv.id, { panel: ['panel@demo-org.test'], scorecardTemplateId: template.id });
      log.push(`interview ${iv.id} added with Divya on the panel`);
    }
  });
  console.log(log.length ? log.join('\n') : 'Nothing to add: the demo data is already there.');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
