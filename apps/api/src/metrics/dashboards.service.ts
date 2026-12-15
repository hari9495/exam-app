import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, has, type ScopeUser, type Viewer } from '../access/scope';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { calcDefs, keysOf } from './calc-metrics.store';
import { METRIC_KEYS, STANDARD_METRICS, type MetricDef } from './metric-rules';

// Answer 3336 (ANL-01 Analytics home, ANL-03 Dashboard builder): saved dashboards on the governed metric layer. A widget
// is a query (metric, split, filter, period, chart), never a figure: each viewer runs it through GET /metrics/series with
// their own scope, field access and small-group suppression. Only the owner changes or shares a dashboard, and only with
// people or roles who hold every widget's metric key; adding a widget re-checks everyone it is shared with.

// Stacked bar, funnel and gauge need figures the metric layer does not give yet (the screen shows them as coming).
export const CHARTS = ['number', 'trend', 'bar', 'table'] as const;
export const PERIODS = ['last_6', 'last_12', 'fy'] as const;
export interface Widget {
  id: string;
  metric: string;
  by: string;
  period: (typeof PERIODS)[number];
  compare: boolean;
  chart: (typeof CHARTS)[number];
}
export interface DashboardFilters {
  entity?: string | null;
  location?: string | null;
  period?: (typeof PERIODS)[number] | null;
}

const MAX_WIDGETS = 24;
const MAX_SHARES = 50;
const BY = /^([a-z_]{2,20}|custom:[0-9a-f-]{36})$/;
const METRIC = /^[a-z]+\.[a-z_]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A widget list from the API (the body is checked here, not trusted): each must be well formed. */
export function parseWidgets(raw: unknown): Widget[] {
  if (!Array.isArray(raw)) throw new BadRequestException('Widgets must be a list.');
  if (raw.length > MAX_WIDGETS) throw new BadRequestException(`A dashboard holds at most ${MAX_WIDGETS} widgets.`);
  const seen = new Set<string>();
  return raw.map((w) => {
    const x = (w ?? {}) as Record<string, unknown>;
    const id = typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.id) ? x.id : null;
    if (!id || seen.has(id)) throw new BadRequestException('Each widget needs its own id.');
    seen.add(id);
    if (typeof x.metric !== 'string' || !METRIC.test(x.metric)) throw new BadRequestException('Choose a metric for each widget.');
    if (typeof x.by !== 'string' || !BY.test(x.by)) throw new BadRequestException('Choose a split from the list.');
    if (!PERIODS.includes(x.period as Widget['period'])) throw new BadRequestException('Choose a period from the list.');
    if (!CHARTS.includes(x.chart as Widget['chart'])) throw new BadRequestException('Choose a chart from the list.');
    return { id, metric: x.metric, by: x.by, period: x.period as Widget['period'], compare: x.compare === true, chart: x.chart as Widget['chart'] };
  });
}

export function parseFilters(raw: unknown): DashboardFilters {
  const x = (raw ?? {}) as Record<string, unknown>;
  const id = (v: unknown) => (v == null || v === '' ? null : typeof v === 'string' && UUID.test(v) ? v : (() => { throw new BadRequestException('Choose a filter from the list.'); })());
  if (x.period != null && !PERIODS.includes(x.period as Widget['period'])) throw new BadRequestException('Choose a period from the list.');
  // The metric layer takes one filter at a time (`dim:value`).
  const out = { entity: id(x.entity), location: id(x.location), period: (x.period as Widget['period']) ?? null };
  if (out.entity && out.location) throw new BadRequestException('Filter by an entity or a location, one at a time.');
  return out;
}

type Row = Prisma.AnalyticsDashboardGetPayload<object>;

@Injectable()
export class DashboardsService {
  constructor(private readonly prisma: PrismaService, private readonly tenantPrisma: TenantPrismaService) {}

  private async viewer(user: ScopeUser): Promise<Viewer> {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, METRIC_KEYS);
    if (v.actingForOther) throw new ForbiddenException('Dashboards open only in your own session, not while acting for someone or in a support session.');
    return v;
  }

  /** The roles this person holds today (their profile and active role grants), as saved reports read them. */
  private async rolesOf(tx: Tx, org: string, userId: string, profileId: string | null | undefined): Promise<Set<string>> {
    const today = new Date(todayIst());
    const grants = await tx.roleGrant.findMany({
      where: { organizationId: org, userId, status: 'active', validFrom: { lte: today }, OR: [{ validTo: null }, { validTo: { gte: today } }] },
      select: { permissionProfileId: true },
    });
    return new Set([...(profileId ? [profileId] : []), ...grants.map((g) => g.permissionProfileId)]);
  }

  private async metrics(tx: Tx, org: string): Promise<MetricDef[]> {
    return [...STANDARD_METRICS, ...(await calcDefs(tx, org))];
  }

  /** Every key the widgets need (a calculated metric needs each input's key). Unknown metrics are refused. */
  private keysFor(defs: MetricDef[], widgets: Widget[]): string[] {
    const keys = new Set<string>();
    for (const w of widgets) {
      const m = defs.find((d) => d.key === w.metric);
      if (!m) throw new BadRequestException('Choose a metric from the catalogue.');
      for (const k of keysOf(m)) keys.add(k);
    }
    return [...keys];
  }

  private async load(tx: Tx, c: CompanyContext, id: string): Promise<Row> {
    const d = await tx.analyticsDashboard.findFirst({ where: { organizationId: c.organizationId, id } });
    if (!d) throw new NotFoundException('No such dashboard.');
    return d;
  }

  /** Opens for the owner, a person it is shared with, or a holder of a role it is shared with; else it does not exist. */
  private async opened(tx: Tx, c: CompanyContext, user: ScopeUser, id: string) {
    const d = await this.load(tx, c, id);
    const mine = d.ownerUserId === c.userId;
    const roles = mine ? new Set<string>() : await this.rolesOf(tx, c.organizationId, c.userId!, user.permissionProfileId);
    const shared = d.sharedUserIds.includes(c.userId!) || d.sharedRoleIds.some((r) => roles.has(r));
    if (!mine && !shared) throw new NotFoundException('No such dashboard.');
    return { d, mine, home: d.homeRoleIds.some((r) => roles.has(r)) };
  }

  private owned(mine: boolean, what: string) {
    if (!mine) throw new ForbiddenException(`Only the person who made this dashboard can ${what} it.`);
  }

  private names(tx: Tx, org: string, ids: string[]) {
    return ids.length ? tx.user.findMany({ where: { organizationId: org, id: { in: ids } }, select: { id: true, name: true, email: true } }) : Promise.resolve([]);
  }

  /** ANL-01: my dashboards and those shared with me (a role's home dashboard first). */
  async list(ctx: TenantContext, user: ScopeUser) {
    await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const roles = [...(await this.rolesOf(tx, c.organizationId, c.userId!, user.permissionProfileId))];
      const rows = await tx.analyticsDashboard.findMany({
        where: { organizationId: c.organizationId, OR: [{ ownerUserId: c.userId! }, { sharedUserIds: { has: c.userId! } }, ...(roles.length ? [{ sharedRoleIds: { hasSome: roles } }] : [])] },
        orderBy: { updatedAt: 'desc' },
        take: 200,
      });
      const owners = new Map((await this.names(tx, c.organizationId, [...new Set(rows.map((r) => r.ownerUserId))])).map((u) => [u.id, u.name ?? u.email]));
      const card = (r: Row) => ({
        id: r.id,
        name: r.name,
        widgets: (r.widgets as unknown as Widget[]).length,
        sharedWith: r.sharedUserIds.length + r.sharedRoleIds.length,
        owner: owners.get(r.ownerUserId) ?? null,
        home: r.homeRoleIds.some((x) => roles.includes(x)),
        updatedAt: r.updatedAt.toISOString(),
      });
      const shared = rows.filter((r) => r.ownerUserId !== c.userId).map(card);
      return { mine: rows.filter((r) => r.ownerUserId === c.userId).map(card), shared: [...shared.filter((x) => x.home), ...shared.filter((x) => !x.home)] };
    });
  }

  /** ANL-03: one dashboard; a widget whose metric this viewer does not hold comes back locked (its query only). */
  async get(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, mine, home } = await this.opened(tx, c, user, id);
      const defs = await this.metrics(tx, c.organizationId);
      const widgets = (d.widgets as unknown as Widget[]).map((w) => {
        const m = defs.find((x) => x.key === w.metric);
        return { ...w, locked: !m || !keysOf(m).every((k) => has(v, k)) };
      });
      const people = mine ? await this.names(tx, c.organizationId, d.sharedUserIds) : [];
      const roles = mine && d.sharedRoleIds.length ? await tx.permissionProfile.findMany({ where: { organizationId: c.organizationId, id: { in: d.sharedRoleIds } }, select: { id: true, name: true } }) : [];
      return {
        id: d.id,
        name: d.name,
        version: d.version,
        mine,
        home,
        widgets,
        filters: d.filters as DashboardFilters,
        // Who it is shared with: the owner's to see and change.
        sharing: mine
          ? { people: people.map((p) => ({ id: p.id, name: p.name ?? p.email })), roles: roles.map((r) => ({ id: r.id, name: r.name, home: d.homeRoleIds.includes(r.id) })) }
          : null,
      };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, body: { name: string; widgets?: unknown; filters?: unknown }) {
    const v = await this.viewer(user);
    const widgets = parseWidgets(body.widgets ?? []);
    const filters = parseFilters(body.filters);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const keys = this.keysFor(await this.metrics(tx, c.organizationId), widgets);
      if (!keys.every((k) => has(v, k))) throw new ForbiddenException('A widget uses a metric you do not hold.');
      const n = await tx.analyticsDashboard.count({ where: { organizationId: c.organizationId, ownerUserId: c.userId! } });
      if (n >= 100) throw new ConflictException('You have 100 dashboards. Remove one first.');
      const d = await tx.analyticsDashboard.create({
        data: { organizationId: c.organizationId, ownerUserId: c.userId!, name: body.name.trim(), widgets: widgets as unknown as Prisma.InputJsonValue, filters: filters as Prisma.InputJsonValue },
      });
      await audit(tx, c, 'analytics.dashboard.created', 'analytics_dashboard', d.id, { name: d.name, widgets: widgets.length });
      return { id: d.id, version: d.version };
    });
  }

  async update(ctx: TenantContext, user: ScopeUser, id: string, body: { version: number; name?: string; widgets?: unknown; filters?: unknown }) {
    const v = await this.viewer(user);
    const widgets = body.widgets === undefined ? undefined : parseWidgets(body.widgets);
    const filters = body.filters === undefined ? undefined : parseFilters(body.filters);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, mine } = await this.opened(tx, c, user, id);
      this.owned(mine, 'change');
      if (d.version !== body.version) throw new ConflictException('Someone changed this dashboard. Reload and try again.');
      if (widgets) {
        const defs = await this.metrics(tx, c.organizationId);
        const before = new Set((d.widgets as unknown as Widget[]).map((w) => w.metric));
        // A new metric must be the owner's own, and everyone it is shared with must hold it too.
        const added = widgets.filter((w) => !before.has(w.metric));
        const keys = this.keysFor(defs, added);
        if (!keys.every((k) => has(v, k))) throw new ForbiddenException('A widget uses a metric you do not hold.');
        if (keys.length) await this.checkShares(tx, c, keys, d.sharedUserIds, d.sharedRoleIds);
      }
      const done = await tx.analyticsDashboard.updateMany({
        where: { organizationId: c.organizationId, id, version: body.version },
        data: {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(widgets ? { widgets: widgets as unknown as Prisma.InputJsonValue } : {}),
          ...(filters ? { filters: filters as Prisma.InputJsonValue } : {}),
          version: { increment: 1 },
          updatedAt: new Date(),
        },
      });
      if (!done.count) throw new ConflictException('Someone changed this dashboard. Reload and try again.');
      await audit(tx, c, 'analytics.dashboard.changed', 'analytics_dashboard', id, { widgets: widgets?.length ?? null });
      return { id, version: body.version + 1 };
    });
  }

  /**
   * Who may receive it: an active person of this company, or a company role, holding every key the widgets need. A
   * viewer still sees only their own scope; this keeps a locked widget off anyone's dashboard.
   */
  private async checkShares(tx: Tx, c: CompanyContext, keys: string[], userIds: string[], roleIds: string[]) {
    if (userIds.length + roleIds.length > MAX_SHARES) throw new BadRequestException(`Share with at most ${MAX_SHARES} people and roles.`);
    const people = userIds.length ? await tx.user.findMany({ where: { organizationId: c.organizationId, id: { in: userIds }, status: 'active' }, select: { id: true, name: true, email: true, role: true, permissionProfileId: true } }) : [];
    if (people.length !== new Set(userIds).size) throw new BadRequestException('Choose people from the list.');
    for (const p of people) {
      const pv = await buildViewer(this.prisma, this.tenantPrisma, { userId: p.id, role: p.role, organizationId: c.organizationId, permissionProfileId: p.permissionProfileId }, keys);
      if (!keys.every((k) => has(pv, k))) throw new BadRequestException(`${p.name ?? p.email} cannot see every metric on this dashboard, so it cannot be shared with them.`);
    }
    const roles = roleIds.length ? await tx.permissionProfile.findMany({ where: { organizationId: c.organizationId, id: { in: roleIds }, archivedAt: null }, select: { id: true, name: true, permissionsJson: true } }) : [];
    if (roles.length !== new Set(roleIds).size) throw new BadRequestException('Choose roles from the list.');
    for (const r of roles) {
      const held = new Set(JSON.parse(r.permissionsJson) as string[]);
      if (!keys.every((k) => held.has(k))) throw new BadRequestException(`The ${r.name} role cannot see every metric on this dashboard, so it cannot be shared with it.`);
    }
  }

  async share(ctx: TenantContext, user: ScopeUser, id: string, body: { version: number; userIds: string[]; roleIds: string[]; homeRoleIds?: string[] }) {
    await this.viewer(user);
    const userIds = [...new Set(body.userIds)].filter((x) => x !== user.userId);
    const roleIds = [...new Set(body.roleIds)];
    const homeRoleIds = [...new Set(body.homeRoleIds ?? [])];
    if (!homeRoleIds.every((r) => roleIds.includes(r))) throw new BadRequestException('A home dashboard is set only for a role it is shared with.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, mine } = await this.opened(tx, c, user, id);
      this.owned(mine, 'share');
      if (d.version !== body.version) throw new ConflictException('Someone changed this dashboard. Reload and try again.');
      const keys = this.keysFor(await this.metrics(tx, c.organizationId), d.widgets as unknown as Widget[]);
      await this.checkShares(tx, c, keys, userIds, roleIds);
      await tx.analyticsDashboard.updateMany({
        where: { organizationId: c.organizationId, id },
        data: { sharedUserIds: userIds, sharedRoleIds: roleIds, homeRoleIds, version: { increment: 1 }, updatedAt: new Date() },
      });
      await audit(tx, c, 'analytics.dashboard.shared', 'analytics_dashboard', id, { people: userIds, roles: roleIds, home: homeRoleIds });
      return { id, version: d.version + 1 };
    });
  }

  /** The share dialog: roles and people (by name or email) who could receive it; the save checks again. */
  async shareOptions(ctx: TenantContext, user: ScopeUser, id: string, q: string) {
    await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, mine } = await this.opened(tx, c, user, id);
      this.owned(mine, 'share');
      const keys = this.keysFor(await this.metrics(tx, c.organizationId), d.widgets as unknown as Widget[]);
      const profiles = await tx.permissionProfile.findMany({ where: { organizationId: c.organizationId, archivedAt: null }, select: { id: true, name: true, permissionsJson: true }, orderBy: { name: 'asc' }, take: 200 });
      const roles = profiles.filter((r) => { const held = new Set(JSON.parse(r.permissionsJson) as string[]); return keys.every((k) => held.has(k)); }).map((r) => ({ id: r.id, name: r.name }));
      const term = q.trim();
      const found = term.length < 2 ? [] : await tx.user.findMany({
        where: { organizationId: c.organizationId, status: 'active', id: { not: c.userId! }, OR: [{ name: { contains: term, mode: 'insensitive' } }, { email: { contains: term, mode: 'insensitive' } }] },
        select: { id: true, name: true, email: true, role: true, permissionProfileId: true },
        take: 10,
      });
      const people = [];
      for (const p of found) {
        const pv = await buildViewer(this.prisma, this.tenantPrisma, { userId: p.id, role: p.role, organizationId: c.organizationId, permissionProfileId: p.permissionProfileId }, keys);
        if (keys.every((k) => has(pv, k))) people.push({ id: p.id, name: p.name ?? p.email });
      }
      return { roles, people };
    });
  }

  async remove(ctx: TenantContext, user: ScopeUser, id: string) {
    await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, mine } = await this.opened(tx, c, user, id);
      this.owned(mine, 'remove');
      await tx.analyticsDashboard.deleteMany({ where: { organizationId: c.organizationId, id } });
      await audit(tx, c, 'analytics.dashboard.removed', 'analytics_dashboard', id, { name: d.name });
      return { id };
    });
  }
}
