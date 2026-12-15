import { BadRequestException, Controller, HttpCode, Post, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { MODERATE_UPLOAD_THROTTLE } from '../rate-limit-tiers';
import { assertOwnSession } from '../service-desk/desk-access';
import { companyContext } from '../org-structure/org-structure.service';
import { TEXT_FILE_AREA, TEXT_FILE_TYPES } from '../common/rich-text-scope';
import { FilesService } from './files.service';

/** What a record's /files/:fileId route answers: the bytes as a download that never runs in the page. */
export function sendTextFile(res: Response, f: { fileName: string; mime: string }, bytes: Buffer) {
  res.set({ 'Content-Type': f.mime, 'Content-Disposition': `attachment; filename="${f.fileName.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  return new StreamableFile(bytes);
}

const UPLOAD = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

/**
 * Answer 3328: a picture or file pasted, dropped or chosen in a rich text box. Stored as the writer's own upload and
 * virus-checked; it belongs to nothing until a record saves text that points at it (prepareRichText keeps only the
 * writer's own uploads), and it opens only through that record's /files/:fileId route, for people who may see the record.
 */
@Controller('text-files')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TextFilesController {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
  ) {}

  @Post()
  @HttpCode(201)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(UPLOAD)
  async upload(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @UploadedFile() file: Express.Multer.File | undefined) {
    assertOwnSession(req);
    if (!file?.buffer?.length) throw new BadRequestException('Choose a picture or file to add.');
    const c = companyContext(ctx);
    const f = await this.tenantPrisma.forTenant(c, (tx) => this.files.storeIn(tx, c, { area: TEXT_FILE_AREA, name: file.originalname, data: file.buffer, allowedMime: TEXT_FILE_TYPES, maxMb: 10, via: 'staff' }));
    // Scanned once committed. Infected is refused here; without a scanner it stays pending and its route serves it only once clean.
    await this.files.scan(c.organizationId, f.id).catch(() => false);
    const row = await this.tenantPrisma.forTenant(c, (tx) => tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: f.id }, select: { scanStatus: true } }));
    if (row.scanStatus === 'infected') throw new BadRequestException({ statusCode: 400, code: 'FILE_INFECTED', message: `${f.fileName} failed the virus check and was not added.` });
    return { id: f.id, name: f.fileName, mime: f.mime, size: f.size, scan: row.scanStatus };
  }
}
