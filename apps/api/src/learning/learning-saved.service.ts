import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { inCompany } from '../org-structure/org-structure.service';
import { ScopeUser } from '../access/scope';
import { PoliciesService } from '../policies/policies.service';

export type SavedKind = 'article' | 'policy' | 'course';
/** A person keeps at most this many saved items. */
export const SAVED_MAX = 500;

/**
 * Answer 3310 (4): a person's Saved list of help articles, policies and courses. Only what they may read can be saved
 * (a published article for employees, a policy that is theirs, a course in the catalogue); the list shows only what is
 * still readable, so a retired article or a policy that is no longer theirs drops out by itself.
 */
@Injectable()
export class LearningSavedService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly policies: PoliciesService,
  ) {}

  private me(user: ScopeUser, acting = false) {
    if (!user.userId) throw new ForbiddenException('Not signed in.');
    if (acting && (user.impersonatorUserId || user.actingSuperAdmin)) throw new ForbiddenException('Not available while acting for someone else.');
    return user.userId;
  }

  /** My policies (id → title), read the way My policies reads them. */
  private async myPolicies(ctx: TenantContext) {
    const { policies } = (await this.policies.myList(ctx)) as { policies: { id: string; title: string; code: string }[] };
    return new Map(policies.map((p) => [p.id, `${p.code} · ${p.title}`]));
  }

  async list(ctx: TenantContext, user: ScopeUser) {
    const me = this.me(user);
    const policies = await this.myPolicies(ctx);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.savedItem.findMany({ where: { organizationId: c.organizationId, userId: me }, orderBy: { createdAt: 'desc' }, take: SAVED_MAX });
      const ids = (k: SavedKind) => rows.filter((r) => r.kind === k).map((r) => r.refId);
      const [articles, courses] = await Promise.all([
        tx.sdKbArticle.findMany({ where: { organizationId: c.organizationId, id: { in: ids('article') }, state: 'published', audience: { in: ['requesters', 'public'] }, deletedAt: null }, select: { id: true, number: true, title: true } }),
        tx.learningCourse.findMany({ where: { organizationId: c.organizationId, id: { in: ids('course') }, status: 'published', inCatalogue: true }, select: { id: true, title: true } }),
      ]);
      const out: { kind: SavedKind; id: string; title: string; href: string; savedAt: string }[] = [];
      for (const r of rows) {
        const at = r.createdAt.toISOString();
        if (r.kind === 'article') {
          const a = articles.find((x) => x.id === r.refId);
          if (a) out.push({ kind: 'article', id: a.id, title: `KB-${a.number} · ${a.title}`, href: `/yx/desk/help?article=${a.number}`, savedAt: at });
        } else if (r.kind === 'policy') {
          const t = policies.get(r.refId);
          if (t) out.push({ kind: 'policy', id: r.refId, title: t, href: `/yx/desk/policies?policy=${r.refId}`, savedAt: at });
        } else {
          const k = courses.find((x) => x.id === r.refId);
          if (k) out.push({ kind: 'course', id: k.id, title: k.title, href: `/yx/learning/catalogue?q=${encodeURIComponent(k.title)}`, savedAt: at });
        }
      }
      return out;
    });
  }

  /** Save or unsave one item; saving checks the person may read it. */
  async toggle(ctx: TenantContext, user: ScopeUser, dto: { kind: SavedKind; refId: string; saved: boolean }) {
    const me = this.me(user, true);
    const policies = dto.saved && dto.kind === 'policy' ? await this.myPolicies(ctx) : null;
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (!dto.saved) {
        await tx.savedItem.deleteMany({ where: { organizationId: org, userId: me, kind: dto.kind, refId: dto.refId } });
        return { saved: false };
      }
      const readable =
        dto.kind === 'article'
          ? Boolean(await tx.sdKbArticle.findFirst({ where: { organizationId: org, id: dto.refId, state: 'published', audience: { in: ['requesters', 'public'] }, deletedAt: null }, select: { id: true } }))
          : dto.kind === 'policy'
            ? policies!.has(dto.refId)
            : Boolean(await tx.learningCourse.findFirst({ where: { organizationId: org, id: dto.refId, status: 'published', inCatalogue: true }, select: { id: true } }));
      if (!readable) throw new NotFoundException(dto.kind === 'article' ? 'No such help article.' : dto.kind === 'policy' ? 'No such policy.' : 'No such course.');
      if ((await tx.savedItem.count({ where: { organizationId: org, userId: me } })) >= SAVED_MAX) throw new BadRequestException(`You can keep up to ${SAVED_MAX} saved items. Remove some first.`);
      await tx.savedItem.createMany({ data: [{ organizationId: org, userId: me, kind: dto.kind, refId: dto.refId }], skipDuplicates: true });
      return { saved: true };
    });
  }
}
