import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { Throttle } from '@nestjs/throttler';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { ownSession } from '../org-structure/org-structure.controller';
import type { ScopeUser } from '../access/scope';
import { MODERATE_UPLOAD_THROTTLE, OBJECT_EXPORT_THROTTLE, OBJECT_WRITE_THROTTLE } from '../rate-limit-tiers';
import { SkipGlobalThrottle } from '../fail-open-throttler.guard';
import { ObjectWriteThrottlerGuard } from './object-write-throttler.guard';
import { ObjectSessionGuard } from './object-session.guard';
import { CustomObjectsService } from './custom-objects.service';
import { LAYOUT_DEVICES, SCOPE_MODELS, type LayoutDevice, type ScopeModel } from './object-rules';

// Item 103 part 2: a file field takes one file of up to 10 MB (the service checks the type and size again).
const UPLOAD = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const out = (res: Response, f: { file: Buffer; name: string; contentType: string }) => {
  res.set({ 'Content-Type': f.contentType, 'Content-Disposition': `attachment; filename="${f.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  return new StreamableFile(f.file);
};

// Part 3 (PLT-26 import): one CSV of up to 1 MB (the service checks the size and rows again).
const CSV_UPLOAD = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1 } });

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const KEY = /^[a-z][a-z0-9_]{1,39}$/;

export class ObjectSettingsDto {
  @trim() @IsString() @Length(2, 80) @Matches(/^[^<>]*$/, { message: 'Leave out < and >.' })
  label!: string;

  @trim() @IsString() @Length(2, 80) @Matches(/^[^<>]*$/, { message: 'Leave out < and >.' })
  pluralLabel!: string;

  @IsOptional() @trim() @IsString() @MaxLength(500)
  description?: string | null;

  @IsIn(SCOPE_MODELS as unknown as string[])
  scopeModel!: ScopeModel;

  @IsOptional() @IsString() @Matches(KEY)
  personField?: string | null;

  @IsOptional() @IsString() @Matches(KEY)
  titleField?: string | null;

  @IsOptional() @IsBoolean()
  selfService?: boolean;

  /** Part 5: records go this many months after `retentionFrom` (0, the default, keeps them). */
  @IsOptional() @IsInt() @Min(0) @Max(120)
  retentionMonths?: number;

  @IsOptional() @IsString() @Matches(/^(person_left|[a-z][a-z0-9_]{1,39})$/, { message: 'Count from a date field or from when the person leaves.' })
  retentionFrom?: string | null;
}
export class CreateObjectDto extends ObjectSettingsDto {
  @IsString() @Matches(KEY, { message: 'The API name is lower case letters, digits and _ (2 to 40), starting with a letter.' })
  key!: string;
}
export class DraftDto extends ObjectSettingsDto {
  @IsObject()
  definition!: Record<string, unknown>;

  @IsInt() @Min(1)
  version!: number;
}
export class MembersDto {
  @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true })
  userIds!: string[];
}
export class RecordsQueryDto {
  @IsOptional() @IsString() @Matches(KEY)
  filterField?: string;

  @IsOptional() @IsString() @MaxLength(200)
  filterValue?: string;

  @IsOptional() @IsString() @Matches(/^([a-z][a-z0-9_]{1,39}|title|updated_at)$/)
  sort?: string;

  @IsOptional() @IsIn(['asc', 'desc'])
  dir?: 'asc' | 'desc';

  /** Part 3 (PLT-26): words in the record's title. */
  @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1)
  page?: number;
}
export class LayoutDto {
  @IsArray() @ArrayMaxSize(12)
  sections!: unknown[];

  @IsInt() @Min(0)
  version!: number;

  /** Part 3: the role this layout is for (none: the default for everyone). */
  @IsOptional() @IsUUID()
  roleId?: string | null;

  /** Part 3: the forms engine's show / hide / require / lock rules (the service checks them). */
  @IsOptional() @IsArray() @ArrayMaxSize(40)
  rules?: unknown[];
}
export class PickQueryDto {
  @IsString() @Matches(KEY)
  field!: string;

  @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1)
  page?: number;
}
export class ViewQueryDto {
  @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @IsOptional() @IsString() @Matches(KEY)
  filterField?: string;

  @IsOptional() @IsString() @MaxLength(200)
  filterValue?: string;

  @IsOptional() @IsString() @Matches(/^([a-z][a-z0-9_]{1,39}|title|updated_at)$/)
  sort?: string;

  @IsOptional() @IsIn(['asc', 'desc'])
  dir?: 'asc' | 'desc';

  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @Matches(KEY, { each: true })
  columns?: string[];
}
export class ViewDto {
  @trim() @IsString() @Length(1, 80) @Matches(/^[^<>]*$/, { message: 'Leave out < and >.' })
  name!: string;

  @IsOptional() @IsBoolean()
  shared?: boolean;

  @ValidateNested() @Type(() => ViewQueryDto)
  query!: ViewQueryDto;
}
export class CopyValuesDto {
  @IsString() @Matches(KEY)
  from!: string;

  @IsString() @Matches(KEY)
  to!: string;

  @IsBoolean()
  dryRun!: boolean;
}
export class WebhookSwitchDto {
  @IsBoolean()
  on!: boolean;
}
export class ImportQueryDto {
  /** A dry run unless "false" (the screen checks first, then imports). */
  @IsOptional() @IsIn(['true', 'false'])
  dryRun?: 'true' | 'false';
}
export class LayoutRoleQueryDto {
  @IsOptional() @IsUUID()
  role?: string;

  @IsOptional() @IsIn(LAYOUT_DEVICES as unknown as string[])
  device?: LayoutDevice;
}
export class RecordWriteDto {
  @IsObject()
  values!: Record<string, unknown>;

  @IsOptional() @IsInt() @Min(1)
  version?: number;
}

/** Item 103: object definitions, for System admins (as request types). */
@Controller('objects')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CustomObjectsAdminController {
  constructor(private readonly objects: CustomObjectsService) {}

  @Get()
  @RequirePermissions('org.settings.manage')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.objects.list(ctx);
  }

  @Post()
  @RequirePermissions('org.settings.manage')
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: CreateObjectDto) {
    ownSession(req);
    const { key, ...s } = dto;
    return this.objects.createObject(ctx, key, s);
  }

  @Get('available')
  @UseGuards(ObjectSessionGuard)
  available(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.objects.available(ctx, req.user as ScopeUser);
  }

  @Get(':key/layouts')
  @RequirePermissions('org.settings.manage')
  layouts(@CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Query() q: LayoutRoleQueryDto) {
    return this.objects.layouts(ctx, key.slice(0, 40), q.role ?? null);
  }

  /** PLT-23 "Preview as role": what a holder of the role sees on each field, and why a field is not shown. */
  @Get(':key/layouts-preview')
  @RequirePermissions('org.settings.manage')
  preview(@CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Query() q: LayoutRoleQueryDto) {
    if (!q.role) throw new BadRequestException('Choose a role to preview.');
    return this.objects.previewAs(ctx, key.slice(0, 40), q.role, q.device ?? 'desk');
  }

  /** A role's own layout removed: the role goes back to the default layout. */
  @Delete(':key/layouts/:device')
  @RequirePermissions('org.settings.manage')
  resetLayout(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('device') device: string, @Query() q: LayoutRoleQueryDto) {
    ownSession(req);
    if (!(LAYOUT_DEVICES as readonly string[]).includes(device)) throw new BadRequestException('Choose desk or phone.');
    if (!q.role) throw new BadRequestException('Choose the role whose layout goes back to the default.');
    return this.objects.resetLayout(ctx, key.slice(0, 40), device as LayoutDevice, q.role);
  }

  @Put(':key/layouts/:device')
  @RequirePermissions('org.settings.manage')
  saveLayout(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('device') device: string, @Body() dto: LayoutDto) {
    ownSession(req);
    if (!(LAYOUT_DEVICES as readonly string[]).includes(device)) throw new BadRequestException('Choose desk or phone.');
    return this.objects.saveLayout(ctx, key.slice(0, 40), device as LayoutDevice, dto);
  }

  /** A file for a file field (anyone who may add or change this object's records; the service decides). */
  @Post(':key/files')
  @UseGuards(ObjectSessionGuard)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(UPLOAD)
  upload(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @UploadedFile() file: Express.Multer.File | undefined) {
    ownSession(req);
    return this.objects.upload(ctx, req.user as ScopeUser, key.slice(0, 40), file ? { name: file.originalname, data: file.buffer } : null);
  }

  @Get(':key')
  @RequirePermissions('org.settings.manage')
  get(@CurrentTenant() ctx: TenantContext, @Param('key') key: string) {
    return this.objects.get(ctx, key.slice(0, 40));
  }

  /** Answer 3137: "Send changes to your webhook" for this object (System Admins only, audited). */
  @Put(':key/webhook')
  @RequirePermissions('org.settings.manage')
  webhook(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: WebhookSwitchDto) {
    ownSession(req);
    return this.objects.setWebhook(ctx, req.user as ScopeUser, key.slice(0, 40), dto.on);
  }

  @Put(':key/draft')
  @RequirePermissions('org.settings.manage')
  draft(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: DraftDto) {
    ownSession(req);
    return this.objects.saveDraft(ctx, key.slice(0, 40), dto);
  }

  @Post(':key/publish')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  publish(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string) {
    ownSession(req);
    return this.objects.publish(ctx, key.slice(0, 40), req.user as ScopeUser);
  }

  @Post(':key/retire')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  retire(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string) {
    ownSession(req);
    return this.objects.retire(ctx, key.slice(0, 40));
  }

  /** Part 5: one field's values copied into another (a dry run first lists what would not convert). */
  @Post(':key/copy-values')
  @HttpCode(200)
  @Throttle(OBJECT_EXPORT_THROTTLE) // review 10: a dry run reads every record
  @RequirePermissions('org.settings.manage')
  copyValues(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: CopyValuesDto) {
    ownSession(req);
    return this.objects.copyValues(ctx, key.slice(0, 40), dto);
  }

  @Post(':key/jobs/:id/retry')
  @HttpCode(200)
  @RequirePermissions('org.settings.manage')
  retryJob(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.objects.retryJob(ctx, key.slice(0, 40), id);
  }

  @Put(':key/members')
  @RequirePermissions('org.settings.manage')
  members(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: MembersDto) {
    ownSession(req);
    return this.objects.setMembers(ctx, key.slice(0, 40), dto.userIds);
  }
}

/** Item 103: records. Who reaches which record is the object's scope predicate (the service), not a route key. */
@Controller('objects/:key/records')
@UseGuards(JwtAuthGuard, ObjectSessionGuard)
export class CustomRecordsController {
  constructor(private readonly objects: CustomObjectsService) {}

  @Get()
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Query() q: RecordsQueryDto) {
    return this.objects.records(ctx, req.user as ScopeUser, key.slice(0, 40), q);
  }

  /** The list as CSV: the same filter, scope and field access as the list (design note §5). Audited. */
  @Get('export')
  @Throttle(OBJECT_EXPORT_THROTTLE)
  async exportCsv(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Query() q: RecordsQueryDto, @Res({ passthrough: true }) res: Response) {
    const f = await this.objects.exportCsv(ctx, req.user as ScopeUser, key.slice(0, 40), q);
    return out(res, { file: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(f.csv, 'utf8')]), name: f.name, contentType: 'text/csv; charset=utf-8' }); // BOM: Excel reads UTF-8
  }

  /** Part 3 (PLT-26): saved list views (own and shared). */
  @Get('views')
  views(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string) {
    return this.objects.views(ctx, req.user as ScopeUser, key.slice(0, 40));
  }

  @Post('views')
  saveView(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: ViewDto) {
    ownSession(req);
    return this.objects.saveView(ctx, req.user as ScopeUser, key.slice(0, 40), dto);
  }

  @Post('views/:viewId/delete')
  @HttpCode(200)
  removeView(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('viewId', ParseUUIDPipe) viewId: string) {
    ownSession(req);
    return this.objects.removeView(ctx, req.user as ScopeUser, key.slice(0, 40), viewId);
  }

  /** Part 3: a link, place or cost centre field's options, searched and paged (the first-page shortcut removed). */
  @Get('pick')
  pick(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Query() q: PickQueryDto) {
    return this.objects.pickOptions(ctx, req.user as ScopeUser, key.slice(0, 40), q.field, q.q ?? '', q.page ?? 1);
  }

  /** Part 5: deleted records the viewer may bring back (30 days). */
  @Get('deleted')
  deleted(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string) {
    return this.objects.deletedList(ctx, req.user as ScopeUser, key.slice(0, 40));
  }

  @Get(':id/files/:fieldKey')
  async file(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string, @Param('fieldKey') fieldKey: string, @Res({ passthrough: true }) res: Response) {
    return out(res, await this.objects.openFile(ctx, req.user as ScopeUser, key.slice(0, 40), id, fieldKey.slice(0, 40)));
  }

  @Get(':id')
  get(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.objects.record(ctx, req.user as ScopeUser, key.slice(0, 40), id);
  }

  /** PLT-26 import: a CSV checked row by row as "New" ("dryRun" saves nothing); saved only when no row fails. */
  @Post('import')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(CSV_UPLOAD)
  importCsv(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Query() q: ImportQueryDto, @UploadedFile() file: Express.Multer.File | undefined) {
    ownSession(req);
    return this.objects.importCsv(ctx, req.user as ScopeUser, key.slice(0, 40), file ? { name: file.originalname, data: file.buffer } : null, q.dryRun !== 'false');
  }

  // Writes per company: 50 records a second at most (design note §5); the import is its own route above.
  @Post()
  @Throttle(OBJECT_WRITE_THROTTLE)
  @SkipGlobalThrottle()
  @UseGuards(ObjectWriteThrottlerGuard)
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: RecordWriteDto) {
    ownSession(req);
    return this.objects.createRecord(ctx, req.user as ScopeUser, key.slice(0, 40), dto.values);
  }

  @Put(':id')
  @Throttle(OBJECT_WRITE_THROTTLE)
  @SkipGlobalThrottle()
  @UseGuards(ObjectWriteThrottlerGuard)
  update(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordWriteDto) {
    ownSession(req);
    return this.objects.updateRecord(ctx, req.user as ScopeUser, key.slice(0, 40), id, { values: dto.values, version: dto.version ?? 0 });
  }

  @Post(':id/delete')
  @HttpCode(200)
  @Throttle(OBJECT_WRITE_THROTTLE)
  @SkipGlobalThrottle()
  @UseGuards(ObjectWriteThrottlerGuard)
  remove(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.objects.removeRecord(ctx, req.user as ScopeUser, key.slice(0, 40), id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Throttle(OBJECT_WRITE_THROTTLE)
  @SkipGlobalThrottle()
  @UseGuards(ObjectWriteThrottlerGuard)
  restore(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string) {
    ownSession(req);
    return this.objects.restore(ctx, req.user as ScopeUser, key.slice(0, 40), id);
  }
}
