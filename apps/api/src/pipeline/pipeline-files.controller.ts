import { Controller, Get, Param, ParseUUIDPipe, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { companyContext } from '../org-structure/org-structure.service';
import { textFileOf } from '../common/rich-text-scope';
import { FilesService } from '../documents/files.service';
import { sendTextFile } from '../documents/text-files.controller';
import { PipelineService } from './pipeline.service';

const id = new ParseUUIDPipe();

/** Answer 3328: a picture or file in a candidate's notes opens for whoever may read those notes, and only if a note points at it. */
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PipelineFilesController {
  constructor(
    private readonly pipeline: PipelineService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
  ) {}

  @Get('entries/:id/files/:fileId')
  @RequireAnyPermission('results:view', 'candidate:view')
  async file(@CurrentTenant() tenant: TenantContext, @CurrentUserId() userId: string, @Param('id', id) entryId: string, @Param('fileId', id) fileId: string, @Res({ passthrough: true }) res: Response) {
    const notes = (await this.pipeline.listFeedback(tenant, entryId, userId)).map((f) => f.note);
    const c = companyContext(tenant);
    const row = await this.tenantPrisma.forTenant(c, (tx) => textFileOf(tx, c, notes, fileId));
    return sendTextFile(res, row, await this.files.bytes(row));
  }
}
