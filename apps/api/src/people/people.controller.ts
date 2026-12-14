import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { STRICT_AUTH_THROTTLE } from '../rate-limit-tiers';
import { MfaService } from '../auth/mfa.service';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { RequireStepUp } from '../auth/step-up.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission, RequirePermissions } from '../rbac/permissions.decorator';
import { ownSession } from '../org-structure/org-structure.controller';
import { EmployeeHistoryService, RequestUser } from '../employee-history/employee-history.service';
import { BulkChangesService } from './bulk-changes.service';
import {
  BatchApproveDto,
  BatchListQueryDto,
  BulkCsvDto,
  DirectoryQueryDto,
  EmployeeCodeDto,
  ExtendProbationDto,
  LinkLoginDto,
  EntityQueryDto,
  OrgChartQueryDto,
  ReasonDto,
  ReassignDto,
  ReportsQueryDto,
  IncrementDto,
  IncrementLetterPreviewDto,
} from './dto';
import { PeopleService } from './people.service';
import { CustomFieldsService } from '../custom-fields/custom-fields.service';
import { toResponse } from '../custom-fields/custom-fields-config.controller';
import { CreateCustomFieldDto } from '../custom-fields/dto/create-custom-field.dto';
import { UpdateCustomFieldDto } from '../custom-fields/dto/update-custom-field.dto';
import { ProfileService } from './profile.service';
import { CustomFieldValuesDto, EmergencyContactsDto, FamilyDto, MyDataDto, PersonalDetailsDto, PrivacyNomineeDto, ProfileDecisionDto, ProfileReasonDto, ProfileRequestDto, ProfileRequestListDto, RevealDto, WorkPhoneDto, SignInMobileDto, AboutMeDto, ClearAboutMeDto, PersonTagsDto } from './profile.dto';
import { myDataPdf } from './my-data-pdf';

// People core (P01 §4.4–4.5a; M01 §3.1–3.4, §3.9–3.10). Permissions (P02 YX-SEC-01):
//   implicit grants (YX-SEC-04)   directory and org chart for employees of the company (Public fields, P02 Q4);
//                                 the team, reports and probations of one's own reporting subtree (P02 Q2)
//   employee.profile.view         everyone's record, the person behind it, every probation (HR)
//   employee.change.manage        employee codes, logins, probation extensions, bulk changes
//   employee.change.approve       approve or reject a bulk batch (never one's own, YX-SEC-11)
//   employee.personal.view        Personal class of the people in scope (P02 §4.4); the person always sees their own
//   employee.profile.edit         edit someone's Personal details (the person edits their own, §4.5)
//   employee.identity.view        masked identity / bank, full values through an audited reveal (YX-SEC-09)
//   employee.aadhaar.view         Aadhaar in full, each view audited (YX-SEC-08)
//   employee.identity.manage      raise an identity / bank change for someone (the person raises their own)
//   employee.identity.approve     approve or reject those changes (never one's own or about oneself, YX-SEC-11/13)
//   org.settings.manage           define the company's employee fields (Additional details, P18)
// Every key reaches only the people in its grants' scopes (P02 §4.3). Nothing here returns pay (founder rule R1).
@Controller('people')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PeopleController {
  constructor(
    private readonly history: EmployeeHistoryService,
    private readonly people: PeopleService,
    private readonly bulk: BulkChangesService,
    private readonly profiles: ProfileService,
    private readonly fields: CustomFieldsService,
    private readonly mfa: MfaService,
  ) {}

  private viewer(req: Request) {
    return this.history.viewer(req.user as RequestUser);
  }

  @Get('directory')
  async directory(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: DirectoryQueryDto) {
    return this.people.directory(ctx, await this.viewer(req), q);
  }

  @Get('org-chart')
  async orgChart(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: OrgChartQueryDto) {
    return this.people.orgChart(ctx, await this.viewer(req), q.asOf, q.legalEntityId);
  }

  @Get('team')
  async team(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.people.team(ctx, await this.viewer(req));
  }

  @Get('employees/:id/reports')
  async reports(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: ReportsQueryDto) {
    return this.people.reports(ctx, await this.viewer(req), id, q.scope === 'all');
  }

  @Get('employees/:id/person')
  async person(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.people.person(ctx, await this.viewer(req), id);
  }

  @Put('employees/:id/code')
  @RequirePermissions('employee.change.manage')
  async setCode(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EmployeeCodeDto) {
    ownSession(req);
    return this.people.setCode(ctx, await this.viewer(req), id, dto.employeeCode, dto.reason);
  }

  /** A login gives its holder the person's own view, pay included: a fresh second factor (P12 YX-IAM-02). */
  @Post('employees/:id/login')
  @RequirePermissions('employee.change.manage')
  @RequireStepUp()
  async linkLogin(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkLoginDto) {
    ownSession(req);
    return this.people.linkLogin(ctx, await this.viewer(req), id, dto.userId);
  }

  @Post('employees/:id/login/unlink')
  @RequirePermissions('employee.change.manage')
  @RequireStepUp()
  async unlinkLogin(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    ownSession(req);
    return this.people.unlinkLogin(ctx, await this.viewer(req), id, dto.reason);
  }

  // ---- the record by sensitivity class (P02 §4.4–4.5, step 2d) ----

  /** The signed-in person's own employee record, if they have one in this company. */
  @Get('me')
  async me(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.people.me(ctx, await this.viewer(req));
  }

  /** Who viewed my Confidential and Special data (P02 §7, P08). */
  /** PPL-33: my data as a JSON or PDF file (my own record only; recorded). */
  @Get('me/data')
  async myData(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Query() q: MyDataDto) {
    const data = await this.profiles.myData(ctx, await this.viewer(req));
    const pdf = q.format === 'pdf';
    res.set({ 'Content-Type': pdf ? 'application/pdf' : 'application/json', 'Content-Disposition': `attachment; filename="my-data.${pdf ? 'pdf' : 'json'}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    return new StreamableFile(pdf ? await myDataPdf(data) : Buffer.from(JSON.stringify(data, null, 2)));
  }

  // PPL-32: my Change identity or bank details page (my own record only).
  @Get('me/change-form')
  async myChangeForm(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.profiles.myChangeForm(ctx, await this.viewer(req));
  }

  @Get('me/access-log')
  async accessLog(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.profiles.accessLog(ctx, await this.viewer(req));
  }

  /** PPL-33: my nominee for my data rights (my own record only). */
  @Get('me/privacy-nominee')
  async myNominee(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.profiles.myNominee(ctx, await this.viewer(req));
  }

  /** Naming who acts for me on my data is a fresh-second-factor change, like my bank details. */
  @Put('me/privacy-nominee')
  @RequireStepUp()
  async setNominee(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: PrivacyNomineeDto) {
    ownSession(req);
    return this.profiles.setNominee(ctx, await this.viewer(req), dto);
  }

  @Post('me/privacy-nominee/remove')
  @HttpCode(200)
  @RequireStepUp()
  async removeNominee(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    ownSession(req);
    return this.profiles.removeNominee(ctx, await this.viewer(req));
  }

  /** PPL-46: the split pay page (the person, or HR with employee.identity.manage in scope; the service decides). */
  @Get('employees/:id/pay-split')
  async paySplit(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.paySplit(ctx, await this.viewer(req), id);
  }

  @Get('employees/:id/profile')
  async profile(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.profile(ctx, await this.viewer(req), id);
  }

  /** A full identifier: a fresh second factor, audited when it is someone else's (YX-SEC-08/09). */
  @Post('employees/:id/identity/reveal')
  @RequireStepUp()
  async reveal(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RevealDto) {
    ownSession(req);
    return this.profiles.reveal(ctx, await this.viewer(req), id, dto.field);
  }

  /** PPL-03 Activity: who did what on the record; each kind only where the viewer may see it. */
  @Get('employees/:id/activity')
  async activity(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.activity(ctx, await this.viewer(req), id);
  }

  /** T2-F 87: the person's own About me (the service allows only the person). */
  @Put('employees/:id/about-me')
  async setAboutMe(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AboutMeDto) {
    ownSession(req);
    return this.profiles.setAboutMe(ctx, await this.viewer(req), id, dto.aboutMe);
  }

  /** HR clears someone's About me with a reason (in scope; the service checks). */
  @Post('employees/:id/about-me/clear')
  @HttpCode(200)
  @RequirePermissions('employee.profile.edit')
  async clearAboutMe(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ClearAboutMeDto) {
    ownSession(req);
    return this.profiles.clearAboutMe(ctx, await this.viewer(req), id, dto.reason);
  }

  /** T2-G 2903: the person's tags; HR in scope reads them, employee.profile.edit changes them (the service checks scope). */
  @Get('employees/:id/tags')
  @RequireAnyPermission('employee.profile.view', 'employee.profile.edit')
  async tags(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.tags(ctx, await this.viewer(req), id);
  }

  @Put('employees/:id/tags')
  @RequirePermissions('employee.profile.edit')
  async setTags(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PersonTagsDto) {
    ownSession(req);
    return this.profiles.setTags(ctx, await this.viewer(req), id, dto.tagIds);
  }

  // Answer 3227 (D-082): HR sets a field worker's mobile for sign-in; it waits until the person confirms the code sent to it.
  @Post('employees/:id/sign-in-mobile')
  @HttpCode(200)
  @RequirePermissions('employee.profile.edit')
  @Throttle(STRICT_AUTH_THROTTLE)
  async signInMobile(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SignInMobileDto) {
    ownSession(req);
    const target = await this.profiles.signInMobileTarget(ctx, await this.viewer(req), id);
    const actor = (req.user as RequestUser).userId;
    if (!actor) throw new ForbiddenException('Sign in as yourself to do this.');
    const user = await this.mfa.loadUser(target.userId);
    if (!user) throw new BadRequestException('This person has no YukthiX account yet.');
    return this.mfa.setMobileForPerson({ userId: actor, organizationId: target.organizationId }, user, dto.mobileNumber, req.ip ?? null);
  }

  @Put('employees/:id/work-phone')
  async workPhone(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkPhoneDto) {
    ownSession(req);
    return this.profiles.setWorkPhone(ctx, await this.viewer(req), id, dto.workPhone ?? null);
  }

  @Put('employees/:id/personal')
  async updatePersonal(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PersonalDetailsDto) {
    ownSession(req);
    return this.profiles.updatePersonal(ctx, await this.viewer(req), id, dto);
  }

  /** PPL-03 family and nominations (Personal): HR with employee.profile.edit; each scheme's shares total 100. */
  @Put('employees/:id/family')
  async updateFamily(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FamilyDto) {
    ownSession(req);
    return this.profiles.updateFamily(ctx, await this.viewer(req), id, dto);
  }

  /** PPL-03 emergency contacts (Personal): the person edits their own; HR with employee.profile.edit. */
  @Put('employees/:id/emergency-contacts')
  async emergencyContacts(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EmergencyContactsDto) {
    ownSession(req);
    return this.profiles.setEmergencyContacts(ctx, await this.viewer(req), id, dto);
  }

  /** PPL-03 Additional details: the company's employee fields, each value only where its class lets the viewer see it. */
  @Get('employees/:id/custom-fields')
  async customFields(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.profiles.customFields(ctx, await this.viewer(req), id);
  }

  @Put('employees/:id/custom-fields')
  async setCustomFields(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CustomFieldValuesDto) {
    ownSession(req);
    return this.profiles.setCustomFields(ctx, await this.viewer(req), id, dto);
  }

  // ---- People settings: the employee fields themselves (org.settings.manage; values above) ----

  @Get('custom-fields')
  @RequirePermissions('org.settings.manage')
  async listEmployeeFields(@CurrentTenant() ctx: TenantContext, @Query('includeArchived') includeArchived?: string) {
    return (await this.fields.list(ctx, 'employee', includeArchived === 'true')).map(toResponse);
  }

  @Post('custom-fields')
  @RequirePermissions('org.settings.manage')
  async createEmployeeField(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: CreateCustomFieldDto) {
    ownSession(req);
    if (dto.entityType !== 'employee') throw new BadRequestException('entityType must be employee');
    return toResponse(await this.fields.create(ctx, dto));
  }

  @Put('custom-fields/:fieldId')
  @RequirePermissions('org.settings.manage')
  async updateEmployeeField(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('fieldId', ParseUUIDPipe) fieldId: string, @Body() dto: UpdateCustomFieldDto) {
    ownSession(req);
    return toResponse(await this.fields.update(ctx, fieldId, dto, ['employee']));
  }

  @Post('custom-fields/:fieldId/archive')
  @RequirePermissions('org.settings.manage')
  async archiveEmployeeField(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('fieldId', ParseUUIDPipe) fieldId: string) {
    ownSession(req);
    return this.fields.archive(ctx, fieldId, ['employee']);
  }

  /** Identity, bank and legal-name changes go to approval; asking needs a fresh second factor (P02 §4.5). */
  @Post('employees/:id/profile-requests')
  @RequireStepUp()
  async requestProfileChange(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileRequestDto) {
    ownSession(req);
    return this.profiles.requestChange(ctx, await this.viewer(req), id, dto);
  }

  @Get('profile-requests')
  async profileRequests(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: ProfileRequestListDto) {
    return this.profiles.listRequests(ctx, await this.viewer(req), q.status);
  }

  @Post('profile-requests/:id/approve')
  @RequirePermissions('employee.identity.approve')
  @RequireStepUp()
  async approveProfileChange(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileDecisionDto) {
    ownSession(req);
    return this.profiles.approve(ctx, await this.viewer(req), id, dto.note, dto.overrideReason);
  }

  @Post('profile-requests/:id/reject')
  @RequirePermissions('employee.identity.approve')
  async rejectProfileChange(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileReasonDto) {
    ownSession(req);
    return this.profiles.reject(ctx, await this.viewer(req), id, dto.reason);
  }

  @Post('profile-requests/:id/cancel')
  async cancelProfileChange(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileReasonDto) {
    ownSession(req);
    return this.profiles.cancel(ctx, await this.viewer(req), id, dto.reason);
  }

  // ---- probation (M01 §3.4) ----

  @Get('probations')
  async probations(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: EntityQueryDto) {
    return this.people.probations(ctx, await this.viewer(req), q.legalEntityId);
  }

  @Post('employees/:id/probation/extend')
  @RequirePermissions('employee.change.manage')
  async extendProbation(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ExtendProbationDto) {
    ownSession(req);
    return this.people.extendProbation(ctx, await this.viewer(req), id, dto.months, dto.reason);
  }

  // ---- bulk changes (M01 §3.3) ----

  @Get('change-batches')
  @RequireAnyPermission('employee.profile.view', 'employee.change.manage', 'employee.change.approve')
  async batches(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: BatchListQueryDto) {
    return this.bulk.list(ctx, await this.viewer(req), q.status);
  }

  @Post('change-batches')
  @RequirePermissions('employee.change.manage')
  async fromCsv(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: BulkCsvDto) {
    ownSession(req);
    return this.bulk.fromCsv(ctx, await this.viewer(req), dto);
  }

  @Post('change-batches/reassign')
  @RequirePermissions('employee.change.manage')
  async reassign(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ReassignDto) {
    ownSession(req);
    return this.bulk.reassign(ctx, await this.viewer(req), dto);
  }

  /** PPL-06 annual increment: pay changes, so both the change and the pay grant (R1). */
  @Post('change-batches/increment')
  @RequirePermissions('employee.change.manage', 'employee.salary.manage')
  async increment(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: IncrementDto) {
    ownSession(req);
    return this.bulk.increment(ctx, await this.viewer(req), dto);
  }

  /** PPL-06 Letters step: one person's increment letter as a marked preview PDF (pay: both grants again, R1). */
  @Post('change-batches/increment/letter-preview')
  @HttpCode(200)
  @RequirePermissions('employee.change.manage', 'employee.salary.manage')
  async incrementLetter(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Body() dto: IncrementLetterPreviewDto) {
    ownSession(req);
    const f = await this.bulk.incrementLetterPreview(ctx, await this.viewer(req), dto);
    res.set({ 'Content-Type': f.contentType, 'Content-Disposition': 'attachment; filename="preview.pdf"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    return new StreamableFile(f.file);
  }

  @Get('change-batches/:id')
  @RequireAnyPermission('employee.profile.view', 'employee.change.manage', 'employee.change.approve')
  async batch(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.bulk.get(ctx, await this.viewer(req), id);
  }

  /** Approving rewrites many people's employment facts at once: a fresh second factor (P12 YX-IAM-02). */
  @Post('change-batches/:id/approve')
  @RequirePermissions('employee.change.approve')
  @RequireStepUp()
  async approve(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BatchApproveDto) {
    ownSession(req);
    return this.bulk.approve(ctx, await this.viewer(req), id, dto.confirmRebase === true, dto.note);
  }

  @Post('change-batches/:id/reject')
  @RequirePermissions('employee.change.approve')
  async reject(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    ownSession(req);
    return this.bulk.close(ctx, await this.viewer(req), id, 'rejected', dto.reason);
  }

  @Post('change-batches/:id/cancel')
  @RequirePermissions('employee.change.manage')
  async cancel(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    ownSession(req);
    return this.bulk.close(ctx, await this.viewer(req), id, 'cancelled', dto.reason);
  }
}
