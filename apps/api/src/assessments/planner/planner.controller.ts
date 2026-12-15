import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsDateString, IsIn, IsInt, IsUUID, Matches, Max, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { OwnSessionChangesGuard } from '../../auth/own-session.guard';
import { CurrentTenant } from '../../auth/current-tenant.decorator';
import { CurrentUserId } from '../../auth/current-user-id.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequireAnyPermission } from '../../rbac/permissions.decorator';
import { CapacityPlanService } from './capacity-plan.service';
import { GAPS, MAX_EXPECTED } from './planner-rules';
import { ProctorPlannerService } from './proctor-planner.service';

class WeekQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
}

class ShiftDto {
  @IsUUID() slotId!: string;
  @IsUUID() userId!: string;
}

class PlanDto {
  @IsInt() @Min(1) @Max(MAX_EXPECTED) expected!: number;
  @IsInt() @Min(1) @Max(MAX_EXPECTED) perWave!: number;
  @IsIn([...GAPS]) gapMinutes!: number;
  @IsDateString() firstWaveAt!: string;
}

// Proctoring part 6: the people who manage tests change shifts and plans; proctors may read the planner too. No change
// while acting for someone else.
const TESTS = ['asmt.test.manage', 'exam:manage'] as const;

/** PRC-14: the company's own proctors on shift, a week at a time. */
@Controller('asmt/proctor-planner')
@UseGuards(JwtAuthGuard, OwnSessionChangesGuard, PermissionsGuard)
export class ProctorPlannerController {
  constructor(private readonly planner: ProctorPlannerService) {}

  @Get()
  @RequireAnyPermission(...TESTS, 'asmt.proctor')
  week(@CurrentTenant() ctx: TenantContext, @Query() q: WeekQuery) {
    return this.planner.week(ctx, q.from);
  }

  @Post('shifts')
  @RequireAnyPermission(...TESTS)
  add(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Body() dto: ShiftDto) {
    return this.planner.addShift(ctx, userId, dto.slotId, dto.userId);
  }

  @Post('shifts/:id/remove')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  async remove(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    await this.planner.removeShift(ctx, userId, id);
    return { removed: true };
  }
}

/** PRC-09: a drive's capacity plan (answer 3231: no approval). */
@Controller('asmt/drives/:id/capacity')
@UseGuards(JwtAuthGuard, OwnSessionChangesGuard, PermissionsGuard)
export class CapacityPlanController {
  constructor(private readonly plans: CapacityPlanService) {}

  @Get()
  @RequireAnyPermission(...TESTS)
  get(@CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.plans.get(ctx, id);
  }

  @Put()
  @RequireAnyPermission(...TESTS)
  save(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PlanDto) {
    return this.plans.save(ctx, userId, id, dto);
  }

  @Post('sessions')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  sessions(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.plans.createSessions(ctx, userId, id);
  }
}
