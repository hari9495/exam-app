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
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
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
import { PermissionsGuard } from "../rbac/permissions.guard";
import { ReportsService } from "./reports.service";
import { ReportsGuard } from "./reports.guard";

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
export class ExportReportDto {
  @IsIn(["csv", "xlsx"]) format!: "csv" | "xlsx";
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
// Part 5: the keys are checked by the service (a built-in source's key, or a custom object's view key: the company's own).
// The two-step floor and the salary re-check run on the source keys the person holds (ReportsGuard).
@UseGuards(JwtAuthGuard, PermissionsGuard, ReportsGuard)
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

  /** Part 6: a queued run's state and, once ready, its result (only for the person who started it). */
  @Get("runs/:runId")
  queuedResult(
    @Req() req: Request,
    @CurrentTenant() ctx: TenantContext,
    @Param("runId", ParseUUIDPipe) runId: string,
  ) {
    return this.reports.queuedResult(ctx, req.user as ScopeUser, runId);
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

  /** Part 3: the saved report as CSV or XLSX, built again on the server for this person (design §6). */
  @Get(":id/export")
  async exportSaved(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentTenant() ctx: TenantContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Query() q: ExportReportDto,
  ) {
    const f = await this.reports.exportSaved(ctx, req.user as ScopeUser, id, q.format);
    res.setHeader("Content-Type", f.type);
    res.setHeader("Content-Disposition", `attachment; filename="${f.name}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return new StreamableFile(f.body);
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
