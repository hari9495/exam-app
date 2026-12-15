import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { RequireStepUp } from '../auth/step-up.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission, RequirePermissions } from '../rbac/permissions.decorator';
import { MODERATE_UPLOAD_THROTTLE, STRICT_AUTH_THROTTLE } from '../rate-limit-tiers';
import type { ScopeUser } from '../access/scope';
import { ActiveDto, OptionalYearQueryDto, ConsentDto, EligibilityOverrideDto, MonthQueryDto, NightConfirmDto, NightOptInDto, OtClaimDto, OtPlanDto, OtRuleDto, OverrideDto, PatternAssignDto, PatternDto, PeriodDto, RegisterQueryDto, RosterBulkDto, RosterCellsDto, RosterCopyDto, SafeguardDto, ShiftDetailsDto, ShiftDto, ShiftTimesDto, SwapDto, AvailabilityDto, GiveawayDto, TimesheetDto, UnlockDto, WeekQueryDto, WithdrawConsentDto, YearQueryDto, MonthEntityQueryDto, YearEntityQueryDto, NotSentQueryDto } from './dto';
import { LeaveService } from './leave.service';
import { RosterPublishDto } from './roster-ops.dto';
import { NightWorkService } from './night-work.service';
import { OvertimeService } from './overtime.service';
import { PeriodsService } from './periods.service';
import { RosterService } from './roster.service';
import { AvailabilityService } from './availability.service';
import { TimesheetService } from './timesheet.service';
import { TimesheetFilesService } from './timesheet-files.service';
import { TimeInsightsService } from './insights.service';

const ATTACHMENT = FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const sendFile = (res: Response, out: { file: Buffer; name: string; contentType: string }) => {
  res.set({ 'Content-Type': out.contentType, 'Content-Disposition': `inline; filename="${out.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; sandbox" });
  return new StreamableFile(out.file);
};

// M02 Time and leave, batch 2. Permissions (P02 YX-SEC-01), checked again in the services:
//   no key (self)                  my shifts and swaps, my overtime claims, my timesheet, my night-work protection
//                                  and consents (opt-in, confirm with a one-time code, withdraw)
//   implicit (YX-SEC-04)           a manager plans and publishes their team's roster and sees its overtime
//   roster.manage                  HR plans and publishes rosters of the people in scope
//   leave.settings.manage          company-wide set-up: shifts, patterns, OT rules, night-work records (projects: Projects P-1)
//   leave.approve                  HR overrides an OT limit with a reason (never one's own)
//   leave.eligibility.override     HR lets a person through a leave eligibility check with a reason
//   attendance.view                HR: overtime review, the payroll feed preview and the registers of people in scope
//   attendance.lock (+ step-up)    lock / unlock an attendance month of a legal entity in scope
// Approvals run through the shared P03 inbox (/workflow/approvals).
@Controller('time')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TimeOpsController {
  constructor(
    private readonly roster: RosterService,
    private readonly availability: AvailabilityService,
    private readonly overtime: OvertimeService,
    private readonly timesheets: TimesheetService,
    private readonly sheetFiles: TimesheetFilesService,
    private readonly insights: TimeInsightsService,
    private readonly periods: PeriodsService,
    private readonly leave: LeaveService,
    private readonly night: NightWorkService,
  ) {}

  private user(req: Request) {
    return req.user as ScopeUser;
  }

  // ------------------------------------------------------------------------------------------ set-up (company-wide)

  @Get('shifts/setup')
  @RequirePermissions('leave.settings.manage')
  shiftSetup(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.roster.overview(ctx, this.user(req));
  }

  @Post('shifts')
  @RequirePermissions('leave.settings.manage')
  createShift(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ShiftDto) {
    return this.roster.createShift(ctx, this.user(req), dto);
  }

  @Put('shifts/:id')
  @RequirePermissions('leave.settings.manage')
  updateShift(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShiftDetailsDto) {
    return this.roster.updateShift(ctx, this.user(req), id, dto);
  }

  @Post('shifts/:id/versions')
  @RequirePermissions('leave.settings.manage')
  shiftVersion(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShiftTimesDto) {
    return this.roster.addShiftVersion(ctx, this.user(req), id, dto);
  }

  @Post('patterns')
  @RequirePermissions('leave.settings.manage')
  createPattern(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: PatternDto) {
    return this.roster.createPattern(ctx, this.user(req), dto);
  }

  @Post('patterns/:id/active')
  @HttpCode(200)
  @RequirePermissions('leave.settings.manage')
  patternActive(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ActiveDto) {
    return this.roster.setPatternActive(ctx, this.user(req), id, dto.active);
  }

  @Post('patterns/:id/assign')
  @RequirePermissions('leave.settings.manage')
  assignPattern(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PatternAssignDto) {
    return this.roster.assignPattern(ctx, this.user(req), id, dto);
  }

  @Post('pattern-assignments/:id/remove')
  @HttpCode(200)
  @RequirePermissions('leave.settings.manage')
  removePatternAssignment(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.roster.removePatternAssignment(ctx, this.user(req), id);
  }

  @Post('ot-rules')
  @RequirePermissions('leave.settings.manage')
  createOtRule(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: OtRuleDto) {
    return this.overtime.createRule(ctx, this.user(req), dto);
  }

  @Post('ot-rules/:id/remove')
  @HttpCode(200)
  @RequirePermissions('leave.settings.manage')
  removeOtRule(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.overtime.removeRule(ctx, this.user(req), id);
  }

  // Projects P-1 (answer 1402): Time's project editor moved to Projects (POST|PUT /projects).

  @Post('night/consents')
  @RequirePermissions('leave.settings.manage')
  addConsent(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: ConsentDto) {
    return this.roster.addConsent(ctx, this.user(req), dto);
  }

  @Post('night/consents/:id/withdraw')
  @HttpCode(200)
  @RequirePermissions('leave.settings.manage')
  withdrawConsent(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WithdrawConsentDto) {
    return this.roster.withdrawConsent(ctx, this.user(req), id, dto.on);
  }

  @Post('night/safeguards')
  @RequirePermissions('leave.settings.manage')
  attest(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: SafeguardDto) {
    return this.roster.attestSafeguard(ctx, this.user(req), dto);
  }

  // ------------------------------------------------------------------------------------------ roster (team / roster.manage)

  @Get('roster')
  rosterWeek(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: WeekQueryDto) {
    return this.roster.roster(ctx, this.user(req), q.week);
  }

  @Put('roster/cells')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  rosterCells(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RosterCellsDto) {
    return this.roster.setCells(ctx, this.user(req), dto.cells);
  }

  /** Batch A B6 (answer 2316): change shift, weekly off or penalty policy for the ticked people from a date. */
  @Post('roster/bulk')
  @HttpCode(200)
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  rosterBulk(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RosterBulkDto) {
    return this.roster.bulk(ctx, this.user(req), dto);
  }

  @Post('roster/copy')
  @HttpCode(200)
  rosterCopy(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RosterCopyDto) {
    return this.roster.copyWeek(ctx, this.user(req), dto.fromWeek, dto.toWeek);
  }

  @Post('roster/publish')
  @HttpCode(200)
  rosterPublish(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: RosterPublishDto) {
    return this.roster.publish(ctx, this.user(req), dto.week, 14, dto.reason);
  }

  // TIM-05 Staff: my week, and my team's published roster when the company allows it (roster.staff_see_team).
  @Get('roster/team')
  rosterTeam(@CurrentTenant() ctx: TenantContext, @Query() q: WeekQueryDto) {
    return this.roster.team(ctx, q.week);
  }

  // ------------------------------------------------------------------------------------------ me

  // Founder decisions 9 Oct 2026: the night-work opt-in (only the person turns it off) and the worker's own
  // confirmation (one-time code) and withdrawal of a consent HR recorded.
  @Get('me/night-work')
  myNightWork(@CurrentTenant() ctx: TenantContext) {
    return this.night.me(ctx);
  }

  @Put('me/night-work/opt-in')
  nightOptIn(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: NightOptInDto) {
    return this.night.setOptIn(ctx, this.user(req), dto.optIn);
  }

  @Post('me/night-consents/:id/code')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  nightCode(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.night.sendCode(ctx, this.user(req), id, req.ip ?? null);
  }

  @Post('me/night-consents/:id/confirm')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  nightConfirm(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NightConfirmDto) {
    return this.night.confirm(ctx, this.user(req), id, dto.code);
  }

  @Post('me/night-consents/:id/withdraw')
  @HttpCode(200)
  nightWithdraw(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.night.withdraw(ctx, this.user(req), id);
  }

  @Get('me/shifts')
  myShifts(@CurrentTenant() ctx: TenantContext, @Query() q: WeekQueryDto) {
    return this.roster.mine(ctx, q.week);
  }

  @Post('me/swaps')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  swap(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: SwapDto) {
    return this.roster.requestSwap(ctx, this.user(req), dto);
  }

  @Post('me/swaps/:id/withdraw')
  @HttpCode(200)
  withdrawSwap(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.roster.withdrawSwap(ctx, this.user(req), id);
  }

  // Answer 3320 (2): the days I cannot work.
  @Post('me/availability')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  addAvailability(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: AvailabilityDto) {
    return this.availability.add(ctx, this.user(req), dto);
  }

  @Post('me/availability/:id/end')
  @HttpCode(200)
  endAvailability(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.availability.end(ctx, this.user(req), id);
  }

  // Answer 3320 (3): give a shift to a teammate, or drop it.
  @Post('me/giveaways')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  giveaway(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: GiveawayDto) {
    return this.roster.requestGiveaway(ctx, this.user(req), dto);
  }

  @Post('me/giveaways/:id/withdraw')
  @HttpCode(200)
  withdrawGiveaway(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.roster.withdrawGiveaway(ctx, this.user(req), id);
  }

  @Get('me/overtime')
  myOvertime(@CurrentTenant() ctx: TenantContext) {
    return this.overtime.me(ctx);
  }

  @Post('me/overtime')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  claim(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: OtClaimDto) {
    return this.overtime.claim(ctx, this.user(req), dto);
  }

  /** TIM-07 Ot: ask ahead for overtime; the manager approves through P03. */
  @Post('me/overtime/plans')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  planOvertime(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: OtPlanDto) {
    return this.overtime.plan(ctx, this.user(req), dto);
  }

  @Post('me/overtime/plans/:id/withdraw')
  @HttpCode(200)
  withdrawPlan(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.overtime.withdrawPlan(ctx, this.user(req), id);
  }

  /** TIM-07 Ot: a manager (or leave.approve over the person) pre-approves overtime for someone; approved at once. */
  @Post('team/overtime/plans/:employeeId')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  planOvertimeFor(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('employeeId', ParseUUIDPipe) employeeId: string, @Body() dto: OtPlanDto) {
    return this.overtime.planFor(ctx, this.user(req), employeeId, dto);
  }

  @Post('me/overtime/:id/withdraw')
  @HttpCode(200)
  withdrawClaim(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.overtime.withdraw(ctx, this.user(req), id);
  }

  // Tier 3 items 88 and 89: my strip against my team's average and the year's leave by type (no key: the caller's own;
  // a manager's team chart is totals only, never one person's numbers).
  @Get('me/insights')
  myInsights(@CurrentTenant() ctx: TenantContext, @Query() q: OptionalYearQueryDto) {
    return this.insights.mine(ctx, q.year ? Number(q.year) : undefined);
  }

  // Tier 3 item 94: files on my week (no key: the caller's own week only).
  @Post('me/timesheet/:id/files')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(ATTACHMENT)
  addSheetFile(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.sheetFiles.add(ctx, id, file);
  }

  @Delete('me/timesheet/:id/files/:fileId')
  removeSheetFile(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return this.sheetFiles.remove(ctx, id, fileId);
  }

  @Get('me/timesheet/:id/files/:fileId')
  async mySheetFile(@Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return sendFile(res, await this.sheetFiles.mineFile(ctx, id, fileId));
  }

  // The week's approvers (implicit: a line's approver or a holder of its approval task; the service checks).
  // 3012: the week's files for its approver (the Approvals inbox lists them with Open).
  @Get('timesheets/:id/files')
  approverSheetFiles(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.sheetFiles.approverList(ctx, this.user(req), id);
  }

  @Get('timesheets/:id/files/:fileId')
  async approverSheetFile(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return sendFile(res, await this.sheetFiles.approverFile(ctx, this.user(req), id, fileId));
  }

  @Get('me/timesheet')
  myWeek(@CurrentTenant() ctx: TenantContext, @Query() q: WeekQueryDto) {
    return this.timesheets.week(ctx, q.week);
  }

  // Keka ideas (2026-11): my weeks of a year (hours and status), for the Time summary.
  @Get('me/timesheet/summary')
  myYear(@CurrentTenant() ctx: TenantContext, @Query() q: YearQueryDto) {
    return this.timesheets.summary(ctx, Number(q.year));
  }

  // Batch D A14 (answer 2536): the Home nudge when today has no hours yet.
  @Get('me/timesheet/nudge')
  myNudge(@CurrentTenant() ctx: TenantContext) {
    return this.timesheets.nudge(ctx);
  }

  // T2-D 55: the projects I am or was on, with my allocations and my hours booked and approved.
  @Get('me/timesheet/projects')
  myProjects(@CurrentTenant() ctx: TenantContext) {
    return this.timesheets.myProjects(ctx);
  }

  // Batch D A5 (answer 2534): my past weeks never sent (none saved, a draft, or sent back); `weeks` up to 52 ("Show older").
  @Get('me/timesheet/not-sent')
  myNotSent(@CurrentTenant() ctx: TenantContext, @Query() q: NotSentQueryDto) {
    return this.timesheets.notSent(ctx, q.weeks ? Number(q.weeks) : undefined);
  }

  @Put('me/timesheet')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  saveWeek(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: TimesheetDto) {
    return this.timesheets.save(ctx, this.user(req), dto.week, dto.lines);
  }

  @Post('me/timesheet/submit')
  @HttpCode(200)
  submitWeek(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: WeekQueryDto) {
    return this.timesheets.submit(ctx, this.user(req), dto.week);
  }

  @Post('me/timesheet/:id/withdraw')
  @HttpCode(200)
  withdrawWeek(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.timesheets.withdraw(ctx, this.user(req), id);
  }

  // ------------------------------------------------------------------------------------------ team and HR

  @Get('overtime')
  otReview(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: MonthEntityQueryDto) {
    return this.overtime.review(ctx, this.user(req), q.month, q.legalEntityId);
  }

  @Post('overtime/:id/override')
  @HttpCode(200)
  @RequirePermissions('leave.approve')
  otOverride(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OverrideDto) {
    return this.overtime.override(ctx, this.user(req), id, dto.reason);
  }

  @Post('people/:employeeId/eligibility-override')
  @RequirePermissions('leave.eligibility.override')
  eligibility(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('employeeId', ParseUUIDPipe) employeeId: string, @Body() dto: EligibilityOverrideDto) {
    return this.leave.overrideEligibility(ctx, this.user(req), employeeId, dto);
  }

  @Get('periods')
  @RequireAnyPermission('attendance.lock', 'attendance.lock.approve')
  periodsOf(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: YearEntityQueryDto) {
    return this.periods.periods(ctx, this.user(req), q.year, q.legalEntityId);
  }

  @Get('periods/preflight')
  @RequireAnyPermission('attendance.lock', 'attendance.lock.approve')
  preflight(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: PeriodDto) {
    return this.periods.preflight(ctx, this.user(req), q.legalEntityId, q.month);
  }

  @Post('periods/lock')
  @HttpCode(200)
  @RequirePermissions('attendance.lock')
  @RequireStepUp()
  lock(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: PeriodDto) {
    return this.periods.lock(ctx, this.user(req), dto.legalEntityId, dto.month);
  }

  @Post('periods/unlock')
  @HttpCode(200)
  @RequirePermissions('attendance.lock')
  @RequireStepUp()
  unlock(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: UnlockDto) {
    return this.periods.unlock(ctx, this.user(req), dto.legalEntityId, dto.month, dto.reason);
  }

  @Get('payroll-feed')
  @RequirePermissions('attendance.view')
  feed(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: PeriodDto) {
    return this.periods.feed(ctx, this.user(req), q.legalEntityId, q.month);
  }

  @Get('registers')
  @RequirePermissions('attendance.view')
  registers(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: MonthQueryDto) {
    return this.periods.registers(ctx, this.user(req), q.month);
  }

  @Get('registers/:type/export')
  @RequirePermissions('attendance.view')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async exportRegister(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('type') type: string, @Query() q: RegisterQueryDto): Promise<StreamableFile> {
    const out = await this.periods.exportRegister(ctx, this.user(req), type === 'leave' ? 'leave' : 'muster', q.locationId, q.month, q.format);
    res.set({ 'Content-Type': out.contentType, 'Content-Disposition': `attachment; filename="${out.name.replace(/[^A-Za-z0-9._-]/g, '_')}"`, 'Cache-Control': 'no-store' });
    return new StreamableFile(out.file);
  }
}
