import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { RuleError } from '../rules-engine/conditions';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { OBJECT_KEY, OBJECT_LIMITS, parseObjectDefinition, type ArchivedField } from './object-rules';
import { PACKAGE_FORMAT, PACKAGE_FORMAT_VERSION, diffBundle, parseBundle, type Bundle, type TargetObject } from './object-packages';

// Item 103 part 6 (PLT-25): packages of object definitions, added, diffed, asked for and promoted by a second System
// Admin. Never records. Promotion writes drafts only; each object is then published as any other (part 5 rules).

type Pkg = Prisma.CustomObjectPackageGetPayload<object>;
const STATUS = { uploaded: 'Draft', requested: 'Awaiting approval', promoted: 'Promoted', declined: 'Rejected' } as const;
const plain = (e: unknown) => (e instanceof RuleError ? new BadRequestException(e.message) : e);

@Injectable()
export class ObjectPackagesService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** A System Admin in their own session (the API's maker and checker; org.settings.manage alone is not enough). */
  private admin(user: ScopeUser) {
    if (user.role !== 'org_admin' || user.impersonatorUserId) throw new ForbiddenException('Only a System Admin, in their own session, does this.');
  }

  /** The company's objects as a bundle: each object's published definition (else its draft), never records. */
  exportBundle(ctx: TenantContext, user: ScopeUser, input: { keys: string[]; name: string; version: string }): Promise<Bundle> {
    this.admin(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.customObject.findMany({ where: { organizationId: c.organizationId, key: { in: input.keys }, status: { not: 'retired' } }, orderBy: { key: 'asc' } });
      const missing = input.keys.filter((k) => !rows.some((r) => r.key === k));
      if (missing.length) throw new NotFoundException(`No such object: ${missing.join(', ')}.`);
      const objects = [];
      for (const o of rows) {
        const v = o.publishedVersion ? await tx.customObjectVersion.findFirst({ where: { organizationId: c.organizationId, objectId: o.id, version: o.publishedVersion } }) : null;
        const { settings: _s, ...draft } = o.draft as Record<string, unknown>;
        const definition = (v?.definition ?? draft) as Record<string, unknown>;
        objects.push({ key: o.key, label: o.label, pluralLabel: o.pluralLabel, description: o.description, scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField, selfService: o.selfService, definition: { sections: definition.sections ?? [], rules: definition.rules ?? [] } });
      }
      const raw = { format: PACKAGE_FORMAT, formatVersion: PACKAGE_FORMAT_VERSION, name: input.name, version: input.version, exportedAt: new Date().toISOString(), objects };
      // What goes out is what another company will check on the way in.
      let bundle: Bundle;
      try {
        bundle = parseBundle(raw).bundle;
      } catch (e) {
        throw plain(e);
      }
      await audit(tx, c, 'custom_object.package_exported', 'custom_object_package', c.organizationId, { name: bundle.name, version: bundle.version, objects: bundle.objects.map((o) => o.key) });
      return { ...bundle, exportedAt: raw.exportedAt };
    });
  }

  list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.customObjectPackage.findMany({ where: { organizationId: c.organizationId }, orderBy: { uploadedAt: 'desc' }, take: 50 });
      const names = await this.names(tx, rows.flatMap((r) => [r.uploadedBy, r.decidedBy]));
      return Promise.all(rows.map(async (r) => ({ ...this.view(r, names), changes: (await this.diff(tx, c, r)).filter((d) => d.change !== 'same').length })));
    });
  }

  get(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await this.row(tx, c, id);
      const names = await this.names(tx, [r.uploadedBy, r.requestedBy, r.decidedBy]);
      const diff = await this.diff(tx, c, r);
      return { ...this.view(r, names), changes: diff.filter((d) => d.change !== 'same').length, diff, result: r.result };
    });
  }

  /** Adds an uploaded bundle (checked as every draft is); nothing changes until a second System Admin promotes it. */
  add(ctx: TenantContext, user: ScopeUser, raw: unknown) {
    this.admin(user);
    let parsed: ReturnType<typeof parseBundle>;
    try {
      parsed = parseBundle(raw);
    } catch (e) {
      throw plain(e);
    }
    const { bundle } = parsed;
    const checksum = createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await tx.customObjectPackage.create({ data: { organizationId: c.organizationId, name: bundle.name, packageVersion: bundle.version, bundle: bundle as unknown as Prisma.InputJsonValue, checksum, objects: bundle.objects.length, uploadedBy: c.userId ?? null } });
      await audit(tx, c, 'custom_object.package_added', 'custom_object_package', r.id, { name: bundle.name, version: bundle.version, checksum, objects: bundle.objects.map((o) => o.key) });
      return { id: r.id };
    });
  }

  /** Asks for promotion (the asker cannot promote it). */
  request(ctx: TenantContext, user: ScopeUser, id: string) {
    this.admin(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await this.row(tx, c, id);
      if (r.status !== 'uploaded') throw new ConflictException('This package is not a draft.');
      const diff = await this.diff(tx, c, r);
      if (!diff.some((d) => d.change === 'new' || d.change === 'changed')) throw new ConflictException('Nothing in this package changes your objects.');
      const n = await tx.customObjectPackage.updateMany({ where: { id: r.id, status: 'uploaded' }, data: { status: 'requested', requestedBy: c.userId ?? null, requestedAt: new Date() } });
      if (!n.count) throw new ConflictException('Someone else changed this package. Reload and try again.');
      await audit(tx, c, 'custom_object.package_requested', 'custom_object_package', r.id, { name: r.name, version: r.packageVersion, checksum: r.checksum });
      return { id: r.id, status: STATUS.requested };
    });
  }

  /** Declined by a System Admin (the asker withdraws it the same way). */
  decline(ctx: TenantContext, user: ScopeUser, id: string) {
    this.admin(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await this.row(tx, c, id);
      const n = await tx.customObjectPackage.updateMany({ where: { id: r.id, status: { in: ['uploaded', 'requested'] } }, data: { status: 'declined', decidedBy: c.userId ?? null, decidedAt: new Date() } });
      if (!n.count) throw new ConflictException('This package is already promoted or rejected.');
      await audit(tx, c, 'custom_object.package_declined', 'custom_object_package', r.id, { name: r.name, version: r.packageVersion });
      return { id: r.id, status: STATUS.declined };
    });
  }

  /**
   * The second System Admin promotes: each new object is made as a draft, each changed one gets the package's
   * definition as its draft (a published object's scope model, person and title wait in the draft, as a person's own
   * draft). Retired objects are left. Nothing is published here.
   */
  promote(ctx: TenantContext, user: ScopeUser, id: string) {
    this.admin(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const r = await this.row(tx, c, id);
      if (r.status !== 'requested') throw new ConflictException('Ask for promotion first.');
      if (!c.userId || c.userId === r.requestedBy || c.userId === r.uploadedBy) throw new ForbiddenException("You can't approve your own promotion: another System Admin promotes it.");
      const { bundle } = parseBundle(r.bundle);
      const diff = await this.diff(tx, c, r);
      const created: string[] = [];
      const updated: string[] = [];
      const skipped: { key: string; reason: string }[] = [];
      for (const o of bundle.objects) {
        const d = diff.find((x) => x.key === o.key)!;
        if (d.change === 'same' || d.change === 'retired') {
          skipped.push({ key: o.key, reason: d.change === 'same' ? 'no change' : 'retired here' });
          continue;
        }
        const now = await tx.customObject.findFirst({ where: { organizationId: org, key: o.key } });
        const settings = { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField };
        if (!now) {
          if ((await tx.customObject.count({ where: { organizationId: org, status: { not: 'retired' } } })) >= OBJECT_LIMITS.activeObjects) throw new ConflictException(`A company has up to ${OBJECT_LIMITS.activeObjects} objects: "${o.label}" does not fit.`);
          const made = await tx.customObject.create({ data: { organizationId: org, key: o.key, label: o.label, pluralLabel: o.pluralLabel, description: o.description, ...settings, selfService: o.selfService, draft: o.definition as Prisma.InputJsonValue, createdBy: c.userId, updatedBy: c.userId } });
          await audit(tx, c, 'custom_object.created', 'custom_object', made.id, { key: o.key, scopeModel: o.scopeModel, package: r.id });
          created.push(o.key);
          continue;
        }
        const moved = now.publishedVersion && (now.scopeModel !== o.scopeModel || now.personField !== o.personField || now.titleField !== o.titleField);
        await tx.customObject.update({
          where: { id: now.id },
          data: { label: o.label, pluralLabel: o.pluralLabel, description: o.description, selfService: o.selfService, ...(now.publishedVersion ? {} : settings), pendingPublish: Prisma.DbNull, draft: (moved ? { ...o.definition, settings } : o.definition) as Prisma.InputJsonValue, version: { increment: 1 }, updatedBy: c.userId, updatedAt: new Date() },
        });
        updated.push(o.key);
      }
      const result = { created, updated, skipped };
      const n = await tx.customObjectPackage.updateMany({ where: { id: r.id, status: 'requested' }, data: { status: 'promoted', decidedBy: c.userId, decidedAt: new Date(), result: result as unknown as Prisma.InputJsonValue } });
      if (!n.count) throw new ConflictException('Someone else changed this package. Reload and try again.');
      await audit(tx, c, 'custom_object.package_promoted', 'custom_object_package', r.id, { name: r.name, version: r.packageVersion, checksum: r.checksum, requestedBy: r.requestedBy, ...result });
      return { id: r.id, status: STATUS.promoted, ...result };
    });
  }

  private async row(tx: Tx, c: CompanyContext, id: string): Promise<Pkg> {
    const r = await tx.customObjectPackage.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!r) throw new NotFoundException('No such package.');
    return r;
  }

  /** The package against the company's objects as they are now (worked out again on every read). */
  private async diff(tx: Tx, c: CompanyContext, r: Pkg) {
    const { bundle, defs } = parseBundle(r.bundle);
    const objects = await tx.customObject.findMany({ where: { organizationId: c.organizationId } });
    const versions = await tx.customObjectVersion.findMany({ where: { organizationId: c.organizationId, OR: objects.filter((o) => o.publishedVersion).map((o) => ({ objectId: o.id, version: o.publishedVersion! })) } });
    const target = new Map<string, TargetObject>();
    for (const o of objects) {
      const v = versions.find((x) => x.objectId === o.id);
      target.set(o.key, { status: o.status, label: o.label, published: v ? parseObjectDefinition(v.definition) : null, archived: (Array.isArray(o.archivedFields) ? o.archivedFields : []) as unknown as ArchivedField[], settings: { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField } });
    }
    return diffBundle(bundle, defs, target, new Set(objects.filter((o) => o.status === 'active' && OBJECT_KEY.test(o.key)).map((o) => o.key)));
  }

  private async names(tx: Tx, ids: (string | null)[]) {
    const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    const users = want.length ? await tx.user.findMany({ where: { id: { in: want } }, select: { id: true, name: true } }) : [];
    return new Map(users.map((u) => [u.id, u.name ?? 'A user']));
  }

  private view(r: Pkg, names: Map<string, string>) {
    return {
      id: r.id,
      name: r.name,
      version: r.packageVersion,
      objects: r.objects,
      checksum: r.checksum,
      status: STATUS[r.status as keyof typeof STATUS],
      created: r.uploadedAt.toISOString(),
      author: (r.uploadedBy && names.get(r.uploadedBy)) || 'A System Admin',
      requestedBy: r.requestedBy,
      uploadedBy: r.uploadedBy,
      approver: r.decidedBy ? (names.get(r.decidedBy) ?? 'A System Admin') : undefined,
    };
  }
}
