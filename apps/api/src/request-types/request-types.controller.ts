import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import type { ScopeUser } from '../access/scope';
import { IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { RequestTypesService } from './request-types.service';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class RequestTypeCreateDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  description?: string | null;
}

export class RequestTypeSaveDto extends RequestTypeCreateDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsIn(['low', 'normal', 'high'])
  risk!: 'low' | 'normal' | 'high';

  @IsIn(['self', 'self_proxy'])
  raisedBy!: 'self' | 'self_proxy';

  @IsBoolean()
  mobile!: boolean;

  @IsBoolean()
  attachments!: boolean;

  /** The P18 form; checked in full by the forms engine (parseForm). */
  @IsObject()
  form!: Record<string, unknown>;
}

export class RequestTypeVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

// Platform tools group 1 (PLT-24): the company's own request types, for System admins.
@Controller('request-types')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('org.settings.manage')
export class RequestTypesController {
  constructor(private readonly types: RequestTypesService) {}

  @Get()
  list(@CurrentTenant() ctx: TenantContext) {
    return this.types.list(ctx);
  }

  @Post()
  async create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RequestTypeCreateDto) {
    await this.types.companyWide(req.user as ScopeUser);
    return this.types.create(ctx, dto);
  }

  @Get(':id')
  get(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.types.get(ctx, id);
  }

  @Put(':id')
  async save(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RequestTypeSaveDto) {
    await this.types.companyWide(req.user as ScopeUser);
    return this.types.save(ctx, id, dto.version, dto);
  }

  @Post(':id/publish')
  @HttpCode(200)
  async publish(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RequestTypeVersionDto) {
    await this.types.companyWide(req.user as ScopeUser);
    return this.types.publish(ctx, id, dto.version);
  }

  @Post(':id/retire')
  @HttpCode(200)
  async retire(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RequestTypeVersionDto) {
    await this.types.companyWide(req.user as ScopeUser);
    return this.types.retire(ctx, id, dto.version);
  }
}
