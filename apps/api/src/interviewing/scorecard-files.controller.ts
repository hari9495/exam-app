import { Controller, Get, Param, ParseUUIDPipe, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { FilesService } from '../documents/files.service';
import { sendTextFile } from '../documents/text-files.controller';
import { ScorecardsService, type Viewer } from './scorecards.service';

/** Answer 3328: a picture or file in a scorecard summary, for whoever may read that scorecard (the panel rule, D7). */
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ScorecardFilesController {
  constructor(
    private readonly scorecards: ScorecardsService,
    private readonly files: FilesService,
  ) {}

  @Get('interviews/:id/files/:fileId')
  async file(@CurrentTenant() ctx: TenantContext, @Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string, @Res({ passthrough: true }) res: Response) {
    const u = req.user as Viewer;
    const row = await this.scorecards.fileOf(ctx, id, { userId: u.userId, role: u.role, organizationId: u.organizationId, permissionProfileId: u.permissionProfileId }, fileId);
    return sendTextFile(res, row, await this.files.bytes(row));
  }
}
