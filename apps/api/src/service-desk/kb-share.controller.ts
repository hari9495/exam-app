import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { ownSession } from '../org-structure/org-structure.controller';
import { MODERATE_UPLOAD_THROTTLE, PUBLIC_API_THROTTLE } from '../rate-limit-tiers';
import type { ScopeUser } from '../access/scope';
import { KbShareService, SHARE_KEY, type ShareKind } from './kb-share.service';

const KINDS = ['article', 'policy'] as const;

export class ShareItemQueryDto {
  @IsIn(KINDS) kind!: ShareKind;
  @IsUUID() refId!: string;
}

export class ShareCreateDto extends ShareItemQueryDto {
  @IsIn([1, 7, 30]) days!: 1 | 7 | 30;
  @IsOptional() @IsString() @MaxLength(128) password?: string;
  @IsOptional() @IsEmail() @MaxLength(320) email?: string;
}

export class ShareOpenDto {
  @IsOptional() @IsString() @MaxLength(128) password?: string;
  @IsOptional() @Matches(/^\d{6}$/) code?: string;
}

// Answer 3310 (1). Writers share their own kind: help authors (desk.kb.author) articles, policy writers (policy.manage)
// policies; the service checks the kind's key again and that the company turned sharing on.
@Controller('desk/outside-shares')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KbShareController {
  constructor(private readonly shares: KbShareService) {}

  @Get('settings')
  @RequireAnyPermission(...Object.values(SHARE_KEY))
  settings(@CurrentTenant() ctx: TenantContext) {
    return this.shares.settings(ctx);
  }

  @Get()
  @RequireAnyPermission(...Object.values(SHARE_KEY))
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: ShareItemQueryDto) {
    return this.shares.list(ctx, req.user as ScopeUser, q.kind, q.refId);
  }

  @Post()
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @RequireAnyPermission(...Object.values(SHARE_KEY))
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ShareCreateDto) {
    ownSession(req);
    return this.shares.create(ctx, req.user as ScopeUser, dto);
  }

  @Post(':id/stop')
  @HttpCode(200)
  @RequireAnyPermission(...Object.values(SHARE_KEY))
  stop(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.shares.stop(ctx, req.user as ScopeUser, id);
  }
}

const PRIVATE_HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };

/** Answer 3310 (1): the outsider's side of a shared link (no sign-in). Rate-limited per IP; the service limits per link. */
@Controller('public/kb-shares')
export class PublicKbSharesController {
  constructor(private readonly shares: KbShareService) {}

  @Get(':org/:token')
  @Throttle(PUBLIC_API_THROTTLE)
  gate(@Res({ passthrough: true }) res: Response, @Param('org') org: string, @Param('token') token: string) {
    res.set(PRIVATE_HEADERS);
    return this.shares.gate(org, token.slice(0, 100));
  }

  @Post(':org/:token/code')
  @HttpCode(200)
  @Throttle(PUBLIC_API_THROTTLE)
  code(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Param('org') org: string, @Param('token') token: string) {
    res.set(PRIVATE_HEADERS);
    return this.shares.sendCode(org, token.slice(0, 100), req.ip ?? null);
  }

  @Post(':org/:token/open')
  @HttpCode(200)
  @Throttle(PUBLIC_API_THROTTLE)
  open(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Param('org') org: string, @Param('token') token: string, @Body() dto: ShareOpenDto) {
    res.set(PRIVATE_HEADERS);
    return this.shares.open(org, token.slice(0, 100), dto, req.ip ?? null);
  }
}
