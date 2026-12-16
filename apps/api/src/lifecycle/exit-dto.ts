import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { COMPANY_EXIT_TYPES, EXIT_TYPES } from './exit-rules';
import { EntityFilterDto } from '../common/entity-filter.dto';

// Lifecycle batch 6c request bodies (design §13).

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

export class ResignDto {
  /** Answer 3308 (2): one of the company's exit reasons (setting exit.reasons), as listed. */
  @trim()
  @IsString()
  @Length(2, 40)
  reasonCode!: string;

  // Answer 3328: formatted text; the service checks 3..1,000 on the words.
  @trim()
  @IsString()
  @Length(3, 100_000)
  reasonText!: string;

  @IsOptional()
  @Matches(ISO)
  requestedLwd?: string | null;
}

export class ReasonDto {
  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class CompanyExitDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(COMPANY_EXIT_TYPES)
  exitType!: (typeof COMPANY_EXIT_TYPES)[number];

  @Matches(ISO)
  lwd!: string;

  /** A code, or one of the company's exit reasons (answer 3308 (2)), whose voluntary or involuntary mark is kept. */
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 40)
  reasonCode?: string | null;

  @trim()
  @IsString()
  @Length(3, 1000)
  reasonText!: string;

  /** Retrenchment (YX-LC-27). */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  selectionBasis?: string | null;

  @IsOptional()
  @IsIn(['notice', 'pay_in_lieu'])
  noticeMode?: 'notice' | 'pay_in_lieu' | null;

  @IsOptional()
  @IsUUID()
  irPermissionId?: string | null;
}

export class NoticeChangeDto {
  @IsIn(['early_release', 'buyout', 'lwd_change'])
  kind!: 'early_release' | 'buyout' | 'lwd_change';

  @Matches(ISO)
  lwd!: string;

  @IsOptional()
  @IsIn(['employee', 'company'])
  buyoutBy?: 'employee' | 'company' | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  buyoutDays?: number | null;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;

  @IsInt()
  version!: number;
}

export class HrFactsDto {
  @IsOptional()
  @IsBoolean()
  rehireEligible?: boolean | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  rehireReason?: string | null;

  @IsOptional()
  @IsBoolean()
  regretted?: boolean | null;

  @IsOptional()
  @IsBoolean()
  backfillRequested?: boolean;

  @IsOptional()
  @IsBoolean()
  hold?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  holdReason?: string | null;

  @IsOptional()
  @Matches(ISO)
  holdReviewOn?: string | null;

  @IsInt()
  version!: number;
}

export class ProbationReviewDto {
  @IsIn(['confirm', 'extend', 'terminate'])
  outcome!: 'confirm' | 'extend' | 'terminate';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  months?: number | null;

  /** Formatted or plain (answer 3328); the service checks 3 to 2,000 on the words. */
  @trim()
  @IsString()
  @Length(1, 100_000)
  comments!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number | null;
}

/** PPL-20: an owner marks an open clearance item blocked, with the reason. */
export class BlockItemDto {
  @trim()
  @IsString()
  @Length(3, 300)
  reason!: string;

  @IsInt()
  version!: number;
}

export class SignOffDto {
  @IsIn(['clear', 'waive'])
  action!: 'clear' | 'waive';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;

  @IsOptional()
  @Matches(MONEY)
  recoveryAmount?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  recoveryReason?: string | null;

  @IsInt()
  version!: number;
}

export class InterviewDto {
  @IsObject()
  answers!: Record<string, unknown>;
}

export class InterviewNotesDto {
  @IsOptional()
  @IsString()
  @MaxLength(100_000) // Answer 3328: formatted; the service checks 2,000 on the words.
  notes?: string | null;
}

export class AssetDto {
  // IT assets part 1 (answer 2712): a category from the company list, by id (or by its name, for older callers).
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 40)
  category?: string | null;

  @trim()
  @IsString()
  @Length(1, 150)
  name!: string;

  @trim()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,59}$/, { message: 'tag uses letters, digits, dot, dash, slash or underscore' })
  tag!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serial?: string | null;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @IsOptional()
  @IsUUID()
  locationId?: string | null;

  @IsOptional()
  @Matches(ISO)
  purchasedOn?: string | null;

  @IsOptional()
  @Matches(MONEY)
  cost?: string | null;

  @IsOptional()
  @IsIn(['in_stock', 'in_repair', 'retired', 'lost'])
  status?: 'in_stock' | 'in_repair' | 'retired' | 'lost';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  maker?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  invoiceNumber?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  warrantyMonths?: number | null;

  /** IT assets part 3 (answer 2716): the IT and Admin supplier (null: none; left out: unchanged). */
  @IsOptional()
  @IsUUID()
  supplierId?: string | null;

  @IsOptional()
  @IsInt()
  version?: number;
}

/** Settings 2.8 (answer 2712): one asset category. */
export class AssetCategoryDto {
  @trim()
  @IsString()
  @Length(2, 40)
  @Matches(/^[^<>]*$/, { message: 'leave out < and >' })
  name!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(40)
  @Matches(/^[^<>]*$/, { message: 'leave out < and >' })
  trackedBy?: string | null;

  @IsOptional()
  @Matches(MONEY)
  defaultRecovery?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  usefulLifeYears?: number | null;

  // Answer 2720: an optional tag pattern, PREFIX-[YEAR-]0042.
  @IsOptional()
  @Matches(/^[A-Za-z0-9]{1,12}$/, { message: 'tagPrefix is 1 to 12 letters or digits' })
  tagPrefix?: string | null;

  @IsOptional()
  @IsBoolean()
  tagYear?: boolean;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(8)
  tagDigits?: number;

  // Answer 2713: straight line over the useful life (default), or declining balance at a yearly rate (0.01 to 99.99 %).
  @IsOptional()
  @IsIn(['straight_line', 'declining'])
  depreciationMethod?: 'straight_line' | 'declining';

  @IsOptional()
  @Matches(/^(?!0+(\.0+)?$)\d{1,2}(\.\d{1,2})?$/, { message: 'depreciationRate is a yearly percentage above 0 and below 100' })
  depreciationRate?: string | null;

  @IsOptional()
  @IsInt()
  version?: number;
}

export class IssueAssetDto {
  @IsUUID()
  employeeId!: string;

  @Matches(ISO)
  issuedOn!: string;

  @trim()
  @IsString()
  @Length(2, 200)
  condition!: string;
}

export class ReturnAssetDto {
  @Matches(ISO)
  returnedOn!: string;

  @trim()
  @IsString()
  @Length(2, 200)
  condition!: string;

  @IsIn(['in_stock', 'in_repair', 'lost'])
  status!: 'in_stock' | 'in_repair' | 'lost';

  /** Damage or loss charged to a leaver: a recovery line on their F&F (signs off the clearance item with it). */
  @IsOptional()
  @Matches(MONEY)
  recoveryAmount?: string | null;
}

export class ManualStepDto {
  @trim()
  @IsString()
  @Length(3, 500)
  note!: string;
}

export class SettledOutsideDto {
  @Matches(ISO)
  settledOn!: string;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

// ---- Lifecycle batch 6e ----

export class RehireDto {
  @IsObject()
  overrides!: Record<string, { value: string; reason?: string | null }>;

  @IsInt()
  version!: number;
}

export class FamilyContactDto {
  @IsUUID()
  userId!: string;
}

export class BuddyDto {
  @IsOptional()
  @IsUUID()
  employeeId!: string | null;

  @IsInt()
  version!: number;
}

export class TouchpointDto {
  @trim()
  @IsString()
  @Length(2, 120)
  title!: string;

  @Matches(ISO)
  on!: string;
}

export class BatchDto {
  @trim()
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsUUID()
  legalEntityId!: string;

  @Matches(ISO)
  joiningOn!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TouchpointDto)
  touchpoints?: TouchpointDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  /** PPL-14: email each member waiting to join their new day (when the day moves). */
  @IsOptional()
  @IsBoolean()
  notify?: boolean;

  @IsOptional()
  @IsInt()
  version?: number;
}

export class BatchMembersDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  preboardingIds!: string[];
}

export class PayeeDto {
  @IsIn(['nominee', 'legal_heir'])
  kind!: 'nominee' | 'legal_heir';

  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @trim()
  @IsString()
  @Length(2, 40)
  relation!: string;

  @Matches(MONEY)
  sharePercent!: string;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsUUID()
  documentId?: string | null;
}

export class PayeesDto {
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => PayeeDto)
  payees!: PayeeDto[];
}

export class AbscondingDto {
  @IsUUID()
  employeeId!: string;

  @Matches(ISO)
  lastPresentOn!: string;
}

export class StopDto {
  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;

  @IsInt()
  version!: number;
}

export class VersionDto {
  @IsInt()
  version!: number;
}

export class DispatchDto {
  @trim()
  @IsString()
  @Length(3, 60)
  ref!: string;

  @IsInt()
  version!: number;
}

export class ContractDto {
  @IsIn(['set', 'extend', 'convert'])
  action!: 'set' | 'extend' | 'convert';

  @IsOptional()
  @Matches(ISO)
  contractEndOn?: string | null;

  @IsOptional()
  @IsUUID()
  employmentTypeId?: string | null;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class IrPermissionDto {
  @IsUUID()
  legalEntityId!: string;

  @IsIn(['retrenchment', 'layoff', 'closure'])
  kind!: 'retrenchment' | 'layoff' | 'closure';

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  workersAffected!: number;

  @trim()
  @IsString()
  @Length(3, 2000)
  reasons!: string;

  @Matches(ISO)
  appliedOn!: string;

  @trim()
  @IsString()
  @Length(2, 200)
  authority!: string;
}

export class IrDecisionDto {
  @IsIn(['granted', 'deemed', 'refused'])
  status!: 'granted' | 'deemed' | 'refused';

  @Matches(ISO)
  decidedOn!: string;

  @IsOptional()
  @IsUUID()
  orderDocumentId?: string | null;

  /** The government order number of a grant, e.g. "L-42011/12/2026-IR(M)" (founder 2 Nov 2026). Optional. */
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 60, { message: 'The order number is 1 to 60 characters.' })
  @Matches(/^[A-Za-z0-9][A-Za-z0-9 ./()&,:_-]*$/, { message: 'The order number has letters, digits, spaces and . / ( ) - & , : _ only.' })
  orderNumber?: string;

  @IsInt()
  version!: number;
}

export class ClosureDto {
  @Matches(ISO)
  lwd!: string;

  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class VrsSchemeDto {
  @trim()
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @Matches(ISO)
  opensOn!: string;

  @Matches(ISO)
  closesOn!: string;

  @IsInt()
  @Min(18)
  @Max(70)
  minAge!: number;

  @IsInt()
  @Min(0)
  @Max(45)
  minServiceYears!: number;
}

export class VrsApplyDto {
  @IsUUID()
  schemeId!: string;

  @Matches(ISO)
  requestedLwd!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reasonText?: string | null;
}

/** Answer 3308 (8): the exits list by status (open by default; withdrawn and not accepted too), exit type and year of the last day. */
export class ExitListDto extends EntityFilterDto {
  @IsOptional()
  @IsIn(['open', 'left', 'withdrawn', 'rejected', 'all'])
  status?: 'open' | 'left' | 'withdrawn' | 'rejected' | 'all';

  @IsOptional()
  @IsIn(EXIT_TYPES)
  exitType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}

/** Answer 3308 (3): the next exit interview form version (the form is checked by the shared forms engine). */
export class InterviewFormDto {
  @IsObject()
  form!: Record<string, unknown>;

  @trim()
  @IsString()
  @Length(1, 1000)
  intro!: string;

  @trim()
  @IsString()
  @Length(1, 1000)
  thanks!: string;

  @IsInt()
  @Min(1)
  basedOn!: number;
}

/** Answer 3308 (6): a resignation HR received by email or on paper, with the letter already uploaded as the person's document. */
export class RecordResignationDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['email', 'paper'])
  receivedVia!: 'email' | 'paper';

  @Matches(ISO)
  receivedOn!: string;

  @IsUUID()
  documentId!: string;

  @trim()
  @IsString()
  @Length(2, 40)
  reasonCode!: string;

  // Answer 3328: formatted text, as the employee's own note; the service checks 3..1,000 on the words.
  @trim()
  @IsString()
  @Length(3, 100_000)
  reasonText!: string;

  @IsOptional()
  @Matches(ISO)
  requestedLwd?: string | null;
}
