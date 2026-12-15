import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class AddFeedbackDto {
  // Rich text (answer 3328): the HTML may be longer; its words are capped at 5,000 characters on save.
  @IsOptional() @IsString() @MaxLength(100000) note?: string;
  @IsOptional() @IsInt() @Min(1) @Max(5) rating?: number;
  // Teammates @mentioned in the note (the picker supplies their user ids); each is validated
  // against the org before a notification is created.
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID(undefined, { each: true }) mentionedUserIds?: string[];
}
