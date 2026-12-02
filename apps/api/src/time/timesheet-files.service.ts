import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import type { ScopeUser } from '../access/scope';
import { FilesService } from '../documents/files.service';
import { myEmployeeId } from './time-core';

// Tier 3 item 94 (Keka A7): files on a timesheet week, through the shared file pipeline (type and size checks, SHA-256,
// virus scan before anyone can open one). The person adds and removes them until the week is approved; the week's
// approvers (a line's approver, or a holder of the week's approval task) open them. Another company's week is "not found".
const ATTACH_MIME = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_TIMESHEET_FILES = 5;

export type SheetFile = { id: string; name: string; size: number; at: Date; scanStatus: string };

@Injectable()
export class TimesheetFilesService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
  ) {}

  /** The files on a week, oldest first (for the week, and for its approvers). */
  static async listIn(tx: Tx, org: string, sheetIds: string[]): Promise<Map<string, SheetFile[]>> {
    const out = new Map<string, SheetFile[]>();
    if (!sheetIds.length) return out;
    const links = await tx.timesheetFile.findMany({ where: { organizationId: org, timesheetId: { in: sheetIds } }, orderBy: { createdAt: 'asc' } });
    const rows = new Map((await tx.file.findMany({ where: { organizationId: org, id: { in: links.map((l) => l.fileId) } } })).map((f) => [f.id, f]));
    for (const l of links) {
      const f = rows.get(l.fileId);
      if (f) out.set(l.timesheetId, [...(out.get(l.timesheetId) ?? []), { id: f.id, name: f.fileName, size: f.size, at: f.createdAt, scanStatus: f.scanStatus }]);
    }
    return out;
  }

  /** My own week, or "not found". */
  private async mine(tx: Tx, c: CompanyContext, sheetId: string) {
    const me = await myEmployeeId(tx, c.organizationId, c.userId);
    const sheet = await tx.timesheet.findFirst({ where: { organizationId: c.organizationId, id: sheetId, employeeId: me } });
    if (!sheet) throw new NotFoundException('No such timesheet.');
    return sheet;
  }

  async add(ctx: TenantContext, sheetId: string, file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Choose a file to attach.');
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const sheet = await this.mine(tx, c, sheetId);
      if (sheet.status === 'approved') throw new ConflictException('This week is approved. Files can no longer be added.');
      if ((await tx.timesheetFile.count({ where: { organizationId: org, timesheetId: sheet.id } })) >= MAX_TIMESHEET_FILES) throw new ConflictException(`A week takes up to ${MAX_TIMESHEET_FILES} files.`);
      const stored = await this.files.storeIn(tx, c, { area: 'timesheet', name: file.originalname, data: file.buffer, allowedMime: ATTACH_MIME, maxMb: 10, via: 'self' });
      await tx.timesheetFile.create({ data: { organizationId: org, timesheetId: sheet.id, fileId: stored.id } });
      await audit(tx, c, 'timesheet.file_added', 'timesheet', sheet.id, { fileId: stored.id, sha256: stored.sha256 });
      return { fileId: stored.id };
    });
    void this.files.scan(ctx.organizationId!, out.fileId).catch(() => undefined);
    return this.list(ctx, sheetId);
  }

  async remove(ctx: TenantContext, sheetId: string, fileId: string) {
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const sheet = await this.mine(tx, c, sheetId);
      if (sheet.status === 'approved') throw new ConflictException('This week is approved. Its files stay.');
      const n = await tx.timesheetFile.deleteMany({ where: { organizationId: c.organizationId, timesheetId: sheet.id, fileId } });
      if (!n.count) throw new NotFoundException('No such file.');
      await audit(tx, c, 'timesheet.file_removed', 'timesheet', sheet.id, { fileId });
    });
    return this.list(ctx, sheetId);
  }

  list(ctx: TenantContext, sheetId: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const sheet = await this.mine(tx, c, sheetId);
      return { files: (await TimesheetFilesService.listIn(tx, c.organizationId, [sheet.id])).get(sheet.id) ?? [] };
    });
  }

  /** Open one of my own files. */
  async mineFile(ctx: TenantContext, sheetId: string, fileId: string) {
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const sheet = await this.mine(tx, c, sheetId);
      return this.fileOf(tx, c.organizationId, sheet.id, fileId);
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }

  /** An approver of the week opens one of its files (audited); anyone else gets "not found". */
  async approverFile(ctx: TenantContext, user: ScopeUser, sheetId: string, fileId: string) {
    if (user.impersonatorUserId || user.actingSuperAdmin) throw new ForbiddenException('Not available while acting for someone else.');
    const row = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const sheet = await tx.timesheet.findFirst({ where: { organizationId: org, id: sheetId } });
      if (!sheet || !(await TimesheetFilesService.isApprover(tx, org, c.userId!, sheet))) throw new NotFoundException('No such timesheet.');
      const f = await this.fileOf(tx, org, sheet.id, fileId);
      await audit(tx, c, 'timesheet.file_opened', 'timesheet', sheet.id, { fileId });
      return f;
    });
    return { file: await this.files.bytes(row), name: row.fileName, contentType: row.mime };
  }

  /** 3012: the week's files for its approver (the Approvals inbox); anyone else gets "not found", as for opening one. */
  async approverList(ctx: TenantContext, user: ScopeUser, sheetId: string) {
    if (user.impersonatorUserId || user.actingSuperAdmin) throw new ForbiddenException('Not available while acting for someone else.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const sheet = await tx.timesheet.findFirst({ where: { organizationId: org, id: sheetId } });
      if (!sheet || !(await TimesheetFilesService.isApprover(tx, org, c.userId!, sheet))) throw new NotFoundException('No such timesheet.');
      return { files: (await TimesheetFilesService.listIn(tx, org, [sheet.id])).get(sheet.id) ?? [] };
    });
  }

  /** A line's approver (or decider), or a holder of the week's approval task. */
  static async isApprover(tx: Tx, org: string, userId: string, sheet: { id: string; wfRequestId: string | null }) {
    if (await tx.timesheetLine.findFirst({ where: { organizationId: org, timesheetId: sheet.id, OR: [{ approverUserIds: { has: userId } }, { decidedBy: userId }] }, select: { id: true } })) return true;
    return Boolean(sheet.wfRequestId && (await tx.wfTask.findFirst({ where: { organizationId: org, requestId: sheet.wfRequestId, OR: [{ assigneeUserId: userId }, { onBehalfOfUserId: userId }] }, select: { id: true } })));
  }

  private async fileOf(tx: Tx, org: string, sheetId: string, fileId: string) {
    if (!(await tx.timesheetFile.findFirst({ where: { organizationId: org, timesheetId: sheetId, fileId } }))) throw new NotFoundException('No such file.');
    return tx.file.findFirstOrThrow({ where: { organizationId: org, id: fileId } });
  }
}
