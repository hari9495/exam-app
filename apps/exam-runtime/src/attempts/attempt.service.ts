import { readEvidence } from './accommodation.service';
import { integrityState, type CandidateIntegrity } from './integrity-hold';
import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Attempt, Prisma } from '@prisma/client';
import {
  TenantPrismaService,
  AuditService,
  isIpAllowed,
  BlobStorageService,
  AiApiKeyResolverService,
  buildSebConfig,
  requestConfigKeyHash,
  SystemEventsService,
  selectCountedAnswers,
  OrgSecretsCryptoService,
  encodeEmbedding,
  extractBase64FromDataUri,
  ALLOWED_DATA_URI_CONTENT_TYPES,
  buildCertificatePdf,
  CERTIFICATE_DEFAULT,
} from '@exam-platform/shared';
import { FaceEmbedderService } from '../face/face-embedder.service';
import { FaceVerificationService } from '../face/face-verification.service';
import { QuotaService } from '../billing/quota.service';
import { ApiInternalClient } from '../api-internal-client/api-internal.client';
import { AttemptSettlementService, PauseReason, SettlementExam } from '../grading/attempt-settlement.service';
import { MonitoringGateway } from '../monitoring/monitoring.gateway';
import { LeaderboardService, AUTO_GRADABLE_QUESTION_TYPES, CandidateLeaderboardResponse } from '../leaderboard/leaderboard.service';
import { CandidateSession } from '../candidate-auth/current-candidate.decorator';
import { AnswerDto, SurveyDto } from './dto/answer.dto';
import { runnerSetting } from './runner-settings';
import { StartAttemptDto } from './dto/start-attempt.dto';
import { getProctoringEventSeverity, isStrikeWorthy } from './proctoring-severity';
import { resolveProctoringConfig, isSignalEnabled, isProctoringBypassActive, ExamProctoringConfig } from './proctoring-config';
import { sebStartToken } from '../candidate-auth/invitation-token';
import { aiReviewerOf, consentHash, consentRows, consentText, proctoringConsentHeld, proctoringNotice, recordProctoringConsent, type ConsentRow } from './proctoring-consent';
import { invitationExam } from './invitation-exam';
import { ReportProctoringEventDto } from './dto/report-proctoring-event.dto';
import { shuffle } from './shuffle';
import { PistonClient, PistonExecuteResult } from '../code-execution/piston-client';
import { PistonRuntimesService } from '../code-execution/piston-runtimes.service';
import { RunLimiter } from '../code-execution/run-limiter';
import { RunCodeDto } from './dto/run-code.dto';
import { WebcamViolationDto } from './dto/webcam-violation.dto';
import { WebcamSnapshotDto } from './dto/webcam-snapshot.dto';
import { ScreenShareStateDto } from './dto/screen-share-state.dto';
import { ScreenAnalysisDto } from './dto/screen-analysis.dto';
import { ClientErrorDto } from './dto/client-error.dto';
import { FaceEnrolmentDto } from './dto/face-enrolment.dto';
import { sanitizeMetadataOrDrop } from './sanitize-metadata';

interface AttemptQuestionOption {
  id: string;
  text: string;
  imageUrl: string | null;
  /** Answer 2161: the writer's alt text for the option's picture (2126). */
  imageAlt: string | null;
}

interface AttemptQuestion {
  id: string;
  text: string;
  type: string;
  marks: number;
  languageMode: string;
  allowedLanguages: string[];
  starterCode: string | null;
  allowStdin: boolean;
  snippetCode: string | null;
  snippetLanguage: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  options: AttemptQuestionOption[];
}

interface AttemptSection {
  title: string;
  targetDurationMinutes: number | null;
  requiredCount: number | null;
  questions: AttemptQuestion[];
}

interface SectionSnapshotEntry {
  sectionId: string;
  title: string;
  targetDurationMinutes: number | null;
  // Frozen at attempt-start on purpose: a recruiter editing section weights afterwards must not
  // retroactively rescore a candidate who already sat the exam. Read back by
  // AttemptSettlementService's toGradableSections().
  weightPercent: number;
  // Frozen per-attempt like weightPercent: a recruiter changing the requirement afterwards must
  // not retroactively rescore a candidate who already sat the exam. null = every question required.
  requiredCount: number | null;
  questionIds: string[];
  /** Answer 2154: frozen with the weight; null = no cut-off. */
  cutoffPercent: number | null;
}

interface AttemptAnswerFileSummary {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  // Short-lived signed URL for the candidate to replay/preview their own upload; never the raw path.
  url: string | null;
}

interface AttemptAnswerSummary {
  questionId: string;
  selectedOptionIds: string[];
  answerText: string | null;
  codeLanguage: string | null;
  isMarkedForReview: boolean;
  answerFiles: AttemptAnswerFileSummary[];
}

interface AttemptMessageSummary {
  id: string;
  body: string;
  sentAt: Date;
}

interface AttemptSectionSummary {
  title: string;
  questionCount: number;
}

interface AttemptPreviewResponse {
  candidateName: string;
  exam: {
    title: string;
    instructions: string | null;
    durationMinutes: number;
    schedulingEnabled: boolean;
    availabilityWindowStart: Date | null;
    availabilityWindowEnd: Date | null;
    proctoring: ExamProctoringConfig;
    /** AS-2 (answer 2008): how long the company keeps recordings, clips and face data, told before consent. */
    evidenceRetentionDays: number;
    /** Answer 3193: what the candidate agrees to, row by row; the same text is stored with the agreement. */
    consentRows: ConsentRow[];
    /** sha256 of the rows' text; Start refuses (CONSENT_CHANGED) when it no longer matches. */
    consentHash: string;
  };
  schedulingWindowState: 'not_open' | 'open' | 'closed' | null;
  sections: AttemptSectionSummary[];
  organizationName: string | null;
  organizationLogoUrl: string | null;
  organizationPrimaryColor: string | null;
  /** AS-6 (answer 2237): the company's privacy notice for applicants (its latest version), linked on candidate pages. */
  privacyNotice: string | null;
}

interface AttemptSectionFeedback {
  title: string;
  score: number;
  maxScore: number;
}

interface AttemptFeedback {
  // 'awaiting_release': settled, but the exam is in manual-release mode and this attempt hasn't been
  // released yet -- the candidate sees "results not yet released", no score/passFail.
  // 'held' (AS-4a, PRC-27): the result is held for review (Result.releaseOverride 'held'); the candidate sees that it is
  // under review, never why or the score.
  // 'invalidated' (AS-5): an integrity verdict invalidated the attempt (not overturned on appeal): no score shown.
  status: 'pending_review' | 'awaiting_release' | 'held' | 'invalidated' | 'settled';
  visibility: string;
  passFail: 'pass' | 'fail' | null;
  percentage: number | null;
  sections: AttemptSectionFeedback[] | null;
  // The candidate passed, results are released, and the exam issues certificates -> a certificate is
  // downloadable via GET /attempt/certificate. Independent of feedbackVisibility (a certificate is an
  // explicit opt-in reward for passing).
  certificateAvailable: boolean;
  /** AS-5 (answer 2012): an integrity verdict other than "cleared", with its appeal window and the appeal. */
  integrity?: CandidateIntegrity | null;
}

interface AttemptStateResponse {
  candidateName: string;
  status: string;
  remainingSeconds: number;
  webcamViolationCount: number;
  browserActivityViolationCount: number;
  // Server-authoritative owner of the current pause -- null if not paused/blocked, or if this
  // attempt was already paused before this column shipped (no backfill; see resumeFromPause).
  // The client uses this instead of guessing from the violation counters.
  pausedReason: PauseReason | null;
  /** AS-5: what the proctor told the candidate when pausing (pausedReason 'proctor'). */
  pauseMessage?: string | null;
  /** Answer 2270: face checks left before a proctor takes over (pausedReason 'face_recheck'). */
  faceRecheckTriesLeft?: number | null;
  // Stage-3 face enforcement 'warn': an unacknowledged non-freezing heads-up (ISO timestamp), or
  // null. Distinct from pausedReason -- warn never pauses, so it can't ride the pause channel.
  faceWarningAt: string | null;
  exam: { title: string; proctoring: ExamProctoringConfig };
  // Server-authoritative "must maintain a share" gate for the candidate's blocking overlay --
  // deliberately excludes "is currently sharing" (the client already knows that instantly via
  // its own MediaStream, and folding it in here would race a refetch against a share the
  // candidate just started/stopped). A bypass narrows what is punished, never what is watched,
  // so screenCaptureEnabled itself stays true under a bypass -- this is the one place that
  // combines it with the bypass to decide whether the candidate must be blocked over it.
  screenShareRequired: boolean;
  sections: AttemptSection[];
  answers: AttemptAnswerSummary[];
  messages: AttemptMessageSummary[];
  feedback: AttemptFeedback | null;
  /** AS-4a (PRC-26): what the designed runner offers this attempt. */
  runner: RunnerInfo;
  organizationName: string | null;
  organizationLogoUrl: string | null;
  organizationPrimaryColor: string | null;
  /** AS-6 (answer 2237): the company's privacy notice for applicants (its latest version), linked on candidate pages. */
  privacyNotice: string | null;
}

/** AS-4a (PRC-26): the calculator, breaks, offline answering and time credit for one attempt. */
export interface RunnerInfo {
  calculator: 'none' | 'basic' | 'scientific';
  breaksAllowed: number;
  breaksUsed: number;
  breakMinutes: number;
  /** While on a break: when it ends on its own (ISO). */
  breakEndsAt: string | null;
  /** asmt.offline_minutes: how long answers are kept on the device without a connection. */
  offlineMinutes: number;
  /** asmt.time_credit_cap and what was already given back. */
  timeCreditCapMinutes: number;
  offlineCreditSeconds: number;
  surveyDone: boolean;
  /** AS-6 part 2 (answer 2272): the approved assistant is allowed in this test. */
  aiAllowed: boolean;
}

export type AttemptCurrentResponse = AttemptPreviewResponse | AttemptStateResponse;

/**
 * AS-2 (answer 2008): the company's Settings 6.5 retention (asmt.retention), 30 to 365 days, 30 when not set. The API's
 * sweeps use the same bounds (apps/api/src/assessments/asmt-rules.ts retentionDays).
 */
async function evidenceRetentionDays(tx: Prisma.TransactionClient, organizationId: string): Promise<number> {
  const row = await tx.setting.findFirst({ where: { organizationId, key: 'asmt.retention', scopeType: 'tenant' }, select: { value: true } });
  const n = Number(row?.value);
  return Number.isInteger(n) ? Math.min(365, Math.max(30, n)) : 30;
}

// What the controller extracts from the incoming request for SEB verification: the ConfigKey
// hash header SEB attaches, and the absolute URL of this request exactly as the client
// addressed it (SEB hashes that URL string; TRUST_PROXY makes protocol/host trustworthy).
export interface SebRequestContext {
  configKeyHash: string | undefined;
  requestUrl: string;
}

// As of ADO #6810 fix round 1, none of this file's three upload call sites (webcamViolation,
// reportProctoringEvent, webcamSnapshot) run the blob upload inside a Prisma transaction anymore
// -- each does decide / upload / commit as separate forTenant calls, so a slow upload can no
// longer expire the interactive transaction's 5s timeout and lose a violation to an uncaught
// "Transaction already closed". This bound now exists purely to cap candidate-visible latency: an
// unbounded blob call would otherwise let a slow storage backend hang the HTTP response
// indefinitely. Keep bounding every upload site added to this file even though none of the
// current ones need it for the transaction-timeout reason anymore -- that reason returns instantly
// if an upload is ever moved back inside a transaction.
const SCREENSHOT_UPLOAD_TIMEOUT_MS = 3000;

// file_upload answers: fixed global policy (no per-question config). One built-in content-type
// allowlist + a size cap, enforced server-side on every uploaded file. Kept intentionally narrow
// (common docs/images/archives) — candidate-supplied files land in our blob container.
const ANSWER_FILE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB per file
const ANSWER_FILE_MAX_COUNT = 10; // per question
const ANSWER_FILE_ALLOWED_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/x-zip-compressed',
]);

// spoken answers: candidate records audio in-browser (or uploads an audio file as a fallback).
// Single take — a new recording/upload REPLACES the previous one (maxCount 1, replaceExisting).
// Larger cap than a document since it holds up to ~10 minutes of recorded audio.
const ANSWER_AUDIO_MAX_BYTES = 30 * 1024 * 1024; // ~10 min of recorded audio, generous headroom
const ANSWER_AUDIO_ALLOWED_TYPES = new Set([
  'audio/webm', // MediaRecorder default (opus) on Chromium/Firefox
  'audio/ogg',
  'audio/mp4', // MediaRecorder on Safari
  'audio/x-m4a',
  'audio/aac',
  'audio/mpeg', // uploaded .mp3
  'audio/wav',
  'audio/x-wav',
]);

interface AnswerFile {
  id: string;
  path: string;
  fileName: string;
  contentType: string;
  size: number;
}

interface AnswerFilePolicy {
  allowed: Set<string>;
  maxBytes: number;
  maxCount: number;
  // spoken is a single take: a new upload replaces the existing recording rather than appending.
  replaceExisting: boolean;
}

// The two file-backed answer types share storage (Answer.answerFilesJson) and the upload endpoint;
// they differ only in this policy. Returns null for any other question type.
function answerFilePolicyFor(type: string): AnswerFilePolicy | null {
  if (type === 'file_upload') {
    return { allowed: ANSWER_FILE_ALLOWED_TYPES, maxBytes: ANSWER_FILE_MAX_BYTES, maxCount: ANSWER_FILE_MAX_COUNT, replaceExisting: false };
  }
  if (type === 'spoken') {
    return { allowed: ANSWER_AUDIO_ALLOWED_TYPES, maxBytes: ANSWER_AUDIO_MAX_BYTES, maxCount: 1, replaceExisting: true };
  }
  return null;
}

function parseAnswerFiles(json: string | null | undefined): AnswerFile[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? (arr as AnswerFile[]) : [];
  } catch {
    return [];
  }
}

// Strip any path components + keep a reasonable length; the stored name is candidate-supplied and is
// only ever shown as a label / used in a Content-Disposition, never as a filesystem path.
function sanitizeAnswerFileName(name: string): string {
  const base = (name || 'file').replace(/[/\\]/g, '_').replace(/[\x00-\x1f]/g, '').trim();
  return (base || 'file').slice(0, 200);
}

// Server-authoritative screen-capture cap, enforced against Attempt.screenCaptureCount (see
// decideScreenCapture/commitScreenCapture below) -- not the client's own MAX_CAPTURES in
// useScreenCapture.ts, which is a separate, non-authoritative politeness limit.
const MAX_SCREEN_CAPTURES = 150;

// Server-authoritative floor between AI screen analyses per attempt. The client aims for ~75s;
// this guard is what actually bounds AI spend against a tampered client hammering the endpoint.
const SCREEN_ANALYSIS_MIN_INTERVAL_MS = 60_000;

const SCREEN_ANALYSIS_PROMPT =
  'This is a screenshot of an exam candidate\'s entire shared monitor during a proctored online exam. ' +
  'Check two things. (1) Remote access: is any remote-access or remote-control software UI visible -- ' +
  'AnyDesk, TeamViewer, Chrome Remote Desktop, RustDesk, VNC, Zoom/Teams/Meet screen-sharing or ' +
  'remote-control bars or borders, or any other indication this machine is being viewed or controlled ' +
  'remotely? (2) Background apps: are any messaging or communication apps visible as open windows or ' +
  'active/highlighted taskbar items (WhatsApp, Telegram, Discord, Slack, Teams chat, email), or any ' +
  'additional browser windows showing non-exam content (search results, AI chatbots, documentation)? ' +
  'The exam page itself asks the candidate to share their screen with the exam platform -- the ' +
  'browser\'s own "sharing this screen" bar for the exam tab alone is expected and must NOT be ' +
  'flagged, and merely-pinned (inactive) taskbar icons must NOT be flagged. Only flag what is ' +
  'genuinely visible and running. A browser\'s bookmarks/favorites bar -- the row of saved shortcuts ' +
  'just below the address bar, each showing a small icon and label -- is NOT an open tab: a bookmark ' +
  'for a site or app does not mean it is currently open, and must NOT be flagged. Only flag a tab that ' +
  'is genuinely part of the open tab strip at the very top of the window, alongside the active exam ' +
  'tab. If a tab\'s icon or title is too small or unclear to identify with confidence, describe it ' +
  'generically (e.g. "an unidentified browser tab") in toolName rather than guessing a specific site ' +
  'or app name.';

const SCREEN_ANALYSIS_TOOL = {
  name: 'report_screen_analysis',
  description: 'Report whether remote-access software or background apps are visible in the screenshot.',
  schema: {
    type: 'object' as const,
    properties: {
      remoteAccessVisible: { type: 'boolean', description: 'True only if third-party remote-access/control UI is visible.' },
      backgroundAppVisible: {
        type: 'boolean',
        description: 'True only if a messaging/communication app window or active taskbar item, or a non-exam browser window, is visible.',
      },
      toolName: { type: 'string', description: 'Name of the most significant tool/app detected, or "unknown".' },
      reasoning: { type: 'string', description: 'One sentence: what is visible and where.' },
    },
    required: ['remoteAccessVisible', 'backgroundAppVisible', 'toolName', 'reasoning'],
  },
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

@Injectable()
export class AttemptService {
  private readonly logger = new Logger(AttemptService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly attemptSettlement: AttemptSettlementService,
    private readonly monitoringGateway: MonitoringGateway,
    private readonly pistonClient: PistonClient,
    private readonly pistonRuntimes: PistonRuntimesService,
    private readonly runLimiter: RunLimiter,
    private readonly leaderboardService: LeaderboardService,
    private readonly audit: AuditService,
    private readonly blobStorage: BlobStorageService,
    private readonly aiApiKeyResolver: AiApiKeyResolverService,
    private readonly systemEvents: SystemEventsService,
    private readonly faceEmbedder: FaceEmbedderService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly faceVerification: FaceVerificationService,
    private readonly quota: QuotaService,
    private readonly apiInternalClient: ApiInternalClient,
  ) {}

  // ponytail: in-memory per-attempt floor between AI screen analyses -- single pm2 process, so a
  // Map is enough; move to a DB column or Redis if the runtime ever runs multi-instance.
  private readonly lastScreenAnalysisAt = new Map<string, number>();

  async getCurrent(session: CandidateSession): Promise<AttemptCurrentResponse> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const {
      name: organizationName,
      logoUrl: organizationLogoUrl,
      primaryColor: organizationPrimaryColor,
    } = await this.getOrganizationBranding(organizationId);

    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const privacyNotice = (await tx.consentNotice.findFirst({ where: { organizationId, purpose: 'application' }, orderBy: { version: 'desc' }, select: { text: true } }))?.text ?? null;
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        const sections = await tx.examSection.findMany({
          where: { examId: exam.id },
          orderBy: { orderIndex: 'asc' },
          include: { questions: true },
        });
        return {
          candidateName: invitation.candidate.name,
          exam: {
            title: exam.title,
            instructions: exam.instructions,
            durationMinutes: exam.durationMinutes,
            schedulingEnabled: exam.schedulingEnabled,
            availabilityWindowStart: exam.availabilityWindowStart,
            availabilityWindowEnd: exam.availabilityWindowEnd,
            proctoring: resolveProctoringConfig(exam),
            evidenceRetentionDays: await evidenceRetentionDays(tx, organizationId),
            ...(await this.consentFor(tx, organizationId, exam)),
          },
          schedulingWindowState: this.getSchedulingWindowState(exam),
          sections: sections.map((section) => ({
            title: section.title,
            questionCount: section.selectionMode === 'pool' ? (section.poolSize ?? 0) : section.questions.length,
          })),
          organizationName,
          organizationLogoUrl,
          organizationPrimaryColor,
          privacyNotice,
        };
      }

      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      const sections = await this.loadSections(tx, settled.sectionSnapshotJson, settled.optionOrderJson);
      const answers = await tx.answer.findMany({ where: { attemptId: settled.id } });

      // Answer 2269: the proctor's messages stay unread until the candidate says "Got it" or replies (a GET changes
      // nothing), so a message is never lost between two polls.
      const unreadMessages = await tx.candidateMessage.findMany({ where: { attemptId: settled.id, readAt: null, fromCandidate: false }, orderBy: { sentAt: 'asc' } });
      const feedback = await this.buildFeedback(tx, exam, settled);
      const runner = await this.runnerInfo(tx, organizationId, exam, settled);

      return {
        candidateName: invitation.candidate.name,
        status: settled.status,
        remainingSeconds: this.attemptSettlement.remainingSeconds(exam, settled),
        webcamViolationCount: settled.webcamViolationCount,
        browserActivityViolationCount: settled.browserActivityViolationCount,
        pausedReason: settled.pausedReason as PauseReason | null,
        pauseMessage: settled.status === 'paused' && settled.pausedReason === 'proctor' ? await proctorPauseMessage(tx, settled.id) : null,
        faceRecheckTriesLeft: settled.status === 'paused' && settled.pausedReason === 'face_recheck' ? Math.max(0, FACE_RECHECK_TRIES - (await faceRecheckFailures(tx, settled))) : null,
        faceWarningAt: settled.faceWarningAt ? settled.faceWarningAt.toISOString() : null,
        exam: { title: exam.title, proctoring: resolveProctoringConfig(exam, settled) },
        screenShareRequired: exam.enableAntiCheating && exam.screenCaptureEnabled && !isProctoringBypassActive(settled),
        sections,
        answers: await Promise.all(
          answers.map(async (answer) => ({
            questionId: answer.questionId,
            selectedOptionIds: JSON.parse(answer.selectedOptionIdsJson),
            answerText: answer.answerText,
            codeLanguage: answer.codeLanguage,
            isMarkedForReview: answer.isMarkedForReview,
            // Candidate-facing: never expose the internal blob path, but DO hand back a short-lived
            // signed URL so the candidate can replay/preview their own recording (spoken) or file.
            answerFiles: await Promise.all(
              parseAnswerFiles(answer.answerFilesJson).map(async (f) => ({
                id: f.id,
                fileName: f.fileName,
                contentType: f.contentType,
                size: f.size,
                url: (await this.blobStorage.signIfOurs(f.path)) as string | null,
              })),
            ),
          })),
        ),
        messages: unreadMessages.map((message) => ({ id: message.id, body: message.body, sentAt: message.sentAt })),
        feedback,
        runner,
        organizationName,
        organizationLogoUrl,
        organizationPrimaryColor,
        privacyNotice,
      };
    });
  }

  private async runnerInfo(tx: Prisma.TransactionClient, organizationId: string, exam: { calculator: string; breaksAllowed: number; breakMinutes: number; aiAllowed?: boolean }, attempt: Attempt): Promise<RunnerInfo> {
    const onBreak = attempt.status === 'paused' && attempt.pausedReason === 'break' && attempt.pausedAt;
    return {
      calculator: (['basic', 'scientific'].includes(exam.calculator) ? exam.calculator : 'none') as RunnerInfo['calculator'],
      breaksAllowed: exam.breaksAllowed,
      breaksUsed: attempt.breaksUsed,
      breakMinutes: exam.breakMinutes,
      breakEndsAt: onBreak ? new Date(attempt.pausedAt!.getTime() + exam.breakMinutes * 60_000).toISOString() : null,
      offlineMinutes: await runnerSetting(tx, organizationId, 'asmt.offline_minutes'),
      timeCreditCapMinutes: await runnerSetting(tx, organizationId, 'asmt.time_credit_cap'),
      offlineCreditSeconds: Math.round(attempt.offlineCreditMs / 1000),
      surveyDone: Boolean(await tx.attemptSurvey.findUnique({ where: { attemptId: attempt.id }, select: { id: true } })),
      aiAllowed: Boolean(exam.aiAllowed),
    };
  }

  /**
   * AS-4a (PRC-26): a break. The timer stops for at most the test's break length (exams.break_minutes), as many times as
   * the test allows (exams.breaks_allowed); proctoring pauses with it. Only from a running attempt.
   */
  async startBreak(session: CandidateSession): Promise<{ status: string; breakEndsAt: string; breaksLeft: number }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      if (settled.status !== 'in_progress') throw new BadRequestException(`A break can start only while the test is running (it is "${settled.status}").`);
      if (settled.breaksUsed >= exam.breaksAllowed) throw new BadRequestException(exam.breaksAllowed ? 'You have taken all the breaks this test allows.' : 'This test has no breaks.');
      const now = new Date();
      // Guarded on the attempt still running with the same break count: two presses at once start one break.
      const res = await tx.attempt.updateMany({
        where: { id: settled.id, status: 'in_progress', breaksUsed: settled.breaksUsed },
        data: { status: 'paused', pausedAt: now, pausedReason: 'break', breaksUsed: settled.breaksUsed + 1 },
      });
      if (!res.count) throw new ConflictException('The test changed just now. Try again.');
      return { status: 'paused', breakEndsAt: new Date(now.getTime() + exam.breakMinutes * 60_000).toISOString(), breaksLeft: exam.breaksAllowed - settled.breaksUsed - 1 };
    });
  }

  /** AS-4a: the candidate ends their break; the time given back is at most the break's length. */
  async endBreak(session: CandidateSession): Promise<{ status: string; remainingSeconds: number }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      if (attempt.status !== 'paused' || attempt.pausedReason !== 'break') throw new BadRequestException('You are not on a break.');
      const resumed = await this.attemptSettlement.settleIfExpired(tx, exam, await this.attemptSettlement.endBreak(tx, exam, attempt));
      return { status: resumed.status, remainingSeconds: this.attemptSettlement.remainingSeconds(exam, resumed) };
    });
  }

  /**
   * AS-4a: back after a lost connection. The time lost is given back by the server before any request is handled
   * (LastSeenInterceptor), measured from when the attempt was last seen; this reports it, with the time left, so the
   * runner can say so. Answers the device kept follow through POST /attempt/answer with their device time.
   */
  async reconnected(session: CandidateSession): Promise<{ offlineCreditSeconds: number; timeCreditCapMinutes: number; remainingSeconds: number; status: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      return {
        offlineCreditSeconds: Math.round(settled.offlineCreditMs / 1000),
        timeCreditCapMinutes: await runnerSetting(tx, organizationId, 'asmt.time_credit_cap'),
        remainingSeconds: this.attemptSettlement.remainingSeconds(exam, settled),
        status: settled.status,
      };
    });
  }

  /** AS-4a: the optional after-test survey, once per attempt, only after it ended. Never affects the score. */
  async submitSurvey(session: CandidateSession, dto: SurveyDto): Promise<{ ok: true }> {
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id }, select: { id: true, status: true } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      if (['in_progress', 'paused', 'blocked'].includes(attempt.status)) throw new BadRequestException('The survey opens after you finish the test.');
      if (await tx.attemptSurvey.findUnique({ where: { attemptId: attempt.id }, select: { id: true } })) throw new ConflictException('You have already answered the survey. Thank you.');
      await tx.attemptSurvey.create({ data: { attemptId: attempt.id, rating: dto.rating, clearInstructions: dto.clearInstructions ?? null, comment: dto.comment?.trim() || null } });
      // AS-6 (answer 2019): kept apart from the survey and the person, read only as counts per group.
      if (dto.gender) await tx.attemptSelfDescription.create({ data: { attemptId: attempt.id, gender: dto.gender } });
      return { ok: true as const };
    });
  }

  /**
   * AS-5 (answer 2012): the candidate appeals an integrity verdict other than "cleared", once, before the company's
   * window closes. The result is held while it is open (integrityState); someone who did not give the verdict decides.
   */
  async appeal(session: CandidateSession, text: string, file: { fileName: string; dataUri: string } | null = null): Promise<{ ok: true }> {
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    // Answer 2264: the file is checked before anything is stored, and uploaded outside the transaction.
    const evidence = readEvidence(file);
    const path = evidence ? await this.blobStorage.upload(`appeal-evidence/${organizationId}/${invitation.id}/${randomUUID()}-${evidence.name}`, evidence.buf, evidence.type) : null;
    try {
      return await this.appealIn(organizationId, invitation.id, text, path ? { path, name: evidence!.name, type: evidence!.type } : null);
    } catch (error) {
      if (path) await this.blobStorage.deleteByUrl(path).catch(() => undefined);
      throw error;
    }
  }

  private async appealIn(organizationId: string, invitationId: string, text: string, file: { path: string; name: string; type: string } | null): Promise<{ ok: true }> {
    const invitation = { id: invitationId };
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id }, select: { id: true } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      const state = await integrityState(tx, attempt.id);
      if (text.trim().length < 10) throw new BadRequestException('Tell us in at least 10 characters why we should look again.');
      if (!state.integrity) throw new BadRequestException('There is no decision on your test to appeal.');
      if (state.integrity.appeal) throw new ConflictException('You have already appealed this decision.');
      if (!state.integrity.canAppeal) throw new BadRequestException('The time to appeal this decision has ended.');
      const incident = await tx.integrityIncident.findUniqueOrThrow({ where: { attemptId: attempt.id }, select: { id: true } });
      await tx.integrityAppeal.create({ data: { incidentId: incident.id, attemptId: attempt.id, text: text.trim(), evidencePath: file?.path ?? null, evidenceName: file?.name ?? null, evidenceType: file?.type ?? null } });
      return { ok: true as const };
    });
  }

  async getCodeLanguages(): Promise<{ languages: { language: string; version: string }[] }> {
    const languages = await this.pistonRuntimes.getAvailableLanguages();
    return { languages };
  }

  async start(
    session: CandidateSession,
    dto: StartAttemptDto = {},
    clientIp = '',
    seb?: SebRequestContext,
  ): Promise<{ id: string; status: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);

    // Lockdown gate, before any attempt row exists: the request must carry the ConfigKey hash
    // only SEB running OUR generated config can produce (see packages/shared/src/seb). Checked
    // outside the transaction -- pure hashing, no I/O.
    this.enforceSebLockdown(exam, invitation, seb);

    // Hard quota: block STARTING a new proctored attempt when the org has exhausted its monthly
    // proctoring minutes. Never checked mid-exam -- a candidate already testing is never interrupted.
    // Only a genuinely NEW attempt consumes minutes, so a resume must skip the gate entirely: read
    // existence first (outside the write tx, so the quota check stays read-only and out of any
    // $transaction), and only assert when there is nothing to resume.
    if (exam.enableAntiCheating) {
      const existingAttempt = await this.tenantPrisma.forTenant(
        { organizationId, isSuperAdmin: false },
        (tx) => tx.attempt.findUnique({ where: { invitationId: invitation.id }, select: { id: true } }),
      );
      if (!existingAttempt) {
        await this.quota.assertProctoringMinutes({ organizationId, isSuperAdmin: false });
      }
    }

    // Answer 3193: the agreement is kept with the exact rows the candidate was shown. The notice is found or made in its
    // own short transactions first, so many candidates starting at once share one notice instead of clashing in Start's.
    const tenant = { organizationId, isSuperAdmin: false };
    const consented = dto.consent === true ? await this.tenantPrisma.forTenant(tenant, async (tx) => consentText(await this.consentRowsFor(tx, organizationId, exam))) : null;
    const notice = consented === null ? null : await proctoringNotice((fn) => this.tenantPrisma.forTenant(tenant, fn), organizationId, consented);

    return this.tenantPrisma.forTenant(tenant, async (tx) => {
      const existing = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (existing) {
        return { id: existing.id, status: existing.status };
      }

      await this.enforceIpRestriction(exam, organizationId, invitation.id, clientIp, 'start');

      if (consented === null || notice === null) {
        throw new BadRequestException('You must consent to exam monitoring before starting.');
      }
      // The text changed since the page was shown (say the company changed its AI provider): show the new text first.
      // A monitored test also needs the fingerprint: without it nothing proves which text the candidate saw.
      const proctored = resolveProctoringConfig(exam).enableAntiCheating;
      if ((dto.consentHash === undefined && proctored) || (dto.consentHash !== undefined && dto.consentHash !== consentHash(consented))) {
        throw new ConflictException({ code: 'CONSENT_CHANGED', message: 'What this test records has changed. Read it again and agree to start.' });
      }
      const proctoringConsentId = await recordProctoringConsent(tx, organizationId, invitation.candidateId, notice);
      // AS-3 (answer 2013): this invitation uses an earlier result; taking the test again means withdrawing that first.
      if (invitation.status === 'reused') {
        throw new BadRequestException('You chose to use your earlier result. To take the test again, withdraw that choice first.');
      }

      const windowState = this.getSchedulingWindowState(exam);
      if (windowState === 'not_open') {
        throw new BadRequestException('This exam is not open yet — check back during its scheduled window.');
      }
      if (windowState === 'closed') {
        throw new BadRequestException("This exam's availability window has closed.");
      }

      const sections = await tx.examSection.findMany({
        where: { examId: exam.id },
        orderBy: { orderIndex: 'asc' },
        include: { questions: { orderBy: { orderIndex: 'asc' } }, poolTags: true },
      });

      const sectionSnapshot: SectionSnapshotEntry[] = [];
      for (const section of sections) {
        let questionIds: string[];
        if (section.selectionMode === 'pool') {
          const tagIds = section.poolTags.map((poolTag) => poolTag.tagId);
          const candidates = await tx.question.findMany({
            where: {
              organizationId,
              status: 'active',
              ...(section.poolDifficulty ? { difficulty: section.poolDifficulty } : {}),
              AND: tagIds.map((tagId) => ({ tags: { some: { tagId } } })),
            },
            select: { id: true },
          });
          questionIds = shuffle(candidates)
            .slice(0, section.poolSize ?? 0)
            .map((candidate) => candidate.id);
        } else {
          const fixedIds = section.questions.map((link) => link.questionId);
          questionIds = exam.randomizeOrder ? shuffle(fixedIds) : fixedIds;
        }
        sectionSnapshot.push({
          sectionId: section.id,
          title: section.title,
          targetDurationMinutes: section.targetDurationMinutes,
          weightPercent: section.weightPercent,
          requiredCount: section.requiredCount,
          questionIds,
          cutoffPercent: section.cutoffPercent ?? null,
        });
      }

      const questionIds = sectionSnapshot.flatMap((section) => section.questionIds);

      let optionOrderJson: string | null = null;
      if (exam.randomizeOrder) {
        const questions = await tx.question.findMany({ where: { id: { in: questionIds } }, include: { options: true } });
        const optionOrder: Record<string, string[]> = {};
        for (const question of questions) {
          optionOrder[question.id] = shuffle(question.options.map((option) => option.id));
        }
        optionOrderJson = JSON.stringify(optionOrder);
      }

      const attempt = await tx.attempt.create({
        data: {
          invitationId: invitation.id,
          candidateId: invitation.candidateId,
          examId: exam.id,
          questionOrderJson: JSON.stringify(questionIds),
          sectionSnapshotJson: JSON.stringify(sectionSnapshot),
          optionOrderJson,
          deviceFingerprint: dto.deviceFingerprint,
          consentAt: new Date(),
          proctoringConsentId,
        },
      });
      this.monitoringGateway.emitAttemptStatus(exam.id, {
        attemptId: attempt.id,
        candidateId: invitation.candidateId,
        status: attempt.status,
      });
      return { id: attempt.id, status: attempt.status };
    });
  }

  async answer(
    session: CandidateSession,
    dto: AnswerDto,
  ): Promise<{ questionId: string; selectedOptionIds: string[]; answerText: string | null; isMarkedForReview: boolean; stale?: boolean }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);

    const { response, isAutoGradable } = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      if (settled.status !== 'in_progress') {
        throw new BadRequestException(`Cannot answer — attempt status is "${settled.status}"`);
      }

      const questionIds: string[] = JSON.parse(settled.questionOrderJson);
      if (!questionIds.includes(dto.questionId)) {
        throw new BadRequestException(`Question ${dto.questionId} is not part of this attempt`);
      }
      const question = await tx.question.findFirstOrThrow({ where: { id: dto.questionId }, include: { options: true } });
      const isMarkedForReview = dto.markedForReview ?? false;
      // AS-4a: answers kept on the device while offline arrive later with the time the device saved them; an older copy
      // never overwrites a newer one. A device time in the future counts as now. Answer 2122: the version answered.
      const savedAt = dto.clientSavedAt ? new Date(Math.min(new Date(dto.clientSavedAt).getTime(), Date.now())) : new Date();
      const existing = await tx.answer.findUnique({ where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } } });
      if (dto.clientSavedAt && existing?.clientSavedAt && existing.clientSavedAt > savedAt) {
        return {
          response: { questionId: dto.questionId, selectedOptionIds: JSON.parse(existing.selectedOptionIdsJson) as string[], answerText: existing.answerText, isMarkedForReview: existing.isMarkedForReview, stale: true },
          isAutoGradable: false,
        };
      }
      const stamp = { questionVersion: question.version, clientSavedAt: savedAt };

      if (question.type === 'code') {
        if (dto.codeLanguage) {
          this.validateChosenLanguage(question, dto.codeLanguage);
        }
        const telemetryPatch = dto.telemetry ? { telemetryJson: JSON.stringify(dto.telemetry) } : {};
        await tx.answer.upsert({
          where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } },
          create: {
            attemptId: settled.id,
            questionId: dto.questionId,
            ...stamp,
            selectedOptionIdsJson: JSON.stringify([]),
            answerText: dto.answerText ?? null,
            codeLanguage: dto.codeLanguage ?? null,
            isMarkedForReview,
            ...telemetryPatch,
          },
          update: {
            answerText: dto.answerText ?? null,
            codeLanguage: dto.codeLanguage ?? null,
            isMarkedForReview,
            answeredAt: new Date(),
            ...stamp,
            ...telemetryPatch,
          },
        });
        return {
          response: { questionId: dto.questionId, selectedOptionIds: [], answerText: dto.answerText ?? null, isMarkedForReview },
          isAutoGradable: false,
        };
      }

      if (question.type === 'essay') {
        // Free prose, manually graded. Stored in answerText like code, minus the language/telemetry
        // machinery. No options, so no selection validation. Never auto-gradable.
        await tx.answer.upsert({
          where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } },
          create: {
            attemptId: settled.id,
            questionId: dto.questionId,
            ...stamp,
            selectedOptionIdsJson: JSON.stringify([]),
            answerText: dto.answerText ?? null,
            isMarkedForReview,
          },
          update: {
            answerText: dto.answerText ?? null,
            isMarkedForReview,
            answeredAt: new Date(),
            ...stamp,
          },
        });
        return {
          response: { questionId: dto.questionId, selectedOptionIds: [], answerText: dto.answerText ?? null, isMarkedForReview },
          isAutoGradable: false,
        };
      }

      if (answerFilePolicyFor(question.type)) {
        // file_upload / spoken: the uploaded file(s) or recording go through the dedicated
        // answer-file endpoint (uploads must run outside a tx). Here we only persist a
        // markedForReview toggle, never touching answerFilesJson. Manually graded; never auto-gradable.
        await tx.answer.upsert({
          where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } },
          create: { attemptId: settled.id, questionId: dto.questionId, selectedOptionIdsJson: JSON.stringify([]), isMarkedForReview, ...stamp },
          update: { isMarkedForReview, answeredAt: new Date(), ...stamp },
        });
        return {
          response: { questionId: dto.questionId, selectedOptionIds: [], answerText: null, isMarkedForReview },
          isAutoGradable: false,
        };
      }

      // An empty selection means "no answer yet, possibly just toggling markedForReview" — skip option validation.
      if (dto.selectedOptionIds.length > 0) {
        this.validateSelection(question, dto.selectedOptionIds);
      }

      await tx.answer.upsert({
        where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } },
        create: {
          attemptId: settled.id,
          questionId: dto.questionId,
          selectedOptionIdsJson: JSON.stringify(dto.selectedOptionIds),
          isMarkedForReview,
          ...stamp,
        },
        update: {
          selectedOptionIdsJson: JSON.stringify(dto.selectedOptionIds),
          isMarkedForReview,
          answeredAt: new Date(),
          ...stamp,
        },
      });

      return {
        response: { questionId: dto.questionId, selectedOptionIds: dto.selectedOptionIds, answerText: null, isMarkedForReview },
        isAutoGradable: AUTO_GRADABLE_QUESTION_TYPES.includes(question.type),
      };
    });

    // computeRecruiterView opens its own tenantPrisma.forTenant(...) transaction — this must only
    // fire after the outer transaction above has fully resolved (committed), not from inside its
    // callback, or it risks a nested transaction reading stale/uncommitted data. Fire-and-forget so
    // it never delays the response to the candidate.
    if (isAutoGradable) {
      void this.broadcastLeaderboard(organizationId, exam.id).catch((error) =>
        this.logger.error('Failed to broadcast leaderboard update', error as Error),
      );
    }

    return response;
  }

  // Candidate uploads one file (file_upload) or recording (spoken). Validates the per-type global
  // policy (content type + size + count), then follows the same decide/upload/commit split the
  // proctoring uploads use: the blob upload runs with NO Prisma transaction open (it's the slow
  // part), bracketed by two short txs. For spoken (replaceExisting), a new recording replaces the
  // previous one — the old blob is deleted best-effort after commit.
  async uploadAnswerFile(
    session: CandidateSession,
    dto: { questionId: string; fileName: string; dataUri: string },
  ): Promise<{ files: { id: string; fileName: string; contentType: string; size: number }[] }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const context = { organizationId, isSuperAdmin: false };

    const parsed = extractBase64FromDataUri(dto.dataUri);
    if (!parsed) throw new BadRequestException('Invalid file data');
    // MediaRecorder hands back e.g. "audio/webm;codecs=opus" — match + store the base type only.
    const contentType = parsed.contentType.split(';')[0].trim();
    const buffer = Buffer.from(parsed.base64, 'base64');
    if (buffer.length === 0) throw new BadRequestException('The file is empty');

    // Phase 1 (short tx): validate the attempt is live and the question + policy accept this upload.
    // All checks are in-memory (no blob), so the policy/type/size validation lives here where the
    // question type is known.
    const { attemptId, replaceExisting, questionVersion } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      if (settled.status !== 'in_progress') throw new BadRequestException(`Cannot upload — attempt status is "${settled.status}"`);
      const questionIds: string[] = JSON.parse(settled.questionOrderJson);
      if (!questionIds.includes(dto.questionId)) throw new BadRequestException(`Question ${dto.questionId} is not part of this attempt`);
      const question = await tx.question.findFirstOrThrow({ where: { id: dto.questionId } });
      const policy = answerFilePolicyFor(question.type);
      if (!policy) throw new BadRequestException('This question does not accept file uploads');
      const isSpoken = question.type === 'spoken';
      if (!policy.allowed.has(contentType)) {
        throw new BadRequestException(isSpoken ? 'That audio format is not supported' : 'That file type is not allowed');
      }
      if (buffer.length > policy.maxBytes) {
        throw new BadRequestException(`The ${isSpoken ? 'recording' : 'file'} exceeds the ${Math.round(policy.maxBytes / (1024 * 1024))} MB limit`);
      }
      const existing = await tx.answer.findUnique({ where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } } });
      if (!policy.replaceExisting && parseAnswerFiles(existing?.answerFilesJson).length >= policy.maxCount) {
        throw new BadRequestException(`You can upload at most ${policy.maxCount} files for this question`);
      }
      return { attemptId: settled.id, replaceExisting: policy.replaceExisting, questionVersion: question.version };
    });

    // Phase 2 (no tx): the slow upload.
    const fileName = sanitizeAnswerFileName(dto.fileName);
    const fileId = randomUUID();
    const path = await this.blobStorage.upload(`answer-files/${organizationId}/${attemptId}/${dto.questionId}/${fileId}-${fileName}`, buffer, contentType);

    // Phase 3 (short tx): append (file_upload) or replace (spoken single take) the file list.
    const { files, replacedPaths } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const existing = await tx.answer.findUnique({ where: { attemptId_questionId: { attemptId, questionId: dto.questionId } } });
      const current = parseAnswerFiles(existing?.answerFilesJson);
      const replacedPaths = replaceExisting ? current.map((f) => f.path) : [];
      const list = replaceExisting ? [] : current;
      list.push({ id: fileId, path, fileName, contentType, size: buffer.length });
      const answerFilesJson = JSON.stringify(list);
      await tx.answer.upsert({
        where: { attemptId_questionId: { attemptId, questionId: dto.questionId } },
        // Answer 2122: the question version this file answers, as the other answer saves record it.
        create: { attemptId, questionId: dto.questionId, selectedOptionIdsJson: '[]', answerFilesJson, questionVersion },
        update: { answerFilesJson, answeredAt: new Date(), questionVersion },
      });
      return { files: list, replacedPaths };
    });
    // Best-effort: drop the blob(s) a single-take re-record replaced; never fail the request over it.
    for (const p of replacedPaths) void this.blobStorage.deleteByUrl(p).catch(() => undefined);
    return { files: files.map((f) => ({ id: f.id, fileName: f.fileName, contentType: f.contentType, size: f.size })) };
  }

  // Candidate removes a previously uploaded file (before submit) by its id.
  async removeAnswerFile(session: CandidateSession, dto: { questionId: string; fileId: string }): Promise<{ files: { id: string; fileName: string; contentType: string; size: number }[] }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const context = { organizationId, isSuperAdmin: false };
    const { files, removed } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      if (settled.status !== 'in_progress') throw new BadRequestException(`Cannot change files — attempt status is "${settled.status}"`);
      const existing = await tx.answer.findUnique({ where: { attemptId_questionId: { attemptId: settled.id, questionId: dto.questionId } } });
      const list = parseAnswerFiles(existing?.answerFilesJson);
      const removed = list.find((f) => f.id === dto.fileId) ?? null;
      const next = list.filter((f) => f.id !== dto.fileId);
      if (existing) {
        await tx.answer.update({ where: { id: existing.id }, data: { answerFilesJson: JSON.stringify(next), answeredAt: new Date() } });
      }
      return { files: next, removed };
    });
    // Best-effort blob cleanup so a removed file doesn't linger; never fail the request over it.
    if (removed) void this.blobStorage.deleteByUrl(removed.path).catch(() => undefined);
    return { files: files.map((f) => ({ id: f.id, fileName: f.fileName, contentType: f.contentType, size: f.size })) };
  }

  async runCode(session: CandidateSession, dto: RunCodeDto): Promise<PistonExecuteResult & { runsRemaining: number }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);

    const { question } = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      if (settled.status !== 'in_progress') {
        throw new BadRequestException(`Cannot run code — attempt status is "${settled.status}"`);
      }

      const questionIds: string[] = JSON.parse(settled.questionOrderJson);
      if (!questionIds.includes(dto.questionId)) {
        throw new BadRequestException(`Question ${dto.questionId} is not part of this attempt`);
      }
      const question = await tx.question.findFirstOrThrow({ where: { id: dto.questionId } });
      if (question.type !== 'code') {
        throw new BadRequestException(`Question ${dto.questionId} is not a code question`);
      }
      return { question };
    });

    const { allowed, remaining } = await this.runLimiter.checkAndIncrement(invitation.id, dto.questionId);
    if (!allowed) {
      throw new HttpException('You have used all 30 runs for this question', HttpStatus.TOO_MANY_REQUESTS);
    }

    this.validateChosenLanguage(question, dto.codeLanguage);
    const languageEntry = await this.pistonRuntimes.resolveLanguage(dto.codeLanguage);
    if (!languageEntry) {
      throw new BadRequestException(`Unsupported code language: ${dto.codeLanguage}`);
    }

    try {
      const result = await this.pistonClient.execute({
        language: languageEntry.language,
        version: languageEntry.version,
        code: dto.code,
        stdin: question.allowStdin ? dto.stdin : undefined,
      });
      return { ...result, runsRemaining: remaining };
    } catch (error) {
      // Logged before translating to the generic candidate-facing message below — otherwise a
      // real misconfiguration (e.g. Piston's own run_timeout cap set lower than RUN_TIMEOUT_MS
      // in piston-client.ts) is indistinguishable from an actually-down sandbox in server logs.
      this.logger.error(`Piston execute failed for question ${dto.questionId}`, error as Error);
      // `message` (not just `error`) is deliberate: apps/web's candidateApiFetch surfaces a
      // failed response's body.message as the thrown Error's .message, and Task 6's frontend
      // displays that message directly rather than a hardcoded string — so this exact text is
      // what the candidate sees. Keeping `error: 'sandbox_unavailable'` too for any future
      // machine-readable handling.
      throw new HttpException(
        { error: 'sandbox_unavailable', message: "Couldn't run your code right now, try again." },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  private validateChosenLanguage(question: { languageMode: string; allowedLanguages: string | null }, chosen: string): void {
    if (question.languageMode === 'fixed') {
      const allowed: string[] = question.allowedLanguages ? JSON.parse(question.allowedLanguages) : [];
      if (!allowed.includes(chosen)) {
        throw new BadRequestException(`${chosen} is not an allowed language for this question`);
      }
    }
  }

  async reportProctoringEvent(
    session: CandidateSession,
    dto: ReportProctoringEventDto,
  ): Promise<{ id: string; eventType: string; severity: string; strike: number; status: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const context = { organizationId, isSuperAdmin: false };

    // Phase 1: read-only decision, inside a transaction (RLS needs the session context set --
    // see TenantPrismaService.forTenant). No network I/O happens in here. If there's no screen
    // capture to upload -- capture off, no screenshot supplied, or already at the 150 cap -- this
    // phase does the entire write itself and returns a final result; see ADO #6810 for why an
    // upload must never be attempted inside this transaction.
    const phase1 = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }

      // The client is told which signals to skip, but the server cannot trust it:
      // a stale bundle or a tampered client would otherwise still land strikes for
      // a signal the recruiter turned off. Ignore rather than reject.
      const proctoring = resolveProctoringConfig(exam, attempt);
      if (!isSignalEnabled(proctoring, dto.eventType)) {
        return {
          pending: false as const,
          result: {
            id: '',
            eventType: dto.eventType,
            severity: 'low',
            strike: attempt.browserActivityViolationCount,
            status: attempt.status,
          },
        };
      }

      // Screenshots are server-authoritative, same as the signal guard above: a disabled
      // capture is ignored, not rejected, so a stale/tampered client can't force an upload
      // the recruiter turned off. `metadata` is the client's own data, sanitized here (strips
      // any client-forged `screenshot`/`screenshotCapReached` key -- those are only ever meant
      // to be set below, by us -- and drops it entirely if it can't be proven safe to
      // serialize; see sanitizeMetadataOrDrop). This pass is what protects the non-strike
      // branch below, which uses `metadata` directly with no further sanitization. The
      // strike-worthy branch's call into registerBrowserActivityViolation sanitizes its
      // `metadata` argument again internally -- that's not this pass being skipped, it's
      // registerBrowserActivityViolation's own guarantee for its *other* caller
      // (screenShareState's stop path), which never pre-sanitizes. The second pass here is
      // simply redundant, not wrong: sanitizeMetadataOrDrop is idempotent, so running
      // already-clean metadata through it twice changes nothing. `serverMetadata` carries our
      // own screenshot/cap-reached keys and is composed in *after* sanitization, never through
      // it -- the sanitizer's key filter matches "screenshot" as a substring, so running our
      // own keys through it would strip them right back out (that regression, and the fix, are
      // in scc-task-5-report.md fix round 6).
      const metadata = sanitizeMetadataOrDrop(dto.metadata, this.logger, attempt.id, dto.eventType);
      const screenDecision = this.decideScreenCapture(attempt, dto.screenshot, proctoring.screenCaptureEnabled);

      if (!screenDecision.shouldUpload) {
        const serverMetadata = screenDecision.capReached ? { screenshotCapReached: true } : undefined;
        const result = await this.writeProctoringEvent(tx, exam, invitation, attempt, dto.eventType, metadata, serverMetadata);
        return { pending: false as const, result };
      }

      // A real upload is needed -- nothing has been written yet, so this transaction can just
      // commit here. The upload happens with no transaction open; a second, short transaction
      // (phase 3 below) writes the result.
      return { pending: true as const, attempt, metadata };
    });

    if (!phase1.pending) {
      return phase1.result;
    }

    // Phase 2: the slow part, outside any transaction.
    const { attempt, metadata } = phase1;
    const screenshotUrl = await this.uploadScreenCapture(attempt.id, dto.screenshot as string);

    // Phase 3: write the result -- fast, DB-only, no I/O wait.
    return this.tenantPrisma.forTenant(context, async (tx) => {
      // Same re-read as webcamViolation's phase 3 below, and for the same reason: this matters
      // when dto.eventType is strike-worthy, since registerBrowserActivityViolation's
      // wasAlreadyPaused guard needs the attempt's *current* status/pausedReason, not phase 1's
      // pre-upload snapshot.
      const current = (await tx.attempt.findUnique({ where: { id: attempt.id } })) ?? attempt;
      const serverMetadata = await this.commitScreenCapture(tx, attempt.id, { capReached: false }, screenshotUrl);
      return this.writeProctoringEvent(tx, exam, invitation, current, dto.eventType, metadata, serverMetadata);
    });
  }

  // Shared by both branches of reportProctoringEvent (single-transaction fast path and the
  // upload-then-commit slow path) -- the strike-worthy/non-strike-worthy split and the event
  // write itself don't care which path got them here.
  private async writeProctoringEvent(
    tx: Prisma.TransactionClient,
    exam: SettlementExam & { title: string },
    invitation: { candidateId: string; candidate?: { name: string; email: string } | null },
    attempt: Attempt,
    eventType: string,
    metadata: Record<string, unknown> | undefined,
    serverMetadata: Record<string, unknown> | undefined,
  ): Promise<{ id: string; eventType: string; severity: string; strike: number; status: string }> {
    if (isStrikeWorthy(eventType)) {
      const { attempt: updated, strike, event } = await this.attemptSettlement.registerBrowserActivityViolation(
        tx,
        exam,
        attempt,
        eventType,
        metadata,
        serverMetadata,
      );
      this.monitoringGateway.emitProctoringFlag(exam.id, {
        attemptId: attempt.id,
        candidateId: invitation.candidateId,
        eventType: event.eventType,
        severity: event.severity,
        occurredAt: new Date(),
      });
      this.dispatchIntegrityFlagged(exam, invitation, event.eventType);
      return { id: event.id, eventType: event.eventType, severity: event.severity, strike, status: updated.status };
    }

    const combinedMetadata = metadata || serverMetadata ? { ...metadata, ...serverMetadata } : undefined;
    const event = await tx.proctoringEvent.create({
      data: {
        attemptId: attempt.id,
        eventType,
        severity: getProctoringEventSeverity(eventType),
        metadataJson: combinedMetadata ? JSON.stringify(combinedMetadata) : null,
      },
    });
    this.monitoringGateway.emitProctoringFlag(exam.id, {
      attemptId: attempt.id,
      candidateId: invitation.candidateId,
      eventType: event.eventType,
      severity: event.severity,
      occurredAt: event.occurredAt,
    });
    this.dispatchIntegrityFlagged(exam, invitation, event.eventType);
    return {
      id: event.id,
      eventType: event.eventType,
      severity: event.severity,
      strike: attempt.browserActivityViolationCount,
      status: attempt.status,
    };
  }

  // Fired once per NEW proctoring-event row (mirrors emitProctoringFlag's own placement right
  // above each call site -- never per video frame or poll). Not awaited and never allowed to
  // break the candidate's proctoring flow, same contract as attempt-settlement.service.ts's
  // 'attempt.settled' dispatch; dispatchWebhook itself already swallows its own errors, this
  // try/catch is defensive symmetry with that call, not load-bearing.
  private dispatchIntegrityFlagged(
    exam: { organizationId: string; title: string },
    invitation: { candidateId: string; candidate?: { name: string; email: string } | null },
    reason: string,
  ): void {
    void (async () => {
      try {
        await this.apiInternalClient.dispatchWebhook(exam.organizationId, 'integrity.flagged', {
          subject: invitation.candidate?.name || invitation.candidate?.email || invitation.candidateId,
          examTitle: exam.title,
          reason,
          linkPath: '/live',
        });
      } catch (error) {
        this.logger.error('Webhook dispatch failed to start', error as Error);
      }
    })();
  }

  async webcamViolation(session: CandidateSession, dto: WebcamViolationDto): Promise<{ strike: number; status: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const context = { organizationId, isSuperAdmin: false };

    // Phase 1: read-only decision (see reportProctoringEvent above for the same shape and why).
    // Unlike the screen capture, the webcam snapshot itself has no "skip" case once webcam
    // proctoring is enabled -- it always uploads -- so any non-skipped webcam violation needs
    // the full three-phase split.
    const phase1 = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }
      if (attempt.status !== 'in_progress') {
        throw new BadRequestException(`Cannot report a webcam violation — attempt status is "${attempt.status}"`);
      }
      // The client is told whether webcam proctoring is on, but the server cannot trust
      // it: a stale bundle or a tampered client on a webcam-disabled exam must not be
      // able to record events, strikes, or a pause/block. Ignore rather than reject, for
      // the same reason as the disabled-signal guard above.
      const proctoring = resolveProctoringConfig(exam, attempt);
      // Answer 2202: a head turn is a gaze signal; the "no gaze" profile (or the test) does not watch it.
      if (!proctoring.webcamEnabled || (dto.reason === 'head_turned' && !isSignalEnabled(proctoring, 'webcam_head_turned'))) {
        return { skip: true as const, strike: attempt.webcamViolationCount, status: attempt.status };
      }
      const screenDecision = this.decideScreenCapture(attempt, dto.screenshot, proctoring.screenCaptureEnabled);
      return { skip: false as const, attempt, screenDecision };
    });

    if (phase1.skip) {
      return { strike: phase1.strike, status: phase1.status };
    }
    const { attempt, screenDecision } = phase1;

    // Phase 2: the slow part -- outside any transaction, and run concurrently rather than
    // sequentially (this alone used to halve the worst case, back when both still ran inside the
    // transaction; see ADO #6810). Neither upload holds a pooled DB connection anymore.
    const [snapshotUrl, screenCaptureUrl] = await Promise.all([
      this.uploadWebcamSnapshot(attempt.id, dto.snapshot),
      screenDecision.shouldUpload ? this.uploadScreenCapture(attempt.id, dto.screenshot as string) : Promise.resolve(undefined),
    ]);

    // Phase 3: write the result -- fast, DB-only, no I/O wait.
    return this.tenantPrisma.forTenant(context, async (tx) => {
      // Re-read the attempt fresh rather than reusing phase 1's snapshot: that read is now up to
      // the upload's duration stale (see ADO #6810 fix round 1), long enough for a different
      // pause owner (screen_share, browser_activity) -- or a terminal state (blocked, submitted,
      // expired) -- to have committed in the meantime. registerWebcamViolation's isLive/
      // keepExistingPause guard needs the current status/pausedReason, not the one read before
      // the upload started.
      const current = (await tx.attempt.findUnique({ where: { id: attempt.id } })) ?? attempt;
      const screenMetadata = await this.commitScreenCapture(tx, attempt.id, screenDecision, screenCaptureUrl);
      const { attempt: updated, strike } = await this.attemptSettlement.registerWebcamViolation(
        tx,
        exam,
        current,
        dto.reason,
        snapshotUrl,
        screenMetadata,
      );
      return { strike, status: updated.status };
    });
  }

  // Runs with no open transaction -- see SCREENSHOT_UPLOAD_TIMEOUT_MS and ADO #6810 for why the
  // webcam snapshot upload must never run inside forTenant's interactive transaction. A failed or
  // slow upload logs and resolves to '' rather than throwing: the violation record is what
  // matters, losing the image is acceptable (registerWebcamViolation stores whatever string it's
  // given, including an empty one).
  // `decoded`, when given, is bytes already extracted by the caller (webcamSnapshot, to avoid
  // decoding the same data URI a second time for its face-mismatch check -- see finding 7) --
  // uploads them directly via the raw-buffer path instead of re-decoding through uploadDataUri.
  // webcamViolation has no such buffer lying around, so it omits `decoded` and keeps going
  // through uploadDataUri exactly as before.
  private async uploadWebcamSnapshot(
    attemptId: string,
    snapshot: string,
    decoded?: { contentType: string; buffer: Buffer },
  ): Promise<string> {
    try {
      const blobPath = `webcam-snapshots/${attemptId}-${Date.now()}.jpg`;
      const upload = decoded
        ? this.blobStorage.upload(blobPath, decoded.buffer, decoded.contentType)
        : this.blobStorage.uploadDataUri(blobPath, snapshot);
      return await withTimeout(upload, SCREENSHOT_UPLOAD_TIMEOUT_MS);
    } catch (error) {
      this.logger.error('Failed to upload webcam snapshot', error as Error);
      return '';
    }
  }

  // Shared by reportProctoringEvent and webcamViolation. Split into three steps (decide / upload
  // / commit, below) so the upload -- the slow part -- runs with no Prisma transaction open. See
  // ADO #6810: the old shape ran this upload (and, for webcamViolation, the webcam snapshot
  // upload too) inside the same interactive transaction as the DB writes, which routinely blew
  // Prisma's 5s timeout on its own, with no contention required, and lost the violation outright
  // when it did.
  //
  // The cap is read from Attempt.screenCaptureCount, a real counter column -- not a scan over
  // stored metadataJson. The old design counted prior events with a `LIKE '%"screenshot":%'`
  // query, which five review rounds each found a new way to fool (a nested key, a quote-smuggled
  // key, a fullwidth key, fullwidth punctuation inside an ordinary value -- see
  // sanitize-metadata.ts's history). A JS filter can never fully mirror what a SQL collation
  // folds, and a collation change to `_AI` would have reopened it silently. A counter has no text
  // to fool: it only moves when commitScreenCapture below increments it, and only after a real
  // upload lands (never on a skipped or failed one).
  //
  // decideScreenCapture's read and commitScreenCapture's increment are no longer in the same
  // transaction -- they're now separated by the upload, which runs entirely outside either one.
  // That does not widen the cap's existing race window: the read was already a plain, non-locking
  // read of Attempt.screenCaptureCount reused as a stale JS value across the (already slow)
  // upload and the later increment, so the gap between "decide" and "commit" is the same upload
  // duration either way -- only its location moved, from inside one transaction to between two.
  // Concurrent requests arriving before either commits can still each see a count under the cap
  // and each upload; the overshoot is bounded by the number of requests in flight at that instant
  // and one-shot (the atomic `{ increment: 1 }` can't lose an update, so the counter is exactly
  // correct once everything commits). Accepted as-is, same as before this split: the only
  // exploitable direction is *extra* screenshots, not the evidence blackout this feature exists
  // to prevent. If strict enforcement is ever wanted, replace commitScreenCapture's read+update
  // pair with
  // `tx.attempt.updateMany({ where: { id, screenCaptureCount: { lt: MAX_SCREEN_CAPTURES } }, data: { screenCaptureCount: { increment: 1 } } })`
  // and check its affected count.

  // No I/O -- server-authoritative decision taken from the same in-transaction attempt read the
  // caller already has. Gates whether uploadScreenCapture below should even be attempted.
  private decideScreenCapture(
    attempt: { screenCaptureCount: number },
    screenshot: string | undefined,
    screenCaptureEnabled: boolean,
  ): { shouldUpload: boolean; capReached: boolean } {
    if (!screenshot || !screenCaptureEnabled) {
      return { shouldUpload: false, capReached: false };
    }
    if (attempt.screenCaptureCount >= MAX_SCREEN_CAPTURES) {
      return { shouldUpload: false, capReached: true };
    }
    return { shouldUpload: true, capReached: false };
  }

  // Runs with no open transaction. A failed or slow upload logs and resolves to undefined rather
  // than throwing or blocking -- the violation record is what matters, losing the image isn't
  // fatal.
  private async uploadScreenCapture(attemptId: string, screenshot: string): Promise<string | undefined> {
    try {
      return await withTimeout(
        this.blobStorage.uploadDataUri(`screen-captures/${attemptId}-${Date.now()}.jpg`, screenshot),
        SCREENSHOT_UPLOAD_TIMEOUT_MS,
      );
    } catch (error) {
      this.logger.error('Failed to upload screen capture', error as Error);
      return undefined;
    }
  }

  // Called inside the write transaction, after the upload (if any) has already finished outside
  // it. Only increments Attempt.screenCaptureCount when a real upload actually landed -- never on
  // a skipped, disabled, capped, or failed upload -- so the counter only ever reflects images
  // actually stored.
  private async commitScreenCapture(
    tx: Prisma.TransactionClient,
    attemptId: string,
    decision: { capReached: boolean },
    screenshotUrl: string | undefined,
  ): Promise<Record<string, unknown> | undefined> {
    if (decision.capReached) {
      return { screenshotCapReached: true };
    }
    if (!screenshotUrl) {
      return undefined;
    }
    try {
      // Kept in its own try/catch so a DB failure here isn't misreported as an upload failure --
      // the upload already succeeded, so the event still gets its screenshot url either way;
      // only the counter risks drifting low if this throws.
      await tx.attempt.update({ where: { id: attemptId }, data: { screenCaptureCount: { increment: 1 } } });
    } catch (error) {
      this.logger.error('Failed to increment screenCaptureCount after a successful screen-capture upload', error as Error);
    }
    return { screenshot: screenshotUrl };
  }

  // Candidate-browser failure reporting: the exam page posts its own errors (failed saves,
  // JS crashes, webcam loss) here so exam-day failures are diagnosable from the admin
  // console instead of dying silently on the candidate's machine. Best-effort by contract
  // (SystemEventsService.record never throws), and the response carries nothing.
  async reportClientError(session: CandidateSession, dto: ClientErrorDto): Promise<void> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const attempt = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, (tx) =>
      tx.attempt.findUnique({ where: { invitationId: invitation.id }, select: { id: true } }),
    );
    await this.systemEvents.record({
      organizationId,
      service: 'candidate-browser',
      severity: dto.severity ?? 'error',
      message: `${dto.kind}: ${dto.message}`,
      context: {
        kind: dto.kind,
        attemptId: attempt?.id ?? null,
        candidateId: invitation.candidateId,
        examId: exam.id,
        invitationId: invitation.id,
        ...(dto.detail ? { detail: dto.detail } : {}),
      },
    });
  }

  // The candidate's personal .seb file: SEB opens straight into their own start link, and the
  // embedded settings yield the ConfigKey that enforceSebLockdown verifies on start. Available
  // from the welcome page (behind candidate auth) only when the exam actually requires it.
  async getSebConfig(session: CandidateSession): Promise<{ plistXml: string }> {
    const { exam, invitation } = await this.resolveContext(session.invitationId);
    if (!exam.enableAntiCheating || !exam.lockdownRequired) {
      throw new BadRequestException('This exam does not require Safe Exam Browser');
    }
    return { plistXml: buildSebConfig({ startUrl: this.sebStartUrl(invitation) }).plistXml };
  }

  /** Answer 3201: the stored link token is a hash, so the SEB start link carries its own signed token. */
  private sebStartUrl(invitation: { id: string; resendCount: number }): string {
    return `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/start?token=${sebStartToken(invitation)}`;
  }

  private enforceSebLockdown(
    exam: { enableAntiCheating: boolean; lockdownRequired: boolean },
    invitation: { id: string; resendCount: number },
    seb?: SebRequestContext,
  ): void {
    if (!exam.enableAntiCheating || !exam.lockdownRequired) {
      return;
    }
    const expected = seb
      ? requestConfigKeyHash(seb.requestUrl, buildSebConfig({ startUrl: this.sebStartUrl(invitation) }).configKey)
      : undefined;
    if (!seb?.configKeyHash || seb.configKeyHash.toLowerCase() !== expected) {
      // Not secret material: the hash derives from a config the candidate already holds.
      // Deliberately verbose -- the ConfigKey algorithm has never been validated against a
      // real SEB client (ADO #6858), and this is the only way to see WHY a real SEB request
      // failed: header absent entirely vs. hash mismatch (algorithm or URL reconstruction).
      this.logger.warn(
        `SEB lockdown rejected start: headerPresent=${Boolean(seb?.configKeyHash)} received=${seb?.configKeyHash ?? 'none'} expected=${expected ?? 'n/a'} requestUrl=${seb?.requestUrl ?? 'n/a'}`,
      );
      throw new ForbiddenException(
        'This exam must be started inside Safe Exam Browser. Download the exam configuration from the welcome page and open it in SEB.',
      );
    }
  }

  // Periodic AI check of the candidate's shared monitor for remote-access tool UI (AnyDesk,
  // TeamViewer, Zoom remote control, ...). A browser cannot see other processes, so this vision
  // pass over the already-mandatory full-monitor share is the only browser-side signal we have
  // for a helper remotely viewing/controlling the machine. Flags are evidence for recruiter
  // review -- high severity, never a strike/auto-block, because a vision-model false positive
  // must not end a live attempt.
  async analyzeScreenCapture(session: CandidateSession, dto: ScreenAnalysisDto): Promise<{ status: 'flagged' | 'clear' | 'skipped' }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const context = { organizationId, isSuperAdmin: false };

    // Phase 1: cheap in-tx read, server-authoritative gates only. No network I/O in here.
    const phase1 = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }
      const proctoring = resolveProctoringConfig(exam, attempt);
      if (!proctoring.screenCaptureEnabled || attempt.status !== 'in_progress') {
        return null;
      }
      // Answer 3193: no screenshot goes to the AI model without the candidate's recorded agreement.
      if (!(await proctoringConsentHeld(tx, attempt))) return null;
      return attempt;
    });
    if (!phase1) {
      return { status: 'skipped' };
    }

    const now = Date.now();
    if (now - (this.lastScreenAnalysisAt.get(phase1.id) ?? 0) < SCREEN_ANALYSIS_MIN_INTERVAL_MS) {
      return { status: 'skipped' };
    }
    this.lastScreenAnalysisAt.set(phase1.id, now);

    // The AI call runs with no transaction open, same rule as every upload in this file. An org
    // without AI configured (resolve throws) or a failed/slow model call just skips -- periodic
    // analysis is best-effort, the violation-triggered capture pipeline is unaffected.
    let flagged: { eventType: 'remote_access_suspected' | 'background_app_detected'; toolName: string; reasoning: string } | null = null;
    try {
      await this.quota.assertAiCredits(context);
      const aiProvider = await this.aiApiKeyResolver.resolve(organizationId);
      const verdict = await aiProvider.generateStructured({
        modelTier: 'fast',
        maxTokens: 300,
        prompt: SCREEN_ANALYSIS_PROMPT,
        images: [dto.screenshot],
        tool: SCREEN_ANALYSIS_TOOL,
      });
      // Remote access outranks a background app when both are visible -- one event per
      // analysis, carrying the single most serious finding.
      if (verdict.remoteAccessVisible === true || verdict.backgroundAppVisible === true) {
        flagged = {
          eventType: verdict.remoteAccessVisible === true ? 'remote_access_suspected' : 'background_app_detected',
          toolName: String(verdict.toolName ?? 'unknown'),
          reasoning: String(verdict.reasoning ?? ''),
        };
      }
    } catch (error) {
      this.logger.warn(`Screen analysis skipped for attempt ${phase1.id}: ${(error as Error).message}`);
      return { status: 'skipped' };
    }

    // Same ledger the other AI features write -- one credit per analysis call, billed whether or
    // not it flags (the spend happened either way).
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.aiCreditUsage.create({ data: { organizationId, source: 'screen_analysis', credits: 1, sourceId: phase1.id } }),
    );

    if (!flagged) {
      return { status: 'clear' };
    }

    // Flagged: persist the evidence via the same decide / upload / commit split as every other
    // capture site (see ADO #6810). Cap-aware -- a capped attempt still gets the event, just
    // without a stored image.
    const decision = this.decideScreenCapture(phase1, dto.screenshot, true);
    const screenshotUrl = decision.shouldUpload ? await this.uploadScreenCapture(phase1.id, dto.screenshot) : undefined;

    return this.tenantPrisma.forTenant(context, async (tx) => {
      const serverMetadata = await this.commitScreenCapture(tx, phase1.id, decision, screenshotUrl);
      const metadata = { ...serverMetadata, toolName: flagged.toolName, reasoning: flagged.reasoning };
      const event = await tx.proctoringEvent.create({
        data: {
          attemptId: phase1.id,
          eventType: flagged.eventType,
          severity: getProctoringEventSeverity(flagged.eventType),
          metadataJson: JSON.stringify(metadata),
        },
      });
      this.monitoringGateway.emitProctoringFlag(exam.id, {
        attemptId: phase1.id,
        candidateId: invitation.candidateId,
        eventType: event.eventType,
        severity: event.severity,
        occurredAt: event.occurredAt,
      });
      return { status: 'flagged' as const };
    });
  }

  async webcamSnapshot(session: CandidateSession, dto: WebcamSnapshotDto): Promise<{ ok: true }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);

    // Unlike webcamViolation/reportProctoringEvent, this touches only Attempt (a single read) and
    // ProctoringEvent (a single create) -- neither RLS-protected -- and needs no multi-statement
    // atomicity, so both calls run on the plain client instead of forTenant (see ADO #6809).
    // Isolation still comes from invitation.id, resolved above through the candidate's own
    // session, not from an organizationId predicate or RLS. This fires unconditionally every
    // 120-180s for the whole exam (useWebcamMonitor.ts), so at volume it used to hold far more of
    // the pool's 25 slots over time than the bursty violation paths ever would.
    const attemptId = await this.tenantPrisma.withoutTenantScope(async (client) => {
      const attempt = await client.attempt.findUnique({ where: { invitationId: invitation.id } });
      return attempt?.id ?? null;
    });
    if (!attemptId) {
      return { ok: true };
    }

    // Decoded once, here, and reused below for both the upload and the face-mismatch check --
    // this endpoint fires every 120-180s per candidate carrying multi-MB images, so decoding the
    // same bytes twice (once per consumer) was measurable, wasted CPU (task-8 finding 7).
    // `snapshotUpload` is only populated when the content type is one uploadDataUri would also
    // have accepted -- an unsupported/malformed data URI falls back to the string path below so
    // uploadWebcamSnapshot's existing validation and error handling still apply unchanged.
    const parsedSnapshot = extractBase64FromDataUri(dto.snapshot);
    const snapshotBuffer = parsedSnapshot ? Buffer.from(parsedSnapshot.base64, 'base64') : null;
    const snapshotUpload =
      parsedSnapshot && ALLOWED_DATA_URI_CONTENT_TYPES.has(parsedSnapshot.contentType)
        ? { contentType: parsedSnapshot.contentType, buffer: snapshotBuffer as Buffer }
        : undefined;

    const snapshotUrl = await this.uploadWebcamSnapshot(attemptId, dto.snapshot, snapshotUpload);

    await this.tenantPrisma.withoutTenantScope(async (client) => {
      await client.proctoringEvent.create({
        data: { attemptId, eventType: 'webcam_snapshot', severity: 'low', metadataJson: JSON.stringify({ snapshot: snapshotUrl }) },
      });
    });

    // Fire-and-forget, relative to THIS response -- deliberately not awaited. verifySnapshot()'s
    // embed call is exactly the kind of slow I/O that must never sit in the candidate's hot path
    // (this endpoint fires every 120-180s for the whole exam; see the comment above). A .catch is
    // required, not optional: Node 24 defaults to --unhandled-rejections=throw and main.ts installs
    // no unhandledRejection handler, so an uncaught rejection here kills the whole exam-runtime
    // process -- every concurrent candidate's exam, not just this one. checkFaceMismatch is an
    // `async` method, so it can never throw synchronously either -- a bare .catch() on its returned
    // promise is sufficient (contrast the void-IIFE idiom in internal.controller.ts, needed there
    // because those callees are not themselves guaranteed to be async).
    // length > 0, not just truthiness: `data:image/jpeg;base64,` decodes to a zero-length Buffer,
    // which is truthy. Without the length check an empty payload would cost a pointless enrolment
    // read and a sharp() decode per snapshot before skipping anyway.
    if (exam.faceVerificationEnabled && snapshotBuffer && snapshotBuffer.length > 0) {
      void this.checkFaceMismatch(
        attemptId,
        organizationId,
        exam.id,
        invitation.candidateId,
        snapshotBuffer,
        snapshotUrl || null,
        exam.faceMismatchAction,
      ).catch((error) => this.logger.warn(`Face mismatch check failed for attempt ${attemptId}: ${String(error)}`));
    }

    return { ok: true };
  }

  // Stage-3 face-mismatch enforcement. verifySnapshot() already recorded the face_mismatch event
  // and incremented Attempt.faceMismatchCount on a confirmed mismatch; this method then applies the
  // per-exam faceMismatchAction (flag | warn | pause | block). It stays INERT in the current build
  // because the embedder is unavailable (no onnxruntime-node / weights), so verifySnapshot never
  // returns confirmed -- enforcement only comes alive once the model lands and thresholds are
  // calibrated. Default is 'flag', so an uncalibrated threshold can never pause/block by default.
  //
  //   flag  -> record only (+ the live recruiter push added below; stage 2 emitted nothing)
  //   warn  -> non-freezing heads-up: stamp faceWarningAt, timer keeps running (self-clears on ack)
  //   pause -> pause the attempt (candidate self-resumes via webcamResume), timer freezes
  //   block -> block the attempt (only a recruiter unblock resumes it)
  private async checkFaceMismatch(
    attemptId: string,
    organizationId: string,
    examId: string,
    candidateId: string,
    snapshotBuffer: Buffer,
    snapshotPath: string | null,
    faceMismatchAction: string,
  ): Promise<void> {
    const outcome = await this.faceVerification.verifySnapshot(attemptId, organizationId, snapshotBuffer, snapshotPath);
    if (!outcome.confirmed) return;
    // Every confirmed mismatch now pushes a live recruiter flag, regardless of action -- stage 2
    // recorded the row but never emitted, so face_mismatch reached recruiters only via DB reads
    // (getRecentAlerts / roster tick) unlike every other live signal.
    this.monitoringGateway.emitProctoringFlag(examId, {
      attemptId,
      candidateId,
      eventType: 'face_mismatch',
      severity: getProctoringEventSeverity('face_mismatch'),
      occurredAt: new Date(),
    });
    if (faceMismatchAction === 'flag') return;
    await this.applyFaceMismatchEnforcement(attemptId, organizationId, examId, candidateId, faceMismatchAction);
  }

  private async applyFaceMismatchEnforcement(
    attemptId: string,
    organizationId: string,
    examId: string,
    candidateId: string,
    action: string,
  ): Promise<void> {
    await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { id: attemptId } });
      // Only act on a live attempt. Never resurrect a terminal one (submitted/expired) and never
      // downgrade an existing block back to paused -- mirrors registerWebcamViolation's isLive guard.
      if (!attempt || (attempt.status !== 'in_progress' && attempt.status !== 'paused')) return;

      if (action === 'warn') {
        // Non-freezing: stamp faceWarningAt only, leave status/pausedAt untouched so the timer keeps
        // running. No attempt:status broadcast -- the candidate picks it up on its next /current poll.
        await tx.attempt.update({ where: { id: attemptId }, data: { faceWarningAt: new Date() } });
        return;
      }

      // pause | block: reuse the shared pause/block state + candidate overlays. Don't re-stamp the
      // pause clock when a different owner already paused this attempt (mirrors the wasAlreadyPaused
      // guard) so resumeFromPause credits the paused wall-clock back correctly.
      const status = action === 'block' ? 'blocked' : 'paused';
      const alreadyPaused = attempt.status === 'paused';
      await tx.attempt.update({
        where: { id: attemptId },
        data: {
          status,
          ...(alreadyPaused ? {} : { pausedAt: new Date(), pausedReason: 'face_mismatch' as const }),
        },
      });
      if (status === 'blocked') {
        this.faceVerification.forgetAttempt(attemptId);
      }
      this.monitoringGateway.emitAttemptStatus(examId, { attemptId, candidateId, status });
    });
  }

  // Candidate acknowledges a 'warn' heads-up. Clears faceWarningAt so it stops surfacing on
  // /current. updateMany (not a findUnique + update) keeps it a single statement and a no-op when
  // there is no attempt yet -- there is nothing to enforce or leak either way.
  async ackFaceWarning(session: CandidateSession): Promise<{ ok: true }> {
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, (tx) =>
      tx.attempt.updateMany({ where: { invitationId: invitation.id }, data: { faceWarningAt: null } }),
    );
    return { ok: true };
  }

  async recordFaceEnrolment(session: CandidateSession, dto: FaceEnrolmentDto): Promise<{ status: string }> {
    // Consent is the lawful basis for holding an IMAGE of the candidate's face, so no consent
    // means no image -- ever. It is NOT a reason to record nothing at all: a candidate who
    // declines must leave a flag with their name on it rather than silence, otherwise they are
    // indistinguishable from an exam that never had the feature switched on. That row carries
    // no image and no consentAt.
    if (!dto.consentGiven && (dto.status === 'enrolled' || dto.snapshot)) {
      throw new BadRequestException('Face enrolment requires the candidate’s consent');
    }
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    const attempt = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, (tx) =>
      tx.attempt.findUnique({ where: { invitationId: invitation.id }, select: { id: true } }),
    );
    if (!attempt) {
      throw new BadRequestException('Cannot enrol before the attempt has started');
    }

    // Upload OUTSIDE the transaction: a slow blob write inside forTenant holds a pooled
    // connection for its whole duration and starves concurrent candidates.
    let referenceImagePath: string | null = null;
    if (dto.status === 'enrolled' && dto.snapshot) {
      const url = await this.blobStorage.uploadDataUri(`face/${attempt.id}.jpg`, dto.snapshot);
      // Store the PATH, never a signed URL -- a stored SAS expires and cannot be re-signed.
      referenceImagePath = url.split('?')[0];
    }

    // "enrolled" with nothing behind it renders as "Verified" to a recruiter, which is worse
    // than an honest "Not verified" -- so an enrolment that stored no image is not one.
    const status = dto.status === 'enrolled' && !referenceImagePath ? 'not_verified' : dto.status;

    // Best-effort, same as the upload above: still outside any transaction, and never allowed to
    // block enrolment. Neither failure mode here can cost a candidate their exam: embed()
    // degrades to null (never throws) whenever the model weights are missing, the image can't
    // be decoded, or anything else goes wrong; encrypt() DOES throw (missing/invalid
    // ORG_SECRETS_ENCRYPTION_KEY), so it's wrapped the same way -- either failure just leaves
    // embedding null. The reference image already recorded above is what actually matters for a
    // candidate to sit their exam.
    let embedding: string | null = null;
    if (referenceImagePath && dto.snapshot) {
      const base64 = extractBase64FromDataUri(dto.snapshot)?.base64;
      const vector = base64 ? await this.faceEmbedder.embed(Buffer.from(base64, 'base64')) : null;
      // Biometric data under GDPR -- never persisted as a bare vector, even transiently in this
      // row object.
      if (vector) {
        try {
          embedding = this.crypto.encrypt(encodeEmbedding(vector));
        } catch (error) {
          this.logger.warn(`Face embedding encryption failed: ${String(error)}`);
        }
      }
    }

    const rowBase = {
      status,
      referenceImagePath,
      qualityJson: dto.qualityJson ?? null,
      consentAt: dto.consentGiven ? new Date() : null,
      capturedAt: referenceImagePath ? new Date() : null,
    };
    await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, (tx) =>
      tx.faceEnrolment.upsert({
        where: { attemptId: attempt.id },
        create: { attemptId: attempt.id, ...rowBase, embedding },
        // A retry that produces no embedding (model briefly unavailable) must not overwrite a
        // previously-stored good vector with null -- only touch the column when there's a new
        // value to write. Note the consequence: the reference image path is deterministic, so a
        // retry overwrites the photo while keeping the earlier vector. Keeping the first vector
        // is the safer side to err on -- it is the one enrolled under the original capture, so a
        // later substituted photo cannot quietly become the thing every snapshot is matched to.
        //
        // Declining consent is the one case that must override "only touch the column when
        // there's a new value": it is the candidate's own signal to stop holding their biometric
        // template, not a retry glitch, so a previously-stored embedding is cleared immediately
        // rather than left for the 90-day retention sweep (see face-retention.service.ts).
        update: { ...rowBase, ...(dto.consentGiven ? (embedding ? { embedding } : {}) : { embedding: null }) },
      }),
    );
    return { status };
  }

  async getLeaderboard(session: CandidateSession): Promise<CandidateLeaderboardResponse> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    const attempt = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, (tx) =>
      tx.attempt.findUnique({ where: { invitationId: invitation.id }, include: { result: true } }),
    );
    // Live, in-exam ranking stays always-on (accepted trade-off from the original Live
    // Leaderboard design). Once the attempt is no longer live, this is post-submission
    // result data -- only show it if the exam's feedback level already permits the
    // candidate to see their own score, mirroring buildFeedback()'s enforcement.
    const isLive = !attempt || attempt.status === 'in_progress' || attempt.status === 'paused' || attempt.status === 'blocked';
    const canSeeOwnScore = exam.feedbackVisibility === 'score' || exam.feedbackVisibility === 'breakdown';
    // A withheld result (manual-release mode, not yet released) must not leak via the leaderboard
    // either -- same release gate as buildFeedback().
    const released =
      attempt?.result?.releaseOverride === 'released'
        ? true
        : attempt?.result?.releaseOverride === 'held'
          ? false
          : exam.resultsReleaseMode !== 'manual';
    if (!isLive && (!canSeeOwnScore || !released)) {
      return { you: null, top: [] };
    }
    if (!isLive && attempt) {
      const integrity = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, (tx) => integrityState(tx, attempt.id));
      if (integrity.held || integrity.invalidated) return { you: null, top: [] };
    }
    return this.leaderboardService.computeCandidateView({ organizationId, isSuperAdmin: false }, exam.id, invitation.id);
  }

  async webcamResume(session: CandidateSession): Promise<{ status: string }> {
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);

    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }
      if (attempt.status !== 'paused') {
        throw new BadRequestException(`Cannot resume — attempt status is "${attempt.status}"`);
      }
      // webcam, browser_activity and face_mismatch ('pause') are all cleared by acknowledgement and
      // share this one resume action; screen_share is a precondition, only clearable by actually
      // sharing again (screenShareState's active:true path) -- resuming it here would let the
      // candidate wave away a still-unmet "must be sharing" requirement.
      if (attempt.pausedReason === 'screen_share') {
        throw new BadRequestException('Cannot resume — this attempt is paused pending screen sharing, not a strike');
      }
      // AS-5: a proctor's pause is lifted by the proctor; a break ends on its own route; a face re-check by checking.
      if (attempt.pausedReason === 'proctor' || attempt.pausedReason === 'break' || attempt.pausedReason === 'face_recheck') {
        throw new BadRequestException('This pause is not cleared from here.');
      }
      const updated = await this.attemptSettlement.resumeFromPause(tx, attempt);
      return { status: updated.status };
    });
  }

  /**
   * Answer 2205: after time above the cap was approved, the candidate's face is checked once against the enrolment photo
   * before the test resumes. A match resumes; a clear mismatch stays paused (recorded) so they can try again or a proctor
   * decides; when the check cannot run (no model, no enrolment) it resumes, as every other face check degrades.
   */
  async faceRecheck(session: CandidateSession, snapshot: string): Promise<{ status: string; matched: boolean | null; triesLeft?: number }> {
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    const ctx = { organizationId, isSuperAdmin: false };
    const attempt = await this.tenantPrisma.forTenant(ctx, (tx) => tx.attempt.findUnique({ where: { invitationId: invitation.id } }));
    if (!attempt) throw new NotFoundException('No attempt has been started');
    if (attempt.status !== 'paused' || attempt.pausedReason !== 'face_recheck') throw new BadRequestException('No face check is waiting.');
    // Answer 2270: three tries, then a proctor checks (no more camera checks from the candidate).
    if ((await this.tenantPrisma.forTenant(ctx, (tx) => faceRecheckFailures(tx, attempt))) >= FACE_RECHECK_TRIES) {
      throw new BadRequestException('A proctor will check your face. Please wait.');
    }
    const parsed = extractBase64FromDataUri(snapshot);
    const image = parsed ? Buffer.from(parsed.base64, 'base64') : null;
    if (!image?.length) throw new BadRequestException('The photo was empty. Try again.');
    const outcome = await this.faceVerification.checkOnce(attempt.id, organizationId, image);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const current = await tx.attempt.findUniqueOrThrow({ where: { id: attempt.id } });
      if (current.status !== 'paused' || current.pausedReason !== 'face_recheck') return { status: current.status, matched: null };
      if (outcome === 'mismatch') {
        await tx.proctoringEvent.create({ data: { attemptId: attempt.id, eventType: 'face_recheck_failed', severity: getProctoringEventSeverity('face_mismatch'), metadataJson: '{}' } });
        const triesLeft = Math.max(0, FACE_RECHECK_TRIES - (await faceRecheckFailures(tx, current)));
        if (triesLeft === 0) {
          // The hand-off: a high flag on the live console; the proctor checks and resumes or ends.
          const flag = await tx.proctoringEvent.create({ data: { attemptId: attempt.id, eventType: 'face_recheck_handoff', severity: 'high', metadataJson: JSON.stringify({ tries: FACE_RECHECK_TRIES }) } });
          this.monitoringGateway.emitProctoringFlag(current.examId, { attemptId: current.id, candidateId: current.candidateId, eventType: flag.eventType, severity: flag.severity, occurredAt: flag.occurredAt });
        }
        return { status: 'paused', matched: false, triesLeft };
      }
      const updated = await this.attemptSettlement.resumeFromPause(tx, current);
      return { status: updated.status, matched: outcome === 'match' ? true : null };
    });
  }

  /** Answer 2269: the candidate has read the proctor's messages ("Got it"). */
  async readMessages(session: CandidateSession): Promise<{ read: number }> {
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      const r = await tx.candidateMessage.updateMany({ where: { attemptId: attempt.id, fromCandidate: false, readAt: null }, data: { readAt: new Date() } });
      return { read: r.count };
    });
  }

  /** Answer 2269: the candidate's reply to their proctor, only while the test runs (or is paused or blocked). */
  async replyToProctor(session: CandidateSession, text: string): Promise<{ id: string; sentAt: Date }> {
    const body = text.trim();
    if (!body) throw new BadRequestException('Write your message first.');
    const { organizationId, invitation } = await this.resolveContext(session.invitationId);
    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) throw new NotFoundException('No attempt has been started');
      if (!['in_progress', 'paused', 'blocked'].includes(attempt.status)) throw new BadRequestException('Your test has ended, so messages are closed.');
      await tx.candidateMessage.updateMany({ where: { attemptId: attempt.id, fromCandidate: false, readAt: null }, data: { readAt: new Date() } });
      const m = await tx.candidateMessage.create({ data: { attemptId: attempt.id, fromCandidate: true, body } });
      return { id: m.id, sentAt: m.sentAt };
    });
  }

  async screenShareState(session: CandidateSession, dto: ScreenShareStateDto): Promise<{ status: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);

    return this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }

      // This endpoint only ever acts on a still-live attempt. A terminal attempt (submitted,
      // auto_submitted, force_submitted, pending_manual_grade) must not be resurrected or
      // re-processed by a stray/late screen-share event -- e.g. the browser's
      // MediaStreamTrack 'ended' handler firing active:false right as the submit tears the
      // page down, well after screenShareStartedAt was set and nothing else clears it.
      // `blocked` stays in the live set alongside in_progress/paused (not excluded) because
      // it's an active enforcement state, not a terminal one: "leave a blocked attempt
      // blocked" still means the strike path (and the started-event on active:true) keeps
      // running for it, same as before this guard existed.
      const isLive = attempt.status === 'in_progress' || attempt.status === 'paused' || attempt.status === 'blocked';
      if (!isLive) {
        return { status: attempt.status };
      }

      // The server is authoritative: a stale or tampered client must not be able to pause
      // an exam that never asked for screen sharing. Write nothing, return status unchanged.
      if (!resolveProctoringConfig(exam, attempt).screenCaptureEnabled) {
        return { status: attempt.status };
      }

      // displaySurface/userAgent are both optional -- build the object only when at least one
      // is actually present. `{ displaySurface: undefined, userAgent: undefined }` is a
      // non-null object literal (always truthy), and JSON.stringify silently drops
      // undefined-valued keys, so passing that ever-truthy shape through unconditionally
      // writes metadataJson: "{}" instead of null, unlike every other metadata-less event.
      const shareMetadata =
        dto.displaySurface !== undefined || dto.userAgent !== undefined
          ? { displaySurface: dto.displaySurface, userAgent: dto.userAgent }
          : undefined;

      if (dto.active) {
        let current = attempt;
        // Only a genuine start (previously not sharing) sets the timestamp and records the
        // event -- a repeated active:true call must not double-record.
        if (!attempt.screenShareStartedAt) {
          current = await tx.attempt.update({ where: { id: attempt.id }, data: { screenShareStartedAt: new Date() } });
          // displaySurface/userAgent are client-controlled free text -- route through the same
          // shared guard as every other metadata write (see sanitize-metadata.ts).
          const startedMetadata = sanitizeMetadataOrDrop(shareMetadata, this.logger, attempt.id, 'screen_share_started');
          await tx.proctoringEvent.create({
            data: {
              attemptId: attempt.id,
              eventType: 'screen_share_started',
              severity: getProctoringEventSeverity('screen_share_started'),
              metadataJson: startedMetadata ? JSON.stringify(startedMetadata) : null,
            },
          });
        }
        // Mirror of the active:false pause rule: resume only lifts a `paused` attempt.
        // A `blocked` (or any other non-paused) attempt must not be handed a way to
        // un-block itself by stopping and restarting its share.
        if (current.status !== 'paused') {
          return { status: current.status };
        }
        // A pause owned by webcam or browser_activity must not be cleared by resharing --
        // that only satisfies *this* precondition, not whatever strike actually paused the
        // attempt. (A pausedReason predating this column is null and falls through here,
        // same safe default as everywhere else.)
        if (current.pausedReason === 'webcam' || current.pausedReason === 'browser_activity') {
          return { status: current.status };
        }
        // Meeting a precondition is not a recruiter pardon: resume without resetting counters.
        const resumed = await this.attemptSettlement.resumeFromPause(tx, current);
        return { status: resumed.status };
      }

      // active: false
      let current = attempt;
      if (attempt.screenShareStartedAt) {
        // A page refresh (or tab crash) cannot carry a getDisplayMedia stream across
        // navigation, so the mount-time effect reports reason:'absent' -- indistinguishable
        // from deliberate tampering, so it must not cost a strike. Only reason:'ended' (the
        // browser's Stop-sharing control, or a missing reason from an older client) is a
        // genuine stop and goes through registerBrowserActivityViolation, which is also the
        // only writer of screen_share_stopped anywhere. Either way the timestamp is cleared,
        // which is what makes a repeated active:false call a no-op.
        if ((dto.reason ?? 'ended') === 'ended') {
          const { attempt: struck } = await this.attemptSettlement.registerBrowserActivityViolation(
            tx,
            exam,
            attempt,
            'screen_share_stopped',
            shareMetadata,
          );
          current = struck;
        } else {
          // 'absent' skips the strike, but must not skip the record -- registerBrowserActivityViolation
          // above is the only writer of this event type, so skipping it entirely would leave a
          // tampered client that always sends 'absent' free to stop sharing with zero trace in
          // the recruiter's proctoring log (emitAttemptStatus is a websocket event, not
          // persisted). Low severity and a { reason: 'absent' } marker distinguish this from a
          // real, strike-worthy stop in the log.
          await tx.proctoringEvent.create({
            data: {
              attemptId: attempt.id,
              eventType: 'screen_share_stopped',
              severity: 'low',
              metadataJson: JSON.stringify({ reason: 'absent' }),
            },
          });
        }
        current = await tx.attempt.update({ where: { id: current.id }, data: { screenShareStartedAt: null } });
      }

      // Pausing for a missing share is a precondition, not enforcement -- it applies even
      // in warn mode, and never downgrades an already-blocked attempt. A bypassed attempt
      // is exempt from the pause entirely (but not from the strike recorded above).
      if (current.status === 'in_progress' && !isProctoringBypassActive(current)) {
        current = await tx.attempt.update({ where: { id: current.id }, data: { status: 'paused', pausedAt: new Date(), pausedReason: 'screen_share' } });
        this.monitoringGateway.emitAttemptStatus(exam.id, {
          attemptId: current.id,
          candidateId: invitation.candidateId,
          status: current.status,
        });
      }

      return { status: current.status };
    });
  }

  async submit(session: CandidateSession): Promise<{ status: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);

    // Tracks whether finalize() actually ran THIS call -- the early return below (attempt
    // already settled, e.g. by settleIfExpired or a prior submit) must not re-fire the
    // dispatch below for a submission that already happened.
    let didSubmit = false;
    const result = await this.tenantPrisma.forTenant({ organizationId, isSuperAdmin: false }, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id } });
      if (!attempt) {
        throw new NotFoundException('No attempt has been started');
      }
      const settled = await this.attemptSettlement.settleIfExpired(tx, exam, attempt);
      if (settled.status !== 'in_progress') {
        return { status: settled.status };
      }

      const finalized = await this.attemptSettlement.finalize(tx, exam, settled, 'submitted');
      didSubmit = true;
      return { status: finalized.status };
    });

    // Outside the transaction (post-commit) and never allowed to break the candidate's submit
    // flow -- mirrors attempt-settlement.service.ts's 'attempt.settled' dispatch exactly.
    if (didSubmit) {
      try {
        await this.apiInternalClient.dispatchWebhook(organizationId, 'attempt.submitted', {
          subject: invitation.candidate?.name || invitation.candidate?.email || invitation.candidateId,
          examTitle: exam.title,
          linkPath: `/candidates/${invitation.candidateId}`,
        });
      } catch (error) {
        this.logger.error('Webhook dispatch failed to start', error as Error);
      }
    }

    return result;
  }

  // Candidate download of their own pass certificate. Requires the exam to issue certificates, the
  // candidate to have passed, and results to be released. Get-or-generate: the PDF is minted on first
  // download (shared buildCertificatePdf, identical to the recruiter path) and reused after.
  async getCertificate(session: CandidateSession): Promise<{ url: string }> {
    const { organizationId, exam, invitation } = await this.resolveContext(session.invitationId);
    if (!exam.certificatesEnabled) throw new BadRequestException('Certificates are not enabled for this exam');
    const context = { organizationId, isSuperAdmin: false };

    const loaded = await this.tenantPrisma.forTenant(context, async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { invitationId: invitation.id }, include: { result: true } });
      const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { name: true } });
      const template = await tx.certificateTemplate.findUnique({ where: { organizationId } });
      return { attempt, org, template };
    });

    const result = loaded.attempt?.result;
    if (!result || result.passFail !== 'pass') throw new ForbiddenException('A certificate is only available for a passing result');
    const released =
      result.releaseOverride === 'released' ? true : result.releaseOverride === 'held' ? false : exam.resultsReleaseMode !== 'manual';
    if (!released) throw new ForbiddenException('Results have not been released yet');
    // AS-5: no certificate while the result is held for an integrity review or appeal, or for an invalidated attempt.
    const integrity = await this.tenantPrisma.forTenant(context, (tx) => integrityState(tx, loaded.attempt!.id));
    if (integrity.held || integrity.invalidated) throw new ForbiddenException('Your result is under review');

    const CERT_SIGN_TTL_MS = 60 * 60 * 1000;
    if (result.certificatePath) {
      return { url: (await this.blobStorage.signIfOurs(result.certificatePath, CERT_SIGN_TTL_MS)) as string };
    }

    const copy =
      loaded.template && loaded.template.enabled
        ? { title: loaded.template.title, bodyText: loaded.template.bodyText, signatoryName: loaded.template.signatoryName }
        : CERTIFICATE_DEFAULT;
    const pdf = await buildCertificatePdf(copy, {
      candidateName: invitation.candidate.name,
      examTitle: exam.title,
      scorePercent: String(Math.round(result.percentage)),
      date: new Date().toLocaleDateString('en-US', { dateStyle: 'long' } as Intl.DateTimeFormatOptions),
      orgName: loaded.org?.name ?? '',
      certificateId: result.id,
      verifyUrl: `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/verify/${result.id}`,
    });
    const path = await this.blobStorage.upload(`certificates/${organizationId}/${loaded.attempt!.id}.pdf`, pdf, 'application/pdf');
    await this.tenantPrisma.forTenant(context, (tx) => tx.result.update({ where: { id: result.id }, data: { certificatePath: path } }));
    return { url: (await this.blobStorage.signIfOurs(path, CERT_SIGN_TTL_MS)) as string };
  }

  private async resolveContext(invitationId: string) {
    const invitation = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.invitation.findUnique({ where: { id: invitationId }, include: { exam: true, candidate: true } }),
    );
    if (!invitation || !invitation.exam) {
      throw new UnauthorizedException('Invalid candidate session');
    }
    const exam = invitationExam(invitation.exam, invitation);
    return { organizationId: exam.organizationId, exam, invitation };
  }

  /** The rows and their fingerprint, sent back with consent at Start. */
  private async consentFor(tx: Prisma.TransactionClient, organizationId: string, exam: Parameters<typeof resolveProctoringConfig>[0]) {
    const consentRows = await this.consentRowsFor(tx, organizationId, exam);
    return { consentRows, consentHash: consentHash(consentText(consentRows)) };
  }

  /** Answer 3193: the consent rows for this test, naming the company's AI provider and whether faces are matched. */
  private async consentRowsFor(tx: Prisma.TransactionClient, organizationId: string, exam: Parameters<typeof resolveProctoringConfig>[0]): Promise<ConsentRow[]> {
    // organizations has no row security (the AI key resolver reads it the same way).
    const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { aiProvider: true, aiBaseUrl: true } });
    // Nothing goes to an AI model when the company has none set up. Any lookup error fails closed: no AI row, so the
    // agreement does not name AI review and proctoringConsentHeld keeps everything from AI later too.
    const aiReady = await this.aiApiKeyResolver.resolve(organizationId).then(() => true, () => false);
    return consentRows(resolveProctoringConfig(exam), aiReady ? aiReviewerOf(org) : null, this.faceEmbedder.isAvailable());
  }

  private async getOrganizationBranding(
    organizationId: string,
  ): Promise<{ name: string | null; logoUrl: string | null; primaryColor: string | null }> {
    const organization = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.organization.findUnique({ where: { id: organizationId }, select: { name: true, logoPath: true, primaryColor: true } }),
    );
    return {
      name: organization?.name ?? null,
      // logoPath holds the FULL blob URL that blobStorage.upload() returns -- it is the
      // only writer of the column. This previously built `${API_ORIGIN}/uploads/${logoPath}`,
      // which concatenated an origin onto an absolute URL and produced an unfetchable
      // address. It went unnoticed because no organisation in production has ever uploaded
      // a logo (logo_path is NULL), so the branch never ran; it would have broken every
      // candidate-facing logo the moment one did.
      //
      // signIfOurs() then mints a short-lived read-only SAS, because the blob container is
      // private and the raw URL 403s in a browser. It passes through unchanged for a
      // foreign URL or when storage is unconfigured (local dev), and never throws.
      logoUrl: ((await this.blobStorage.signIfOurs(organization?.logoPath ?? null)) as string | null) ?? null,
      primaryColor: organization?.primaryColor ?? null,
    };
  }

  private getSchedulingWindowState(exam: {
    schedulingEnabled: boolean;
    availabilityWindowStart: Date | null;
    availabilityWindowEnd: Date | null;
  }): 'not_open' | 'open' | 'closed' | null {
    if (!exam.schedulingEnabled || !exam.availabilityWindowStart || !exam.availabilityWindowEnd) {
      return null;
    }
    const now = new Date();
    if (now < exam.availabilityWindowStart) {
      return 'not_open';
    }
    if (now > exam.availabilityWindowEnd) {
      return 'closed';
    }
    return 'open';
  }

  private async enforceIpRestriction(
    exam: { id: string; allowedIpRange: string | null },
    organizationId: string,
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
        { organizationId, isSuperAdmin: true },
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

  private validateSelection(question: { type: string; options: { id: string }[] }, selectedOptionIds: string[]): void {
    const validIds = new Set(question.options.map((option) => option.id));
    if (selectedOptionIds.length === 0 || !selectedOptionIds.every((id) => validIds.has(id))) {
      throw new BadRequestException('One or more selected options do not belong to this question');
    }
    if ((question.type === 'single_mcq' || question.type === 'true_false') && selectedOptionIds.length !== 1) {
      throw new BadRequestException(`Question type "${question.type}" requires exactly one selected option`);
    }
  }

  private async loadSections(
    tx: Prisma.TransactionClient,
    sectionSnapshotJson: string,
    optionOrderJson: string | null,
  ): Promise<AttemptSection[]> {
    const snapshot: SectionSnapshotEntry[] = JSON.parse(sectionSnapshotJson);
    const allQuestionIds = snapshot.flatMap((section) => section.questionIds);
    const questions = await tx.question.findMany({ where: { id: { in: allQuestionIds } }, include: { options: true } });
    const questionsById = new Map(questions.map((question) => [question.id, question]));
    const optionOrder: Record<string, string[]> | null = optionOrderJson ? JSON.parse(optionOrderJson) : null;

    // Question/option images live in the private blob container, so the raw stored URL 404s for the
    // candidate's browser -- mint a short-lived read SAS the same way logos/proctoring evidence do.
    return Promise.all(
      snapshot.map(async (section) => ({
        title: section.title,
        targetDurationMinutes: section.targetDurationMinutes,
        requiredCount: section.requiredCount ?? null,
        questions: await Promise.all(
          section.questionIds
            .map((questionId) => questionsById.get(questionId))
            .filter((question): question is NonNullable<typeof question> => question !== undefined)
            .map(async (question) => {
              const order = optionOrder?.[question.id];
              // Alt texts are stored in the options' written order (order_index), not the shuffled order shown.
              const alts = Array.isArray(question.optionAlts) ? (question.optionAlts as unknown[]) : [];
              const altOf = new Map(
                [...question.options].sort((a, b) => a.orderIndex - b.orderIndex).map((option, i) => [option.id, typeof alts[i] === 'string' && (alts[i] as string).trim() ? (alts[i] as string) : null]),
              );
              const orderedOptions = order
                ? order
                    .map((optionId) => question.options.find((option) => option.id === optionId))
                    .filter((option): option is NonNullable<typeof option> => option !== undefined)
                : question.options;
              return {
                id: question.id,
                text: question.text,
                type: question.type,
                marks: question.marks,
                languageMode: question.languageMode,
                allowedLanguages: question.allowedLanguages ? JSON.parse(question.allowedLanguages) : [],
                starterCode: question.starterCode,
                allowStdin: question.allowStdin,
                snippetCode: question.snippetCode,
                snippetLanguage: question.snippetLanguage,
                imageUrl: (await this.blobStorage.signIfOurs(question.imageUrl)) as string | null,
                imageAlt: question.imageAlt ?? null,
                options: await Promise.all(
                  orderedOptions.map(async (option) => ({
                    id: option.id,
                    text: option.text,
                    imageUrl: (await this.blobStorage.signIfOurs(option.imageUrl)) as string | null,
                    imageAlt: altOf.get(option.id) ?? null,
                  })),
                ),
              };
            }),
        ),
      })),
    );
  }

  /**
   * AS-5 (answers 2008, 2012): the release gate below, then the integrity decision on top: held while the incident is
   * undecided or an appeal is open, the decision instead of a score when the attempt is invalidated.
   */
  private async buildFeedback(
    tx: Prisma.TransactionClient,
    exam: { feedbackVisibility: string; resultsReleaseMode: string; certificatesEnabled: boolean },
    attempt: { id: string; status: string; sectionSnapshotJson: string },
  ): Promise<AttemptFeedback | null> {
    const feedback = await this.releaseFeedback(tx, exam, attempt);
    if (!feedback || feedback.status === 'pending_review') return feedback;
    const s = await integrityState(tx, attempt.id);
    if (s.held || s.invalidated)
      return { status: s.held ? 'held' : 'invalidated', visibility: feedback.visibility, passFail: null, percentage: null, sections: null, certificateAvailable: false, integrity: s.integrity };
    return s.integrity ? { ...feedback, integrity: s.integrity } : feedback;
  }

  private async releaseFeedback(
    tx: Prisma.TransactionClient,
    exam: { feedbackVisibility: string; resultsReleaseMode: string; certificatesEnabled: boolean },
    attempt: { id: string; status: string; sectionSnapshotJson: string },
  ): Promise<AttemptFeedback | null> {
    if (attempt.status === 'in_progress' || attempt.status === 'paused' || attempt.status === 'blocked') {
      return null;
    }
    if (attempt.status === 'pending_manual_grade') {
      return { status: 'pending_review', visibility: exam.feedbackVisibility, passFail: null, percentage: null, sections: null, certificateAvailable: false };
    }

    const result = await tx.result.findUnique({ where: { attemptId: attempt.id } });
    // Result release gate: a per-attempt override wins; otherwise the exam's mode decides. In manual
    // mode an unreleased settled result is withheld from the candidate entirely.
    const released =
      result?.releaseOverride === 'released'
        ? true
        : result?.releaseOverride === 'held'
          ? false
          : exam.resultsReleaseMode !== 'manual';
    if (!released && result?.releaseOverride === 'held') {
      return { status: 'held', visibility: exam.feedbackVisibility, passFail: null, percentage: null, sections: null, certificateAvailable: false };
    }
    if (!released) {
      return { status: 'awaiting_release', visibility: exam.feedbackVisibility, passFail: null, percentage: null, sections: null, certificateAvailable: false };
    }
    const certificateAvailable = exam.certificatesEnabled && result?.passFail === 'pass';
    const visibility = exam.feedbackVisibility;
    const passFail =
      visibility === 'pass_fail' || visibility === 'score' || visibility === 'breakdown'
        ? ((result?.passFail ?? null) as 'pass' | 'fail' | null)
        : null;
    const percentage = visibility === 'score' || visibility === 'breakdown' ? (result?.percentage ?? null) : null;

    let sections: AttemptSectionFeedback[] | null = null;
    if (visibility === 'breakdown') {
      const snapshot: SectionSnapshotEntry[] = JSON.parse(attempt.sectionSnapshotJson);
      const allQuestionIds = snapshot.flatMap((section) => section.questionIds);
      const [questions, answers] = await Promise.all([
        tx.question.findMany({ where: { id: { in: allQuestionIds } }, select: { id: true, marks: true } }),
        tx.answer.findMany({ where: { attemptId: attempt.id }, select: { questionId: true, marksAwarded: true } }),
      ]);
      const marksByQuestion = new Map(questions.map((question) => [question.id, question.marks]));
      const awardedByQuestion = new Map(answers.map((answer) => [answer.questionId, answer.marksAwarded ?? 0]));
      // Route through the same best-N helper grading.ts and reports.service.ts already use --
      // this is the candidate's own result screen, so a flat sum here would print a section line
      // that contradicts the percentage shown right above it under best-N/negative marking.
      sections = snapshot.map((section) => {
        const counted = selectCountedAnswers(
          section.questionIds.map((questionId) => ({
            questionId,
            marks: marksByQuestion.get(questionId) ?? 0,
            marksAwarded: awardedByQuestion.get(questionId) ?? 0,
          })),
          // A legacy snapshot (written before this feature shipped) has no requiredCount key at
          // all -- undefined, not null -- so it must resolve the same way toGradableSections()
          // does, or a pre-feature attempt's breakdown would stop matching today's output.
          section.requiredCount ?? null,
        );
        return { title: section.title, score: counted.score, maxScore: counted.maxScore };
      });
    }

    return { status: 'settled', visibility, passFail, percentage, sections, certificateAvailable };
  }

  private async broadcastLeaderboard(organizationId: string, examId: string): Promise<void> {
    const rows = await this.leaderboardService.computeRecruiterView({ organizationId, isSuperAdmin: false }, examId);
    this.monitoringGateway.emitLeaderboardUpdate(examId, rows);
  }
}

/** Answer 2270: the candidate's face checks per face-check pause. */
export const FACE_RECHECK_TRIES = 3;

/** Answer 2270: failed face checks since this pause began. */
async function faceRecheckFailures(tx: Prisma.TransactionClient, attempt: { id: string; pausedAt: Date | null }): Promise<number> {
  return tx.proctoringEvent.count({ where: { attemptId: attempt.id, eventType: 'face_recheck_failed', ...(attempt.pausedAt ? { occurredAt: { gte: attempt.pausedAt } } : {}) } });
}

/** AS-5: the message of the proctor's latest pause (kept on the attempt's record as a proctoring event). */
async function proctorPauseMessage(tx: Prisma.TransactionClient, attemptId: string): Promise<string | null> {
  const e = await tx.proctoringEvent.findFirst({ where: { attemptId, eventType: 'proctor_paused' }, orderBy: { occurredAt: 'desc' }, select: { metadataJson: true } });
  try {
    const m = JSON.parse(e?.metadataJson ?? '{}') as { message?: unknown };
    return typeof m.message === 'string' && m.message.trim() ? m.message : null;
  } catch {
    return null;
  }
}
