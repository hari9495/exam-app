import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

// Performance batch PM4 request bodies (M06-BUILD-DESIGN §19 "Cycles", "Reviews").

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** PRF-04: a calibration session planned in the cycle wizard; it is made when the cycle launches. */
export class PlannedSessionDto {
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsUUID()
  facilitatorUserId!: string;

  /** Departments whose finished reviews go into the session; empty = every finished review of the cycle. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  departmentIds?: string[];
}

export class StageDto {
  @IsIn(['self', 'manager', 'skip'])
  key!: 'self' | 'manager' | 'skip';

  @Matches(ISO)
  dueOn!: string;

  @IsOptional()
  @IsBoolean()
  optional?: boolean;
}

export class EligibilityRulesDto {
  @IsInt()
  @Min(0)
  @Max(12)
  cutoffMonths!: number;

  @IsBoolean()
  rateLeavers!: boolean;

  @IsOptional()
  @IsIn(['skip', 'include'])
  notice?: 'skip' | 'include';

  @IsOptional()
  @IsIn(['skip', 'include'])
  probation?: 'skip' | 'include';
}

export class CycleDto {
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsIn(['annual', 'half_yearly', 'quarterly', 'project', 'probation'])
  kind!: 'annual' | 'half_yearly' | 'quarterly' | 'project' | 'probation';

  @Matches(ISO)
  periodFrom!: string;

  @Matches(ISO)
  periodTo!: string;

  /** An active template version; the cycle keeps it and its scale (Q3). */
  @IsUUID()
  templateId!: string;

  /** A P19 condition group over the job record; null = everyone in the company. */
  @IsOptional()
  @IsObject()
  population?: Record<string, unknown> | null;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => StageDto)
  stages!: StageDto[];

  @ValidateNested()
  @Type(() => EligibilityRulesDto)
  eligibilityRules!: EligibilityRulesDto;

  /** PRF-04: calibration sessions set up in the wizard (left out keeps them; an empty list removes them). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PlannedSessionDto)
  calibration?: PlannedSessionDto[];

  @IsOptional()
  @IsInt()
  version?: number;
}

export class OverrideDto {
  @IsBoolean()
  reviewed!: boolean;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class ReviewListDto {
  @IsOptional()
  @IsIn(['mine', 'team', 'scope'])
  view?: 'mine' | 'team' | 'scope';

  @IsOptional()
  @IsUUID()
  cycle?: string;

  /** The company chosen in the top bar (design audit step 2); personal views ignore it. */
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;
}

export class AnswerDto {
  /** A question, or a rated section with no questions (goals, competencies), which is rated as a whole. */
  @IsUUID()
  questionId!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  rating?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are checked against the question's limit on save
  text?: string | null;
}

export class EntryDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers!: AnswerDto[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  overallRating?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 5,000 on save
  comment?: string | null;

  /** PRF-05: the manager's proposed 9-box potential (1 low, 2 medium, 3 high); null clears it. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  potential?: number | null;
}

export class CommentDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 2,000 on save
  comment?: string | null;
}

export class ReasonDto {
  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

/** Founder 3 Nov 2026: a disagreement says what and why, in at least 20 characters, on every route. */
export const DISAGREEMENT_MIN = 20;
const DISAGREEMENT_MESSAGE = `Say which part you disagree with and why, in at least ${DISAGREEMENT_MIN} characters.`;

export class DisagreeDto {
  @trim()
  @IsString()
  @Length(DISAGREEMENT_MIN, 100000, { message: DISAGREEMENT_MESSAGE }) // rich text: the words are checked again on save
  text!: string;
}

export class DecideDisagreementDto {
  @IsIn(['answered', 'upheld', 'not_upheld'])
  status!: 'answered' | 'upheld' | 'not_upheld';

  @trim()
  @IsString()
  @Length(3, 100000) // rich text (answer 3328): the words are checked on save
  hrNote!: string;
}

export class OtherReviewerDto {
  @IsUUID()
  employeeId!: string;
}

// ------------------------------------------------------------------------------------------ PM5: peer and 360° (§19)

export class PeerConfigDto {
  @IsInt()
  @Min(0)
  @Max(20)
  minNominees!: number;

  @IsInt()
  @Min(1)
  @Max(20)
  maxNominees!: number;

  @Matches(ISO)
  dueOn!: string;
}

export class NominateDto {
  @IsUUID()
  reviewerEmployeeId!: string;

  @IsIn(['peer', 'report', 'other'])
  relationship!: 'peer' | 'report' | 'other';
}

export class NomineeQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class BlockDto {
  @IsUUID()
  employeeA!: string;

  @IsUUID()
  employeeB!: string;

  @IsIn(['conflict', 'confidential_matter'])
  reasonCode!: 'conflict' | 'confidential_matter';

  @IsOptional()
  @Matches(ISO)
  untilOn?: string | null;
}

// ------------------------------------------------------------------------------------------ PM6: calibration and reports (§19)

export class GuideBandDto {
  @IsString()
  @Length(1, 60)
  label!: string;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(100)
  share!: number;
}

export class GuideDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GuideBandDto)
  bands!: GuideBandDto[];

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(50)
  tolerance!: number;
}

export class SessionDto {
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsUUID()
  facilitatorUserId!: string;

  /** Departments whose finished reviews join the session; empty or missing = every finished review of the cycle. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  departmentIds?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => GuideDto)
  guide?: GuideDto | null;
}

export class CalibrationChangeDto {
  @IsUUID()
  reviewId!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  toScore?: number | null;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  toBand?: string | null;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

/** PRF-09 9-box: the facilitator sets a review's potential (1 low, 2 medium, 3 high) with a reason. */
export class PotentialDto {
  @IsUUID()
  reviewId!: string;

  @IsInt()
  @Min(1)
  @Max(3)
  potential!: number;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class ReportQueryDto {
  @IsUUID()
  cycle!: string;
}

// ------------------------------------------------------------------------------------------ PM7: ratings to pay (§19)

export class MatrixCellDto {
  @IsString()
  @Length(1, 60)
  band!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(10)
  compaFrom?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(10)
  compaTo?: number | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  minPct!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  targetPct!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  maxPct!: number;
}

export class MatrixDto {
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsIn(['compa_ratio', 'rating_only'])
  axis!: 'compa_ratio' | 'rating_only';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MatrixCellDto)
  cells!: MatrixCellDto[];

  @IsOptional()
  @IsInt()
  version?: number;
}

export class BonusDto {
  /** The pay month the bonus is paid in (YYYY-MM). */
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  targetPct!: number;

  /** Band label → multiplier (for example Exceeds 1.5). */
  @IsObject()
  multipliers!: Record<string, number>;
}

export class CompCycleDto {
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsOptional()
  @IsUUID()
  reviewCycleId?: string | null;

  @IsUUID()
  legalEntityId!: string;

  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @Matches(ISO)
  effectiveOn!: string;

  @IsUUID()
  matrixId!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => BonusDto)
  bonus?: BonusDto | null;
}

export class BudgetDto {
  @IsUUID()
  departmentId!: string;

  @IsIn(['merit', 'bonus'])
  kind!: 'merit' | 'bonus';

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  amount!: number;
}

export class BudgetsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BudgetDto)
  budgets!: BudgetDto[];
}

export class ProposalDto {
  /** One of the two: the % or (3306 (9), when the company allows it and the caller may see the pay) the yearly amount. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  meritPct?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  meritAmount?: number;

  @IsOptional()
  @IsUUID()
  promotionToGradeId?: string | null;

  @IsOptional()
  @IsUUID()
  promotionToDesignationId?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  promotionAmount?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  bonusAmount?: number;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  justification?: string | null;

  @IsInt()
  version!: number;
}

export class EquityQueryDto {
  @IsIn(['gender', 'grade', 'location'])
  dimension!: 'gender' | 'grade' | 'location';
}

// ------------------------------------------------------------------------------------------ PM8: improvement plans (§19 "PIPs")

export class PipGoalDto {
  @IsOptional()
  @IsUUID()
  goalId?: string | null;

  @trim()
  @IsString()
  @Length(3, 500)
  text!: string;

  @trim()
  @IsString()
  @Length(3, 500)
  measure!: string;
}

export class PipProposeDto {
  @IsUUID()
  employeeId!: string;

  @trim()
  @IsString()
  @Length(10, 2000)
  reason!: string;

  @trim()
  @IsString()
  @Length(10, 100000) // rich text (answer 3328): the words are checked (10 to 4,000) on save
  expectations!: string;

  @trim()
  @IsString()
  @Length(3, 100000) // rich text (answer 3328): the words are checked (3 to 2,000) on save
  support!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PipGoalDto)
  goals!: PipGoalDto[];

  @IsInt()
  @Min(7)
  @Max(365)
  lengthDays!: number;

  @IsInt()
  @Min(1)
  @Max(60)
  checkinEveryDays!: number;

  @Matches(ISO)
  startsOn!: string;
}

export class PipAcknowledgeDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 2,000 on save
  comment?: string | null;

  @IsInt()
  version!: number;
}

export class PipCheckinDto {
  @IsUUID()
  checkinId!: string;

  @trim()
  @IsString()
  @Length(3, 2000)
  note!: string;

  /** PRF-12: the manager's rating of progress (the employee's note has none). */
  @IsOptional()
  @IsIn(['on_track', 'some_progress', 'no_progress'])
  rating?: 'on_track' | 'some_progress' | 'no_progress' | null;
}

/** PRF-10 market data: a salary-survey CSV for one legal entity (columns grade, min, median, max, currency). */
export class MarketUploadDto {
  @IsUUID()
  legalEntityId!: string;

  @trim()
  @IsString()
  @Length(2, 200)
  source!: string;

  @Matches(ISO)
  asOf!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  fileName?: string | null;

  @IsString()
  @Length(1, 1_000_000)
  csv!: string;
}

export class MarketQueryDto {
  @IsUUID()
  legalEntityId!: string;
}

/** PRF-10: an approver approves the sheet's proposals waiting for them, or sends them back with what to change. */
export class CompDecideDto {
  @IsIn(['approve', 'send_back'])
  decision!: 'approve' | 'send_back';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  reason?: string | null;
}

/** PRF-12: HR approves a proposed plan or sends it back with a reason. */
export class PipDecideDto {
  @IsIn(['approve', 'send_back'])
  decision!: 'approve' | 'send_back';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  reason?: string | null;
}

export class PipOutcomeDto {
  @IsIn(['met', 'extended', 'not_met'])
  outcome!: 'met' | 'extended' | 'not_met';

  @trim()
  @IsString()
  @Length(3, 1000)
  note!: string;

  @IsOptional()
  @Matches(ISO)
  extendTo?: string | null;

  @IsInt()
  version!: number;
}

/** Founder answer (a): extend a plan once more after "not met"; the days are the company's setting. */
export class PipExtendAgainDto {
  @trim()
  @IsString()
  @Length(10, 1000, { message: 'Give the reason for one more extension, in at least 10 characters.' })
  reason!: string;

  @IsInt()
  version!: number;
}

export class PipExitDto {
  @Matches(ISO)
  lwd!: string;

  @trim()
  @IsString()
  @Length(3, 1000)
  reasonText!: string;
}

export class PipListQueryDto {
  @IsOptional()
  @IsIn(['mine', 'team', 'scope'])
  view?: 'mine' | 'team' | 'scope';

  /** The company chosen in the top bar (design audit step 2); personal views ignore it. */
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;
}

// ------------------------------------------------------------------------------------------ PRF-04 / PRF-06 (design wiring)

export class AcknowledgeDto extends CommentDto {
  /** PRF-06: "I disagree with this rating", sent with the acknowledgement (both or neither). */
  @IsOptional()
  @trim()
  @IsString()
  @Length(DISAGREEMENT_MIN, 100000, { message: DISAGREEMENT_MESSAGE }) // rich text: the words are checked again on save
  disagreement?: string | null;
}

export class StageQueryDto {
  @IsIn(['self', 'manager', 'skip', 'release', 'done'])
  stage!: 'self' | 'manager' | 'skip' | 'release' | 'done';
}

export class RemindDto {
  @IsOptional()
  @IsBoolean()
  overdueOnly?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ownerEmployeeIds?: string[];
}

export class ExtendDto {
  @IsIn(['self', 'manager', 'skip'])
  stage!: 'self' | 'manager' | 'skip';

  @Matches(ISO, { message: 'Give the day as YYYY-MM-DD.' })
  dueOn!: string;

  @IsInt()
  @Min(1)
  version!: number;
}

/** T2-C 2661 (answer 2846): the person hides one kudos from their review, or shows it again. */
export class KudosHideDto {
  @IsBoolean()
  hidden!: boolean;
}
