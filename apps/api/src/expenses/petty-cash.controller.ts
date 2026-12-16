import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { MODERATE_UPLOAD_THROTTLE } from '../rate-limit-tiers';
import type { ScopeUser } from '../access/scope';
import { PettyBoxDto, PettyDecideDto, PettyReconcileDto, PettySpendDto, PettyTopUpDto } from './petty-cash-dto';
import { ExpensePettyCashService, PETTY_BILL_MAX_MB } from './petty-cash.service';

// Answer 3303 (7) petty cash. Opening a box needs expense.payout.manage; the rest is open to the implicit grant and the
// service decides (finance company-wide, or the box's holder; anyone else gets "not found").
//   GET  petty-cash                                  the boxes this person may see
//   POST petty-cash                                  open a box (name, holder)
//   GET  petty-cash/:id                              the box, its entries and the month to reconcile
//   POST petty-cash/:id/top-ups                      ask for a top-up
//   POST petty-cash/:id/top-ups/:entryId/decide      approve or reject (never the holder, never who asked)
//   POST petty-cash/:id/spends                       a spend with its bill (multipart: file + fields)
//   POST petty-cash/:id/reconcile                    count the month; a difference needs a reason
//   GET  petty-cash/:id/entries/:entryId/bill        the bill
const BILL = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: PETTY_BILL_MAX_MB * 1024 * 1024, files: 1, fields: 10 } });

@Controller('expenses')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ExpensePettyCashController {
  constructor(private readonly petty: ExpensePettyCashService) {}

  private user(req: Request) {
    return req.user as ScopeUser;
  }

  @Get('petty-cash')
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.petty.list(ctx, this.user(req));
  }

  @Post('petty-cash')
  @RequirePermissions('expense.payout.manage')
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: PettyBoxDto) {
    return this.petty.create(ctx, this.user(req), dto);
  }

  @Get('petty-cash/:id')
  get(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.petty.get(ctx, this.user(req), id);
  }

  @Post('petty-cash/:id/top-ups')
  topUp(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PettyTopUpDto) {
    return this.petty.topUp(ctx, this.user(req), id, dto.amount, dto.note);
  }

  @Post('petty-cash/:id/top-ups/:entryId/decide')
  @HttpCode(200)
  decide(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('entryId', ParseUUIDPipe) entryId: string, @Body() dto: PettyDecideDto) {
    return this.petty.decide(ctx, this.user(req), id, entryId, dto.decision, dto.note);
  }

  @Post('petty-cash/:id/spends')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(BILL)
  spend(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PettySpendDto, @UploadedFile() file?: Express.Multer.File) {
    return this.petty.spend(ctx, this.user(req), id, file, dto);
  }

  @Post('petty-cash/:id/reconcile')
  reconcile(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PettyReconcileDto) {
    return this.petty.reconcile(ctx, this.user(req), id, dto);
  }

  @Get('petty-cash/:id/entries/:entryId/bill')
  async bill(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('entryId', ParseUUIDPipe) entryId: string) {
    const out = await this.petty.bill(ctx, this.user(req), id, entryId);
    res.set({
      'Content-Type': out.contentType,
      'Content-Disposition': `inline; filename="${out.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; sandbox",
    });
    return new StreamableFile(out.file);
  }
}
