import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { IsDateString, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { OwnSessionChangesGuard } from '../../auth/own-session.guard';
import { CurrentTenant } from '../../auth/current-tenant.decorator';
import { CurrentUserId } from '../../auth/current-user-id.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequireAnyPermission } from '../../rbac/permissions.decorator';
import { SlotsService } from './slots.service';

class WeekQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from!: string;
}

class NewSlotDto {
  @IsUUID()
  examId!: string;
  @IsDateString()
  startsAt!: string;
  @IsDateString()
  endsAt!: string;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  place?: string;
  @IsOptional()
  @IsUUID()
  centreId?: string;
  @IsInt()
  @Min(1)
  @Max(5000)
  seats!: number;
}

class SeatsDto {
  @IsInt()
  @Min(1)
  @Max(5000)
  seats!: number;
}

class MessageDto {
  @IsString()
  @MaxLength(1000)
  message!: string;
}

class MoveDto extends MessageDto {
  @IsUUID()
  toSlotId!: string;
}

// Proctoring part 4 (PRC-08, proctoring-design.md §2.2): the people who manage tests (the older exam:manage key too).
// No change while acting for someone else.
const TESTS = ['asmt.test.manage', 'exam:manage'] as const;

@Controller('asmt/slots')
@UseGuards(JwtAuthGuard, OwnSessionChangesGuard, PermissionsGuard)
export class SlotsController {
  constructor(private readonly service: SlotsService) {}

  @Get()
  @RequireAnyPermission(...TESTS)
  week(@CurrentTenant() ctx: TenantContext, @Query() q: WeekQuery) {
    return this.service.week(ctx, q.from);
  }

  @Post()
  @RequireAnyPermission(...TESTS)
  create(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Body() dto: NewSlotDto) {
    return this.service.create(ctx, userId, dto);
  }

  @Post(':id/seats')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  seats(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SeatsDto) {
    return this.service.setSeats(ctx, userId, id, dto.seats);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  cancel(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageDto) {
    return this.service.cancel(ctx, userId, id, dto.message);
  }

  @Post(':id/move')
  @HttpCode(200)
  @RequireAnyPermission(...TESTS)
  move(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveDto) {
    return this.service.move(ctx, userId, id, dto.toSlotId, dto.message);
  }
}
