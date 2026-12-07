import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OwnSessionGuard } from '../auth/own-session.guard';
import { RequireStepUp } from '../auth/step-up.decorator';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { STRICT_AI_GENERATE_THROTTLE } from '../rate-limit-tiers';
import { API_KEY_DAYS, DevelopersService, type Maker } from './developers.service';

export class CreateApiKeyDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2, { message: 'Name the key after the system that uses it.' })
  @MaxLength(80)
  name!: string;

  @IsArray()
  @ArrayNotEmpty({ message: 'Choose at least one thing the key may read.' })
  @ArrayMaxSize(60)
  @IsString({ each: true })
  @Matches(/^(candidates\.read|exams\.read|invitations\.read|obj\.[a-z][a-z0-9_]{1,39}\.(view|create|edit))$/, { each: true, message: 'A scope is candidates.read, exams.read, invitations.read or obj.<object>.view|create|edit.' })
  scopes!: string[];

  @IsIn(API_KEY_DAYS as unknown as number[], { message: 'A key lives 30, 90, 180 or 365 days.' })
  days!: number;
}

const maker = (req: Request, userId: string): Maker => {
  const u = req.user as { role?: string; permissionProfileId?: string | null };
  return { userId, role: u.role ?? '', permissionProfileId: u.permissionProfileId ?? null };
};

/**
 * Settings › Developers (PLT-15): the company's named API keys and its webhook's deliveries. Integrations' keys as the
 * other integration routes (answer 1901); every change asks for the security key and is refused while acting for someone
 * else; making keys is rate-limited on top of the company's cap of active keys.
 */
@Controller('organizations/integrations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DevelopersController {
  constructor(private readonly developers: DevelopersService) {}

  @Get('api-keys')
  @RequireAnyPermission('org:manage_settings', 'integration.manage')
  list(@CurrentTenant() tenant: TenantContext) {
    return this.developers.listKeys(tenant);
  }

  @Post('api-keys')
  @RequireAnyPermission('org:manage_settings', 'integration.manage')
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  @Throttle(STRICT_AI_GENERATE_THROTTLE)
  create(@Req() req: Request, @CurrentTenant() tenant: TenantContext, @CurrentUserId() userId: string, @Body() dto: CreateApiKeyDto) {
    return this.developers.createKey(tenant, maker(req, userId), dto);
  }

  @Post('api-keys/:id/rotate')
  @RequireAnyPermission('org:manage_settings', 'integration.manage')
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  @Throttle(STRICT_AI_GENERATE_THROTTLE)
  rotate(@Req() req: Request, @CurrentTenant() tenant: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.developers.rotateKey(tenant, maker(req, userId), id);
  }

  @Post('api-keys/:id/revoke')
  @RequireAnyPermission('org:manage_settings', 'integration.manage')
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  revoke(@CurrentTenant() tenant: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.developers.revokeKey(tenant, userId, id);
  }

  @Post('webhook-deliveries/:id/replay')
  @RequireAnyPermission('org:manage_settings', 'integration.manage')
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  replay(@CurrentTenant() tenant: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.developers.replayDelivery(tenant, userId, id);
  }

  @Post('webhook/test')
  @RequireAnyPermission('org:manage_settings', 'integration.manage')
  @UseGuards(OwnSessionGuard)
  @Throttle(STRICT_AI_GENERATE_THROTTLE)
  test(@CurrentTenant() tenant: TenantContext, @CurrentUserId() userId: string) {
    return this.developers.sendTest(tenant, userId);
  }
}
