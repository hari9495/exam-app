import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { BLOCK_KINDS, FONT_SIZES, HIGHLIGHTS, SAFE_LINK, TEXT_COLOURS, type Block } from './docx';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const bool = () => Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value));
const LETTER_TYPE = /^[a-z][a-z0-9_]{1,39}$/;

export class TemplateUploadDto {
  @Matches(LETTER_TYPE, { message: 'letterType is lower-case letters, digits and _' })
  letterType!: string;

  @trim()
  @IsString()
  @Length(1, 100)
  name!: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @bool()
  @IsBoolean()
  requiresApproval!: boolean;

  @bool()
  @IsBoolean()
  personSigns!: boolean;

  @IsOptional()
  @bool()
  @IsBoolean()
  companyDsc?: boolean;

  /** A person holds one issued letter of this type; another is refused unless it is a correction. */
  @IsOptional()
  @bool()
  @IsBoolean()
  onePerPerson?: boolean;

  /** PPL-29 "Use suggestion": JSON {"unknown": "known field"}; the server renames them in the file, then checks it. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  fixes?: string;
}

/** PPL-29 test render: a real person instead of the sample data (the issuer's own checks apply). */
export class TemplatePreviewQueryDto {
  @IsOptional()
  @IsUUID()
  personId?: string;
}

export class StarterLetterDto {
  @Matches(LETTER_TYPE)
  letterType!: string;
}

/** PPL-31: an employee's own certificate. The words go on the letter only through its merge fields (escaped, never parsed). */
const PLAIN = /^[^\p{Cc}]*$/u;
export class MyCertificateDto {
  @Matches(LETTER_TYPE)
  letterType!: string;

  @trim()
  @IsString()
  @Length(2, 80)
  @Matches(PLAIN, { message: 'purpose is plain text on one line' })
  purpose!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(160)
  @Matches(PLAIN, { message: 'addressedTo is plain text on one line' })
  addressedTo?: string;
}

export class SignatoryDto {
  @IsUUID()
  legalEntityId!: string;

  @IsUUID()
  userId!: string;

  @trim()
  @IsString()
  @Length(2, 100)
  title!: string;
}

export class LetterPreviewDto {
  @Matches(LETTER_TYPE)
  letterType!: string;

  @IsUUID()
  personId!: string;

  @IsOptional()
  @IsUUID()
  signatoryId?: string | null;

  /** PPL-28: the template version HR picked; the server checks it is active, of this type and for the person's entity. */
  @IsOptional()
  @IsUUID()
  templateId?: string;
}

/** Answer 3327: an extra signer named at issue, in the template's order (the role label comes from the template). */
export class CosignerDto {
  @IsString()
  @Length(2, 150)
  name!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @Matches(/^\+?[0-9 ]{8,16}$/, { message: 'Enter the mobile number with its country code, digits only.' })
  mobile?: string | null;
}

/** Answer 3327: the template's extra signers' roles, in signing order (none to switch them off). */
export class CosignerRolesDto {
  @IsArray()
  @ArrayMaxSize(2)
  @IsString({ each: true })
  @Length(2, 60, { each: true })
  roles!: string[];
}

export class CosignSignDto {
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit code.' })
  code!: string;

  @IsBoolean()
  accept!: boolean;
}

export class IssueLetterDto extends LetterPreviewDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => CosignerDto)
  cosigners?: CosignerDto[];

  @IsOptional()
  @IsIn(['preboarding', 'employment', 'exit_case'])
  subjectType?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsOptional()
  @IsUUID()
  supersedesId?: string | null;
}

export class LetterFileQueryDto {
  @IsOptional()
  @IsIn(['letter', 'acceptance', 'paper'])
  which?: 'letter' | 'acceptance' | 'paper';
}

/** The joining and alumni portals: the letter and its accepted copy only (a paper-signed copy stays with HR). */
export class PortalLetterFileQueryDto {
  @IsOptional()
  @IsIn(['letter', 'acceptance'])
  which?: 'letter' | 'acceptance';
}

export class SignLetterDto {
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit code.' })
  code!: string;

  @IsBoolean()
  accept!: boolean;

  @IsOptional()
  @IsBoolean()
  disclosureAccepted?: boolean;
}

// ---- Lifecycle batch 6e: the editor tab (PPL-29) and the bulk wizard (PPL-28) ----

/** A run of the letter editor: marks, colours and sizes from the editor's presets only, links https or mailto only. */
export class ComposeRunDto {
  @IsString()
  @MaxLength(2000)
  text!: string;

  @IsOptional()
  @IsBoolean()
  bold?: boolean;

  @IsOptional()
  @IsBoolean()
  italic?: boolean;

  @IsOptional()
  @IsBoolean()
  underline?: boolean;

  @IsOptional()
  @IsBoolean()
  strike?: boolean;

  @IsOptional()
  @IsIn(TEXT_COLOURS, { message: `Text colour must be one of the editor's colours: ${TEXT_COLOURS.join(', ')}.` })
  color?: string;

  @IsOptional()
  @IsIn(Object.keys(HIGHLIGHTS), { message: `Highlight must be one of the editor's highlights: ${Object.keys(HIGHLIGHTS).join(', ')}.` })
  highlight?: string;

  @IsOptional()
  @IsIn(FONT_SIZES, { message: `Font size must be one of ${FONT_SIZES.join(', ')} points.` })
  size?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Matches(SAFE_LINK, { message: 'A link must start with https:// or mailto:.' })
  link?: string;
}

export class ComposeParagraphDto {
  @IsOptional()
  @IsIn(BLOCK_KINDS, { message: `A paragraph is one of: ${BLOCK_KINDS.join(', ')}.` })
  kind?: Block['kind'];

  /** List items only: 0 to 3. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  level?: number;

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ComposeRunDto)
  runs!: ComposeRunDto[];
}

export class ComposeTemplateDto {
  @Matches(LETTER_TYPE)
  letterType!: string;

  @IsString()
  @Length(2, 100)
  name!: string;

  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @IsBoolean()
  requiresApproval!: boolean;

  @IsBoolean()
  personSigns!: boolean;

  @IsOptional()
  @IsBoolean()
  onePerPerson?: boolean;

  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => ComposeParagraphDto)
  paragraphs!: ComposeParagraphDto[];
}

/** PPL-28 bulk issue: who gets the letter. "no_appointment": current employees with no appointment letter in YukthiX. */
export class BulkLetterCheckDto {
  @IsUUID()
  templateId!: string;

  @IsIn(['people', 'no_appointment'])
  source!: 'people' | 'no_appointment';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  personIds?: string[];
}

export class BulkLetterDto extends BulkLetterCheckDto {
  /** The typed confirmation, "ISSUE 38 LETTERS": the server counts the 38 again. */
  @IsString()
  @MaxLength(40)
  confirm!: string;
}

/** PPL-15: why HR discards a drafted letter (kept for the audit). */
/** Answer 3325 (2): the new accept-by date of a letter waiting for acceptance. */
export class ExtendLetterDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'acceptBy is a date (YYYY-MM-DD)' })
  acceptBy!: string;
}

export class DiscardLetterDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
