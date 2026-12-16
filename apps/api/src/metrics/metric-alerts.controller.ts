import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { ALERT_DAYS, ALERT_LIMITS, ALERT_OPERATORS, ALERT_PERIODS, type AlertDay, type AlertOperator, type AlertPeriod } from './alert-rules';
import { MetricAlertsService } from './metric-alerts.service';
import { METRIC_KEYS } from './metric-rules';

export class MetricAlertDto {
  @IsString() @Length(1, 100) name!: string;
  @IsString() @Matches(/^[a-z]+\.[a-z_]+$/) metric!: string;
  @IsIn(ALERT_PERIODS) period!: AlertPeriod;
  @IsIn(ALERT_OPERATORS) operator!: AlertOperator;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(-1_000_000_000) @Max(1_000_000_000) threshold!: number;
  @IsIn(ALERT_DAYS) checkDay!: AlertDay;
  @IsInt() @Min(0) @Max(23) checkHour!: number;
  @IsBoolean() onlyIfChanged!: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(ALERT_LIMITS.subscribers) @IsUUID('all', { each: true }) userIds?: string[];
}
export class UpdateMetricAlertDto extends MetricAlertDto {
  @IsBoolean() active!: boolean;
}

// Answers 3316 (1) and 3317 (4): metric alerts. Anyone with a metric key reads the rules on metrics they hold and
// subscribes themselves; setting, changing and ending rules needs analytics.metrics.manage (checked by the service).
@Controller('analytics/alerts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission(...METRIC_KEYS)
export class MetricAlertsController {
  constructor(private readonly alerts: MetricAlertsService) {}

  @Get()
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.alerts.list(ctx, req.user as ScopeUser);
  }

  @Post()
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() body: MetricAlertDto) {
    return this.alerts.create(ctx, req.user as ScopeUser, body);
  }

  @Put(':id')
  update(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateMetricAlertDto) {
    return this.alerts.update(ctx, req.user as ScopeUser, id, body);
  }

  @Delete(':id')
  remove(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.remove(ctx, req.user as ScopeUser, id);
  }

  @Post(':id/subscription')
  subscribe(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.subscribe(ctx, req.user as ScopeUser, id);
  }

  @Delete(':id/subscription')
  unsubscribe(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.unsubscribe(ctx, req.user as ScopeUser, id);
  }
}
