import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

// Performance batch PM1 request bodies (M06-BUILD-DESIGN §19 "Set-up").

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export class LevelDto {
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(100)
  value!: number;

  @trim()
  @IsString()
  @Length(1, 60)
  label!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  description?: string | null;
}

export class BandDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  fromScore!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  toScore!: number;

  @trim()
  @IsString()
  @Length(1, 60)
  label!: string;
}

export class ScaleDto {
  @trim()
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(100)
  min!: number;

  @IsInt()
  @Min(1)
  @Max(100)
  max!: number;

  @IsIn([1, 0.5])
  step!: number;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(41)
  @ValidateNested({ each: true })
  @Type(() => LevelDto)
  levels!: LevelDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => BandDto)
  bands!: BandDto[];

  @IsOptional()
  @IsInt()
  version?: number;
}

export class QuestionDto {
  @trim()
  @IsString()
  @Length(3, 500)
  text!: string;

  @IsIn(['rating', 'text', 'both'])
  answer!: 'rating' | 'text' | 'both';

  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

export class SectionDto {
  @IsIn(['goals', 'competencies', 'values', 'questions', 'overall'])
  kind!: 'goals' | 'competencies' | 'values' | 'questions' | 'overall';

  @trim()
  @IsString()
  @Length(2, 100)
  title!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weight!: number;

  @IsBoolean()
  rated!: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @IsIn(['self', 'manager', 'peer', 'skip'], { each: true })
  whoAnswers!: ('self' | 'manager' | 'peer' | 'skip')[];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => QuestionDto)
  questions!: QuestionDto[];
}

export class TemplateDto {
  @trim()
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsIn(['annual', 'half_yearly', 'quarterly', 'project', 'probation'])
  kind!: 'annual' | 'half_yearly' | 'quarterly' | 'project' | 'probation';

  @IsUUID()
  scaleId!: string;

  @IsIn(['weighted', 'manager_overall'])
  scoring!: 'weighted' | 'manager_overall';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => SectionDto)
  sections!: SectionDto[];

  @IsOptional()
  @IsInt()
  version?: number;
}

export class VersionDto {
  @IsInt()
  version!: number;
}

export class RoleLevelDto {
  @IsUUID()
  designationId!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  level!: number;

  @Matches(ISO)
  validFrom!: string;
}

export class CompetencyDto {
  @trim()
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsIn(['core', 'functional', 'leadership'])
  group!: 'core' | 'functional' | 'leadership';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CompetencyLevelDto)
  levels!: CompetencyLevelDto[];

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => RoleLevelDto)
  roles!: RoleLevelDto[];

  /** PRF-14: the question-bank tag used as the skills test; null takes it off, left out keeps it. */
  @IsOptional()
  @IsUUID()
  questionTagId?: string | null;

  @IsOptional()
  @IsInt()
  version?: number;
}

/** PRF-14 Import: the CSV file's text (the page reads the file; at most 256 KB). */
export class CompetencyImportDto {
  @IsString()
  @Length(1, 256 * 1024)
  csv!: string;
}

export class CompetencyLevelDto {
  @trim()
  @IsString()
  @Length(2, 80)
  label!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  behaviours?: string | null;
}

export class SkillDto {
  @trim()
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsIn(['domain', 'skill', 'sub_skill'])
  kind!: 'domain' | 'skill' | 'sub_skill';

  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}

export class MergeDto {
  @IsUUID()
  intoId!: string;
}

// ------------------------------------------------------------------------------------------ PM2: goals (§19 "Goals")

export class GoalPeriodDto {
  @trim()
  @IsString()
  @Length(2, 80)
  name!: string;

  @Matches(ISO)
  fromOn!: string;

  @Matches(ISO)
  toOn!: string;
}

export class KeyResultDto {
  @trim()
  @IsString()
  @Length(2, 200)
  title!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(20)
  unit?: string | null;

  @IsIn(['up', 'down', 'hit'])
  direction!: 'up' | 'down' | 'hit';

  @IsNumber({ maxDecimalPlaces: 4 })
  start!: number;

  @IsNumber({ maxDecimalPlaces: 4 })
  target!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  weight?: number;
}

export class GoalDto {
  @IsUUID()
  periodId!: string;

  @IsIn(['person', 'team', 'company'])
  ownerType!: 'person' | 'team' | 'company';

  /** A team goal belongs to a department; a person goal to the person writing it (managers cascade to reports). */
  @IsOptional()
  @IsUUID()
  ownerDepartmentId?: string | null;

  @IsOptional()
  @IsUUID()
  parentGoalId?: string | null;

  @IsIn(['okr', 'kpi'])
  kind!: 'okr' | 'kpi';

  @trim()
  @IsString()
  @Length(3, 200)
  title!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 1,000 on save
  description?: string | null;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weight!: number;

  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => KeyResultDto)
  keyResults!: KeyResultDto[];

  /** Changing an active goal: why (the manager approves it, §7.3). */
  @IsOptional()
  @trim()
  @IsString()
  @Length(3, 500)
  reason?: string;

  @IsOptional()
  @IsInt()
  version?: number;
}

export class SubmitGoalsDto {
  @IsUUID()
  periodId!: string;
}

export class CheckinValueDto {
  @IsUUID()
  keyResultId!: string;

  @IsNumber({ maxDecimalPlaces: 4 })
  value!: number;
}

export class CheckinDto {
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CheckinValueDto)
  values!: CheckinValueDto[];

  /** Only for a goal without key results (a KPI with a typed value). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  progress?: number;

  @IsIn(['on_track', 'at_risk', 'off_track'])
  confidence!: 'on_track' | 'at_risk' | 'off_track';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 1,000 on save
  note?: string | null;
}

export class CascadeDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  employeeIds!: string[];
}

export class DropDto {
  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class GoalListDto {
  @IsUUID()
  period!: string;

  @IsOptional()
  @IsIn(['mine', 'team', 'company', 'employee'])
  view?: 'mine' | 'team' | 'company' | 'employee';

  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class PeriodQueryDto {
  @IsUUID()
  period!: string;
}

/** Batch F item 32 (answer 2577): a private note about a colleague (1 to 1,000 characters). */
export class PersonNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;
}

export class NewPersonNoteDto extends PersonNoteDto {
  @IsUUID()
  employeeId!: string;
}

export class PersonNotesQueryDto {
  @IsUUID()
  employeeId!: string;
}

/** Batch F item 30: remind a person of my team to add, or to update, their goals. */
export class GoalRemindDto {
  @IsUUID()
  period!: string;

  @IsIn(['no_goals', 'not_updated'])
  kind!: 'no_goals' | 'not_updated';
}

// ------------------------------------------------------------------------------------------ PM3: feedback and 1:1s (§19)

export class FeedbackDto {
  @IsUUID()
  toEmployeeId!: string;

  // 3306 (3): one of the company's categories (perf.feedback.kinds), checked by the service.
  @trim()
  @IsString()
  @Length(2, 40)
  kind!: string;

  @trim()
  @IsString()
  @Length(3, 100000) // rich text (answer 3328): the words are checked (3 to 2,000) on save
  text!: string;

  @IsOptional()
  @IsIn(['private', 'recipient_only', 'with_hr'])
  visibility?: 'private' | 'recipient_only' | 'with_hr';

  @IsOptional()
  @IsUUID()
  goalId?: string | null;

  /** Answering a request for feedback. */
  @IsOptional()
  @IsUUID()
  requestId?: string | null;

  /** 3306 (2): given anonymously, when the company allows it. */
  @IsOptional()
  @IsBoolean()
  anonymous?: boolean;
}

export class FeedbackListDto {
  @IsOptional()
  @IsIn(['received', 'given', 'team'])
  view?: 'received' | 'given' | 'team';
}

export class FeedbackRequestDto {
  @IsUUID()
  aboutEmployeeId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  askedEmployeeIds!: string[];

  @trim()
  @IsString()
  @Length(3, 500)
  question!: string;

  @IsOptional()
  @Matches(ISO)
  dueOn?: string | null;
}

export class SealDto {
  @trim()
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class OneOnOneDto {
  @IsUUID()
  withEmployeeId!: string;

  @Matches(ISO)
  on!: string;

  /** PRF-11: repeats every 7, 14 or 30 days; null or absent = one-off. */
  @IsOptional()
  @IsIn([7, 14, 30])
  cadenceDays?: number | null;
}

export class OneOnOneUpdateDto {
  @IsOptional()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 10,000 on save
  sharedNotes?: string | null;

  @IsOptional()
  @IsIn(['planned', 'held', 'cancelled'])
  status?: 'planned' | 'held' | 'cancelled';

  @IsOptional()
  @Matches(ISO)
  on?: string;

  @IsInt()
  version!: number;
}

export class AgendaDto {
  @trim()
  @IsString()
  @Length(2, 500)
  text!: string;
}

export class DoneDto {
  @IsBoolean()
  done!: boolean;
}

export class PrivateNoteDto {
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 10,000 on save
  text!: string;
}

export class ActionDto {
  @trim()
  @IsString()
  @Length(2, 500)
  text!: string;

  @IsUUID()
  ownerEmployeeId!: string;

  @IsOptional()
  @Matches(ISO)
  dueOn?: string | null;

  @IsOptional()
  @IsUUID()
  goalId?: string | null;
}

// ------------------------------------------------------------------------------------------ PRF-02 / PRF-03 (design wiring)

export class DecideGoalsDto {
  @IsUUID()
  employeeId!: string;

  @IsUUID()
  periodId!: string;

  @IsIn(['approve', 'send_back'])
  decision!: 'approve' | 'send_back';

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class SuggestParentDto {
  @IsUUID()
  parentGoalId!: string;
}

/** T2-C item 70 (answer 2843): a 1:1 agenda template: a name and 1 to 20 agenda lines. `company`: HR's company template. */
export class AgendaTemplateDto {
  @trim()
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(2, 500, { each: true })
  items!: string[];

  @IsOptional()
  @IsBoolean()
  company?: boolean;
}

export class FromTemplateDto {
  @IsUUID()
  templateId!: string;
}

/** T2-C item 71 (answer 2844): a goal template; empty department and designation = for everyone. */
export class GoalTemplateDto {
  @trim()
  @IsString()
  @Length(3, 200)
  title!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100000) // rich text (answer 3328): the words are capped at 1,000 on save
  description?: string | null;

  @IsIn(['okr', 'kpi'])
  kind!: 'okr' | 'kpi';

  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @Length(2, 200, { each: true })
  keyResults!: string[];

  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @IsOptional()
  @IsUUID()
  designationId?: string | null;
}

/** T2-C item 71: a CSV of goals for a period; `preview` checks it and saves nothing. */
export class GoalImportDto {
  @IsUUID()
  periodId!: string;

  @IsString()
  @MaxLength(262_144)
  csv!: string;

  @IsOptional()
  @IsBoolean()
  preview?: boolean;
}
