import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequireAnyPermission } from '../rbac/permissions.decorator';
import { ownSession } from '../org-structure/org-structure.controller';
import { EmployeeHistoryService, RequestUser } from '../employee-history/employee-history.service';
import { MODERATE_UPLOAD_THROTTLE, PUBLIC_APPLY_THROTTLE, STRICT_AUTH_THROTTLE, STRICT_WALK_IN_THROTTLE } from '../rate-limit-tiers';
import { PublicApplicationsThrottlerGuard } from '../public-applications/public-applications.throttler.guard';
import { ASKABLE_KINDS, ASKED_BY, EXTENSION_REASONS, REFUSAL_REASONS } from './data-request-rules';
import { DataRequestsService } from './data-requests.service';
import { MyDataDto } from './profile.dto';
import { myDataPdf } from './my-data-pdf';

export class AskDataRequestDto {
  @IsIn(ASKABLE_KINDS as unknown as string[]) kind!: string;
  @IsOptional() @IsString() @Length(0, 2000) note?: string;
}
export class LogDataRequestDto extends AskDataRequestDto {
  // Exactly one of the three (the service checks): an employee or former employee, a pre-boarding hire, a candidate.
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsUUID() preboardingId?: string;
  @IsOptional() @IsUUID() candidateId?: string;
  /** Part 4: a nominee (checked against the nominee on record) or a representative asks for the person. */
  @IsOptional() @IsIn(ASKED_BY as unknown as string[]) askedBy?: 'nominee' | 'representative';
  @IsOptional() @IsString() @Length(0, 100) askerName?: string;
  @IsOptional() @IsString() @Length(0, 40) askerRelation?: string;
  @IsOptional() @IsEmail() @Length(0, 200) askerEmail?: string;
  @IsOptional() @Matches(/^[0-9+ -]{6,20}$/, { message: 'Enter a phone number.' }) askerPhone?: string;
}
export class VersionDto {
  @IsInt() @Min(0) version!: number;
}
export class ReadyDataRequestDto extends VersionDto {
  /** Part 4: a grievance's answer (required for a grievance). */
  @IsOptional() @IsString() @Length(0, 100_000) reply?: string; // words are counted after cleaning (4,000)
}
export class PortalCodeDto {
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit code.' }) code!: string;
}
export class AssignDataRequestDto extends VersionDto {
  @IsUUID() userId!: string;
}
export class ItemDataRequestDto extends VersionDto {
  @IsIn(['done', 'blocked']) state!: 'done' | 'blocked';
  @IsOptional() @IsString() @Length(0, 200) keptReason?: string;
  /** A correction row: what was corrected (required to mark it done). */
  @IsOptional() @IsString() @Length(0, 1000) corrected?: string;
}
export class ExtendDataRequestDto extends VersionDto {
  @IsIn(EXTENSION_REASONS as unknown as string[]) reason!: string;
}
export class RefuseDataRequestDto extends VersionDto {
  @IsIn(REFUSAL_REASONS as unknown as string[]) reason!: string;
}
export class SendCodeDto extends VersionDto {
  /** Answer 3208: which contact on record; the address itself is never taken from the caller. */
  @IsIn(['email', 'phone']) to!: 'email' | 'phone';
}
export class CheckCodeDto extends VersionDto {
  @Matches(/^[0-9]{6}$/, { message: 'Enter the 6-digit code.' }) code!: string;
}
export class PeopleSearchDto {
  @IsOptional() @IsString() @Length(0, 60) q?: string;
}

const id = new ParseUUIDPipe();

// DSAR part 1 (PLT-27). The person's own requests under people/me (their own session only); the officer's tracker under
// privacy/data-requests for privacy.request.handle (refusals: privacy.request.approve). Scope, the second person and
// the company switch are checked in the service.
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DataRequestsController {
  constructor(
    private readonly requests: DataRequestsService,
    private readonly history: EmployeeHistoryService,
  ) {}

  private viewer(req: Request) {
    ownSession(req);
    return this.history.viewer(req.user as RequestUser);
  }

  @Get('people/me/data-requests')
  async mine(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.requests.mine(ctx, await this.viewer(req));
  }

  @Post('people/me/data-requests')
  @Throttle(MODERATE_UPLOAD_THROTTLE)
  async ask(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: AskDataRequestDto) {
    return this.requests.ask(ctx, await this.viewer(req), dto);
  }

  @Post('people/me/data-requests/:id/confirm')
  @HttpCode(200)
  async confirm(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string) {
    return this.requests.confirm(ctx, await this.viewer(req), requestId);
  }

  @Get('people/me/data-requests/:id/answer')
  async answer(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Query() q: MyDataDto) {
    const data = await this.requests.answer(ctx, await this.viewer(req), requestId);
    const pdf = q.format === 'pdf';
    res.set({ 'Content-Type': pdf ? 'application/pdf' : 'application/json', 'Content-Disposition': `attachment; filename="${data.request}.${pdf ? 'pdf' : 'json'}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    return new StreamableFile(pdf ? await myDataPdf(data) : Buffer.from(JSON.stringify(data, null, 2)));
  }

  @Get('privacy/data-requests')
  @RequireAnyPermission('privacy.request.handle', 'privacy.request.approve')
  async list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.requests.list(ctx, await this.viewer(req));
  }

  @Get('privacy/data-requests/people')
  @RequireAnyPermission('privacy.request.handle')
  async people(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Query() q: PeopleSearchDto) {
    return this.requests.people(ctx, await this.viewer(req), q.q ?? '');
  }

  @Post('privacy/data-requests')
  @RequireAnyPermission('privacy.request.handle')
  async log(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: LogDataRequestDto) {
    return this.requests.log(ctx, await this.viewer(req), dto);
  }

  /** A former employee's or pre-boarding hire's answer: they have no sign-in, so the officer hands it over. */
  @Get('privacy/data-requests/:id/answer')
  @RequireAnyPermission('privacy.request.handle')
  async officerAnswer(@Req() req: Request, @Res({ passthrough: true }) res: Response, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Query() q: MyDataDto) {
    const data = await this.requests.officerAnswer(ctx, await this.viewer(req), requestId);
    const pdf = q.format === 'pdf';
    res.set({ 'Content-Type': pdf ? 'application/pdf' : 'application/json', 'Content-Disposition': `attachment; filename="${data.request}.${pdf ? 'pdf' : 'json'}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    return new StreamableFile(pdf ? await myDataPdf(data) : Buffer.from(JSON.stringify(data, null, 2)));
  }

  @Get('privacy/data-requests/:id')
  @RequireAnyPermission('privacy.request.handle', 'privacy.request.approve')
  async record(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string) {
    return this.requests.record(ctx, await this.viewer(req), requestId);
  }

  @Post('privacy/data-requests/:id/identity')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.handle')
  async identity(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: VersionDto) {
    return this.requests.documentsChecked(ctx, await this.viewer(req), requestId, dto.version);
  }

  /** Part 4 (answer 3168): the second person accepts a nominee's or a representative's request. */
  @Post('privacy/data-requests/:id/identity/second')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.approve')
  async secondCheck(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: VersionDto) {
    return this.requests.secondCheck(ctx, await this.viewer(req), requestId, dto.version);
  }

  @Post('privacy/data-requests/:id/assign')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.handle')
  async assign(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: AssignDataRequestDto) {
    return this.requests.assign(ctx, await this.viewer(req), requestId, dto);
  }

  @Post('privacy/data-requests/:id/items/:itemId')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.handle')
  async item(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Param('itemId', id) itemId: string, @Body() dto: ItemDataRequestDto) {
    return this.requests.item(ctx, await this.viewer(req), requestId, itemId, dto);
  }

  @Post('privacy/data-requests/:id/extend')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.handle')
  async extend(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: ExtendDataRequestDto) {
    return this.requests.extend(ctx, await this.viewer(req), requestId, dto);
  }

  @Post('privacy/data-requests/:id/ready')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.handle')
  async ready(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: ReadyDataRequestDto) {
    return this.requests.ready(ctx, await this.viewer(req), requestId, dto.version, dto.reply);
  }

  @Post('privacy/data-requests/:id/close')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.handle')
  async close(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: VersionDto) {
    return this.requests.close(ctx, await this.viewer(req), requestId, dto.version);
  }

  @Post('privacy/data-requests/:id/refuse')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.approve')
  async refuse(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: RefuseDataRequestDto) {
    return this.requests.refuse(ctx, await this.viewer(req), requestId, dto);
  }

  /** DSAR part 3: the second person (approve key, never the handler) runs the erasure. */
  @Post('privacy/data-requests/:id/erase')
  @HttpCode(200)
  @RequireAnyPermission('privacy.request.approve')
  async erase(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: VersionDto) {
    return this.requests.erase(ctx, await this.viewer(req), requestId, dto.version);
  }

  /** Answer 3208: a one-time code to the contact on record of someone with no sign-in. */
  @Post('privacy/data-requests/:id/code')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  @RequireAnyPermission('privacy.request.handle')
  async sendCode(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: SendCodeDto) {
    return this.requests.sendCode(ctx, await this.viewer(req), requestId, dto, req.ip ?? null);
  }

  @Post('privacy/data-requests/:id/code/check')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  @RequireAnyPermission('privacy.request.handle')
  async checkCode(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', id) requestId: string, @Body() dto: CheckCodeDto) {
    return this.requests.checkCode(ctx, await this.viewer(req), requestId, dto);
  }
}

// DSAR part 4 (section 3.1): a candidate's own requests on their portal link. Deliberately not behind JwtAuthGuard (the
// link is their access, as the rest of the portal); the token-keyed public throttle applies, and the request waits for a
// one-time code sent to the email the candidate applied with.
@Controller('public')
@UseGuards(PublicApplicationsThrottlerGuard)
@Throttle(STRICT_WALK_IN_THROTTLE)
export class CandidateDataRequestsController {
  constructor(private readonly requests: DataRequestsService) {}

  @Get('portal/:portalToken/data-requests')
  mine(@Param('portalToken') token: string) {
    return this.requests.portalMine(token);
  }

  @Post('portal/:portalToken/data-requests')
  @Throttle(PUBLIC_APPLY_THROTTLE)
  ask(@Req() req: Request, @Param('portalToken') token: string, @Body() dto: AskDataRequestDto) {
    return this.requests.portalAsk(token, dto, req.ip ?? null);
  }

  @Post('portal/:portalToken/data-requests/:id/code')
  @HttpCode(200)
  @Throttle(PUBLIC_APPLY_THROTTLE)
  code(@Req() req: Request, @Param('portalToken') token: string, @Param('id', id) requestId: string) {
    return this.requests.portalCode(token, requestId, req.ip ?? null);
  }

  @Post('portal/:portalToken/data-requests/:id/confirm')
  @HttpCode(200)
  confirm(@Param('portalToken') token: string, @Param('id', id) requestId: string, @Body() dto: PortalCodeDto) {
    return this.requests.portalConfirm(token, requestId, dto.code);
  }
}
