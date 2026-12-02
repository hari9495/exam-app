import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { AutomationsAdminService } from './automations-admin.service';

export class AutomationStatusDto {
  @IsIn(['active', 'paused'])
  status!: 'active' | 'paused';

  @IsInt()
  @Min(1)
  version!: number;
}

// Platform tools group 3 (Settings 1.8 Policies, rules & automations): company-wide, for System admins.
@Controller('rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('org.settings.manage')
export class RulesAdminController {
  constructor(private readonly automations: AutomationsAdminService) {}

  // PLT-35: every module's automations.
  @Get('automations')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.automations.list(ctx);
  }

  @Get('automations/:id')
  detail(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.automations.detail(ctx, id);
  }

  @Post('automations/:id/dry-run')
  @HttpCode(200)
  dryRun(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.automations.dryRun(ctx, id);
  }

  @Post('automations/:id/status')
  @HttpCode(200)
  setStatus(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationStatusDto) {
    return this.automations.setStatus(ctx, userId, id, dto.version, dto.status);
  }
}
