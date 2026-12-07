import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { CALC_UNITS } from './calc-metrics';
import { CalcMetricsService } from './calc-metrics.service';
import { METRIC_KEYS } from './metric-rules';

export class MetricDraftDto {
  @IsString() @Length(2, 80) name!: string;
  /** Checked by the one formula parser (metric keys, numbers, + − × ÷, brackets). */
  @IsString() @Length(1, 300) formula!: string;
  @IsIn(CALC_UNITS as string[]) unit!: string;
  @IsOptional() @IsString() @Length(0, 500) description?: string;
  @IsOptional() @IsIn(['Internal', 'Confidential']) sensitivity?: 'Internal' | 'Confidential';
  @IsOptional() @IsUUID() ownerUserId?: string;
}
export class MetricUpdateDto extends MetricDraftDto {
  @IsInt() @Min(1) version!: number;
}
export class MetricPreviewDto {
  @IsString() @Length(1, 300) formula!: string;
  @IsIn(CALC_UNITS as string[]) unit!: string;
}
export class MetricVersionDto {
  @IsInt() @Min(1) version!: number;
}
export class MetricPublishDto extends MetricVersionDto {
  @IsOptional() @IsString() @Length(0, 200) note?: string;
}
export class MetricRejectDto extends MetricVersionDto {
  @IsString() @Length(2, 500) reason!: string;
}

// Report builder part 4 (ANL-07): the metric catalogue for anyone holding a metric key; calculated metrics added and
// published by holders of analytics.metrics.manage (the service checks it, refuses acting and support sessions, and
// asks a second person for Confidential ones).
@Controller('metrics/definitions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission(...METRIC_KEYS)
export class CalcMetricsController {
  constructor(private readonly calc: CalcMetricsService) {}

  @Get()
  catalogue(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.calc.catalogue(ctx, req.user as ScopeUser);
  }

  @Post('preview')
  @HttpCode(200)
  preview(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() body: MetricPreviewDto) {
    return this.calc.preview(ctx, req.user as ScopeUser, body);
  }

  @Post()
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() body: MetricDraftDto) {
    return this.calc.create(ctx, req.user as ScopeUser, body);
  }

  @Patch(':id')
  update(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: MetricUpdateDto) {
    return this.calc.update(ctx, req.user as ScopeUser, id, body);
  }

  @Post(':id/publish')
  @HttpCode(200)
  publish(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: MetricPublishDto) {
    return this.calc.publish(ctx, req.user as ScopeUser, id, body);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: MetricVersionDto) {
    return this.calc.approve(ctx, req.user as ScopeUser, id, body);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: MetricRejectDto) {
    return this.calc.reject(ctx, req.user as ScopeUser, id, body);
  }

  @Post(':id/retire')
  @HttpCode(200)
  retire(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: MetricVersionDto) {
    return this.calc.retire(ctx, req.user as ScopeUser, id, body);
  }
}
