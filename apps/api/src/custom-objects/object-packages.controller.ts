import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsString, Length, Matches } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { ownSession } from '../org-structure/org-structure.controller';
import type { ScopeUser } from '../access/scope';
import { MODERATE_UPLOAD_THROTTLE, OBJECT_EXPORT_THROTTLE } from '../rate-limit-tiers';
import { ObjectPackagesService } from './object-packages.service';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class ExportPackageDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsString({ each: true }) @Matches(/^[a-z][a-z0-9_]{1,39}$/, { each: true })
  keys!: string[];

  @trim() @IsString() @Length(2, 80) @Matches(/^[^<>]*$/, { message: 'Leave out < and >.' })
  name!: string;

  @trim() @IsString() @Matches(/^[0-9A-Za-z][0-9A-Za-z._-]{0,29}$/, { message: 'A version is letters, digits, dots, _ or - (up to 30), for example 2026.12.1.' })
  version!: string;
}

export class AddPackageDto {
  @IsObject()
  bundle!: Record<string, unknown>;
}

/** Item 103 part 6 (PLT-25): packages of object definitions; a second System Admin promotes. */
@Controller('object-packages')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ObjectPackagesController {
  constructor(private readonly packages: ObjectPackagesService) {}

  @Get()
  @RequirePermissions('org.settings.manage')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.packages.list(ctx);
  }

  @Post('export')
  @HttpCode(200)
  @Throttle(OBJECT_EXPORT_THROTTLE) // review H: reads every exported object's definition
  @RequirePermissions('org.settings.manage')
  exportBundle(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ExportPackageDto) {
    ownSession(req);
    return this.packages.exportBundle(ctx, req.user as ScopeUser, dto);
  }

  @Post()
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @RequirePermissions('org.settings.manage')
  add(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: AddPackageDto) {
    ownSession(req);
    return this.packages.add(ctx, req.user as ScopeUser, dto.bundle);
  }

  @Get(':id')
  @RequirePermissions('org.settings.manage')
  get(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.packages.get(ctx, id);
  }

  @Post(':id/request')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  request(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.packages.request(ctx, req.user as ScopeUser, id);
  }

  @Post(':id/promote')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  promote(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.packages.promote(ctx, req.user as ScopeUser, id);
  }

  @Post(':id/decline')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  decline(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.packages.decline(ctx, req.user as ScopeUser, id);
  }
}
