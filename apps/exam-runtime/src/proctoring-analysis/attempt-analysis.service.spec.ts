import { Test } from '@nestjs/testing';
import { AttemptAnalysisService } from './attempt-analysis.service';
import { ProctoringRiskClient } from './proctoring-risk.client';
import { TenantPrismaService, AiApiKeyResolverService, AiNotConfiguredError } from '@exam-platform/shared';
import { QuotaService } from '../billing/quota.service';

describe('AttemptAnalysisService', () => {
  let service: AttemptAnalysisService;
  let tenantPrisma: { forTenant: jest.Mock };
  let proctoringRiskClient: { assessRisk: jest.Mock };
  let aiApiKeyResolver: { resolve: jest.Mock };
  let aiProvider: { generateStructured: jest.Mock };
  let quota: { assertAiCredits: jest.Mock };

  const startedAt = new Date('2026-07-09T10:00:00Z');
  const attemptWithExam = {
    id: 'attempt-1',
    startedAt,
    proctoringConsentId: 'consent-1',
    invitation: { exam: { organizationId: 'org-1' } },
  };
  const agreed = { findFirst: jest.fn().mockResolvedValue({ id: 'consent-1', noticeId: 'notice-1' }) };
  const named = { findFirst: jest.fn().mockResolvedValue({ text: 'Camera: x\nAI review: checked by an AI model' }) };

  beforeEach(async () => {
    tenantPrisma = { forTenant: jest.fn() };
    proctoringRiskClient = { assessRisk: jest.fn() };
    aiProvider = { generateStructured: jest.fn() };
    aiApiKeyResolver = { resolve: jest.fn().mockResolvedValue(aiProvider) };
    quota = { assertAiCredits: jest.fn().mockResolvedValue(undefined) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        AttemptAnalysisService,
        { provide: TenantPrismaService, useValue: tenantPrisma },
        { provide: ProctoringRiskClient, useValue: proctoringRiskClient },
        { provide: AiApiKeyResolverService, useValue: aiApiKeyResolver },
        { provide: QuotaService, useValue: quota },
      ],
    }).compile();
    service = moduleRef.get(AttemptAnalysisService);
  });

  it('resolves without doing anything when the attempt cannot be found', async () => {
    tenantPrisma.forTenant.mockResolvedValueOnce(null);

    await expect(service.analyze('missing-attempt')).resolves.toBeUndefined();

    expect(tenantPrisma.forTenant).toHaveBeenCalledTimes(1);
    expect(proctoringRiskClient.assessRisk).not.toHaveBeenCalled();
  });

  it('skips the LLM call and records skipped_clean when there are no proctoring events', async () => {
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue([]) }, candidateConsent: agreed, consentNotice: named };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      // analyze() now claims the row as 'processing' before the slow AI call -- an extra
      // forTenant round-trip these ordered mocks must account for.
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));

    await service.analyze('attempt-1');

    expect(proctoringRiskClient.assessRisk).not.toHaveBeenCalled();
    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith({
      where: { attemptId: 'attempt-1' },
      create: { attemptId: 'attempt-1', status: 'skipped_clean', riskLevel: 'low', summary: 'No proctoring events were recorded during this attempt.' },
      update: { status: 'skipped_clean', riskLevel: 'low', summary: 'No proctoring events were recorded during this attempt.', analyzedAt: expect.any(Date) },
    });
  });

  // Security review (8 Dec 2026, answer 3193): no agreement on record (or withdrawn), nothing goes to the AI model.
  it('does not send the timeline to the AI model without the recorded agreement', async () => {
    const events = [{ eventType: 'tab_switch', severity: 'medium', occurredAt: new Date('2026-07-09T10:02:00Z') }];
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue(events) }, candidateConsent: { findFirst: jest.fn().mockResolvedValue(null) } };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() }, aiCreditUsage: { create: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));

    await service.analyze('attempt-1');

    expect(proctoringRiskClient.assessRisk).not.toHaveBeenCalled();
    expect(aiApiKeyResolver.resolve).not.toHaveBeenCalled();
    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ status: 'skipped_no_consent', riskLevel: null }) }));
    expect(persistTx.aiCreditUsage.create).not.toHaveBeenCalled();
  });

  // Security review (8 Dec 2026): the test ran with no AI set up (no AI row agreed to); a key added later and a
  // reanalyse still send nothing.
  it('does not send the timeline when the agreement did not name the AI review', async () => {
    const events = [{ eventType: 'tab_switch', severity: 'medium', occurredAt: new Date('2026-07-09T10:02:00Z') }];
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue(events) }, candidateConsent: agreed, consentNotice: { findFirst: jest.fn().mockResolvedValue({ text: 'Camera: x\nBrowser activity: y' }) } };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() }, aiCreditUsage: { create: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));

    await service.analyze('attempt-1');

    expect(proctoringRiskClient.assessRisk).not.toHaveBeenCalled();
    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ status: 'skipped_no_consent' }) }));
  });

  it('calls the LLM with elapsed-second timestamps and persists a completed analysis', async () => {
    const events = [{ eventType: 'tab_switch', severity: 'medium', occurredAt: new Date('2026-07-09T10:02:00Z') }];
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue(events) }, candidateConsent: agreed, consentNotice: named };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() }, aiCreditUsage: { create: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      // analyze() now claims the row as 'processing' before the slow AI call -- an extra
      // forTenant round-trip these ordered mocks must account for.
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));
    proctoringRiskClient.assessRisk.mockResolvedValue({ riskLevel: 'medium', summary: 'One tab switch.' });

    await service.analyze('attempt-1');

    expect(quota.assertAiCredits).toHaveBeenCalledWith({ organizationId: 'org-1', isSuperAdmin: false });
    expect(proctoringRiskClient.assessRisk).toHaveBeenCalledWith([{ eventType: 'tab_switch', severity: 'medium', elapsedSeconds: 120 }], aiProvider);
    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith({
      where: { attemptId: 'attempt-1' },
      create: { attemptId: 'attempt-1', status: 'completed', riskLevel: 'medium', summary: 'One tab switch.' },
      update: { status: 'completed', riskLevel: 'medium', summary: 'One tab switch.', analyzedAt: expect.any(Date) },
    });
    expect(persistTx.aiCreditUsage.create).toHaveBeenCalledWith({
      data: { organizationId: 'org-1', source: 'proctoring_analysis', credits: 1, sourceId: 'attempt-1' },
    });
  });

  it('never calls the provider and never writes an aiCreditUsage row when the org is over its AI credit quota', async () => {
    const events = [{ eventType: 'tab_switch', severity: 'medium', occurredAt: new Date('2026-07-09T10:02:00Z') }];
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue(events) }, candidateConsent: agreed, consentNotice: named };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() }, aiCreditUsage: { create: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));
    quota.assertAiCredits.mockRejectedValue(new Error('quota_exceeded'));

    await expect(service.analyze('attempt-1')).resolves.toBeUndefined();

    expect(aiApiKeyResolver.resolve).not.toHaveBeenCalled();
    expect(proctoringRiskClient.assessRisk).not.toHaveBeenCalled();
    expect(persistTx.aiCreditUsage.create).not.toHaveBeenCalled();
    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith({
      where: { attemptId: 'attempt-1' },
      create: { attemptId: 'attempt-1', status: 'failed', riskLevel: null, summary: null },
      update: { status: 'failed', riskLevel: null, summary: null, analyzedAt: expect.any(Date) },
    });
  });

  it('records skipped_no_ai_key -- not failed -- when the org has no AI key, and never calls the LLM', async () => {
    // Audit finding F2: 104 attempts at one org persisted as bare `failed` for a missing key.
    const events = [{ eventType: 'tab_switch', severity: 'medium', occurredAt: new Date('2026-07-09T10:02:00Z') }];
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue(events) }, candidateConsent: agreed, consentNotice: named };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));
    aiApiKeyResolver.resolve.mockRejectedValue(new AiNotConfiguredError('no key'));

    await expect(service.analyze('attempt-1')).resolves.toBeUndefined();

    expect(proctoringRiskClient.assessRisk).not.toHaveBeenCalled();
    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith({
      where: { attemptId: 'attempt-1' },
      create: { attemptId: 'attempt-1', status: 'skipped_no_ai_key', riskLevel: null, summary: null },
      update: { status: 'skipped_no_ai_key', riskLevel: null, summary: null, analyzedAt: expect.any(Date) },
    });
  });

  it('persists a failed analysis when the LLM client throws, and does not re-throw', async () => {
    const events = [{ eventType: 'tab_switch', severity: 'medium', occurredAt: new Date('2026-07-09T10:02:00Z') }];
    const readTx = { proctoringEvent: { findMany: jest.fn().mockResolvedValue(events) }, candidateConsent: agreed, consentNotice: named };
    const persistTx = { proctoringAnalysis: { upsert: jest.fn() } };
    tenantPrisma.forTenant
      .mockResolvedValueOnce(attemptWithExam)
      // analyze() now claims the row as 'processing' before the slow AI call -- an extra
      // forTenant round-trip these ordered mocks must account for.
      .mockImplementationOnce((_ctx: unknown, fn: (tx: unknown) => unknown) => fn({ proctoringAnalysis: { upsert: jest.fn() } }))
      .mockImplementationOnce((_ctx, fn) => fn(readTx))
      .mockImplementationOnce((_ctx, fn) => fn(persistTx));
    proctoringRiskClient.assessRisk.mockRejectedValue(new Error('rate limited'));

    await expect(service.analyze('attempt-1')).resolves.toBeUndefined();

    expect(persistTx.proctoringAnalysis.upsert).toHaveBeenCalledWith({
      where: { attemptId: 'attempt-1' },
      create: { attemptId: 'attempt-1', status: 'failed', riskLevel: null, summary: null },
      update: { status: 'failed', riskLevel: null, summary: null, analyzedAt: expect.any(Date) },
    });
  });

  it('never throws even if the bootstrap lookup itself rejects', async () => {
    tenantPrisma.forTenant.mockRejectedValueOnce(new Error('DB connection lost'));

    await expect(service.analyze('attempt-1')).resolves.toBeUndefined();
  });
});
