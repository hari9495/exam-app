import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { ArrayMaxSize, IsArray, IsIn, IsString, IsUUID, MaxLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { ownSession } from '../org-structure/org-structure.controller';
import type { ScopeUser } from '../access/scope';
import { ContentTagsService, TAG_EDIT_KEY, TAGS_PER_ITEM, type TagKind } from './content-tags.service';

const KINDS = ['article', 'course', 'policy', 'document'] as const;

export class TagItemQueryDto {
  @IsIn(KINDS) kind!: TagKind;
  @IsUUID() refId!: string;
}

export class TagSetDto {
  @IsIn(KINDS) kind!: TagKind;
  @IsUUID() refId!: string;
  @IsArray()
  @ArrayMaxSize(TAGS_PER_ITEM)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  names!: string[];
}

/** Answer 3310 (8): the company's shared tags on help articles, courses, policies and company documents. */
@Controller('content-tags')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ContentTagsController {
  constructor(private readonly tags: ContentTagsService) {}

  private user(req: Request) {
    return req.user as ScopeUser;
  }

  // Implicit: tag names are not secret; a tag's items are only those the caller may open (checked in the service).
  @Get()
  list(@CurrentTenant() ctx: TenantContext) {
    return this.tags.list(ctx);
  }

  @Get('of')
  of(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: TagItemQueryDto) {
    return this.tags.of(ctx, this.user(req), q.kind, q.refId);
  }

  @Get(':id')
  items(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.tags.items(ctx, this.user(req), id);
  }

  @Put('of')
  @RequireAnyPermission(...Object.values(TAG_EDIT_KEY))
  set(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: TagSetDto) {
    ownSession(req);
    return this.tags.set(ctx, this.user(req), dto);
  }
}
