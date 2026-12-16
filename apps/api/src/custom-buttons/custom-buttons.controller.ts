import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { RequestUser } from '../employee-history/employee-history.service';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { DESK_TICKET } from '../service-desk/desk-automation';
import { CustomButtonsService } from './custom-buttons.service';
import { OBJECT_RECORD, PERSON } from './record-handlers';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class ButtonDto {
  @trim() @IsString() @MinLength(2) @MaxLength(40) label!: string;
  @IsUUID() workflowId!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsUUID('all', { each: true }) profileIds!: string[];
  @IsOptional() @trim() @IsString() @MaxLength(300) confirmText?: string | null;
}
export class ButtonUpdateDto extends ButtonDto {
  @IsInt() @Min(1) version!: number;
  @IsBoolean() active!: boolean;
}
export class ForRecordQuery {
  @IsIn([DESK_TICKET, PERSON, OBJECT_RECORD]) recordType!: string;
  @IsUUID() recordId!: string;
}
export class PressDto {
  @IsUUID() recordId!: string;
}

/** Answer 3332 (1): custom buttons. Admin routes need the settings key; the record routes check everything in the service. */
@Controller('custom-buttons')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CustomButtonsController {
  constructor(private readonly buttons: CustomButtonsService) {}

  @Get()
  @RequirePermissions('org.settings.manage')
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.buttons.list(ctx, req.user as ScopeUser);
  }

  @Post()
  @RequirePermissions('org.settings.manage')
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ButtonDto) {
    return this.buttons.create(ctx, req.user as ScopeUser, dto);
  }

  @Put(':id')
  @RequirePermissions('org.settings.manage')
  update(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ButtonUpdateDto) {
    return this.buttons.update(ctx, req.user as ScopeUser, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('org.settings.manage')
  remove(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.buttons.remove(ctx, req.user as ScopeUser, id);
  }

  /** The buttons on one record page: anyone signed in; the service keeps only their roles' buttons on a record they open. */
  @Get('for-record')
  forRecord(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: ForRecordQuery) {
    return this.buttons.forRecord(ctx, req.user as RequestUser, q.recordType, q.recordId);
  }

  /** A press: the service checks the switch, the role, the record and the workflow's rights before the run starts. */
  @Post(':id/press')
  @HttpCode(200)
  press(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PressDto) {
    return this.buttons.press(ctx, req.user as RequestUser, id, dto.recordId);
  }
}
