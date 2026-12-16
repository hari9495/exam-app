import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Batch G2 item 74: one survey question. */
export class SurveyQuestionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  id!: string;

  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  text!: string;

  @IsIn(['enps', 'rating', 'single', 'multiple', 'text'])
  kind!: 'enps' | 'rating' | 'single' | 'multiple' | 'text';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  options?: string[];

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(60)
  theme?: string;
}

export class SurveyDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  name!: string;

  @IsIn(['engagement', 'pulse', 'enps', 'onboarding', 'exit'])
  type!: 'engagement' | 'pulse' | 'enps' | 'onboarding' | 'exit';

  @IsBoolean()
  anonymous!: boolean;

  @IsInt()
  @Min(3)
  @Max(10)
  minGroup!: number;

  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => SurveyQuestionDto)
  questions!: SurveyQuestionDto[];

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  locationIds!: string[];

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  departmentIds!: string[];

  /** T2-G 42: the company's groups (any of them). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  groupIds?: string[];

  @IsDateString({ strict: true })
  opensOn!: string;

  @IsDateString({ strict: true })
  closesOn!: string;

  @IsBoolean()
  remind!: boolean;

  /** Answer 2664: repeat every month or quarter (each run its own survey). */
  @IsOptional()
  @IsIn(['none', 'monthly', 'quarterly'])
  repeat?: 'none' | 'monthly' | 'quarterly';

  /** Answer 2664: onboarding and exit surveys invite people as they reach the event. */
  @IsOptional()
  @IsBoolean()
  autoInvite?: boolean;

  /** Onboarding: days after joining (0 to 365). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  autoAfterDays?: number;
}

export class AnswersDto {
  @IsObject()
  answers!: Record<string, string | number | string[]>;
}

export class ActionItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  id!: string;

  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(300)
  action!: string;

  @IsDateString({ strict: true })
  dueOn!: string;

  @IsBoolean()
  done!: boolean;
}

export class ActionPlanDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  focus!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  focusScore?: string;

  @IsIn(['draft', 'shared', 'completed'])
  status!: 'draft' | 'shared' | 'completed';

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ActionItemDto)
  items!: ActionItemDto[];
}

export class ResultsQueryDto {
  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

/** Batch G2 item 75: a vote on a poll (the option's place, 0 to 4). */
export class VoteDto {
  @IsInt()
  @Min(0)
  @Max(4)
  option!: number;
}

/** Batch G2 item 76: my own celebration choices. */
export class CelebrationPrefsDto {
  @IsBoolean()
  birthday!: boolean;

  @IsBoolean()
  anniversary!: boolean;

  @IsBoolean()
  newJoiner!: boolean;
}

/** Batch G2 item 100: an update to a space. */
/** Answer 3319 (1): when and where an event is, its seat limit and the day replies close. */
export class EventDto {
  @IsDateString({ strict: true })
  startsAt!: string;

  @IsOptional()
  @IsDateString({ strict: true })
  endsAt?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  venue?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  seats?: number;

  @IsOptional()
  @IsDateString({ strict: true })
  replyBy?: string;
}

export class PostDto {
  @IsUUID()
  spaceId!: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  body!: string;

  /** Batch G2 item 75: a poll asks the body as its question, with 2 to 5 options, closing on a day. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(100, { each: true })
  options?: string[];

  @IsOptional()
  @IsDateString({ strict: true })
  closesOn?: string;

  /** Answer 3319 (1): an event: the body says what it is. */
  @IsOptional()
  @ValidateNested()
  @Type(() => EventDto)
  event?: EventDto;
}

/** Answer 3319 (3) and (4): an idea (with a title) or a question (without). */
export class AskDto {
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  title?: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  body!: string;

  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;
}

/** HR's status and reply. */
export class AskRespondDto {
  @IsIn(['new', 'under_review', 'planned', 'done', 'not_now', 'answered'])
  status!: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  reply?: string;
}

export class AskModerateDto {
  @IsIn(['publish', 'hide'])
  action!: 'publish' | 'hide';
}

/** Answer 3319 (4): a session's title, what it is about, and the days questions are open. */
export class QaSessionDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  title!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  about?: string;

  @IsDateString({ strict: true })
  opensOn!: string;

  @IsDateString({ strict: true })
  closesOn!: string;
}

/** Answer 3319 (5): ask for an interest group. */
export class GroupRequestDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  about?: string;
}

export class GroupDecisionDto {
  @IsIn(['approve', 'decline'])
  decision!: 'approve' | 'decline';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

/** Answer 3319 (1): Going, Maybe or Not going. */
export class RsvpDto {
  @IsIn(['going', 'maybe', 'not_going'])
  answer!: 'going' | 'maybe' | 'not_going';
}

/** Batch G2 item 73: thank 1 to 20 colleagues for a company value, with an optional badge. */
export class KudosDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  to!: string[];

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  value!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(80)
  badge?: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  message!: string;
}

export class KudosQueryDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(80)
  value?: string;
}

export class PeopleQueryDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class CommentDto {
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class FeedQueryDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string;
}

export class ModerateDto {
  @IsIn(['approve', 'restore', 'hide', 'delete', 'warn'])
  action!: 'approve' | 'restore' | 'hide' | 'delete' | 'warn';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class SpaceApprovalDto {
  @IsBoolean()
  approval!: boolean;
}

/** Batch G2 item 12: who an announcement goes to (both empty = everyone). */
export class AudienceDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  locationIds!: string[];

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  departmentIds!: string[];

  /** T2-G 42 (answer 2745): the company's groups (any of them), together with the location and department lists. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  groupIds?: string[];
}

export class AnnouncementDto extends AudienceDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body!: string;

  /** Also by email (the title and a link only). In-app is always on. */
  @IsBoolean()
  email!: boolean;

  @IsBoolean()
  ackRequired!: boolean;

  @IsOptional()
  @IsDateString({ strict: true })
  ackDueOn?: string;

  @IsBoolean()
  pinned!: boolean;

  /** Answer 3324 (4): the last day it stays pinned (YYYY-MM-DD); left out, it stays pinned until removed. */
  @IsOptional()
  @IsDateString({ strict: true })
  pinnedUntil?: string;

  /** Later publishing (an ISO time); left out to publish now. */
  @IsOptional()
  @IsDateString()
  publishAt?: string;
}
