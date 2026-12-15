import { IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class BypassProctoringDto {
  // Mandatory: an unexplained enforcement override on a hiring record is worse
  // than no override, because nobody can later tell why it was granted.
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  // W-022b: the same 10-character floor as every live-console action (pause, resume, end, unblock).
  @MinLength(10, { message: 'Give a reason of at least 10 characters.' })
  @Matches(/\S{2,}/, { message: 'Give a reason of at least 10 characters.' })
  reason!: string;
}
