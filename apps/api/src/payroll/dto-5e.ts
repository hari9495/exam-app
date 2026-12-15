import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDefined, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { ConfirmationDto } from './dto';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const TAX_YEAR = /^\d{4}-\d{2}$/;

export class OtherIncomeDto {
  @IsIn(['interest', 'rent', 'other'])
  kind!: 'interest' | 'rent' | 'other';

  @Matches(MONEY)
  amount!: string;
}

export class WorkspacePatchDto {
  @IsOptional()
  @IsIn(['new', 'old'])
  regime?: 'new' | 'old';

  @IsOptional()
  @IsIn(['resident', 'non_resident'])
  residentialStatus?: 'resident' | 'non_resident';

  /** A tax residency certificate's last day (DTAA claims). */
  @IsOptional()
  @Matches(DATE)
  trcValidTo?: string | null;

  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  dtaaCountry?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => OtherIncomeDto)
  otherIncome?: OtherIncomeDto[];
}

export const LANDLORD_RELATIONSHIPS = ['not_related', 'parent', 'spouse', 'child', 'sibling', 'other_relative'] as const;

export class DeclarationLineDto {
  @Matches(/^[a-z0-9_]{2,30}$/)
  subjectKey!: string;

  /** The year's amount; for rent (hra) the monthly rent. */
  @Matches(MONEY)
  amount!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  landlordName?: string;

  @IsOptional()
  @trim()
  @Matches(/^[A-Z0-9]{10}$/)
  landlordPan?: string;

  /** H15: how the employee is related to the landlord (Form No. 124). */
  @IsOptional()
  @IsIn(LANDLORD_RELATIONSHIPS)
  landlordRelationship?: (typeof LANDLORD_RELATIONSHIPS)[number];

  @IsOptional()
  @Matches(MONTH)
  rentFrom?: string;

  @IsOptional()
  @Matches(MONTH)
  rentTo?: string;

  @IsOptional()
  @IsBoolean()
  metro?: boolean;

  /** Answer 3276: the rented house's city; the 50% metro share is worked out from it (the tick is the fallback). */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(60)
  rentCity?: string;
}

/** PAY-41 what-if on the regime comparison: worked out by the tax engine, never saved as declarations. */
export class RegimeWhatIfDto {
  /** Monthly rent for the whole tax year (0: no rent). */
  @IsOptional()
  @Matches(MONEY)
  rentMonthly?: string;

  /** Home loan interest for the year (0: none). */
  @IsOptional()
  @Matches(MONEY)
  homeLoanInterest?: string;

  @IsOptional()
  @IsBoolean()
  metro?: boolean;
}

export class DeclarationsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DeclarationLineDto)
  lines!: DeclarationLineDto[];
}

export class ProofDecisionDto {
  @IsIn(['approve', 'partly', 'reject'])
  decision!: 'approve' | 'partly' | 'reject';

  @IsOptional()
  @Matches(MONEY)
  amount?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  comment?: string;
}

/** Answer 3305 (3): remind these people to send their tax proofs. */
export class ProofReminderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  workspaceIds!: string[];
}

export class ProofQueueDto {
  @IsOptional()
  @IsIn(['pending', 'approved', 'partly', 'rejected'])
  status?: string;
}

/** Form 12B fields sent with the file (multipart, so all text); the service checks them with plain messages. */
export class Form12bDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  employerName?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(20)
  employerTan?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(20)
  gross?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(20)
  exemptions?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(20)
  tds?: string;
}

export class Form12bQueueDto {
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';
}

export class Form12bDecisionDto {
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @IsOptional()
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  comment?: string;
}

/** Founder answer 2: a residential-status change, sent with the TRC (multipart, field `file`) for payroll to approve. */
export class ResidencyRequestDto {
  @IsIn(['resident', 'non_resident'])
  residentialStatus!: 'resident' | 'non_resident';

  /** The TRC's last day (non-resident). */
  @IsOptional()
  @Matches(DATE)
  trcValidTo?: string;

  /** The treaty country, if relief is claimed (ISO 3166 alpha-2). */
  @IsOptional()
  @trim()
  @Matches(/^[A-Z]{2}$/)
  dtaaCountry?: string;

  /** "true" once Form 10F is filed on the income-tax portal (multipart sends text). */
  @IsOptional()
  @IsIn(['true', 'false'])
  form10fFiled?: 'true' | 'false';
}

/** Founder answer 3: after the cut-off, ask HR to change the regime, with a reason. */
export class RegimeRequestDto {
  @IsIn(['new', 'old'])
  regime!: 'new' | 'old';

  @trim()
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;
}

export class RegimeOverrideDto {
  @IsIn(['new', 'old'])
  regime!: 'new' | 'old';

  @trim()
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;
}

export class PanStatusDto {
  @IsIn(['operative', 'inoperative'])
  status!: 'operative' | 'inoperative';

  @trim()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class WorkspaceListDto {
  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class PerquisiteDto {
  @IsUUID()
  employeeId!: string;

  @Matches(TAX_YEAR)
  taxYear!: string;

  @IsIn(['car', 'accommodation', 'loan', 'esop', 'other'])
  kind!: 'car' | 'accommodation' | 'loan' | 'esop' | 'other';

  @Matches(MONEY)
  annualValue!: string;

  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  description!: string;
}

export class CertificateListDto {
  @IsUUID()
  entityId!: string;

  @Matches(TAX_YEAR)
  taxYear!: string;
}

export class CertificateDto {
  @IsUUID()
  employeeId!: string;

  @Matches(TAX_YEAR)
  taxYear!: string;
}

export class IssueCertificateDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => ConfirmationDto)
  confirmation!: ConfirmationDto;
}

/** E1 (batch H part 2): HR opens or locks a window early, or goes back to the company dates; a reason each time. */
export class TaxWindowActionDto {
  @IsUUID()
  legalEntityId!: string;

  @IsIn(['declarations', 'proofs'])
  window!: 'declarations' | 'proofs';

  @IsIn(['open', 'lock', 'dates'])
  action!: 'open' | 'lock' | 'dates';

  @trim()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

