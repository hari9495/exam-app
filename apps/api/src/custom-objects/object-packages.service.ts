import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import type { ScopeUser } from '../access/scope';
import { RuleError } from '../rules-engine/conditions';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { OBJECT_KEY, OBJECT_LIMITS, parseObjectDefinition, type ArchivedField } from './object-rules';
import { PACKAGE_FORMAT, PACKAGE_FORMAT_VERSION, companyValues, diffBundle, parseBundle, type Bundle, type ObjectDiff, type TargetObject } from './object-packages';

// Item 103 part 6 (PLT-25): packages of object definitions, added, diffed, asked for and promoted by a second System
// Admin. Never records. Promotion writes drafts only; each object is then published as any other (part 5 rules).

type Pkg = Prisma.CustomObjectPackageGetPayload<object>;
const STATUS = { uploaded: 'Draft', requested: 'Awaiting approval', promoted: 'Promoted', declined: 'Rejected' } as const;
const plain = (e: unknown) => (e instanceof RuleError ? new BadRequestException(e.message) : e);
/** Review D: an uploaded package is at most this big (as JSON). */
export const PACKAGE_MAX_BYTES = 1_000_000;
const INVALID = 'This package is no longer valid here (a newer check refuses it). Reject it and export it again.';
/** Everything but the bundle (a list never loads it: review D). */
const LISTED = { id: true, organizationId: true, name: true, packageVersion: true, checksum: true, objects: true, changes: true, status: true, uploadedBy: true, uploadedAt: true, requestedBy: true, requestedAt: true, decidedBy: true, decidedAt: true } as const;
type Listed = Prisma.CustomObjectPackageGetPayload<{ select: typeof LISTED }>;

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
        // Review G: a form rule holding this company's record ids means nothing elsewhere.
        const values = companyValues(parseObjectDefinition({ sections: definition.sections ?? [], rules: definition.rules ?? [] }));
        if (values.length) throw new BadRequestException(`"${o.label}": a form rule compares ${values.map((v) => `"${v}"`).join(', ')} with a value from this company. Remove that rule before exporting.`);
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
      // Review D: no bundle loaded and no diff worked out here (the count is the one stored when it was added).
      const rows = await tx.customObjectPackage.findMany({ where: { organizationId: c.organizationId }, orderBy: { uploadedAt: 'desc' }, take: 50, select: LISTED });
      const names = await this.names(tx, rows.flatMap((r) => [r.uploadedBy, r.decidedBy]));
      return rows.map((r) => ({ ...this.view(r, names), changes: r.changes }));
    });
  }

  get(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await this.row(tx, c, id);
      const names = await this.names(tx, [r.uploadedBy, r.requestedBy, r.decidedBy]);
      // Review C: a stored package a newer check refuses is shown as no longer valid, never an error page.
      let diff: ObjectDiff[];
      try {
        diff = await this.diff(tx, c, r);
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
        return { ...this.view(r, names), changes: r.changes, diff: [], invalid: INVALID, result: r.result };
      }
      return { ...this.view(r, names), changes: diff.filter((d) => d.change !== 'same').length, diff, invalid: null, result: r.result };
    });
  }

  /** Adds an uploaded bundle (checked as every draft is); nothing changes until a second System Admin promotes it. */
  async add(ctx: TenantContext, user: ScopeUser, raw: unknown) {
    this.admin(user);
    if (Buffer.byteLength(JSON.stringify(raw ?? null), 'utf8') > PACKAGE_MAX_BYTES) throw new BadRequestException(`A package is at most ${PACKAGE_MAX_BYTES / 1_000_000} MB.`);
    let parsed: ReturnType<typeof parseBundle>;
    try {
      parsed = parseBundle(raw);
    } catch (e) {
      throw plain(e);
    }
    const { bundle } = parsed;
    const checksum = createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const changes = (await this.diffOf(tx, c, parsed)).filter((d) => d.change !== 'same').length;
      const r = await tx.customObjectPackage.create({ data: { organizationId: c.organizationId, name: bundle.name, packageVersion: bundle.version, bundle: bundle as unknown as Prisma.InputJsonValue, checksum, objects: bundle.objects.length, changes, uploadedBy: c.userId ?? null } });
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
      const diff = await this.diff(tx, c, r).catch((e: unknown) => Promise.reject(e instanceof RuleError ? new BadRequestException(INVALID) : e));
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
      // Review C: a package a newer check refuses is a 400, never a 500.
      let bundle: Bundle;
      let diff: ObjectDiff[];
      try {
        bundle = parseBundle(r.bundle).bundle;
        diff = await this.diff(tx, c, r);
      } catch (e) {
        throw e instanceof RuleError ? new BadRequestException(INVALID) : e;
      }
      // Review E: unpublished draft edits are never overwritten.
      const edited = diff.filter((d) => d.refused.some((x) => x.includes('draft changes not yet published')));
      if (edited.length) throw new ConflictException(`${edited.map((d) => `"${d.label}"`).join(', ')} ${edited.length === 1 ? 'has' : 'have'} draft changes not yet published: publish or undo them, then promote.`);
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
    return this.diffOf(tx, c, parseBundle(r.bundle));
  }

  private async diffOf(tx: Tx, c: CompanyContext, { bundle, defs }: ReturnType<typeof parseBundle>) {
    const objects = await tx.customObject.findMany({ where: { organizationId: c.organizationId } });
    const versions = await tx.customObjectVersion.findMany({ where: { organizationId: c.organizationId, OR: objects.filter((o) => o.publishedVersion).map((o) => ({ objectId: o.id, version: o.publishedVersion! })) } });
    const target = new Map<string, TargetObject>();
    for (const o of objects) {
      const v = versions.find((x) => x.objectId === o.id);
      const { settings: pending, ...draft } = o.draft as Record<string, unknown>;
      const draftEdited = Boolean(v) && (pending !== undefined || JSON.stringify(draft) !== JSON.stringify(v!.definition));
      target.set(o.key, { status: o.status, label: o.label, pluralLabel: o.pluralLabel, description: o.description, selfService: o.selfService, draftEdited, published: v ? parseObjectDefinition(v.definition) : null, archived: (Array.isArray(o.archivedFields) ? o.archivedFields : []) as unknown as ArchivedField[], settings: { scopeModel: o.scopeModel, personField: o.personField, titleField: o.titleField } });
    }
    return diffBundle(bundle, defs, target, new Set(objects.filter((o) => o.status === 'active' && OBJECT_KEY.test(o.key)).map((o) => o.key)));
  }

  private async names(tx: Tx, ids: (string | null)[]) {
    const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    const users = want.length ? await tx.user.findMany({ where: { id: { in: want } }, select: { id: true, name: true } }) : [];
    return new Map(users.map((u) => [u.id, u.name ?? 'A user']));
  }

  private view(r: Pkg | Listed, names: Map<string, string>) {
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
