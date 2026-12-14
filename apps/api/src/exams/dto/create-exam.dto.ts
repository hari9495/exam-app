import { ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsIpOrCidr } from './is-ip-or-cidr.decorator';

const FEEDBACK_VISIBILITY_VALUES = ['none', 'pass_fail', 'score', 'breakdown'] as const;
export const RESULTS_RELEASE_MODE_VALUES = ['immediate', 'manual'] as const;

export const PROCTORING_ENFORCEMENT_VALUES = ['warn', 'block'] as const;

/** Phone check-in (answer 3221): the test's ID check; null = the company's asmt.id_check. */
export const ID_CHECK_VALUES = ['off', 'person', 'required'] as const;

export const FACE_ENROLMENT_POLICY_VALUES = ['allow_unenrolled', 'retry_then_allow', 'require_enrolment'] as const;

// Stage 2 ships flag-only: every value here is accepted, stored and surfaced to recruiters, but
// only 'flag' has any candidate-facing effect right now -- see AttemptService.checkFaceMismatch
// and the task-8 brief. warn/pause/block enforcement is deferred to stage 3.
export const FACE_MISMATCH_ACTION_VALUES = ['flag', 'warn', 'pause', 'block'] as const;

// Exactly the strike-worthy browser signals. Webcam signals are governed by
// webcamProctoringEnabled; editor_paste/refresh_warning are telemetry, not strikes.
export const TOGGLEABLE_PROCTORING_SIGNALS = [
  'tab_switch',
  'window_blur',
  'fullscreen_exit',
  'copy_paste',
  'right_click',
  'dev_tools_detected',
  'multi_monitor_detected',
  'idle_timeout',
] as const;

export class CreateExamDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  passCriteriaPercent?: number;

  /** AS-2 (asmt.high_stakes): how many candidates the test is for; null clears it. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  expectedCandidates?: number | null;

  @IsOptional()
  @IsBoolean()
  randomizeOrder?: boolean;

  @IsOptional()
  @IsIn(FEEDBACK_VISIBILITY_VALUES)
  feedbackVisibility?: string;

  @IsOptional()
  @IsIn(RESULTS_RELEASE_MODE_VALUES)
  resultsReleaseMode?: string;

  @IsOptional()
  @IsBoolean()
  certificatesEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  schedulingEnabled?: boolean;

  @IsOptional()
  @IsISO8601()
  availabilityWindowStart?: string;

  @IsOptional()
  @IsISO8601()
  availabilityWindowEnd?: string;

  @IsOptional()
  @IsBoolean()
  walkInEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  walkInListed?: boolean;

  // '' means "clear the restriction" (stored as NULL); any other value must be a valid IP/CIDR.
  @IsOptional()
  @IsIpOrCidr()
  allowedIpRange?: string;

  // Master switch for every anti-cheating measure below. Off forces the rest of them
  // off too (see ExamsService.resolveProctoringFields) regardless of what's submitted.
  @IsOptional()
  @IsBoolean()
  enableAntiCheating?: boolean;

  @IsOptional()
  @IsBoolean()
  webcamProctoringEnabled?: boolean;

  // Opt-in AI vision analysis of stored webcam snapshots at settlement (flag-for-review only).
  @IsOptional()
  @IsBoolean()
  webcamAiAnalysisEnabled?: boolean;

  // Overrides proctoringEnforcement for webcam violations only -- see the schema comment
  // on Exam.webcamRecordOnly for the full semantics.
  @IsOptional()
  @IsBoolean()
  webcamRecordOnly?: boolean;

  @IsOptional()
  @IsIn(PROCTORING_ENFORCEMENT_VALUES)
  proctoringEnforcement?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  proctoringStrikeLimit?: number;

  // An empty array explicitly means "watch every signal" and clears the column.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(TOGGLEABLE_PROCTORING_SIGNALS, { each: true })
  disabledProctoringSignals?: string[];

  @IsOptional()
  @IsBoolean()
  screenCaptureEnabled?: boolean;

  // Require Safe Exam Browser (verified server-side via SEB ConfigKey headers) to start.
  @IsOptional()
  @IsBoolean()
  lockdownRequired?: boolean;

  // Master switch for the reference-photo capture step. Off by default -- the candidate flow
  // added later only shows the capture UI when this is true.
  @IsOptional()
  @IsBoolean()
  faceVerificationEnabled?: boolean;

  // Phone check-in (answer 3221): no ID check, checked by a person, or required before start; null = company default.
  @IsOptional()
  @IsIn(ID_CHECK_VALUES, { message: 'ID check must be off, person or required' })
  idCheck?: (typeof ID_CHECK_VALUES)[number] | null;

  // What happens when a candidate can't produce a usable reference photo (bad camera, dark
  // room, no face found). Only meaningful while faceVerificationEnabled is true.
  @IsOptional()
  @IsIn(FACE_ENROLMENT_POLICY_VALUES, {
    message: 'Enrolment policy must be allow_unenrolled, retry_then_allow or require_enrolment',
  })
  faceEnrolmentPolicy?: string;

  // What happens when FaceVerificationService confirms a mismatch mid-exam. Stage 2 ships
  // flag-only -- see FACE_MISMATCH_ACTION_VALUES above -- but every value is validated and
  // stored now so recruiters can pick ahead of stage 3's enforcement.
  @IsOptional() @IsIn(FACE_MISMATCH_ACTION_VALUES, {
    message: 'Face mismatch action must be flag, warn, pause or block',
  })
  faceMismatchAction?: string;
}
