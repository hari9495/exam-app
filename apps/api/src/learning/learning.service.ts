import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { readFile } from 'fs/promises';
import { basename, dirname, join } from 'path';
import { BlobStorageService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { ScopeUser, Viewer, buildViewer, has, implicitSql, inScopeSql, tenantWide } from '../access/scope';
import { FilesService } from '../documents/files.service';
import { registerVerifier, verifyCode, verifyLink } from '../documents/verify-code';
import { ApprovalsEngine, type Notice } from '../workflow/approvals-engine.service';
import { companySetting, holdersOf } from '../time/time-core';
import { ANY_ENTITY, LEARNING_KEYS, asDate, iso, ownEmployee } from './learning-core';
import { settingFor } from '../people/probation';
import { addMonths, durationText, progressPct, shownStatus } from './learning-rules';
import { placeInSession } from './session-place';
import { COURSE_SKILL_LEVEL, courseSkills, suggestFromCourse } from './learning-skills.service';
import { companyOriginPattern } from '../auth/company-scope';
import { DEFAULT_LIMITS, MAX_ZIP_MB, ScormRefused, type ScormVersion, TOKEN_HOURS, bridgeScript, cleanCmi, contentHeaders, contentOrigin, injectBridge, mimeOf, readToken, scormDone, scormShown, signToken, startValues, unpackScorm } from './scorm';
import { formatOnly } from '../common/rich-text-scope';

// Learning for the learner and L&D (LRN-01 My learning and catalogue, LRN-02 course player, LRN-03 course builder):
// published courses are the company's catalogue; a person enrols (or asks, when the course needs approval), works
// through the items, and completes when every required item is done; a course with a certificate issues one with a
// public verify code. L&D (learning.manage) builds courses: content items (PDF, MP4 video, link, SCORM package),
// required or not, in order; publishing needs at least one required item. A SCORM item completes when the package
// says so (answer 2781): it plays from the separate content origin and only its allowed cmi fields are kept.

const TYPE_LABEL: Record<string, string> = { self_paced: 'Self-paced', classroom: 'Classroom', virtual: 'Virtual', scorm: 'SCORM', assessment: 'Assessment only' };
const KIND_LABEL: Record<string, 'PDF' | 'Video' | 'Link' | 'SCORM' | 'Article' | 'Policy'> = { pdf: 'PDF', video: 'Video', link: 'Link', scorm: 'SCORM', article: 'Article', policy: 'Policy' };
/** Kinds whose item opens a page (an https link, or a help article or policy in the app). */
const OPENS = new Set(['link', 'article', 'policy']);

/** Answer 3310 (14): article and policy items whose source is no longer published (retired, deleted or unpublished). */
async function removedRefs(tx: Tx, org: string, items: { id: string; kind: string; refId: string | null }[]): Promise<Set<string>> {
  const ids = (kind: string) => items.filter((i) => i.kind === kind && i.refId).map((i) => i.refId!);
  const [articles, policies] = await Promise.all([
    ids('article').length ? tx.sdKbArticle.findMany({ where: { organizationId: org, id: { in: ids('article') }, state: 'published', audience: { in: ['requesters', 'public'] }, deletedAt: null }, select: { id: true } }) : [],
    ids('policy').length ? tx.policyVersion.findMany({ where: { organizationId: org, policyId: { in: ids('policy') }, status: 'published' }, select: { policyId: true } }) : [],
  ]);
  const live = new Set([...articles.map((a) => a.id), ...policies.map((p) => p.policyId)]);
  return new Set(items.filter((i) => (i.kind === 'article' || i.kind === 'policy') && !live.has(i.refId!)).map((i) => i.id));
}
/** Answer 2781: the SCORM upload limits, company settings (defaults in scorm.ts). */
const SCORM_SETTINGS = { maxZipMb: 'learning.scorm.max_zip_mb', maxUnzippedMb: 'learning.scorm.max_unzipped_mb', maxFiles: 'learning.scorm.max_files', maxRatio: 'learning.scorm.max_ratio' } as const;
/** Courses that cost more than this carry a 12-month training bond the person accepts when asking (LRN-06). */
export const BOND_ABOVE = 25000;
const REQUEST_TYPE = 'learning.enrolment';
/** Answer 3309: the only enrolment states that items move forward (and so the only ones that complete). */
const PROGRESSING = ['enrolled', 'in_progress'];
const NOT_OPEN: Record<string, string> = {
  requested: 'This course is waiting for approval.',
  cancelled: 'This enrolment was cancelled.',
  declined: 'This enrolment was declined, so it cannot be worked on.',
  waitlisted: 'You are on the waitlist for this course. You can start it once you have a seat.',
  no_show: 'You were marked absent from this course, so it cannot be completed. Ask L&D to enrol you again.',
  failed: 'This attempt was not passed, so it cannot be completed. Ask L&D to enrol you again.',
};
const EXTERNAL_TYPE = 'learning.external';
const MIME: Record<'pdf' | 'video', { mime: string; maxMb: number }> = { pdf: { mime: 'application/pdf', maxMb: 20 }, video: { mime: 'video/mp4', maxMb: 100 } };
type Course = Prisma.LearningCourseGetPayload<object>;

export interface CourseInput {
  title: string;
  /** Answer 3300 (11): one of the company's categories. */
  category?: string | null;
  type?: 'self_paced' | 'classroom' | 'virtual';
  attendancePct?: number;
  poshAwareness?: boolean;
  description?: string | null;
  source: 'company' | 'provider' | 'partner';
  provider?: string | null;
  durationMinutes: number;
  cost: number;
  mandatory: boolean;
  needsApproval: boolean;
  certificate: boolean;
  certificateMonths?: number | null;
  skills: string[];
  /** Answer 2672: the level each skill gives on completion (1-5), in the order of skills; missing: level 2. */
  skillLevels?: number[];
  /** Answer 3310 (11), (12), (16): items in order, shown in the catalogue, who signs the certificate. */
  itemsInOrder?: boolean;
  inCatalogue?: boolean;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
}

@Injectable()
export class LearningService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
    private readonly engine: ApprovalsEngine,
    private readonly blob: BlobStorageService,
  ) {}

  /** Certificates answer the public verify page, like letters and payslips; asking for a course is an approval request. */
  onModuleInit() {
    this.engine.register({
      key: REQUEST_TYPE,
      label: 'Course enrolment',
      risk: 'normal',
      autoActions: false,
      distinctSteps: true,
      cardPreview: async () => 'full',
      onDecided: (tx, req, outcome) => this.decided(tx, req, outcome),
      requesterLink: () => '/yx/learning',
    });
    this.engine.register({
      key: EXTERNAL_TYPE,
      label: 'External training',
      risk: 'normal',
      autoActions: false,
      distinctSteps: true,
      cardPreview: async () => 'full',
      onDecided: (tx, req, outcome) => this.externalDecided(tx, req, outcome),
      requesterLink: () => '/yx/learning',
    });
    registerVerifier(async (code) => {
      const r = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, async (tx) => {
        const cert = await tx.learningCertificate.findUnique({ where: { verifyCode: code } });
        if (!cert) return null;
        const org = await tx.organization.findUnique({ where: { id: cert.organizationId }, select: { name: true } });
        return { cert, company: org?.name ?? '' };
      });
      if (!r) return null;
      const valid = !r.cert.expiresOn || iso(r.cert.expiresOn)! >= todayIst();
      return { company: r.company, kind: `Training certificate: ${r.cert.courseTitle}${valid ? '' : ' (expired)'}`, name: r.cert.personName, issuedOn: iso(r.cert.issuedOn)!, status: 'current' };
    });
  }

  viewer(user: ScopeUser): Promise<Viewer> {
    return buildViewer(this.prisma, this.tenantPrisma, user, LEARNING_KEYS);
  }

  private run<T>(ctx: TenantContext, fn: (tx: Tx, c: CompanyContext) => Promise<T>, options?: { timeout?: number }) {
    return inCompany(this.tenantPrisma, ctx, fn, options);
  }

  private manager(v: Viewer) {
    if (!tenantWide(v, 'learning.manage') || v.actingForOther) throw new ForbiddenException('Building courses needs learning.manage.');
  }

  courseView(c: Course, company: string) {
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      type: TYPE_LABEL[c.type] ?? c.type,
      source: c.source === 'company' ? company : c.source === 'provider' ? 'Provider' : 'Partner pack',
      provider: c.provider,
      duration: durationText(c.durationMinutes),
      durationMinutes: c.durationMinutes,
      skills: c.skills,
      skillLevels: c.skills.map((_, i) => c.skillLevels[i] ?? COURSE_SKILL_LEVEL),
      cost: Number(c.cost),
      mandatory: c.mandatory,
      approval: c.needsApproval,
      certificate: c.certificate,
      certificateMonths: c.certificateMonths,
      typeKey: c.type,
      attendancePct: c.attendancePct,
      poshAwareness: c.poshAwareness,
      category: c.category,
      itemsInOrder: c.itemsInOrder,
      inCatalogue: c.inCatalogue,
      signatoryName: c.signatoryName,
      signatoryTitle: c.signatoryTitle,
      status: c.status,
      version: c.version,
    };
  }

  private async company(tx: Tx, c: CompanyContext) {
    return (await tx.organization.findUnique({ where: { id: c.organizationId }, select: { name: true } }))?.name ?? 'Company';
  }

  // ------------------------------------------------------------------------------------------ the learner

  /** LRN-01: my open and finished enrolments, my certificates and the published catalogue. */
  me(ctx: TenantContext) {
    return this.run(ctx, async (tx, c) => {
      const me = await ownEmployee(tx, c);
      const company = await this.company(tx, c);
      const today = todayIst();
      // Answer 3310 (12): a course hidden from the catalogue is only assigned.
      const catalogue = (await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, status: 'published', inCatalogue: true }, orderBy: { title: 'asc' } })).map((x) => this.courseView(x, company));
      if (!me) return { today, employee: false, enrolments: [], certificates: [], catalogue, external: [] };
      const external = (await tx.learningExternalRequest.findMany({ where: { organizationId: c.organizationId, employeeId: me, status: { in: ['requested', 'approved'] } }, orderBy: { createdAt: 'desc' } })).map((x) => ({ id: x.id, title: x.title, provider: x.provider, cost: Number(x.cost), status: x.status === 'approved' ? 'Approved' : 'Requested', requested: iso(x.createdAt)! }));
      return { today, employee: true, enrolments: await this.enrolmentsOf(tx, c, me, today, company), certificates: await this.certificatesOf(tx, c, me), catalogue, external };
    });
  }

  private async enrolmentsOf(tx: Tx, c: CompanyContext, employeeId: string, today: string, company: string) {
    const rows = await tx.learningEnrolment.findMany({ where: { organizationId: c.organizationId, employeeId, status: { notIn: ['cancelled', 'declined'] } }, orderBy: [{ dueOn: 'asc' }, { createdAt: 'desc' }] });
    const courses = await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: [...new Set(rows.map((r) => r.courseId))] } } });
    const req = await this.requiredCounts(tx, c, rows.map((r) => r.id), courses.map((x) => x.id));
    // Answer 3300 (11): the plan an enrolment belongs to, and how many steps it has.
    const plans = new Map((await tx.learningPlan.findMany({ where: { organizationId: c.organizationId, id: { in: [...new Set(rows.flatMap((r) => (r.planId ? [r.planId] : [])))] } }, select: { id: true, name: true, steps: true } })).map((p) => [p.id, p]));
    // Sessions: the next slot, and the place on the waitlist.
    const sessionIds = [...new Set(rows.flatMap((r) => (r.sessionId ? [r.sessionId] : [])))];
    const slots = sessionIds.length ? await tx.learningSessionSlot.findMany({ where: { organizationId: c.organizationId, sessionId: { in: sessionIds } }, orderBy: { startsAt: 'asc' } }) : [];
    const waiting = sessionIds.length ? await tx.learningEnrolment.findMany({ where: { organizationId: c.organizationId, sessionId: { in: sessionIds }, status: 'waitlisted' }, orderBy: { waitlistedAt: 'asc' }, select: { id: true, sessionId: true } }) : [];
    const now = Date.now();
    const when = (d: Date) => d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
    return rows.flatMap((r) => {
      const course = courses.find((x) => x.id === r.courseId);
      if (!course) return [];
      const done = req.done.get(r.id) ?? 0;
      const total = req.total.get(r.courseId) ?? 0;
      const mine = slots.filter((x) => x.sessionId === r.sessionId);
      const next = mine.find((x) => x.endsAt.getTime() > now);
      const n = next ? mine.indexOf(next) + 1 : 0;
      const queue = waiting.filter((w) => w.sessionId === r.sessionId);
      const open = ['enrolled', 'in_progress', 'waitlisted'].includes(r.status);
      return [{
        id: r.id,
        course: this.courseView(course, company),
        status: shownStatus({ status: r.status, dueOn: iso(r.dueOn) }, today),
        source: SOURCE_LABEL[r.source] ?? r.source,
        plan: r.planId && plans.get(r.planId) ? { name: plans.get(r.planId)!.name, step: r.planStep ?? 1, steps: (plans.get(r.planId)!.steps as unknown[]).length } : null,
        due: iso(r.dueOn),
        progress: r.status === 'completed' ? 100 : progressPct(done, total),
        completedOn: iso(r.completedAt),
        sessionId: r.sessionId,
        nextSession: open && next ? `Session ${n} on ${when(next.startsAt)}` : null,
        waitlistPosition: r.status === 'waitlisted' ? queue.findIndex((w) => w.id === r.id) + 1 : null,
        canDecline: r.source === 'nominated' && !course.mandatory && (r.status === 'enrolled' || r.status === 'waitlisted'),
      }];
    });
  }

  private async requiredCounts(tx: Tx, c: CompanyContext, enrolmentIds: string[], courseIds: string[]) {
    const items = courseIds.length ? await tx.learningCourseItem.findMany({ where: { organizationId: c.organizationId, courseId: { in: courseIds }, required: true }, select: { id: true, courseId: true } }) : [];
    const total = new Map<string, number>();
    for (const i of items) total.set(i.courseId, (total.get(i.courseId) ?? 0) + 1);
    const progress = enrolmentIds.length ? await tx.learningItemProgress.findMany({ where: { organizationId: c.organizationId, enrolmentId: { in: enrolmentIds }, itemId: { in: items.map((i) => i.id) } } }) : [];
    const done = new Map<string, number>();
    for (const p of progress) done.set(p.enrolmentId, (done.get(p.enrolmentId) ?? 0) + 1);
    return { total, done };
  }

  private async certificatesOf(tx: Tx, c: CompanyContext, employeeId: string) {
    const rows = await tx.learningCertificate.findMany({ where: { organizationId: c.organizationId, employeeId }, orderBy: { issuedOn: 'desc' } });
    // A renewal enrolled for an expiring certificate (YX-LRN-05) shows on it.
    const open = await tx.learningEnrolment.findMany({ where: { organizationId: c.organizationId, employeeId, source: 'renewal', status: { in: ['enrolled', 'in_progress'] } }, select: { courseId: true, assignedOn: true } });
    const latest = new Set<string>();
    return rows.flatMap((r) => {
      if (latest.has(r.courseId)) return [];
      latest.add(r.courseId);
      return [{ id: r.id, title: r.courseTitle, issued: iso(r.issuedOn)!, expires: iso(r.expiresOn), renewal: iso(open.find((o) => o.courseId === r.courseId)?.assignedOn) }];
    });
  }

  /**
   * Enrol myself in a published course, or ask when it needs approval (LRN-06): the request goes to my manager, then to
   * L&D (learning.manage over me; the company's admins when nobody holds it). Above the bond threshold I accept the bond.
   */
  async enrol(ctx: TenantContext, courseId: string, opts: { acceptBond?: boolean; sessionId?: string } = {}) {
    let notices: Notice[] = [];
    const out = await this.run(ctx, async (tx, c) => {
      const me = await ownEmployee(tx, c);
      if (!me) throw new ForbiddenException('Only employees enrol in courses.');
      const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId, status: 'published', inCatalogue: true } });
      if (!course) throw new NotFoundException('No such course.');
      const bond = Number(course.cost) > BOND_ABOVE;
      if (bond && !opts.acceptBond) throw new BadRequestException('Accept the training bond terms to continue.');
      const sessions = course.type === 'classroom' || course.type === 'virtual';
      if (sessions && !opts.sessionId) throw new BadRequestException('Choose a session.');
      // Asking first: the seat is taken when the request is approved.
      const place = sessions && !course.needsApproval ? await placeInSession(tx, c, opts.sessionId!, courseId) : null;
      const status = course.needsApproval ? 'requested' : (place?.status ?? 'enrolled');
      let e: Prisma.LearningEnrolmentGetPayload<object>;
      try {
        e = await tx.learningEnrolment.create({ data: { organizationId: c.organizationId, employeeId: me, courseId, source: 'self', assignedOn: asDate(todayIst()), status, sessionId: sessions ? opts.sessionId! : null, waitlistedAt: place?.waitlistedAt ?? null, dueOn: place?.dueOn ?? null, bondAcceptedAt: bond ? new Date() : null, createdBy: c.userId ?? null } });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new ConflictException(`You are already enrolled in ${course.title}.`);
        throw err;
      }
      if (status === 'requested') {
        const sub = await this.request(tx, c, me, REQUEST_TYPE, 'learning_enrolment', e.id, course.title, [
          { label: 'Course', value: `${course.title} (${TYPE_LABEL[course.type] ?? course.type}, ${durationText(course.durationMinutes)})` },
          { label: 'Cost', value: Number(course.cost) ? `₹${Number(course.cost).toLocaleString('en-IN')}` : 'No cost' },
          ...(bond ? [{ label: 'Training bond', value: '12 months, accepted' }] : []),
        ]);
        await tx.learningEnrolment.update({ where: { id: e.id }, data: { wfRequestId: sub.id } });
        notices = sub.notices;
      }
      await audit(tx, c, status === 'requested' ? 'learning.enrolment.requested' : 'learning.enrolled', 'learning_enrolment', e.id, { course: course.title, ...(bond ? { bond: true } : {}) });
      return { id: e.id, status: status === 'requested' ? 'Requested' : status === 'waitlisted' ? 'Waitlisted' : 'Enrolled' };
    });
    if (notices.length) await this.engine.send(ctx, notices);
    return out;
  }

  /**
   * The approval route for something I ask for: my manager, then L&D (learning.manage over me; the company's admins when
   * nobody holds it). Never the person themselves.
   */
  private async request(tx: Tx, c: CompanyContext, me: string, type: string, subjectType: string, subjectId: string, what: string, summary: { label: string; value: string }[]) {
    const today = todayIst();
    const person = await tx.employee.findFirstOrThrow({ where: { organizationId: c.organizationId, id: me }, select: { personId: true, givenName: true, familyName: true, preferredName: true } });
    let ld = (await holdersOf(tx, c.organizationId, 'learning.manage', me, today)).filter((u) => u !== c.userId);
    if (!ld.length) ld = (await tx.user.findMany({ where: { organizationId: c.organizationId, role: 'org_admin', status: 'active' }, select: { id: true }, take: 25 })).map((u) => u.id).filter((u) => u !== c.userId);
    if (!ld.length) throw new ConflictException('No one in L&D can approve training yet. Ask an admin to grant learning.manage.');
    const name = person.preferredName || [person.givenName, person.familyName].filter(Boolean).join(' ');
    return this.engine.submit(tx, c, {
      type,
      subjectType,
      subjectId,
      title: `${name}: ${what}`,
      summary,
      subjectPersonId: person.personId,
      requesterUserId: c.userId ?? null,
      raisedByUserId: c.userId ?? null,
      steps: [
        { name: 'Manager', approvers: [{ kind: 'manager' }], mode: 'any', selfApproval: 'never' },
        { name: 'L&D', approvers: [{ kind: 'users', userIds: ld.slice(0, 25) }], mode: 'any', selfApproval: 'never' },
      ],
      payload: {},
      payloadFields: [],
      fallbackUserIds: ld,
    });
  }

  /** LRN-06 external: a course or certification outside the catalogue, with its provider, fees and why it helps. */
  async external(ctx: TenantContext, dto: { title: string; provider: string; cost: number; reason: string; acceptBond?: boolean }) {
    let notices: Notice[] = [];
    const out = await this.run(ctx, async (tx, c) => {
      const me = await ownEmployee(tx, c);
      if (!me) throw new ForbiddenException('Only employees ask for training.');
      const bond = dto.cost > BOND_ABOVE;
      if (bond && !dto.acceptBond) throw new BadRequestException('Accept the training bond terms to continue.');
      const x = await tx.learningExternalRequest.create({ data: { organizationId: c.organizationId, employeeId: me, title: dto.title.trim(), provider: dto.provider.trim(), cost: dto.cost, reason: dto.reason.trim(), bondAcceptedAt: bond ? new Date() : null, createdBy: c.userId ?? null } });
      const sub = await this.request(tx, c, me, EXTERNAL_TYPE, 'learning_external_request', x.id, `${x.title} (external)`, [
        { label: 'Training', value: `${x.title}, ${x.provider}` },
        { label: 'Fees', value: `₹${dto.cost.toLocaleString('en-IN')}` },
        { label: 'Why', value: x.reason.slice(0, 300) },
        ...(bond ? [{ label: 'Training bond', value: '12 months, accepted' }] : []),
      ]);
      await tx.learningExternalRequest.update({ where: { id: x.id }, data: { wfRequestId: sub.id } });
      notices = sub.notices;
      await audit(tx, c, 'learning.external.requested', 'learning_external_request', x.id, { title: x.title, provider: x.provider, cost: dto.cost });
      return { id: x.id, status: 'Requested' };
    });
    if (notices.length) await this.engine.send(ctx, notices);
    return out;
  }

  private async externalDecided(tx: Tx, req: Prisma.WfRequestGetPayload<object>, outcome: 'approved' | 'rejected') {
    const org = req.organizationId;
    const x = await tx.learningExternalRequest.findFirst({ where: { organizationId: org, wfRequestId: req.id } });
    if (!x || x.status !== 'requested') return;
    await tx.learningExternalRequest.update({ where: { id: x.id }, data: { status: outcome === 'approved' ? 'approved' : 'declined', decidedAt: new Date() } });
    await audit(tx, { organizationId: org, isSuperAdmin: false, userId: null }, `learning.external.${outcome === 'approved' ? 'approved' : 'declined'}`, 'learning_external_request', x.id, {});
  }

  /** The approvals engine decided a request: approved enrols the person from today; refused leaves it declined. */
  private async decided(tx: Tx, req: Prisma.WfRequestGetPayload<object>, outcome: 'approved' | 'rejected') {
    const org = req.organizationId;
    const e = await tx.learningEnrolment.findFirst({ where: { organizationId: org, wfRequestId: req.id } });
    if (!e || e.status !== 'requested') return;
    const c: CompanyContext = { organizationId: org, isSuperAdmin: false, userId: null };
    // Approved for a session: a seat if one is free, else the waitlist (the session may have filled while it waited).
    const place = outcome === 'approved' && e.sessionId ? await placeInSession(tx, c, e.sessionId, e.courseId).catch(() => null) : null;
    await tx.learningEnrolment.update({ where: { id: e.id }, data: outcome === 'approved' ? { status: place?.status ?? 'enrolled', waitlistedAt: place?.waitlistedAt ?? null, dueOn: place?.dueOn ?? e.dueOn, assignedOn: asDate(todayIst()), version: { increment: 1 } } : { status: 'declined', version: { increment: 1 } } });
    await audit(tx, c, outcome === 'approved' ? 'learning.enrolment.approved' : 'learning.enrolment.declined', 'learning_enrolment', e.id, {});
  }

  /** LRN-02: my enrolment with the course outline, what is done, and the certificate once complete. */
  player(ctx: TenantContext, enrolmentId: string, origin?: string) {
    return this.run(ctx, async (tx, c) => {
      const e = await this.mine(tx, c, enrolmentId);
      const course = await tx.learningCourse.findFirstOrThrow({ where: { organizationId: c.organizationId, id: e.courseId } });
      const items = await tx.learningCourseItem.findMany({ where: { organizationId: c.organizationId, courseId: course.id }, orderBy: { position: 'asc' } });
      const done = new Set((await tx.learningItemProgress.findMany({ where: { organizationId: c.organizationId, enrolmentId: e.id } })).map((p) => p.itemId));
      const cert = await tx.learningCertificate.findUnique({ where: { enrolmentId: e.id } });
      const attempts = await tx.learningScormAttempt.findMany({ where: { organizationId: c.organizationId, enrolmentId: e.id } });
      // A package plays only while the enrolment is open, from the content origin, for the app page that asked.
      const app = appOrigin(origin);
      const content = contentOrigin();
      const playable = ['enrolled', 'in_progress', 'completed'].includes(e.status);
      // Answer 3310 (11): in a course done in order, an item opens once every item before it is done.
      const removed = await removedRefs(tx, c.organizationId, items);
      const locked = (i: (typeof items)[number]) => course.itemsInOrder && e.status !== 'completed' && items.some((x) => x.position < i.position && !done.has(x.id));
      const scorm = (i: (typeof items)[number]) => {
        if (i.kind !== 'scorm') return null;
        const shown = scormShown(i.scormVersion as ScormVersion, (attempts.find((a) => a.itemId === i.id)?.cmi ?? {}) as Record<string, string>);
        const token = playable && !locked(i) && app && content ? signToken({ o: c.organizationId, i: i.id, e: e.id, a: app, x: Date.now() + TOKEN_HOURS * 3600_000 }) : null;
        return { version: i.scormVersion, ...shown, launchUrl: token ? `${content}/api/v1/scorm/${token}/${encodePath(i.scormLaunch!)}` : null };
      };
      return {
        enrolment: { id: e.id, status: shownStatus({ status: e.status, dueOn: iso(e.dueOn) }, todayIst()), due: iso(e.dueOn), version: e.version },
        course: this.courseView(course, await this.company(tx, c)),
        items: items.map((i) => ({ id: i.id, title: i.title, kind: KIND_LABEL[i.kind], minutes: i.minutes, required: i.required, done: done.has(i.id), locked: locked(i), removed: removed.has(i.id), url: OPENS.has(i.kind) && !locked(i) && !removed.has(i.id) ? i.url : null, scorm: scorm(i) })),
        certificate: cert ? { id: cert.id, issued: iso(cert.issuedOn), expires: iso(cert.expiresOn) } : null,
        // Answer 3310 (15): a finished course may be rated once, while the company has course ratings on.
        canRate: e.status === 'completed' && (await settingFor(tx, c, 'learning.course_rating', ANY_ENTITY)) === 'on' && !(await tx.learningFeedback.count({ where: { organizationId: c.organizationId, enrolmentId: e.id, kind: 'course' } })),
      };
    });
  }

  private async mine(tx: Tx, c: CompanyContext, enrolmentId: string) {
    const me = await ownEmployee(tx, c);
    const e = me ? await tx.learningEnrolment.findFirst({ where: { organizationId: c.organizationId, id: enrolmentId, employeeId: me } }) : null;
    if (!e) throw new NotFoundException('No such enrolment.');
    return e;
  }

  /** An item done: the enrolment starts; with every required item done it completes and the certificate is issued. */
  markDone(ctx: TenantContext, enrolmentId: string, itemId: string) {
    return this.run(ctx, async (tx, c) => {
      const e = await this.mine(tx, c, enrolmentId);
      const item = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, id: itemId, courseId: e.courseId } });
      if (!item) throw new NotFoundException('No such item in this course.');
      if (item.kind === 'scorm') throw new BadRequestException('A SCORM package completes itself when you finish it in the player.');
      await this.inOrder(tx, c, e, item);
      return this.itemDone(tx, c, e, itemId);
    });
  }

  /** Answer 3310 (11): in a course with items in order, every earlier item is done first (a finished course is open). */
  private async inOrder(tx: Tx, c: CompanyContext, e: { id: string; courseId: string; status: string }, item: { id: string; position: number }) {
    if (e.status === 'completed') return;
    const course = await tx.learningCourse.findFirstOrThrow({ where: { organizationId: c.organizationId, id: e.courseId }, select: { itemsInOrder: true } });
    if (!course.itemsInOrder) return;
    const earlier = await tx.learningCourseItem.findMany({ where: { organizationId: c.organizationId, courseId: e.courseId, position: { lt: item.position } }, select: { id: true } });
    const done = await tx.learningItemProgress.count({ where: { organizationId: c.organizationId, enrolmentId: e.id, itemId: { in: earlier.map((x) => x.id) } } });
    if (done < earlier.length) throw new ConflictException('This course is done in order. Finish the items before this one first.');
  }

  /** The shared path of an item done (marked by the learner, or reported by a SCORM package): progress, then completion. */
  private async itemDone(tx: Tx, c: CompanyContext, e: Prisma.LearningEnrolmentGetPayload<object>, itemId: string) {
    if (e.status === 'completed') return { completed: true, certificateId: (await tx.learningCertificate.findUnique({ where: { enrolmentId: e.id } }))?.id ?? null };
    // Answer 3309: only an enrolled or started course makes progress; a declined, waitlisted, no-show, failed or cancelled
    // enrolment is never revived (and so never earns a certificate).
    if (!PROGRESSING.includes(e.status)) throw new ConflictException(NOT_OPEN[e.status] ?? 'This course is not open for you to work on.');
    await tx.learningItemProgress.upsert({ where: { enrolmentId_itemId: { enrolmentId: e.id, itemId } }, create: { organizationId: c.organizationId, enrolmentId: e.id, itemId }, update: {} });
    const required = await tx.learningCourseItem.findMany({ where: { organizationId: c.organizationId, courseId: e.courseId, required: true }, select: { id: true } });
    const done = await tx.learningItemProgress.count({ where: { organizationId: c.organizationId, enrolmentId: e.id, itemId: { in: required.map((r) => r.id) } } });
    // A classroom or virtual course completes only by attending its session (confirmed attendance), never by its items.
    const { type } = await tx.learningCourse.findFirstOrThrow({ where: { organizationId: c.organizationId, id: e.courseId }, select: { type: true } });
    if (type === 'self_paced' && required.length && done >= required.length) return { completed: true, certificateId: await this.completeIn(tx, c, e.id) };
    // Optimistic: one change at a time on the enrolment.
    const moved = await tx.learningEnrolment.updateMany({ where: { id: e.id, version: e.version, status: { in: PROGRESSING } }, data: { status: 'in_progress', startedAt: e.startedAt ?? new Date(), version: { increment: 1 } } });
    if (!moved.count) throw new ConflictException('This course changed. Reload it.');
    return { completed: false, certificateId: null };
  }

  /**
   * Answer 2781: a commit from a SCORM package (through the app's bridge): only the allowed cmi fields of its version
   * are kept (merged with what was saved); when the package says it is finished, the item is done the usual way.
   */
  scormSave(ctx: TenantContext, enrolmentId: string, itemId: string, input: unknown) {
    return this.run(ctx, async (tx, c) => {
      const e = await this.mine(tx, c, enrolmentId);
      if (!['enrolled', 'in_progress', 'completed'].includes(e.status)) throw new ConflictException('This course is not open for you to work on.');
      const item = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, id: itemId, courseId: e.courseId, kind: 'scorm' } });
      if (!item) throw new NotFoundException('No such package in this course.');
      await this.inOrder(tx, c, e, item);
      const version = item.scormVersion as ScormVersion;
      let clean: Record<string, string>;
      try {
        clean = cleanCmi(version, input);
      } catch (err) {
        if (err instanceof ScormRefused) throw new BadRequestException(err.message);
        throw err;
      }
      const key = { enrolmentId_itemId: { enrolmentId: e.id, itemId } };
      const before = ((await tx.learningScormAttempt.findUnique({ where: key }))?.cmi ?? {}) as Record<string, string>;
      const cmi = { ...before, ...clean };
      await tx.learningScormAttempt.upsert({ where: key, create: { organizationId: c.organizationId, enrolmentId: e.id, itemId, cmi }, update: { cmi, updatedAt: new Date() } });
      const shown = scormShown(version, cmi);
      if (scormDone(version, cmi) && !scormDone(version, before)) await audit(tx, c, 'learning.scorm.finished', 'learning_enrolment', e.id, { item: item.title, ...(shown.score ? { score: shown.score } : {}) });
      if (scormDone(version, cmi)) return { ...shown, ...(await this.itemDone(tx, c, e, itemId)) };
      // Started: the enrolment shows in progress, as when any item is done.
      if (e.status === 'enrolled') await tx.learningEnrolment.updateMany({ where: { id: e.id, version: e.version }, data: { status: 'in_progress', startedAt: e.startedAt ?? new Date(), version: { increment: 1 } } });
      return { ...shown, completed: e.status === 'completed', certificateId: null };
    });
  }

  /**
   * Answer 2781: one file of a package, for the content origin only, with a signed launch token that names the company,
   * the package and the enrolment. Never a file that has not passed the virus check. HTML pages get the run-time and
   * bridge first; `__yx/api.js` is that run-time with the learner's saved values.
   */
  async scormContent(token: string, path: string, host: string | undefined): Promise<{ status: number; body: Buffer | string; headers: Record<string, string> }> {
    const content = contentOrigin();
    const plain = (status: number, body: string) => ({ status, body, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    // Only on the content origin: on the app's own origin a package could reach the app's cookies and API.
    if (!content || !host || host.toLowerCase() !== new URL(content).host) return plain(404, 'Not found.');
    const t = readToken(token);
    if (!t) return plain(403, 'This link has expired. Open the course again.');
    return this.tenantPrisma.forTenant({ organizationId: t.o, isSuperAdmin: false }, async (tx) => {
      const item = await tx.learningCourseItem.findFirst({ where: { organizationId: t.o, id: t.i, kind: 'scorm' } });
      if (!item) return plain(404, 'Not found.');
      const version = item.scormVersion as ScormVersion;
      if (path === '__yx/api.js') {
        const e = await tx.learningEnrolment.findFirst({ where: { organizationId: t.o, id: t.e, courseId: item.courseId, status: { in: ['enrolled', 'in_progress', 'completed'] } } });
        if (!e) return plain(404, 'Not found.');
        const saved = ((await tx.learningScormAttempt.findUnique({ where: { enrolmentId_itemId: { enrolmentId: e.id, itemId: item.id } } }))?.cmi ?? {}) as Record<string, string>;
        const person = await tx.employee.findFirstOrThrow({ where: { organizationId: t.o, id: e.employeeId }, select: { givenName: true, familyName: true } });
        const runtime = await scormRuntime(version);
        const js = Buffer.concat([runtime, Buffer.from(bridgeScript(version, { item: item.id, app: t.a, cmi: startValues(version, saved, { id: e.id, name: [person.familyName, person.givenName].filter(Boolean).join(', ') }) }))]);
        return { status: 200, body: js, headers: { ...contentHeaders(content, t.a, 'text/javascript'), 'Cache-Control': 'no-store' } };
      }
      const row = await tx.learningScormFile.findUnique({ where: { itemId_path: { itemId: item.id, path } } });
      if (!row) return plain(404, 'Not found.');
      const file = await tx.file.findFirstOrThrow({ where: { organizationId: t.o, id: row.fileId } });
      if (file.scanStatus !== 'clean') return plain(403, file.scanStatus === 'infected' ? 'This file failed the virus check.' : 'This file is still being checked for viruses. Try again in a minute.');
      const data = await this.files.bytes(file);
      const mime = mimeOf(path);
      return { status: 200, body: mime === 'text/html' ? injectBridge(data, `/api/v1/scorm/${token}/__yx/api.js`) : data, headers: contentHeaders(content, t.a, mime) };
    });
  }

  /** Completes an enrolment (and issues the certificate when the course has one); sessions use it on confirmed attendance. */
  async completeIn(tx: Tx, c: CompanyContext, enrolmentId: string): Promise<string | null> {
    const today = todayIst();
    const e = await tx.learningEnrolment.findFirstOrThrow({ where: { organizationId: c.organizationId, id: enrolmentId } });
    const moved = await tx.learningEnrolment.updateMany({ where: { id: e.id, version: e.version, status: { in: ['enrolled', 'in_progress'] } }, data: { status: 'completed', startedAt: e.startedAt ?? new Date(), completedAt: new Date(), version: { increment: 1 } } });
    if (!moved.count) throw new ConflictException('This course changed. Reload it.');
    const course = await tx.learningCourse.findFirstOrThrow({ where: { organizationId: c.organizationId, id: e.courseId } });
    await audit(tx, c, 'learning.completed', 'learning_enrolment', e.id, { course: course.title });
    // LRN-15: the course's skills become suggestions for the person (or their manager) to confirm.
    await suggestFromCourse(tx, c, e, course);
    if (!course.certificate) return null;
    const person = await tx.employee.findFirstOrThrow({ where: { organizationId: c.organizationId, id: e.employeeId }, select: { givenName: true, familyName: true, preferredName: true } });
    const cert = await tx.learningCertificate.create({
      data: {
        organizationId: c.organizationId,
        enrolmentId: e.id,
        employeeId: e.employeeId,
        courseId: course.id,
        courseTitle: course.title,
        personName: [person.givenName, person.familyName].filter(Boolean).join(' '),
        issuedOn: asDate(today),
        expiresOn: course.certificateMonths ? asDate(addMonths(today, course.certificateMonths)) : null,
        verifyCode: verifyCode(),
      },
    });
    await audit(tx, c, 'learning.certificate.issued', 'learning_certificate', cert.id, { course: course.title });
    return cert.id;
  }

  /** The file of a PDF or video item: for someone enrolled in its course, or L&D. */
  itemFile(ctx: TenantContext, user: ScopeUser, itemId: string) {
    return this.viewer(user).then((v) =>
      this.run(ctx, async (tx, c) => {
        const item = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, id: itemId } });
        if (!item?.fileId) throw new NotFoundException('No such item.');
        const me = await ownEmployee(tx, c);
        const enrolled = me ? await tx.learningEnrolment.count({ where: { organizationId: c.organizationId, employeeId: me, courseId: item.courseId, status: { in: ['enrolled', 'in_progress', 'completed'] } } }) : 0;
        if (!enrolled && !(tenantWide(v, 'learning.manage') && !v.actingForOther)) throw new NotFoundException('No such item.');
        const file = await tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: item.fileId } });
        return { name: file.fileName, mime: file.mime, data: await this.files.bytes(file) };
      }),
    );
  }

  /** A certificate as a PDF: for its holder, L&D, or someone whose learning.report.view reaches the holder. */
  certificatePdf(ctx: TenantContext, user: ScopeUser, certificateId: string) {
    return this.viewer(user).then((v) =>
      this.run(ctx, async (tx, c) => {
        const cert = await tx.learningCertificate.findFirst({ where: { organizationId: c.organizationId, id: certificateId } });
        if (!cert) throw new NotFoundException('No such certificate.');
        const me = await ownEmployee(tx, c);
        if (cert.employeeId !== me) {
          const today = todayIst();
          const [row] = has(v, 'learning.report.view') && !v.actingForOther ? await tx.$queryRaw<{ ok: boolean }[]>`SELECT ${inScopeSql(c, v, 'learning.report.view', Prisma.sql`${cert.employeeId}::uuid`, Prisma.sql`${today}::date`, me)} AS ok` : [];
          const team = me ? (await tx.$queryRaw<{ ok: boolean }[]>`SELECT ${await implicitSql(tx, c, me, Prisma.sql`${cert.employeeId}::uuid`, Prisma.sql`${today}::date`)} AS ok`)[0]?.ok : false;
          if (!row?.ok && !team && !(tenantWide(v, 'learning.manage') && !v.actingForOther)) throw new NotFoundException('No such certificate.');
          await audit(tx, c, 'learning.certificate.viewed', 'learning_certificate', cert.id, {});
        }
        // Answer 3310 (16): the course's signatory, and the company logo while the company setting is on.
        const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: cert.courseId }, select: { signatoryName: true, signatoryTitle: true } });
        const org = await tx.organization.findUnique({ where: { id: c.organizationId }, select: { logoPath: true } });
        const logo = org?.logoPath && (await settingFor(tx, c, 'learning.certificate_logo', ANY_ENTITY)) === 'on' ? await this.blob.downloadToBuffer(org.logoPath).catch(() => null) : null;
        return { name: `${cert.courseTitle} - ${cert.personName}.pdf`.replace(/[\\/:*?"<>|]/g, ' '), data: await renderCertificate(cert, await this.company(tx, c), { signatory: course?.signatoryName ? { name: course.signatoryName, title: course.signatoryTitle } : null, logo }) };
      }),
    );
  }

  // ------------------------------------------------------------------------------------------ L&D: courses (LRN-03)

  /** Every course with its status, for the builder list. */
  courses(ctx: TenantContext, user: ScopeUser) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      return this.run(ctx, async (tx, c) => {
        const company = await this.company(tx, c);
        const rows = await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, status: { not: 'retired' } }, orderBy: { title: 'asc' } });
        const items = await tx.learningCourseItem.groupBy({ by: ['courseId'], where: { organizationId: c.organizationId, courseId: { in: rows.map((r) => r.id) } }, _count: { _all: true } });
        const learners = await tx.learningEnrolment.groupBy({ by: ['courseId'], where: { organizationId: c.organizationId, courseId: { in: rows.map((r) => r.id) }, status: { in: ['enrolled', 'in_progress', 'completed'] } }, _count: { _all: true } });
        return rows.map((r) => ({ ...this.courseView(r, company), items: items.find((i) => i.courseId === r.id)?._count._all ?? 0, learners: learners.find((i) => i.courseId === r.id)?._count._all ?? 0 }));
      });
    });
  }

  /** One course with its items, for the builder. */
  course(ctx: TenantContext, user: ScopeUser, courseId: string) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      return this.run(ctx, async (tx, c) => {
        const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId } });
        if (!course) throw new NotFoundException('No such course.');
        const items = await tx.learningCourseItem.findMany({ where: { organizationId: c.organizationId, courseId }, orderBy: { position: 'asc' } });
        const files = await tx.file.findMany({ where: { organizationId: c.organizationId, id: { in: items.flatMap((i) => (i.fileId ? [i.fileId] : [])) } }, select: { id: true, fileName: true, scanStatus: true } });
        const removed = await removedRefs(tx, c.organizationId, items);
        return {
          course: this.courseView(course, await this.company(tx, c)),
          items: items.map((i) => ({ id: i.id, title: i.title, kind: KIND_LABEL[i.kind], minutes: i.minutes, required: i.required, url: i.url, file: files.find((f) => f.id === i.fileId)?.fileName ?? null, scormVersion: i.scormVersion, removed: removed.has(i.id) })),
        };
      });
    });
  }

  createCourse(ctx: TenantContext, user: ScopeUser, dto: CourseInput) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      this.checkCourse(dto);
      return this.run(ctx, async (tx, c) => {
        try {
          // A new course without its own share takes the company's (learning.attendance_share, 75 by default).
          const share = dto.attendancePct ?? (Number(await settingFor(tx, c, 'learning.attendance_share', ANY_ENTITY)) || 75);
          const course = await tx.learningCourse.create({ data: { organizationId: c.organizationId, ...this.courseData(dto), category: await this.categoryOf(tx, c, dto.category), attendancePct: share, createdBy: c.userId ?? null } });
          await audit(tx, c, 'learning.course.created', 'learning_course', course.id, { title: course.title });
          return { id: course.id };
        } catch (e) {
          throw this.duplicate(e, dto.title);
        }
      });
    });
  }

  updateCourse(ctx: TenantContext, user: ScopeUser, courseId: string, dto: CourseInput & { version: number }) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      this.checkCourse(dto);
      return this.run(ctx, async (tx, c) => {
        try {
          const moved = await tx.learningCourse.updateMany({ where: { organizationId: c.organizationId, id: courseId, version: dto.version, status: { not: 'retired' } }, data: { ...this.courseData(dto), category: await this.categoryOf(tx, c, dto.category), updatedAt: new Date(), version: { increment: 1 } } });
          if (!moved.count) throw new ConflictException('Someone else changed this course. Reload it.');
        } catch (e) {
          throw this.duplicate(e, dto.title);
        }
        await audit(tx, c, 'learning.course.updated', 'learning_course', courseId, { title: dto.title });
        return { ok: true };
      });
    });
  }

  /** Answer 3300 (11): the category as the company spells it, or 400 when it is not on the company's list. */
  private async categoryOf(tx: Tx, c: CompanyContext, raw: string | null | undefined) {
    if (!raw?.trim()) return null;
    const list = (await companySetting(tx, c, 'learning.categories')).split(',').map((x) => x.trim()).filter(Boolean);
    const hit = list.find((x) => x.toLowerCase() === raw.trim().toLowerCase());
    if (!hit) throw new BadRequestException("Choose a category from your company's list (Settings › Learning).");
    return hit;
  }

  /** The company's course categories, for the course form and the catalogue filter. */
  categories(ctx: TenantContext) {
    return this.run(ctx, async (tx, c) => ({ categories: (await companySetting(tx, c, 'learning.categories')).split(',').map((x) => x.trim()).filter(Boolean) }));
  }

  private checkCourse(dto: CourseInput) {
    if (dto.source !== 'company' && !dto.provider?.trim()) throw new BadRequestException('Name the provider.');
    if (dto.certificate && dto.certificateMonths != null && (dto.certificateMonths < 1 || dto.certificateMonths > 120)) throw new BadRequestException('A certificate is valid for 1 to 120 months.');
    if (dto.signatoryTitle?.trim() && !dto.signatoryName?.trim()) throw new BadRequestException('Name the person who signs the certificate before their title.');
  }

  private courseData(dto: CourseInput) {
    return {
      title: dto.title.trim(),
      ...(dto.type ? { type: dto.type } : {}),
      ...(dto.attendancePct ? { attendancePct: dto.attendancePct } : {}),
      poshAwareness: Boolean(dto.poshAwareness),
      description: formatOnly(dto.description ?? null, { max: 2000, label: 'the description' })?.html ?? null,
      source: dto.source,
      provider: dto.source === 'company' ? null : dto.provider!.trim(),
      durationMinutes: dto.durationMinutes,
      cost: dto.cost,
      mandatory: dto.mandatory,
      needsApproval: dto.needsApproval,
      certificate: dto.certificate,
      certificateMonths: dto.certificate ? (dto.certificateMonths ?? null) : null,
      ...courseSkills(dto),
      ...(dto.itemsInOrder !== undefined ? { itemsInOrder: dto.itemsInOrder } : {}),
      ...(dto.inCatalogue !== undefined ? { inCatalogue: dto.inCatalogue } : {}),
      ...(dto.signatoryName !== undefined ? { signatoryName: dto.signatoryName?.trim() || null, signatoryTitle: (dto.signatoryName?.trim() && dto.signatoryTitle?.trim()) || null } : {}),
    };
  }

  private duplicate(e: unknown, title: string) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return new ConflictException(`A course called ${title} already exists.`);
    return e;
  }

  /** Answer 3310 (14): published help articles people can read (not agent-only) and published policies. */
  library(ctx: TenantContext, user: ScopeUser) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      return this.run(ctx, async (tx, c) => {
        const published = await tx.policyVersion.findMany({ where: { organizationId: c.organizationId, status: 'published' }, distinct: ['policyId'], select: { policyId: true } });
        const [articles, policies] = await Promise.all([
          tx.sdKbArticle.findMany({ where: { organizationId: c.organizationId, state: 'published', audience: { in: ['requesters', 'public'] }, translationOfId: null, deletedAt: null }, orderBy: { title: 'asc' }, take: 500, select: { id: true, title: true, number: true } }),
          tx.policyDocument.findMany({ where: { organizationId: c.organizationId, id: { in: published.map((p) => p.policyId) } }, orderBy: { title: 'asc' }, take: 500, select: { id: true, title: true } }),
        ]);
        return { articles: articles.map((a) => ({ id: a.id, title: `KB-${a.number} · ${a.title}` })), policies };
      });
    });
  }

  private addLibraryItem(ctx: TenantContext, courseId: string, dto: { title: string; kind: 'article' | 'policy'; minutes: number; required: boolean; refId?: string }, file?: unknown) {
    if (file || !dto.refId) throw new BadRequestException(dto.kind === 'article' ? 'Choose the help article.' : 'Choose the policy.');
    const refId = dto.refId;
    return this.run(ctx, async (tx, c) => {
      const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId, status: { not: 'retired' } } });
      if (!course) throw new NotFoundException('No such course.');
      // The learner opens it where they already read it: the Help centre, or My policies.
      const url =
        dto.kind === 'article'
          ? await tx.sdKbArticle.findFirst({ where: { organizationId: c.organizationId, id: refId, state: 'published', audience: { in: ['requesters', 'public'] }, deletedAt: null }, select: { number: true } }).then((a) => a && `/yx/desk/help?article=${a.number}`)
          : await tx.policyVersion.findFirst({ where: { organizationId: c.organizationId, policyId: refId, status: 'published' }, select: { policyId: true } }).then((p) => p && `/yx/desk/policies?policy=${p.policyId}`);
      if (!url) throw new BadRequestException(dto.kind === 'article' ? 'That help article is not published for employees.' : 'That policy has no published version.');
      const last = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, courseId }, orderBy: { position: 'desc' }, select: { position: true } });
      const item = await tx.learningCourseItem.create({ data: { organizationId: c.organizationId, courseId, position: (last?.position ?? 0) + 1, title: dto.title.trim(), kind: dto.kind, minutes: dto.minutes, required: dto.required, url, refId } });
      await audit(tx, c, 'learning.course.item_added', 'learning_course', courseId, { item: item.title, kind: dto.kind });
      return { id: item.id };
    });
  }

  /** A link item, or a PDF / MP4 video item with its file (stored and scanned like every upload). */
  addItem(ctx: TenantContext, user: ScopeUser, courseId: string, dto: { title: string; kind: 'pdf' | 'video' | 'link' | 'scorm' | 'article' | 'policy'; minutes: number; required: boolean; url?: string | null; refId?: string }, file?: { originalname: string; buffer: Buffer }) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      if (dto.kind === 'article' || dto.kind === 'policy') return this.addLibraryItem(ctx, courseId, { ...dto, kind: dto.kind }, file);
      if (dto.kind === 'scorm') {
        if (!file) throw new BadRequestException('Choose the SCORM zip to upload.');
        return this.addScorm(ctx, courseId, dto, file);
      }
      if (dto.kind === 'link' ? !dto.url || file : !file) throw new BadRequestException(dto.kind === 'link' ? 'Give the link address.' : 'Choose the file to upload.');
      if (dto.kind === 'link' && !/^https:\/\/[^\s]+$/i.test(dto.url!)) throw new BadRequestException('A link must start with https://.');
      let stored: string | null = null;
      return this.run(ctx, async (tx, c) => {
        const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId, status: { not: 'retired' } } });
        if (!course) throw new NotFoundException('No such course.');
        const last = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, courseId }, orderBy: { position: 'desc' }, select: { position: true } });
        const fileId = file && dto.kind !== 'link' ? (await this.files.storeIn(tx, c, { area: 'learning', name: file.originalname, data: file.buffer, allowedMime: [MIME[dto.kind as 'pdf' | 'video'].mime], maxMb: MIME[dto.kind as 'pdf' | 'video'].maxMb, via: 'staff' })).id : null;
        stored = fileId;
        const item = await tx.learningCourseItem.create({ data: { organizationId: c.organizationId, courseId, position: (last?.position ?? 0) + 1, title: dto.title.trim(), kind: dto.kind, minutes: dto.minutes, required: dto.required, fileId, url: dto.kind === 'link' ? dto.url!.trim() : null } });
        await audit(tx, c, 'learning.course.item_added', 'learning_course', courseId, { item: item.title, kind: dto.kind });
        return { id: item.id };
      }).then(async (out) => {
        if (stored) void this.files.scan(ctx.organizationId!, stored).catch(() => undefined);
        return out;
      });
    });
  }

  /**
   * Answer 2781: a SCORM zip as an item. Checked against the company's limits (size, unzipped size, file count, ratio,
   * no path escapes or links), the manifest read for the version and launch file, every file stored and virus-checked
   * on its own (the zip too). Files are stored before the short transaction that records them.
   */
  private async addScorm(ctx: TenantContext, courseId: string, dto: { title: string; minutes: number; required: boolean }, file: { originalname: string; buffer: Buffer }) {
    const limits = await this.run(ctx, async (tx, c) => {
      if (!(await tx.learningCourse.count({ where: { organizationId: c.organizationId, id: courseId, status: { not: 'retired' } } }))) throw new NotFoundException('No such course.');
      const out = { ...DEFAULT_LIMITS };
      for (const [k, key] of Object.entries(SCORM_SETTINGS) as [keyof typeof SCORM_SETTINGS, string][]) out[k] = Number(await settingFor(tx, c, key, ANY_ENTITY)) || DEFAULT_LIMITS[k];
      out.maxZipMb = Math.min(out.maxZipMb, MAX_ZIP_MB);
      return out;
    });
    const refused = (err: unknown) => (err instanceof ScormRefused ? new BadRequestException({ statusCode: 400, code: 'FILE_REFUSED', message: `${file.originalname} was not added. ${err.message}` }) : err);
    const c0 = { organizationId: ctx.organizationId!, isSuperAdmin: false, userId: ctx.userId ?? null } as CompanyContext;
    const rows: Awaited<ReturnType<FilesService['putExtracted']>>[] = [];
    const paths: string[] = [];
    let version: ScormVersion;
    let launch: string;
    try {
      const pkg = await unpackScorm(file.buffer, limits);
      ({ version, launch } = pkg);
      for (const f of pkg.files) {
        rows.push(await this.files.putExtracted(c0, { area: 'learning', name: f.path, data: await f.read(), mime: mimeOf(f.path), via: 'staff' }));
        paths.push(f.path);
      }
    } catch (err) {
      throw refused(err);
    }
    let zipId = '';
    const out = await this.run(
      ctx,
      async (tx, c) => {
        const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId, status: { not: 'retired' } } });
        if (!course) throw new NotFoundException('No such course.');
        zipId = (await this.files.storeIn(tx, c, { area: 'learning', name: file.originalname, data: file.buffer, allowedMime: ['application/zip'], maxMb: limits.maxZipMb, via: 'staff' })).id;
        await tx.file.createMany({ data: rows });
        const last = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, courseId }, orderBy: { position: 'desc' }, select: { position: true } });
        const item = await tx.learningCourseItem.create({ data: { organizationId: c.organizationId, courseId, position: (last?.position ?? 0) + 1, title: dto.title.trim(), kind: 'scorm', minutes: dto.minutes, required: dto.required, fileId: zipId, scormVersion: version, scormLaunch: launch } });
        await tx.learningScormFile.createMany({ data: rows.map((r, n) => ({ organizationId: c.organizationId, itemId: item.id, path: paths[n], fileId: r.id })) });
        await audit(tx, c, 'learning.course.item_added', 'learning_course', courseId, { item: item.title, kind: 'scorm', version, files: rows.length });
        return { id: item.id, version, files: rows.length };
      },
      { timeout: 60_000 },
    );
    // Scanned one at a time after the commit; until each is clean it is never served (the hourly sweep retries).
    void (async () => {
      for (const id of [zipId, ...rows.map((r) => r.id)]) await this.files.scan(ctx.organizationId!, id).catch(() => undefined);
    })();
    return out;
  }

  /** Required or not, the title and minutes, or one place up or down. */
  updateItem(ctx: TenantContext, user: ScopeUser, courseId: string, itemId: string, dto: { required?: boolean; title?: string; minutes?: number; move?: 'up' | 'down' }) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      return this.run(ctx, async (tx, c) => {
        const items = await tx.learningCourseItem.findMany({ where: { organizationId: c.organizationId, courseId }, orderBy: { position: 'asc' } });
        const i = items.findIndex((x) => x.id === itemId);
        if (i < 0) throw new NotFoundException('No such item.');
        if (dto.move) {
          const j = dto.move === 'up' ? i - 1 : i + 1;
          if (j < 0 || j >= items.length) return { ok: true };
          await tx.learningCourseItem.update({ where: { id: items[i].id }, data: { position: items[j].position } });
          await tx.learningCourseItem.update({ where: { id: items[j].id }, data: { position: items[i].position } });
        } else {
          await tx.learningCourseItem.update({ where: { id: itemId }, data: { ...(dto.required !== undefined ? { required: dto.required } : {}), ...(dto.title ? { title: dto.title.trim() } : {}), ...(dto.minutes !== undefined ? { minutes: dto.minutes } : {}) } });
        }
        await audit(tx, c, 'learning.course.item_changed', 'learning_course', courseId, { item: items[i].title, ...dto });
        return { ok: true };
      });
    });
  }

  /** An item can go while nobody has done it; after that it stays (completions point to it). */
  removeItem(ctx: TenantContext, user: ScopeUser, courseId: string, itemId: string) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      return this.run(ctx, async (tx, c) => {
        const item = await tx.learningCourseItem.findFirst({ where: { organizationId: c.organizationId, courseId, id: itemId } });
        if (!item) throw new NotFoundException('No such item.');
        if (await tx.learningItemProgress.count({ where: { organizationId: c.organizationId, itemId } })) throw new ConflictException(`${item.title} has been done by learners, so it stays. Make it optional instead.`);
        await tx.learningCourseItem.delete({ where: { id: itemId } });
        await audit(tx, c, 'learning.course.item_removed', 'learning_course', courseId, { item: item.title });
        return { ok: true };
      });
    });
  }

  /** Publish: the course needs a required item so completion can be checked (LRN-03). Retire: off the catalogue. */
  setStatus(ctx: TenantContext, user: ScopeUser, courseId: string, status: 'published' | 'retired', version: number) {
    return this.viewer(user).then((v) => {
      this.manager(v);
      return this.run(ctx, async (tx, c) => {
        const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId } });
        if (!course) throw new NotFoundException('No such course.');
        const sessions = course.type === 'classroom' || course.type === 'virtual';
        if (status === 'published' && !sessions && !(await tx.learningCourseItem.count({ where: { organizationId: c.organizationId, courseId, required: true } }))) throw new BadRequestException('Mark at least one item as required before publishing.');
        if (status === 'retired' && (await tx.learningRule.count({ where: { organizationId: c.organizationId, courseId, active: true } }))) throw new ConflictException('An active assignment rule uses this course. Pause the rule first.');
        const moved = await tx.learningCourse.updateMany({ where: { id: courseId, version }, data: { status, updatedAt: new Date(), version: { increment: 1 } } });
        if (!moved.count) throw new ConflictException('Someone else changed this course. Reload it.');
        await audit(tx, c, `learning.course.${status}`, 'learning_course', courseId, { title: course.title });
        return { ok: true };
      });
    });
  }
}

/** scorm-again's browser build (it sets window.Scorm12API / Scorm2004API), read once. */
const RUNTIME = new Map<ScormVersion, Buffer>();
async function scormRuntime(version: ScormVersion) {
  if (!RUNTIME.has(version)) {
    // The package's own folder (its exports hide dist/ and package.json): up from its entry file to the folder named after it.
    let root = dirname(require.resolve('scorm-again'));
    while (basename(root) !== 'scorm-again' && dirname(root) !== root) root = dirname(root);
    RUNTIME.set(version, await readFile(join(root, 'dist', version === '1.2' ? 'scorm12.min.js' : 'scorm2004.min.js')));
  }
  return RUNTIME.get(version)!;
}

/** The app page's origin (the request's Origin) when it is one of the app's own; else the web origin. */
function appOrigin(origin: string | undefined, env = process.env): string | null {
  const pattern = companyOriginPattern(env.YX_BASE_DOMAIN);
  if (origin && (origin === env.WEB_ORIGIN || pattern?.test(origin))) return origin;
  return env.WEB_ORIGIN ? new URL(env.WEB_ORIGIN).origin : null;
}
/** A launch path as a URL path: each part encoded, the query string kept. */
function encodePath(p: string) {
  const q = p.indexOf('?');
  const path = q < 0 ? p : p.slice(0, q);
  return path.split('/').map(encodeURIComponent).join('/') + (q < 0 ? '' : p.slice(q));
}

const SOURCE_LABEL: Record<string, string> = { rule: 'Assigned by rule', renewal: 'Assigned by rule', self: 'Self', nominated: 'Nominated', assigned: 'Assigned' };

/** The certificate: company, the person, the course, when and until when, and the public verify code. */
function renderCertificate(cert: Prisma.LearningCertificateGetPayload<object>, company: string, extra: { signatory: { name: string; title: string | null } | null; logo: Buffer | null } = { signatory: null, logo: null }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 60, info: { Title: `${cert.courseTitle}: ${cert.personName}` } });
    const out: Buffer[] = [];
    doc.on('data', (b: Buffer) => out.push(b)).on('end', () => resolve(Buffer.concat(out))).on('error', reject);
    const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    if (extra.logo) {
      try {
        doc.image(extra.logo, (doc.page.width - 120) / 2, 30, { fit: [120, 48], align: 'center' });
        doc.y = 90;
      } catch {
        // A logo pdfkit can't read (not PNG or JPEG) is left out rather than failing the certificate.
      }
    }
    doc.fontSize(14).fillColor('#555').text(company, { align: 'center' }).moveDown(1.5);
    doc.fontSize(30).fillColor('#111').text('Certificate of completion', { align: 'center' }).moveDown(1);
    doc.fontSize(14).fillColor('#555').text('This certifies that', { align: 'center' }).moveDown(0.5);
    doc.fontSize(24).fillColor('#111').text(cert.personName, { align: 'center' }).moveDown(0.5);
    doc.fontSize(14).fillColor('#555').text('completed', { align: 'center' }).moveDown(0.5);
    doc.fontSize(20).fillColor('#111').text(cert.courseTitle, { align: 'center' }).moveDown(1.5);
    doc.fontSize(12).fillColor('#333').text(`Issued on ${day(cert.issuedOn)}${cert.expiresOn ? ` · valid until ${day(cert.expiresOn)}` : ''}`, { align: 'center' }).moveDown(2);
    if (extra.signatory) {
      doc.fontSize(13).fillColor('#111').text(extra.signatory.name, { align: 'center' });
      if (extra.signatory.title) doc.fontSize(11).fillColor('#555').text(extra.signatory.title, { align: 'center' });
      doc.moveDown(1.5);
    }
    doc.fontSize(10).fillColor('#555').text(`Check this certificate: ${verifyLink(cert.verifyCode)} (code ${cert.verifyCode})`, { align: 'center' });
    doc.end();
  });
}
