import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator';

export class StartAttemptDto {
  @IsOptional()
  @IsString()
  deviceFingerprint?: string;

  @IsOptional()
  @IsBoolean()
  consent?: boolean;

  /** The consentHash the page was shown with; Start refuses with CONSENT_CHANGED when the text has changed since, or when it is missing on a monitored test. */
  @IsOptional()
  @Matches(/^[0-9a-f]{64}$/)
  consentHash?: string;
}
