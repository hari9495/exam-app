import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { ipHash } from '../hiring/careers-rules';
import { PLATFORM } from './platform.service';

type Doc = { id: string; organizationId: string | null; kind: string; locale: string; version: number; title: string; body: string; material: boolean; placeholder: boolean; publishedAt: Date };
type Act = { documentId: string; action: string; at: Date };

/** Notices are acknowledged; terms are accepted (APX-G §3). */
export const actionFor = (kind: string) => (kind.endsWith('privacy_notice') ? 'acknowledged' : 'accepted');

/**
 * YX-SEC-28: per kind and locale, the latest version is the current one. The person must act again when they have not
 * acted on any version since the latest MATERIAL one ("before continued use"); a newer non-material version only shows
 * a banner. A withdrawal after the last acceptance counts as not accepted.
 */
export function standing(docs: Doc[], acts: Act[]) {
  const groups = new Map<string, Doc[]>();
  for (const d of docs) groups.set(`${d.organizationId ?? ''}|${d.kind}|${d.locale}`, [...(groups.get(`${d.organizationId ?? ''}|${d.kind}|${d.locale}`) ?? []), d]);
  const out: { document: Doc; required: boolean; banner: boolean }[] = [];
  for (const versions of groups.values()) {
    versions.sort((a, b) => b.version - a.version);
    const current = versions[0];
    const lastMaterial = versions.find((v) => v.material)!;
    const ids = new Map(versions.map((v) => [v.id, v.version]));
    const mine = acts.filter((a) => ids.has(a.documentId)).sort((a, b) => a.at.getTime() - b.at.getTime());
    const last = mine[mine.length - 1];
    const holds = last && last.action !== 'withdrawn' ? ids.get(last.documentId)! : 0;
    if (holds < lastMaterial.version) out.push({ document: current, required: true, banner: false });
    else if (holds < current.version) out.push({ document: current, required: false, banner: true });
  }
  return out;
}

@Injectable()
export class LegalDocumentsService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** What the signed-in person still has to accept (required) or may read (banner), YukthiX's and the company's. */
  pending(ctx: TenantContext, userId: string) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const docs = await tx.legalDocument.findMany({ where: { OR: [{ organizationId: null }, { organizationId: ctx.organizationId as string }], locale: 'en' } });
      const acts = await tx.legalAcceptance.findMany({ where: { organizationId: ctx.organizationId as string, userId }, select: { documentId: true, action: true, at: true } });
      return standing(docs, acts).map(({ document: d, required, banner }) => ({ id: d.id, kind: d.kind, version: d.version, title: d.title, body: d.body, placeholder: d.placeholder, action: actionFor(d.kind), required, banner }));
    });
  }

  /** Accept (terms) or acknowledge (notices) the current version; append-only, audited, with the IP kept as a hash. */
  accept(ctx: TenantContext, userId: string, documentId: string, meta: { ip?: string | null; userAgent?: string | null }) {
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const d = await tx.legalDocument.findFirst({ where: { id: documentId, OR: [{ organizationId: null }, { organizationId: ctx.organizationId as string }] } });
      if (!d) throw new NotFoundException('Not found');
      const newer = await tx.legalDocument.findFirst({ where: { organizationId: d.organizationId, kind: d.kind, locale: d.locale, version: { gt: d.version } }, select: { id: true } });
      if (newer) throw new ConflictException('A newer version was published. Reload and read it.');
      const row = await tx.legalAcceptance.create({ data: { organizationId: ctx.organizationId as string, documentId: d.id, userId, action: actionFor(d.kind), ipHash: ipHash(meta.ip), userAgent: meta.userAgent?.slice(0, 300) ?? null } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: `legal.document.${row.action}`, entityType: 'legal_document', entityId: d.id, metadata: { kind: d.kind, version: d.version, locale: d.locale } });
      return { documentId: d.id, action: row.action, at: row.at };
    });
  }

  /** Staff publish a new version of a YukthiX document (version + 1); `material` makes everyone act again. */
  publishPlatform(actorUserId: string, dto: { kind: string; title: string; body: string; material: boolean }) {
    return this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      const last = await tx.legalDocument.findFirst({ where: { organizationId: null, kind: dto.kind, locale: 'en' }, orderBy: { version: 'desc' }, select: { version: true } });
      const d = await tx.legalDocument.create({ data: { organizationId: null, kind: dto.kind, locale: 'en', version: (last?.version ?? 0) + 1, title: dto.title, body: dto.body, material: last ? dto.material : true, placeholder: false, publishedBy: actorUserId } });
      await AuditService.recordIn(tx, PLATFORM, { actorUserId, action: 'platform.legal_document.published', entityType: 'legal_document', entityId: d.id, metadata: { kind: d.kind, version: d.version, material: d.material } });
      return d;
    });
  }
}
