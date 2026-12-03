import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { AutomationsAdminService } from './automations-admin.service';
import { LookupsValidationService } from './lookups-validation.service';
import { KEY_FIELDS, type KeyField } from './validation-core';
import type { ScopeUser } from '../access/scope';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class LookupTableDto {
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsIn(KEY_FIELDS)
  keyField!: KeyField;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  valueLabel!: string;

  @IsIn(['number', 'text'])
  valueType!: 'number' | 'text';
}

export class LookupRowDto {
  @IsUUID()
  keyId!: string;

  @IsString()
  @MaxLength(200)
  value!: string;

  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validFrom!: string;

  /** PLT-44: the day the notice of change went to the people a lowered value affects. */
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  noticeIssuedOn?: string;

  /** PLT-44: or the settlement or award the change is made under (no notice period). */
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  noticeRef?: string;
}

export class ValidationRuleDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name!: string;

  @IsObject()
  condition!: Record<string, unknown>;

  @trim()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  message!: string;

  @IsIn(['block', 'warn'])
  mode!: 'block' | 'warn';
}

export class ValidationRuleUpdateDto extends ValidationRuleDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class AutomationStatusDto {
  @IsIn(['active', 'paused'])
  status!: 'active' | 'paused';

  @IsInt()
  @Min(1)
  version!: number;
}

// Platform tools group 3 (Settings 1.8 Policies, rules & automations): company-wide, for System admins.
@Controller('rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('org.settings.manage')
export class RulesAdminController {
  constructor(
    private readonly automations: AutomationsAdminService,
    private readonly lv: LookupsValidationService,
  ) {}

  // PLT-35: every module's automations.
  @Get('automations')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.automations.list(ctx);
  }

  @Get('automations/:id')
  detail(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.automations.detail(ctx, id);
  }

  @Post('automations/:id/dry-run')
  @HttpCode(200)
  dryRun(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.automations.dryRun(ctx, id);
  }

  @Post('automations/:id/status')
  @HttpCode(200)
  setStatus(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationStatusDto) {
    return this.automations.setStatus(ctx, userId, id, dto.version, dto.status);
  }

  // PLT-34: lookup tables that rules read.
  @Get('lookup-tables')
  tables(@CurrentTenant() ctx: TenantContext) {
    return this.lv.listTables(ctx);
  }

  @Post('lookup-tables')
  createTable(@CurrentTenant() ctx: TenantContext, @Body() dto: LookupTableDto) {
    return this.lv.createTable(ctx, dto);
  }

  @Get('lookup-tables/:id')
  table(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.lv.getTable(ctx, id);
  }

  // PLT-33: the impact of a new row before it is added (read only; names only within the reader's employee scope).
  @Post('lookup-tables/:id/impact')
  @HttpCode(200)
  async rowImpact(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LookupRowDto) {
    return this.lv.impact(ctx, await this.lv.viewer(req.user as ScopeUser), id, dto);
  }

  @Post('lookup-tables/:id/rows')
  async addRow(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LookupRowDto) {
    return this.lv.addRow(ctx, await this.lv.viewer(req.user as ScopeUser), id, dto);
  }

  // PLT-36: validation rules on People records (employee first).
  @Get('validation')
  async validationRules(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.lv.listRules(ctx, await this.lv.viewer(req.user as ScopeUser));
  }

  @Post('validation')
  createValidation(@CurrentTenant() ctx: TenantContext, @Body() dto: ValidationRuleDto) {
    return this.lv.createRule(ctx, dto);
  }

  @Get('validation/:id')
  async validationRule(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.lv.getRule(ctx, await this.lv.viewer(req.user as ScopeUser), id);
  }

  @Put('validation/:id')
  updateValidation(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ValidationRuleUpdateDto) {
    return this.lv.updateRule(ctx, id, dto.version, dto);
  }

  @Post('validation/:id/status')
  @HttpCode(200)
  validationStatus(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationStatusDto) {
    return this.lv.setRuleStatus(ctx, id, dto.version, dto.status);
  }
}
