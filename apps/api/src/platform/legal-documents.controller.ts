import { Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { PlatformStaffGuard } from './platform-staff.guard';
import { LegalDocumentsService } from './legal-documents.service';

export class LegalDocumentDto {
  @IsIn(['terms', 'privacy_notice', 'acceptable_use']) kind!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MinLength(3) @MaxLength(200) title!: string;
  @IsString() @MinLength(20) @MaxLength(200000) body!: string;
  @IsBoolean() material!: boolean;
}

// W-021 YX-SEC-28: the signed-in person's documents to accept or acknowledge.
@Controller('legal')
@UseGuards(JwtAuthGuard)
export class LegalDocumentsController {
  constructor(private readonly legal: LegalDocumentsService) {}

  @Get('pending')
  pending(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string) {
    if (!ctx.organizationId) return [];
    return this.legal.pending(ctx, userId);
  }

  @Post('documents/:id/accept')
  @HttpCode(200)
  accept(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    if (!ctx.organizationId) throw new ForbiddenException('Sign in to a company to accept its documents.');
    return this.legal.accept(ctx, userId, id, { ip: req.ip ?? null, userAgent: req.headers['user-agent'] ?? null });
  }
}

// YukthiX staff publish a new version of YukthiX's own documents (the platform settings key).
@Controller('platform/legal-documents')
@UseGuards(JwtAuthGuard, PlatformStaffGuard, PermissionsGuard)
export class PlatformLegalDocumentsController {
  constructor(private readonly legal: LegalDocumentsService) {}

  @Post()
  @RequirePermissions('platform.settings.manage')
  publish(@CurrentUserId() actor: string, @Body() dto: LegalDocumentDto) {
    return this.legal.publishPlatform(actor, dto);
  }
}
