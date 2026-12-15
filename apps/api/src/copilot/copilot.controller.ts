import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OwnSessionGuard } from '../auth/own-session.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { MODERATE_UPLOAD_THROTTLE, STRICT_AI_GENERATE_THROTTLE } from '../rate-limit-tiers';
import type { ScopeUser } from '../access/scope';
import { companyContext } from '../org-structure/org-structure.service';
import { CopilotService, type Me } from './copilot.service';
import { ASSISTANT_NAME } from './copilot-core';
import { APP_CHANNELS } from './copilot-channels';

/** PLT-48 item 9: a page of the agent actions log, optionally between two moments (the page sends the person's day). */
export class AgentActionsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(100)
  pageSize?: number;

  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}

export class CopilotAskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: 'Type a question.' })
  @MaxLength(1000, { message: 'Ask in at most 1,000 characters.' })
  question!: string;

  @IsOptional()
  @IsUUID()
  conversationId?: string;

  /** Part 3: the phone (the Help drawer under 768px) or the web window; a chat app never comes through here. */
  @IsOptional()
  @IsIn(APP_CHANNELS)
  channel?: (typeof APP_CHANNELS)[number];
}

/** The signed-in person of a customer company, in their own session (acting and support sessions are refused, section 8). */
function me(req: Request, ctx: TenantContext): Me {
  const u = req.user as { userId: string; organizationId?: string | null; impersonatorUserId?: string | null; actingSuperAdmin?: boolean | null; supportSessionId?: string | null };
  CopilotService.assertOwn(u);
  if (!u.organizationId || !ctx.organizationId || !ctx.userId) throw new ForbiddenException(`${ASSISTANT_NAME} is for people in a customer company.`);
  return { ...ctx, organizationId: ctx.organizationId, userId: ctx.userId, isSuperAdmin: false };
}

/**
 * Copilot part 1: everyone in a customer company whose company switched it on, in their own session. No key to ask:
 * every tool reads only the person's own data through the app's own services (the services check again).
 */
@Controller('copilot')
@UseGuards(JwtAuthGuard, OwnSessionGuard, PermissionsGuard)
export class CopilotController {
  constructor(private readonly copilot: CopilotService) {}

  @Get()
  state(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.copilot.state(me(req, ctx));
  }

  @Post('ask')
  @HttpCode(200)
  @Throttle(STRICT_AI_GENERATE_THROTTLE)
  ask(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: CopilotAskDto) {
    return this.copilot.ask(me(req, ctx), req.user as ScopeUser, dto.question, dto.conversationId, dto.channel ?? 'web');
  }

  /** PLT-47: the person's own Confirm runs the prepared action through the app, as them, once (section 3.2). */
  @Post('proposals/:id/confirm')
  @HttpCode(200)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  confirm(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.confirm(me(req, ctx), req.user as ScopeUser, id);
  }

  @Post('proposals/:id/cancel')
  @HttpCode(200)
  cancel(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.decide(me(req, ctx), id, 'cancelled');
  }

  /** Edit: the proposal closes and the app's own form opens (the answer says where). */
  @Post('proposals/:id/edit')
  @HttpCode(200)
  edit(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.decide(me(req, ctx), id, 'edited');
  }

  /**
   * Part 4 (PLT-64): the person's own approval of a whole plan. Its steps run in order as them, each once; a step its
   * module cannot undo opens its own screen instead; the first failure stops the rest.
   */
  @Post('plans/:id/approve')
  @HttpCode(200)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  approvePlan(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.approvePlan(me(req, ctx), req.user as ScopeUser, id);
  }

  @Post('plans/:id/cancel')
  @HttpCode(200)
  cancelPlan(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.cancelPlan(me(req, ctx), id);
  }

  /** Undo: only what this plan did, while each module still allows its withdraw. */
  @Post('plans/:id/undo')
  @HttpCode(200)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  undoPlan(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.undoPlan(me(req, ctx), req.user as ScopeUser, id);
  }

  /** Edit's form: the values of the person's own card sent to the app (only after Edit). */
  @Get('proposals/:id/draft')
  draft(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.draft(me(req, ctx), id);
  }

  /** PLT-48: the agent actions log, for System Admins and auditors (from the audit rows; never anyone's chat). */
  @Get('actions')
  @RequirePermissions('audit.view')
  actions(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: AgentActionsQueryDto) {
    return this.copilot.actions(companyContext(ctx), req.user as ScopeUser, q);
  }

  @Delete('conversations/:id')
  remove(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.remove(me(req, ctx), id);
  }
}
