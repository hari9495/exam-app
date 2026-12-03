import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request, Response } from 'express';
import { IsInt, IsObject, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import type { ScopeUser } from '../access/scope';
import { CustomRequestsService } from './custom-requests.service';

export class CustomRequestDto {
  @IsUUID()
  typeId!: string;

  @IsInt()
  @Min(1)
  version!: number;

  /** Checked in full by the forms engine against the published version. */
  @IsObject()
  answers!: Record<string, unknown>;

  /** Raising for someone else (types open to HR on their behalf; needs request.raise_on_behalf for them). */
  @IsOptional()
  @IsUUID()
  personId?: string | null;
}

export class PickQueryDto {
  @IsString()
  @MaxLength(20)
  kind!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
}

const UPLOAD = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const out = (res: Response, f: { file: Buffer; name: string; contentType: string }) => {
  res.set({ 'Content-Type': f.contentType, 'Content-Disposition': `attachment; filename="${f.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  return new StreamableFile(f.file);
};

// Platform tools group 1 part 2: raising and reading company requests. No settings key: raising is for people with an
// employee record (for others: request.raise_on_behalf in scope); reading is decided per request (P02, 404 otherwise).
@Controller('custom-requests')
@UseGuards(JwtAuthGuard)
export class CustomRequestsController {
  constructor(private readonly requests: CustomRequestsService) {}

  private viewer(req: Request) {
    return this.requests.viewer(req.user as ScopeUser);
  }

  @Get('types')
  async types(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.requests.types(ctx, await this.viewer(req));
  }

  @Get('types/:id')
  async type(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.type(ctx, await this.viewer(req), id);
  }

  @Get('on-behalf')
  async onBehalf(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query('q') q = '') {
    return this.requests.onBehalf(ctx, await this.viewer(req), String(q));
  }

  @Get('pick')
  pick(@CurrentTenant() ctx: TenantContext, @Query() dto: PickQueryDto) {
    return this.requests.pick(ctx, dto.kind, dto.q ?? '');
  }

  @Post('files')
  @UseInterceptors(UPLOAD)
  upload(@CurrentTenant() ctx: TenantContext, @UploadedFile() file?: Express.Multer.File) {
    return this.requests.upload(ctx, file ? { name: file.originalname, data: file.buffer } : null);
  }

  @Post()
  async submit(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: CustomRequestDto) {
    return this.requests.submit(ctx, await this.viewer(req), dto);
  }

  @Get(':id')
  async get(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.get(ctx, await this.viewer(req), id);
  }

  @Get(':id/files/:fileId')
  async file(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return out(res, await this.requests.file(ctx, await this.viewer(req), id, fileId));
  }
}
