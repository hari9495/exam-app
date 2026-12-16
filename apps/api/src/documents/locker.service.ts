import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { companySetting } from '../time/time-core';
import { ScopeUser, Viewer, buildViewer } from '../access/scope';
import { FilesService } from './files.service';
import { ownOf, reachesPerson } from './person-access';

// Answer 3300 (10): a person's private locker. Only the person opens, adds or removes their files (never someone acting
// for them); HR with document.view in scope sees how many there are, nothing else. Off by default; a size cap per person.
const LOCKER_MIME = ['application/pdf', 'image/jpeg', 'image/png'] as const;
const KEYS = ['document.view'] as const;

@Injectable()
export class LockerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
  ) {}

  private viewer(user: ScopeUser) {
    return buildViewer(this.prisma, this.tenantPrisma, user, KEYS);
  }

  private async me(tx: Tx, c: CompanyContext, v: Viewer) {
    const personId = (await ownOf(tx, c, v)).personId;
    if (!personId) throw new ForbiddenException('Only you can open your private locker.');
    return personId;
  }

  private async rules(tx: Tx, c: CompanyContext) {
    return { enabled: (await companySetting(tx, c, 'documents.locker.enabled')) === 'on', maxMb: Number(await companySetting(tx, c, 'documents.locker.max_mb')) };
  }

  /** My locker. Once the company turns it off I still see, download and remove what I had; I add nothing new. */
  async mine(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const personId = await this.me(tx, c, v);
      const rows = await tx.lockerItem.findMany({ where: { organizationId: c.organizationId, personId }, orderBy: { createdAt: 'desc' } });
      const files = await tx.file.findMany({ where: { organizationId: c.organizationId, id: { in: rows.map((r) => r.fileId) } } });
      const items = rows.map((r) => {
        const f = files.find((x) => x.id === r.fileId)!;
        return { id: r.id, name: f.fileName, mime: f.mime, size: f.size, addedAt: r.createdAt.toISOString(), scanStatus: f.scanStatus };
      });
      return { ...(await this.rules(tx, c)), usedBytes: items.reduce((n, i) => n + i.size, 0), items };
    });
  }

  async add(ctx: TenantContext, user: ScopeUser, file: { originalname: string; buffer: Buffer } | undefined) {
    if (!file) throw new BadRequestException('Choose a file.');
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const personId = await this.me(tx, c, v);
      const r = await this.rules(tx, c);
      if (!r.enabled) throw new ForbiddenException('Your company has not turned on the private locker.');
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`locker:${c.organizationId}:${personId}`}))`;
      const ids = (await tx.lockerItem.findMany({ where: { organizationId: c.organizationId, personId }, select: { fileId: true } })).map((x) => x.fileId);
      const used = ids.length ? (await tx.file.aggregate({ where: { organizationId: c.organizationId, id: { in: ids } }, _sum: { size: true } }))._sum.size ?? 0 : 0;
      if (used + file.buffer.length > r.maxMb * 1024 * 1024) throw new ConflictException({ statusCode: 409, code: 'LOCKER_FULL', message: `Your locker holds up to ${r.maxMb} MB. Remove a file to make room.` });
      const stored = await this.files.storeIn(tx, c, { area: 'locker', name: file.originalname, data: file.buffer, allowedMime: LOCKER_MIME, maxMb: r.maxMb, via: 'self' });
      const item = await tx.lockerItem.create({ data: { organizationId: c.organizationId, personId, fileId: stored.id } });
      // The audit keeps no file name: the locker's contents are the person's own.
      await audit(tx, c, 'document.locker.added', 'locker_item', item.id, { size: stored.size });
      return { item, stored, org: c.organizationId };
    });
    const clean = await this.files.scan(out.org, out.stored.id);
    return { id: out.item.id, name: out.stored.fileName, mime: out.stored.mime, size: out.stored.size, addedAt: out.item.createdAt.toISOString(), scanStatus: clean ? 'clean' : 'pending' };
  }

  /** One of my files. Anyone else's (HR included) is "not found". */
  async file(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    const f = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const personId = await this.me(tx, c, v);
      const item = await tx.lockerItem.findFirst({ where: { organizationId: c.organizationId, id, personId } });
      if (!item) throw new NotFoundException('No such file.');
      return tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: item.fileId } });
    });
    return { file: await this.files.bytes(f), name: f.fileName, contentType: f.mime };
  }

  async remove(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    const ref = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const personId = await this.me(tx, c, v);
      const item = await tx.lockerItem.findFirst({ where: { organizationId: c.organizationId, id, personId } });
      if (!item) throw new NotFoundException('No such file.');
      const f = await tx.file.findFirstOrThrow({ where: { organizationId: c.organizationId, id: item.fileId } });
      await tx.lockerItem.delete({ where: { id: item.id } });
      await audit(tx, c, 'document.locker.removed', 'locker_item', item.id, {});
      return f.storageRef;
    });
    // shortcut: the files row stays (the app cannot delete files rows); its bytes are purged, so nothing is readable.
    await this.files.drop(ref);
  }

  /** HR in scope: how many files a person keeps in their locker, nothing more. */
  async count(ctx: TenantContext, user: ScopeUser, personId: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await reachesPerson(tx, c, v, 'document.view', personId, await ownOf(tx, c, v)))) throw new NotFoundException('No such person.');
      return { count: await tx.lockerItem.count({ where: { organizationId: c.organizationId, personId } }) };
    });
  }
}
