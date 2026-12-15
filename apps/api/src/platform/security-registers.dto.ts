import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const PLAIN = { message: 'Write it without < or >.' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** YX-SECOPS-05: a vulnerability, recorded once triaged. */
export class VulnerabilityDto {
  @trim() @IsString() @MinLength(3) @MaxLength(200) @Matches(/^[^<>]*$/, PLAIN) title!: string;
  @IsIn(['critical', 'high', 'medium', 'low']) severity!: 'critical' | 'high' | 'medium' | 'low';
  @IsIn(['scan', 'pen_test', 'dependency', 'report', 'other']) source!: string;
}

/** Close one: fixed, or the risk accepted with a reason. */
export class VulnerabilityCloseDto {
  @IsIn(['fixed', 'accepted']) status!: 'fixed' | 'accepted';
  @IsOptional() @trim() @IsString() @MaxLength(1000) @Matches(/^[^<>]*$/, PLAIN) note?: string;
}

/** YX-SECOPS-09: a sub-processor, announced to every company at least 30 days before it is used. */
export class SubProcessorDto {
  @trim() @IsString() @MinLength(2) @MaxLength(120) @Matches(/^[^<>]*$/, PLAIN) name!: string;
  @trim() @IsString() @MinLength(3) @MaxLength(300) @Matches(/^[^<>]*$/, PLAIN) purpose!: string;
  @trim() @IsString() @MinLength(2) @MaxLength(120) @Matches(/^[^<>]*$/, PLAIN) location!: string;
  @trim() @IsString() @MinLength(3) @MaxLength(300) @Matches(/^[^<>]*$/, PLAIN) dataCategories!: string;
  @Matches(DAY) assessedOn!: string;
  @Matches(DAY) effectiveOn!: string;
}

export class SubProcessorRemoveDto {
  @Matches(DAY) removedOn!: string;
}
