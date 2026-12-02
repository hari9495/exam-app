import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { PUBLIC_API_THROTTLE } from '../rate-limit-tiers';
import type { ScopeUser } from '../access/scope';
import { CalendarFeedService } from './calendar-feed.service';

// Tier 3 item 90 (answer 2748). Me › Calendar link: no key, one's own link only (the service and the owner-only RLS
// policy see to that); not while acting for someone else.
@Controller('time')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CalendarFeedController {
  constructor(private readonly feeds: CalendarFeedService) {}

  @Get('me/calendar-feed')
  myFeed(@CurrentTenant() ctx: TenantContext) {
    return this.feeds.mine(ctx);
  }

  /** Makes my link, or a new one (the old link stops at once). The secret is in the answer only this once. */
  @Post('me/calendar-feed')
  @HttpCode(200)
  makeFeed(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.feeds.make(ctx, req.user as ScopeUser);
  }

  @Delete('me/calendar-feed')
  turnOffFeed(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.feeds.turnOff(ctx, req.user as ScopeUser);
  }
}

/** The feed itself: no session and no cookie (calendar apps cannot sign in); the secret in the link is the key. */
@Controller('calendar-feed')
export class PublicCalendarFeedController {
  constructor(private readonly feeds: CalendarFeedService) {}

  @Get(':org/:user/:file')
  @Throttle(PUBLIC_API_THROTTLE)
  async feed(@Param('org', ParseUUIDPipe) org: string, @Param('user', ParseUUIDPipe) user: string, @Param('file') file: string, @Res() res: Response) {
    const body = await this.feeds.feed(org, user, String(file).replace(/\.ics$/, ''));
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.end(body);
  }
}
