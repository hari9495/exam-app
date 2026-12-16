import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentTenant } from '../../auth/current-tenant.decorator';
import { RequireStepUp } from '../../auth/step-up.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequireAnyPermission, RequirePermissions } from '../../rbac/permissions.decorator';
import { MODERATE_UPLOAD_THROTTLE, PUBLIC_API_THROTTLE, STRICT_AUTH_THROTTLE } from '../../rate-limit-tiers';
import { LetterCosignService } from './cosign.service';
import type { ScopeUser } from '../../access/scope';
import { BulkLetterCheckDto, BulkLetterDto, ComposeTemplateDto, CosignSignDto, CosignerRolesDto, DiscardLetterDto, ExtendLetterDto, IssueLetterDto, LetterFileQueryDto, LetterPreviewDto, MyCertificateDto, SignLetterDto, SignatoryDto, StarterLetterDto, TemplatePreviewQueryDto, TemplateUploadDto } from './dto';
import { LettersService } from './letters.service';

// Letters (lifecycle 6b, LIFE-2.04 … 2.07; P05 §4.3 / §4.4). Keys (P02 YX-SEC-01), checked again per person and class:
//   letter.template.manage      Word templates: upload, starters, sample preview, switch on / off, download (a test
//                               render for a real person also needs letter.issue for them)
//   letter.issue                preview and issue letters to people in scope; the register; the company's DSC upload
//   letter.signatory.manage ⚡  who signs for each legal entity, with the signature image
//   no key (self)               my letters, my acceptance; the file route decides per letter (self, or HR in scope)
const PDF_UPLOAD = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
const out = (res: Response, f: { file: Buffer; name: string; contentType: string }) => {
  res.set({ 'Content-Type': f.contentType, 'Content-Disposition': `attachment; filename="${f.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  return new StreamableFile(f.file);
};
const meta = (req: Request) => ({ ip: req.ip ?? null, device: String(req.headers['user-agent'] ?? '').slice(0, 200) || null, assurance: 'Signed in to YukthiX, then a one-time code' });

@Controller('letters')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LettersController {
  constructor(private readonly letters: LettersService) {}

  private user(req: Request) {
    return req.user as ScopeUser;
  }

  @Get('templates')
  @RequireAnyPermission('letter.template.manage', 'letter.issue')
  templates(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.letters.templates(ctx, this.user(req));
  }

  @Post('templates')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @RequirePermissions('letter.template.manage')
  @UseInterceptors(PDF_UPLOAD)
  upload(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: TemplateUploadDto, @UploadedFile() file: Express.Multer.File) {
    return this.letters.uploadTemplate(ctx, this.user(req), dto, file);
  }

  @Post('templates/compose')
  @RequirePermissions('letter.template.manage')
  compose(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ComposeTemplateDto) {
    return this.letters.compose(ctx, this.user(req), dto);
  }

  @Get('templates/:id/paragraphs')
  @RequirePermissions('letter.template.manage')
  paragraphs(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.paragraphs(ctx, this.user(req), id);
  }

  /** The bulk wizard's preview: each person will get the letter, or why not (nothing is kept). */
  @Post('bulk/check')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  bulkCheck(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: BulkLetterCheckDto) {
    return this.letters.bulkCheck(ctx, this.user(req), dto);
  }

  @Post('bulk')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  bulk(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: BulkLetterDto) {
    return this.letters.bulk(ctx, this.user(req), dto);
  }

  @Post('templates/starter')
  @RequirePermissions('letter.template.manage')
  starter(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: StarterLetterDto) {
    return this.letters.useStarter(ctx, this.user(req), dto.letterType);
  }

  @Get('templates/:id/preview')
  @RequirePermissions('letter.template.manage')
  async templatePreview(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: TemplatePreviewQueryDto) {
    return out(res, await this.letters.templatePreview(ctx, this.user(req), id, q.personId));
  }

  @Get('templates/:id/docx')
  @RequirePermissions('letter.template.manage')
  async templateDocx(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return out(res, await this.letters.templateDocx(ctx, this.user(req), id));
  }

  /** Answer 3327: the template's extra signers' roles, in signing order (company setting). */
  @Post('templates/:id/cosigners')
  @HttpCode(200)
  @RequirePermissions('letter.template.manage')
  cosignerRoles(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CosignerRolesDto) {
    return this.letters.setCosignerRoles(ctx, this.user(req), id, dto.roles);
  }

  @Post('templates/:id/activate')
  @HttpCode(200)
  @RequirePermissions('letter.template.manage')
  activate(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.setTemplateStatus(ctx, this.user(req), id, 'active');
  }

  @Post('templates/:id/retire')
  @HttpCode(200)
  @RequirePermissions('letter.template.manage')
  retire(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.setTemplateStatus(ctx, this.user(req), id, 'retired');
  }

  @Get('signatories')
  @RequireAnyPermission('letter.signatory.manage', 'letter.issue')
  signatories(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.letters.signatories(ctx, this.user(req));
  }

  @Get('signatories/people')
  @RequirePermissions('letter.signatory.manage')
  signatoryPeople(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.letters.signatoryCandidates(ctx, this.user(req));
  }

  @Post('signatories')
  @RequireStepUp()
  @RequirePermissions('letter.signatory.manage')
  @UseInterceptors(PDF_UPLOAD)
  addSignatory(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: SignatoryDto, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.letters.addSignatory(ctx, this.user(req), dto, file);
  }

  @Post('signatories/:id/remove')
  @HttpCode(200)
  @RequireStepUp()
  @RequirePermissions('letter.signatory.manage')
  removeSignatory(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.removeSignatory(ctx, this.user(req), id);
  }

  @Post('preview')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  async preview(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Body() dto: LetterPreviewDto) {
    return out(res, await this.letters.previewLetter(ctx, this.user(req), dto));
  }

  @Post('issue')
  @RequirePermissions('letter.issue')
  issue(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: IssueLetterDto) {
    return this.letters.issue(ctx, this.user(req), dto);
  }

  /** PPL-15: issue a letter an event drafted (an offer withdrawn), after HR reviewed it. */
  @Post(':id/issue')
  @RequirePermissions('letter.issue')
  issueDraft(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.issueDraft(ctx, this.user(req), id);
  }

  /** PPL-15: the drafted letter as it would be issued (the issue preview, with its own words), for HR's review. */
  @Post(':id/preview')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  async previewDraft(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return out(res, await this.letters.previewLetter(ctx, this.user(req), { draftId: id }));
  }

  /** PPL-15: a draft HR will not send, with the reason (kept for the audit). */
  @Post(':id/discard')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  discard(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DiscardLetterDto) {
    return this.letters.discardDraft(ctx, this.user(req), id, dto.reason);
  }

  /** Answer 3325 (1): an issued letter nobody has accepted yet, recalled with the reason (company setting, audited). */
  @Post(':id/recall')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  recall(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DiscardLetterDto) {
    return this.letters.recall(ctx, this.user(req), id, dto.reason);
  }

  /** Answer 3325 (2): a later accept-by date for a letter still waiting for acceptance (company setting, audited). */
  @Post(':id/accept-by')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  extend(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ExtendLetterDto) {
    return this.letters.extend(ctx, this.user(req), id, dto.acceptBy);
  }

  /** Answer 3325 (3): a scanned paper-signed copy (PDF, JPG or PNG; virus-scanned; company setting, audited). */
  @Post(':id/paper-copy')
  @HttpCode(200)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @RequirePermissions('letter.issue')
  @UseInterceptors(PDF_UPLOAD)
  paperCopy(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.letters.paperCopy(ctx, this.user(req), id, file);
  }

  /** PPL-28: a held letter (an exit's relieving letter waiting for clearance) released: made and issued as usual. */
  @Post(':id/release')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  release(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.release(ctx, this.user(req), id);
  }

  /** A letter that could not be made, made again with its reference. */
  @Post(':id/render')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  retryRender(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.retryRender(ctx, this.user(req), id);
  }

  @Get('issued')
  @RequirePermissions('letter.issue')
  register(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query('personId') personId?: string) {
    return this.letters.register(ctx, this.user(req), personId && /^[0-9a-f-]{36}$/i.test(personId) ? personId : undefined);
  }

  @Post(':id/signature')
  @HttpCode(200)
  @RequirePermissions('letter.issue')
  @UseInterceptors(PDF_UPLOAD)
  attachSignature(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.letters.attachSignature(ctx, this.user(req), id, file?.buffer);
  }

  @Get('me/certificates')
  certificates(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.letters.myCertificates(ctx, this.user(req));
  }

  @Post('me/certificates')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  certificate(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: MyCertificateDto) {
    return this.letters.myCertificate(ctx, this.user(req), dto);
  }

  @Get('me')
  mine(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.letters.mine(ctx, this.user(req));
  }

  @Get(':id/file')
  async file(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: LetterFileQueryDto) {
    return out(res, await this.letters.file(ctx, this.user(req), id, q.which ?? 'letter'));
  }

  @Post(':id/sign/code')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  signCode(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.letters.signCode(ctx, this.user(req), id, req.ip ?? null);
  }

  @Post(':id/sign')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  sign(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SignLetterDto) {
    return this.letters.sign(ctx, this.user(req), id, dto, meta(req));
  }
}

/**
 * Answer 3327: an extra signer's link, opened by them without signing in. Public by design, like the careers, web-form
 * and shared-document pages: the company comes from the link, the token (only its hash is kept) is checked inside the
 * company's forced-RLS tenant, and the signer sees that one letter only. Rate-limited; the code has the usual OTP limits.
 */
@Controller('public/letters/sign')
export class PublicLetterSignController {
  constructor(private readonly cosign: LetterCosignService) {}

  @Get(':org/:token')
  @Throttle(PUBLIC_API_THROTTLE)
  view(@Param('org') org: string, @Param('token') token: string) {
    return this.cosign.view(org, token.slice(0, 100));
  }

  @Get(':org/:token/file')
  @Throttle(PUBLIC_API_THROTTLE)
  async file(@Res({ passthrough: true }) res: Response, @Param('org') org: string, @Param('token') token: string) {
    const f = await this.cosign.file(org, token.slice(0, 100));
    res.set({ 'X-Robots-Tag': 'noindex' });
    return out(res, f);
  }

  @Post(':org/:token/code')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  code(@Req() req: Request, @Param('org') org: string, @Param('token') token: string) {
    return this.cosign.code(org, token.slice(0, 100), req.ip ?? null);
  }

  @Post(':org/:token/sign')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  sign(@Req() req: Request, @Param('org') org: string, @Param('token') token: string, @Body() dto: CosignSignDto) {
    return this.cosign.sign(org, token.slice(0, 100), dto, { ip: req.ip ?? null, device: String(req.headers['user-agent'] ?? '').slice(0, 200) || null });
  }

  @Post(':org/:token/decline')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  decline(@Param('org') org: string, @Param('token') token: string, @Body() dto: DiscardLetterDto) {
    return this.cosign.decline(org, token.slice(0, 100), dto.reason);
  }
}
