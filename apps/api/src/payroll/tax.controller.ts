import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { RequireStepUp } from '../auth/step-up.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { MODERATE_UPLOAD_THROTTLE } from '../rate-limit-tiers';
import type { ScopeUser } from '../access/scope';
import { CertificateDto, CertificateListDto, DeclarationsDto, Form12bDecisionDto, Form12bDto, Form12bQueueDto, IssueCertificateDto, PanStatusDto, PerquisiteDto, ProofDecisionDto, ProofQueueDto, ProofReminderDto, RegimeOverrideDto, RegimeRequestDto, RegimeWhatIfDto, ResidencyRequestDto, TaxWindowActionDto, WorkspaceListDto, WorkspacePatchDto } from './dto-5e';
import { TaxService } from './tax.service';

// Payroll batch 5e, income tax (M03-BUILD-DESIGN §14.5). Every route declares its key (YX-SEC-01) or is the signed-in
// person's own (no key: their workspace, declarations, proofs, tax sheet and certificates, checked against their employee
// records by the pay guard); the service checks the key's legal entities again and refuses one's own tax.
//   tax.workspace.view          employees' tax workspaces
//   tax.proof.verify            proof queue and decisions, Form 12B and residential-status checks, PAN status, perquisites (Form 12BA)
//   tax.regime.override         the regime after the cut-off, with a reason (and approving an employee's request in Approvals)
//   payroll.document.issue ⚡    the year-end certificate (Form 16 / Form 130)

const send = (res: Response, out: { file: Buffer; name: string; contentType: string }) => {
  res.set({
    'Content-Type': out.contentType,
    'Content-Disposition': `attachment; filename="${out.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(out.file);
};

@Controller('tax')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TaxController {
  constructor(private readonly tax: TaxService) {}

  private user(req: Request) {
    return req.user as ScopeUser;
  }

  // ------------------------------------------------------------------------------------------ the employee's own

  @Get('me/workspace')
  myWorkspace(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.myWorkspace(ctx, this.user(req));
  }

  @Patch('me/workspace')
  patchWorkspace(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: WorkspacePatchDto) {
    return this.tax.patchWorkspace(ctx, this.user(req), dto);
  }

  @Post('me/regime-compare')
  @HttpCode(200)
  compare(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RegimeWhatIfDto) {
    return this.tax.compare(ctx, this.user(req), dto);
  }

  @Get('me/tax-sheet')
  taxSheet(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.taxSheet(ctx, this.user(req));
  }

  @Get('me/declarations')
  declarations(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.declarations(ctx, this.user(req));
  }

  @Post('me/declarations')
  @HttpCode(200)
  declare(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: DeclarationsDto) {
    return this.tax.declare(ctx, this.user(req), dto.lines);
  }

  @Post('me/proofs/:lineId')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  proof(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('lineId', ParseUUIDPipe) lineId: string, @UploadedFile() file?: { buffer: Buffer; originalname?: string }) {
    return this.tax.addProof(ctx, this.user(req), lineId, file);
  }

  // Founder decision 6: previous-employer income (Form 12B) entered by the employee, checked by payroll.
  @Get('me/form12b')
  myForm12b(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.myForm12b(ctx, this.user(req));
  }

  @Post('me/form12b')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  submitForm12b(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: Form12bDto, @UploadedFile() file?: { buffer: Buffer; originalname?: string }) {
    return this.tax.submitForm12b(ctx, this.user(req), dto, file);
  }

  // Founder answer 3: after the cut-off, ask HR to change the regime (Approvals).
  @Post('me/regime-request')
  @HttpCode(201)
  requestRegime(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RegimeRequestDto) {
    return this.tax.requestRegime(ctx, this.user(req), dto);
  }

  // Founder answer 2: a residential-status change with the TRC, approved by payroll in the proof queue.
  @Post('me/residency')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  requestResidency(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ResidencyRequestDto, @UploadedFile() file?: { buffer: Buffer; originalname?: string }) {
    return this.tax.requestResidency(ctx, this.user(req), dto, file);
  }

  // PAY-22 NoPan: the portal's PAN-Aadhaar link confirmation, checked by payroll in the proof queue.
  @Post('me/pan-link')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  requestPanLink(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @UploadedFile() file?: { buffer: Buffer; originalname?: string }) {
    return this.tax.requestPanLink(ctx, this.user(req), file);
  }

  @Get('me/certificates')
  myCertificates(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.myCertificates(ctx, this.user(req));
  }

  @Get('me/certificates/:id/part-a')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async myPartA(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return send(res, await this.tax.myPartA(ctx, this.user(req), id));
  }

  // ------------------------------------------------------------------------------------------ payroll

  @Get('workspaces')
  @RequirePermissions('tax.workspace.view')
  workspaces(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: WorkspaceListDto) {
    return this.tax.workspaces(ctx, this.user(req), q.employeeId);
  }

  /** E2 (batch H part 2): HR declares for an employee (staff without a login). */
  @Get('employees/:employeeId/declarations')
  @RequirePermissions('tax.regime.override')
  declarationsFor(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('employeeId', ParseUUIDPipe) employeeId: string) {
    return this.tax.declarationsFor(ctx, this.user(req), employeeId);
  }

  @Post('employees/:employeeId/declarations')
  @HttpCode(200)
  @RequirePermissions('tax.regime.override')
  declareFor(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('employeeId', ParseUUIDPipe) employeeId: string, @Body() dto: DeclarationsDto) {
    return this.tax.declareFor(ctx, this.user(req), employeeId, dto.lines);
  }

  @Get('windows')
  @RequirePermissions('tax.regime.override')
  windows(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.windowsAdmin(ctx, this.user(req));
  }

  @Post('windows')
  @HttpCode(200)
  @RequirePermissions('tax.regime.override')
  setWindow(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: TaxWindowActionDto) {
    return this.tax.setWindow(ctx, this.user(req), dto);
  }

  @Post('workspaces/:id/regime')
  @HttpCode(200)
  @RequirePermissions('tax.regime.override')
  overrideRegime(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RegimeOverrideDto) {
    return this.tax.overrideRegime(ctx, this.user(req), id, dto.regime, dto.reason);
  }

  @Post('workspaces/:id/pan-status')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  panStatus(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PanStatusDto) {
    return this.tax.panStatus(ctx, this.user(req), id, dto.status, dto.reason);
  }

  @Get('proofs')
  @RequirePermissions('tax.proof.verify')
  proofQueue(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: ProofQueueDto) {
    return this.tax.proofQueue(ctx, this.user(req), q.status);
  }

  /** Answer 3305 (3): who has not sent proofs yet this tax year. */
  @Get('proofs/missing')
  @RequirePermissions('tax.proof.verify')
  missingProofs(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.tax.missingProofs(ctx, this.user(req));
  }

  @Post('proofs/remind')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  remindProofs(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ProofReminderDto) {
    return this.tax.remindProofs(ctx, this.user(req), dto.workspaceIds);
  }

  @Get('proofs/:workspaceId/lines/:lineId/files/:n')
  @RequirePermissions('tax.proof.verify')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async proofFile(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentTenant() ctx: TenantContext,
    @Param('workspaceId', ParseUUIDPipe) w: string,
    @Param('lineId', ParseUUIDPipe) l: string,
    @Param('n', ParseIntPipe) n: number,
  ) {
    return send(res, await this.tax.proofFile(ctx, this.user(req), w, l, n));
  }

  @Post('proofs/:workspaceId/lines/:lineId/decision')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  decide(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('workspaceId', ParseUUIDPipe) w: string, @Param('lineId', ParseUUIDPipe) l: string, @Body() dto: ProofDecisionDto) {
    return this.tax.decide(ctx, this.user(req), w, l, dto);
  }

  @Get('form12b')
  @RequirePermissions('tax.proof.verify')
  form12bQueue(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: Form12bQueueDto) {
    return this.tax.form12bQueue(ctx, this.user(req), q.status);
  }

  @Get('form12b/:id/file')
  @RequirePermissions('tax.proof.verify')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async form12bFile(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return send(res, await this.tax.form12bFile(ctx, this.user(req), id));
  }

  @Post('form12b/:id/decision')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  decideForm12b(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: Form12bDecisionDto) {
    return this.tax.decideForm12b(ctx, this.user(req), id, dto);
  }

  @Get('residency')
  @RequirePermissions('tax.proof.verify')
  residencyQueue(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: Form12bQueueDto) {
    return this.tax.residencyQueue(ctx, this.user(req), q.status);
  }

  @Get('residency/:id/file')
  @RequirePermissions('tax.proof.verify')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async residencyFile(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return send(res, await this.tax.residencyFile(ctx, this.user(req), id));
  }

  @Post('residency/:id/decision')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  decideResidency(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: Form12bDecisionDto) {
    return this.tax.decideResidency(ctx, this.user(req), id, dto);
  }

  @Get('pan-links')
  @RequirePermissions('tax.proof.verify')
  panLinks(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: Form12bQueueDto) {
    return this.tax.panLinkQueue(ctx, this.user(req), q.status);
  }

  @Get('pan-links/:id/file')
  @RequirePermissions('tax.proof.verify')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async panLinkFile(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return send(res, await this.tax.panLinkFile(ctx, this.user(req), id));
  }

  @Post('pan-links/:id/decision')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  decidePanLink(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: Form12bDecisionDto) {
    return this.tax.decidePanLink(ctx, this.user(req), id, dto);
  }

  @Get('perquisites')
  @RequirePermissions('tax.proof.verify')
  perquisites(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: WorkspaceListDto) {
    return this.tax.perquisites(ctx, this.user(req), q.employeeId);
  }

  @Post('perquisites')
  @RequirePermissions('tax.proof.verify')
  addPerquisite(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: PerquisiteDto) {
    return this.tax.addPerquisite(ctx, this.user(req), dto);
  }

  @Post('perquisites/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('tax.proof.verify')
  cancelPerquisite(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.tax.cancelPerquisite(ctx, this.user(req), id);
  }

  @Get('certificates')
  @RequirePermissions('payroll.document.issue')
  certificateList(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: CertificateListDto) {
    return this.tax.certificates(ctx, this.user(req), q.entityId, q.taxYear);
  }

  @Post('certificates')
  @RequirePermissions('payroll.document.issue')
  prepare(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: CertificateDto) {
    return this.tax.prepareCertificate(ctx, this.user(req), dto.employeeId, dto.taxYear);
  }

  @Post('certificates/:id/part-a')
  @HttpCode(200)
  @RequirePermissions('payroll.document.issue')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  partA(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: { buffer: Buffer }) {
    return this.tax.attachPartA(ctx, this.user(req), id, file?.buffer);
  }

  @Post('certificates/:id/issue')
  @HttpCode(200)
  @RequirePermissions('payroll.document.issue')
  @RequireStepUp()
  issue(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IssueCertificateDto) {
    return this.tax.issueCertificate(ctx, this.user(req), id, dto.confirmation);
  }
}
