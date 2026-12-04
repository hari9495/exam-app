import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { STRICT_AI_GENERATE_THROTTLE } from '../rate-limit-tiers';
import { AI_DESCRIPTION_MAX } from './ai-draft';
import { WorkflowJobsService } from './jobs.service';
import { WorkflowsService } from './workflows.service';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class WorkflowCreateDto {
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  description?: string | null;

  @IsString()
  @Matches(/^[a-z][a-z0-9_.]{0,39}$/)
  recordType!: string;

  @IsOptional()
  @IsUUID()
  scopeId?: string | null;
}

/** Part 5 (PLT-62): what the admin asks the assistant to draft. */
export class WorkflowAiDraftDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9_.]{0,39}$/)
  recordType!: string;

  @IsOptional()
  @IsUUID()
  scopeId?: string | null;

  @trim()
  @IsString()
  @MinLength(10)
  @MaxLength(AI_DESCRIPTION_MAX)
  description!: string;
}

export class WorkflowSaveDto {
  @IsInt()
  @Min(1)
  version!: number;

  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  description?: string | null;

  /** Checked in full by parseWorkflow. */
  @IsObject()
  definition!: Record<string, unknown>;

  /** The studio's canvas positions and step names (never read by the runner). */
  @IsOptional()
  @IsObject()
  layout?: Record<string, unknown>;
}

export class WorkflowVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class WorkflowPublishDto extends WorkflowVersionDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

export class WorkflowRollbackDto extends WorkflowVersionDto {
  @IsInt()
  @Min(1)
  from!: number;
}

export class WorkflowStatusDto extends WorkflowVersionDto {
  @IsIn(['active', 'paused', 'off'])
  status!: 'active' | 'paused' | 'off';
}

export class WorkflowSkipDto {
  @trim()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class WorkflowInstallDto {
  @IsOptional()
  @IsUUID()
  scopeId?: string | null;

  @IsOptional()
  @trim()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string | null;
}

// Workflow runner part 1 (3062, 3071): Settings › Workflows, for System admins (the settings key company-wide).
@Controller('workflows')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('org.settings.manage')
export class WorkflowsController {
  constructor(
    private readonly workflows: WorkflowsService,
    private readonly jobs: WorkflowJobsService,
  ) {}

  private can(req: Request) {
    return this.workflows.viewer(req.user as ScopeUser);
  }

  @Get()
  async list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    await this.can(req);
    return this.workflows.list(ctx);
  }

  @Get('record-types')
  async recordTypes(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    await this.can(req);
    return this.workflows.recordTypes(ctx);
  }

  @Post()
  async create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: WorkflowCreateDto) {
    await this.can(req);
    return this.workflows.create(ctx, dto);
  }

  /** Part 5 (PLT-62): the assistant drafts a workflow (saved as a draft only; a person publishes it). */
  @Post('ai-draft')
  @Throttle(STRICT_AI_GENERATE_THROTTLE)
  async aiDraft(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: WorkflowAiDraftDto) {
    return this.workflows.aiDraft(ctx, dto, await this.can(req));
  }

  /** Part 4 (PLT-38): everything that failed in the background, with Retry where safe. */
  @Get('jobs')
  async jobsList(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    await this.can(req);
    return this.jobs.list(ctx);
  }

  /** Part 4 (3063): retry a failed run's step (only when safe to repeat), or a move the queue gave up on ('job:<id>'). */
  @Post('jobs/:id/retry')
  @HttpCode(200)
  async jobRetry(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    await this.can(req);
    if (!/^(job:[\w:-]{1,80}|[0-9a-f-]{36})$/i.test(id)) throw new NotFoundException('No such run.');
    return this.jobs.retry(ctx, id);
  }

  @Post('jobs/:id/skip')
  @HttpCode(200)
  async jobSkip(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowSkipDto) {
    await this.can(req);
    return this.jobs.skip(ctx, id, dto.reason);
  }

  @Post('templates/:key/install')
  async install(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('key') key: string, @Body() dto: WorkflowInstallDto) {
    return this.workflows.install(ctx, key, dto, await this.can(req));
  }

  @Get(':id')
  async get(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflows.get(ctx, id, await this.can(req));
  }

  @Get(':id/versions/:n')
  async version(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('n', ParseIntPipe) n: number) {
    await this.can(req);
    return this.workflows.version(ctx, id, n);
  }

  @Put(':id')
  async save(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowSaveDto) {
    return this.workflows.save(ctx, id, dto.version, dto, await this.can(req));
  }

  @Post(':id/publish')
  @HttpCode(200)
  async publish(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowPublishDto) {
    return this.workflows.publish(ctx, id, dto.version, dto.note ?? null, await this.can(req));
  }

  @Post(':id/rollback')
  @HttpCode(200)
  async rollback(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowRollbackDto) {
    await this.can(req);
    return this.workflows.rollback(ctx, id, dto.version, dto.from);
  }

  /** Part 2: switch on, pause, switch off. */
  @Post(':id/status')
  @HttpCode(200)
  async status(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowStatusDto) {
    await this.can(req);
    return this.workflows.setStatus(ctx, id, dto.version, dto.status);
  }

  /** Part 2: the draft walked over recent records; nothing changes. */
  @Post(':id/dry-run')
  @HttpCode(200)
  async dryRun(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflows.dryRun(ctx, id, await this.can(req));
  }

  @Post(':id/retire')
  @HttpCode(200)
  async retire(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkflowVersionDto) {
    await this.can(req);
    return this.workflows.retire(ctx, id, dto.version);
  }
}
