import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { audit, inCompany, type Tx } from '../org-structure/org-structure.service';
import { buildViewer, tenantWide, type ScopeUser } from '../access/scope';
import { PoliciesService } from '../policies/policies.service';

export type TagKind = 'article' | 'course' | 'policy' | 'document';
/** Who tags each kind: the people who write it. */
export const TAG_EDIT_KEY: Record<TagKind, string> = { article: 'desk.kb.author', course: 'learning.manage', policy: 'policy.manage', document: 'company.documents.manage' };
export const TAGS_PER_ITEM = 10;
const DOCS_KEY = 'company.documents.manage';

type Item = { kind: TagKind; id: string; title: string; href: string };

/**
 * Answer 3310 (8): one company list of tags shared by help articles, courses, policies and company documents. The people
 * who write an item tag it; anyone sees a tag's items that they may open themselves (a published help article, a
 * catalogue course, a policy that is theirs, a document in a folder they see), so a tag never shows what is hidden.
 */
@Injectable()
export class ContentTagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly policies: PoliciesService,
  ) {}

  private viewer(user: ScopeUser) {
    return buildViewer(this.prisma, this.tenantPrisma, user, [...Object.values(TAG_EDIT_KEY)]);
  }

  /** The items among these refs that this person may open, with a title and a link. */
  private async readable(ctx: TenantContext, user: ScopeUser, refs: { kind: string; refId: string }[]): Promise<Item[]> {
    const ids = (k: TagKind) => [...new Set(refs.filter((r) => r.kind === k).map((r) => r.refId))];
    const v = await this.viewer(user);
    const docManager = tenantWide(v, DOCS_KEY) && !v.actingForOther;
    const mine = ids('policy').length ? ((await this.policies.myList(ctx)) as { policies: { id: string; code: string; title: string }[] }).policies : [];
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const [articles, courses, docs] = await Promise.all([
        tx.sdKbArticle.findMany({ where: { organizationId: org, id: { in: ids('article') }, state: 'published', audience: { in: ['requesters', 'public'] }, deletedAt: null }, select: { id: true, number: true, title: true } }),
        tx.learningCourse.findMany({ where: { organizationId: org, id: { in: ids('course') }, status: 'published', inCatalogue: true }, select: { id: true, title: true } }),
        tx.companyDocument.findMany({ where: { organizationId: org, id: { in: ids('document') }, removedAt: null }, select: { id: true, title: true, folderId: true } }),
      ]);
      const folders = await tx.companyDocFolder.findMany({ where: { organizationId: org, id: { in: docs.map((d) => d.folderId) }, removedAt: null, ...(docManager ? {} : { audience: 'everyone' }) }, select: { id: true } });
      const open = new Set(folders.map((f) => f.id));
      return [
        ...articles.map((a) => ({ kind: 'article' as const, id: a.id, title: `KB-${a.number} · ${a.title}`, href: `/yx/desk/help?article=${a.number}` })),
        ...mine.filter((p) => ids('policy').includes(p.id)).map((p) => ({ kind: 'policy' as const, id: p.id, title: `${p.code} · ${p.title}`, href: `/yx/desk/policies?policy=${p.id}` })),
        ...courses.map((k) => ({ kind: 'course' as const, id: k.id, title: k.title, href: `/yx/learning/catalogue?q=${encodeURIComponent(k.title)}` })),
        ...docs.filter((d) => open.has(d.folderId)).map((d) => ({ kind: 'document' as const, id: d.id, title: d.title, href: `/yx/people/company-documents?folder=${d.folderId}` })),
      ].sort((a, b) => a.title.localeCompare(b.title));
    });
  }

  /** The company's tags (names are not secret), with how many items each tags. */
  async list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) =>
      (await tx.contentTag.findMany({ where: { organizationId: c.organizationId }, orderBy: { name: 'asc' }, include: { _count: { select: { links: true } } } })).map((t) => ({ id: t.id, name: t.name, items: t._count.links })),
    );
  }

  /** One tag's items that I may open. */
  async items(ctx: TenantContext, user: ScopeUser, id: string) {
    const tag = await inCompany(this.tenantPrisma, ctx, async (tx, c) => tx.contentTag.findFirst({ where: { organizationId: c.organizationId, id }, include: { links: { select: { kind: true, refId: true } } } }));
    if (!tag) throw new NotFoundException('No such tag.');
    return { id: tag.id, name: tag.name, items: await this.readable(ctx, user, tag.links) };
  }

  /** The item's tags: for those who may open it, or who write that kind (a draft too). */
  async of(ctx: TenantContext, user: ScopeUser, kind: TagKind, refId: string) {
    const v = await this.viewer(user);
    if (!v.grants.has(TAG_EDIT_KEY[kind]) && !(await this.readable(ctx, user, [{ kind, refId }])).length) throw new NotFoundException('No such item.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => this.namesOf(tx, c.organizationId, kind, refId));
  }

  private async namesOf(tx: Tx, org: string, kind: TagKind, refId: string) {
    return (await tx.contentTagLink.findMany({ where: { organizationId: org, kind, refId }, include: { tag: { select: { name: true } } } })).map((l) => l.tag.name).sort((a, b) => a.localeCompare(b));
  }

  /** Sets the item's tags (a new name becomes a company tag). Only the people who write that kind of item. */
  async set(ctx: TenantContext, user: ScopeUser, dto: { kind: TagKind; refId: string; names: string[] }) {
    const v = await this.viewer(user);
    if (!v.grants.has(TAG_EDIT_KEY[dto.kind]) || v.actingForOther) throw new ForbiddenException(`Only the people who write this kind of item tag it (${TAG_EDIT_KEY[dto.kind]}).`);
    // The first spelling of a name wins; the same name in another case or spacing is the same tag.
    const names: string[] = [];
    for (const n of dto.names.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) if (!names.some((m) => m.toLowerCase() === n.toLowerCase())) names.push(n);
    if (names.length > TAGS_PER_ITEM) throw new BadRequestException(`Up to ${TAGS_PER_ITEM} tags on one item.`);
    if (names.some((n) => n.length > 40)) throw new BadRequestException('A tag is at most 40 characters.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const exists =
        dto.kind === 'article'
          ? await tx.sdKbArticle.count({ where: { organizationId: org, id: dto.refId, deletedAt: null } })
          : dto.kind === 'course'
            ? await tx.learningCourse.count({ where: { organizationId: org, id: dto.refId } })
            : dto.kind === 'policy'
              ? await tx.policyDocument.count({ where: { organizationId: org, id: dto.refId } })
              : await tx.companyDocument.count({ where: { organizationId: org, id: dto.refId, removedAt: null } });
      if (!exists) throw new NotFoundException('No such item.');
      const before = await this.namesOf(tx, org, dto.kind, dto.refId);
      const tags = [];
      for (const name of names) {
        // Two writers adding the same new tag at once: ON CONFLICT waits for the other insert, then both read the one tag
        // (a caught P2002 would abort this transaction).
        await tx.$executeRaw`INSERT INTO content_tags (organization_id, name, created_by) VALUES (${org}::uuid, ${name}, ${c.userId ?? null}::uuid) ON CONFLICT (organization_id, lower(name)) DO NOTHING`;
        const found = await tx.$queryRaw<{ id: string }[]>`SELECT id::text FROM content_tags WHERE organization_id = ${org}::uuid AND lower(name) = lower(${name}) LIMIT 1`;
        tags.push(found[0]!.id);
      }
      await tx.contentTagLink.deleteMany({ where: { organizationId: org, kind: dto.kind, refId: dto.refId, tagId: { notIn: tags } } });
      await tx.contentTagLink.createMany({ data: tags.map((tagId) => ({ organizationId: org, tagId, kind: dto.kind, refId: dto.refId, createdBy: c.userId ?? null })), skipDuplicates: true });
      const after = await this.namesOf(tx, org, dto.kind, dto.refId);
      await audit(tx, c, 'content.tags_set', `tag_${dto.kind}`, dto.refId, { before, after });
      return after;
    });
  }
}
