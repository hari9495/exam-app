import { hiddenFromManager } from '../internal-applications/internal-applications.service';
import { randomUUID } from 'crypto';
import { rehireBlock } from '../lifecycle/rehire-policy';
import { minorHold } from '../talent-crm/minor';
import type { Tx } from '../org-structure/org-structure.service';
import { payDefaults, payLawFor, payProblem, type PayLaw } from '../hiring/pay-law';
import { todayIst } from '../org-structure/org-validation';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Job, PipelineEntry, PipelineFeedback, Prisma } from '@prisma/client';
import { TenantPrismaService, TenantContext, AuditService, StageCategory, STAGE_CATEGORIES, lockedFieldEdits } from '@exam-platform/shared';
import { noticeEmail, nycNotice } from '../hiring/bias-audit';
import { EntryExamResult, deriveEntryExamResults, averageRating } from './derive-entry-exam-results';
import { ResultsScope, candidatesInScope } from '../rbac/results-scope';
import {
  upsertCustomFieldValues,
  serializeCustomFieldValues,
  CustomFieldDefinitionLite,
  CustomFieldRead,
} from '../custom-fields/custom-field-values';
import type { RaiseRequisitionDto } from './dto/create-job.dto';
import { AddEntryDto } from './dto/add-entry.dto';
import { PatchEntryDto } from './dto/patch-entry.dto';
import { BulkPatchEntriesDto } from './dto/bulk-patch-entries.dto';
import { AddFeedbackDto } from './dto/add-feedback.dto';
import { CandidateEmailTemplatesService } from '../candidate-emails/candidate-email-templates.service';
import { CandidateEmailsService } from '../candidate-emails/candidate-emails.service';
import { CandidateSmsTemplatesService } from '../candidate-sms/candidate-sms-templates.service';
import { CandidateSmsService } from '../candidate-sms/candidate-sms.service';
import { CandidateWhatsappTemplatesService } from '../candidate-whatsapp/candidate-whatsapp-templates.service';
import { CandidateWhatsappService } from '../candidate-whatsapp/candidate-whatsapp.service';
import { IntegrationEventsService } from '../integrations/integration-events.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ApprovalsService, ApprovalSummary, SubmitResult } from '../approvals/approvals.service';
import { computeCriteriaHash, validateRubricInput } from '../candidate-fit/candidate-fit.core';
import { PipelinesService } from './pipelines.service';
import { recomputeGlobalStage } from '../candidates/recompute-global-stage';
import { BlueprintRule, parseRules, parseChecklist, evaluateBlueprint } from './blueprint-rules';
import { FieldPermissionsService } from '../field-permissions/field-permissions.service';
import { redactFields, redactMany } from '../field-permissions/redact';
import { JobBoardPosterService } from '../job-boards/job-board-poster.service';
import { HrisExportService } from '../hris/hris-export.service';
import { DripService } from '../drip/drip.service';
import { SurveysService } from '../surveys/surveys.service';
import { HiringRequisitionsService } from '../hiring/requisitions.service';
import { jobSlug } from '../hiring/careers-rules';
import { prepareRichText, richField, TEXT_MENTION } from '../common/rich-text-scope';

/**
 * Answer 3328: a job description from the editor is HTML: cleaned (no mentions, no files: it is shown on the public careers
 * page) into description_html, with its plain words in description for the AI, fit scoring, job boards and search.
 * Plain text (older screens, the API) stays as it was. undefined leaves both unchanged; '' clears both.
 */
export async function jobDescription(tx: Tx, c: { organizationId: string; userId: string }, value: string | undefined): Promise<{ description?: string | null; descriptionHtml?: string | null }> {
  if (value === undefined) return {};
  if (!/<[a-z][^>]*>/i.test(value)) return { description: value.trim() ? value : null, descriptionHtml: null };
  const rich = await prepareRichText(tx, { ...c, isSuperAdmin: false }, value, { mentions: 'none', noFiles: true });
  if (rich.text.length > 5000) throw new BadRequestException('Keep the job description to 5,000 characters.');
  return rich.text.trim() ? { description: rich.text, descriptionHtml: rich.html } : { description: null, descriptionHtml: null };
}

export interface FeedbackRow {
  id: string;
  authorUserId: string;
  authorName: string | null;
  note: string | null;
  rating: number | null;
  createdAt: Date;
}

export interface StageCounts {
  byStageId: Record<string, number>;
  byCategory: Record<StageCategory, number>;
}

export interface JobWithCounts extends Job {
  stageCounts: StageCounts;
  approval: ApprovalSummary | null;
}

export interface BoardRow {
  entryId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string | null;
  statusId: string;
  stageId: string;
  category: StageCategory;
  enteredVia: string;
  rejectedReason: string | null;
  examResults: EntryExamResult[];
  stageEnteredAt: Date;
  avgRating: number | null;
  feedbackCount: number;
  fitScore: number | null;
  fitStatus: string | null;
  assignedUserId: string | null;
  assigneeName: string | null;
  referredByName: string | null;
  assignedGroupId: string | null;
  assignedGroupName: string | null;
  fitStale: boolean;
  customFields: CustomFieldRead[];
  blueprintChecklist: Record<string, boolean>;
}

export interface BoardStage {
  id: string;
  name: string;
  category: StageCategory;
  position: number;
  statuses: { id: string; name: string; position: number }[];
  rules: BlueprintRule[];
  /** HIR-04 answer 263: optional days target and card limit (null = none). */
  daysTarget: number | null;
  stageLimit: number | null;
}

export interface Board {
  pipeline: { id: string; name: string; stages: BoardStage[] };
  columns: Record<string, BoardRow[]>;
}

// RFC-4180 CSV field encode + spreadsheet formula-injection guard: a leading =/+/-/@ (or tab/CR)
// can execute as a formula in Excel/Sheets, so prefix those with a quote before RFC-4180 quoting.
function csvEscape(value: string): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

function emptyByCategory(): Record<StageCategory, number> {
  return Object.fromEntries(STAGE_CATEGORIES.map((c) => [c, 0])) as Record<StageCategory, number>;
}

// Every stage/status shape below (Prisma rows, plain fixtures, etc.) only needs id/category/statuses
// for counting purposes -- kept structural rather than importing Prisma's generated types here.
type CountableStage = { id: string; category: string; statuses: { id: string }[] };

function buildStatusToStageMap(stages: CountableStage[]): Map<string, { stageId: string; category: StageCategory }> {
  const map = new Map<string, { stageId: string; category: StageCategory }>();
  for (const s of stages) for (const st of s.statuses) map.set(st.id, { stageId: s.id, category: s.category as StageCategory });
  return map;
}

// Rolls up per-status entry counts (statusId -> count) into per-stage and per-category totals,
// using the job's pipeline stages to seed every stage at 0 (so an empty stage still shows up).
function rollUpStageCounts(
  stages: { id: string; category: string }[],
  countsByStatusId: Map<string, number>,
  statusToStage: Map<string, { stageId: string; category: StageCategory }>,
): StageCounts {
  const byStageId: Record<string, number> = Object.fromEntries(stages.map((s) => [s.id, 0]));
  const byCategory = emptyByCategory();
  for (const [statusId, n] of countsByStatusId) {
    const info = statusToStage.get(statusId);
    if (!info) continue;
    byStageId[info.stageId] = (byStageId[info.stageId] ?? 0) + n;
    byCategory[info.category] = (byCategory[info.category] ?? 0) + n;
  }
  return { byStageId, byCategory };
}

export interface PendingMessage {
  templateId: string | null;
  subject: string;
  body: string;
}

export interface PendingSmsMessage {
  templateId: string | null;
  body: string;
}

export interface PendingWhatsappMessage {
  templateId: string | null;
  body: string;
}

export interface PatchEntryResult {
  entry: PipelineEntry;
  pendingMessage?: PendingMessage;
  pendingSmsMessage?: PendingSmsMessage;
  pendingWhatsappMessage?: PendingWhatsappMessage;
}

// Selects exactly the columns upsertCustomFieldValues/serializeCustomFieldValues need -- shared
// by createJob/updateJob/getJob so the definition query stays identical everywhere.
/** HIR-04: the card the person acted on no longer matches the entry (someone else moved it first). */
export const STALE_CARD = 'This card was out of date: someone else moved this candidate first. The board now shows where they are.';

const JOB_DEFINITION_SELECT = {
  id: true,
  key: true,
  label: true,
  fieldType: true,
  optionsJson: true,
  required: true,
} as const;

/** M10 AT2: the requisition columns a job create / update sets (only what the caller sent). */
function requisitionData(dto: { headcountPlanLineId?: string | null; positionId?: string | null; outsidePlan?: boolean; outsidePlanReason?: string | null; requisitionReason?: 'new' | 'replacement' | null; replacementOfEmployeeId?: string | null; budgetAmount?: number | null; targetStart?: string | null; applyBy?: string | null; experience?: string | null }) {
  const out: Record<string, unknown> = {};
  if (dto.headcountPlanLineId !== undefined) out.headcountPlanLineId = dto.headcountPlanLineId;
  if (dto.positionId !== undefined) out.positionId = dto.positionId;
  if (dto.outsidePlan !== undefined) out.outsidePlan = dto.outsidePlan;
  if (dto.outsidePlanReason !== undefined) out.outsidePlanReason = dto.outsidePlanReason?.trim() || null;
  if (dto.requisitionReason !== undefined) out.requisitionReason = dto.requisitionReason;
  if (dto.replacementOfEmployeeId !== undefined) out.replacementOfEmployeeId = dto.replacementOfEmployeeId;
  if (dto.budgetAmount !== undefined) out.budgetAmount = dto.budgetAmount;
  if (dto.targetStart !== undefined) out.targetStart = dto.targetStart ? new Date(`${dto.targetStart}T00:00:00Z`) : null;
  // Careers answer 353.
  if (dto.applyBy !== undefined) out.applyBy = dto.applyBy ? new Date(`${dto.applyBy}T00:00:00Z`) : null;
  if (dto.experience !== undefined) out.experience = dto.experience?.trim() || null;
  return out;
}

/** HIR-03 / HIR-20: a job's postings on every company board (the job workspace and the talent CRM read the same). */
export async function boardPostings(tx: Prisma.TransactionClient, organizationId: string, job: Pick<Job, 'id' | 'status' | 'publicApplyEnabled'>) {
  const boards = await tx.jobBoard.findMany({ where: { organizationId }, select: { id: true, name: true, provider: true }, orderBy: { name: 'asc' } });
  const pubs = await tx.jobBoardPublication.findMany({ where: { jobId: job.id }, select: { jobBoardId: true, postStatus: true, postError: true, postedAt: true } });
  const live = job.status === 'open' && job.publicApplyEnabled;
  return boards.map((b) => {
    const p = pubs.find((x) => x.jobBoardId === b.id);
    // A feed board (pull) has no post status: it shows the job while the job takes public applications.
    const status = !p ? 'not posted' : p.postStatus === 'failed' ? 'failed' : p.postStatus === 'removed' ? 'closed' : p.postStatus === 'pending' ? 'draft' : live ? 'live' : 'draft';
    return { boardId: b.id, board: b.name, provider: b.provider, status, error: p?.postError ?? null, postedAt: p?.postedAt ?? null };
  });
}

@Injectable()
export class PipelineService {
  private readonly logger = new Logger(PipelineService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
    private readonly templates: CandidateEmailTemplatesService,
    private readonly messages: CandidateEmailsService,
    private readonly smsTemplates: CandidateSmsTemplatesService,
    private readonly candidateSms: CandidateSmsService,
    private readonly whatsappTemplates: CandidateWhatsappTemplatesService,
    private readonly candidateWhatsapp: CandidateWhatsappService,
    private readonly integrationEvents: IntegrationEventsService,
    private readonly notifications: NotificationsService,
    private readonly approvals: ApprovalsService,
    private readonly pipelines: PipelinesService,
    private readonly fieldPerms: FieldPermissionsService,
    private readonly jobBoardPoster: JobBoardPosterService,
    private readonly hrisExport: HrisExportService,
    private readonly drip: DripService,
    private readonly surveys: SurveysService,
    private readonly hiring: HiringRequisitionsService,
  ) {}

  async createJob(
    context: TenantContext,
    actorUserId: string,
    dto: {
      title: string;
      description?: string;
      location?: string;
      employmentType?: string;
      department?: string;
      hiringManagerId?: string;
      headcount?: number;
      salaryMin?: number;
      salaryMax?: number;
      salaryCurrency?: string;
      showSalary?: boolean;
      salaryPeriod?: 'year' | 'month' | 'hour';
      askPayHistory?: boolean;
      /** Who recruits; omitted = the person creating the job; null = nobody yet (answer 291). */
      recruiterUserId?: string | null;
      locationCountry?: string;
      pipelineId?: string;
      customFields?: Record<string, string | number | null>;
      legalEntityId?: string | null;
      departmentId?: string | null;
      designationId?: string | null;
      gradeId?: string | null;
      locationId?: string | null;
      headcountPlanLineId?: string | null;
      outsidePlan?: boolean;
      outsidePlanReason?: string | null;
      requisitionReason?: 'new' | 'replacement' | null;
      replacementOfEmployeeId?: string | null;
      budgetAmount?: number | null;
      targetStart?: string | null;
      applyBy?: string | null;
      experience?: string | null;
    },
    asDraft = false,
  ): Promise<Job & { customFields?: CustomFieldRead[] }> {
    // A manager's request (raiseRequisition) is always a draft that goes for approval.
    // Requisition gate: a job can't go live (status 'open') until its requisition is approved,
    // but only when the org has actually turned the gate on -- an org with no chain configured
    // keeps today's behavior of jobs opening immediately.
    // M10 AT2: a new job is a draft requisition when the company's requisition chain is on or the plan is required.
    const status = asDraft || (await this.hiring.startsAsDraft(context)) ? 'draft' : 'open';
    const pipelineId = await this.resolvePipelineId(context, dto.pipelineId);

    return this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const m = await this.masters(tx, organizationId, dto);
      await this.hiring.checkLinks(tx, organizationId, dto);
      const id = randomUUID();
      const location = dto.location ?? m.locationName;
      // HIR-24: the company's choices where no law decides; the location's law wins (never code).
      const { law, legalEntityId } = await payLawFor(tx, organizationId, dto.locationId ?? null, todayIst());
      const defaults = await payDefaults(tx, organizationId, { legalEntityId: dto.legalEntityId ?? legalEntityId, locationId: dto.locationId ?? null });
      const showSalary = dto.showSalary ?? (law.rangeRequired || defaults.showRange);
      const askPayHistory = dto.askPayHistory ?? (defaults.askHistory && !law.historyBanned);
      const problem = payProblem({ salaryMin: dto.salaryMin ?? null, salaryMax: dto.salaryMax ?? null, showSalary, askPayHistory, isPublic: false }, law);
      if (problem) throw new BadRequestException(problem);
      await this.checkPlace(tx, organizationId, dto.legalEntityId ?? null, dto.locationId ?? null, dto.locationCountry);
      if (dto.recruiterUserId) await this.checkRecruiter(tx, organizationId, dto.recruiterUserId);
      const jobNumber = await this.nextJobNumber(tx, organizationId);
      const created = await tx.job.create({
        data: {
          id,
          // M10 AT3: the readable careers URL; fixed at creation so shared links keep working after a rename.
          slug: jobSlug(dto.title, location, id),
          showSalary,
          askPayHistory,
          jobNumber,
          recruiterUserId: dto.recruiterUserId === undefined ? actorUserId : dto.recruiterUserId,
          ...(dto.salaryPeriod ? { salaryPeriod: dto.salaryPeriod } : {}),
          organizationId,
          title: dto.title,
          ...(await jobDescription(tx, { organizationId, userId: actorUserId }, dto.description)),
          location,
          employmentType: dto.employmentType,
          department: dto.department ?? m.departmentName,
          ...m.links,
          ...requisitionData(dto),
          hiringManagerId: dto.hiringManagerId,
          headcount: dto.headcount,
          salaryMin: dto.salaryMin,
          salaryMax: dto.salaryMax,
          salaryCurrency: dto.salaryCurrency,
          createdById: actorUserId,
          status,
          pipelineId,
        },
      });
      // In this transaction, never a second one: the job-number row stays locked until commit, so a nested audit write
      // waiting for its own pooled connection could starve the pool when several jobs are made at once (CI: 503s).
      await AuditService.recordIn(tx, context, {
        actorUserId,
        action: 'job.created',
        entityType: 'job',
        entityId: created.id,
        metadata: { title: dto.title },
      });
      if (dto.customFields === undefined) {
        return created;
      }
      const defs = (await tx.customFieldDefinition.findMany({
        where: { organizationId, entityType: 'job', archivedAt: null },
        select: JOB_DEFINITION_SELECT,
      })) as CustomFieldDefinitionLite[];
      await upsertCustomFieldValues(tx, organizationId, 'job', created.id, defs, dto.customFields);
      const rows = await tx.customFieldValue.findMany({
        where: { organizationId, entityType: 'job', entityId: created.id },
      });
      return { ...created, customFields: serializeCustomFieldValues(rows, defs) };
    });
  }

  /**
   * M10 AT1: checks the P01 master links belong to the company (never a 500 from the foreign key) and returns them with
   * the department and location names, kept in the older free-text columns so the older screens still show them.
   */
  private async masters(tx: Prisma.TransactionClient, organizationId: string, dto: { legalEntityId?: string | null; departmentId?: string | null; designationId?: string | null; gradeId?: string | null; locationId?: string | null }) {
    const one = async (label: string, id: string | null | undefined, find: (id: string) => Promise<{ name: string } | null>) => {
      if (!id) return null;
      const row = await find(id);
      if (!row) throw new BadRequestException(`Choose a ${label} of this company.`);
      return row.name;
    };
    const where = (id: string) => ({ where: { organizationId, id }, select: { name: true } });
    await one('legal entity', dto.legalEntityId, (id) => tx.legalEntity.findFirst(where(id)));
    const departmentName = await one('department', dto.departmentId, (id) => tx.department.findFirst(where(id)));
    await one('designation', dto.designationId, (id) => tx.designation.findFirst(where(id)));
    await one('grade', dto.gradeId, (id) => tx.grade.findFirst(where(id)));
    const locationName = await one('location', dto.locationId, (id) => tx.location.findFirst(where(id)));
    const pick = <K extends keyof typeof dto>(k: K) => (dto[k] === undefined ? {} : { [k]: dto[k] ?? null });
    return { departmentName: departmentName ?? undefined, locationName: locationName ?? undefined, links: { ...pick('legalEntityId'), ...pick('departmentId'), ...pick('designationId'), ...pick('gradeId'), ...pick('locationId') } };
  }

  /**
   * HIR-24: a change that touches the pay range, the location or makes the job public must leave it lawful for its
   * location (HIR.PAY_TRANSPARENCY): the range shown where required, both ends before it is public, no pay-history
   * question where banned. Other edits (closing an older job) are never blocked by its older pay facts.
   */
  private async checkPay(
    tx: Prisma.TransactionClient,
    organizationId: string,
    job: Job,
    dto: { salaryMin?: number | null; salaryMax?: number | null; showSalary?: boolean; askPayHistory?: boolean; locationId?: string | null; publicApplyEnabled?: boolean; listOnCareers?: boolean; jobBoardIds?: string[] },
    data: { showSalary?: boolean; askPayHistory?: boolean; publicApplyEnabled?: boolean; listOnCareers?: boolean },
  ): Promise<void> {
    const touches =
      [dto.salaryMin, dto.salaryMax, dto.showSalary, dto.askPayHistory, dto.locationId].some((v) => v !== undefined) || dto.publicApplyEnabled === true || dto.listOnCareers === true || Boolean(dto.jobBoardIds?.length);
    if (!touches) return;
    const { law } = await payLawFor(tx, organizationId, dto.locationId !== undefined ? dto.locationId : job.locationId, todayIst());
    // The law wins over the job's earlier choices; an explicit choice against it is refused below.
    if (law.rangeRequired && dto.showSalary === undefined && !job.showSalary) data.showSalary = true;
    if (law.historyBanned && dto.askPayHistory === undefined && job.askPayHistory) data.askPayHistory = false;
    const boards = dto.jobBoardIds !== undefined ? dto.jobBoardIds.length : await tx.jobBoardPublication.count({ where: { jobId: job.id } });
    const problem = payProblem(
      {
        salaryMin: dto.salaryMin !== undefined ? dto.salaryMin : job.salaryMin,
        salaryMax: dto.salaryMax !== undefined ? dto.salaryMax : job.salaryMax,
        showSalary: data.showSalary ?? job.showSalary,
        askPayHistory: data.askPayHistory ?? job.askPayHistory,
        isPublic: (data.publicApplyEnabled ?? job.publicApplyEnabled) || (data.listOnCareers ?? job.listOnCareers) || boards > 0,
      },
      law,
    );
    if (problem) throw new BadRequestException(problem);
  }

  /**
   * HIR-03 answers 229 and 244: a job whose place is abroad needs a location from the company's locations. Abroad is the
   * free-text place's country when given (even under an Indian legal entity), else the job's legal entity (or the
   * company's default entity). A master location is fine anywhere; India with free text stays as before.
   */
  private async checkPlace(tx: Prisma.TransactionClient, organizationId: string, legalEntityId: string | null, locationId: string | null, placeCountry?: string): Promise<void> {
    if (locationId) return;
    if (placeCountry && placeCountry !== 'IN') throw new BadRequestException('This place is outside India. Choose it from your company locations (add it in Settings › Locations first); a typed place is only for India.');
    const entity = legalEntityId
      ? await tx.legalEntity.findFirst({ where: { organizationId, id: legalEntityId }, select: { country: true } })
      : await tx.legalEntity.findFirst({ where: { organizationId, isDefault: true, archivedAt: null }, select: { country: true } });
    if (entity && entity.country !== 'IN') throw new BadRequestException('A job outside India needs a location from your company locations. Choose one.');
  }

  /** HIR-03 answer 222: the recruiter is an active staff member of the company. */
  private async checkRecruiter(tx: Prisma.TransactionClient, organizationId: string, userId: string): Promise<void> {
    const user = await tx.user.findFirst({ where: { organizationId, id: userId, status: 'active' }, select: { id: true } });
    if (!user) throw new BadRequestException('Choose a recruiter from your company.');
  }

  /** HIR-03 answer 225: the company's next job number. The counter row lock makes two jobs created at once differ. */
  private async nextJobNumber(tx: Prisma.TransactionClient, organizationId: string): Promise<number> {
    const [{ n }] = await tx.$queryRaw<{ n: number }[]>`
      INSERT INTO job_number_counters (organization_id, last_number) VALUES (${organizationId}::uuid, 1)
      ON CONFLICT (organization_id) DO UPDATE SET last_number = job_number_counters.last_number + 1
      RETURNING last_number AS n`;
    return Number(n);
  }

  /** HIR-24: the company-level pay choices for new jobs. */
  async paySettings(context: TenantContext): Promise<{ showRange: boolean; askHistory: boolean }> {
    return this.tenantPrisma.forTenant(context, (tx) => payDefaults(tx, context.organizationId as string, { legalEntityId: null, locationId: null }));
  }

  /** HIR-24 / HIR-03: the job's pay law and the company's choices, and its postings on every company board. */
  async jobPayAndPostings(tx: Prisma.TransactionClient, organizationId: string, job: Job) {
    const { law, legalEntityId, place } = await payLawFor(tx, organizationId, job.locationId, todayIst());
    const defaults = await payDefaults(tx, organizationId, { legalEntityId: job.legalEntityId ?? legalEntityId, locationId: job.locationId });
    const postings = await boardPostings(tx, organizationId, job);
    const payLaw: PayLaw & { place: string | null; showByDefault: boolean; askByDefault: boolean } = { ...law, place, showByDefault: defaults.showRange, askByDefault: defaults.askHistory };
    return { payLaw, postings };
  }

  // Resolves the pipeline a new job should use: the caller's requested pipeline, but only if it
  // actually belongs to this org -- a stale/foreign id falls back to the org default rather than
  // 400ing, since picking a pipeline is a convenience, not something worth blocking job creation
  // over.
  private async resolvePipelineId(context: TenantContext, requestedId?: string): Promise<string> {
    if (requestedId) {
      const owned = await this.tenantPrisma.forTenant(context, (tx) =>
        tx.pipeline.findFirst({ where: { id: requestedId, organizationId: context.organizationId as string }, select: { id: true } }),
      );
      if (owned) return owned.id;
    }
    return (await this.pipelines.getDefaultPipeline(context)).id;
  }

  async listJobs(context: TenantContext, status: 'open' | 'closed' | undefined, role: string, search?: string): Promise<JobWithCounts[]> {
    const jobs = await this.tenantPrisma.forTenant(context, async (tx) => {
      const jobs = await tx.job.findMany({
        where: {
          organizationId: context.organizationId as string,
          ...(status ? { status } : {}),
          ...(search ? { title: { contains: search, mode: 'insensitive' } } : {}),
        },
        orderBy: { createdAt: 'desc' },
      });

      // Batch-load every distinct pipeline the listed jobs use (usually just the org default) --
      // one query for the whole list, not one per job.
      const pipelineIds = [...new Set(jobs.map((j) => j.pipelineId).filter((id): id is string => Boolean(id)))];
      const pipelines = pipelineIds.length
        ? await tx.pipeline.findMany({
            where: { id: { in: pipelineIds } },
            include: { stages: { orderBy: { position: 'asc' }, include: { statuses: { orderBy: { position: 'asc' } } } } },
          })
        : [];
      const stagesByPipelineId = new Map(pipelines.map((p: { id: string; stages: CountableStage[] }) => [p.id, p.stages]));
      const statusToStage = buildStatusToStageMap(pipelines.flatMap((p: { stages: CountableStage[] }) => p.stages));

      const grouped = await tx.pipelineEntry.groupBy({
        by: ['jobId', 'statusId'],
        where: { organizationId: context.organizationId as string, archivedAt: null },
        _count: true,
      });
      const countsByJob = new Map<string, Map<string, number>>();
      for (const g of grouped) {
        if (!g.statusId) continue;
        if (!countsByJob.has(g.jobId)) countsByJob.set(g.jobId, new Map());
        countsByJob.get(g.jobId)!.set(g.statusId, g._count as unknown as number);
      }

      return jobs.map((job) => ({
        ...job,
        stageCounts: rollUpStageCounts(
          job.pipelineId ? (stagesByPipelineId.get(job.pipelineId) ?? []) : [],
          countsByJob.get(job.id) ?? new Map(),
          statusToStage,
        ),
      }));
    });

    // One batched call for the whole list, not one per job -- avoids N+1.
    const approvalByJobId = await this.hiring.summaries(context, jobs.map((j) => j.id));
    const result = jobs.map((job) => ({ ...job, approval: approvalByJobId.get(job.id) ?? null }));
    const hiddenJ = await this.fieldPerms.getHiddenFields(context, role, 'job');
    return redactMany(result, hiddenJ);
  }

  // Single-job version of the counts rollup above (getJob's detail view, and standalone callers
  // that only need one job's counts without paying for the whole list's batched queries).
  async stageCountsFor(context: TenantContext, jobId: string): Promise<StageCounts> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const job = await tx.job.findFirst({
        where: { id: jobId, organizationId: context.organizationId as string },
        include: { pipeline: { include: { stages: { orderBy: { position: 'asc' }, include: { statuses: { orderBy: { position: 'asc' } } } } } } },
      });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      const stages = job.pipeline?.stages ?? [];
      const statusToStage = buildStatusToStageMap(stages);

      const grouped = await tx.pipelineEntry.groupBy({ by: ['statusId'], where: { jobId, archivedAt: null }, _count: true });
      const countsByStatusId = new Map<string, number>();
      for (const g of grouped) {
        if (!g.statusId) continue;
        countsByStatusId.set(g.statusId, g._count as unknown as number);
      }
      return rollUpStageCounts(stages, countsByStatusId, statusToStage);
    });
  }

  async getJob(context: TenantContext, jobId: string, role: string): Promise<Job & { linkedExams: { examId: string; title: string }[]; approval: ApprovalSummary | null; customFields: CustomFieldRead[]; jobBoardIds: string[] }> {
    const { job, linkedExams, customFields, jobBoardIds } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const job = await tx.job.findFirst({ where: { id: jobId, organizationId } });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      const links = await tx.jobExam.findMany({ where: { jobId }, include: { exam: { select: { title: true } } } });
      const linkedExams = links.map((l) => ({ examId: l.examId, title: l.exam.title }));
      const defs = (await tx.customFieldDefinition.findMany({
        where: { organizationId, entityType: 'job', archivedAt: null },
        select: JOB_DEFINITION_SELECT,
      })) as CustomFieldDefinitionLite[];
      const rows = await tx.customFieldValue.findMany({ where: { organizationId, entityType: 'job', entityId: jobId } });
      const publications = await tx.jobBoardPublication.findMany({ where: { jobId }, select: { jobBoardId: true } });
      const { payLaw, postings } = await this.jobPayAndPostings(tx, organizationId, job);
      return {
        job: { ...job, payLaw, postings },
        linkedExams,
        customFields: serializeCustomFieldValues(rows, defs),
        jobBoardIds: publications.map((p: { jobBoardId: string }) => p.jobBoardId),
      };
    });
    const approval = (await this.hiring.summaries(context, [jobId])).get(jobId) ?? null;
    const hiddenJ = await this.fieldPerms.getHiddenFields(context, role, 'job');
    return redactFields({ ...job, linkedExams, customFields, approval, jobBoardIds }, hiddenJ);
  }

  async updateJob(
    context: TenantContext,
    actorUserId: string,
    jobId: string,
    dto: {
      title?: string;
      description?: string;
      status?: 'open' | 'closed' | 'on_hold';
      publicApplyEnabled?: boolean;
      listOnCareers?: boolean;
      showSalary?: boolean;
      salaryPeriod?: 'year' | 'month' | 'hour';
      askPayHistory?: boolean;
      internalOpen?: boolean;
      referralOpen?: boolean;
      recruiterUserId?: string;
      locationCountry?: string;
      fitCriteria?: string | null;
      fitRubric?: { label: string; weight: number }[] | null;
      location?: string;
      employmentType?: string;
      department?: string;
      hiringManagerId?: string;
      headcount?: number;
      salaryMin?: number;
      salaryMax?: number;
      salaryCurrency?: string;
      customFields?: Record<string, string | number | null>;
      jobBoardIds?: string[];
      legalEntityId?: string | null;
      departmentId?: string | null;
      designationId?: string | null;
      gradeId?: string | null;
      locationId?: string | null;
      headcountPlanLineId?: string | null;
      outsidePlan?: boolean;
      outsidePlanReason?: string | null;
      requisitionReason?: 'new' | 'replacement' | null;
      replacementOfEmployeeId?: string | null;
      budgetAmount?: number | null;
      targetStart?: string | null;
      applyBy?: string | null;
      experience?: string | null;
    },
    // The caller's role, for field-level write enforcement (read-only/hidden governed fields can't
    // be changed). Optional: undefined skips enforcement (internal callers / ungoverned roles like
    // org_admin). The controller always passes it.
    role?: string,
  ): Promise<Job & { customFields?: CustomFieldRead[] }> {
    const lockedJobFields = role ? await this.fieldPerms.getLockedFields(context, role, 'job') : new Set<string>();
    const result = await this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const job = await tx.job.findFirst({ where: { id: jobId, organizationId } });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);

      // Field-level write enforcement: reject an attempt to CHANGE a field this role may not edit.
      // fitRubric is stored as a JSON string but arrives as an array, so normalize current to the
      // patch's shape before the structural compare.
      if (lockedJobFields.size) {
        const current = { ...job, fitRubric: job.fitRubric ? JSON.parse(job.fitRubric) : null };
        const violations = lockedFieldEdits(lockedJobFields, dto as Record<string, unknown>, current as Record<string, unknown>);
        if (violations.length) throw new ForbiddenException(`These fields are read-only for your role: ${violations.join(', ')}`);
      }

      // Gate bypass guard: a requisition becomes 'open' only through the approvals engine
      // (submitRequisition -> ApprovalsService.decide), never via a direct PATCH. closed<->open
      // stays a free status flip either way.
      if (dto.status === 'open' && (job.status === 'draft' || job.status === 'pending_approval')) {
        throw new ConflictException('A requisition becomes open through approval, not a direct status change');
      }
      // HIR-03 answer 223: only an open job is put on hold; on hold it is resumed (open) or closed.
      if (dto.status === 'on_hold' && job.status !== 'open' && job.status !== 'on_hold') {
        throw new ConflictException('Only an open job can be put on hold.');
      }

      // Field-locking (spec 3.1): while a requisition is pending approval, the fields the
      // approver is reviewing can't be changed out from under them -- cancel the pending
      // approval first. description (and any other field) stays freely editable.
      if (job.status === 'pending_approval') {
        const lockedFields = ['title', 'department', 'headcount', 'salaryMin', 'salaryMax', 'salaryCurrency', 'hiringManagerId'] as const;
        for (const field of lockedFields) {
          if (dto[field] !== undefined && dto[field] !== job[field]) {
            throw new ConflictException('Cancel the pending approval before editing requisition details');
          }
        }
      }

      const data: {
        title?: string;
        description?: string | null;
        descriptionHtml?: string | null;
        status?: string;
        closedAt?: Date | null;
        publicApplyEnabled?: boolean;
        listOnCareers?: boolean;
        publishedAt?: Date;
        showSalary?: boolean;
        salaryPeriod?: string;
        askPayHistory?: boolean;
        internalOpen?: boolean;
        referralOpen?: boolean;
        recruiterUserId?: string;
        applyToken?: string;
        fitCriteria?: string | null;
        fitRubric?: string | null;
        location?: string;
        employmentType?: string;
        department?: string;
        hiringManagerId?: string;
        headcount?: number;
        salaryMin?: number;
        salaryMax?: number;
        salaryCurrency?: string;
      } = {
        title: dto.title,
        location: dto.location,
        employmentType: dto.employmentType,
        department: dto.department,
        hiringManagerId: dto.hiringManagerId,
        headcount: dto.headcount,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        salaryCurrency: dto.salaryCurrency,
        ...(await jobDescription(tx, { organizationId: context.organizationId as string, userId: actorUserId }, dto.description)),
      };
      if (dto.status) {
        data.status = dto.status;
        data.closedAt = dto.status === 'closed' ? new Date() : null;
      }
      if (dto.publicApplyEnabled !== undefined) {
        // Can't start collecting public applications while the requisition is gated (draft or
        // pending_approval); a closed job (gate off, or previously open+closed) may still
        // re-enable it, matching pre-gate behavior. Disabling it back off is always allowed.
        if (dto.publicApplyEnabled && (job.status === 'draft' || job.status === 'pending_approval')) {
          throw new ConflictException('Requisition not approved');
        }
        data.publicApplyEnabled = dto.publicApplyEnabled;
        // Mint once, on first enable; never rotate an existing token and never clear it on
        // toggle-off, so a re-enable reuses the same public URL recruiters may have already shared.
        if (dto.publicApplyEnabled && !job.applyToken) {
          data.applyToken = randomUUID();
        }
      }
      if (dto.listOnCareers !== undefined) {
        data.listOnCareers = dto.listOnCareers;
        // M10 AT3: the Google for Jobs datePosted is the first time the job went on the careers site.
        if (dto.listOnCareers && !job.publishedAt) data.publishedAt = new Date();
      }
      if (dto.showSalary !== undefined) data.showSalary = dto.showSalary;
      if (dto.salaryPeriod !== undefined) data.salaryPeriod = dto.salaryPeriod;
      if (dto.askPayHistory !== undefined) data.askPayHistory = dto.askPayHistory;
      if (dto.internalOpen !== undefined) data.internalOpen = dto.internalOpen;
      if (dto.referralOpen !== undefined) data.referralOpen = dto.referralOpen;
      if (dto.recruiterUserId !== undefined && dto.recruiterUserId !== job.recruiterUserId) {
        await this.checkRecruiter(tx, organizationId, dto.recruiterUserId);
        data.recruiterUserId = dto.recruiterUserId;
        await this.audit.record(context, { actorUserId, action: 'job.recruiter_changed', entityType: 'job', entityId: jobId, metadata: { from: job.recruiterUserId, to: dto.recruiterUserId } });
      }
      if (dto.fitCriteria !== undefined) {
        data.fitCriteria = dto.fitCriteria?.trim() || null;
      }
      if (dto.fitRubric !== undefined) {
        let dims;
        try {
          dims = validateRubricInput(dto.fitRubric ?? []);
        } catch (e) {
          throw new BadRequestException((e as Error).message);
        }
        data.fitRubric = dims.length ? JSON.stringify(dims) : null;
      }
      // jobBoardIds is the COMPLETE set of boards for this job -- omitted means "leave
      // untouched" (like customFields above), [] clears every publication. Validated against
      // this org's boards BEFORE any reconciliation write so an unknown/cross-org id rejects
      // with nothing persisted (the whole updateJob call runs inside forTenant's transaction).
      if (dto.jobBoardIds !== undefined) {
        const ids = [...new Set(dto.jobBoardIds)];
        if (ids.length > 0) {
          const boards = await tx.jobBoard.findMany({ where: { id: { in: ids }, organizationId }, select: { id: true } });
          if (boards.length !== ids.length) {
            throw new BadRequestException('One or more job boards were not found');
          }
        }
        const existing = await tx.jobBoardPublication.findMany({ where: { jobId }, select: { jobBoardId: true } });
        const existingIds = existing.map((p: { jobBoardId: string }) => p.jobBoardId);
        const toRemove = existingIds.filter((id: string) => !ids.includes(id));
        const toAdd = ids.filter((id) => !existingIds.includes(id));
        if (toRemove.length > 0) {
          await tx.jobBoardPublication.deleteMany({ where: { jobId, jobBoardId: { in: toRemove } } });
        }
        if (toAdd.length > 0) {
          await tx.jobBoardPublication.createMany({ data: toAdd.map((jobBoardId) => ({ jobBoardId, jobId, organizationId })) });
        }
      }
      // M10 AT1: master links (checked) and, when a department / location is linked, its name in the older column.
      const m = await this.masters(tx, organizationId, dto);
      Object.assign(data, m.links);
      await this.hiring.checkLinks(tx, organizationId, dto);
      Object.assign(data, requisitionData(dto));
      if (dto.departmentId && dto.department === undefined) data.department = m.departmentName;
      if (dto.locationId && dto.location === undefined) data.location = m.locationName;
      await this.checkPay(tx, organizationId, job, dto, data);
      if (dto.locationId !== undefined || dto.legalEntityId !== undefined || dto.locationCountry !== undefined) {
        await this.checkPlace(tx, organizationId, dto.legalEntityId !== undefined ? dto.legalEntityId : job.legalEntityId, dto.locationId !== undefined ? dto.locationId : job.locationId, dto.locationCountry);
      }
      const updated = await tx.job.update({ where: { id: jobId }, data });
      await this.audit.record(context, {
        actorUserId,
        action: 'job.updated',
        entityType: 'job',
        entityId: jobId,
        // customFields holds free-text values keyed by definitionId -- log which fields changed,
        // not their values.
        metadata: { ...dto, ...(dto.customFields ? { customFields: Object.keys(dto.customFields) } : {}) },
      });

      // Job-close: free candidates whose only active entry was on this job back to "Available".
      // Only on the transition INTO closed (job.status is the pre-update value) so a redundant
      // close-on-an-already-closed job doesn't re-archive or re-recompute. Hired entries on this
      // job are excluded so a candidate hired here stays 'hired' (hired beats archived).
      if (dto.status === 'closed' && job.status !== 'closed') {
        const activeFilter = {
          jobId,
          organizationId: context.organizationId as string,
          archivedAt: null,
          status: { stage: { category: { not: 'hired' } } },
        };
        const active = await tx.pipelineEntry.findMany({ where: activeFilter, select: { candidateId: true } });
        await tx.pipelineEntry.updateMany({ where: activeFilter, data: { archivedAt: new Date() } });
        const candidateIds = [...new Set(active.map((e) => e.candidateId))];
        for (const candidateId of candidateIds) {
          await recomputeGlobalStage(tx, context.organizationId as string, candidateId);
        }
      }

      // customFields is the COMPLETE set of active values -- omitted means "leave untouched",
      // so definitions/values are loaded and touched only when the caller actually sent it.
      if (dto.customFields === undefined) {
        return updated;
      }
      const defs = (await tx.customFieldDefinition.findMany({
        where: { organizationId, entityType: 'job', archivedAt: null },
        select: JOB_DEFINITION_SELECT,
      })) as CustomFieldDefinitionLite[];
      await upsertCustomFieldValues(tx, organizationId, 'job', jobId, defs, dto.customFields);
      const rows = await tx.customFieldValue.findMany({
        where: { organizationId, entityType: 'job', entityId: jobId },
      });
      return { ...updated, customFields: serializeCustomFieldValues(rows, defs) };
    });

    // Post-commit (network calls can't run inside forTenant): reconcile the job's paid job-board
    // postings when board membership or public visibility may have changed. Best-effort/idempotent.
    if (dto.jobBoardIds !== undefined || dto.status !== undefined || dto.publicApplyEnabled !== undefined) {
      await this.jobBoardPoster.syncJobToPaidBoards(context, jobId);
    }
    return result;
  }

  // Org-scoped status flips for the requisition lifecycle. updateMany (not update) since the
  // caller has already resolved the job by id but these are also reachable standalone (Task 12
  // reuses both) -- the organizationId filter keeps them tenant-safe either way.
  async markRequisitionApproved(context: TenantContext, jobId: string): Promise<void> {
    await this.setJobStatus(context, jobId, 'open');
    // A job going live is the primary "post to paid boards" trigger (reached from both the
    // auto-approve path and the approvals engine's decide path). Best-effort, post-commit.
    await this.jobBoardPoster.syncJobToPaidBoards(context, jobId);
  }

  async markRequisitionDraft(context: TenantContext, jobId: string): Promise<void> {
    await this.setJobStatus(context, jobId, 'draft');
  }

  private async setJobStatus(context: TenantContext, jobId: string, status: string): Promise<void> {
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.job.updateMany({ where: { id: jobId, organizationId: context.organizationId as string }, data: { status } }),
    );
  }

  // Submits the job's requisition through the approvals engine. Only a draft job can be
  // submitted -- one already open, pending, or closed has either cleared this gate already or
  // isn't eligible for it. Mirrors the auto-pass/pending split ApprovalsService.submit returns.
  /**
   * PPL-08 "Request a hire" (ats.requisition.raise): the place comes from an approved plan line, the raiser is the hiring
   * manager, and it goes for approval at once. With no requisition route, recruiting (the job managers) approves it, so a
   * manager never opens a job alone.
   */
  async raiseRequisition(context: TenantContext, actorUserId: string, dto: RaiseRequisitionDto) {
    const place = dto.headcountPlanLineId
      ? await this.tenantPrisma.forTenant(context, async (tx) => {
          const line = await tx.headcountPlanLine.findFirst({ where: { organizationId: context.organizationId as string, id: dto.headcountPlanLineId! } });
          const plan = line ? await tx.headcountPlan.findFirst({ where: { organizationId: context.organizationId as string, id: line.planId, status: 'approved' } }) : null;
          if (!line || !plan) throw new BadRequestException('Choose a line of an approved headcount plan.');
          return { legalEntityId: plan.legalEntityId, departmentId: plan.departmentId, designationId: line.designationId, gradeId: line.gradeId, locationId: line.locationId };
        })
      : {};
    // Answers 291 and 348: the company's default recruiter (with the recruiter key), or none, never the manager themselves.
    const recruiterUserId = await this.hiring.defaultRecruiter(context, actorUserId);
    const job = await this.createJob(context, actorUserId, { ...dto, ...place, hiringManagerId: actorUserId, recruiterUserId }, true);
    const sent = await this.hiring.submit(context, actorUserId, job.id, true);
    return { id: job.id, title: job.title, ...sent };
  }

  /**
   * HIR-02 answer 252: the hiring manager changes their own sent-back requisition and sends it again (the same checks as
   * raising it). Only a requisition they raised or manage, only while it is sent back (a draft whose latest request was
   * rejected).
   */
  async resendRequisition(context: TenantContext, actorUserId: string, jobId: string, dto: RaiseRequisitionDto) {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const job = await tx.job.findFirst({ where: { id: jobId, organizationId, deletedAt: null, OR: [{ hiringManagerId: actorUserId }, { createdById: actorUserId }] } });
      if (!job) throw new NotFoundException('No such requisition.');
      const req = job.wfRequestId ? await tx.wfRequest.findFirst({ where: { organizationId, id: job.wfRequestId }, select: { status: true } }) : null;
      if (job.status !== 'draft' || req?.status !== 'rejected' || job.requisitionCancelledAt) throw new ConflictException('Only a sent-back requisition can be changed and sent again.');
      let place = {};
      if (dto.headcountPlanLineId) {
        const line = await tx.headcountPlanLine.findFirst({ where: { organizationId, id: dto.headcountPlanLineId } });
        const plan = line ? await tx.headcountPlan.findFirst({ where: { organizationId, id: line.planId, status: 'approved' } }) : null;
        if (!line || !plan) throw new BadRequestException('Choose a line of an approved headcount plan.');
        place = { legalEntityId: plan.legalEntityId, departmentId: plan.departmentId, designationId: line.designationId, gradeId: line.gradeId, locationId: line.locationId };
      }
      const m = await this.masters(tx, organizationId, place);
      await this.hiring.checkLinks(tx, organizationId, dto);
      const data = { headcountPlanLineId: null, outsidePlan: false, outsidePlanReason: null, replacementOfEmployeeId: null, budgetAmount: null, targetStart: null, ...dto };
      await tx.job.update({ where: { id: job.id }, data: { title: dto.title, headcount: dto.headcount, ...m.links, ...(m.departmentName ? { department: m.departmentName } : {}), ...(m.locationName ? { location: m.locationName } : {}), ...requisitionData(data) } });
      await this.audit.record(context, { actorUserId, action: 'ats.requisition.changed', entityType: 'job', entityId: job.id, metadata: { title: dto.title, headcount: dto.headcount } });
    });
    const sent = await this.hiring.submit(context, actorUserId, jobId, true);
    return { id: jobId, title: dto.title, ...sent };
  }

  async submitRequisition(context: TenantContext, actorUserId: string, jobId: string): Promise<SubmitResult> {
    const job = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.job.findFirst({ where: { id: jobId, organizationId: context.organizationId as string } }),
    );
    if (!job) throw new NotFoundException(`Job ${jobId} not found`);
    if (job.status !== 'draft') throw new ConflictException('Only a draft requisition can be submitted');

    // M10 AT2 (D3): requisitions run on P03; the company's chain is the route, the plan may add a step.
    return this.hiring.submit(context, actorUserId, jobId);
  }

  // Cancels the job's open approval request (permission-checked by ApprovalsService.cancel via
  // isConfigurer) and puts the requisition back in draft so it can be edited and resubmitted.
  async cancelRequisitionApproval(context: TenantContext, actorUserId: string, jobId: string): Promise<void> {
    const isConfigurer = await this.approvals.isConfigurer(context, actorUserId);
    // P03 only: the older engine is retired and its waiting requests were moved (answer 2511).
    if (!(await this.hiring.withdraw(context, actorUserId, jobId, isConfigurer))) throw new ConflictException('This requisition is not waiting for approval.');
  }

  // Candidate/pipeline CSV export for ATS/HRIS interchange. Formula-injection-safe (candidate
  // name/email/phone come from the public apply form).
  async exportJobCandidatesCsv(context: TenantContext, jobId: string, role: string): Promise<string> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const job = await tx.job.findFirst({ where: { id: jobId, organizationId: context.organizationId as string } });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      const hiddenC = await this.fieldPerms.getHiddenFields(context, role, 'candidate');
      const entries = await tx.pipelineEntry.findMany({
        where: { jobId },
        select: {
          rejected: true,
          createdAt: true,
          status: { select: { stage: { select: { name: true } } } },
          candidate: { select: { name: true, email: true, phone: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
      const header = ['Name', 'Email', 'Phone', 'Stage', 'Status', 'Applied At'];
      const rows = entries.map((e) => [
        e.candidate?.name ?? '',
        hiddenC.has('email') ? '' : (e.candidate?.email ?? ''),
        hiddenC.has('phone') ? '' : (e.candidate?.phone ?? ''),
        e.status?.stage.name ?? '',
        e.rejected ? 'rejected' : 'active',
        e.createdAt.toISOString(),
      ]);
      return [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n') + '\r\n';
    });
  }

  async deleteJob(context: TenantContext, actorUserId: string, jobId: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const job = await tx.job.findFirst({ where: { id: jobId, organizationId: context.organizationId as string } });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      // Custom field values are kept (not hard-cascaded) -- the job row survives the soft-delete
      // so a recycle-bin restore brings its custom fields back too.
      await tx.job.update({
        where: { id: jobId },
        data: { deletedAt: new Date(), deletedByUserId: actorUserId },
      });
      await this.audit.record(context, {
        actorUserId,
        action: 'job.deleted',
        entityType: 'job',
        entityId: jobId,
      });
    });
    return { success: true };
  }

  /** viewerUserId (M10 AT5, rule J13): an internal applicant's current manager does not see the application before the offer stage, nor ever its test results. */
  /** `results` (answer 2004): whose test results the caller reads; none given = every candidate (internal use). */
  async getBoard(context: TenantContext, jobId: string, role: string, viewerUserId?: string, results?: ResultsScope): Promise<Board> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const job = await tx.job.findFirst({
        where: { id: jobId, organizationId: context.organizationId as string },
        include: { pipeline: { include: { stages: { orderBy: { position: 'asc' }, include: { statuses: { orderBy: { position: 'asc' } } } } } } },
      });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      const hiddenC = await this.fieldPerms.getHiddenFields(context, role, 'candidate');
      const links = await tx.jobExam.findMany({ where: { jobId }, select: { examId: true } });
      const linkedExamIds = links.map((l) => l.examId);
      const entries = await tx.pipelineEntry.findMany({
        where: { jobId, archivedAt: null },
        include: {
          candidate: { include: { invitations: { include: { exam: { select: { title: true } }, attempt: { include: { result: true } }, reusedAttempt: { include: { result: true } } } } } },
          feedback: { select: { rating: true } },
          fitAssessment: true,
          status: { include: { stage: true } },
        },
      });
      const currentHash = computeCriteriaHash({
        title: job.title, description: job.description, fitCriteria: job.fitCriteria, fitRubric: job.fitRubric,
      });
      // Resolve assignee + referrer display names in one batched query (both are User ids).
      const userIds = [...new Set(entries.flatMap((e) => [e.assignedUserId, e.referrerUserId]).filter((id): id is string => Boolean(id)))];
      const boardUsers = userIds.length
        ? await tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
        : [];
      const assigneeName = new Map(boardUsers.map((a: { id: string; name: string | null }) => [a.id, a.name]));
      const groupIds = [...new Set(entries.map((e) => e.assignedGroupId).filter((id): id is string => Boolean(id)))];
      const groups = groupIds.length
        ? await tx.userGroup.findMany({ where: { id: { in: groupIds } }, select: { id: true, name: true } })
        : [];
      const groupName = new Map(groups.map((g: { id: string; name: string }) => [g.id, g.name]));

      // One definitions query and one values query for the whole board -- not per candidate.
      const candidateIds = [...new Set(entries.map((e) => e.candidateId))];
      let customFieldDefs: CustomFieldDefinitionLite[] = [];
      let customFieldValueRows: { entityId: string; definitionId: string; valueText: string | null; valueNumber: number | null; valueDate: Date | null }[] = [];
      if (candidateIds.length > 0) {
        [customFieldDefs, customFieldValueRows] = await Promise.all([
          tx.customFieldDefinition.findMany({
            where: { organizationId: context.organizationId as string, entityType: 'candidate', archivedAt: null },
            select: { id: true, key: true, label: true, fieldType: true, optionsJson: true, required: true },
          }) as Promise<CustomFieldDefinitionLite[]>,
          tx.customFieldValue.findMany({
            where: { organizationId: context.organizationId as string, entityType: 'candidate', entityId: { in: candidateIds } },
          }),
        ]);
      }
      const customFieldValuesByCandidate = new Map<string, typeof customFieldValueRows>();
      for (const row of customFieldValueRows) {
        const forCandidate = customFieldValuesByCandidate.get(row.entityId) ?? [];
        forCandidate.push(row);
        customFieldValuesByCandidate.set(row.entityId, forCandidate);
      }

      const stages = job.pipeline?.stages ?? [];
      const columns: Record<string, BoardRow[]> = Object.fromEntries(stages.map((s: { id: string }) => [s.id, [] as BoardRow[]]));
      const internalIds = [...new Set(entries.filter((e) => e.enteredVia === 'internal' && e.referrerUserId).map((e) => e.referrerUserId as string))];
      const managed = viewerUserId && internalIds.length
        ? new Set((await tx.user.findMany({ where: { id: { in: internalIds }, managerId: viewerUserId }, select: { id: true } })).map((u) => u.id))
        : new Set<string>();
      // Answer 2004: an Interview coordinator sees no test results; a Hiring manager only those of their own jobs' candidates.
      const readable = !results || results.mode === 'all' ? null : new Set((await tx.candidate.findMany({ where: { id: { in: [...new Set(entries.map((x) => x.candidateId))] }, ...candidatesInScope(results) }, select: { id: true } })).map((c) => c.id));
      for (const e of entries) {
        if (!e.status) continue; // no status resolved yet (pre-migration edge case) -- can't place on a dynamic column
        const managersOwn = e.enteredVia === 'internal' && e.referrerUserId ? managed.has(e.referrerUserId) : false;
        if (managersOwn && !['offer', 'hired'].includes(e.status.stage.category)) continue;
        const row: BoardRow = {
          entryId: e.id,
          candidateId: e.candidateId,
          candidateName: e.candidate.name,
          candidateEmail: e.candidate.email,
          statusId: e.status.id,
          stageId: e.status.stage.id,
          category: e.status.stage.category as StageCategory,
          enteredVia: e.enteredVia,
          rejectedReason: e.rejectedReason,
          examResults: managersOwn || (readable && !readable.has(e.candidateId)) ? [] : deriveEntryExamResults(e.candidate.invitations as any, linkedExamIds),
          stageEnteredAt: e.stageEnteredAt,
          avgRating: averageRating(e.feedback.map((f: { rating: number | null }) => f.rating)),
          feedbackCount: e.feedback.length,
          fitScore: e.fitAssessment?.overallScore ?? null,
          fitStatus: e.fitAssessment?.status ?? null,
          fitStale: e.fitAssessment?.status === 'done' && e.fitAssessment.criteriaHash !== currentHash,
          assignedUserId: e.assignedUserId,
          assigneeName: e.assignedUserId ? (assigneeName.get(e.assignedUserId) ?? null) : null,
          // referrerUserId is reused to attribute a self-applicant (enteredVia='internal'), so
          // suppress the "referred by" label there -- they weren't referred, they applied.
          referredByName: e.referrerUserId && e.enteredVia !== 'internal' ? (assigneeName.get(e.referrerUserId) ?? null) : null,
          customFields: serializeCustomFieldValues(customFieldValuesByCandidate.get(e.candidateId) ?? [], customFieldDefs),
          assignedGroupId: e.assignedGroupId,
          assignedGroupName: e.assignedGroupId ? (groupName.get(e.assignedGroupId) ?? null) : null,
          blueprintChecklist: parseChecklist(e.blueprintChecklistJson),
        };
        (columns[row.stageId] ??= []).push(row);
      }

      for (const stageId of Object.keys(columns)) {
        columns[stageId] = redactMany(columns[stageId], hiddenC, { email: 'candidateEmail' });
      }

      return {
        pipeline: {
          id: job.pipeline?.id ?? '',
          name: job.pipeline?.name ?? '',
          stages: stages.map((s: { id: string; name: string; category: string; position: number; rulesJson?: string | null; daysTarget?: number | null; stageLimit?: number | null; statuses: { id: string; name: string; position: number }[] }) => ({
            id: s.id,
            name: s.name,
            category: s.category as StageCategory,
            position: s.position,
            statuses: s.statuses.map((st) => ({ id: st.id, name: st.name, position: st.position })),
            rules: parseRules(s.rulesJson),
            daysTarget: s.daysTarget ?? null,
            stageLimit: s.stageLimit ?? null,
          })),
        },
        columns,
      };
    });
  }

  async addEntry(context: TenantContext, actorUserId: string, jobId: string, dto: AddEntryDto): Promise<PipelineEntry> {
    const { entry, notice } = await this.addEntryRow(context, actorUserId, jobId, dto);
    // Answer 502: a candidate added by hand to a New York City job (setting on) is emailed the automated-tool notice with
    // their status link to ask for another process; the notice days count from this email. Outside the transaction.
    if (notice) await this.emailToolNotice(context, actorUserId, entry.id, jobId, notice).catch((e) => this.logger.warn(`NYC notice for ${entry.id}: ${(e as Error).message}`));
    return entry;
  }

  /**
   * Answer 531: "Send the New York City notice" for a candidate added by hand who was never told (added before the
   * setting was on, or the email failed). Only for a NYC job with the setting on; refused while acting (the controller)
   * and when already told; a second press never sends twice.
   */
  async sendToolNotice(context: TenantContext, actorUserId: string, entryId: string) {
    const prep = await this.tenantPrisma.forTenant(context, async (tx) => {
      const e = await tx.pipelineEntry.findFirst({ where: { id: entryId, organizationId: context.organizationId as string }, select: { id: true, jobId: true, enteredVia: true, toolNoticeAt: true } });
      if (!e) throw new NotFoundException('Application not found.');
      const notice = await nycNotice(tx, { organizationId: context.organizationId as string, isSuperAdmin: false }, e.jobId);
      if (!notice) throw new ConflictException('No automated tool is used for this job (the New York City setting is off or the job is not in New York City).');
      if (e.enteredVia !== 'manual') throw new ConflictException('This candidate applied on the job page, where the notice was shown.');
      if (e.toolNoticeAt) throw new ConflictException('This candidate was already sent the New York City notice.');
      return { jobId: e.jobId, notice };
    });
    await this.emailToolNotice(context, actorUserId, entryId, prep.jobId, prep.notice);
    return this.tenantPrisma.forTenant(context, (tx) => tx.pipelineEntry.findFirstOrThrow({ where: { id: entryId }, select: { toolNoticeAt: true } }));
  }

  /**
   * Answer 502 / 531: emails the notice once. The entry is claimed first (tool_notice_at), so two presses never send two
   * emails; a failed send gives the claim back (the recruiter may try again). The notice days count from this email.
   */
  private async emailToolNotice(context: TenantContext, actorUserId: string, entryId: string, jobId: string, notice: { assesses: string[]; businessDays: number }) {
    const claimed = await this.tenantPrisma.forTenant(context, (tx) => tx.pipelineEntry.updateMany({ where: { id: entryId, organizationId: context.organizationId as string, toolNoticeAt: null }, data: { toolNoticeAt: new Date() } }));
    if (!claimed.count) throw new ConflictException('This candidate was already sent the New York City notice.');
    const { subject, body } = noticeEmail(notice);
    const sent = await this.messages.sendMessage(context, actorUserId, entryId, { subject, body, source: 'stage_auto' }, { appendSignature: false }).catch((e) => (this.logger.warn(`NYC notice for ${entryId}: ${(e as Error).message}`), null));
    await this.tenantPrisma.forTenant(context, async (tx) => {
      if (sent?.status === 'sent') {
        await tx.pipelineEntry.update({ where: { id: entryId }, data: { toolNoticeAt: new Date() } });
        await AuditService.recordIn(tx, context, { actorUserId, action: 'candidate.tool_notice.sent', entityType: 'pipeline_entry', entityId: entryId, metadata: { jobId } });
      } else {
        await tx.pipelineEntry.update({ where: { id: entryId }, data: { toolNoticeAt: null } });
      }
    });
    if (sent?.status !== 'sent') throw new ConflictException('The notice email did not go (the address failed or the candidate unsubscribed from emails). Nothing is recorded; try again or tell them another way.');
  }

  private async addEntryRow(context: TenantContext, actorUserId: string, jobId: string, dto: AddEntryDto) {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const job = await tx.job.findFirst({
        where: { id: jobId, organizationId: context.organizationId as string },
        include: {
          pipeline: {
            include: { stages: { orderBy: { position: 'asc' }, include: { statuses: { orderBy: { position: 'asc' } } } } },
          },
        },
      });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      if (job.status === 'draft' || job.status === 'pending_approval') throw new ConflictException('Requisition not approved');

      let candidateId: string;
      if (dto.newCandidate) {
        const candidate = await tx.candidate.upsert({
          where: { organizationId_email: { organizationId: context.organizationId as string, email: dto.newCandidate.email } },
          create: {
            organizationId: context.organizationId as string,
            email: dto.newCandidate.email,
            name: dto.newCandidate.name,
            phone: dto.newCandidate.phone,
          },
          // upsert's `update` branch is unfiltered by the soft-delete `$extends`, so it can match
          // a soft-deleted row via the org+email unique. Clearing deletedAt/deletedByUserId here
          // resurrects it instead of silently re-attaching a new entry to a hidden candidate.
          update: { name: dto.newCandidate.name, phone: dto.newCandidate.phone, deletedAt: null, deletedByUserId: null },
        });
        candidateId = candidate.id;
      } else if (dto.candidateId) {
        candidateId = dto.candidateId;
        const cand = await tx.candidate.findFirst({ where: { id: candidateId, organizationId: context.organizationId as string } });
        if (!cand) throw new NotFoundException(`Candidate ${candidateId} not found`);
      } else {
        throw new BadRequestException('candidateId or newCandidate is required');
      }

      // New entries land on the job's pipeline's first active-category stage's first status (by
      // position); falls back to the pipeline's first stage at all if none is category 'active',
      // and to no statusId if the job has no pipeline (pre-migration edge case -- shouldn't
      // happen post-seed, since every job gets pipelineId backfilled).
      const activeStage = job.pipeline?.stages.find((s) => s.category === 'active') ?? job.pipeline?.stages[0];
      const statusId = activeStage?.statuses[0]?.id;

      const entry = await tx.pipelineEntry.upsert({
        where: { jobId_candidateId: { jobId, candidateId } },
        create: { organizationId: context.organizationId as string, jobId, candidateId, enteredVia: 'manual', statusId },
        update: {}, // stamp-if-absent: never touch stage/enteredVia/statusId on re-add
      });
      await this.audit.record(context, {
        actorUserId,
        action: 'entry.added',
        entityType: 'pipeline_entry',
        entityId: entry.id,
        metadata: { jobId, candidateId },
      });
      // Last write in the tx: a fresh entry always makes the candidate at least 'engaged'.
      await recomputeGlobalStage(tx, context.organizationId as string, candidateId);
      // A hand-added candidate not yet sent the notice (new, or added again after the company turned the setting on).
      const notice = entry.enteredVia === 'manual' && !entry.toolNoticeAt ? await nycNotice(tx, { organizationId: context.organizationId as string, isSuperAdmin: false }, jobId) : null;
      return { entry, notice };
    });
  }

  /** opts.skipComms: the caller sends the candidate message itself (M10 AT5 delayed rejection). */
  async patchEntry(context: TenantContext, actorUserId: string, entryId: string, dto: PatchEntryDto, opts: { skipComms?: boolean; expectStatusId?: string; skipRehireCheck?: boolean } = {}): Promise<PatchEntryResult> {
    let didHire = false;
    // The stage a template's triggerStageId is matched against for the post-commit comms hook.
    let commsStageId: string | null = null;

    const entry = await this.tenantPrisma.forTenant(context, async (tx) => {
      const existing = await tx.pipelineEntry.findFirst({
        where: { id: entryId, organizationId: context.organizationId as string },
        include: { job: { select: { pipelineId: true } }, status: { include: { stage: true } } },
      });
      if (!existing) throw new NotFoundException(`Pipeline entry ${entryId} not found`);
      // HIR-04: the board sends the status its card showed; a repeat or an out-of-date card is refused, never applied twice.
      if (opts.expectStatusId !== undefined) {
        if (dto.statusId !== undefined && existing.statusId === dto.statusId) throw new ConflictException('Already moved: this candidate is in that stage now.');
        if (existing.statusId !== opts.expectStatusId) throw new ConflictException(STALE_CARD);
      }
      const previousCategory = existing.status?.stage.category;

      let data: { statusId?: string; rejected: boolean; rejectedReason: string | null; rejectedAt: Date | null; archivedAt: Date | null; stageEnteredAt?: Date };
      const currentStage = existing.status?.stageId ?? existing.status?.stage?.id ?? null;
      let action: string;
      if (dto.statusId !== undefined) {
        const resolved = await this.pipelines.resolveStatus(context, dto.statusId);
        if (!resolved || resolved.stage.pipelineId !== existing.job.pipelineId) {
          throw new BadRequestException('status does not belong to the job pipeline');
        }
        const category = resolved.stage.category;
        // HIR-05 answer 272: past the first stage, a not-eligible ex-employee is stopped while the company setting is on.
        if (!opts.skipRehireCheck && (category === 'active' || category === 'offer' || category === 'hired')) {
          const first = await tx.pipelineStage.findFirst({ where: { pipelineId: resolved.stage.pipelineId, category: 'active' }, orderBy: { position: 'asc' }, select: { id: true } });
          if (first?.id !== resolved.stage.id) {
            const block = await rehireBlock(tx as unknown as Tx, context.organizationId as string, existing.candidateId);
            if (block) throw new ConflictException(block);
          }
        }
        // HIR-05 under 18 (rule set HIR.MINOR): no move past the first stage (screening) until a guardian consents.
        if (category === 'active' || category === 'offer' || category === 'hired') {
          const first = await tx.pipelineStage.findFirst({ where: { pipelineId: resolved.stage.pipelineId, category: 'active' }, orderBy: { position: 'asc' }, select: { id: true } });
          if (first?.id !== resolved.stage.id) {
            const hold = await minorHold(tx as unknown as Tx, context.organizationId as string, existing.candidateId, todayIst(), 'move');
            if (hold) throw new ConflictException(hold);
          }
        }
        data = {
          statusId: dto.statusId,
          rejected: category === 'rejected',
          rejectedReason: category === 'rejected' ? (dto.reason ?? null) : null,
          rejectedAt: category === 'rejected' ? new Date() : null,
          archivedAt: category === 'archived' ? new Date() : null,
          ...(resolved.stage.id !== currentStage ? { stageEnteredAt: new Date() } : {}),
        };
        action = 'entry.stage_changed';
        didHire = category === 'hired' && previousCategory !== 'hired';
        commsStageId = resolved.stage.id;

        // Blueprint hard-gate: entering a non-terminal ruled stage requires its rules to be met.
        // Terminal (rejected/archived) moves and same-stage status changes are never gated.
        const targetStage = resolved.stage;
        const currentStageId = existing.status?.stageId ?? existing.status?.stage?.id ?? null;
        const isStageChange = targetStage.id !== currentStageId;
        const isTerminalReject = category === 'rejected' || category === 'archived';
        if (isStageChange && !isTerminalReject) {
          const rules = parseRules(targetStage.rulesJson);
          if (rules.length) {
            const [linkExamRows, feedbackRows, invitations] = await Promise.all([
              tx.jobExam.findMany({ where: { jobId: existing.jobId }, select: { examId: true } }),
              tx.pipelineFeedback.findMany({ where: { entryId, organizationId: context.organizationId as string }, select: { rating: true, note: true } }),
              tx.invitation.findMany({
                where: { candidateId: existing.candidateId },
                include: { exam: { select: { title: true } }, attempt: { include: { result: true } } },
              }),
            ]);
            const examResults = deriveEntryExamResults(invitations as any, linkExamRows.map((l) => l.examId));
            const unmet = evaluateBlueprint(rules, {
              feedback: feedbackRows,
              examResults: examResults.map((r) => ({ examId: r.examId, passFail: r.passFail, score: r.score })),
              checklistTicks: parseChecklist(existing.blueprintChecklistJson),
            });
            if (unmet.length) throw new BadRequestException(`Cannot move to "${targetStage.name}": ${unmet.join('; ')}`);
          }
        }
      } else if (dto.rejected === true) {
        // Back-compat: a caller sending only `rejected:true` (no statusId) still lands the entry
        // on the pipeline's first rejected-category status, so statusId and the rejected mirror
        // never disagree. Skips (leaves statusId untouched) if the job has no pipeline yet --
        // shouldn't happen post-migration, but keeps this branch safe rather than throwing.
        let rejectStatusId: string | undefined;
        let rejectStageId: string | undefined;
        if (existing.job.pipelineId) {
          const rejectStage = await tx.pipelineStage.findFirst({
            where: { pipelineId: existing.job.pipelineId, category: 'rejected' },
            orderBy: { position: 'asc' },
            include: { statuses: { orderBy: { position: 'asc' }, take: 1 } },
          });
          rejectStatusId = rejectStage?.statuses[0]?.id;
          rejectStageId = rejectStage?.id;
        }
        // Edge case: a pipeline with no rejected-category stage (or one with no statuses on it)
        // leaves rejectStatusId undefined -- statusId stays whatever it already was while
        // `rejected` still flips true, since the reject-mirror flag must not be lost.
        data = {
          ...(rejectStatusId ? { statusId: rejectStatusId } : {}),
          rejected: true,
          rejectedReason: dto.reason ?? null,
          rejectedAt: new Date(),
          archivedAt: null,
          ...(rejectStageId && rejectStageId !== currentStage ? { stageEnteredAt: new Date() } : {}),
        };
        action = 'entry.rejected';
        commsStageId = rejectStageId ?? null;
      } else if (dto.rejected === false) {
        data = { rejected: false, rejectedReason: null, rejectedAt: null, archivedAt: null };
        action = 'entry.unrejected';
      } else {
        throw new BadRequestException('patchEntry requires a statusId or a rejected flag');
      }

      // With expectStatusId the write only lands if nobody moved the entry since it was read (two people at once).
      if (opts.expectStatusId !== undefined && !(await tx.pipelineEntry.updateMany({ where: { id: entryId, statusId: opts.expectStatusId }, data })).count) throw new ConflictException(STALE_CARD);
      const updated = opts.expectStatusId !== undefined ? await tx.pipelineEntry.findUniqueOrThrow({ where: { id: entryId } }) : await tx.pipelineEntry.update({ where: { id: entryId }, data });
      await this.audit.record(context, { actorUserId, action, entityType: 'pipeline_entry', entityId: entryId, metadata: { ...dto } });

      // Auto-archive siblings on hire (org toggle, defaults on): hiring a candidate for one job
      // archives their other active entries. Must run before recompute below -- recompute still
      // yields 'hired' for this candidate either way (hired beats archived).
      if (didHire) {
        const org = await tx.organization.findFirst({
          where: { id: context.organizationId as string },
          select: { autoArchiveSiblingsOnHire: true },
        });
        if (org?.autoArchiveSiblingsOnHire) {
          await tx.pipelineEntry.updateMany({
            where: { organizationId: context.organizationId as string, candidateId: existing.candidateId, archivedAt: null, id: { not: entryId } },
            data: { archivedAt: new Date() },
          });
        }
      }

      // Last write in the tx --
      // one recompute covers the statusId branch and both rejected branches since they converge here.
      await recomputeGlobalStage(tx, context.organizationId as string, existing.candidateId);
      return updated;
    });

    // Fan the hire out to integrations (webhook/chat/Zapier -> the org's HRIS for onboarding).
    // Post-commit, in its own guard so it fires regardless of the comms branch below and can never
    // affect the stage move that already persisted. emit() is itself never-throw. Gated on the
    // transition INTO a hired-category status (didHire, computed from the previous status's
    // category) so a re-save can't re-trigger onboarding.
    if (didHire) {
      try {
        const info = await this.tenantPrisma.forTenant(context, (tx) =>
          tx.pipelineEntry.findUnique({
            where: { id: entryId },
            select: { candidateId: true, jobId: true, candidate: { select: { name: true } }, job: { select: { title: true } } },
          }),
        );
        if (info) {
          await this.integrationEvents.emit(context.organizationId as string, 'candidate.hired', {
            subject: info.candidate?.name ?? '',
            roleTitle: info.job?.title ?? '',
            linkPath: `/candidates/${info.candidateId}`,
          });
          // Structured HRIS/ATS export on hire — separate from the generic event fan-out above
          // because it carries a full employee record (not the thin event summary) and posts with
          // the org's HRIS auth token. Own guard so a config/network failure can't affect the
          // persisted hire; the service is inert unless the org enabled HRIS export + set a URL.
          try {
            await this.hrisExport.exportOnHire(context.organizationId as string, info.candidateId, info.jobId);
          } catch (e) {
            this.logger.error(`HRIS export failed for entry ${entryId}`, e as Error);
          }
          // Stop any active nurture drips for a hired candidate. Own guard; never affects the hire.
          try {
            await this.drip.exitCandidate(context, info.candidateId, 'hired');
          } catch (e) {
            this.logger.error(`Drip exit-on-hire failed for entry ${entryId}`, e as Error);
          }
        }
      } catch (e) {
        this.logger.error(`candidate.hired emit failed for entry ${entryId}`, e as Error);
      }
    }

    // Stage-move comms hooks: run AFTER the tx above has committed. Each channel is wrapped in
    // its own fail-open try so a transient failure in one (e.g. resolveForStage hitting a
    // starved pool) can never surface as an error for a stage move that already persisted, and
    // can never swallow a result already resolved by another channel.
    let pendingMessage: PendingMessage | undefined;
    let pendingSmsMessage: PendingSmsMessage | undefined;
    let pendingWhatsappMessage: PendingWhatsappMessage | undefined;

    if (commsStageId && !opts.skipComms) {
      try {
        const tpl = await this.templates.resolveForStage(context, commsStageId);
        if (tpl?.triggerMode === 'auto') {
          // Fire-and-forget: the stage-move response must not block on email delivery.
          this.messages
            .sendMessage(context, null, entryId, { templateId: tpl.id, subject: tpl.subject, body: tpl.body, source: 'stage_auto' })
            .catch((e) => this.logger.error(`Auto-send candidate email failed for entry ${entryId}`, e));
        } else if (tpl?.triggerMode === 'prompt') {
          pendingMessage = { templateId: tpl.id, subject: tpl.subject, body: tpl.body };
        }
      } catch (e) {
        this.logger.error(`Post-commit comms resolution failed for entry ${entryId}`, e as Error);
      }

      try {
        const smsTpl = await this.smsTemplates.resolveForStage(context, commsStageId);
        if (smsTpl?.triggerMode === 'auto') {
          // Fire-and-forget: the stage-move response must not block on SMS delivery.
          this.candidateSms
            .sendSms(context, null, entryId, { templateId: smsTpl.id, body: smsTpl.body, source: 'stage_auto' })
            .catch((e) => this.logger.error(`Auto-send candidate SMS failed for entry ${entryId}`, e));
        } else if (smsTpl?.triggerMode === 'prompt') {
          pendingSmsMessage = { templateId: smsTpl.id, body: smsTpl.body };
        }
      } catch (e) {
        this.logger.error(`Post-commit SMS comms resolution failed for entry ${entryId}`, e as Error);
      }

      try {
        const waTpl = await this.whatsappTemplates.resolveForStage(context, commsStageId);
        if (waTpl?.triggerMode === 'auto') {
          // Fire-and-forget: the stage-move response must not block on WhatsApp delivery.
          this.candidateWhatsapp
            .sendWhatsapp(context, null, entryId, { templateId: waTpl.id, body: waTpl.body, source: 'stage_auto' })
            .catch((e) => this.logger.error(`Auto-send candidate WhatsApp failed for entry ${entryId}`, e));
        } else if (waTpl?.triggerMode === 'prompt') {
          pendingWhatsappMessage = { templateId: waTpl.id, body: waTpl.body };
        }
      } catch (e) {
        this.logger.error(`Post-commit WhatsApp comms resolution failed for entry ${entryId}`, e as Error);
      }
    }

    // Auto-enrol into any enabled drip campaign targeting the candidate's NEW global stage (recomputed
    // inside the committed tx above). Skipped on hire (that candidate is exiting drips, not joining).
    // Fire-and-forget in its own guard so it can't affect the stage move.
    if (!didHire) {
      this.drip.enrolOnStageChange(context, entryId).catch((e) => this.logger.error(`Drip enrol-on-stage failed for entry ${entryId}`, e as Error));
    }

    // Auto-fire any enabled candidate-experience survey whose triggerStage matches the candidate's
    // NEW global stage (recomputed inside the committed tx above) -- including 'rejected'. Fires on
    // hire too (a survey can target 'hired'). Fire-and-forget in its own guard; can't affect the move.
    this.surveys.triggerOnStageChange(context, entryId).catch((e) => this.logger.error(`Survey trigger-on-stage failed for entry ${entryId}`, e as Error));

    return {
      entry,
      ...(pendingMessage ? { pendingMessage } : {}),
      ...(pendingSmsMessage ? { pendingSmsMessage } : {}),
      ...(pendingWhatsappMessage ? { pendingWhatsappMessage } : {}),
    };
  }

  async linkExam(context: TenantContext, actorUserId: string, jobId: string, examId: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const job = await tx.job.findFirst({ where: { id: jobId, organizationId: context.organizationId as string } });
      if (!job) throw new NotFoundException(`Job ${jobId} not found`);

      await tx.jobExam.upsert({
        where: { jobId_examId: { jobId, examId } },
        create: { organizationId: context.organizationId as string, jobId, examId },
        update: {},
      });

      // Backfill: every candidate already invited to this exam gets a stamp-if-absent entry.
      const invitations = await tx.invitation.findMany({ where: { examId }, select: { candidateId: true } });
      const candidateIds = invitations.map((i) => i.candidateId);
      await this.syncEntriesForInvitations(tx, context, examId, candidateIds);

      await this.audit.record(context, {
        actorUserId,
        action: 'job.exam_linked',
        entityType: 'job',
        entityId: jobId,
        metadata: { examId },
      });
    });
    return { success: true };
  }

  async unlinkExam(context: TenantContext, actorUserId: string, jobId: string, examId: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      // deleteMany, not delete: the link may already be gone (double-click, already
      // unlinked) and unlinking a non-existent link should be a no-op, not a 404/error.
      await tx.jobExam.deleteMany({ where: { jobId, examId } });
      await this.audit.record(context, {
        actorUserId,
        action: 'job.exam_unlinked',
        entityType: 'job',
        entityId: jobId,
        metadata: { examId },
      });
    });
    return { success: true };
  }

  /**
   * Stamps an `enteredVia='exam'` pipeline entry for every (job linked to `examId`) x
   * candidate pair. Runs inside the CALLER's transaction (e.g. invitations.bulkInvite's own
   * forTenant, or linkExam's) rather than opening its own -- so entry creation is atomic with
   * whatever triggered it (an invitation being sent, or a job being linked to an exam).
   * Stamp-if-absent (update:{}): never resets an existing entry's stage/enteredVia.
   */
  async syncEntriesForInvitations(tx: any, context: TenantContext, examId: string, candidateIds: string[]): Promise<void> {
    const links = await tx.jobExam.findMany({ where: { examId }, select: { jobId: true } });
    if (!links.length) return; // no job linked -- nothing was (or could be) upserted, nothing to recompute
    for (const { jobId } of links) {
      for (const candidateId of candidateIds) {
        await tx.pipelineEntry.upsert({
          where: { jobId_candidateId: { jobId, candidateId } },
          create: { organizationId: context.organizationId as string, jobId, candidateId, enteredVia: 'exam' },
          update: {},
        });
      }
    }
    // Recompute once per distinct candidate (not once per job x candidate upsert above).
    for (const candidateId of new Set(candidateIds)) {
      await recomputeGlobalStage(tx, context.organizationId as string, candidateId);
    }
  }

  // Called from within an existing forTenant transaction (walk-in register, or setJob's backfill)
  // so entry creation is atomic with whatever triggered it. Stamp-if-absent: never resets an
  // existing entry's stage/enteredVia (a candidate already at 'interview' isn't yanked back).
  async upsertDriveEntry(tx: any, context: TenantContext, jobId: string, candidateId: string): Promise<void> {
    await tx.pipelineEntry.upsert({
      where: { jobId_candidateId: { jobId, candidateId } },
      create: { organizationId: context.organizationId as string, jobId, candidateId, enteredVia: 'drive' },
      update: {},
    });
    await recomputeGlobalStage(tx, context.organizationId as string, candidateId);
  }

  async deleteEntry(context: TenantContext, actorUserId: string, entryId: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const existing = await tx.pipelineEntry.findFirst({ where: { id: entryId, organizationId: context.organizationId as string } });
      if (!existing) throw new NotFoundException(`Pipeline entry ${entryId} not found`);
      await tx.pipelineEntry.delete({ where: { id: entryId } });
      await this.audit.record(context, { actorUserId, action: 'entry.removed', entityType: 'pipeline_entry', entityId: entryId });
      // Last write in the tx: the deleted entry can no longer keep the candidate at its old stage
      // (e.g. still 'engaged' after their only entry is gone).
      await recomputeGlobalStage(tx, context.organizationId as string, existing.candidateId);
    });
    return { success: true };
  }

  async addFeedback(context: TenantContext, userId: string, entryId: string, dto: AddFeedbackDto): Promise<PipelineFeedback> {
    if (!dto.note?.trim() && dto.rating == null) throw new BadRequestException('note or rating required');
    const { created, candidateId, candidateName, mentioned } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const entry = await tx.pipelineEntry.findFirst({
        where: { id: entryId, organizationId: context.organizationId as string },
        select: { id: true, candidateId: true, candidate: { select: { name: true } } },
      });
      if (!entry) throw new NotFoundException(`Pipeline entry ${entryId} not found`);

      // Answer 3328: the note is rich text. Mentions resolve only for teammates; a picture or file must already be on this
      // candidate's notes or be the writer's own upload. A note that is empty once cleaned counts as no note.
      const c = { organizationId: context.organizationId as string, isSuperAdmin: false, userId };
      // Plain text (the older screens) is kept as it was.
      const onEntry = (await tx.pipelineFeedback.findMany({ where: { entryId }, select: { note: true } })).map((f: { note: string | null }) => f.note);
      const rich = await richField(tx, c, dto.note ?? null, { max: 5000, label: 'the note', mentions: 'teammates', old: onEntry });
      const note = rich?.html ?? null;
      if (!note && dto.rating == null) throw new BadRequestException('note or rating required');

      const created = await tx.pipelineFeedback.create({
        data: { organizationId: context.organizationId as string, entryId, authorUserId: userId, note, rating: dto.rating ?? null },
      });
      await this.audit.record(context, {
        actorUserId: userId,
        action: 'feedback.added',
        entityType: 'pipeline_entry',
        entityId: entryId,
        metadata: { rating: dto.rating ?? null },
      });
      return { created, candidateId: entry.candidateId, candidateName: entry.candidate?.name ?? null, mentioned: (rich?.mentionedUserIds ?? []).filter((u) => u !== userId) };
    });

    // Notify @mentioned teammates -- post-commit, own tx, never breaks the feedback write.
    if (mentioned.length) {
      try {
        await this.notifications.notify(context, userId, mentioned, TEXT_MENTION, { entityType: 'pipeline_entry', entityId: entryId, contextText: candidateName, linkPath: `/candidates/${candidateId}` });
      } catch (e) {
        this.logger.error(`mention notification failed for entry ${entryId}`, e as Error);
      }
    }
    // Older screens pass picked ids instead of mentions in the text.
    const picked = (dto.mentionedUserIds ?? []).filter((u) => !mentioned.includes(u));
    if (picked.length) {
      try {
        await this.notifications.createMentions(context, userId, picked, {
          entityType: 'pipeline_entry',
          entityId: entryId,
          contextText: candidateName,
          linkPath: `/candidates/${candidateId}`,
        });
      } catch (e) {
        this.logger.error(`mention notification failed for entry ${entryId}`, e as Error);
      }
    }
    return created;
  }

  // Assign (or unassign, with both null) a candidate to a teammate OR a group (XOR). Notifies the
  // new assignee (a user, or every member of the group).
  async assignEntry(context: TenantContext, actorUserId: string, entryId: string, target: { userId?: string | null; groupId?: string | null }): Promise<{ success: true }> {
    const orgId = context.organizationId as string;
    const userId = target.userId ?? null;
    const groupId = target.groupId ?? null;
    if (userId && groupId) throw new BadRequestException('Assign to a user or a group, not both');

    const { candidateId, candidateName, memberIds } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const entry = await tx.pipelineEntry.findFirst({
        where: { id: entryId, organizationId: orgId },
        select: { id: true, candidateId: true, candidate: { select: { name: true } } },
      });
      if (!entry) throw new NotFoundException(`Pipeline entry ${entryId} not found`);
      let members: string[] = [];
      if (userId) {
        const user = await tx.user.findFirst({ where: { id: userId, organizationId: orgId }, select: { id: true } });
        if (!user) throw new BadRequestException('Assignee is not a member of this organization');
      } else if (groupId) {
        const group = await tx.userGroup.findFirst({ where: { id: groupId, organizationId: orgId }, select: { id: true } });
        if (!group) throw new BadRequestException('Group is not part of this organization');
        const rows = await tx.userGroupMember.findMany({ where: { organizationId: orgId, groupId }, select: { userId: true } });
        members = rows.map((r: { userId: string }) => r.userId);
      }
      await tx.pipelineEntry.update({ where: { id: entryId }, data: { assignedUserId: userId, assignedGroupId: groupId } });
      await this.audit.record(context, {
        actorUserId,
        action: 'entry.assigned',
        entityType: 'pipeline_entry',
        entityId: entryId,
        metadata: { assignedUserId: userId, assignedGroupId: groupId },
      });
      return { candidateId: entry.candidateId, candidateName: entry.candidate?.name ?? null, memberIds: members };
    });

    // Notify the new assignee(s) (post-commit; notify drops the actor, so self-assign is silent).
    const recipients = userId ? [userId] : memberIds;
    if (recipients.length) {
      try {
        await this.notifications.notify(context, actorUserId, recipients, 'assigned', {
          entityType: 'pipeline_entry',
          entityId: entryId,
          contextText: candidateName,
          linkPath: `/candidates/${candidateId}`,
        });
      } catch (e) {
        this.logger.error(`assignment notification failed for entry ${entryId}`, e as Error);
      }
    }
    return { success: true };
  }

  // Bulk apply one action across selected entries, reusing the single-entry choke points
  // (patchEntry/assignEntry) so every per-entry rule — blueprint gate, hire fan-out, stage-move
  // comms, audit — runs exactly as it does one at a time. Each entry is independent: a failure
  // (blueprint block, a status from a different pipeline, a vanished entry) is captured in `skipped`
  // rather than failing the batch. The per-entry pendingMessage/comms review is intentionally
  // dropped here — a bulk move can't open 200 compose modals; server-side triggered comms still fire.
  async bulkPatchEntries(
    context: TenantContext,
    actorUserId: string,
    dto: BulkPatchEntriesDto,
  ): Promise<{ succeeded: string[]; skipped: { entryId: string; reason: string }[] }> {
    const succeeded: string[] = [];
    const skipped: { entryId: string; reason: string }[] = [];
    for (const entryId of dto.entryIds) {
      try {
        if (dto.action === 'assign') {
          await this.assignEntry(context, actorUserId, entryId, {
            userId: dto.assigneeUserId ?? null,
            groupId: dto.assigneeGroupId ?? null,
          });
        } else if (dto.action === 'reject') {
          await this.patchEntry(context, actorUserId, entryId, { rejected: true, reason: dto.reason });
        } else {
          if (!dto.statusId) throw new BadRequestException('statusId is required to move entries');
          await this.patchEntry(context, actorUserId, entryId, { statusId: dto.statusId, reason: dto.reason });
        }
        succeeded.push(entryId);
      } catch (e) {
        skipped.push({ entryId, reason: e instanceof Error ? e.message : 'failed' });
      }
    }
    return { succeeded, skipped };
  }

  // Ticks (or unticks) one checklist item on the entry's blueprintChecklistJson blob, merging
  // with whatever's already there (a stage's checklist rule only cares whether its own item ids
  // are ticked true, so unrelated ticks from other stages'/rules' items are preserved verbatim).
  async setChecklistItem(context: TenantContext, actorUserId: string, entryId: string, itemId: string, done: boolean): Promise<{ success: true }> {
    const orgId = context.organizationId as string;
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const entry = await tx.pipelineEntry.findFirst({ where: { id: entryId, organizationId: orgId }, select: { id: true, blueprintChecklistJson: true } });
      if (!entry) throw new NotFoundException(`Pipeline entry ${entryId} not found`);
      const ticks = parseChecklist(entry.blueprintChecklistJson);
      if (done) ticks[itemId] = true; else delete ticks[itemId];
      await tx.pipelineEntry.update({ where: { id: entryId }, data: { blueprintChecklistJson: JSON.stringify(ticks) } });
    });
    await this.audit.record(context, { actorUserId, action: 'entry.checklist_changed', entityType: 'pipeline_entry', entityId: entryId, metadata: { itemId, done } });
    return { success: true };
  }

  async listFeedback(context: TenantContext, entryId: string, viewerUserId?: string): Promise<FeedbackRow[]> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const entry = await tx.pipelineEntry.findFirst({ where: { id: entryId, organizationId: context.organizationId as string } });
      if (!entry) throw new NotFoundException(`Pipeline entry ${entryId} not found`);
      // HIR-13: an internal applicant's current manager never reads the application's notes (as if it did not exist).
      if (viewerUserId && (await hiddenFromManager(tx, entry.organizationId, viewerUserId, [entryId])).size) throw new NotFoundException(`Pipeline entry ${entryId} not found`);

      const feedback = await tx.pipelineFeedback.findMany({ where: { entryId }, orderBy: { createdAt: 'desc' } });
      const authorIds = [...new Set(feedback.map((f: PipelineFeedback) => f.authorUserId))];
      const authors = await tx.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, name: true } });
      const nameById = new Map(authors.map((a: { id: string; name: string | null }) => [a.id, a.name]));

      return feedback.map((f: PipelineFeedback) => ({
        id: f.id,
        authorUserId: f.authorUserId,
        authorName: nameById.get(f.authorUserId) ?? null,
        note: f.note,
        rating: f.rating,
        createdAt: f.createdAt,
      }));
    });
  }
}
