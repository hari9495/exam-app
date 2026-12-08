import { createHash } from 'crypto';
import { Test } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { WalkInService } from './walk-in.service';
import { PrismaService, TenantPrismaService, AuditService, BlobStorageService } from '@exam-platform/shared';
import { IntegrationEventsService } from '../integrations/integration-events.service';
import { EmailService } from '../email/email.service';
import { PipelineService } from '../pipeline/pipeline.service';
import { EMAIL_LOGO_SAS_TTL_MS } from '../invitations/invitations.service';

describe('WalkInService', () => {
  let service: WalkInService;
  let prisma: { organization: { findUnique: jest.Mock } };
  let tenantPrisma: { forTenant: jest.Mock };
  let audit: { record: jest.Mock };
  let integrationEvents: { emit: jest.Mock };
  let emailService: { send: jest.Mock };
  let linkSent: () => Promise<string>;
  let blobStorage: { signIfOurs: jest.Mock };
  let pipelineService: { upsertDriveEntry: jest.Mock };

  beforeEach(async () => {
    prisma = { organization: { findUnique: jest.fn() } };
    tenantPrisma = { forTenant: jest.fn() };
    audit = { record: jest.fn() };
    integrationEvents = { emit: jest.fn() };
    emailService = { send: jest.fn().mockResolvedValue({ success: true }) };
    // Security review (8 Dec 2026): the link is never in the answer, only in the email (sent after the answer).
    linkSent = async () => {
      await new Promise((resolve) => setImmediate(resolve));
      return /token=([0-9a-f]{64})/.exec(emailService.send.mock.calls.at(-1)![0].html as string)![1]!;
    };
    // Passes the value through unchanged by default, matching signIfOurs' real behavior for a
    // null logoPath or an unconfigured storage account.
    blobStorage = { signIfOurs: jest.fn((value) => Promise.resolve(value)) };
    pipelineService = { upsertDriveEntry: jest.fn().mockResolvedValue(undefined) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        WalkInService,
        { provide: PrismaService, useValue: prisma },
        { provide: TenantPrismaService, useValue: tenantPrisma },
        { provide: AuditService, useValue: audit },
        { provide: IntegrationEventsService, useValue: integrationEvents },
        { provide: EmailService, useValue: emailService },
        { provide: BlobStorageService, useValue: blobStorage },
        { provide: PipelineService, useValue: pipelineService },
      ],
    }).compile();
    service = moduleRef.get(WalkInService);
  });

  describe('listExams', () => {
    it('throws NotFoundException for an unknown org slug', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      await expect(service.listExams('nope')).rejects.toThrow(NotFoundException);
    });

    it('returns only published, walk-in-enabled exams for the org', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findMany: jest
            .fn()
            .mockResolvedValue([{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }]),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.listExams('demo-org');

      expect(tx.exam.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { organizationId: 'org-1', status: 'published', walkInEnabled: true } }),
      );
      expect(result).toEqual({
        exams: [{ id: 'exam-1', title: 'Backend Round', durationMinutes: 60, walkInListed: true }],
        applyConsentText: null,
        applyConsentVersion: 1,
        campus: null,
      });
    });

    it('scopes to a single group when a groupId is given, on top of the usual filters', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = { exam: { findMany: jest.fn().mockResolvedValue([]) } };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.listExams('demo-org', 'group-1');

      expect(tx.exam.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { organizationId: 'org-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1' },
        }),
      );
    });

    it('exposes the org’s configured apply-consent text and version', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: 'I agree to X', applyConsentVersion: 4 });
      const tx = { exam: { findMany: jest.fn().mockResolvedValue([]) } };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.listExams('demo-org');

      expect(result.applyConsentText).toBe('I agree to X');
      expect(result.applyConsentVersion).toBe(4);
    });
  });

  describe('register', () => {
    const dto = { examId: 'exam-1', name: 'Alice', email: 'alice@test.com' };

    it('throws NotFoundException for an unknown org slug', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      await expect(service.register('nope', dto)).rejects.toThrow(NotFoundException);
    });

    it('rejects when the exam is not walk-in-enabled', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-1', status: 'published', walkInEnabled: false }) },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await expect(service.register('demo-org', dto)).rejects.toThrow(BadRequestException);
    });

    it('creates a new candidate and invitation for a first-time registrant', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', logoPath: null, name: 'Acme Hiring' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', title: 'Backend Round', durationMinutes: 60, status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowStart: null, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.register('demo-org', dto);

      expect(tx.candidate.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ organizationId: 'org-1', email: 'alice@test.com', name: 'Alice' }),
          update: { deletedAt: null, deletedByUserId: null },
        }),
      );
      expect(tx.invitation.create).toHaveBeenCalledWith(
        // emailStatus 'none': the walk-in courtesy email is untracked, so the row must
        // not enter the recruiter-facing email lifecycle (no "In queue" badge).
        expect.objectContaining({ data: expect.objectContaining({ examId: 'exam-1', candidateId: 'cand-1', source: 'walk_in', emailStatus: 'none' }) }),
      );
      expect(result).toEqual({ token: null });
      expect(tx.invitation.create.mock.calls[0][0].data.token).toBe(createHash('sha256').update(await linkSent()).digest('hex'));
      expect(integrationEvents.emit).toHaveBeenCalledWith(
        'org-1',
        'invitation.created',
        expect.objectContaining({ id: 'inv-1', subject: 'alice@test.com', linkPath: '/candidates' }),
      );
      // A brand-new candidate row (this is a first-time registrant) also fires candidate.applied.
      expect(integrationEvents.emit).toHaveBeenCalledWith(
        'org-1',
        'candidate.applied',
        expect.objectContaining({ subject: 'Alice', source: 'walk-in', linkPath: '/candidates/cand-1' }),
      );

      // Email dispatch is fire-and-forget -- flush the microtask queue before asserting.
      await new Promise((resolve) => setImmediate(resolve));

      // Always emails the exam link rather than relying on the browser that registered
      // (often a phone, scanned from a QR code) to also be the device the exam is taken on.
      expect(emailService.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'alice@test.com',
          organizationId: 'org-1',
          subject: 'Your Backend Round assessment - link and instructions',
          html: expect.stringMatching(/token=[0-9a-f]{64}/),
        }),
      );
      // Same branded layout as recruiter invitations, not the old bare link-only note.
      const html = emailService.send.mock.calls[0][0].html;
      expect(html).toContain('Dear Alice,');
      expect(html).toContain('Thanks for registering for the <strong>Backend Round</strong> assessment');
      expect(html).toContain('Duration:</strong> 60 minutes');
      expect(html).toContain('Before You Begin');
      expect(html).toContain('Examination Rules &amp; Guidelines');
      expect(html).toContain('Best regards,<br/>Acme Hiring');
      expect(html).toContain('please do not reply');
    });

    // Finding 1 (whole-branch review): findFirst is soft-delete-filtered, so a RETURNING
    // soft-deleted candidate is invisible to it -- the old findFirst-then-create shape would
    // then run `create`, hit the (organizationId, email) unique constraint the hidden row still
    // holds, and 500 on this public endpoint. candidate.upsert's `update` branch is unfiltered
    // and matches the hidden row via that same unique key, so it resurrects instead of erroring.
    it('resurrects a returning soft-deleted candidate via upsert instead of erroring, mirroring public apply', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          // Soft-deleted -- invisible to the soft-delete-filtered findFirst, exactly as it would
          // be against the real forTenant client.
          findFirst: jest.fn().mockResolvedValue(null),
          // upsert's update branch is unfiltered, so against the real DB it matches the hidden
          // row and clears deletedAt/deletedByUserId. The mock return value represents that.
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice', deletedAt: null, deletedByUserId: null }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.register('demo-org', dto);

      expect(tx.candidate.upsert).toHaveBeenCalledWith({
        where: { organizationId_email: { organizationId: 'org-1', email: 'alice@test.com' } },
        create: { organizationId: 'org-1', email: 'alice@test.com', name: 'Alice', phone: undefined },
        update: { deletedAt: null, deletedByUserId: null },
      });
      expect(result).toEqual({ token: null });
      expect(tx.invitation.create.mock.calls[0][0].data.token).toBe(createHash('sha256').update(await linkSent()).digest('hex'));
    });

    it('signs a private-container logo URL before embedding it in the walk-in email, with a long TTL that outlasts the send-to-open delay', async () => {
      prisma.organization.findUnique.mockResolvedValue({
        id: 'org-1', slug: 'demo-org',
        logoPath: 'https://sfstoragepoc.blob.core.windows.net/ptc-vss-sf-interview-storage-container/logos/org-1.png',
        name: 'Acme Hiring',
      });
      blobStorage.signIfOurs.mockResolvedValue('https://sfstoragepoc.blob.core.windows.net/ptc-vss-sf-interview-storage-container/logos/org-1.png?sv=2024&sig=abc123');
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', title: 'Backend Round', durationMinutes: 60, status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowStart: null, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.register('demo-org', dto);
      await new Promise((resolve) => setImmediate(resolve));

      expect(blobStorage.signIfOurs).toHaveBeenCalledWith(
        'https://sfstoragepoc.blob.core.windows.net/ptc-vss-sf-interview-storage-container/logos/org-1.png',
        EMAIL_LOGO_SAS_TTL_MS,
      );
      const html = emailService.send.mock.calls[0][0].html;
      expect(html).toContain(
        `<img src="https://sfstoragepoc.blob.core.windows.net/ptc-vss-sf-interview-storage-container/logos/org-1.png?sv=2024&sig=abc123" alt="Organization logo" height="40" />`,
      );
    });

    it('reuses the existing candidate and a live invitation instead of creating a duplicate', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          // A real candidate row always has a name. A stored FULL name is never rewritten by a
          // walk-in registration (see expandedName), which is what the assertion below pins.
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token' }),
          create: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn(),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.register('demo-org', dto);

      expect(tx.invitation.create).not.toHaveBeenCalled();
      expect(tx.candidate.update).not.toHaveBeenCalled();
      // No name in the upsert's update payload -- a stored full name is never rewritten (see
      // expandedName); only the resurrect fields are always present.
      expect(tx.candidate.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: { deletedAt: null, deletedByUserId: null } }),
      );
      expect(result).toEqual({ token: null });
      // Security review: the same answer as a new registration; a new link replaces the old one and goes only to the
      // email on file (the old link stops working).
      const raw = await linkSent();
      expect(tx.invitation.updateMany).toHaveBeenCalledWith({
        where: { id: 'inv-1', OR: [{ linkSentAt: null }, { linkSentAt: { lte: expect.any(Date) } }] },
        data: { token: createHash('sha256').update(raw).digest('hex'), linkSentAt: expect.any(Date) },
      });
      expect(emailService.send).toHaveBeenCalledTimes(1);
      expect(emailService.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'alice@test.com' }));
      // Not a new candidate -- only invitation.created should fire, no candidate.applied.
      expect(integrationEvents.emit).toHaveBeenCalledTimes(1);
      expect(integrationEvents.emit).toHaveBeenCalledWith('org-1', 'invitation.created', expect.anything());
    });

    it('stamps driveSessionId on a new invitation when a drive is live for the exam\'s group', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
        },
        walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: null }) },
        driveSession: {
          findFirst: jest.fn().mockResolvedValue({ id: 'drive-1' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.register('demo-org', dto);

      expect(tx.driveSession.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            walkInGroupId: 'group-1',
            startsAt: { lte: expect.any(Date) },
            endsAt: { gte: expect.any(Date) },
          }),
        }),
      );
      expect(tx.invitation.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ driveSessionId: 'drive-1' }) }),
      );
    });

    it('leaves driveSessionId unset when no drive is currently live -- identical to pre-drives behaviour', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', logoPath: null, name: 'Acme Hiring' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', title: 'Backend Round', durationMinutes: 60, status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowStart: null, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
        },
        walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: null }) },
        driveSession: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.register('demo-org', dto);

      expect(tx.invitation.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ driveSessionId: null }) }),
      );
    });

    it('does not look up a drive session at all when the exam has no walk-in group -- today\'s behaviour, unchanged', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', logoPath: null, name: 'Acme Hiring' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', title: 'Backend Round', durationMinutes: 60, status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowStart: null, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.register('demo-org', dto);

      // tx.driveSession is intentionally absent from this mock -- if the service touched it
      // for a group-less exam, this test would throw rather than silently pass.
      expect(tx.invitation.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ driveSessionId: null }) }),
      );
    });

    it('stamps driveSessionId on a reused live invitation when it was not already stamped (decision: stamp on reuse too)', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
        },
        walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: null }) },
        driveSession: {
          findFirst: jest.fn().mockResolvedValue({ id: 'drive-1' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token', driveSessionId: null }),
          create: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token', driveSessionId: 'drive-1' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.register('demo-org', dto);

      expect(tx.invitation.update).toHaveBeenCalledWith({
        where: { id: 'inv-1' },
        data: { driveSessionId: 'drive-1' },
      });
      expect(tx.invitation.create).not.toHaveBeenCalled();
      expect(result).toEqual({ token: null });
    });

    // Security review (8 Dec 2026): a link sent less than 15 minutes ago is not replaced (a stranger re-posting the
    // form cannot keep killing the real candidate's link); the answer is the same and no email goes out.
    it('does not replace a link sent in the last 15 minutes, and sends nothing', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null }) },
        candidate: {
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token' }),
          create: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          update: jest.fn(),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      expect(await service.register('demo-org', dto)).toEqual({ token: null });
      await new Promise((resolve) => setImmediate(resolve));
      expect(emailService.send).not.toHaveBeenCalled();
      const due = tx.invitation.updateMany.mock.calls[0][0].where.OR[1].linkSentAt.lte as Date;
      expect(Date.now() - due.getTime()).toBeGreaterThanOrEqual(15 * 60 * 1000 - 1000);
    });

    it('does not re-stamp a reused invitation that already carries a driveSessionId', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
        },
        walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: null }) },
        driveSession: {
          findFirst: jest.fn().mockResolvedValue({ id: 'drive-2' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token', driveSessionId: 'drive-1' }),
          create: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn(),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.register('demo-org', dto);

      // Only the new link is written; the drive stamp stays.
      expect(tx.invitation.update).not.toHaveBeenCalled();
      expect(tx.invitation.updateMany).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ token: null });
    });

    it('expands a stored one-word name with the fuller one the candidate just typed', async () => {
      // The registration form collects First/Middle/Last and sends them composed. A candidate
      // whose record was hand-created as just "Alice" would otherwise be greeted "Dear Alice"
      // in their own invite email forever, because a public endpoint never overwrites details.
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Jane Anderson' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token' }),
          create: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn(),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.register('demo-org', { ...dto, name: 'Alice Jane Anderson' });

      // The expanded name now travels through upsert's `update` branch (alongside the resurrect
      // fields), not a standalone candidate.update call.
      expect(tx.candidate.update).not.toHaveBeenCalled();
      expect(tx.candidate.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: { name: 'Alice Jane Anderson', deletedAt: null, deletedByUserId: null } }),
      );
    });

    it('refuses to replace a stored one-word name with an unrelated one', async () => {
      // Anyone can learn an email address, so expansion must keep the word it started from.
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token' }),
          create: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn(),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      await service.register('demo-org', { ...dto, name: 'Mallory Smith' });

      expect(tx.candidate.update).not.toHaveBeenCalled();
      // No name in the upsert's update payload -- expansion refused, only resurrect fields sent.
      expect(tx.candidate.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: { deletedAt: null, deletedByUserId: null } }),
      );
    });

    it('issues a new token for an existing candidate whose prior invitation has expired', async () => {
      // The live-invitation query filters on `expiresAt: { gt: now }`, so an expired invitation
      // never matches it -- findFirst resolving null here is exactly what "expired" looks like
      // from this service's point of view, same as "never invited to this exam before".
      prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
      const tx = {
        exam: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null,
          }),
        },
        candidate: {
          // A real candidate row always has a name. A stored FULL name is never rewritten by a
          // walk-in registration (see expandedName), which is what the assertion below pins.
          findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          update: jest.fn(),
          upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
        },
        invitation: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'inv-2', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'fresh-token' }),
        },
      };
      tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

      const result = await service.register('demo-org', dto);

      expect(tx.invitation.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ candidateId: 'cand-1', source: 'walk_in' }) }),
      );
      expect(tx.candidate.update).not.toHaveBeenCalled();
      expect(result).toEqual({ token: null });
    });

    describe('register — consent', () => {
      it('stamps a NEW candidate with consentedAt/version when the org requires consent and it is accepted', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: 'I agree to X', applyConsentVersion: 5 });
        const tx = {
          exam: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null }) },
          candidate: {
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          },
          invitation: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        await service.register('demo-org', { ...dto, consentAccepted: true });

        expect(tx.candidate.upsert).toHaveBeenCalledWith(
          expect.objectContaining({ create: expect.objectContaining({ consentedAt: expect.any(Date), consentVersion: 5 }) }),
        );
      });

      it('stamps a RETURNING candidate with consentedAt/version when the org requires consent and it is accepted', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: 'I agree to X', applyConsentVersion: 5 });
        const tx = {
          exam: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null }) },
          candidate: {
            // Stored name is already two words -- expandedName won't fire, isolating the assertion to consent alone.
            findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          },
          invitation: {
            findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token' }),
            create: jest.fn(),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            update: jest.fn(),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        await service.register('demo-org', { ...dto, consentAccepted: true });

        expect(tx.candidate.upsert).toHaveBeenCalledWith(
          expect.objectContaining({ update: expect.objectContaining({ consentedAt: expect.any(Date), consentVersion: 5 }) }),
        );
      });

      it('rejects with BadRequest and writes nothing when the org requires consent and consentAccepted is missing', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: 'I agree to X', applyConsentVersion: 1 });

        await expect(service.register('demo-org', dto)).rejects.toThrow('Consent is required to apply');
        expect(tenantPrisma.forTenant).not.toHaveBeenCalled();
      });

      it('rejects with BadRequest when the org requires consent and consentAccepted is explicitly false', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: 'I agree to X', applyConsentVersion: 1 });

        await expect(service.register('demo-org', { ...dto, consentAccepted: false })).rejects.toThrow('Consent is required to apply');
        expect(tenantPrisma.forTenant).not.toHaveBeenCalled();
      });

      it('does not stamp and does not require consent when applyConsentText is null (not configured)', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: null, applyConsentVersion: 1 });
        const tx = {
          exam: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null }) },
          candidate: {
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          },
          invitation: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        const result = await service.register('demo-org', dto);

        expect(result).toEqual({ token: null });
      expect(tx.invitation.create.mock.calls[0][0].data.token).toBe(createHash('sha256').update(await linkSent()).digest('hex'));
        expect(tx.candidate.upsert.mock.calls[0][0].create.consentedAt).toBeUndefined();
        expect(tx.candidate.upsert.mock.calls[0][0].update.consentedAt).toBeUndefined();
      });

      it('does not stamp and does not require consent when applyConsentText is whitespace-only', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org', applyConsentText: '   ', applyConsentVersion: 2 });
        const tx = {
          exam: { findFirst: jest.fn().mockResolvedValue({ id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null }) },
          candidate: {
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          },
          invitation: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        const result = await service.register('demo-org', dto);

        expect(result).toEqual({ token: null });
      expect(tx.invitation.create.mock.calls[0][0].data.token).toBe(createHash('sha256').update(await linkSent()).digest('hex'));
        expect(tx.candidate.upsert.mock.calls[0][0].create.consentedAt).toBeUndefined();
        expect(tx.candidate.upsert.mock.calls[0][0].update.consentedAt).toBeUndefined();
      });
    });

    describe('drive-sourced pipeline entry', () => {
      it('upserts a pipeline entry with the group\'s jobId + candidate id when the walk-in group is linked to a job', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
        const tx = {
          exam: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'exam-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowEnd: null,
            }),
          },
          candidate: {
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          },
          walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: 'job-1' }) },
          driveSession: { findFirst: jest.fn().mockResolvedValue(null) },
          invitation: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        await service.register('demo-org', dto);

        // AS-3 part 2: the same read also brings the campus settings (none here, so a plain walk-in).
        expect(tx.walkInGroup.findUnique).toHaveBeenCalledWith({ where: { id: 'group-1' }, select: { jobId: true, campusSettings: true } });
        expect(pipelineService.upsertDriveEntry).toHaveBeenCalledWith(tx, expect.objectContaining({ organizationId: 'org-1' }), 'job-1', 'cand-1');
      });

      it('also fires on the reuse-existing-invitation branch', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
        const tx = {
          exam: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'exam-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowEnd: null,
            }),
          },
          candidate: {
            findFirst: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
            update: jest.fn(),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice Anderson' }),
          },
          walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: 'job-1' }) },
          driveSession: { findFirst: jest.fn().mockResolvedValue(null) },
          invitation: {
            findFirst: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'existing-token' }),
            create: jest.fn(),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            update: jest.fn(),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        await service.register('demo-org', dto);

        expect(pipelineService.upsertDriveEntry).toHaveBeenCalledWith(tx, expect.objectContaining({ organizationId: 'org-1' }), 'job-1', 'cand-1');
      });

      it('does not call upsertDriveEntry when the walk-in group has no linked job', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
        const tx = {
          exam: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'exam-1', status: 'published', walkInEnabled: true, walkInGroupId: 'group-1', schedulingEnabled: false, availabilityWindowEnd: null,
            }),
          },
          candidate: {
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          },
          walkInGroup: { findUnique: jest.fn().mockResolvedValue({ jobId: null }) },
          driveSession: { findFirst: jest.fn().mockResolvedValue(null) },
          invitation: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        await service.register('demo-org', dto);

        expect(pipelineService.upsertDriveEntry).not.toHaveBeenCalled();
      });

      it('does not look up the walk-in group or call upsertDriveEntry when the exam has no walk-in group', async () => {
        prisma.organization.findUnique.mockResolvedValue({ id: 'org-1', slug: 'demo-org' });
        const tx = {
          exam: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'exam-1', status: 'published', walkInEnabled: true, schedulingEnabled: false, availabilityWindowEnd: null,
            }),
          },
          candidate: {
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({ id: 'cand-1', email: 'alice@test.com', name: 'Alice' }),
          },
          invitation: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 'inv-1', examId: 'exam-1', candidateId: 'cand-1', status: 'invited', token: 'raw-token' }),
          },
        };
        tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));

        // tx.walkInGroup is intentionally absent -- if the service touched it for a group-less
        // exam, this test would throw rather than silently pass.
        await service.register('demo-org', dto);

        expect(pipelineService.upsertDriveEntry).not.toHaveBeenCalled();
      });
    });
  });
});
