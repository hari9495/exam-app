import { Body, Controller, Get, Header, Headers, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { OwnSessionChangesGuard } from '../../auth/own-session.guard';
import { CurrentTenant } from '../../auth/current-tenant.decorator';
import { CurrentUserId } from '../../auth/current-user-id.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequireAnyPermission } from '../../rbac/permissions.decorator';
import { PUBLIC_API_THROTTLE, STRICT_AUTH_THROTTLE } from '../../rate-limit-tiers';
import { PortalEmailDto, PortalVerifyDto } from '../../staffing/staffing-dto';
import { CentresService } from './centres.service';
import { InvigilatorPortalService } from './invigilator-portal.service';

class CentreDto {
  @IsString() @MaxLength(120) name!: string;
  @IsString() @MaxLength(500) address!: string;
  @IsInt() @Min(1) @Max(200) rooms!: number;
  @IsInt() @Min(1) @Max(5000) seats!: number;
  @IsOptional() @IsString() @MaxLength(1000) networkNotes?: string;
}

class InvigilatorDto {
  @IsString() @MaxLength(120) name!: string;
  @IsString() @MaxLength(254) email!: string;
}

class DayQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) day!: string;
}

class MarkDto {
  @IsOptional() @IsIn(['present', 'late', 'absent']) status?: 'present' | 'late' | 'absent';
  @IsOptional() @IsString() @MaxLength(12) seat?: string;
}

class IdCheckDto {
  @IsIn(['seen', 'admitted', 'refused']) result!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

class IncidentDto {
  @IsString() @MaxLength(20) type!: string;
  @IsString() @MaxLength(1000) note!: string;
  @IsOptional() @IsString() @MaxLength(12) seat?: string;
}

// Proctoring part 5 (C5): the people who manage tests (the older exam:manage key too). No change while acting for
// someone else.
const TESTS = ['asmt.test.manage', 'exam:manage'] as const;

@Controller('asmt/centres')
@UseGuards(JwtAuthGuard, OwnSessionChangesGuard, PermissionsGuard)
export class CentresController {
  constructor(private readonly service: CentresService) {}

  @Get()
  @RequireAnyPermission(...TESTS)
  list(@CurrentTenant() ctx: TenantContext) {
    return this.service.list(ctx);
  }

  @Post()
  @RequireAnyPermission(...TESTS)
  create(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Body() dto: CentreDto) {
    return this.service.create(ctx, userId, dto);
  }

  @Post(':id')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  update(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CentreDto) {
    return this.service.update(ctx, userId, id, dto);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  archive(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.archive(ctx, userId, id);
  }

  @Post(':id/invigilators')
  @RequireAnyPermission(...TESTS)
  addInvigilator(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: InvigilatorDto) {
    return this.service.addInvigilator(ctx, userId, id, dto);
  }

  @Post(':id/invigilators/:invigilatorId/remove')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  removeInvigilator(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('invigilatorId', ParseUUIDPipe) invigilatorId: string) {
    return this.service.removeInvigilator(ctx, userId, id, invigilatorId);
  }

  @Get(':id/board')
  @RequireAnyPermission(...TESTS)
  board(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: DayQuery) {
    return this.service.board(ctx, id, q.day);
  }

  @Get(':id/seat-plan.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="seat-plan.csv"')
  @RequireAnyPermission(...TESTS)
  seatPlan(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: DayQuery) {
    return this.service.seatPlanCsv(ctx, id, q.day);
  }
}

/** PRC-30: the invigilator portal: a one-time code by email, then a session token in the X-Invigilator-Portal header. */
@Controller('public/invigilator-portal')
export class PublicInvigilatorPortalController {
  constructor(private readonly portal: InvigilatorPortalService) {}

  @Post(':org/code')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  code(@Param('org') org: string, @Body() dto: PortalEmailDto, @Ip() ip: string) {
    return this.portal.code(org.slice(0, 100), dto.email, ip ?? null);
  }

  @Post(':org/verify')
  @HttpCode(200)
  @Throttle(STRICT_AUTH_THROTTLE)
  verify(@Param('org') org: string, @Body() dto: PortalVerifyDto) {
    return this.portal.verify(org.slice(0, 100), dto.email, dto.code);
  }

  @Get(':org/me')
  @Throttle(PUBLIC_API_THROTTLE)
  me(@Param('org') org: string, @Headers('x-invigilator-portal') token?: string) {
    return this.portal.me(org.slice(0, 100), token);
  }

  @Post(':org/bookings/:id/mark')
  @HttpCode(200)
  @Throttle(PUBLIC_API_THROTTLE)
  mark(@Param('org') org: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkDto, @Headers('x-invigilator-portal') token?: string) {
    return this.portal.mark(org.slice(0, 100), token, id, dto);
  }

  @Post(':org/bookings/:id/id-check')
  @HttpCode(200)
  @Throttle(PUBLIC_API_THROTTLE)
  idCheck(@Param('org') org: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IdCheckDto, @Headers('x-invigilator-portal') token?: string) {
    return this.portal.idCheck(org.slice(0, 100), token, id, dto);
  }

  @Post(':org/bookings/:id/incident')
  @HttpCode(200)
  @Throttle(PUBLIC_API_THROTTLE)
  incident(@Param('org') org: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IncidentDto, @Headers('x-invigilator-portal') token?: string) {
    return this.portal.incident(org.slice(0, 100), token, id, dto);
  }

  @Post(':org/sign-out')
  @HttpCode(200)
  @Throttle(PUBLIC_API_THROTTLE)
  signOut(@Param('org') org: string, @Headers('x-invigilator-portal') token?: string) {
    return this.portal.signOut(org.slice(0, 100), token);
  }
}
