import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { lockedFieldEdits } from '@exam-platform/shared';
import { Candidate, CandidateProfile, Prisma } from '@prisma/client';
import { CHILDREN_KEY } from '../recycle-bin/bin';
import { TenantPrismaService } from '@exam-platform/shared';
import { TenantContext } from '@exam-platform/shared';
import { AuditService } from '@exam-platform/shared';
import { BlobStorageService, BlobDeleteOutcome } from '@exam-platform/shared';
import { QuotaService } from '../billing/quota.service';
import { FieldPermissionsService } from '../field-permissions/field-permissions.service';
import { redactFields, redactMany } from '../field-permissions/redact';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { UpdateCandidateDto } from './dto/update-candidate.dto';
import { UpdateSmsOptOutDto } from './dto/update-sms-opt-out.dto';
import {
  upsertCustomFieldValues,
  serializeCustomFieldValues,
  CustomFieldDefinitionLite,
  CustomFieldRead,
} from '../custom-fields/custom-field-values';
import { parseCandidateCsv } from './csv-parser';
import { resolvePaginationParams, buildPaginatedResponse, PaginatedResponse } from '../common/paginated-response';
import { signProctoringEvidence } from '../common/sign-proctoring-evidence';

interface CandidateFilters {
  page?: string;
  pageSize?: string;
  search?: string;
  status?: string;
  globalStage?: string;
}

// A recruiter's erase-candidate click sits on this call, and one candidate's evidence blobs
// span every attempt they ever sat -- unbounded, sequential deletes would turn that into a
// multi-minute synchronous request. Bound both the fan-out and the per-call latency, mirroring
// attempt.service.ts's SCREENSHOT_UPLOAD_TIMEOUT_MS/withTimeout pattern for the upload side of
// the same blobs.
const EVIDENCE_DELETE_CONCURRENCY = 10;
const EVIDENCE_DELETE_TIMEOUT_MS = 3000;
// Overall ceiling on the delete phase's wall clock, on top of the per-call timeout above. A
// batch is only admitted if it can finish inside this budget even in the worst case (every
// delete in it degrading to the full per-call timeout) -- so the phase's own wall clock never
// exceeds this number, unlike a plain "check the clock, then run anyway" loop which could run
// one more full timeout past it. This phase runs synchronously inside a recruiter's HTTP
// request, *after* the Prisma transaction and audit write already in that same request, so the
// budget leaves headroom under common reverse-proxy/gateway default request timeouts (e.g. a
// 30s nginx or Azure App Service front door default) rather than spending the whole 30s itself.
// At worst case this still attempts 6 batches (60 blobs) before giving up; a healthy store
// clears many times that in the same budget.
const EVIDENCE_DELETE_BUDGET_MS = 20_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// The database reference to a failed-or-unattempted evidence blob is gone the moment this
// function's caller returns (metadataJson is already null by then) -- this is the only
// remaining way to point someone at the file. Safe to log: strips scheme, host, and any query
// string (a SAS token, if this URL ever carried one), keeping only the path inside the
// container so an operator can look the blob up by hand.
//
// evidenceUrls also carries legacy inline `data:` URIs (image bytes, base64-encoded, straight
// in the string -- see blob-storage.service.ts's "inline data: URIs from before this fix").
// `new URL()` parses those happily, and for an opaque scheme like `data:` its `.pathname` *is*
// the entire opaque body -- slicing that would log the candidate's own webcam/screenshot bytes
// into the one log the erase does not control the retention of. Only ever slice a real
// hierarchical http(s) blob URL; anything else is reported as unparseable rather than sliced.
function blobPathForLogging(blobUrl: string): string {
  try {
    const url = new URL(blobUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return '(inline or non-URL evidence value)';
    }
    const [, , ...containerRelative] = url.pathname.split('/');
    const path = containerRelative.length > 0 ? containerRelative.join('/') : url.pathname;
    try {
      return decodeURIComponent(path);
    } catch {
      return path; // malformed percent-encoding -- log the raw (still scheme/host/query-free) path
    }
  } catch {
    return '(unparseable evidence URL)';
  }
}

// Logging hundreds of paths on one line risks a truncated log pipeline silently dropping the
// tail -- the only surviving record of those blobs. Chunk into numbered groups instead.
const LOG_CHUNK_SIZE = 50;
function chunkedLogLines(label: string, paths: string[]): string[] {
  const lines: string[] = [];
  for (let i = 0; i < paths.length; i += LOG_CHUNK_SIZE) {
    const chunk = paths.slice(i, i + LOG_CHUNK_SIZE);
    const suffix = paths.length > LOG_CHUNK_SIZE ? ` [${i + 1}-${i + chunk.length} of ${paths.length}]` : '';
    lines.push(`${label}${suffix}: ${chunk.join(', ')}`);
  }
  return lines;
}

export type CandidateListItem = Omit<Candidate, 'email'> & {
  email: string | null;
  invitationCount: number;
  customFields: CustomFieldRead[];
};

// Governed fields (email/phone) can come back nulled by field-level permission redaction, so the
// shape returned to a caller with fields hidden is not the plain Prisma `Candidate` any more.
export type RedactedCandidate = Omit<Candidate, 'email' | 'phone'> & { email: string | null; phone: string | null };

// Selects exactly the columns upsertCustomFieldValues/serializeCustomFieldValues need --
// shared by create, update and list so the definition query stays identical everywhere.
const CANDIDATE_DEFINITION_SELECT = {
  id: true,
  key: true,
  label: true,
  fieldType: true,
  optionsJson: true,
  required: true,
} as const;

export interface BulkUploadResult {
  created: number;
  updated: number;
  errors: { row: number; reason: string }[];
}

export interface CandidateDataExport {
  candidate: { id: string; email: string | null; name: string; phone: string | null; createdAt: Date };
  invitations: {
    id: string; examTitle: string; status: string; invitedAt: Date; expiresAt: Date; revokedAt: Date | null;
  }[];
  attempts: {
    id: string; examTitle: string; status: string; startedAt: Date; submittedAt: Date | null; deviceFingerprint: string | null;
    result: { score: number; maxScore: number; percentage: number; passFail: string | null } | null;
    answers: { questionText: string; selectedOptions: string[]; isCorrect: boolean | null; marksAwarded: number | null }[];
    proctoringEvents: { eventType: string; severity: string; occurredAt: Date; metadata: Record<string, unknown> | null }[];
    proctoringAnalysis: { status: string; riskLevel: string | null; summary: string | null } | null;
    insight: { status: string; summary: string | null } | null;
    messages: { body: string; sentAt: Date; readAt: Date | null }[];
    // Special-category biometric data. Erase already reaches it, so the subject-access path
    // must too -- a face reference image the subject cannot see in their own export is data
    // held about them that they were never told about.
    faceEnrolment: {
      status: string;
      capturedAt: Date | null;
      consentAt: Date | null;
      referenceImageUrl: string | null;
    } | null;
  }[];
}

@Injectable()
export class CandidatesService {
  private readonly logger = new Logger(CandidatesService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
    private readonly blobStorage: BlobStorageService,
    private readonly quota: QuotaService,
    private readonly fieldPerms: FieldPermissionsService,
  ) {}

  // Soft limit: never blocks the create -- warns + emails admins once per threshold/period.
  // Only wired to the recruiter-initiated add (below) and bulkUpload; deliberately NOT wired
  // to public-applications.service.ts's candidate upsert, which stays lean and must not email
  // admins on every applicant (public apply is a separate, unauthenticated create path).
  private async warnSoftCandidateLimit(context: TenantContext): Promise<void> {
    try {
      await this.quota.checkSoftLimit(context, 'candidates');
    } catch (error) {
      this.logger.error('Soft candidate-limit check failed', error as Error);
    }
  }

  async create(context: TenantContext, dto: CreateCandidateDto): Promise<Candidate & { customFields?: CustomFieldRead[] }> {
    const candidate = await this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const existing = await tx.candidate.findFirst({
        where: { organizationId, email: dto.email },
      });
      if (existing) {
        throw new ConflictException(`A candidate with email ${dto.email} already exists`);
      }
      const created = await tx.candidate.create({
        data: { organizationId, email: dto.email, name: dto.name, phone: dto.phone },
      });
      if (dto.customFields === undefined) {
        return created;
      }
      const defs = (await tx.customFieldDefinition.findMany({
        where: { organizationId, entityType: 'candidate', archivedAt: null },
        select: CANDIDATE_DEFINITION_SELECT,
      })) as CustomFieldDefinitionLite[];
      await upsertCustomFieldValues(tx, organizationId, 'candidate', created.id, defs, dto.customFields);
      const rows = await tx.customFieldValue.findMany({
        where: { organizationId, entityType: 'candidate', entityId: created.id },
      });
      return { ...created, customFields: serializeCustomFieldValues(rows, defs) };
    });
    await this.warnSoftCandidateLimit(context);
    return candidate;
  }

  async list(context: TenantContext, filters: CandidateFilters, role: string): Promise<PaginatedResponse<CandidateListItem>> {
    const { page, pageSize, skip, take } = resolvePaginationParams(filters.page, filters.pageSize);
    const result = await this.tenantPrisma.forTenant(context, async (tx) => {
      const where = {
        organizationId: context.organizationId as string,
        // M10 AT4: a merged-away candidate is a tombstone; it lives on only behind its kept candidate.
        mergedIntoId: null,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.globalStage ? { globalStage: filters.globalStage } : {}),
        ...(filters.search ? { OR: [{ name: { contains: filters.search, mode: 'insensitive' as const } }, { email: { contains: filters.search, mode: 'insensitive' as const } }] } : {}),
      };
      const [candidates, total] = await Promise.all([
        tx.candidate.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
        tx.candidate.count({ where }),
      ]);

      // The UI only offers Delete for candidates with no exam history, so the
      // count travels with the row rather than needing a per-card follow-up call.
      const candidateIds = candidates.map((candidate) => candidate.id);
      let invitationGroups: { candidateId: string; _count: { _all: number } }[] = [];
      let defs: CustomFieldDefinitionLite[] = [];
      let valueRows: { entityId: string; definitionId: string; valueText: string | null; valueNumber: number | null; valueDate: Date | null }[] = [];
      if (candidateIds.length > 0) {
        // One definitions query and one values query for the whole page -- not per candidate.
        [invitationGroups, defs, valueRows] = await Promise.all([
          tx.invitation.groupBy({ by: ['candidateId'], where: { candidateId: { in: candidateIds } }, _count: { _all: true } }),
          tx.customFieldDefinition.findMany({
            where: { organizationId: context.organizationId as string, entityType: 'candidate', archivedAt: null },
            select: CANDIDATE_DEFINITION_SELECT,
          }) as Promise<CustomFieldDefinitionLite[]>,
          tx.customFieldValue.findMany({
            where: { organizationId: context.organizationId as string, entityType: 'candidate', entityId: { in: candidateIds } },
          }),
        ]);
      }
      const countByCandidate = new Map(invitationGroups.map((group) => [group.candidateId, group._count._all]));
      const valuesByCandidate = new Map<string, typeof valueRows>();
      for (const row of valueRows) {
        const forCandidate = valuesByCandidate.get(row.entityId) ?? [];
        forCandidate.push(row);
        valuesByCandidate.set(row.entityId, forCandidate);
      }

      const data = candidates.map((candidate) => ({
        ...candidate,
        invitationCount: countByCandidate.get(candidate.id) ?? 0,
        customFields: serializeCustomFieldValues(valuesByCandidate.get(candidate.id) ?? [], defs),
      }));
      return buildPaginatedResponse(data, total, page, pageSize);
    });

    const hidden = await this.fieldPerms.getHiddenFields(context, role, 'candidate');
    result.data = redactMany(result.data, hidden);
    return result;
  }

  async update(
    context: TenantContext,
    actorUserId: string,
    candidateId: string,
    dto: UpdateCandidateDto,
    // Caller's role, for field-level write enforcement (a read-only/hidden candidate field can't be
    // changed). Optional: undefined skips enforcement; the controller always passes it.
    role?: string,
  ): Promise<Candidate & { customFields?: CustomFieldRead[] }> {
    const lockedFields = role ? await this.fieldPerms.getLockedFields(context, role, 'candidate') : new Set<string>();
    const updated = await this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, organizationId },
      });
      if (!candidate) {
        throw new NotFoundException(`Candidate ${candidateId} not found`);
      }
      // An erased candidate's name/email are deliberately redacted placeholders;
      // letting them be edited back would undo the erasure.
      if (candidate.erasedAt) {
        throw new ConflictException('An erased candidate cannot be edited');
      }

      // Field-level write enforcement: reject changing a candidate field this role may not edit.
      if (lockedFields.size) {
        const violations = lockedFieldEdits(lockedFields, dto as Record<string, unknown>, candidate as Record<string, unknown>);
        if (violations.length) throw new ForbiddenException(`These fields are read-only for your role: ${violations.join(', ')}`);
      }

      if (dto.email && dto.email !== candidate.email) {
        const clash = await tx.candidate.findFirst({
          where: { organizationId, email: dto.email, id: { not: candidateId } },
        });
        if (clash) {
          throw new ConflictException(`A candidate with email ${dto.email} already exists`);
        }
      }

      const updatedCandidate = await tx.candidate.update({
        where: { id: candidateId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone || null } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
      });

      // customFields is the COMPLETE set of active values -- omitted means "leave untouched",
      // so definitions/values are loaded and touched only when the caller actually sent it.
      if (dto.customFields === undefined) {
        return updatedCandidate;
      }
      const defs = (await tx.customFieldDefinition.findMany({
        where: { organizationId, entityType: 'candidate', archivedAt: null },
        select: CANDIDATE_DEFINITION_SELECT,
      })) as CustomFieldDefinitionLite[];
      await upsertCustomFieldValues(tx, organizationId, 'candidate', candidateId, defs, dto.customFields);
      const rows = await tx.customFieldValue.findMany({
        where: { organizationId, entityType: 'candidate', entityId: candidateId },
      });
      return { ...updatedCandidate, customFields: serializeCustomFieldValues(rows, defs) };
    });

    await this.audit.record(context, {
      actorUserId,
      action: 'candidate.updated',
      entityType: 'candidate',
      entityId: candidateId,
      metadata: { fields: Object.keys(dto) },
    });

    return updated;
  }

  // SMS consent is legally distinct from the candidate's active/inactive status, so it lives
  // on its own toggle rather than folded into update()'s general field set -- mirrors how
  // erase() gets its own dedicated endpoint instead of being just another PATCH field.
  async setSmsOptOut(
    context: TenantContext,
    actorUserId: string,
    candidateId: string,
    dto: UpdateSmsOptOutDto,
  ): Promise<{ id: string; smsOptedOutAt: Date | null }> {
    const updated = await this.tenantPrisma.forTenant(context, async (tx) => {
      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, organizationId: context.organizationId as string },
      });
      if (!candidate) {
        throw new NotFoundException(`Candidate ${candidateId} not found`);
      }
      return tx.candidate.update({
        where: { id: candidateId },
        data: { smsOptedOutAt: dto.optedOut ? new Date() : null },
      });
    });

    await this.audit.record(context, {
      actorUserId,
      action: dto.optedOut ? 'candidate.sms_opted_out' : 'candidate.sms_opted_in',
      entityType: 'candidate',
      entityId: candidateId,
    });

    return { id: updated.id, smsOptedOutAt: updated.smsOptedOutAt };
  }

  async remove(context: TenantContext, actorUserId: string, candidateId: string): Promise<{ id: string }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, organizationId: context.organizationId as string },
      });
      if (!candidate) {
        throw new NotFoundException(`Candidate ${candidateId} not found`);
      }
      // Deleting a candidate who has been invited would orphan their invitations,
      // attempts and results -- deactivating is the supported path for those.
      const invitationCount = await tx.invitation.count({ where: { candidateId } });
      if (invitationCount > 0) {
        throw new ConflictException(
          `Candidate ${candidateId} has ${invitationCount} invitation(s) and cannot be deleted -- mark them inactive instead`,
        );
      }
      await tx.candidate.update({
        where: { id: candidateId },
        data: { deletedAt: new Date(), deletedByUserId: actorUserId },
      });
    });

    await this.audit.record(context, {
      actorUserId,
      action: 'candidate.deleted',
      entityType: 'candidate',
      entityId: candidateId,
    });

    return { id: candidateId };
  }

  // Bulk soft-delete: reuses remove() per candidate so the same guard (invited candidates can't be
  // deleted) and audit apply. Independent per item — a blocked/missing candidate lands in `skipped`
  // rather than failing the whole batch (the repo's bulk convention).
  async bulkRemove(
    context: TenantContext,
    actorUserId: string,
    candidateIds: string[],
  ): Promise<{ deleted: string[]; skipped: { candidateId: string; reason: string }[] }> {
    const deleted: string[] = [];
    const skipped: { candidateId: string; reason: string }[] = [];
    for (const candidateId of candidateIds) {
      try {
        await this.remove(context, actorUserId, candidateId);
        deleted.push(candidateId);
      } catch (e) {
        skipped.push({ candidateId, reason: e instanceof Error ? e.message : 'failed' });
      }
    }
    return { deleted, skipped };
  }

  // WhatsApp opt-in is legally distinct from email/SMS (Candidate.emailOptedOutAt is a
  // separate column) -- a recruiter toggles this independently of the email unsubscribe
  // state. Enforced at send time by candidate-whatsapp, not here.
  async setWhatsappOptOut(
    context: TenantContext,
    actorUserId: string,
    candidateId: string,
    optedOut: boolean,
  ): Promise<{ id: string; whatsappOptedOutAt: Date | null }> {
    const updated = await this.tenantPrisma.forTenant(context, async (tx) => {
      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, organizationId: context.organizationId as string },
      });
      if (!candidate) {
        throw new NotFoundException(`Candidate ${candidateId} not found`);
      }
      return tx.candidate.update({
        where: { id: candidateId },
        data: { whatsappOptedOutAt: optedOut ? new Date() : null },
      });
    });

    await this.audit.record(context, {
      actorUserId,
      action: optedOut ? 'candidate.whatsapp_opted_out' : 'candidate.whatsapp_opted_in',
      entityType: 'candidate',
      entityId: candidateId,
    });

    return { id: updated.id, whatsappOptedOutAt: updated.whatsappOptedOutAt };
  }

  async lookupByEmail(context: TenantContext, email: string, role: string): Promise<RedactedCandidate> {
    const candidate = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.candidate.findFirst({
        where: { organizationId: context.organizationId as string, email },
      }),
    );
    if (!candidate) {
      throw new NotFoundException(`No candidate found with email ${email}`);
    }
    const hidden = await this.fieldPerms.getHiddenFields(context, role, 'candidate');
    return redactFields(candidate, hidden);
  }

  async bulkUpload(context: TenantContext, csvContent: string): Promise<BulkUploadResult> {
    const { rows, errors } = parseCandidateCsv(csvContent);

    const result = await this.tenantPrisma.forTenant(context, async (tx) => {
      let created = 0;
      let updated = 0;

      for (const row of rows) {
        const existing = await tx.candidate.findFirst({
          where: { organizationId: context.organizationId as string, email: row.email },
        });
        if (existing) {
          await tx.candidate.update({
            where: { id: existing.id },
            data: { name: row.name, phone: row.phone },
          });
          updated += 1;
        } else {
          await tx.candidate.create({
            data: {
              organizationId: context.organizationId as string,
              email: row.email,
              name: row.name,
              phone: row.phone,
            },
          });
          created += 1;
        }
      }

      return { created, updated, errors };
    });

    // Once per batch, not per row -- and only when the batch actually created someone.
    if (result.created > 0) {
      await this.warnSoftCandidateLimit(context);
    }
    return result;
  }

  async getProfile(context: TenantContext, candidateId: string): Promise<CandidateProfile | null> {
    return this.tenantPrisma.forTenant(context, (tx) =>
      tx.candidateProfile.findFirst({ where: { candidateId, organizationId: context.organizationId as string } }),
    );
  }

  async getResumeUrl(context: TenantContext, candidateId: string): Promise<{ url: string }> {
    const resumePath = await this.tenantPrisma.forTenant(context, async (tx) => {
      const profile = await tx.candidateProfile.findFirst({
        where: { candidateId, organizationId: context.organizationId as string },
      });
      // M10 AT3: a résumé from the public apply page is handed out only once the virus check passed.
      if (profile?.resumePath && profile.resumeScan !== 'clean') throw new ConflictException(profile.resumeScan === 'infected' ? 'This résumé was blocked by the virus check.' : 'This résumé is waiting for the virus check.');
      return profile?.resumePath ?? null;
    });
    if (!resumePath) throw new NotFoundException(`No résumé on file for candidate ${candidateId}`);
    const url = await this.blobStorage.signIfOurs(resumePath);
    return { url: url as string };
  }

  async exportData(context: TenantContext, actorUserId: string, candidateId: string, role: string): Promise<CandidateDataExport> {
    const exportPayload = await this.tenantPrisma.forTenant(context, async (tx) => {
      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, organizationId: context.organizationId as string },
      });
      if (!candidate) {
        throw new NotFoundException(`Candidate ${candidateId} not found`);
      }

      const invitations = await tx.invitation.findMany({
        where: { candidateId },
        orderBy: { invitedAt: 'desc' },
        include: {
          exam: { select: { title: true } },
          attempt: {
            include: {
              result: true,
              answers: { include: { question: { select: { text: true, options: { select: { id: true, text: true } } } } } },
              proctoringEvents: { orderBy: { occurredAt: 'asc' } },
              proctoringAnalysis: true,
              insight: true,
              faceEnrolment: true,
              messages: { orderBy: { sentAt: 'asc' } },
            },
          },
        },
      });

      return {
        candidate: {
          id: candidate.id, email: candidate.email, name: candidate.name, phone: candidate.phone, createdAt: candidate.createdAt,
        },
        invitations: invitations.map((invitation) => ({
          id: invitation.id, examTitle: invitation.exam.title, status: invitation.status,
          invitedAt: invitation.invitedAt, expiresAt: invitation.expiresAt, revokedAt: invitation.revokedAt,
        })),
        attempts: await Promise.all(
          invitations
            .filter((invitation) => invitation.attempt !== null)
            .map(async (invitation) => {
              const attempt = invitation.attempt!;
              return {
                id: attempt.id, examTitle: invitation.exam.title, status: attempt.status,
                startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, deviceFingerprint: attempt.deviceFingerprint,
                result: attempt.result
                  ? { score: attempt.result.score, maxScore: attempt.result.maxScore, percentage: attempt.result.percentage, passFail: attempt.result.passFail }
                  : null,
                answers: attempt.answers.map((answer) => {
                  const selectedIds: string[] = JSON.parse(answer.selectedOptionIdsJson);
                  const optionTextById = new Map(answer.question.options.map((option) => [option.id, option.text]));
                  return {
                    questionText: answer.question.text,
                    selectedOptions: selectedIds.map((optionId) => optionTextById.get(optionId) ?? optionId),
                    isCorrect: answer.isCorrect,
                    marksAwarded: answer.marksAwarded,
                  };
                }),
                // Staff download this GDPR export as a retained JSON artifact -- sign evidence
                // URLs here too, same as the log modal, but the signed link embeds a credential
                // that expires in 15 minutes. It renders if opened promptly; the file itself
                // does not stay viewable.
                proctoringEvents: await Promise.all(
                  attempt.proctoringEvents.map(async (event) => ({
                    eventType: event.eventType, severity: event.severity, occurredAt: event.occurredAt,
                    metadata: event.metadataJson
                      ? ((await signProctoringEvidence(this.blobStorage, JSON.parse(event.metadataJson))) as Record<string, unknown>)
                      : null,
                  })),
                ),
                proctoringAnalysis: attempt.proctoringAnalysis
                  ? { status: attempt.proctoringAnalysis.status, riskLevel: attempt.proctoringAnalysis.riskLevel, summary: attempt.proctoringAnalysis.summary }
                  : null,
                insight: attempt.insight ? { status: attempt.insight.status, summary: attempt.insight.summary } : null,
                messages: attempt.messages.map((message) => ({ body: message.body, sentAt: message.sentAt, readAt: message.readAt })),
                // The face container is private and the stored column is a bare path: sign on
                // read, exactly like the proctoring evidence above, and never persist the signed
                // value. Same 15-minute SAS caveat applies to this retained JSON artifact.
                faceEnrolment: attempt.faceEnrolment
                  ? {
                      status: attempt.faceEnrolment.status,
                      capturedAt: attempt.faceEnrolment.capturedAt,
                      consentAt: attempt.faceEnrolment.consentAt,
                      referenceImageUrl: (await this.blobStorage.signIfOurs(
                        attempt.faceEnrolment.referenceImagePath,
                      )) as string | null,
                    }
                  : null,
              };
            }),
        ),
      };
    });

    await this.audit.record(context, {
      actorUserId,
      action: 'candidate.data_exported',
      entityType: 'candidate',
      entityId: candidateId,
    });

    const hidden = await this.fieldPerms.getHiddenFields(context, role, 'candidate');
    exportPayload.candidate = redactFields(exportPayload.candidate, hidden);
    return exportPayload;
  }

  /**
   * Erase on request (data rights) or by the retention sweep (M10 AT4, reason 'retention'). Idempotent: an erased
   * candidate is left as it is. A candidate under legal hold is never erased. Funnel facts stay (applications, stages,
   * sources, dates, scores); personal data and free text go.
   */
  async erase(context: TenantContext, actorUserId: string | null, candidateId: string, reason: 'request' | 'retention' = 'request'): Promise<{ id: string; erasedAt: Date }> {
    const { erasedAt, didErase, evidenceUrls } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const candidate = await tx.candidate.findFirst({
        where: { id: candidateId, organizationId: context.organizationId as string },
      });
      if (!candidate) {
        throw new NotFoundException(`Candidate ${candidateId} not found`);
      }
      if (candidate.erasedAt) {
        return { erasedAt: candidate.erasedAt, didErase: false, evidenceUrls: [] as string[] };
      }
      if (candidate.legalHoldAt) throw new ConflictException('This candidate is under legal hold, so nothing can be erased. Lift the hold first.');
      // HIR-05 founder answer 276: the same rule as the nightly sweep. A requested erase waits while an offer is accepted
      // or a hiring process is open (an application not rejected, withdrawn or closed, or an offer still in progress).
      if (reason === 'request') {
        const [{ accepted, open }] = await tx.$queryRaw<{ accepted: boolean; open: string | null }[]>`
          SELECT EXISTS (SELECT 1 FROM offers o WHERE o.candidate_id = ${candidateId}::uuid AND o.status = 'accepted') AS accepted,
            (SELECT j.title FROM pipeline_entries pe JOIN jobs j ON j.id = pe.job_id
               LEFT JOIN pipeline_statuses ps ON ps.id = pe.status_id LEFT JOIN pipeline_stages st ON st.id = ps.stage_id
             WHERE pe.candidate_id = ${candidateId}::uuid AND pe.archived_at IS NULL AND NOT pe.rejected AND j.status <> 'closed' AND j.deleted_at IS NULL
               AND COALESCE(st.category, 'active') IN ('active', 'offer')
             UNION ALL
             SELECT j.title FROM offers o JOIN pipeline_entries pe ON pe.id = o.pipeline_entry_id JOIN jobs j ON j.id = pe.job_id
             WHERE o.candidate_id = ${candidateId}::uuid AND o.status IN ('draft', 'pending_approval', 'sent')
             LIMIT 1) AS open`;
        if (accepted) throw new ConflictException('This candidate accepted an offer, so their details are kept for the joining. Ask HR to handle the request on their People record.');
        if (open) throw new ConflictException(`This candidate is still in the hiring process for ${open}. Reject or close that application (and withdraw any offer) first, then erase.`);
      }

      const invitations = await tx.invitation.findMany({ where: { candidateId }, select: { id: true } });
      const invitationIds = invitations.map((invitation) => invitation.id);
      const attempts = await tx.attempt.findMany({ where: { invitationId: { in: invitationIds } }, select: { id: true } });
      const attemptIds = attempts.map((attempt) => attempt.id);

      // Collect proctoring evidence blob URLs *before* the updateMany below nulls
      // metadataJson -- once that column is null the references are gone forever.
      const proctoringEvents = await tx.proctoringEvent.findMany({
        where: { attemptId: { in: attemptIds } },
        select: { metadataJson: true },
      });
      const evidenceUrls: string[] = [];
      for (const event of proctoringEvents) {
        if (!event.metadataJson) continue;
        try {
          const metadata = JSON.parse(event.metadataJson) as { snapshot?: string; screenshot?: string };
          if (metadata.snapshot) evidenceUrls.push(metadata.snapshot);
          if (metadata.screenshot) evidenceUrls.push(metadata.screenshot);
        } catch {
          // A corrupt row must not abort a legally required erase.
        }
      }

      // Same "collect the URL before the row goes away" rule as proctoring evidence above --
      // and the reference image feeds the same best-effort delete loop below, so a failed blob
      // delete gets the same batching/timeout/tally treatment instead of a bespoke path.
      const faceEnrolments = await tx.faceEnrolment.findMany({
        where: { attemptId: { in: attemptIds } },
        select: { referenceImagePath: true },
      });
      for (const enrolment of faceEnrolments) {
        if (enrolment.referenceImagePath) evidenceUrls.push(enrolment.referenceImagePath);
      }
      await tx.faceEnrolment.deleteMany({ where: { attemptId: { in: attemptIds } } });
      // AS-6 part 2: the candidate's questions to the test assistant are their own free text.
      await tx.asmtAssistantMessage.deleteMany({ where: { attemptId: { in: attemptIds } } });

      // Same rule again: read the résumé blob's path before it's out of reach, and feed it into
      // the same best-effort delete loop as the other evidence. The candidate_profiles row's FK
      // cascade never fires here -- erase scrubs the candidate row in place, it doesn't delete
      // it -- so the parsed-résumé PII columns are redacted explicitly below instead.
      const profile = await tx.candidateProfile.findFirst({ where: { candidateId }, select: { resumePath: true } });
      if (profile?.resumePath) evidenceUrls.push(profile.resumePath);

      // Same rule again: read each offer letter's PDF blob path before pdfPath is nulled below,
      // and feed it into the same best-effort delete loop as the other evidence.
      const offers = await tx.offer.findMany({
        where: { candidateId, organizationId: context.organizationId as string },
        select: { pdfPath: true },
      });
      for (const offer of offers) {
        if (offer.pdfPath) evidenceUrls.push(offer.pdfPath);
      }

      const now = new Date();
      await tx.candidate.update({
        where: { id: candidateId },
        data: { name: 'Redacted', email: `erased-${candidateId}@redacted.invalid`, phone: null, erasedAt: now },
      });
      // M10 AT4: messages, the résumé embedding and pool memberships are personal data too.
      await tx.candidateSms.updateMany({ where: { candidateId, organizationId: context.organizationId as string }, data: { toPhone: 'erased', renderedBody: 'Redacted', errorDetail: null } });
      await tx.candidateWhatsapp.updateMany({ where: { candidateId, organizationId: context.organizationId as string }, data: { toPhone: 'erased', renderedBody: 'Redacted', errorDetail: null } });
      await tx.talentPoolMember.deleteMany({ where: { candidateId, organizationId: context.organizationId as string } });
      await tx.attempt.updateMany({ where: { id: { in: attemptIds } }, data: { deviceFingerprint: null } });
      await tx.candidateMessage.updateMany({ where: { attemptId: { in: attemptIds } }, data: { body: '[redacted]' } });
      await tx.proctoringEvent.updateMany({ where: { attemptId: { in: attemptIds } }, data: { metadataJson: null } });
      await tx.proctoringAnalysis.updateMany({
        where: { attemptId: { in: attemptIds }, summary: { not: null } },
        data: { summary: '[redacted]' },
      });
      await tx.attemptInsight.updateMany({
        where: { attemptId: { in: attemptIds }, summary: { not: null } },
        data: { summary: '[redacted]' },
      });
      // Redact the parsed-résumé PII columns in place -- candidateId's FK cascade only fires on
      // a genuine candidate row DELETE, and erase never deletes the candidate row (it scrubs it),
      // so without this the summary/skills/title/years survive an erasure request indefinitely.
      await tx.candidateProfile.updateMany({
        where: { candidateId },
        data: {
          resumePath: null,
          parsedSummary: null,
          parsedSkills: null,
          parsedTitle: null,
          parsedYearsExperience: null,
          parseStatus: 'unavailable',
          embeddingJson: null,
          embeddingHash: null,
          embeddingModel: null,
          embeddedAt: null,
        },
      });
      // Scrub AI fit-assessment narrative PII the same way as the parsed profile above.
      await tx.candidateFitAssessment.updateMany({
        where: { candidateId },
        data: { summary: null, strengths: null, concerns: null, dimensionScores: null },
      });
      // Custom-field VALUES are candidate-supplied PII with no cascade of their own (erase
      // scrubs the candidate row in place, it never deletes it) -- delete them outright rather
      // than redact, same as the other candidate-scoped rows below.
      await tx.customFieldValue.deleteMany({
        where: { organizationId: context.organizationId as string, entityType: 'candidate', entityId: candidateId },
      });
      await tx.candidateEmail.updateMany({
        where: { candidateId, organizationId: context.organizationId as string },
        data: { toEmail: 'erased@redacted.invalid', subject: 'Redacted', renderedBody: 'Redacted', errorDetail: null },
      });
      await tx.offer.updateMany({
        where: { candidateId, organizationId: context.organizationId as string },
        data: { compensation: 'Redacted', letterSubject: 'Redacted', letterBody: 'Redacted', pdfPath: null },
      });
      // Interviews have no blobs of their own (location/notes are plain text, not blob paths),
      // so this is a straight redact-in-place with no evidenceUrls to collect first.
      await tx.interview.updateMany({
        where: { candidateId, organizationId: context.organizationId as string },
        data: { interviewToken: null, location: 'Redacted', recruiterNote: null, candidateReschedNote: null },
      });
      // HIR-07 answer 322: scorecard comments are free text about the candidate; the append-only table allows only this.
      const erasedInterviews = await tx.interview.findMany({ where: { candidateId, organizationId: context.organizationId as string }, select: { id: true } });
      await tx.scorecardComment.updateMany({
        where: { organizationId: context.organizationId as string, interviewId: { in: erasedInterviews.map((i) => i.id) }, redactedAt: null },
        data: { body: 'Redacted', redactedAt: now },
      });
      // Answer 367: the scorecards' own text about the candidate too: the summary and each rating's notes (the ratings,
      // recommendation and score stay, so funnel and panel numbers keep). The freeze triggers allow only this, once.
      const cards = await tx.scorecard.findMany({ where: { organizationId: context.organizationId as string, interviewId: { in: erasedInterviews.map((i) => i.id) }, redactedAt: null }, select: { id: true, summary: true } });
      for (const card of cards) await tx.scorecard.update({ where: { id: card.id }, data: { summary: card.summary == null ? null : 'Redacted', redactedAt: now } });
      if (cards.length) await tx.scorecardRating.updateMany({ where: { organizationId: context.organizationId as string, scorecardId: { in: cards.map((x) => x.id) }, notes: { not: null } }, data: { notes: 'Redacted' } });
      // HIR-25: the interview transcripts and AI draft scorecards are about the candidate: deleted outright.
      await tx.interviewTranscript.deleteMany({ where: { organizationId: context.organizationId as string, interviewId: { in: erasedInterviews.map((i) => i.id) } } });
      await tx.interviewScorecardDraft.deleteMany({ where: { organizationId: context.organizationId as string, interviewId: { in: erasedInterviews.map((i) => i.id) } } });
      // Answer check 3107: their survey answers go, and so do the copies kept in the recycle bin with a deleted survey,
      // so restoring that survey never brings them back.
      await tx.surveyResponse.deleteMany({ where: { organizationId: context.organizationId as string, candidateId } });
      const binned = await tx.recycleBinItem.findMany({ where: { organizationId: context.organizationId as string, kind: 'survey' }, select: { id: true, data: true } });
      for (const b of binned) {
        const data = b.data as { [CHILDREN_KEY]?: { surveyResponse?: { candidateId?: string }[] } } & Record<string, unknown>;
        const rows = data[CHILDREN_KEY]?.surveyResponse ?? [];
        if (!rows.some((r) => r.candidateId === candidateId)) continue;
        const kept = { ...data, [CHILDREN_KEY]: { ...data[CHILDREN_KEY], surveyResponse: rows.filter((r) => r.candidateId !== candidateId) } };
        await tx.recycleBinItem.update({ where: { id: b.id }, data: { data: kept as Prisma.InputJsonObject } });
      }
      await tx.candidateRefreshToken.deleteMany({ where: { invitationId: { in: invitationIds } } });
      await tx.invitation.updateMany({
        where: { id: { in: invitationIds }, status: 'invited' },
        data: { status: 'revoked', revokedAt: now },
      });

      return { erasedAt: now, didErase: true, evidenceUrls };
    });

    if (didErase) {
      // The audit record is written as soon as the transaction has committed, *before* the
      // best-effort blob cleanup below -- a process kill or timeout during the delete loop
      // must not leave a legally-erased candidate with no audit trail of that erasure.
      await this.audit.record(context, {
        actorUserId,
        action: 'candidate.erased',
        entityType: 'candidate',
        entityId: candidateId,
        metadata: { reason },
      });

      // Deleting the blobs is outside the transaction on purpose: a failed remote delete
      // must not roll back the erase -- the database redaction is the part that's legally
      // required, the blob cleanup is best-effort on top of it.
      const uniqueUrls = Array.from(new Set(evidenceUrls));
      if (uniqueUrls.length > 0) {
        // Tally outcomes so a partial or total no-op is visible instead of looking identical to
        // a clean full delete. The one-line summary below stays counts-only; failed and
        // unattempted blobs additionally get their container-relative *path* logged (via
        // blobPathForLogging, never the full URL/host/query) since after this call returns
        // metadataJson is already null and the log line is the only remaining way to find them.
        const tally: Record<BlobDeleteOutcome, number> = {
          deleted: 0, 'not-found': 0, 'skipped-not-ours': 0, 'skipped-empty-name': 0, 'skipped-not-configured': 0,
        };
        let attempted = 0;
        // Never the URL (host/query) -- but the path plus why it failed is exactly the
        // information an operator needs to find and retry it later, and after this call
        // returns it's the *only* place that information still exists (metadataJson is
        // already null).
        const failedBlobs: { path: string; error: string }[] = [];
        const deadline = Date.now() + EVIDENCE_DELETE_BUDGET_MS;

        // Admit a batch only if it can *finish* inside the budget in the worst case (every
        // delete in it hitting the full per-call timeout) -- checking the clock only at entry
        // (`Date.now() < deadline`) would let one more full timeout run past the budget.
        for (
          let i = 0;
          i < uniqueUrls.length && Date.now() + EVIDENCE_DELETE_TIMEOUT_MS <= deadline;
          i += EVIDENCE_DELETE_CONCURRENCY
        ) {
          const batch = uniqueUrls.slice(i, i + EVIDENCE_DELETE_CONCURRENCY);
          attempted += batch.length;
          const results = await Promise.allSettled(
            batch.map((url) => withTimeout(this.blobStorage.deleteByUrl(url), EVIDENCE_DELETE_TIMEOUT_MS)),
          );
          results.forEach((result, index) => {
            if (result.status === 'rejected') {
              const reason = result.reason as Error | undefined;
              failedBlobs.push({ path: blobPathForLogging(batch[index]), error: reason?.message ?? String(reason) });
            } else {
              tally[result.value] += 1;
            }
          });
        }

        const failed = failedBlobs.length;
        const unattemptedUrls = uniqueUrls.slice(attempted);
        const unattempted = unattemptedUrls.length;
        const clean = unattempted === 0 && failed === 0 && tally.deleted === uniqueUrls.length;
        const summary =
          `Proctoring evidence blob deletion for candidate ${candidateId}: ${uniqueUrls.length} total, ` +
          `${tally.deleted} deleted, ${tally['not-found']} not found, ${failed} failed, ` +
          `${tally['skipped-not-ours']} skipped (not ours), ${tally['skipped-empty-name']} skipped (empty name), ` +
          `${tally['skipped-not-configured']} skipped (not configured), ${unattempted} unattempted` +
          (unattempted > 0 ? ' (delete budget exhausted)' : '');

        if (clean) {
          this.logger.log(summary);
        } else {
          this.logger.warn(summary);
          // Paths (never full URLs) plus, for failures, the error -- so the summary's "this
          // wasn't fully deleted" is paired with enough to actually go find the blob, instead of
          // just proving it's lost. Chunked so a candidate with hundreds of blobs doesn't produce
          // one oversized line that a log pipeline truncates, silently dropping the tail.
          if (failedBlobs.length > 0) {
            for (const line of chunkedLogLines('failed', failedBlobs.map((entry) => `${entry.path} (${entry.error})`))) {
              this.logger.warn(`Proctoring evidence blob deletion detail for candidate ${candidateId}: ${line}`);
            }
          }
          if (unattemptedUrls.length > 0) {
            for (const line of chunkedLogLines('unattempted', unattemptedUrls.map(blobPathForLogging))) {
              this.logger.warn(`Proctoring evidence blob deletion detail for candidate ${candidateId}: ${line}`);
            }
          }
        }

        // A companion audit entry (AuditService.record is create-only, so this can't be folded
        // into the 'candidate.erased' entry above without moving that call after the delete loop
        // and losing its crash-safety guarantee) -- this is the durable record of what actually
        // happened to the evidence, since application logs typically retain far less time than
        // the audit table. This whole delete phase is deliberately non-throwing (a failed remote
        // delete must not fail the erase), so this write gets the same treatment: a transient DB
        // failure on the *tally* must not turn an already-successful, already-redacted,
        // already-audited erase into a 500 the caller can never retry successfully (a retry just
        // finds `erasedAt` set and no-ops).
        try {
          await this.audit.record(context, {
            actorUserId,
            action: 'candidate.erased.evidence_deleted',
            entityType: 'candidate',
            entityId: candidateId,
            metadata: {
              total: uniqueUrls.length,
              deleted: tally.deleted,
              notFound: tally['not-found'],
              failed,
              skippedNotOurs: tally['skipped-not-ours'],
              skippedEmptyName: tally['skipped-empty-name'],
              skippedNotConfigured: tally['skipped-not-configured'],
              unattempted,
            },
          });
        } catch (error) {
          this.logger.warn(`Failed to write the evidence-deletion audit entry for candidate ${candidateId}`, error as Error);
        }
      }
    }

    return { id: candidateId, erasedAt };
  }
}
