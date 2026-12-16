import { ownGroupIds } from '../user-groups/group-rules';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { Prisma } from '@prisma/client';
import { ScopeUser, buildViewer, implicitSql, tenantWide } from '../access/scope';
import { holdersOf } from '../time/time-core';
import { NotificationsService } from '../notifications/notifications.service';
import { ANY_ENTITY, JobToday, LEARNING_KEYS, asDate, iso, jobsToday, ownEmployee } from './learning-core';
import { settingFor } from '../people/probation';
import { LearningFeedbackService } from './learning-feedback.service';
import { ReminderKind, addDays, covers, reminderDue, ruleEnrols } from './learning-rules';

// LRN-07 Assignment rules: who must complete a course, by when, how often. A rule is checked when it is saved and
// every day (the daily check also enrols people who joined, transferred or changed role since: their job today is
// what counts). Reminders 7 and 2 days before the due date; the manager is told the day after it is missed, then the
// people with learning.report.view over the person after 7 days. Each reminder goes once per enrolment.

export interface RuleInput {
  name: string;
  courseId?: string | null;
  /** Answer 3300 (11): assign a plan instead of one course (its steps' own due days; once). */
  planId?: string | null;
  legalEntityIds: string[];
  locationIds: string[];
  departmentIds: string[];
  designation?: string | null;
  groupIds?: string[];
  dueDays: number;
  repeatMonths: 0 | 12 | 24;
  active: boolean;
}

const SUPER = { organizationId: null, isSuperAdmin: true };

/** Answer 3300 (11): a plan's steps, in order. */
export interface PlanStep {
  courseId: string;
  dueDays: number;
}
export interface PlanInput {
  name: string;
  steps: PlanStep[];
  active: boolean;
}
const stepsOf = (json: unknown) => json as PlanStep[];

@Injectable()
export class LearningAssignService {
  private readonly logger = new Logger(LearningAssignService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
    private readonly feedback: LearningFeedbackService,
  ) {}

  private async manager(user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, LEARNING_KEYS);
    if (!tenantWide(v, 'learning.manage') || v.actingForOther) throw new ForbiddenException('Assignment rules need learning.manage.');
  }

  /**
   * Answers 3324 (1) and 3310 (13): named people get a published course with a day to complete it by, audited, and
   * each is told. L&D (learning.manage) assigns anyone; a manager assigns only their own team, while the company
   * setting learning.managers_assign is on (the default). Someone with the course still open is left as they are.
   * The enrolments count in the same reports and reminders as rule assignments.
   */
  async assignPeople(ctx: TenantContext, user: ScopeUser, courseId: string, dto: { employeeIds: string[]; dueOn: string }) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, LEARNING_KEYS);
    if (v.actingForOther) throw new ForbiddenException('Assign courses as yourself.');
    const ld = tenantWide(v, 'learning.manage');
    const today = todayIst();
    const due = dto.dueOn.slice(0, 10);
    if (Number.isNaN(Date.parse(`${due}T00:00:00Z`)) || new Date(`${due}T00:00:00Z`).toISOString().slice(0, 10) !== due) throw new BadRequestException('Choose a real date to complete by.');
    if (due <= today) throw new BadRequestException('Choose a day after today to complete by.');
    if (due > addDays(today, 365)) throw new BadRequestException('Choose a day within a year.');
    const ids = [...new Set(dto.employeeIds)];
    const told: { to: string; text: string; id: string }[] = [];
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!ld) {
        if ((await settingFor(tx, c, 'learning.managers_assign', ANY_ENTITY)) !== 'on') throw new ForbiddenException('Managers can’t assign courses in your company. L&D assigns them.');
        const me = await ownEmployee(tx, c);
        if (!me) throw new ForbiddenException('Assigning courses is for managers and L&D.');
        const team = new Set((await tx.$queryRaw<{ id: string }[]>`SELECT e.id::text FROM employees e WHERE e.organization_id = ${c.organizationId}::uuid AND e.id <> ${me}::uuid AND e.id = ANY(${ids}::uuid[]) AND ${await implicitSql(tx, c, me, Prisma.sql`e.id`, Prisma.sql`${today}::date`)}`).map((r) => r.id));
        if (ids.some((x) => !team.has(x))) throw new ForbiddenException('You can assign courses only to people in your team.');
      }
      const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: courseId, status: 'published' } });
      if (!course) throw new NotFoundException('No such course.');
      const found = new Map((await jobsToday(tx, c, today, ids)).map((j) => [j.employeeId, j]));
      if (ids.some((x) => !found.has(x))) throw new BadRequestException('Choose people who work here today.');
      const open = new Set((await tx.learningEnrolment.findMany({ where: { organizationId: c.organizationId, courseId, employeeId: { in: ids }, status: { in: ['requested', 'enrolled', 'in_progress'] } }, select: { employeeId: true } })).map((e) => e.employeeId));
      const result: { name: string; result: string }[] = [];
      for (const id of ids) {
        const p = found.get(id)!;
        if (open.has(id)) {
          result.push({ name: p.name, result: 'Already enrolled' });
          continue;
        }
        const e = await tx.learningEnrolment.create({ data: { organizationId: c.organizationId, employeeId: id, courseId, source: 'assigned', assignedOn: asDate(today), dueOn: asDate(due), status: 'enrolled', createdBy: c.userId ?? null } });
        result.push({ name: p.name, result: 'Assigned' });
        if (p.userId) told.push({ to: p.userId, id: e.id, text: `${course.title} was assigned to you, to complete by ${new Date(`${due}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}` });
      }
      await audit(tx, c, 'learning.assigned', 'learning_course', courseId, { people: ids.length, assigned: told.length, dueOn: due, by: ld ? 'ld' : 'manager' });
      return { result };
    });
    for (const t of told) await this.notifications.notifySystem({ organizationId: ctx.organizationId as string, isSuperAdmin: false }, [t.to], 'learning.assigned', { entityType: 'learning', entityId: t.id, contextText: t.text, linkPath: `/yx/learning/enrolments/${t.id}` }, { subject: t.text, html: `<p>${t.text}.</p>` }).catch(() => undefined);
    return out;
  }

  /** Every rule with its course, who it covers in words, and how many people match today. */
  async list(ctx: TenantContext, user: ScopeUser) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rules = await tx.learningRule.findMany({ where: { organizationId: c.organizationId }, orderBy: { createdAt: 'asc' } });
      const today = todayIst();
      const jobs = await jobsToday(tx, c, today);
      const courses = await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: rules.map((r) => r.courseId) } }, select: { id: true, title: true } });
      const plans = await tx.learningPlan.findMany({ where: { organizationId: c.organizationId, id: { in: rules.flatMap((r) => (r.planId ? [r.planId] : [])) } }, select: { id: true, name: true } });
      const names = await this.placeNames(tx, c);
      return rules.map((r) => ({
        id: r.id,
        name: r.name,
        courseId: r.planId ? null : r.courseId,
        planId: r.planId,
        course: r.planId ? `Plan: ${plans.find((x) => x.id === r.planId)?.name ?? ''}` : (courses.find((x) => x.id === r.courseId)?.title ?? ''),
        legalEntityIds: r.legalEntityIds,
        locationIds: r.locationIds,
        departmentIds: r.departmentIds,
        designation: r.designation,
        groupIds: r.groupIds,
        population: this.population(r, names),
        dueDays: r.dueDays,
        repeatMonths: r.repeatMonths,
        matches: jobs.filter((j) => covers(r, j)).length,
        active: r.active,
        version: r.version,
      }));
    });
  }

  private async placeNames(tx: Tx, c: CompanyContext) {
    const org = { organizationId: c.organizationId };
    const [entities, locations, departments, groups] = await Promise.all([
      tx.legalEntity.findMany({ where: org, select: { id: true, name: true } }),
      tx.location.findMany({ where: org, select: { id: true, name: true } }),
      tx.department.findMany({ where: org, select: { id: true, name: true } }),
      tx.userGroup.findMany({ where: org, select: { id: true, name: true } }),
    ]);
    return new Map([...entities, ...locations, ...departments, ...groups].map((x) => [x.id, x.name]));
  }

  /** "Hosur plant · Operations, Quality · designation has 'operator'" or "Everyone". */
  private population(r: { legalEntityIds: string[]; locationIds: string[]; departmentIds: string[]; designation: string | null; groupIds?: string[] }, names: Map<string, string>) {
    const part = (ids: string[]) => ids.map((id) => names.get(id) ?? 'Unknown').join(', ');
    const parts = [part(r.legalEntityIds), part(r.locationIds), part(r.departmentIds), r.designation ? `designation has "${r.designation}"` : '', r.groupIds?.length ? `in ${part(r.groupIds)}` : ''].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'Everyone';
  }

  /** What saving a rule would do today: who matches and who would be enrolled now. */
  async preview(ctx: TenantContext, user: ScopeUser, dto: RuleInput) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const steps = await this.checkRule(tx, c, dto);
      const today = todayIst();
      const jobs = (await jobsToday(tx, c, today)).filter((j) => covers({ ...dto, designation: dto.designation ?? null }, j));
      // A plan: whoever still needs any of its courses.
      const who = new Set<string>();
      for (const s of steps) for (const p of await this.plan(tx, c, s.courseId, { dueDays: s.dueDays, repeatMonths: dto.planId ? 0 : dto.repeatMonths }, jobs, today)) who.add(p.employeeId);
      return { matches: jobs.length, toEnrol: who.size, people: jobs.slice(0, 50).map((j) => j.name) };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: RuleInput) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const steps = await this.checkRule(tx, c, dto);
      const rule = await tx.learningRule.create({ data: { organizationId: c.organizationId, ...this.data(dto, steps), createdBy: c.userId ?? null } });
      await audit(tx, c, 'learning.rule.created', 'learning_rule', rule.id, { name: rule.name });
      const enrolled = rule.active ? await this.applyRule(tx, c, rule.id, todayIst()) : 0;
      return { id: rule.id, enrolled };
    });
  }

  async update(ctx: TenantContext, user: ScopeUser, ruleId: string, dto: RuleInput & { version: number }) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await tx.learningRule.count({ where: { organizationId: c.organizationId, id: ruleId } }))) throw new NotFoundException('No such rule.');
      const steps = await this.checkRule(tx, c, dto);
      const moved = await tx.learningRule.updateMany({ where: { organizationId: c.organizationId, id: ruleId, version: dto.version }, data: { ...this.data(dto, steps), updatedAt: new Date(), version: { increment: 1 } } });
      if (!moved.count) throw new ConflictException('Someone else changed this rule. Reload it.');
      await audit(tx, c, 'learning.rule.updated', 'learning_rule', ruleId, { name: dto.name, active: dto.active });
      // Changing a rule never takes away enrolments already made; it enrols whoever newly matches.
      return { id: ruleId, enrolled: dto.active ? await this.applyRule(tx, c, ruleId, todayIst()) : 0 };
    });
  }

  private data(dto: RuleInput, steps: PlanStep[]) {
    // A plan rule keeps the plan's first course (the column needs one) and runs once: renewals are per course.
    return { name: dto.name.trim(), courseId: steps[0]!.courseId, planId: dto.planId ?? null, legalEntityIds: [...new Set(dto.legalEntityIds)], locationIds: [...new Set(dto.locationIds)], departmentIds: [...new Set(dto.departmentIds)], designation: dto.designation?.trim() || null, groupIds: [...new Set(dto.groupIds ?? [])], dueDays: dto.dueDays, repeatMonths: dto.repeatMonths, active: dto.active, ...(dto.planId ? { repeatMonths: 0, dueDays: steps.at(-1)!.dueDays } : {}) };
  }

  /** The courses the rule assigns: its one course, or its plan's steps in order. */
  private async checkRule(tx: Tx, c: CompanyContext, dto: RuleInput): Promise<PlanStep[]> {
    if (Boolean(dto.planId) === Boolean(dto.courseId)) throw new BadRequestException('Choose a course or a plan.');
    let steps: PlanStep[];
    if (dto.planId) {
      const p = await tx.learningPlan.findFirst({ where: { organizationId: c.organizationId, id: dto.planId } });
      if (!p) throw new BadRequestException('Choose a plan of this company.');
      if (dto.active && !p.active) throw new BadRequestException('Turn the plan on before an active rule assigns it.');
      steps = stepsOf(p.steps);
    } else {
      const course = await tx.learningCourse.findFirst({ where: { organizationId: c.organizationId, id: dto.courseId! }, select: { status: true } });
      if (!course) throw new BadRequestException('Choose a course of this company.');
      if (dto.active && course.status !== 'published') throw new BadRequestException('Publish the course before an active rule assigns it.');
      steps = [{ courseId: dto.courseId!, dueDays: dto.dueDays }];
    }
    await ownGroupIds(tx, c.organizationId, dto.groupIds);
    const org = { organizationId: c.organizationId };
    const [e, l, d] = await Promise.all([
      tx.legalEntity.count({ where: { ...org, id: { in: dto.legalEntityIds } } }),
      tx.location.count({ where: { ...org, id: { in: dto.locationIds } } }),
      tx.department.count({ where: { ...org, id: { in: dto.departmentIds } } }),
    ]);
    if (e !== new Set(dto.legalEntityIds).size || l !== new Set(dto.locationIds).size || d !== new Set(dto.departmentIds).size) throw new BadRequestException('Choose entities, locations and departments of this company.');
    return steps;
  }

  /** Who among `jobs` the rule enrols today, with the due date and whether it is a renewal. */
  private async plan(tx: Tx, c: CompanyContext, courseId: string, rule: { dueDays: number; repeatMonths: number }, jobs: JobToday[], today: string) {
    if (!jobs.length) return [];
    const ids = jobs.map((j) => j.employeeId);
    const enrolments = await tx.learningEnrolment.findMany({ where: { organizationId: c.organizationId, courseId, employeeId: { in: ids }, status: { in: ['requested', 'enrolled', 'in_progress', 'completed'] } }, select: { employeeId: true, status: true, completedAt: true } });
    return jobs.flatMap((j) => {
      const mine = enrolments.filter((x) => x.employeeId === j.employeeId);
      const open = mine.some((x) => x.status !== 'completed');
      const lastCompleted = mine.map((x) => iso(x.completedAt)).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
      const r = ruleEnrols({ today, dueDays: rule.dueDays, repeatMonths: rule.repeatMonths, open, lastCompleted });
      return r.enrol ? [{ employeeId: j.employeeId, dueOn: r.dueOn, renewal: r.renewal }] : [];
    });
  }

  /** Enrols whoever the rule covers and needs it today. Returns how many were enrolled. */
  private async applyRule(tx: Tx, c: CompanyContext, ruleId: string, today: string): Promise<number> {
    const rule = await tx.learningRule.findFirst({ where: { organizationId: c.organizationId, id: ruleId, active: true } });
    if (!rule) return 0;
    // Answer 3300 (11): a plan rule enrols each step's course (each due its own days after today), in order.
    const planRow = rule.planId ? await tx.learningPlan.findFirst({ where: { organizationId: c.organizationId, id: rule.planId, active: true } }) : null;
    if (rule.planId && !planRow) return 0;
    const steps = planRow ? stepsOf(planRow.steps) : [{ courseId: rule.courseId, dueDays: rule.dueDays }];
    const live = new Set((await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: steps.map((s) => s.courseId) }, status: 'published' }, select: { id: true } })).map((x) => x.id));
    const jobs = (await jobsToday(tx, c, today)).filter((j) => covers(rule, j));
    let count = 0;
    for (const [i, s] of steps.entries()) {
      if (!live.has(s.courseId)) continue;
      const plan = await this.plan(tx, c, s.courseId, { dueDays: s.dueDays, repeatMonths: planRow ? 0 : rule.repeatMonths }, jobs, today);
      if (!plan.length) continue;
      const made = await tx.learningEnrolment.createMany({
        data: plan.map((p) => ({ organizationId: c.organizationId, employeeId: p.employeeId, courseId: s.courseId, source: p.renewal ? 'renewal' : 'rule', ruleId: rule.id, assignedOn: asDate(today), dueOn: asDate(p.dueOn), status: 'enrolled', ...(planRow ? { planId: planRow.id, planStep: i + 1 } : {}) })),
        skipDuplicates: true,
      });
      count += made.count;
    }
    if (count) await audit(tx, c, 'learning.rule.applied', 'learning_rule', rule.id, { enrolled: count, ...(planRow ? { planId: planRow.id } : {}) });
    return count;
  }

  // ------------------------------------------------------------------ answer 3300 (11): learning plans

  /** Every plan with its steps (course titles) and how many rules assign it. */
  async plans(ctx: TenantContext, user: ScopeUser) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.learningPlan.findMany({ where: { organizationId: c.organizationId }, orderBy: { name: 'asc' } });
      const ids = [...new Set(rows.flatMap((p) => stepsOf(p.steps).map((s) => s.courseId)))];
      const titles = new Map((await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: ids } }, select: { id: true, title: true } })).map((x) => [x.id, x.title]));
      const rules = await tx.learningRule.groupBy({ by: ['planId'], where: { organizationId: c.organizationId, planId: { in: rows.map((p) => p.id) } }, _count: { _all: true } });
      return rows.map((p) => ({
        id: p.id,
        name: p.name,
        active: p.active,
        version: p.version,
        steps: stepsOf(p.steps).map((s) => ({ ...s, course: titles.get(s.courseId) ?? '' })),
        rules: rules.find((r) => r.planId === p.id)?._count._all ?? 0,
      }));
    });
  }

  private async checkPlan(tx: Tx, c: CompanyContext, dto: PlanInput) {
    const ids = dto.steps.map((s) => s.courseId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each course appears once in a plan.');
    // Ordered: a later step is never due before an earlier one.
    if (dto.steps.some((s, i) => i > 0 && s.dueDays < dto.steps[i - 1]!.dueDays)) throw new BadRequestException('Each step is due on or after the step before it.');
    const courses = await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: ids } }, select: { id: true, status: true } });
    if (courses.length !== ids.length) throw new BadRequestException('Choose courses of this company.');
    if (dto.active && courses.some((x) => x.status !== 'published')) throw new BadRequestException('Publish every course in the plan before turning it on.');
  }

  async createPlan(ctx: TenantContext, user: ScopeUser, dto: PlanInput) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.checkPlan(tx, c, dto);
      try {
        const p = await tx.learningPlan.create({ data: { organizationId: c.organizationId, name: dto.name.trim(), steps: dto.steps.map((s) => ({ courseId: s.courseId, dueDays: s.dueDays })), active: dto.active, createdBy: c.userId ?? null } });
        await audit(tx, c, 'learning.plan.created', 'learning_plan', p.id, { name: p.name, steps: dto.steps.length });
        return { id: p.id };
      } catch (e) {
        if ((e as { code?: string }).code === 'P2002') throw new ConflictException(`A plan called ${dto.name.trim()} already exists.`);
        throw e;
      }
    });
  }

  /** Changing a plan never takes away enrolments it made; rules that assign it enrol newly added steps. */
  async updatePlan(ctx: TenantContext, user: ScopeUser, planId: string, dto: PlanInput & { version: number }) {
    await this.manager(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await tx.learningPlan.count({ where: { organizationId: c.organizationId, id: planId } }))) throw new NotFoundException('No such plan.');
      await this.checkPlan(tx, c, dto);
      const moved = await tx.learningPlan.updateMany({ where: { organizationId: c.organizationId, id: planId, version: dto.version }, data: { name: dto.name.trim(), steps: dto.steps.map((s) => ({ courseId: s.courseId, dueDays: s.dueDays })), active: dto.active, updatedAt: new Date(), version: { increment: 1 } } });
      if (!moved.count) throw new ConflictException('Someone else changed this plan. Reload it.');
      // Keep each plan rule's first course in step with the plan.
      await tx.learningRule.updateMany({ where: { organizationId: c.organizationId, planId }, data: { courseId: dto.steps[0]!.courseId, dueDays: dto.steps.at(-1)!.dueDays } });
      await audit(tx, c, 'learning.plan.updated', 'learning_plan', planId, { name: dto.name.trim(), steps: dto.steps.length, active: dto.active });
      let enrolled = 0;
      if (dto.active) for (const r of await tx.learningRule.findMany({ where: { organizationId: c.organizationId, planId, active: true }, select: { id: true } })) enrolled += await this.applyRule(tx, c, r.id, todayIst());
      return { id: planId, enrolled };
    });
  }

  /** The daily check: every company's active rules, then the reminders. */
  async sweep(): Promise<{ enrolled: number; reminded: number; checks: number; ratings: number; notStarted: number }> {
    const today = todayIst();
    const orgs = await this.tenantPrisma.forTenant(SUPER, (tx) => tx.learningRule.findMany({ where: { active: true }, distinct: ['organizationId'], select: { organizationId: true } }));
    let enrolled = 0;
    for (const { organizationId } of orgs) {
      try {
        enrolled += await inCompany(this.tenantPrisma, { organizationId, isSuperAdmin: false }, async (tx, c) => {
          let n = 0;
          for (const r of await tx.learningRule.findMany({ where: { organizationId, active: true }, select: { id: true } })) n += await this.applyRule(tx, c, r.id, today);
          return n;
        });
      } catch (e) {
        this.logger.error(`Learning rules for ${organizationId} failed: ${(e as Error).message}`);
      }
    }
    const reminded = await this.remind(today);
    const checks = await this.feedback.askChecks();
    const ratings = await this.feedback.askManagerRatings();
    const notStarted = await this.remindNotStarted();
    if (enrolled || reminded || checks || ratings || notStarted) this.logger.log(`Learning: ${enrolled} enrolled by rules, ${reminded} reminders sent, ${checks} training checks asked, ${ratings} managers asked to rate, ${notStarted} told they have not started`);
    return { enrolled, reminded, checks, ratings, notStarted };
  }

  /**
   * Answer 3310 (10): in companies that turned it on, people who have not started a course N days after it was assigned
   * are reminded once. Only enrolments assigned in the last N+14 days, so turning it on never nags about old ones.
   */
  async remindNotStarted(): Promise<number> {
    const orgs = await this.tenantPrisma.forTenant(SUPER, (tx) => tx.setting.findMany({ where: { key: 'learning.not_started_days', scopeType: 'tenant', NOT: { value: { equals: 'off' } } }, select: { organizationId: true } }));
    let n = 0;
    for (const { organizationId } of orgs) {
      try {
        const out = await inCompany(this.tenantPrisma, { organizationId, isSuperAdmin: false }, async (tx, c) => {
          const days = Number(await settingFor(tx, c, 'learning.not_started_days', ANY_ENTITY));
          if (!days) return [];
          const today = todayIst();
          const rows = await tx.learningEnrolment.findMany({ where: { organizationId, status: 'enrolled', sessionId: null, notStartedToldAt: null, assignedOn: { lte: asDate(addDays(today, -days)), gte: asDate(addDays(today, -days - 14)) } }, take: 500 });
          const started = new Set((await tx.learningItemProgress.findMany({ where: { organizationId, enrolmentId: { in: rows.map((r) => r.id) } }, select: { enrolmentId: true } })).map((p) => p.enrolmentId));
          const due = rows.filter((r) => !started.has(r.id));
          if (!due.length) return [];
          await tx.learningEnrolment.updateMany({ where: { organizationId, id: { in: due.map((d) => d.id) } }, data: { notStartedToldAt: new Date() } });
          const people = new Map((await jobsToday(tx, c, today, due.map((d) => d.employeeId))).map((j) => [j.employeeId, j.userId]));
          const courses = new Map((await tx.learningCourse.findMany({ where: { organizationId, id: { in: due.map((d) => d.courseId) } }, select: { id: true, title: true } })).map((x) => [x.id, x.title]));
          return due.flatMap((d) => (people.get(d.employeeId) ? [{ to: people.get(d.employeeId)!, id: d.id, text: `You have not started ${courses.get(d.courseId) ?? 'a course'} yet` }] : []));
        });
        for (const m of out) await this.notifications.notifySystem({ organizationId, isSuperAdmin: false }, [m.to], 'learning.not_started', { entityType: 'learning', entityId: m.id, contextText: m.text, linkPath: `/yx/learning/enrolments/${m.id}` }, { subject: m.text, html: `<p>${m.text}. Open YukthiX to begin.</p>` }).catch(() => undefined);
        n += out.length;
      } catch (e) {
        this.logger.error(`Not-started reminders for ${organizationId} failed: ${(e as Error).message}`);
      }
    }
    return n;
  }

  /** Reminders due today, in every company; each kind once per enrolment. */
  async remind(today: string, only?: { organizationId: string; enrolmentIds: string[] }): Promise<number> {
    const open = await this.tenantPrisma.forTenant(SUPER, (tx) =>
      tx.learningEnrolment.findMany({
        where: { status: { in: ['enrolled', 'in_progress'] }, dueOn: { not: null, lte: asDate(addDays(today, 7)) }, ...(only ? { organizationId: only.organizationId, id: { in: only.enrolmentIds } } : {}) },
        select: { id: true, organizationId: true, employeeId: true, courseId: true, dueOn: true },
        take: 5000,
      }),
    );
    let sent = 0;
    for (const org of [...new Set(open.map((o) => o.organizationId))]) {
      try {
        sent += await this.remindIn(org, open.filter((o) => o.organizationId === org), today);
      } catch (e) {
        this.logger.error(`Learning reminders for ${org} failed: ${(e as Error).message}`);
      }
    }
    return sent;
  }

  private async remindIn(organizationId: string, open: { id: string; employeeId: string; courseId: string; dueOn: Date | null }[], today: string): Promise<number> {
    const ctx = { organizationId, isSuperAdmin: false };
    const out: { to: string[]; kind: ReminderKind; course: string; name: string; due: string; enrolmentId: string; about: string | null }[] = [];
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const sentBefore = await tx.learningReminder.findMany({ where: { organizationId, enrolmentId: { in: open.map((o) => o.id) } } });
      const jobs = new Map((await jobsToday(tx, c, today, open.map((o) => o.employeeId))).map((j) => [j.employeeId, j]));
      const managers = new Map((await jobsToday(tx, c, today, [...jobs.values()].flatMap((j) => (j.managerEmployeeId ? [j.managerEmployeeId] : [])))).map((j) => [j.employeeId, j]));
      const courses = new Map((await tx.learningCourse.findMany({ where: { organizationId, id: { in: [...new Set(open.map((o) => o.courseId))] } }, select: { id: true, title: true } })).map((x) => [x.id, x.title]));
      const managerDays = Number(await settingFor(tx, c, 'learning.overdue.manager_days', ANY_ENTITY)) || 7;
      const hrDays = Number(await settingFor(tx, c, 'learning.overdue.hr_days', ANY_ENTITY)) || 14;
      for (const e of open) {
        const kind = reminderDue(iso(e.dueOn)!, today, managerDays, hrDays);
        const job = jobs.get(e.employeeId);
        if (!kind || !job || sentBefore.some((s) => s.enrolmentId === e.id && s.kind === kind)) continue;
        const to =
          kind === 'overdue_manager'
            ? [managers.get(job.managerEmployeeId ?? '')?.userId].filter((x): x is string => Boolean(x))
            : kind === 'overdue_hr'
              ? (await holdersOf(tx, organizationId, 'learning.report.view', e.employeeId, today)).filter((u) => u !== job.userId)
              : [job.userId].filter((x): x is string => Boolean(x));
        await tx.learningReminder.create({ data: { organizationId, enrolmentId: e.id, kind } });
        if (to.length) out.push({ to, kind, course: courses.get(e.courseId) ?? 'a course', name: job.name, due: iso(e.dueOn)!, enrolmentId: e.id, about: job.userId });
      }
    });
    // Sent after the commit, so a failed mail never undoes the record that it was due.
    for (const m of out) {
      const due = new Date(`${m.due}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
      const own = m.kind === 'before_7' || m.kind === 'before_2' || m.kind === 'overdue';
      const text = m.kind === 'overdue' ? `${m.course} was due on ${due}. Please complete it` : own ? `${m.course} is due on ${due}` : `${m.name} has not completed ${m.course} (due ${due})`;
      const link = own ? `/yx/learning/enrolments/${m.enrolmentId}` : m.kind === 'overdue_manager' ? '/yx/learning/team' : '/yx/learning/compliance';
      await this.notifications.notifySystem(ctx, m.to, `learning.${m.kind}`, { entityType: 'learning', entityId: m.enrolmentId, contextText: text, linkPath: link }, { subject: text, html: `<p>${text}. Open YukthiX to see it.</p>` }, m.kind === 'overdue_manager' || m.kind === 'overdue_hr' ? m.about : null).catch(() => undefined);
    }
    return out.length;
  }

  /** "Remind overdue" on the compliance page: the learners in the given list who are past due, once a day each. */
  async remindNow(ctx: TenantContext, enrolmentIds: string[]) {
    const today = todayIst();
    const due = await inCompany(this.tenantPrisma, ctx, (tx, c) =>
      tx.learningEnrolment.findMany({ where: { organizationId: c.organizationId, id: { in: enrolmentIds }, status: { in: ['enrolled', 'in_progress'] }, dueOn: { lt: asDate(today) } }, select: { id: true, employeeId: true, courseId: true, dueOn: true } }),
    );
    if (!due.length) return 0;
    const out: { to: string; text: string; id: string }[] = [];
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const jobs = new Map((await jobsToday(tx, c, today, due.map((d) => d.employeeId))).map((j) => [j.employeeId, j]));
      const courses = new Map((await tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: due.map((d) => d.courseId) } }, select: { id: true, title: true } })).map((x) => [x.id, x.title]));
      for (const d of due) {
        const user = jobs.get(d.employeeId)?.userId;
        if (user) out.push({ to: user, id: d.id, text: `${courses.get(d.courseId)} was due on ${new Date(d.dueOn!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}. Please complete it.` });
      }
      await audit(tx, c, 'learning.overdue.reminded', 'organization', c.organizationId, { people: out.length });
    });
    for (const m of out) await this.notifications.notifySystem(ctx, [m.to], 'learning.overdue', { entityType: 'learning', entityId: m.id, contextText: m.text, linkPath: `/yx/learning/enrolments/${m.id}` }, { subject: m.text, html: `<p>${m.text}</p>` }).catch(() => undefined);
    return out.length;
  }
}
