import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ArrayMaxSize, IsArray, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, MaxLength, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { DashboardsService } from './dashboards.service';
import { METRIC_KEYS } from './metric-rules';

export class CreateDashboardDto {
  @IsString() @Length(1, 100) name!: string;
  /** Checked widget by widget by parseWidgets. */
  @IsOptional() @IsArray() @ArrayMaxSize(24) widgets?: unknown[];
  @IsOptional() @IsObject() filters?: Record<string, unknown>;
}
export class UpdateDashboardDto {
  @IsInt() @Min(1) version!: number;
  @IsOptional() @IsString() @Length(1, 100) name?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(24) widgets?: unknown[];
  @IsOptional() @IsObject() filters?: Record<string, unknown>;
}
export class ShareDashboardDto {
  @IsInt() @Min(1) version!: number;
  @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true }) userIds!: string[];
  @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true }) roleIds!: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true }) homeRoleIds?: string[];
}
export class ShareOptionsDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

// Answer 3336 (ANL-01, ANL-03): saved dashboards. Anyone holding a metric key may keep their own; what they and the
// people they share with see is still cut by each viewer's own keys and scope (the service checks owner and shares).
@Controller('analytics/dashboards')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission(...METRIC_KEYS)
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @Get()
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.dashboards.list(ctx, req.user as ScopeUser);
  }

  @Post()
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() body: CreateDashboardDto) {
    return this.dashboards.create(ctx, req.user as ScopeUser, body);
  }

  @Get(':id')
  get(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboards.get(ctx, req.user as ScopeUser, id);
  }

  @Put(':id')
  update(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateDashboardDto) {
    return this.dashboards.update(ctx, req.user as ScopeUser, id, body);
  }

  @Get(':id/share-options')
  shareOptions(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: ShareOptionsDto) {
    return this.dashboards.shareOptions(ctx, req.user as ScopeUser, id, q.q ?? '');
  }

  @Put(':id/sharing')
  share(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: ShareDashboardDto) {
    return this.dashboards.share(ctx, req.user as ScopeUser, id, body);
  }

  @Delete(':id')
  remove(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.dashboards.remove(ctx, req.user as ScopeUser, id);
  }
}
