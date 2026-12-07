import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { METRIC_KEYS } from './metric-rules';
import { MetricsService } from './metrics.service';

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;

export class MetricSeriesDto {
  @IsString() @Matches(/^[a-z]+\.[a-z_]+$/) metric!: string;
  @IsOptional() @Matches(MONTH, { message: 'from is a month, for example 2026-04.' }) from?: string;
  @IsOptional() @Matches(MONTH, { message: 'to is a month, for example 2026-09.' }) to?: string;
  @IsOptional() @Matches(/^([a-z_]{2,20}|custom:[0-9a-f-]{36})$/) by?: string;
  /** One filter: `dim:value`. */
  @IsOptional() @IsString() @MaxLength(200) where?: string;
  @IsOptional() @IsIn(['none', 'last_year']) compare?: 'none' | 'last_year';
}

// Report builder part 1 (ANL-04 Metric explorer): governed metrics for whoever holds one of their keys, each run with
// the viewer's own scope and field access (the service refuses acting and support sessions).
@Controller('metrics')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission(...METRIC_KEYS)
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  catalogue(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.metrics.catalogue(ctx, req.user as ScopeUser);
  }

  @Get('series')
  series(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: MetricSeriesDto) {
    return this.metrics.series(ctx, req.user as ScopeUser, q);
  }
}
