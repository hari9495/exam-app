import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

// Expenses batch E2 request bodies (M05-BUILD-DESIGN §18 "Claims"). Amounts travel as decimal strings.

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const upper = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value));

export class ClaimDto {
  @trim()
  @IsString()
  @Length(2, 150)
  title!: string;

  /** Answer 3305 (6): on create, finance claims for this person, who has no login (company setting expense.claim.on_behalf). */
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  /** E4: the approved trip the claim belongs to (its advance settles the claim first). null unlinks it. */
  @IsOptional()
  @IsUUID()
  tripId?: string | null;

  /** E4: a paid standing imprest the claim settles. null unlinks it. */
  @IsOptional()
  @IsUUID()
  advanceId?: string | null;

  @IsOptional()
  @IsInt()
  version?: number;
}

export class MileageDto {
  @IsIn(['two_wheeler', 'car', 'ev_two_wheeler', 'ev_car', 'other'])
  vehicle!: string;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(5000)
  km!: number;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(120)
  from?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(120)
  to?: string;
}

export class MealsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  breakfast?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  lunch?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  dinner?: number;
}

export class PerDiemDto {
  @IsInt()
  @Min(0)
  @Max(60)
  fullDays!: number;

  @IsInt()
  @Min(0)
  @Max(2)
  partialDays!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => MealsDto)
  meals?: MealsDto;

  /** Answer 3303 (12): add the rate's supplement. */
  @IsOptional()
  @IsBoolean()
  supplement?: boolean;
}

export class GstDto {
  @IsOptional()
  @upper()
  @Matches(GSTIN, { message: 'The supplier GSTIN has 15 characters: state code, PAN, entity number, Z and a check character.' })
  supplierGstin?: string | null;

  @IsOptional()
  @upper()
  @IsString()
  @MaxLength(40)
  invoiceNo?: string | null;

  @IsOptional()
  @Matches(ISO)
  invoiceDate?: string | null;

  @IsOptional()
  @Matches(/^\d{2}$/)
  placeOfSupply?: string | null;

  @IsOptional()
  @Matches(MONEY)
  taxableValue?: string | null;

  @IsOptional()
  @Matches(MONEY)
  cgst?: string | null;

  @IsOptional()
  @Matches(MONEY)
  sgst?: string | null;

  @IsOptional()
  @Matches(MONEY)
  igst?: string | null;

  @IsOptional()
  @Matches(MONEY)
  cess?: string | null;

  @IsOptional()
  @upper()
  @Matches(GSTIN, { message: 'The billed-to GSTIN has 15 characters.' })
  billedToGstin?: string | null;
}

/** E5: a bill in another currency. The pay-currency amount is worked out from the rate (YX-EXP-14). */
export class LineFxDto {
  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @Matches(MONEY)
  amount!: string;

  /** The rate on the employee's card or bank statement (pay currency per unit); without it the company rate is used. */
  @IsOptional()
  @Matches(/^\d{1,10}(\.\d{1,8})?$/)
  rate?: string;
}

/** Keka ideas (2026-11): a spend saved for later (multipart: the fields as text, the receipt as `file`). */
export class ExpenseItemDto {
  /** Answer 2252: may be left out when a receipt is added; it is read from the receipt. */
  @IsOptional()
  @IsDateString({ strict: true })
  spentOn?: string;

  @IsOptional()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/, { message: 'Enter the amount, for example 1250 or 1250.50.' })
  amount?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  categoryCode?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  merchant?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;
}

export class ClaimItemsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  itemIds!: string[];
}

export class LineDto {
  @Matches(/^[a-z][a-z0-9_]{1,29}$/)
  categoryCode!: string;

  /** Projects P-5 (answer 1419): the project the spend is for (only when the company switched it on). */
  @IsOptional()
  @IsUUID()
  projectId?: string | null;

  /** Projects P-5 (answer 1419): re-bill this spend to the project's client. */
  @IsOptional()
  @IsBoolean()
  rebill?: boolean;

  @Matches(ISO)
  spentOn!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(120)
  merchant?: string | null;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(60)
  city?: string | null;

  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  country?: string;

  @IsIn(['personal', 'company_card', 'company_paid'])
  payMode!: 'personal' | 'company_card' | 'company_paid';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  /** Answer 3303 (8): who attended, when the category asks (names, up to 20). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  attendees?: string[];

  /** Spend lines: what the bill says. Mileage and per diem are worked out and never typed (YX-EXP-03). */
  @IsOptional()
  @Matches(MONEY)
  amount?: string;

  @IsOptional()
  @IsBoolean()
  selfDeclared?: boolean;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  justification?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => MileageDto)
  mileage?: MileageDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PerDiemDto)
  perDiem?: PerDiemDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => GstDto)
  gst?: GstDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => LineFxDto)
  fx?: LineFxDto;

  @IsOptional()
  @IsInt()
  version?: number;
}

export class SubmitDto {
  @IsInt()
  version!: number;
}

export class ApproveAmountDto {
  @Matches(MONEY)
  amount!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class DecideDto {
  @IsIn(['approve', 'reject', 'send_back'])
  decision!: 'approve' | 'reject' | 'send_back';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class FlagDto {
  @IsIn(['clear', 'confirm'])
  decision!: 'clear' | 'confirm';

  @trim()
  @IsString()
  @Length(3, 300)
  note!: string;
}

export class ListQueryDto {
  @IsOptional()
  @IsIn(['mine', 'approvals', 'review', 'scope', 'team'])
  view?: 'mine' | 'approvals' | 'review' | 'scope' | 'team';

  /** Team claims (round 2): the IST month the claims were sent, yyyy-mm; this month when left out. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Give the month as yyyy-mm, for example 2026-11.' })
  month?: string;

  /** The company chosen in the top bar (design audit step 2); personal views ignore it. */
  @IsOptional()
  @IsUUID()
  legalEntityId?: string;
}

const CLAIM_STATUSES = ['draft', 'submitted', 'sent_back', 'approved', 'partly_approved', 'rejected', 'withdrawn'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Batch E A7 (answer 2553): filters on my own claims; the status list is comma separated. */
export class MyClaimsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((x) => x.trim()).filter(Boolean) : value))
  @IsArray()
  @ArrayMaxSize(7)
  @IsIn(CLAIM_STATUSES, { each: true })
  status?: string[];

  @IsOptional()
  @Matches(DAY, { message: 'Give dates as yyyy-mm-dd.' })
  sentFrom?: string;

  @IsOptional()
  @Matches(DAY, { message: 'Give dates as yyyy-mm-dd.' })
  sentTo?: string;

  @IsOptional()
  @Matches(DAY, { message: 'Give dates as yyyy-mm-dd.' })
  paidFrom?: string;

  @IsOptional()
  @Matches(DAY, { message: 'Give dates as yyyy-mm-dd.' })
  paidTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
}

export class ReceiptQueryDto {
  @IsOptional()
  @IsUUID()
  lineId?: string;
}

/** Answer 3303 (13): the person's yes or no to WhatsApp updates for their claims. */
export class WhatsappOptInDto {
  @IsBoolean()
  optedIn!: boolean;
}

/** Answer 3313 (2): one part of an itemized bill: its own category, amount, GST and description. */
export class BillItemDto {
  @IsString()
  @Length(1, 40)
  categoryCode!: string;

  @Matches(MONEY, { message: 'Enter each amount, for example 450.00.' })
  amount!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  justification?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  attendees?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => GstDto)
  gst?: GstDto;
}

/** Answer 3313 (2): a bill split into its parts; the parts add up to the bill. */
export class ItemizeDto {
  @Matches(MONEY, { message: 'Enter the bill total, for example 2400.00.' })
  billTotal!: string;

  @IsArray()
  @ArrayMinSize(2, { message: 'Split the bill into at least two parts.' })
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => BillItemDto)
  items!: BillItemDto[];

  @IsOptional()
  @IsInt()
  version?: number;
}

/** Answer 3313 (3): rows from the grid; each is checked on its own as a line (a bad row never stops the rest). */
export class BulkLinesDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one row.' })
  @ArrayMaxSize(50, { message: 'Add up to 50 rows at a time.' })
  @IsObject({ each: true })
  lines!: Record<string, unknown>[];
}

