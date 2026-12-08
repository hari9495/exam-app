import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import type { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OwnSessionGuard } from '../auth/own-session.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { STRICT_AI_GENERATE_THROTTLE } from '../rate-limit-tiers';
import { CopilotService, type Me } from './copilot.service';

export class CopilotAskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: 'Type a question.' })
  @MaxLength(1000, { message: 'Ask in at most 1,000 characters.' })
  question!: string;

  @IsOptional()
  @IsUUID()
  conversationId?: string;
}

/** The signed-in person of a customer company, in their own session (acting and support sessions are refused, section 8). */
function me(req: Request, ctx: TenantContext): Me {
  const u = req.user as { userId: string; organizationId?: string | null; impersonatorUserId?: string | null; actingSuperAdmin?: boolean | null; supportSessionId?: string | null };
  CopilotService.assertOwn(u);
  if (!u.organizationId || !ctx.organizationId || !ctx.userId) throw new ForbiddenException('The copilot is for people in a customer company.');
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
    return this.copilot.ask(me(req, ctx), dto.question, dto.conversationId);
  }

  @Delete('conversations/:id')
  remove(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.copilot.remove(me(req, ctx), id);
  }
}
