import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService, BlobStorageService, EVIDENCE_MAX_BYTES, TenantPrismaService, evidenceType, requestProblem, safeEvidenceName } from '@exam-platform/shared';
import { CandidateSession } from '../candidate-auth/current-candidate.decorator';

// Assessments AS-4b (answer 2011; PRC-23, PRC-24): the candidate asks for help with the test before starting it, with
// optional evidence (special data, seen only by the test owner who decides). One open request at a time. A manual
// identity check ('identity') is asked for after saying no to face checks, only on a test that has them.

export interface AccommodationAsk {
  kinds: string[];
  extraTimePercent?: number | null;
  note?: string | null;
  evidence?: { fileName: string; dataUri: string } | null;
}

export interface CandidateHelp {
  /** The latest request, as the candidate sees it (never the evidence). */
  request: { kinds: string[]; extraTimePercent: number | null; status: string; approvedKinds: string[]; grantedExtraTimePercent: number | null; message: string | null; createdAt: string; decidedAt: string | null } | null;
  /** Proctoring part 3: the manual identity check, decided in the ID review queue (a proposed refusal reads 'asked'). */
  identityCheck: 'asked' | 'cleared' | 'refused' | null;
  /** Everything approved for this invitation so far (answer 2164: "approved for you"). */
  approved: string[];
  extraTimePercent: number;
}

@Injectable()
export class AccommodationService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly blobStorage: BlobStorageService,
    private readonly audit: AuditService,
  ) {}

  /** The signed-in candidate's invitation, its company, test and attempt (found as a system read by the session's id). */
  private async invitationOf(invitationId: string) {
    const inv = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.invitation.findUnique({ where: { id: invitationId }, select: { id: true, organizationId: true, extraTimePercent: true, status: true, exam: { select: { faceVerificationEnabled: true } }, attempt: { select: { id: true } } } }),
    );
    if (!inv?.organizationId) throw new UnauthorizedException('Invalid candidate session');
    return inv as typeof inv & { organizationId: string };
  }

  async help(session: CandidateSession): Promise<CandidateHelp> {
    const inv = await this.invitationOf(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId: inv.organizationId, isSuperAdmin: false }, (tx) => helpOf(tx, inv.id, inv.extraTimePercent));
  }

  async ask(session: CandidateSession, dto: AccommodationAsk): Promise<CandidateHelp> {
    const inv = await this.invitationOf(session.invitationId);
    if (inv.status === 'revoked') throw new BadRequestException('This invitation was withdrawn.');
    if (inv.attempt) throw new ConflictException('Your test has started. Ask the recruiter for help instead.');
    const kinds = [...new Set(dto.kinds)];
    const problem = requestProblem(kinds, dto.extraTimePercent ?? null);
    if (problem) throw new BadRequestException(problem);
    // Proctoring part 3 (answer 3195): a manual identity check goes to the ID review queue; the rest to the test owner.
    const identity = kinds.includes('identity');
    const rest = kinds.filter((k) => k !== 'identity');
    if (identity && !inv.exam.faceVerificationEnabled) throw new BadRequestException('This test has no face check, so no manual check is needed.');

    // Evidence (only with help the test owner decides): decoded and checked by its first bytes before anything is stored.
    const evidence = rest.length ? readEvidence(dto.evidence) : null;
    const ctx = { organizationId: inv.organizationId, isSuperAdmin: false };
    await this.tenantPrisma.forTenant(ctx, async (tx) => {
      if (rest.length && (await tx.accommodationRequest.count({ where: { invitationId: inv.id, status: 'pending' } })))
        throw new ConflictException('Your earlier request is still being decided. You will hear back before your test.');
      const check = identity ? identityState(await lastIdReview(tx, inv.id)) : null;
      if (check === 'asked') throw new ConflictException('A proctor is already checking your identity. You will hear back before your test.');
      if (check === 'cleared') throw new BadRequestException('Your manual identity check was already approved.');
      if (check === 'refused') throw new BadRequestException('Your identity could not be confirmed. Contact the recruiter.');
    });
    // The slow upload outside the transaction; a private blob, signed only for the person deciding.
    const path = evidence ? await this.blobStorage.upload(`accommodation-evidence/${inv.organizationId}/${inv.id}/${randomUUID()}-${evidence.name}`, evidence.buf, evidence.type) : null;
    try {
      await this.tenantPrisma.forTenant(ctx, async (tx) => {
        if (rest.length)
          await tx.accommodationRequest.create({
            data: {
              invitationId: inv.id,
              kinds: rest,
              extraTimePercent: dto.extraTimePercent ?? null,
              note: dto.note?.trim() || null,
              evidencePath: path,
              evidenceName: evidence?.name ?? null,
              evidenceType: evidence?.type ?? null,
            },
          });
        if (identity) await tx.idReview.create({ data: { organizationId: inv.organizationId, invitationId: inv.id } });
      });
    } catch (e) {
      // Two sends at once: the open-request index keeps one; the second file is not kept.
      if (path) await this.blobStorage.deleteByUrl(path).catch(() => undefined);
      if ((e as { code?: string }).code === 'P2002') throw new ConflictException('Your earlier request is still being decided. You will hear back before your test.');
      throw e;
    }
    await this.audit.record(ctx, { actorUserId: null, action: 'accommodation.requested', entityType: 'invitation', entityId: inv.id, metadata: { kinds, evidence: Boolean(path) } });
    return this.help(session);
  }
}

/** What the candidate sees of their requests (also part of the pre-start screen). */
/** The latest ID review of an invitation (its status only: nothing about the person's ID is stored). */
const lastIdReview = (tx: Prisma.TransactionClient, invitationId: string) => tx.idReview.findFirst({ where: { invitationId, source: 'manual' }, orderBy: { createdAt: 'desc' }, select: { status: true } });
/** What the candidate is told: a proposed refusal is not a refusal until a second reviewer confirms it. */
export const identityState = (r: { status: string } | null): CandidateHelp['identityCheck'] => (!r ? null : r.status === 'cleared' ? 'cleared' : r.status === 'refused' ? 'refused' : 'asked');

export async function helpOf(tx: Prisma.TransactionClient, invitationId: string, extraTimePercent: number): Promise<CandidateHelp> {
  const rows = await tx.accommodationRequest.findMany({ where: { invitationId }, orderBy: { createdAt: 'desc' }, select: { kinds: true, extraTimePercent: true, status: true, approvedKinds: true, grantedExtraTimePercent: true, message: true, createdAt: true, decidedAt: true } });
  const last = rows[0];
  return {
    request: last ? { ...last, createdAt: last.createdAt.toISOString(), decidedAt: last.decidedAt?.toISOString() ?? null } : null,
    identityCheck: identityState(await lastIdReview(tx, invitationId)),
    approved: [...new Set(rows.flatMap((r) => r.approvedKinds))],
    extraTimePercent,
  };
}

/** A supporting file (accommodation evidence, an appeal's file): decoded and checked by its first bytes, never trusted by name. */
export function readEvidence(file: { fileName: string; dataUri: string } | null | undefined): { buf: Buffer; type: string; name: string } | null {
  if (!file) return null;
  const m = /^data:[^;,]*;base64,([A-Za-z0-9+/=\s]+)$/.exec(file.dataUri);
  if (!m) throw new BadRequestException('The file could not be read. Send a PDF, JPG or PNG.');
  const buf = Buffer.from(m[1]!, 'base64');
  if (buf.length === 0) throw new BadRequestException('The file is empty.');
  if (buf.length > EVIDENCE_MAX_BYTES) throw new BadRequestException('The file is larger than 10 MB.');
  const type = evidenceType(buf);
  if (!type) throw new BadRequestException('Send a PDF, JPG or PNG.');
  return { buf, type, name: safeEvidenceName(file.fileName) };
}
