import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService, hashRefreshToken, isLegacyArgon2Hash, refreshTokenMatches } from '@exam-platform/shared';
import { TenantPrismaService } from '@exam-platform/shared';
import { AuditService, isIpAllowed, isOrganizationActive } from '@exam-platform/shared';
import { MonitoringGateway } from '../monitoring/monitoring.gateway';
import { hashInvitationToken, sebStartTokenValid, sebTokenInvitationId } from './invitation-token';

type PrismaClientOrTransaction = PrismaService | Prisma.TransactionClient;

interface CandidateTokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class CandidateAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly jwt: JwtService,
    private readonly monitoringGateway: MonitoringGateway,
    private readonly audit: AuditService,
  ) {}

  async redeem(token: string, clientIp: string): Promise<CandidateTokenPair> {
    // The link's token is the only thing known before sign-in: a system lookup across companies (AS-0, forced RLS).
    // Answer 3201: only the token's hash is stored; a Safe Exam Browser start link carries its own signed token.
    const sebInvitationId = sebTokenInvitationId(token);
    const found = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      sebInvitationId ? tx.invitation.findUnique({ where: { id: sebInvitationId } }) : tx.invitation.findUnique({ where: { token: hashInvitationToken(token) } }),
    );
    const invitation = found && (!sebInvitationId || sebStartTokenValid(token, found)) ? found : null;
    if (!invitation) {
      throw new NotFoundException('This invitation link is invalid');
    }
    return this.openSession(invitation, clientIp);
  }

  /**
   * AS-3 (PRC-21): from one of their tests, a signed-in candidate opens another of their own tests at the same company
   * (same candidate record). The same checks as the link apply; the other test's earlier session ends, as with the link.
   */
  async switchTo(currentInvitationId: string, targetInvitationId: string, clientIp: string): Promise<CandidateTokenPair> {
    const [current, target] = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      Promise.all([tx.invitation.findUnique({ where: { id: currentInvitationId } }), tx.invitation.findUnique({ where: { id: targetInvitationId } })]),
    );
    // Another person's test, or another company's, looks the same as one that does not exist.
    if (!current || !target || target.candidateId !== current.candidateId || target.organizationId !== current.organizationId) {
      throw new NotFoundException('Test not found');
    }
    return this.openSession(target, clientIp);
  }

  private async openSession(invitation: { id: string; examId: string; candidateId: string; status: string; expiresAt: Date; activeSessionFamilyId: string | null }, clientIp: string): Promise<CandidateTokenPair> {
    if (invitation.status === 'revoked') {
      throw new BadRequestException('This invitation was revoked');
    }
    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException('This invitation has expired');
    }

    const exam = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.exam.findUniqueOrThrow({ where: { id: invitation.examId } }),
    );
    if (exam.status !== 'published') {
      throw new BadRequestException('This exam is not currently available');
    }

    // Deliberately the SAME message as an unpublished exam. A candidate must not
    // learn that their prospective employer's account is suspended or deleted --
    // that is the org's business, not theirs. `organizations` carries no RLS
    // policy, so the raw client is correct here (unlike `users` and `exams`).
    const organization = await this.prisma.organization.findUnique({ where: { id: exam.organizationId } });
    if (!isOrganizationActive(organization?.status)) {
      throw new BadRequestException('This exam is not currently available');
    }
    await this.enforceIpRestriction(exam, invitation.id, clientIp, 'redeem');

    const familyId = randomUUID();

    // In the exam's company (AS-0: attempts, events and invitations are under forced RLS).
    return this.tenantPrisma.forTenant({ organizationId: exam.organizationId, isSuperAdmin: false }, async (tx) => {
      if (invitation.activeSessionFamilyId) {
        await tx.candidateRefreshToken.updateMany({
          where: { invitationId: invitation.id, familyId: invitation.activeSessionFamilyId },
          data: { revokedAt: new Date() },
        });
        const existingAttempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
        if (existingAttempt) {
          const event = await tx.proctoringEvent.create({
            data: { attemptId: existingAttempt.id, eventType: 'multi_login', severity: 'high' },
          });
          this.monitoringGateway.emitProctoringFlag(exam.id, {
            attemptId: existingAttempt.id,
            candidateId: invitation.candidateId,
            eventType: 'multi_login',
            severity: 'high',
            occurredAt: event.occurredAt,
          });
        }
      }

      const tokens = await this.issueTokenPair(invitation.id, familyId, tx);
      await tx.invitation.update({ where: { id: invitation.id }, data: { activeSessionFamilyId: familyId } });
      return tokens;
    });
  }

  async refresh(refreshToken: string): Promise<CandidateTokenPair> {
    let payload: { sub: string; familyId: string };
    try {
      payload = this.jwt.verify(refreshToken, { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const stored = await this.prisma.candidateRefreshToken.findFirst({
      where: { invitationId: payload.sub, familyId: payload.familyId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    // A row written under the previous argon2 scheme can never match a SHA-256
    // digest. Retire it as an ordinary expired session: falling through to the
    // reuse branch below would revoke the family and tell the candidate their
    // session was compromised, which is both untrue and alarming for what is
    // only a hashing cutover.
    if (stored && isLegacyArgon2Hash(stored.tokenHash)) {
      await this.prisma.candidateRefreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (!stored || !refreshTokenMatches(stored.tokenHash, refreshToken)) {
      await this.prisma.candidateRefreshToken.updateMany({
        where: { invitationId: payload.sub, familyId: payload.familyId },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected — session revoked');
    }

    await this.prisma.candidateRefreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });

    const invitation = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.invitation.findUnique({ where: { id: payload.sub } }));
    if (!invitation || invitation.status === 'revoked') {
      await this.prisma.candidateRefreshToken.updateMany({
        where: { invitationId: payload.sub, familyId: payload.familyId },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('This invitation was revoked');
    }

    return this.issueTokenPair(payload.sub, payload.familyId);
  }

  async logout(refreshToken: string): Promise<void> {
    let payload: { sub: string; familyId: string };
    try {
      payload = this.jwt.verify(refreshToken, { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET });
    } catch {
      return;
    }
    await this.prisma.candidateRefreshToken.updateMany({
      where: { invitationId: payload.sub, familyId: payload.familyId },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokenPair(
    invitationId: string,
    familyId: string = randomUUID(),
    client: PrismaClientOrTransaction = this.prisma,
  ): Promise<CandidateTokenPair> {
    const accessToken = this.jwt.sign(
      { sub: invitationId, subjectType: 'candidate', familyId },
      { secret: process.env.CANDIDATE_JWT_ACCESS_SECRET, expiresIn: `${process.env.CANDIDATE_ACCESS_TOKEN_TTL_SECONDS ?? 14400}s` as `${number}s` },
    );
    const refreshToken = this.jwt.sign(
      { sub: invitationId, familyId },
      { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET, expiresIn: `${process.env.CANDIDATE_REFRESH_TOKEN_TTL_DAYS ?? 1}d` as `${number}d` },
    );
    const tokenHash = hashRefreshToken(refreshToken);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + Number(process.env.CANDIDATE_REFRESH_TOKEN_TTL_DAYS ?? 1));

    await client.candidateRefreshToken.create({ data: { invitationId, tokenHash, familyId, expiresAt } });

    return { accessToken, refreshToken };
  }

  private async enforceIpRestriction(
    exam: { id: string; organizationId: string; allowedIpRange: string | null },
    invitationId: string,
    clientIp: string,
    phase: 'redeem' | 'start',
  ): Promise<void> {
    if (!exam.allowedIpRange) {
      return;
    }
    if (isIpAllowed(clientIp, exam.allowedIpRange)) {
      return;
    }
    await this.audit
      .record(
        { organizationId: exam.organizationId, isSuperAdmin: true },
        {
          actorUserId: null,
          action: 'attempt.blocked_ip',
          entityType: 'invitation',
          entityId: invitationId,
          metadata: { observedIp: clientIp, allowedIpRange: exam.allowedIpRange, phase },
        },
      )
      .catch(() => undefined); // audit is a side effect; never mask the block itself
    throw new ForbiddenException(
      `Your network (${clientIp}) is not approved for this exam. Please contact the exam organizer.`,
    );
  }
}
