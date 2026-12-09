import { IsIn, IsOptional, Matches } from 'class-validator';

export class ExportFormatQueryDto {
  @IsIn(['csv', 'xlsx', 'pdf'])
  format!: 'csv' | 'xlsx' | 'pdf';

  // W-022: the chosen people on the Results page ("Export" with rows ticked); the whitelist pipe refused it before.
  @IsOptional()
  @Matches(/^[0-9a-f-]{36}(,[0-9a-f-]{36}){0,499}$/i, { message: 'invitationIds must be a comma-separated list of ids' })
  invitationIds?: string;
}
