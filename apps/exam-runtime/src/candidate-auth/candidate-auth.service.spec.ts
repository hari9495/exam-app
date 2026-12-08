import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { hashRefreshToken } from '@exam-platform/shared';
import { CandidateAuthService } from './candidate-auth.service';
import { hashInvitationToken, sebStartToken } from './invitation-token';
import { PrismaService } from '@exam-platform/shared';
import { TenantPrismaService } from '@exam-platform/shared';
import { AuditService } from '@exam-platform/shared';
import { MonitoringGateway } from '../monitoring/monitoring.gateway';

describe('CandidateAuthService', () => {
  let service: CandidateAuthService;
  let prisma: {
    invitation: { findUnique: jest.Mock; update: jest.Mock };
    candidateRefreshToken: { findFirst: jest.Mock; create: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    attempt: { findUnique: jest.Mock };
    proctoringEvent: { create: jest.Mock };
    organization: { findUnique: jest.Mock };
    exam: { findUniqueOrThrow: jest.Mock };
    $transaction: jest.Mock;
  };
  let tenantPrisma: { forTenant: jest.Mock };
  let jwt: JwtService;
  let monitoringGateway: { emitProctoringFlag: jest.Mock };
  let audit: { record: jest.Mock };

  beforeEach(async () => {
    prisma = {
      invitation: { findUnique: jest.fn(), update: jest.fn() },
      candidateRefreshToken: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      attempt: { findUnique: jest.fn() },
      proctoringEvent: { create: jest.fn() },
      organization: { findUnique: jest.fn().mockResolvedValue({ id: 'org-1', status: 'active' }) },
      exam: { findUniqueOrThrow: jest.fn() },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => unknown) => callback(prisma));
    // AS-0: invitations, attempts and events are under forced RLS, so every read runs in a context (system or the exam's company).
    tenantPrisma = { forTenant: jest.fn((_ctx: unknown, fn: (tx: typeof prisma) => unknown) => fn(prisma)) };
    monitoringGateway = { emitProctoringFlag: jest.fn() };
    audit = { record: jest.fn().mockResolvedValue(undefined) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CandidateAuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: TenantPrismaService, useValue: tenantPrisma },
        { provide: MonitoringGateway, useValue: monitoringGateway },
        { provide: AuditService, useValue: audit },
        JwtService,
      ],
    }).compile();

    service = moduleRef.get(CandidateAuthService);
    jwt = moduleRef.get(JwtService);
    process.env.CANDIDATE_JWT_ACCESS_SECRET = 'test-candidate-access-secret';
    process.env.CANDIDATE_JWT_REFRESH_SECRET = 'test-candidate-refresh-secret';
  });

  describe('redeem', () => {
    it('throws NotFoundException when the token does not resolve to an invitation', async () => {
      prisma.invitation.findUnique.mockResolvedValue(null);

      await expect(service.redeem('bad-token', '')).rejects.toThrow(NotFoundException);
    });

    // Answer 3201: only the SHA-256 of a link token is stored; the sign-in looks the link up by that hash.
    it('looks the link up by the SHA-256 of the token it carries, never the raw value', async () => {
      prisma.invitation.findUnique.mockResolvedValue(null);

      await expect(service.redeem('raw-link-token', '')).rejects.toThrow(NotFoundException);
      expect(prisma.invitation.findUnique).toHaveBeenCalledWith({ where: { token: hashInvitationToken('raw-link-token') } });
      expect(prisma.invitation.findUnique).not.toHaveBeenCalledWith({ where: { token: 'raw-link-token' } });
    });

    it('opens a Safe Exam Browser start link signed for the current link, by invitation id', async () => {
      const id = '11111111-2222-3333-4444-555555555555';
      prisma.invitation.findUnique.mockResolvedValue({ id, status: 'revoked', resendCount: 2, expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1' });

      // Revoked: the lookup found it by id (the MAC matched), and the usual checks then apply.
      await expect(service.redeem(sebStartToken({ id, resendCount: 2 }), '')).rejects.toThrow('This invitation was revoked');
      expect(prisma.invitation.findUnique).toHaveBeenCalledWith({ where: { id } });
    });

    it('refuses a Safe Exam Browser link from before a resend, or with a forged signature', async () => {
      const id = '11111111-2222-3333-4444-555555555555';
      prisma.invitation.findUnique.mockResolvedValue({ id, status: 'invited', resendCount: 2, expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1' });

      await expect(service.redeem(sebStartToken({ id, resendCount: 1 }), '')).rejects.toThrow(NotFoundException);
      await expect(service.redeem(`seb.${id}.${'0'.repeat(64)}`, '')).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when the invitation was revoked', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'revoked', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1',
      });

      await expect(service.redeem('token', '')).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when the invitation has expired', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() - 1000), examId: 'exam-1',
      });

      await expect(service.redeem('token', '')).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when the exam is not published', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'draft' });

      await expect(service.redeem('token', '')).rejects.toThrow(BadRequestException);
    });

    it('refuses redemption when the owning organization is suspended', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', status: 'suspended' });

      await expect(service.redeem('token', '')).rejects.toThrow(BadRequestException);
    });

    it('does not disclose organization state to the candidate', async () => {
      // Exactly the same wording as an unpublished exam. A candidate must not be
      // able to tell that their prospective employer's account is suspended.
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', status: 'suspended' });

      await expect(service.redeem('token', '')).rejects.toThrow(/^This exam is not currently available$/);
    });

    it('refuses redemption when the organization is deleted', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', status: 'deleted' });

      await expect(service.redeem('token', '')).rejects.toThrow('This exam is not currently available');
    });

    it('issues a candidate access and refresh token pair for a valid, live invitation to a published exam', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.candidateRefreshToken.create.mockResolvedValue({});

      const result = await service.redeem('token', '');

      expect(result.accessToken).toEqual(expect.any(String));
      expect(result.refreshToken).toEqual(expect.any(String));
      const decoded = jwt.decode(result.accessToken) as { sub: string; subjectType: string };
      expect(decoded.sub).toBe('inv-1');
      expect(decoded.subjectType).toBe('candidate');
    });

    it('sets activeSessionFamilyId on a first-ever redeem with nothing to revoke', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1', activeSessionFamilyId: null,
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      await service.redeem('token', '');

      expect(prisma.candidateRefreshToken.updateMany).not.toHaveBeenCalled();
      expect(prisma.proctoringEvent.create).not.toHaveBeenCalled();
      expect(prisma.invitation.update).toHaveBeenCalledWith({
        where: { id: 'inv-1' },
        data: { activeSessionFamilyId: expect.any(String) },
      });
    });

    it('revokes the prior active session family on a second redeem, without logging an event when no attempt exists yet', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1', activeSessionFamilyId: 'old-family',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.candidateRefreshToken.updateMany.mockResolvedValue({});
      prisma.attempt.findUnique.mockResolvedValue(null);
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      await service.redeem('token', '');

      expect(prisma.candidateRefreshToken.updateMany).toHaveBeenCalledWith({
        where: { invitationId: 'inv-1', familyId: 'old-family' },
        data: { revokedAt: expect.any(Date) },
      });
      expect(prisma.proctoringEvent.create).not.toHaveBeenCalled();
    });

    it('logs a multi_login proctoring event when a prior session is kicked and an attempt already exists', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1', activeSessionFamilyId: 'old-family',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.candidateRefreshToken.updateMany.mockResolvedValue({});
      prisma.attempt.findUnique.mockResolvedValue({ id: 'attempt-1' });
      prisma.proctoringEvent.create.mockResolvedValue({});
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      await service.redeem('token', '');

      expect(prisma.proctoringEvent.create).toHaveBeenCalledWith({
        data: { attemptId: 'attempt-1', eventType: 'multi_login', severity: 'high' },
      });
    });

    it('emits proctoring:flag when a multi_login event is logged', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', candidateId: 'cand-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000),
        examId: 'exam-1', activeSessionFamilyId: 'old-family',
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.candidateRefreshToken.updateMany.mockResolvedValue({});
      prisma.attempt.findUnique.mockResolvedValue({ id: 'attempt-1' });
      prisma.proctoringEvent.create.mockResolvedValue({ occurredAt: new Date('2026-07-09T00:00:00Z') });
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      await service.redeem('token', '');

      expect(monitoringGateway.emitProctoringFlag).toHaveBeenCalledWith('exam-1', {
        attemptId: 'attempt-1', candidateId: 'cand-1', eventType: 'multi_login', severity: 'high',
        occurredAt: new Date('2026-07-09T00:00:00Z'),
      });
    });

    it('includes a familyId claim in the issued access token', async () => {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1', activeSessionFamilyId: null,
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', status: 'published', organizationId: 'org-1' });
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      const result = await service.redeem('token', '');

      const decoded = jwt.decode(result.accessToken) as { familyId: string };
      expect(decoded.familyId).toEqual(expect.any(String));
    });
  });

  describe('IP restriction', () => {
    function mockRestrictedInvitation(allowedIpRange: string | null) {
      prisma.invitation.findUnique.mockResolvedValue({
        id: 'inv-1', status: 'invited', expiresAt: new Date(Date.now() + 86_400_000), examId: 'exam-1', activeSessionFamilyId: null,
      });
      prisma.exam.findUniqueOrThrow.mockResolvedValue({ id: 'exam-1', organizationId: 'org-1', status: 'published', allowedIpRange });
    }

    it('blocks redeem from a disallowed IP with the observed IP in the message, and audit-logs it', async () => {
      mockRestrictedInvitation('203.0.113.0/24');

      await expect(service.redeem('tok', '198.51.100.7')).rejects.toThrow(
        'Your network (198.51.100.7) is not approved for this exam. Please contact the exam organizer.',
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: expect.any(String) }),
        expect.objectContaining({
          action: 'attempt.blocked_ip',
          entityType: 'invitation',
          entityId: 'inv-1',
          metadata: expect.objectContaining({ observedIp: '198.51.100.7', allowedIpRange: '203.0.113.0/24', phase: 'redeem' }),
        }),
      );
    });

    it('allows redeem from an IP inside the range', async () => {
      mockRestrictedInvitation('203.0.113.0/24');
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      const result = await service.redeem('tok', '203.0.113.50');

      expect(result.accessToken).toEqual(expect.any(String));
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('skips the check entirely when allowedIpRange is null', async () => {
      mockRestrictedInvitation(null);
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.update.mockResolvedValue({});

      const result = await service.redeem('tok', 'anything-goes');

      expect(result.accessToken).toEqual(expect.any(String));
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('fails closed when the stored range is malformed', async () => {
      mockRestrictedInvitation('garbage');

      await expect(service.redeem('tok', '203.0.113.50')).rejects.toThrow(ForbiddenException);
      expect(audit.record).toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('throws UnauthorizedException for a refresh token that fails signature verification', async () => {
      await expect(service.refresh('not-a-real-jwt')).rejects.toThrow(UnauthorizedException);
    });

    it('rotates and revokes the whole family on reuse of an already-rotated/unknown token', async () => {
      const refreshToken = jwt.sign({ sub: 'inv-1', familyId: 'family-1' }, { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET });
      prisma.candidateRefreshToken.findFirst.mockResolvedValue(null);

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
      expect(prisma.candidateRefreshToken.updateMany).toHaveBeenCalledWith({
        where: { invitationId: 'inv-1', familyId: 'family-1' },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('issues a new token pair on a valid, unrevoked refresh token', async () => {
      const refreshToken = jwt.sign({ sub: 'inv-1', familyId: 'family-1' }, { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET });
      const tokenHash = hashRefreshToken(refreshToken);
      prisma.candidateRefreshToken.findFirst.mockResolvedValue({ id: 'crt-1', tokenHash, revokedAt: null });
      prisma.candidateRefreshToken.update.mockResolvedValue({});
      prisma.candidateRefreshToken.create.mockResolvedValue({});
      prisma.invitation.findUnique.mockResolvedValue({ id: 'inv-1', status: 'invited' });

      const result = await service.refresh(refreshToken);

      expect(result.accessToken).toEqual(expect.any(String));
      expect(prisma.candidateRefreshToken.update).toHaveBeenCalledWith({
        where: { id: 'crt-1' },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('revokes the token family and throws UnauthorizedException when the underlying invitation was revoked', async () => {
      const refreshToken = jwt.sign({ sub: 'inv-1', familyId: 'family-1' }, { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET });
      const tokenHash = hashRefreshToken(refreshToken);
      prisma.candidateRefreshToken.findFirst.mockResolvedValue({ id: 'crt-1', tokenHash, revokedAt: null });
      prisma.candidateRefreshToken.update.mockResolvedValue({});
      prisma.invitation.findUnique.mockResolvedValue({ id: 'inv-1', status: 'revoked' });

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
      expect(prisma.candidateRefreshToken.updateMany).toHaveBeenCalledWith({
        where: { invitationId: 'inv-1', familyId: 'family-1' },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('logout', () => {
    it('revokes the refresh token family', async () => {
      const refreshToken = jwt.sign({ sub: 'inv-1', familyId: 'family-1' }, { secret: process.env.CANDIDATE_JWT_REFRESH_SECRET });

      await service.logout(refreshToken);

      expect(prisma.candidateRefreshToken.updateMany).toHaveBeenCalledWith({
        where: { invitationId: 'inv-1', familyId: 'family-1' },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it('does nothing when given an invalid refresh token', async () => {
      await service.logout('not-a-real-jwt');

      expect(prisma.candidateRefreshToken.updateMany).not.toHaveBeenCalled();
    });
  });
});
