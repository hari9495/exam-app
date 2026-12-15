import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { OwnSessionChangesGuard } from '../../auth/own-session.guard';
import { CurrentTenant } from '../../auth/current-tenant.decorator';
import { CurrentUserId } from '../../auth/current-user-id.decorator';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequireAnyPermission } from '../../rbac/permissions.decorator';
import { RequireStepUp } from '../../auth/step-up.decorator';
import { IdReviewService } from './id-review.service';

class IdReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

// Proctoring part 3 (PRC-24 queue): the people who proctor tests, and System Admins through the older exam:manage key,
// as integrity review (the test writer's key also answers exam:manage). No change while acting for someone else.
// Refusing, as invalidating, asks for the second factor again.
const PROCTOR = ['asmt.proctor', 'exam:manage'] as const;

@Controller('asmt/id-reviews')
@UseGuards(JwtAuthGuard, OwnSessionChangesGuard, PermissionsGuard)
export class IdReviewController {
  constructor(private readonly service: IdReviewService) {}

  @Get()
  @RequireAnyPermission(...PROCTOR)
  queue(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string) {
    return this.service.queue(ctx, userId);
  }

  @Post(':id/clear')
  @HttpCode(200)
  @RequireAnyPermission(...PROCTOR)
  clear(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IdReasonDto) {
    return this.service.clear(ctx, userId, id, dto.reason ?? '');
  }

  /** Answer 3221: a phone check-in's photos are taken again (the photo goes). */
  @Post(':id/ask-again')
  @HttpCode(200)
  @RequireAnyPermission(...PROCTOR)
  askAgain(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IdReasonDto) {
    return this.service.askAgain(ctx, userId, id, dto.reason ?? '');
  }

  @Post(':id/propose-refusal')
  @HttpCode(200)
  @RequireAnyPermission(...PROCTOR)
  @RequireStepUp()
  propose(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IdReasonDto) {
    return this.service.proposeRefusal(ctx, userId, id, dto.reason ?? '');
  }

  @Post(':id/confirm-refusal')
  @HttpCode(200)
  @RequireAnyPermission(...PROCTOR)
  @RequireStepUp()
  confirm(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.confirmRefusal(ctx, userId, id);
  }

  @Post(':id/send-back')
  @HttpCode(200)
  @RequireAnyPermission(...PROCTOR)
  sendBack(@CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IdReasonDto) {
    return this.service.sendBack(ctx, userId, id, dto.reason ?? '');
  }
}
