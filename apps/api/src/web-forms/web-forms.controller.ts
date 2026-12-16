import { Body, Controller, Get, HttpCode, Injectable, Ip, Param, ParseUUIDPipe, Post, Put, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBase64, IsBoolean, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PUBLIC_API_THROTTLE, WEB_FORM_POST_THROTTLE } from '../rate-limit-tiers';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { WebFormsService } from './web-forms.service';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class WebFormDto {
  @trim() @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsIn(['object', 'request_type']) targetKind!: 'object' | 'request_type';
  @IsUUID() targetId!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @IsString({ each: true }) @MaxLength(60, { each: true }) fieldKeys!: string[];
  @trim() @IsString() @MinLength(10) @MaxLength(1000) consentText!: string;
  @trim() @IsString() @MinLength(10) @MaxLength(4000) privacyText!: string;
  @IsOptional() @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) endsOn?: string | null;
  @IsOptional() @IsInt() @Min(1) @Max(100_000) responseLimit?: number | null;
}
export class WebFormUpdateDto extends WebFormDto {
  @IsInt() @Min(1) version!: number;
  @IsBoolean() active!: boolean;
}
export class EntriesQuery {
  @IsOptional() @IsIn(['to_review', 'accepted', 'rejected', 'all']) status?: string;
}
export class AcceptDto {
  /** A request type's entry: the person it is for (the requests service checks the reviewer may raise it for them). */
  @IsOptional() @IsUUID() personId?: string | null;
}
export class RejectDto {
  @IsOptional() @trim() @IsString() @MaxLength(300) reason?: string | null;
}

export class PublicFileDto {
  /** The answer's placeholder id for this file (the form's file question holds it). */
  @IsUUID() ref!: string;
  @IsString() @MinLength(1) @MaxLength(200) @Matches(/^[^<>\u0000-\u001f\u007f/\\]+$/) name!: string;
  /** Capped before decoding: 2 MB is about 2.8 million base64 characters. */
  @IsBase64() @MaxLength(2_800_000) data!: string;
}
export class PublicEntryDto {
  /** Checked in full by the forms engine against the form's own fields. */
  @IsOptional() @IsObject() answers?: Record<string, unknown>;
  @IsOptional() @IsBoolean() consent?: boolean;
  @IsString() @MaxLength(100) renderToken!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => PublicFileDto) files?: PublicFileDto[];
  /** Honeypot: a field people never see. A bot that fills it is answered "received", and nothing is kept. */
  @IsOptional() @IsString() @MaxLength(500) website?: string;
}

const fileOut = (res: Response, f: { file: Buffer; name: string; contentType: string }) => {
  res.set({ 'Content-Type': f.contentType, 'Content-Disposition': `attachment; filename="${f.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  return new StreamableFile(f.file);
};

/** Answer 3332 (2): setting up web forms needs the settings key company-wide (the service checks); reviewing needs the key. */
@Controller('web-forms')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WebFormsController {
  constructor(private readonly forms: WebFormsService) {}

  @Get()
  @RequirePermissions('org.settings.manage')
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.forms.list(ctx, req.user as ScopeUser);
  }

  @Post()
  @RequirePermissions('org.settings.manage')
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: WebFormDto) {
    return this.forms.create(ctx, req.user as ScopeUser, dto);
  }

  @Put(':id')
  @RequirePermissions('org.settings.manage')
  update(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WebFormUpdateDto) {
    return this.forms.update(ctx, req.user as ScopeUser, id, dto);
  }

  @Get('entries')
  @RequirePermissions('org.settings.manage')
  entries(@CurrentTenant() ctx: TenantContext, @Query() q: EntriesQuery) {
    return this.forms.entries(ctx, q.status ?? 'to_review');
  }

  @Get('entries/:id')
  @RequirePermissions('org.settings.manage')
  entry(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.forms.entry(ctx, id);
  }

  @Get('entries/:id/files/:fileId')
  @RequirePermissions('org.settings.manage')
  async file(@Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return fileOut(res, await this.forms.file(ctx, id, fileId));
  }

  @Post('entries/:id/accept')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  accept(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AcceptDto) {
    return this.forms.accept(ctx, req.user as ScopeUser, id, dto.personId ?? null);
  }

  @Post('entries/:id/reject')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  reject(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto) {
    return this.forms.reject(ctx, id, dto.reason ?? null);
  }
}

/** The public form's budget: per form and caller IP (the app-wide IP limit also applies). Fails closed. */
export function webFormTracker(req: { ip?: string; params?: Record<string, string | undefined> }) {
  return `web-form:${req.params?.token ?? ''}:${req.ip ?? 'unknown'}`;
}
@Injectable()
export class WebFormThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return webFormTracker(req);
  }
}

// Public by design (answer 3332): no sign-in, like the careers and candidate pages. The company comes from the link and
// the token is checked inside its forced-RLS tenant; the switch, end date and limit are checked on every call.
@Controller('public/web-forms')
@UseGuards(WebFormThrottlerGuard)
export class PublicWebFormsController {
  constructor(private readonly forms: WebFormsService) {}

  @Get(':org/:token')
  @Throttle(PUBLIC_API_THROTTLE)
  show(@Param('org', ParseUUIDPipe) org: string, @Param('token') token: string) {
    return this.forms.show(org, token);
  }

  @Post(':org/:token')
  @HttpCode(200)
  @Throttle(WEB_FORM_POST_THROTTLE)
  submit(@Param('org', ParseUUIDPipe) org: string, @Param('token') token: string, @Body() dto: PublicEntryDto, @Ip() ip: string) {
    return this.forms.submit(org, token, dto, ip);
  }
}
