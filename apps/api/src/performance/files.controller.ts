import { Controller, Get, Param, ParseUUIDPipe, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import type { ScopeUser } from '../access/scope';
import { FilesService } from '../documents/files.service';
import { sendTextFile } from '../documents/text-files.controller';
import { PerformanceGoalsService } from './goals.service';

const id = new ParseUUIDPipe();

/**
 * Answer 3328: pictures and files in performance rich text. Each opens for whoever may read the record it is in (the
 * record's own read rules), and only when that record's text points at it; anything else is 404.
 */
@Controller('performance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PerformanceFilesController {
  constructor(
    private readonly goals: PerformanceGoalsService,
    private readonly files: FilesService,
  ) {}

  @Get('goals/:id/files/:fileId')
  async goalFile(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) goalId: string, @Param('fileId', id) fileId: string, @Res({ passthrough: true }) res: Response) {
    const row = await this.goals.file(ctx, req.user as ScopeUser, goalId, fileId);
    return sendTextFile(res, row, await this.files.bytes(row));
  }
}
