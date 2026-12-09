import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AttemptInsight, CandidateMessage, CodeAnswerReview, ProctoringAnalysis, ProctoringEvent } from '@prisma/client';
import { TenantPrismaService, TenantContext, AuditService, BlobStorageService, PrismaService, resolvePermissionGrants } from '@exam-platform/shared';
import { BYPASS_WHO_KEY, companySetting, mayBypass } from '../assessments/asmt-rules';
import { ExamRuntimeInternalClient } from '../exam-runtime-client/exam-runtime-internal.client';
import { signProctoringEvidence } from '../common/sign-proctoring-evidence';
import { ResultsScope, invitationsInScope } from '../rbac/results-scope';

@Injectable()
export class AttemptsAdminService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
    private readonly examRuntime: ExamRuntimeInternalClient,
    private readonly blobStorage: BlobStorageService,
    private readonly prisma: PrismaService,
  ) {}

  // The recruiter "View log" modal. metadataJson is a raw JSON string on the Prisma row --
  // parse it, sign any evidence URL it carries, and re-serialize back to a string so the
  // response shape (and the client's own JSON.parse of this field) is unchanged.
  async listProctoringEvents(context: TenantContext, attemptId: string): Promise<ProctoringEvent[]> {
    const events = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findFirst({ where: this.attemptOwnershipWhere(context, attemptId) });
      if (!attempt) {
        throw new NotFoundException(`Attempt ${attemptId} not found`);
      }
      // Answer 3195: the log hands out signed webcam pictures and screenshots; each opening is audited.
      await AuditService.recordIn(tx, context, { actorUserId: context.userId ?? null, action: 'asmt.evidence.viewed', entityType: 'attempt', entityId: attemptId, metadata: { view: 'proctoring_log', examId: attempt.examId } });
      return tx.proctoringEvent.findMany({ where: { attemptId }, orderBy: { occurredAt: 'asc' } });
    });

    return Promise.all(
      events.map(async (event) => {
        if (!event.metadataJson) {
          return event;
        }
        let meta: unknown;
        try {
          meta = JSON.parse(event.metadataJson);
        } catch {
          return event; // malformed JSON already sitting in the DB -- not this endpoint's problem to fix
        }
        const signed = await signProctoringEvidence(this.blobStorage, meta);
        return { ...event, metadataJson: JSON.stringify(signed) };
      }),
    );
  }

  async forceSubmit(context: TenantContext, attemptId: string, actorUserId: string, reason: string): Promise<{ status: string }> {
    await this.requireOwnedAttempt(context, attemptId);

    const result = await this.examRuntime.forceSubmit(attemptId);

    // AS-0 (answer 2006): the reason stays on the candidate's record (its timeline) and in the audit log.
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.proctoringEvent.create({ data: { attemptId, eventType: 'ended_by_staff', severity: 'info', metadataJson: JSON.stringify({ reason, byUserId: actorUserId }) } }),
    );
    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.force_submit',
      entityType: 'attempt',
      entityId: attemptId,
      metadata: { reason },
    });

    return result;
  }

  /** AS-5 (PRC-13, answer 2006): pause with a reason the record keeps, and an optional message the candidate sees. */
  async pause(context: TenantContext, attemptId: string, actorUserId: string, reason: string, message: string | null): Promise<{ status: string }> {
    await this.requireOwnedAttempt(context, attemptId);
    const result = await this.examRuntime.pause(attemptId, { reason, message, actorUserId });
    await this.audit.record(context, { actorUserId, action: 'attempt.paused', entityType: 'attempt', entityId: attemptId, metadata: { reason, message } });
    return result;
  }

  async resume(context: TenantContext, attemptId: string, actorUserId: string, reason: string): Promise<{ status: string }> {
    await this.requireOwnedAttempt(context, attemptId);
    const result = await this.examRuntime.resume(attemptId, { reason, actorUserId });
    await this.audit.record(context, { actorUserId, action: 'attempt.resumed', entityType: 'attempt', entityId: attemptId, metadata: { reason } });
    return result;
  }

  async unblock(context: TenantContext, attemptId: string, actorUserId: string, reason: string): Promise<{ status: string }> {
    await this.requireOwnedAttempt(context, attemptId);

    const result = await this.examRuntime.unblock(attemptId);

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.unblock',
      entityType: 'attempt',
      entityId: attemptId,
      metadata: { reason },
    });

    return result;
  }

  async bypassProctoring(
    context: TenantContext,
    attemptId: string,
    actorUserId: string,
    reason: string,
  ): Promise<{ status: string; proctoringBypassedAt: string | null }> {
    await this.requireOwnedAttempt(context, attemptId);
    await this.requireMayBypass(context, actorUserId);

    const trimmedReason = reason.trim();
    const result = await this.examRuntime.applyProctoringBypass(attemptId, { reason: trimmedReason, actorUserId });

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.proctoring_bypassed',
      entityType: 'attempt',
      entityId: attemptId,
      metadata: { reason: trimmedReason },
    });

    return result;
  }

  /** W-022b: the company's setting says who may excuse a candidate; anyone it leaves out is refused (and it is audited). */
  private async requireMayBypass(context: TenantContext, actorUserId: string): Promise<void> {
    const org = context.organizationId as string;
    const [who, person] = await this.tenantPrisma.forTenant(context, async (tx) => [
      await companySetting(tx, org, BYPASS_WHO_KEY),
      await tx.user.findFirst({ where: { id: actorUserId, organizationId: org }, select: { role: true, permissionProfileId: true } }),
    ] as const);
    const keys = person ? await resolvePermissionGrants(this.prisma, this.tenantPrisma, { role: person.role, organizationId: org, permissionProfileId: person.permissionProfileId, userId: actorUserId }, ['exam:manage', 'asmt.proctor']) : new Set<string>();
    if (mayBypass(who, keys)) return;
    await this.audit.record(context, { actorUserId, action: 'attempt.proctoring_bypass_refused', entityType: 'user', entityId: actorUserId, metadata: { setting: who } });
    throw new ForbiddenException('Only people who manage tests may excuse a candidate from proctoring here. HR can change who may in Settings.');
  }

  async revokeProctoringBypass(
    context: TenantContext,
    attemptId: string,
    actorUserId: string,
  ): Promise<{ status: string; proctoringBypassedAt: string | null }> {
    await this.requireOwnedAttempt(context, attemptId);

    const result = await this.examRuntime.revokeProctoringBypass(attemptId, { actorUserId });

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.proctoring_bypass_revoked',
      entityType: 'attempt',
      entityId: attemptId,
    });

    return result;
  }

  async gradeCodeAnswer(
    context: TenantContext,
    attemptId: string,
    questionId: string,
    actorUserId: string,
    marksAwarded: number,
    feedback?: string,
  ): Promise<{ questionId: string; marksAwarded: number; gradingFeedback: string | null }> {
    await this.requireOwnedAttempt(context, attemptId);

    const result = await this.examRuntime.gradeCodeAnswer(attemptId, questionId, { marksAwarded, feedback });

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.answer_graded',
      entityType: 'attempt',
      entityId: attemptId,
      metadata: { questionId, marksAwarded },
    });

    return result;
  }

  async finalizeManualGrade(context: TenantContext, attemptId: string, actorUserId: string): Promise<{ status: string }> {
    await this.requireOwnedAttempt(context, attemptId);

    const result = await this.examRuntime.finalizeManualGrade(attemptId);

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.manually_graded',
      entityType: 'attempt',
      entityId: attemptId,
    });

    return result;
  }

  async sendMessage(
    context: TenantContext,
    attemptId: string,
    actorUserId: string,
    body: string,
  ): Promise<{ id: string; sentAt: Date }> {
    const { created, examId, candidateId } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findFirst({ where: this.attemptOwnershipWhere(context, attemptId) });
      if (!attempt) {
        throw new NotFoundException(`Attempt ${attemptId} not found`);
      }
      const created = await tx.candidateMessage.create({
        data: { attemptId: attempt.id, sentByUserId: actorUserId, body },
      });
      return { created, examId: attempt.examId, candidateId: attempt.candidateId };
    });

    await this.examRuntime.notifyMessageSent({ examId, attemptId: created.attemptId, candidateId, sentAt: created.sentAt });

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.message_sent',
      entityType: 'attempt',
      entityId: attemptId,
    });

    return { id: created.id, sentAt: created.sentAt };
  }

  async listMessages(context: TenantContext, attemptId: string): Promise<CandidateMessage[]> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findFirst({ where: this.attemptOwnershipWhere(context, attemptId) });
      if (!attempt) {
        throw new NotFoundException(`Attempt ${attemptId} not found`);
      }
      return tx.candidateMessage.findMany({ where: { attemptId }, orderBy: { sentAt: 'asc' } });
    });
  }

  async reanalyze(context: TenantContext, actorUserId: string, attemptId: string): Promise<ProctoringAnalysis> {
    await this.requireOwnedAttempt(context, attemptId);

    await this.examRuntime.reanalyze(attemptId);

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.reanalyze_triggered',
      entityType: 'attempt',
      entityId: attemptId,
    });

    return this.tenantPrisma.forTenant(context, (tx) => tx.proctoringAnalysis.findUniqueOrThrow({ where: { attemptId } }));
  }

  async getInsight(context: TenantContext, attemptId: string, scope?: ResultsScope): Promise<AttemptInsight> {
    await this.requireOwnedAttempt(context, attemptId);
    // Answer 2004: a Hiring manager reads it only for a candidate of their own jobs (404, as for another company's).
    if (scope && scope.mode !== 'all' && !(await this.tenantPrisma.forTenant(context, (tx) => tx.attempt.findFirst({ where: { id: attemptId, invitation: invitationsInScope(scope) }, select: { id: true } }))))
      throw new NotFoundException(`Attempt ${attemptId} not found`);

    const insight = await this.tenantPrisma.forTenant(context, (tx) => tx.attemptInsight.findFirst({ where: { attemptId } }));
    if (!insight) {
      throw new NotFoundException(`AI insight not yet generated for attempt ${attemptId}`);
    }
    return insight;
  }

  async regenerateInsight(context: TenantContext, actorUserId: string, attemptId: string): Promise<AttemptInsight> {
    await this.requireOwnedAttempt(context, attemptId);

    await this.examRuntime.regenerateInsight(attemptId);

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.insight_regenerated',
      entityType: 'attempt',
      entityId: attemptId,
    });

    return this.tenantPrisma.forTenant(context, (tx) => tx.attemptInsight.findUniqueOrThrow({ where: { attemptId } }));
  }

  async getCodeReview(context: TenantContext, attemptId: string, questionId: string): Promise<CodeAnswerReview> {
    await this.requireOwnedAttempt(context, attemptId);

    const review = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.codeAnswerReview.findFirst({ where: { answer: { attemptId, questionId } } }),
    );
    if (!review) {
      throw new NotFoundException(`Code review not yet generated for attempt ${attemptId}, question ${questionId}`);
    }
    return review;
  }

  async regenerateCodeReview(context: TenantContext, actorUserId: string, attemptId: string, questionId: string): Promise<CodeAnswerReview> {
    // answers carry no organization_id, so row-level security does not scope the lookup below --
    // without this check any exam:manage user could reset and re-run (and bill) another org's review.
    await this.requireOwnedAttempt(context, attemptId);

    const answer = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.answer.findFirst({ where: { attemptId, questionId } }),
    );
    if (!answer) {
      throw new NotFoundException(`No answer found for attempt ${attemptId}, question ${questionId}`);
    }

    // Claim the row as processing BEFORE triggering generation, and return that.
    //
    // generateCodeReview() is fire-and-forget -- exam-runtime answers as soon as it has accepted
    // the job, because the AI call far outruns the internal 5s timeout. The row it writes is
    // therefore written LATER, on its own schedule. Reading it back here with findFirstOrThrow
    // lost that race almost every time: Prisma raised "No CodeAnswerReview found", Nest turned it
    // into a 500, and the browser saw the regenerate call fail. Two things then went wrong at
    // once -- the recruiter got "Failed to generate AI review", and because the mutation rejected,
    // its onSuccess never invalidated the query, so the card never refetched and never showed the
    // review that was, in fact, being generated perfectly well in the background. Only a page
    // reload revealed it.
    //
    // Upserting here is safe and idempotent: CodeReviewService re-stamps the same row 'processing'
    // when it starts, then overwrites it with the verdict. Doing it first means the GET that
    // follows always finds a row, so the poll starts immediately instead of never.
    const review = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.codeAnswerReview.upsert({
        where: { answerId: answer.id },
        create: { answerId: answer.id, status: 'processing', suggestedMarks: null, summary: null },
        update: { status: 'processing', suggestedMarks: null, summary: null, generatedAt: new Date() },
      }),
    );

    await this.examRuntime.generateCodeReview(answer.id);

    await this.audit.record(context, {
      actorUserId,
      action: 'attempt.code_review_regenerated',
      entityType: 'attempt',
      entityId: attemptId,
      metadata: { questionId },
    });

    return review;
  }

  private async requireOwnedAttempt(context: TenantContext, attemptId: string): Promise<void> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findFirst({ where: this.attemptOwnershipWhere(context, attemptId) });
      if (!attempt) {
        throw new NotFoundException(`Attempt ${attemptId} not found`);
      }
    });
  }

  // A super_admin's TenantContext carries organizationId: null (they belong to no
  // single org) -- filtering on `organizationId: null` would never match a real
  // attempt and 404 every super_admin action. RLS (app.is_super_admin tenant
  // context) already scopes their access correctly, so this app-level filter only
  // needs to apply for non-super-admin callers.
  private attemptOwnershipWhere(context: TenantContext, attemptId: string) {
    return context.isSuperAdmin
      ? { id: attemptId }
      : { id: attemptId, invitation: { exam: { organizationId: context.organizationId as string } } };
  }
}
