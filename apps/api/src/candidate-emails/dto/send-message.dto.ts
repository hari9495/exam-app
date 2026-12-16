import { IsOptional, IsString, MaxLength } from 'class-validator';
import { EmailBody } from '../candidate-email-render';

export class SendMessageDto {
  @IsOptional() @IsString() templateId?: string | null;
  @IsString() @MaxLength(300) subject!: string;
  @IsString() @EmailBody(8000) body!: string;
  @IsOptional() @IsString() senderAddressId?: string;
}
