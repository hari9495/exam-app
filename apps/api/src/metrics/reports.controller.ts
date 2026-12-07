import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
} from "class-validator";
import { TenantContext } from "@exam-platform/shared";
import type { ScopeUser } from "../access/scope";
import { CurrentTenant } from "../auth/current-tenant.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RequireAnyPermission } from "../rbac/permissions.decorator";
import { PermissionsGuard } from "../rbac/permissions.guard";
import { REPORT_SCOPE_KEYS } from "./report-rules";
import { ReportsService } from "./reports.service";

export class RunReportDto {
  /** The plan; checked field by field by parseReport (unknown parts refused). */
  @IsObject() plan!: Record<string, unknown>;
}
export class SaveReportDto {
  @IsString() @Length(1, 100) name!: string;
  @IsObject() plan!: Record<string, unknown>;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID("all", { each: true })
  sharedRoleIds?: string[];
}
export class UpdateReportDto {
  @IsString() @Length(1, 100) name!: string;
  @IsObject() plan!: Record<string, unknown>;
  @IsInt() @Min(1) version!: number;
}
export class ShareReportDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID("all", { each: true })
  roleIds!: string[];
}

// Report builder part 2 (ANL-05): build, save, share and run reports. Anyone holding a source's key may open the
// reports shared with their role; building and saving need analytics.reports.build, sharing analytics.reports.share
// (the service checks those and refuses acting and support sessions).
@Controller("analytics/reports")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermission(...REPORT_SCOPE_KEYS)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get("builder")
  catalogue(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.reports.catalogue(ctx, req.user as ScopeUser);
  }

  @Post("run")
  @HttpCode(200)
  run(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Body() body: RunReportDto,
  ) {
    return this.reports.run(ctx, req.user as ScopeUser, body.plan);
  }

  @Get()
  list(@Req() req: Request, @CurrentTenant() ctx: TenantContext) {
    return this.reports.list(ctx, req.user as ScopeUser);
  }

  @Post()
  create(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Body() body: SaveReportDto,
  ) {
    return this.reports.create(ctx, req.user as ScopeUser, body);
  }

  @Get(":id")
  get(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.reports.get(ctx, req.user as ScopeUser, id);
  }

  @Put(":id")
  update(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateReportDto,
  ) {
    return this.reports.update(ctx, req.user as ScopeUser, id, body);
  }

  @Put(":id/sharing")
  share(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: ShareReportDto,
  ) {
    return this.reports.share(ctx, req.user as ScopeUser, id, body.roleIds);
  }

  @Post(":id/run")
  @HttpCode(200)
  runSaved(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.reports.runSaved(ctx, req.user as ScopeUser, id);
  }

  @Delete(":id")
  remove(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.reports.remove(ctx, req.user as ScopeUser, id);
  }
}
