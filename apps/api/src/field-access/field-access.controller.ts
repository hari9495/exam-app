import { Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OwnSessionGuard } from '../auth/own-session.guard';
import { RequireStepUp } from '../auth/step-up.decorator';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { FieldAccessService } from './field-access.service';
import type { RequestUser } from '../employee-history/employee-history.service';
import { buildViewer, tenantWide } from '../access/scope';
import { GOVERNED_FIELDS, LEVELS, REACHES, type Level, type Reach } from './field-access-rules';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class FieldAccessPreviewDto {
  @IsString()
  @Matches(new RegExp(`^(${GOVERNED_FIELDS.map((f) => f.key).join('|')}|custom:[0-9a-f-]{36}|obj:[a-z][a-z0-9_]{1,39}\\.[a-z][a-z0-9_]{0,39})$`), { message: 'field is a built-in field, custom:<id> or obj:<object>.<field>' })
  field!: string;

  @IsString()
  @Matches(/^(self|manager|admin|(role|apikey):[0-9a-f-]{36})$/, { message: 'audience is self, manager, admin, role:<id> or apikey:<id>' })
  audience!: string;

  @IsIn(LEVELS as unknown as string[])
  level!: Level;

  @IsIn(REACHES as unknown as string[])
  reach!: Reach;
}

export class FieldAccessAskDto extends FieldAccessPreviewDto {
  @trim()
  @IsString()
  @MaxLength(500)
  reason!: string;
}

export class FieldAccessSendBackDto {
  @trim()
  @IsString()
  @MinLength(5, { message: 'Say why, so the person who asked can fix it.' })
  @MaxLength(500)
  note!: string;
}

/**
 * Settings › People & Access › Field access (item 106): who decides who decides access (Roles & access' key). Asking
 * and approving need the security key and the person's own session; the API checks the floor and the second person.
 */
@Controller('access/field-access')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('access.role.manage')
export class FieldAccessController {
  constructor(
    private readonly fa: FieldAccessService,
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  /** Field access is company-wide: only a whole-company holder of the key sees or changes it (a scoped one is refused). */
  private async companyWide(req: Request) {
    if (!tenantWide(await buildViewer(this.prisma, this.tenantPrisma, req.user as RequestUser, ['access.role.manage']), 'access.role.manage')) throw new ForbiddenException('Field access is for people who manage access for the whole company.');
  }

  @Get()
  async view(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    await this.companyWide(req);
    return this.fa.view(ctx);
  }

  @Post('preview')
  @HttpCode(200)
  async preview(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: FieldAccessPreviewDto) {
    await this.companyWide(req);
    return this.fa.preview(ctx, dto);
  }

  @Post('changes')
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  async ask(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Body() dto: FieldAccessAskDto) {
    await this.companyWide(req);
    return this.fa.ask(ctx, userId, dto);
  }

  @Post('changes/:id/approve')
  @HttpCode(200)
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  async approve(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    await this.companyWide(req);
    return this.fa.approve(ctx, userId, id);
  }

  @Post('changes/:id/send-back')
  @HttpCode(200)
  @RequireStepUp()
  @UseGuards(OwnSessionGuard)
  async sendBack(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FieldAccessSendBackDto) {
    await this.companyWide(req);
    return this.fa.sendBack(ctx, userId, id, dto.note);
  }
}
