import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Candidate, Invitation } from '@prisma/client';
import { PrismaService, TenantPrismaService, AuditService, BlobStorageService } from '@exam-platform/shared';
import { IntegrationEventsService } from '../integrations/integration-events.service';
import { EmailService } from '../email/email.service';
import { PipelineService } from '../pipeline/pipeline.service';
import { buildAssessmentEmailHtml, generateToken, hashInvitationToken, resolveInvitationExpiry, EMAIL_LOGO_SAS_TTL_MS } from '../invitations/invitations.service';
import { RegisterWalkInDto } from './dto/register-walk-in.dto';
import { resolveConsentStamp } from '../common/consent-check';
import { ineligibleReason, missingFields, readCampus, type CampusSettings } from '../assessments/campus/campus-rules';

/** AS-3 (PRC-29): a campus drive's form for the public page: which fields to ask and the colleges to pick from. */
export interface WalkInCampusForm {
  fields: CampusSettings['fields'];
  institutions: { id: string; name: string; code: string }[];
}

/**
 * Decides whether a walk-in registration may replace a stored candidate name, returning the new
 * name or null to leave it alone.
 *
 * This is a hole in the "a public endpoint must not overwrite a known candidate's details" rule,
 * so it is kept as small as it can usefully be. All three conditions must hold:
 *   1. the STORED name is a single word -- a fuller stored name is someone's real record and is
 *      never touched, so this can't be used to rewrite "Nanji Reddy" into anything;
 *   2. the SUBMITTED name has more words than the stored one -- expansion only, never a swap of
 *      one single word for a different single word;
 *   3. the submitted name still CONTAINS the stored word. Without this, anyone who knew the
 *      email could turn "Siva" into an unrelated full name, which is exactly the tampering the
 *      surrounding rule exists to prevent. With it, the worst case is adding words around a name
 *      the caller already knew.
 * A stored blank name is treated as expandable -- there is nothing to protect.
 */
export function expandedName(storedName: string, submittedName: string): string | null {
  const stored = (storedName ?? '').trim();
  // Collapse runs of whitespace: this value is stored and rendered, so "Hari   Mada" would
  // show up verbatim in the candidate list and every email.
  const submitted = (submittedName ?? '').trim().replace(/\s+/g, ' ');
  if (!submitted) return null;

  const storedTokens = stored ? stored.split(/\s+/) : [];
  const submittedTokens = submitted.split(/\s+/);
  if (storedTokens.length > 1) return null;
  if (submittedTokens.length <= storedTokens.length) return null;
  if (storedTokens.length === 0) return submitted;

  const storedWord = storedTokens[0].toLowerCase();
  const contained = submittedTokens.some((token) => token.toLowerCase() === storedWord);
  return contained ? submitted : null;
}

export interface WalkInExamOption {
  id: string;
  title: string;
  durationMinutes: number;
  walkInListed: boolean;
}


/** The walk-in form sends a new link to an already-invited email at most this often (security review, 8 Dec 2026). */
const REISSUE_GAP_MS = 15 * 60 * 1000;

@Injectable()
export class WalkInService {
  private readonly logger = new Logger(WalkInService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
    private readonly integrationEvents: IntegrationEventsService,
    private readonly emailService: EmailService,
    private readonly blobStorage: BlobStorageService,
    private readonly pipeline: PipelineService,
  ) {}

  private async resolveOrg(
    orgSlug: string,
  ): Promise<{ id: string; applyConsentText: string | null; applyConsentVersion: number }> {
    const org = await this.prisma.organization.findUnique({ where: { slug: orgSlug } });
    if (!org) {
      throw new NotFoundException(`Organization "${orgSlug}" not found`);
    }
    return org;
  }

  // groupId scopes to exactly one walk-in group's members (a recruiter's group-specific
  // link/QR) -- walkInListed is deliberately NOT checked in that branch, since being placed
  // in a named group is itself the recruiter's explicit choice to expose the exam there,
  // independent of whether it's also in the org-wide default picker.
  async listExams(
    orgSlug: string,
    groupId?: string,
  ): Promise<{ exams: WalkInExamOption[]; applyConsentText: string | null; applyConsentVersion: number; campus: WalkInCampusForm | null }> {
    const org = await this.resolveOrg(orgSlug);
    const context = { organizationId: org.id, isSuperAdmin: true };
    // AS-3 (PRC-29): a group link of a campus drive asks the drive's fields and the company's colleges.
    const campus =
      groupId && /^[0-9a-f-]{36}$/i.test(groupId)
        ? await this.tenantPrisma.forTenant(context, async (tx) => {
            const group = await tx.walkInGroup.findFirst({ where: { id: groupId, organizationId: org.id, deletedAt: null }, select: { campusSettings: true } });
            const settings = readCampus(group?.campusSettings);
            if (!settings) return null;
            const institutions = await tx.asmtInstitution.findMany({ where: { organizationId: org.id, archivedAt: null }, orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } });
            return { fields: settings.fields, institutions };
          })
        : null;
    const exams = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.exam.findMany({
        where: {
          organizationId: org.id,
          status: 'published',
          walkInEnabled: true,
          ...(groupId ? { walkInGroupId: groupId } : {}),
        },
        select: { id: true, title: true, durationMinutes: true, walkInListed: true },
        orderBy: { title: 'asc' },
      }),
    );
    return { exams, applyConsentText: org.applyConsentText ?? null, applyConsentVersion: org.applyConsentVersion ?? 1, campus };
  }

  async register(orgSlug: string, dto: RegisterWalkInDto): Promise<{ token: string | null; eligible?: boolean; reason?: string | null }> {
    const org = await this.resolveOrg(orgSlug);
    // Thrown before the tenant tx opens (and thus before any candidate write) when this org
    // requires consent and the registrant didn't accept it.
    const consentStamp = resolveConsentStamp(org.applyConsentText, org.applyConsentVersion, dto.consentAccepted);
    const context = { organizationId: org.id, isSuperAdmin: true };

    const outcome = await this.tenantPrisma.forTenant(context, async (tx) => {
      const exam = await tx.exam.findFirst({ where: { id: dto.examId, organizationId: org.id } });
      if (!exam || exam.status !== 'published' || !exam.walkInEnabled) {
        throw new BadRequestException('This exam is not currently open for walk-in registration');
      }

      // AS-3 (PRC-29): a campus drive asks its own fields, a college from the list, takes registrations up to its cap and
      // invites only eligible students. Checked before any candidate write.
      const groupRow = exam.walkInGroupId ? await tx.walkInGroup.findUnique({ where: { id: exam.walkInGroupId }, select: { jobId: true, campusSettings: true } }) : null;
      const campus = readCampus(groupRow?.campusSettings);
      const priorRegistration = campus ? await tx.asmtRegistrant.findUnique({ where: { walkInGroupId_email: { walkInGroupId: exam.walkInGroupId!, email: dto.email } } }) : null;
      let reason: string | null = null;
      if (campus && !priorRegistration) {
        const c = dto.campus;
        if (!c) throw new BadRequestException('Fill in your college details.');
        const missing = missingFields(campus, { phone: dto.phone, branch: c.branch, graduationYear: c.graduationYear, cgpa: c.cgpa });
        const words = { phone: 'mobile', branch: 'branch', graduationYear: 'graduation year', cgpa: 'CGPA' } as const;
        if (missing.length) throw new BadRequestException(`Fill in: ${missing.map((f) => words[f]).join(', ')}.`);
        const institution = await tx.asmtInstitution.findFirst({ where: { id: c.institutionId, organizationId: org.id, archivedAt: null }, select: { id: true } });
        if (!institution) throw new BadRequestException('Choose your college from the list.');
        if (campus.cap != null && (await tx.asmtRegistrant.count({ where: { walkInGroupId: exam.walkInGroupId!, mergedIntoId: null } })) >= campus.cap) {
          throw new BadRequestException('Registration for this drive is full.');
        }
        reason = ineligibleReason(campus, c);
      } else if (priorRegistration) {
        // A second registration with the same email keeps the first as it was (a public form never rewrites it).
        reason = priorRegistration.eligible ? null : priorRegistration.ineligibleReason;
      }

      // Public, unauthenticated endpoint: unlike bulkUploadAndInvite (recruiter-authenticated),
      // an existing candidate match must NOT be overwritten with request-body name/phone --
      // anyone who knows a candidate's email could tamper with their stored details.
      const existingCandidate = await tx.candidate.findFirst({ where: { organizationId: org.id, email: dto.email } });
      const isNewCandidate = !existingCandidate;

      // ...with one narrow exception: a stored ONE-WORD name is almost always a placeholder from
      // a hand-created record ("Siva"), and the candidate has just typed their full name into the
      // registration form. Leaving it alone means their own invite email greets them by a
      // fragment. See expandedName for why this cannot be used to replace a name outright.
      const expanded = existingCandidate ? expandedName(existingCandidate.name, dto.name) : null;

      const candidate = await tx.candidate.upsert({
        where: { organizationId_email: { organizationId: org.id, email: dto.email } },
        // consentStamp rides both branches: a new candidate is stamped on create, a returning one
        // on update, matching the "stamp new AND returning" consent rule. When consent is not
        // configured, resolveConsentStamp returned {} so this is a no-op on both branches.
        create: { organizationId: org.id, email: dto.email, name: dto.name, phone: dto.phone, ...consentStamp },
        // Mirrors PublicApplicationsService.apply / PipelineService.addEntry: upsert's `update`
        // branch is unfiltered by the soft-delete `$extends` (unlike the findFirst above), so it
        // can match a soft-deleted row via the org+email unique. Without this, a RETURNING
        // soft-deleted candidate is invisible to findFirst -> the old `create` branch fired ->
        // hit the (organizationId, email) unique constraint on the hidden row -> unhandled 500
        // on this public endpoint. Clearing deletedAt/deletedByUserId resurrects it instead, a
        // no-op for a live candidate (already null). Name is NOT blanket-overwritten here (unlike
        // addEntry, which is recruiter-authenticated) -- only the narrow expandedName exception
        // above applies, same as public apply.
        update: { ...(expanded ? { name: expanded } : {}), deletedAt: null, deletedByUserId: null, ...consentStamp },
      });

      // Drive-sourced ATS entry: if this exam's walk-in group is linked to a job, the registrant
      // enters that job's pipeline. Any registration to a linked group counts (not gated on a live
      // drive). Stamp-if-absent via PipelineService. Placed once, ahead of the live/create
      // invitation branching below, so both return branches include it.
      if (exam.walkInGroupId && !reason && groupRow?.jobId) {
        await this.pipeline.upsertDriveEntry(tx, context, groupRow.jobId, candidate.id);
      }

      // AS-3 (PRC-29): the campus registration, flagged when another email already registered the same roll number at the
      // same college (a possible duplicate the recruiter merges or clears).
      let registrantId: string | null = priorRegistration?.id ?? null;
      if (campus && !priorRegistration) {
        const c = dto.campus!;
        const twin = await tx.asmtRegistrant.findFirst({
          where: { walkInGroupId: exam.walkInGroupId!, institutionId: c.institutionId, rollNumber: { equals: c.rollNumber.trim(), mode: 'insensitive' }, mergedIntoId: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });
        const reg = await tx.asmtRegistrant.upsert({
          where: { walkInGroupId_email: { walkInGroupId: exam.walkInGroupId!, email: dto.email } },
          create: {
            organizationId: org.id,
            walkInGroupId: exam.walkInGroupId!,
            institutionId: c.institutionId,
            candidateId: candidate.id,
            name: dto.name.trim().replace(/\s+/g, ' '),
            email: dto.email,
            phone: campus.fields.phone === 'off' ? null : (dto.phone ?? null),
            rollNumber: c.rollNumber.trim(),
            branch: campus.fields.branch === 'off' ? null : c.branch?.trim() || null,
            graduationYear: campus.fields.graduationYear === 'off' ? null : (c.graduationYear ?? null),
            cgpa: campus.fields.cgpa === 'off' ? null : (c.cgpa ?? null),
            eligible: !reason,
            ineligibleReason: reason,
            matchedExisting: !isNewCandidate,
            duplicateOfId: twin?.id ?? null,
          },
          update: {},
        });
        registrantId = reg.id;
      }
      if (reason) return { ineligible: { reason, tell: campus!.tellIneligible } };

      // A live drive session for this exam's walk-in group, if any -- decided once, up front,
      // so both branches below (reuse an existing invitation or create a new one) stamp
      // consistently rather than disagreeing on whether "now" counted as a drive.
      const now = new Date();
      const liveSession = exam.walkInGroupId
        ? await tx.driveSession.findFirst({
            where: { walkInGroupId: exam.walkInGroupId, startsAt: { lte: now }, endsAt: { gte: now } },
          })
        : null;

      const liveInvitation = await tx.invitation.findFirst({
        where: { examId: exam.id, candidateId: candidate.id, status: 'invited', expiresAt: { gt: new Date() } },
      });
      if (liveInvitation) {
        // Security review (8 Dec 2026): registering again with an invited email gets a new link, emailed only to the
        // address on file (as a resend); the old link stops working. At most once in 15 minutes, so a stranger
        // re-posting the form cannot keep killing a real candidate's link. The page's answer is the same either way.
        const raw = await this.reissueLink(tx, liveInvitation);
        // Decision: a live invitation created before the drive started gets stamped too, so it
        // shows up under the drive's numbers -- it's still the same walk-in kiosk registration,
        // just re-hitting an unexpired token. An invitation already stamped (from an earlier
        // drive, or this one) is left alone rather than reassigned to whatever is live now.
        if (liveSession && !liveInvitation.driveSessionId) {
          const updated = await tx.invitation.update({
            where: { id: liveInvitation.id },
            data: { driveSessionId: liveSession.id },
          });
          await this.linkRegistrant(tx, registrantId, updated.id);
          return { invitation: updated, raw, exam, candidate, isNewCandidate };
        }
        await this.linkRegistrant(tx, registrantId, liveInvitation.id);
        return { invitation: liveInvitation, raw, exam, candidate, isNewCandidate };
      }
      // Answer 3201: the raw token is only emailed; the database keeps its hash.
      const raw = generateToken();
      const created = await tx.invitation.create({
        data: {
          examId: exam.id,
          candidateId: candidate.id,
          token: hashInvitationToken(raw),
          expiresAt: resolveInvitationExpiry(exam),
          source: 'walk_in',
          // The walk-in link email below is a courtesy side channel (the candidate is
          // standing at the kiosk with a live token already) -- it isn't tracked as a
          // Notification and can't be resent, so keep the row out of the recruiter-facing
          // email lifecycle: 'pending' here would show "In queue" until someone noticed.
          emailStatus: 'none',
          driveSessionId: liveSession?.id ?? null,
        },
      });
      await this.linkRegistrant(tx, registrantId, created.id);
      return { invitation: created, raw, exam, candidate, isNewCandidate };
    });
    if ('ineligible' in outcome && outcome.ineligible) {
      // Registered, not invited: the student hears why only when the drive says so.
      return { token: null, eligible: false, reason: outcome.ineligible.tell ? outcome.ineligible.reason : null };
    }
    const { invitation, raw, exam, candidate, isNewCandidate } = outcome;

    await this.audit.record(context, {
      actorUserId: null,
      action: 'invitation.created',
      entityType: 'invitation',
      metadata: { count: 1, source: 'walk_in' },
    });
    await this.integrationEvents.emit(org.id, 'invitation.created', {
      id: invitation.id,
      examId: invitation.examId,
      candidateId: invitation.candidateId,
      status: invitation.status,
      subject: candidate.email,
      examTitle: exam.title,
      linkPath: '/candidates',
    });
    if (isNewCandidate) {
      await this.integrationEvents.emit(org.id, 'candidate.applied', {
        subject: candidate.name,
        source: 'walk-in',
        linkPath: `/candidates/${candidate.id}`,
      });
    }

    // Fire-and-forget, same rationale as InvitationsService.dispatchInvitationEmail: email
    // delivery is a notification side effect, not part of the transactional outcome of
    // registering (the invitation + token already exist in the DB regardless of email success).
    // The candidate registers from whatever device is at the walk-in kiosk (often a phone via
    // QR scan), which can't run the exam UI -- always emailing the link, instead of returning
    // it for an immediate same-device redirect, lets them open it later on a proper device.
    if (raw) {
      this.dispatchWalkInEmail(org.id, exam, raw, candidate).catch((error) =>
        this.logger.error(`Failed to dispatch walk-in email for invitation ${invitation.id}`, error as Error),
      );
    }

    // Security review (8 Dec 2026): this endpoint is public, so the link is never in the answer (it goes by email
    // only), and a new and an already-invited email get the same answer.
    return { token: null };
  }

  /**
   * A new link for an existing invitation (the old one stops working); the raw token goes only to the email on file.
   * Null (nothing changes, nothing is sent) when a link went out less than REISSUE_GAP_MS ago; the conditional update
   * keeps two registrations at the same moment to one new link.
   */
  private async reissueLink(tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0], invitation: { id: string }, now = new Date()): Promise<string | null> {
    const raw = generateToken();
    const due = new Date(now.getTime() - REISSUE_GAP_MS);
    const res = await tx.invitation.updateMany({
      where: { id: invitation.id, OR: [{ linkSentAt: null }, { linkSentAt: { lte: due } }] },
      data: { token: hashInvitationToken(raw), linkSentAt: now },
    });
    return res.count ? raw : null;
  }

  private async linkRegistrant(tx: Parameters<Parameters<TenantPrismaService['forTenant']>[1]>[0], registrantId: string | null, invitationId: string) {
    if (registrantId) await tx.asmtRegistrant.updateMany({ where: { id: registrantId, invitationId: null }, data: { invitationId } });
  }

  private async dispatchWalkInEmail(
    organizationId: string,
    exam: { title: string; durationMinutes: number; schedulingEnabled: boolean; availabilityWindowStart: Date | null },
    rawToken: string,
    candidate: Candidate,
  ): Promise<void> {
    const link = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/start?token=${rawToken}`;
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { logoPath: true, name: true },
    });
    // The storage container is private -- an unsigned logoPath 403s in an email client. Sign it
    // with a long TTL (see EMAIL_LOGO_SAS_TTL_MS) since this HTML is static from send time.
    const logoUrl = (await this.blobStorage.signIfOurs(organization?.logoPath ?? null, EMAIL_LOGO_SAS_TTL_MS)) as string | null;
    // Same branded layout as recruiter invitations -- only the intro differs, since a
    // walk-in candidate registered themselves rather than being invited.
    const html = buildAssessmentEmailHtml({
      candidateName: candidate.name,
      examTitle: exam.title,
      durationMinutes: exam.durationMinutes,
      availabilityWindowStart: exam.schedulingEnabled ? exam.availabilityWindowStart : null,
      startLink: link,
      logoUrl,
      organizationName: organization?.name ?? null,
      introHtml: `Thanks for registering for the <strong>${exam.title}</strong> assessment. Everything you need is below - open this email on the device you'll use to take the exam, then use the button to begin when you are ready.`,
    });
    await this.emailService.send({
      to: candidate.email,
      subject: `Your ${exam.title} assessment - link and instructions`,
      html,
      organizationId,
    });
  }
}
