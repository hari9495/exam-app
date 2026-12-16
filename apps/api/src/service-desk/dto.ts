import { MODULE_IDS } from '../org-structure/modules';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

// Service Desk inputs (M14 §12.1). Every body is whitelisted by the global ValidationPipe (forbidNonWhitelisted), so
// fields the system owns (number, kind, system state, billing class, sensitive, version bumps) can never be sent in.

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const lower = () => Transform(({ value }) => (Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/^\./, '') : v)) : value));
const Text = (min: number, max: number) => (target: object, key: string) => {
  trim()(target, key);
  IsString()(target, key);
  MinLength(min)(target, key);
  MaxLength(max)(target, key);
};

export const DESK_KINDS = ['hr', 'it', 'admin', 'facilities', 'finance', 'legal', 'security', 'customer_support', 'custom'] as const;
export const DESK_ROLES = ['agent', 'lead', 'admin', 'collaborator'] as const;
export const SYSTEM_STATES = ['new', 'open', 'pending', 'on_hold', 'solved', 'closed'] as const;
export const TYPE_KINDS = ['incident', 'request', 'question', 'change', 'problem'] as const;
/** Answer 1931: change and problem tickets live on IT desks only and are raised through Changes and Problems, never the portal. */
export const ITSM_KINDS: readonly string[] = ['change', 'problem'];
export const METHODS = ['manual', 'round_robin', 'load'] as const;
export const TIERS = ['L1', 'L2', 'L3'] as const;
const TAG = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,39}$/u;

// ---------------------------------------------------------------------------------------------- desks (SD-1.01)

export class CreateDeskDto {
  @Text(1, 100)
  name!: string;

  /** Short key, also the default number prefix (IT → IT-1001). */
  @Matches(/^[A-Z][A-Z0-9]{1,9}$/, { message: 'The desk key is 2 to 10 capital letters or digits, starting with a letter' })
  key!: string;

  /** D8 / D11: chosen once. customer_support is a Customer support desk; every other kind an Employee help desk. */
  @IsIn(DESK_KINDS)
  kind!: (typeof DESK_KINDS)[number];
}

/** The at-risk points a desk may choose (founder 3 Nov 2026): a clock is at risk once this share of its target is used. */
export const AT_RISK_CHOICES = [50, 60, 70, 80, 90];

export class UpdateDeskDto {
  @IsInt()
  version!: number;

  @IsOptional()
  @Text(1, 100)
  name?: string;

  @IsOptional()
  @IsIn(['standard', 'restricted'])
  privacy?: 'standard' | 'restricted';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  calendarId?: string | null;

  @IsOptional()
  @Matches(/^[A-Z0-9][A-Z0-9-]{0,11}$/, { message: 'The prefix is capital letters, digits and dashes (up to 12)' })
  numberPrefix?: string;

  @IsOptional()
  @Matches(/^[A-Z0-9-]{0,12}$/, { message: 'The suffix is capital letters, digits and dashes (up to 12)' })
  numberSuffix?: string;

  /** US-G-214: the next number may only go up, so numbers stay unique. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999999999)
  nextNumber?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ArrayUnique()
  @lower()
  @Matches(/^[a-z0-9]{1,10}$/, { each: true, message: 'File types are extensions like pdf or docx' })
  attachmentTypes?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(25)
  attachmentMaxMb?: number;

  @IsOptional()
  @IsBoolean()
  vipRaisesPriority?: boolean;

  @IsOptional()
  @IsIn(['active', 'archived'])
  status?: 'active' | 'archived';

  /** YX-SD-11: resolving needs a resolution code and note. */
  @IsOptional()
  @IsBoolean()
  resolutionRequired?: boolean;

  /** YX-SD-10 / US-G-008: days after resolving in which the requester may reopen. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  reopenWindowDays?: number;

  @IsOptional()
  @IsBoolean()
  requesterCanReopen?: boolean;

  /** Days after resolving with no reply before the ticket closes by itself; null = never. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(90)
  autoCloseDays?: number | null;

  /** Batch F GLPI 4 (answer 2571): chase a requester who does not answer. */
  @IsOptional()
  @IsBoolean()
  chaseEnabled?: boolean;

  /** Reminders at most (0 to 10), one a business day. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  chaseMax?: number;

  /** Business days with no reply before the ticket is solved (1 to 30, more than the reminders). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  chaseSolveDays?: number;

  /** Minutes a new ticket waits for its best-matched agent before routing falls back (0: at once). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  routingWaitMinutes?: number;

  /** HLP-05b: a clock is at risk once this share (%) of its target is used. */
  @ValidateIf((_, v) => v !== undefined) // null is refused, not skipped
  @IsIn(AT_RISK_CHOICES, { message: 'The at-risk point is 50, 60, 70, 80 or 90 %.' })
  atRiskPercent?: number;

  /** Answer 1643: the preset reasons a requester may pick after the stars; empty asks for none. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12, { message: 'Keep to 12 reasons.' })
  @ArrayUnique((x: string) => x.trim().toLowerCase(), { message: 'Each reason only once.' })
  @IsString({ each: true })
  @MinLength(2, { each: true, message: 'A reason needs at least 2 letters.' })
  @MaxLength(40, { each: true, message: 'Keep a reason to 40 letters.' })
  ratingReasons?: string[];

  /** Answer 1646: what the help centre and portal say while the desk is closed; {opens} becomes the next opening time. */
  @IsOptional()
  @Text(2, 300)
  closedMessage?: string;
}

export class AddMemberDto {
  @IsUUID()
  userId!: string;

  @IsIn(DESK_ROLES)
  role!: (typeof DESK_ROLES)[number];

  @IsOptional()
  @IsIn(TIERS)
  tier?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  skills?: string[];
}

export class GroupDto {
  @Text(1, 100)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(TIERS)
  tier?: string | null;

  @IsIn(METHODS)
  assignmentMethod!: (typeof METHODS)[number];

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  maxOpenPerAgent?: number | null;

  /** GLPI 7 (answer 2719): the team's cost of an hour of ticket work, in rupees (null: not costed). */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^\d{1,8}(\.\d{1,2})?$/, { message: 'The hourly rate is in rupees, e.g. 650.' })
  hourlyRate?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  /** Replaces the group's members; each must hold a seat on the desk. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  memberIds?: string[];
}

export class CategoryDto {
  @Text(1, 100)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @IsBoolean()
  sensitive?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  defaultGroupId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(4)
  defaultPriority?: number | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  /** SD-2.25: skills an agent needs for tickets in this category (routing tries them first). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Matches(/^[a-z0-9][a-z0-9 _-]{0,39}$/, { each: true, message: 'A skill is a short lower-case word, for example network.' })
  skills?: string[];

  /** Batch F item 33 (answer 2573): who answers tickets of this category. */
  @IsOptional()
  @IsIn(['desk', 'manager', 'owner'])
  answeredBy?: 'desk' | 'manager' | 'owner';

  /** T2-G 44 (answer 2745): the module the category is about; with answeredBy 'owner' its named owner answers. */
  @IsOptional()
  @IsIn([...MODULE_IDS, null])
  module?: string | null;
}

/** Batch F GLPI 10 (answer 2574): a desk set-up file to import; dryRun says what would happen and writes nothing. */
export class DeskImportDto {
  @IsObject()
  file!: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

/** Batch F item 33: the manager's answer to a question from their team; `solve` marks it solved. */
export class ManagerAnswerDto {
  /** Plain or formatted (answer 3328); the service checks 20,000 on the words. */
  @Text(1, 100_000)
  text!: string;

  @IsOptional()
  @IsBoolean()
  solve?: boolean;
}

export class TicketTypeDto {
  @Text(1, 60)
  name!: string;

  @IsIn(TYPE_KINDS)
  kind!: (typeof TYPE_KINDS)[number];

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

export class UpdateTicketTypeDto {
  @IsOptional()
  @Text(1, 60)
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

export class StatusDto {
  @Text(1, 60)
  label!: string;

  @IsIn(SYSTEM_STATES)
  systemState!: (typeof SYSTEM_STATES)[number];

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  ticketTypeId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}

/** A label's system state never changes (reports read it); only the words, order and on / off. */
export class UpdateStatusDto {
  @IsOptional()
  @Text(1, 60)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class MatrixCellDto {
  @IsInt()
  @Min(1)
  @Max(4)
  impact!: number;

  @IsInt()
  @Min(1)
  @Max(4)
  urgency!: number;

  @IsInt()
  @Min(1)
  @Max(4)
  priority!: number;
}

export class MatrixDto {
  @IsArray()
  @ArrayMaxSize(16)
  @ValidateNested({ each: true })
  @Type(() => MatrixCellDto)
  cells!: MatrixCellDto[];
}

export class CannedResponseDto {
  @Text(1, 100)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  bodyHtml!: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ScenarioActionsDto {
  @IsOptional()
  @IsUUID()
  statusId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @IsOptional()
  @IsUUID()
  groupId?: string;

  /** 'me' (whoever runs it), a user id, or null to unassign. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^(me|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/)
  assignee?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Matches(TAG, { each: true })
  addTags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  reply?: string;
}

export class ScenarioDto {
  @Text(1, 100)
  name!: string;

  @ValidateNested()
  @Type(() => ScenarioActionsDto)
  actions!: ScenarioActionsDto;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class VipDto {
  @IsBoolean()
  vip!: boolean;

  @IsOptional()
  @Text(0, 200)
  note?: string;

  /** The contact's saved language (WhatsApp / SMS / chat tickets use it before guessing); null clears it. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^[a-z]{2,3}$/, { message: 'Use a language code such as en, hi or ta.' })
  language?: string | null;
}

export class SearchQueryDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AgentStatusDto {
  @IsIn(['available', 'away', 'busy', 'offline'])
  status!: 'available' | 'away' | 'busy' | 'offline';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  awayUntil?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(1439)
  shiftStartMinute?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(1440)
  shiftEndMinute?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  shiftDays?: number[];

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(64)
  shiftTimeZone?: string | null;
}

// ---------------------------------------------------------------------------------------------- calendars (SD-1.02)

export class HoursDto {
  @IsInt()
  @Min(1)
  @Max(7)
  weekday!: number;

  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @IsInt()
  @Min(1)
  @Max(1440)
  endMinute!: number;
}

export class HolidayDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  on!: string;

  @Text(1, 100)
  name!: string;

  @IsOptional()
  @IsBoolean()
  halfDay?: boolean;
}

export class CalendarDto {
  @Text(1, 100)
  name!: string;

  @IsString()
  @MaxLength(64)
  timeZone!: string;

  @IsArray()
  @ArrayMaxSize(70)
  @ValidateNested({ each: true })
  @Type(() => HoursDto)
  hours!: HoursDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => HolidayDto)
  holidays?: HolidayDto[];
}

export class UpdateCalendarDto {
  @IsInt()
  version!: number;

  /** On a half-day holiday this half of the working day stays open (founder decision 8 Oct 2026). */
  @IsOptional()
  @IsIn(['first', 'second'])
  halfDayOpenHalf?: 'first' | 'second';

  @IsOptional()
  @Text(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;
}

/** New weekly hours from a date (today or later); the hours before stay as they were (§5.6). */
export class CalendarHoursDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  effectiveFrom!: string;

  @IsArray()
  @ArrayMaxSize(70)
  @ValidateNested({ each: true })
  @Type(() => HoursDto)
  hours!: HoursDto[];
}

// ---------------------------------------------------------------------------------------------- tickets (SD-1.03 …)

export class RaiseTicketDto {
  @IsUUID()
  deskId!: string;

  @IsOptional()
  @IsUUID()
  typeId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @Text(1, 200)
  subject!: string;

  /** Plain text, or formatted text from the YukthiX box (answer 3328); the service checks 20,000 on the words. */
  @Text(1, 100_000)
  description!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  impact?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  urgency?: number;

  @IsOptional()
  @IsBoolean()
  private?: boolean;

  /** US-G-004: raised for someone else (needs request.raise_on_behalf for that person). */
  @IsOptional()
  @IsUUID()
  requestedForPersonId?: string;

  /** US-B-100: the screen the in-app help drawer was opened on (shown to the agent). */
  @IsOptional()
  @Matches(/^[\w\-./ ]{1,100}$/, { message: 'Screen name is not valid' })
  screen?: string;

  /** Answer 1647: the help article the person was reading when they raised it. */
  @IsOptional()
  @IsUUID()
  originArticleId?: string;

  /** Answer 1647: the knowledge search they made before raising it. */
  @IsOptional()
  @Text(1, 200)
  originQuery?: string;

  /** Answer 1662: "Which device?" on an IT desk: one of the devices assigned to the person (checked in the service). */
  @IsOptional()
  @IsUUID()
  assetId?: string;

  /** ITSM answer 2057: on an IT desk, the application it is about (optional). */
  @IsOptional()
  @IsUUID()
  appId?: string;

  /** SD-2.25: the language the person writes in (ISO 639, e.g. hi, ta); routing prefers agents who speak it. */
  @IsOptional()
  @Matches(/^[a-z]{2,3}$/, { message: 'Use a language code such as en, hi or ta.' })
  language?: string;

  /** Answer 1842: the desk's fields everyone sees, by key (checked by the forms engine). */
  @IsOptional()
  @IsObject()
  fields?: Record<string, unknown>;

  /** Answer 1911: the building (a company location) and an area of it, on a facilities ticket. */
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsUUID()
  areaId?: string;
}

export class AgentCreateTicketDto {
  @IsUUID()
  deskId!: string;

  @IsUUID()
  requesterPersonId!: string;

  @IsOptional()
  @IsUUID()
  requestedForPersonId?: string;

  @IsOptional()
  @IsUUID()
  typeId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @Text(1, 200)
  subject!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100000)
  bodyHtml!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  impact?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  urgency?: number;

  @IsOptional()
  @IsBoolean()
  private?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @Matches(TAG, { each: true })
  tags?: string[];

  @IsOptional()
  @IsIn(['agent', 'api'])
  channel?: 'agent' | 'api';
}

export class UpdateTicketDto {
  @IsInt()
  version!: number;

  @IsOptional()
  @Text(1, 200)
  subject?: string;

  @IsOptional()
  @IsUUID()
  statusId?: string;

  /** YX-SD-03: setting the priority by hand needs a reason. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @ValidateIf((o) => o.priority !== undefined)
  @Text(3, 300)
  priorityReason?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  impact?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  urgency?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  groupId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @Matches(TAG, { each: true })
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  private?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Text(1, 40)
  resolutionCode?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Text(1, 2000)
  resolutionNote?: string | null;
}

export class AssignDto {
  /** A user with an agent seat on the desk, or null to unassign. */
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  userId!: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  groupId?: string | null;
}

export class ConvertDto {
  @IsUUID()
  typeId!: string;

  @IsOptional()
  @Text(3, 300)
  reason?: string;
}

export class MessageDto {
  @IsIn(['reply', 'note'])
  kind!: 'reply' | 'note';

  @IsString()
  @MinLength(1)
  @MaxLength(100000)
  bodyHtml!: string;

  /** Colleagues on this desk to notify (notes only). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  mentions?: string[];

  /** Files already uploaded to this ticket by you, sent with this message. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  attachmentIds?: string[];

  /** Optional status to set in the same step ("Send and wait on requester"). */
  @IsOptional()
  @IsUUID()
  statusId?: string;
}

export class EditNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100000)
  bodyHtml!: string;
}

export class RequesterReplyDto {
  @Text(1, 20000)
  text!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  attachmentIds?: string[];
}

export class WatcherDto {
  @IsOptional()
  @IsUUID()
  personId?: string;

  /** Requesters add a colleague by email. */
  @IsOptional()
  @trim()
  @IsEmail()
  @MaxLength(320)
  email?: string;
}

export class CollaboratorDto {
  @IsUUID()
  userId!: string;
}

/** GLPI 7 (answer 2719): a fixed or material cost on an IT ticket. */
export class CostLineDto {
  @IsIn(['fixed', 'material'])
  kind!: 'fixed' | 'material';

  @Text(2, 200)
  description!: string;

  @Matches(/^\d{1,10}(\.\d{1,2})?$/, { message: 'The amount is in rupees, e.g. 4500 or 4500.50.' })
  amount!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  costOn?: string;
}

export class ItBudgetYearDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}

/** GLPI 7 (answer 2719): a department's IT budget for a financial year (April's year). */
export class ItBudgetDto {
  @IsUUID()
  departmentId!: string;

  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @Matches(/^\d{1,12}(\.\d{1,2})?$/, { message: 'The budget is in rupees, e.g. 500000.' })
  amount!: string;
}

export class TimeEntryDto {
  @IsInt()
  @Min(1)
  @Max(1440)
  minutes!: number;

  @IsOptional()
  @Text(0, 500)
  note?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  workedOn?: string;
}

export class VersionDto {
  @IsInt()
  version!: number;
}

export class PresenceDto {
  @IsBoolean()
  typing!: boolean;
}

// ---------------------------------------------------------------------------------------------- lists (SD-1.07)

export const SORTS = ['updated_desc', 'created_desc', 'created_asc', 'priority_asc', 'number_desc'] as const;
const csv = () => Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((v) => v.trim()).filter(Boolean) : value));

/** The filters a list, board, saved view and CSV export share. */
export const SATISFACTION = ['low', 'neutral', 'high', 'none'] as const;

export class TicketFiltersDto {
  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  deskIds?: string[];

  @IsOptional()
  @csv()
  @IsArray()
  @IsIn(SYSTEM_STATES, { each: true })
  states?: string[];

  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  statusIds?: string[];

  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(4)
  @Transform(({ value }) => (Array.isArray(value) ? value.map(Number) : value))
  @IsInt({ each: true })
  priorities?: number[];

  /** me, none, or a user id. */
  @IsOptional()
  @Matches(/^(me|none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/)
  assignee?: string;

  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  groupIds?: string[];

  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  categoryIds?: string[];

  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(10)
  @Matches(TAG, { each: true })
  tags?: string[];

  @IsOptional()
  @Transform(({ value }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value))
  @IsBoolean()
  vip?: boolean;

  /** US-G-009: snoozed tickets leave my list until they wake; 'show' keeps them, 'only' lists just them. */
  @IsOptional()
  @IsIn(['show', 'only'])
  snoozed?: 'show' | 'only';

  /** T2-F 77 (answer 2890): the requester's rating after closing: low (1-2), neutral (3), high (4-5), none (not rated). */
  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(4)
  @IsIn(SATISFACTION, { each: true })
  satisfaction?: (typeof SATISFACTION)[number][];

  /** Breaching soon: a response target missed or due within 4 hours. */
  @IsOptional()
  @Transform(({ value }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value))
  @IsBoolean()
  breaching?: boolean;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  search?: string;

  /** HLP-02 "Raised" filter: from and to are days (yyyy-mm-dd, India time), both included. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  createdFrom?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  createdTo?: string;

  /** Answers 1641, 1650: one of the desks' own fields (by key) and the values it may have (any of them). */
  @IsOptional()
  @Matches(/^[a-z][a-z0-9_]{0,39}$/)
  fieldKey?: string;

  @IsOptional()
  @csv()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  fieldValues?: string[];
}

export class TicketListQueryDto extends TicketFiltersDto {
  @IsOptional()
  @IsUUID()
  viewId?: string;

  @IsOptional()
  @IsIn(SORTS)
  sort?: (typeof SORTS)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  /** Opaque cursor from the previous page. */
  @IsOptional()
  @Matches(/^[0-9]{1,6}$/)
  cursor?: string;
}

export class ViewDto {
  @Text(1, 60)
  name!: string;

  @IsOptional()
  @IsUUID()
  deskId?: string;

  /** Shared with everyone on the desk (team leads). */
  @IsOptional()
  @IsBoolean()
  shared?: boolean;

  @ValidateNested()
  @Type(() => TicketFiltersDto)
  filters!: TicketFiltersDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsIn(['number', 'subject', 'requester', 'desk', 'type', 'category', 'priority', 'status', 'assignee', 'group', 'tags', 'updated', 'created'], { each: true })
  columns?: string[];

  @IsOptional()
  @IsIn(SORTS)
  sort?: (typeof SORTS)[number];

  @IsOptional()
  @IsIn(['list', 'board'])
  layout?: 'list' | 'board';
}

export class BulkActionDto {
  @IsOptional()
  @IsUUID()
  statusId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @IsOptional()
  @Text(3, 300)
  priorityReason?: string;

  /** 'me', a user id, or null to unassign. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^(me|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/)
  assignee?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Matches(TAG, { each: true })
  addTags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @Matches(TAG, { each: true })
  removeTags?: string[];

  @IsOptional()
  @IsUUID()
  scenarioId?: string;
}

export class BulkDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ticketIds!: string[];

  @ValidateNested()
  @Type(() => BulkActionDto)
  action!: BulkActionDto;
}

// ------------------------------------------------------------------------------------------ batch 2 (SD-1.09 to SD-1.17)

export const LINK_KINDS = ['related', 'blocks', 'caused_by', 'tracked_by', 'fixes'] as const;
export const TASK_STATES = ['open', 'in_progress', 'done', 'cancelled'] as const;

export class LinkDto {
  @IsUUID()
  ticketId!: string;

  @IsIn(LINK_KINDS)
  kind!: (typeof LINK_KINDS)[number];
}

export class MergeDto {
  @IsUUID()
  intoTicketId!: string;

  @IsInt()
  version!: number;
}

export class SplitDto {
  /** A reply the requester already saw (theirs or an agent reply); internal notes are never split out. */
  @IsOptional()
  @IsUUID()
  messageId?: string;

  @Text(1, 200)
  subject!: string;

  @IsOptional()
  @Text(1, 20000)
  text?: string;
}

export class ParentDto {
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  parentId!: string | null;
}

export class SideConversationDto {
  @IsIn(['note_thread', 'child_ticket'])
  channel!: 'note_thread' | 'child_ticket';

  @Text(1, 200)
  subject!: string;

  @IsOptional()
  @Text(1, 200)
  withWhom?: string;

  @IsString()
  @MaxLength(200000)
  bodyHtml!: string;

  /** child_ticket: the desk of the other team, and optionally its type and category. */
  @IsOptional()
  @IsUUID()
  deskId?: string;

  @IsOptional()
  @IsUUID()
  typeId?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;
}

export class SideMessageDto {
  @IsString()
  @MaxLength(200000)
  bodyHtml!: string;
}

export class TaskDto {
  @Text(1, 200)
  title!: string;

  @IsOptional()
  @Text(0, 2000)
  note?: string;

  @IsOptional()
  @IsUUID()
  assigneeUserId?: string;

  @IsOptional()
  @IsUUID()
  groupId?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsBoolean()
  checklist?: boolean;
}

export class StandaloneTaskDto extends TaskDto {
  @IsUUID()
  deskId!: string;
}

export class UpdateTaskDto {
  @IsInt()
  version!: number;

  @IsOptional()
  @Text(1, 200)
  title?: string;

  @IsOptional()
  @Text(0, 2000)
  note?: string;

  @IsOptional()
  @IsIn(TASK_STATES)
  state?: (typeof TASK_STATES)[number];

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assigneeUserId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  dueAt?: string | null;
}

export class TemplateDefaultsDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  groupId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];
}

export class TemplateDto {
  @Text(1, 100)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  ticketTypeId?: string | null;

  @ValidateNested()
  @Type(() => TemplateDefaultsDto)
  defaults!: TemplateDefaultsDto;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
  checklist!: string[];

  /** Answer 1935: a standard change from this template skips approval (its type must be a change type). */
  @IsOptional()
  @IsBoolean()
  preApproved?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ResolutionCodeDto {
  @Matches(/^[a-z0-9][a-z0-9_]{0,39}$/, { message: 'A code is lower-case letters, digits and _ (up to 40)' })
  code!: string;

  @Text(1, 100)
  label!: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ResolveDto {
  @IsInt()
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  resolutionCode?: string;

  @IsOptional()
  @Text(0, 2000)
  resolutionNote?: string;

  /** US-G-220: the message every ticket linked to this tracker gets when it is solved. */
  @IsOptional()
  @IsString()
  @MaxLength(100_000) // the words are checked to 20,000 by the service (answer 3328)
  linkedReplyHtml?: string;
}

export class EscalateDto {
  @IsIn(TIERS)
  tier!: (typeof TIERS)[number];

  @IsOptional()
  @IsUUID()
  groupId?: string;

  @Text(3, 500)
  reason!: string;
}

export class TrackerDto {
  @IsBoolean()
  tracker!: boolean;
}

export class ReminderDto {
  @IsDateString()
  remindAt!: string;

  @IsOptional()
  @Text(0, 300)
  note?: string;

  @IsOptional()
  @IsUUID()
  ticketId?: string;
}

export class SnoozeDto {
  @IsDateString()
  until!: string;
}

export class RangeQueryDto {
  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;
}

export class MonthQueryDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Month as YYYY-MM' })
  month!: string;
}

export class ReasonDto {
  @Text(3, 500)
  reason!: string;
}

export class LinkPersonDto {
  @IsUUID()
  intoPersonId!: string;
}

export class ReadsQueryDto {
  @IsUUID()
  ticketId!: string;
}

// ---- SLA (SD-1.14 to SD-1.17) ----

export const SLA_METRIC_LIST = ['assign', 'first_response', 'next_response', 'resolution', 'group', 'group_response', 'task'] as const;
export const MILESTONE_ACTION_LIST = ['notify_assignee', 'notify_group_leads', 'notify_desk_leads', 'raise_priority', 'move_to_group'] as const;

export class MilestoneActionDto {
  @IsIn(MILESTONE_ACTION_LIST)
  type!: (typeof MILESTONE_ACTION_LIST)[number];

  @IsOptional()
  @IsUUID()
  groupId?: string;
}

export class MilestoneDto {
  @IsInt()
  @Min(1)
  @Max(1000)
  percent!: number;

  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => MilestoneActionDto)
  actions!: MilestoneActionDto[];
}

export class SlaTargetDto {
  @IsIn(SLA_METRIC_LIST)
  metric!: (typeof SLA_METRIC_LIST)[number];

  /** Minutes for P1, P2, P3, P4 (null = no target for that priority). */
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @Transform(({ value }) => value)
  minutes!: (number | null)[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => MilestoneDto)
  milestones?: MilestoneDto[];
}

export class ScopeRuleDto {
  @IsIn(['priority', 'category', 'type', 'kind', 'channel', 'group', 'vip', 'tag', 'plan', 'product', 'account'])
  field!: 'priority' | 'category' | 'type' | 'kind' | 'channel' | 'group' | 'vip' | 'tag' | 'plan' | 'product' | 'account';

  @IsIn(['in', 'not_in'])
  op!: 'in' | 'not_in';

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  values!: string[];
}

export class ScopeDto {
  @IsIn(['all', 'any'])
  match!: 'all' | 'any';

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ScopeRuleDto)
  rules!: ScopeRuleDto[];
}

export class SlaVersionDto {
  /** From when the new version applies (now or later); open tickets keep the version they started with. */
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ValidateNested()
  @Type(() => ScopeDto)
  scope!: ScopeDto;

  @IsIn(['desk', 'calendar', 'requester_location'])
  calendarSource!: 'desk' | 'calendar' | 'requester_location';

  @IsOptional()
  @IsUUID()
  calendarId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SlaTargetDto)
  targets!: SlaTargetDto[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(['new', 'open', 'pending', 'on_hold'], { each: true })
  pauseStates?: string[];

  @IsOptional()
  @IsIn(['keep', 'retroactive'])
  recount?: 'keep' | 'retroactive';
}

export class SlaPolicyDto extends SlaVersionDto {
  @Text(1, 100)
  name!: string;

  @IsIn(['sla', 'ola'])
  kind!: 'sla' | 'ola';

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class UpdateSlaPolicyDto {
  @IsInt()
  version!: number;

  @IsOptional()
  @Text(1, 100)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ComplianceTargetDto {
  @IsIn(SLA_METRIC_LIST)
  metric!: (typeof SLA_METRIC_LIST)[number];

  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(4)
  priority!: number | null;

  @IsInt()
  @Min(1)
  @Max(100)
  targetPercent!: number;
}

export class ComplianceTargetsDto {
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ComplianceTargetDto)
  targets!: ComplianceTargetDto[];
}

/** ITSM answer 2057: the business application an IT ticket is about; null clears it. */
export class TicketAppDto {
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  appId!: string | null;
}

/** Answer 1661: the device an IT ticket is about; null clears it. */
export class TicketDeviceDto {
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  assetId!: string | null;
}

/** Answers 1641, 1650: one of a desk's own ticket fields (the set is checked by the forms engine in the service). */
export class TicketFieldDto {
  /** Set once, when the field is made. */
  @IsOptional()
  @Matches(/^[a-z][a-z0-9_]{0,39}$/, { message: 'A field key is lower-case letters, digits and _ (up to 40), starting with a letter.' })
  key?: string;

  @Text(1, 100)
  label!: string;

  @IsIn(['text', 'number', 'date', 'choice'], { message: 'A field is text, a number, a date or a drop-down.' })
  fieldType!: 'text' | 'number' | 'date' | 'choice';

  /** null: every ticket of the desk; else one ticket type of it. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  ticketTypeId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  options?: { value: string; label: string }[];

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(/^[a-z][a-z0-9_]{0,39}$/)
  dependsOn?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsObject()
  optionsBy?: Record<string, string[]> | null;

  @IsOptional()
  @IsIn(['all', 'agents', 'leads'], { message: 'A field shows to everyone, to the desk staff only, or to team leads only.' })
  visibility?: 'all' | 'agents' | 'leads';

  /** Answer 1843: the ticket cannot be solved until this field has a value. */
  @IsOptional()
  @IsBoolean()
  requiredToSolve?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsInt()
  version?: number;
}

/** Answers 1641, 1650: changed field values of one ticket, by key; null clears one. */
export class TicketFieldValuesDto {
  @IsObject()
  values!: Record<string, string | number | null>;
}
