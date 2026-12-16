import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { IsString, Length } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { AskAnalyticsService } from './ask-analytics.service';
import { METRIC_KEYS } from './metric-rules';

export class AskAnalyticsDto {
  @IsString() @Length(3, 500) question!: string;
}

// Answer 3336 (ANL-09): Ask analytics, for holders of a metric key; answers come only from metrics they may open.
@Controller('analytics/ask')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission(...METRIC_KEYS)
export class AskAnalyticsController {
  constructor(private readonly ask: AskAnalyticsService) {}

  @Get()
  state(@Req() req: Request) {
    return this.ask.state(req.user as ScopeUser);
  }

  @Post()
  @HttpCode(200)
  answer(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() body: AskAnalyticsDto) {
    return this.ask.ask(ctx, req.user as ScopeUser, body.question.trim());
  }
}
