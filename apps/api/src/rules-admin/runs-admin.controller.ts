import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OwnSessionGuard } from '../auth/own-session.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { RunsAdminService, type RunStatus } from './runs-admin.service';

export class RunLogQueryDto {
  @IsOptional()
  @IsIn(['Done', 'Failed', 'Stopped', 'Running', 'Waiting'])
  status?: RunStatus;

  @IsOptional()
  @IsUUID()
  ruleId?: string;
}

// Platform tools group 4 (PLT-59, PLT-60): the company's automation runs, for System admins, as the automations list.
@Controller('rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('org.settings.manage')
export class RunsAdminController {
  constructor(private readonly runs: RunsAdminService) {}

  @Get('runs')
  list(@CurrentTenant() ctx: TenantContext, @Query() q: RunLogQueryDto) {
    return this.runs.list(ctx, q);
  }

  @Get('runs/:id')
  detail(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.runs.detail(ctx, id);
  }

  /** The kill switch for all of them (never while acting for someone else). */
  @Post('automations/pause-all')
  @HttpCode(200)
  @UseGuards(OwnSessionGuard)
  pauseAll(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string) {
    return this.runs.pauseAll(ctx, userId);
  }
}
