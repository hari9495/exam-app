import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { Request } from 'express';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentTenant } from '../auth/current-tenant.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import type { ScopeUser } from '../access/scope';
import { audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { asDate, dateOf } from '../time/time-core';
import { entitiesFor, payViewer, requireSelf } from './pay-access';

// Answer 3305 (8): a notice payroll shows on the employee pay pages (payslips, salary, tax, declarations, loans) from a
// start day to an end day, for one legal entity or all it manages. payroll.setup.manage writes and ends them (audited);
// every employee reads the ones in force for their current legal entity. Never deleted: ending one keeps it.

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** shortcut: a notice runs at most a year; ask for longer only if a company needs it. */
const MAX_DAYS = 366;

export class PayNoticeDto {
  /** null or absent: every legal entity the writer manages. */
  @IsOptional()
  @IsUUID()
  legalEntityId?: string | null;

  @trim()
  @IsString()
  @Length(3, 120)
  title!: string;

  @trim()
  @IsString()
  @Length(3, 600)
  body!: string;

  @IsIn(['info', 'warning'])
  tone!: 'info' | 'warning';

  @Matches(DAY)
  startsOn!: string;

  @Matches(DAY)
  endsOn!: string;
}

type Row = { id: string; legalEntityId: string | null; title: string; body: string; tone: string; startsOn: Date; endsOn: Date; endedAt: Date | null; createdAt: Date };
const view = (n: Row) => ({ id: n.id, legalEntityId: n.legalEntityId, title: n.title, body: n.body, tone: n.tone, startsOn: dateOf(n.startsOn), endsOn: dateOf(n.endsOn), ended: Boolean(n.endedAt), createdAt: n.createdAt.toISOString() });

@Injectable()
export class PayNoticesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  private async scope(user: ScopeUser) {
    const v = await payViewer(this.prisma, this.tenantPrisma, user);
    requireSelf(v);
    return v;
  }

  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await this.scope(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await entitiesFor(tx, c, v, 'payroll.setup.manage');
      const all = ids.length === (await tx.legalEntity.count({ where: { organizationId: c.organizationId } }));
      const rows = await tx.payNotice.findMany({ where: { organizationId: c.organizationId, OR: [{ legalEntityId: { in: ids } }, ...(all ? [{ legalEntityId: null }] : [])] }, orderBy: [{ endsOn: 'desc' }, { createdAt: 'desc' }], take: 200 });
      const entities = await tx.legalEntity.findMany({ where: { organizationId: c.organizationId, id: { in: ids } }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
      return { notices: rows.map(view), entities, all: all && ids.length > 0 };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: PayNoticeDto) {
    const v = await this.scope(user);
    const today = todayIst();
    if (dto.endsOn < dto.startsOn) throw new BadRequestException('The end day is on or after the start day.');
    if (dto.endsOn < today) throw new BadRequestException('The end day is today or later.');
    if ((asDate(dto.endsOn).getTime() - asDate(dto.startsOn).getTime()) / 86_400_000 >= MAX_DAYS) throw new BadRequestException('A notice runs for at most a year.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await entitiesFor(tx, c, v, 'payroll.setup.manage');
      // Company-wide only for someone who manages every legal entity; else one of theirs.
      if (dto.legalEntityId ? !ids.includes(dto.legalEntityId) : ids.length !== (await tx.legalEntity.count({ where: { organizationId: c.organizationId } }))) throw new NotFoundException(dto.legalEntityId ? 'Not found' : 'Choose a legal entity: you do not manage pay for all of them.');
      const n = await tx.payNotice.create({ data: { organizationId: c.organizationId, legalEntityId: dto.legalEntityId ?? null, title: dto.title, body: dto.body, tone: dto.tone, startsOn: asDate(dto.startsOn), endsOn: asDate(dto.endsOn), createdBy: v.userId } });
      await audit(tx, c, 'payroll.notice.created', 'pay_notice', n.id, { legalEntityId: n.legalEntityId, title: n.title, startsOn: dto.startsOn, endsOn: dto.endsOn });
      return view(n);
    });
  }

  async end(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.scope(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await entitiesFor(tx, c, v, 'payroll.setup.manage');
      const all = ids.length === (await tx.legalEntity.count({ where: { organizationId: c.organizationId } }));
      const n = await tx.payNotice.findFirst({ where: { organizationId: c.organizationId, id } });
      if (!n || (n.legalEntityId ? !ids.includes(n.legalEntityId) : !all)) throw new NotFoundException('Not found');
      if (n.endedAt) return view(n);
      const done = await tx.payNotice.update({ where: { id }, data: { endedAt: new Date(), endedBy: v.userId } });
      await audit(tx, c, 'payroll.notice.ended', 'pay_notice', id, { title: n.title });
      return view(done);
    });
  }

  /** The notices in force today for the person's current legal entity (and the company-wide ones). */
  async mine(ctx: TenantContext, user: ScopeUser) {
    if (!user.userId) return [];
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const emp = await tx.employee.findFirst({ where: { organizationId: c.organizationId, userId: user.userId }, select: { id: true } });
      if (!emp) return [];
      const today = asDate(todayIst());
      const job = await tx.employeeAssignment.findFirst({ where: { organizationId: c.organizationId, employeeId: emp.id, supersededAt: null, validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] }, orderBy: { validFrom: 'desc' }, select: { legalEntityId: true } });
      const rows = await tx.payNotice.findMany({ where: { organizationId: c.organizationId, endedAt: null, startsOn: { lte: today }, endsOn: { gte: today }, OR: [{ legalEntityId: null }, ...(job ? [{ legalEntityId: job.legalEntityId }] : [])] }, orderBy: { createdAt: 'desc' }, take: 5 });
      return rows.map(({ id, title, body, tone, endsOn }) => ({ id, title, body, tone, endsOn: dateOf(endsOn) }));
    });
  }
}

@Controller('payroll')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PayNoticesController {
  constructor(private readonly notices: PayNoticesService) {}

  @Get('notices')
  @RequirePermissions('payroll.setup.manage')
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.notices.list(ctx, req.user as ScopeUser);
  }

  @Post('notices')
  @RequirePermissions('payroll.setup.manage')
  create(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Body() dto: PayNoticeDto) {
    return this.notices.create(ctx, req.user as ScopeUser, dto);
  }

  @Post('notices/:id/end')
  @HttpCode(200)
  @RequirePermissions('payroll.setup.manage')
  end(@Req() req: Request, @CurrentTenant() ctx: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.notices.end(ctx, req.user as ScopeUser, id);
  }

  /** Any signed-in employee: the notices in force for them. */
  @Get('me/notices')
  mine(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.notices.mine(ctx, req.user as ScopeUser);
  }
}
