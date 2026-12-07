import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { has, type ScopeUser, type Viewer } from '../access/scope';
import { companyKeyHolders } from '../access/key-holders';
import { NotificationsService } from '../notifications/notifications.service';
import { CALC_LIMITS, CALC_UNITS, FormulaError, calcKeyOf, calcMetric, inheritedSensitivity, parseFormula, sourceOfInputs, type CalcVersion } from './calc-metrics';
import { STANDARD_METRICS, metricOf, type MetricDef, type Unit } from './metric-rules';
import { MetricsService } from './metrics.service';

// Report builder part 4 (ANL-07; report-builder-design.md §2.2): the metric catalogue and calculated metrics. Anyone who
// holds a metric key reads the catalogue (only the metrics whose every key they hold). Holders of
// analytics.metrics.manage add calculated metrics from the standard ones; each publish freezes a version, and a saved
// report pins the version it used, so a number never changes silently. A Confidential metric (or a change to one) is
// published only when a second holder approves (maker-checker, audited). Nothing works while acting for someone or in a
// support session (the viewer refuses), and the tables are excluded from support sessions.

export const MANAGE_KEY = 'analytics.metrics.manage';
type Sens = 'Internal' | 'Confidential';
interface Draft {
  formula: string;
  unit: Unit;
  description: string;
  sensitivity: Sens;
}
type Calc = MetricDef & { keys: string[]; calculated: true };

/** The keys a metric needs: a calculated metric's inputs', or the standard metric's own. */
export const keysOf = (m: MetricDef): string[] => (m as Partial<Calc>).keys ?? [m.scopeKey];

/**
 * The company's calculated metrics as MetricDefs: the current published version of each (`pins` absent), or exactly the
 * versions a saved report pinned (published or retired since: the report keeps its numbers).
 */
export async function calcDefs(tx: Tx, org: string, pins?: Record<string, number>): Promise<Calc[]> {
  const keys = pins ? Object.keys(pins).filter((k) => k.startsWith('custom.')) : null;
  if (keys && !keys.length) return [];
  const defs = await tx.metricDefinition.findMany({ where: { organizationId: org, ...(keys ? { key: { in: keys } } : { status: 'published' }) } });
  const want = defs.map((d) => ({ metricId: d.id, version: keys ? (pins![d.key] ?? 0) : d.currentVersion })).filter((w) => w.version > 0);
  if (!want.length) return [];
  const vers = await tx.metricVersion.findMany({ where: { organizationId: org, OR: want } });
  const owners = await names(tx, org, defs.map((d) => d.ownerUserId));
  return defs.flatMap((d) => {
    const ver = vers.find((x) => x.metricId === d.id);
    return ver ? [calcMetric(versionOf(d, ver, owners))] : [];
  });
}

const versionOf = (d: { key: string; name: string; ownerUserId: string }, ver: { formula: string; unit: string; description: string; sensitivity: string; version: number }, owners: Map<string, string>): CalcVersion => ({
  key: d.key,
  name: d.name,
  description: ver.description,
  formula: ver.formula,
  unit: ver.unit as Unit,
  version: ver.version,
  sensitivity: ver.sensitivity as Sens,
  owner: owners.get(d.ownerUserId) ?? 'Someone who left',
});

async function names(tx: Tx, org: string, ids: (string | null)[]): Promise<Map<string, string>> {
  const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!want.length) return new Map();
  const users = await tx.user.findMany({ where: { organizationId: org, id: { in: want } }, select: { id: true, name: true, email: true } });
  return new Map(users.map((u) => [u.id, u.name?.trim() || u.email]));
}

export interface DraftInput {
  name: string;
  formula: string;
  unit: string;
  description?: string;
  sensitivity?: Sens;
  ownerUserId?: string;
}

@Injectable()
export class CalcMetricsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly metrics: MetricsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** The draft checked: the formula through the one parser, one area, a known unit, sensitivity raised never lowered. */
  private check(v: Viewer, body: DraftInput): Draft & { inputs: string[] } {
    try {
      const { inputs } = parseFormula(body.formula);
      sourceOfInputs(inputs);
      // You can only build from metrics you can open yourself.
      const locked = inputs.find((k) => !has(v, metricOf(k)!.scopeKey));
      if (locked) throw new FormulaError(`${metricOf(locked)!.name} needs a key you do not hold.`);
      if (!CALC_UNITS.includes(body.unit as Unit)) throw new FormulaError('Choose a unit from the list.');
      const inherited = inheritedSensitivity(inputs);
      const sensitivity = body.sensitivity ?? inherited;
      if (inherited === 'Confidential' && sensitivity !== 'Confidential') throw new FormulaError('A metric built from a Confidential metric stays Confidential.');
      return { formula: body.formula.trim(), unit: body.unit as Unit, description: (body.description ?? '').trim(), sensitivity, inputs };
    } catch (e) {
      throw e instanceof FormulaError ? new BadRequestException(e.message) : e;
    }
  }

  private manager(v: Viewer) {
    if (!has(v, MANAGE_KEY)) throw new ForbiddenException('Calculated metrics need the metric manager key.');
  }

  private async owner(tx: Tx, c: CompanyContext, id: string | undefined) {
    const owner = id ?? c.userId!;
    if (!(await companyKeyHolders(tx, c.organizationId, MANAGE_KEY, todayIst())).includes(owner)) throw new BadRequestException('The owner must be someone who manages metrics for the whole company.');
    return owner;
  }

  private async load(tx: Tx, org: string, id: string, version?: number) {
    const d = await tx.metricDefinition.findFirst({ where: { organizationId: org, id, status: { not: 'retired' } } });
    if (!d) throw new NotFoundException('No such metric.');
    if (version !== undefined && d.version !== version) throw new ConflictException('Someone changed this metric. Reload and try again.');
    return d;
  }

  /** ANL-07: every metric this person may open, with its definition, versions and where it is used. */
  async catalogue(ctx: TenantContext, user: ScopeUser) {
    const v = await this.metrics.viewerFor(user);
    const manage = has(v, MANAGE_KEY);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const defs = await tx.metricDefinition.findMany({ where: { organizationId: org, status: { not: 'retired' } }, orderBy: { name: 'asc' } });
      const vers = defs.length ? await tx.metricVersion.findMany({ where: { organizationId: org, metricId: { in: defs.map((d) => d.id) } }, orderBy: { version: 'desc' } }) : [];
      const who = await names(tx, org, [...defs.flatMap((d) => [d.ownerUserId, d.pendingBy]), ...vers.flatMap((x) => [x.madeBy, x.approvedBy])]);
      const used = await this.usedIn(tx, org);
      const opens = (keys: string[]) => keys.every((k) => has(v, k));
      const standard = STANDARD_METRICS.filter((m) => has(v, m.scopeKey)).map(({ value: _v, ...m }) => ({
        ...m,
        calculated: false,
        status: 'published' as const,
        usedIn: used.get(m.key) ?? 0,
        history: [{ version: m.version, note: 'First definition', by: 'YukthiX', approvedBy: null, at: null }],
      }));
      const calculated = defs.flatMap((d) => {
        const mine = vers.filter((x) => x.metricId === d.id);
        const cur = mine.find((x) => x.version === d.currentVersion);
        const draft = d.draft as unknown as Draft | null;
        const shown = cur ?? (draft ? { ...draft, version: 0 } : null);
        if (!shown) return [];
        const inputs = parseFormula(shown.formula).inputs;
        // Only metrics whose every input this person opens; drafts only for the people who manage metrics.
        if (!opens(inputs.map((k) => metricOf(k)!.scopeKey)) || (!cur && !manage)) return [];
        return [
          {
            id: d.id,
            key: d.key,
            name: d.name,
            domain: 'Calculated',
            definition: shown.description,
            formula: shown.formula,
            unit: shown.unit,
            version: d.currentVersion,
            sensitivity: shown.sensitivity,
            owner: who.get(d.ownerUserId) ?? 'Someone who left',
            ownerUserId: d.ownerUserId,
            calculated: true,
            status: d.status,
            rowVersion: d.version,
            usedIn: used.get(d.key) ?? 0,
            // The unpublished change and who waits for a second person (maker-checker), for managers only.
            draft: manage ? draft : null,
            pendingBy: manage && d.pendingBy ? { id: d.pendingBy, name: who.get(d.pendingBy) ?? 'Someone' } : null,
            history: mine.map((x) => ({ version: x.version, note: x.note || 'No note', by: who.get(x.madeBy) ?? 'Someone who left', approvedBy: x.approvedBy ? (who.get(x.approvedBy) ?? 'Someone who left') : null, at: x.publishedAt })),
          },
        ];
      });
      const owners = manage ? await companyKeyHolders(tx, org, MANAGE_KEY, todayIst()) : [];
      const ownerNames = await names(tx, org, owners);
      return {
        can: { manage },
        limits: CALC_LIMITS,
        units: CALC_UNITS,
        owners: owners.map((id) => ({ id, name: ownerNames.get(id) ?? id })).sort((a, b) => a.name.localeCompare(b.name)),
        // The inputs a formula may use: the standard metrics this person opens.
        inputs: standard.map((m) => ({ key: m.key, name: m.name, domain: m.domain, sensitivity: m.sensitivity })),
        metrics: [...standard, ...calculated],
      };
    });
  }

  /** How many saved reports use each metric (their current versions). */
  private async usedIn(tx: Tx, org: string): Promise<Map<string, number>> {
    const rows = await tx.$queryRaw<{ k: string; n: bigint }[]>(Prisma.sql`
      SELECT m.k, count(*) AS n FROM report_definitions d
      JOIN report_versions v ON v.organization_id = d.organization_id AND v.report_id = d.id AND v.version = d.current_version
      CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(v.plan->'measures', '[]'::jsonb)) AS m(k)
      WHERE d.organization_id = ${org}::uuid AND d.status = 'active'
      GROUP BY m.k`);
    return new Map(rows.map((r) => [r.k, Number(r.n)]));
  }

  /** The figure an unsaved formula gives for last month, in the person's own scope and suppressed like any figure. */
  async preview(ctx: TenantContext, user: ScopeUser, body: { formula: string; unit: string }) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    const d = this.check(v, { name: 'Preview', formula: body.formula, unit: body.unit });
    const month = (() => {
      const [y, m] = todayIst().split('-').map(Number) as [number, number];
      return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    })();
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const m = calcMetric({ key: 'custom.preview', name: 'Preview', description: '', formula: d.formula, unit: d.unit, version: 0, sensitivity: d.sensitivity, owner: '' });
      return { ...(await this.metrics.previewOf(tx, c, v, m, month)), sensitivity: d.sensitivity, inherited: inheritedSensitivity(d.inputs), inputs: d.inputs };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, body: DraftInput) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    const draft = this.check(v, body);
    let key: string;
    try {
      key = calcKeyOf(body.name);
    } catch (e) {
      throw e instanceof FormulaError ? new BadRequestException(e.message) : e;
    }
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if ((await tx.metricDefinition.count({ where: { organizationId: org } })) >= CALC_LIMITS.perCompany) throw new BadRequestException(`A company has at most ${CALC_LIMITS.perCompany} calculated metrics.`);
      if (await tx.metricDefinition.findFirst({ where: { organizationId: org, key } })) throw new ConflictException('A metric with that name exists. Choose another name.');
      const ownerUserId = await this.owner(tx, c, body.ownerUserId);
      const { inputs: _i, ...stored } = draft;
      const d = await tx.metricDefinition.create({ data: { organizationId: org, key, name: body.name.trim(), ownerUserId, draft: stored as unknown as Prisma.InputJsonValue, draftBy: c.userId } });
      await audit(tx, c, 'analytics.metric.created', 'metric', d.id, { key, formula: draft.formula, sensitivity: draft.sensitivity, owner: ownerUserId });
      return { id: d.id, key, rowVersion: d.version };
    });
  }

  /** A new draft of the definition (the published version keeps running until the draft is published). */
  async update(ctx: TenantContext, user: ScopeUser, id: string, body: DraftInput & { version: number }) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    const draft = this.check(v, body);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const d = await this.load(tx, c.organizationId, id, body.version);
      // The name is the key's source only before the first publish (a published key never changes).
      if (d.currentVersion > 0 && body.name.trim() !== d.name) throw new BadRequestException('A published metric keeps its name. Retire it and add a new one to rename it.');
      const ownerUserId = await this.owner(tx, c, body.ownerUserId ?? d.ownerUserId);
      const { inputs: _i, ...stored } = draft;
      // A change while waiting for a second person withdraws the request: the checker must see what is published.
      const n = await tx.metricDefinition.updateMany({ where: { organizationId: c.organizationId, id, version: body.version }, data: { name: body.name.trim(), ownerUserId, draft: stored as unknown as Prisma.InputJsonValue, draftBy: c.userId, pendingBy: null, version: { increment: 1 }, updatedAt: new Date() } });
      if (n.count !== 1) throw new ConflictException('Someone changed this metric. Reload and try again.');
      await audit(tx, c, 'analytics.metric.changed', 'metric', id, { key: d.key, formula: draft.formula, sensitivity: draft.sensitivity, owner: ownerUserId, withdrewApproval: Boolean(d.pendingBy) });
      return { id, rowVersion: body.version + 1 };
    });
  }

  /** Publish the draft: at once, or (Confidential, or a change to a Confidential metric) after a second person approves. */
  async publish(ctx: TenantContext, user: ScopeUser, id: string, body: { version: number; note?: string }) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const d = await this.load(tx, c.organizationId, id, body.version);
      const draft = d.draft as unknown as Draft | null;
      if (!draft) throw new BadRequestException('There is no change to publish.');
      if (d.pendingBy) throw new BadRequestException('This change already waits for a second person.');
      const draftChecked = this.check(v, { name: d.name, ...draft });
      const cur = d.currentVersion ? await tx.metricVersion.findFirst({ where: { organizationId: c.organizationId, metricId: id, version: d.currentVersion } }) : null;
      const note = (body.note ?? '').trim().slice(0, 200);
      if (draft.sensitivity === 'Confidential' || cur?.sensitivity === 'Confidential') {
        await tx.metricDefinition.update({ where: { id }, data: { pendingBy: c.userId, draft: { ...draft, note } as unknown as Prisma.InputJsonValue, version: { increment: 1 }, updatedAt: new Date() } });
        await audit(tx, c, 'analytics.metric.publish_requested', 'metric', id, { key: d.key, formula: draft.formula, sensitivity: draft.sensitivity });
        const checkers = (await companyKeyHolders(tx, c.organizationId, MANAGE_KEY, todayIst())).filter((u) => u !== c.userId);
        await this.notifications.notifySystem({ organizationId: c.organizationId, isSuperAdmin: false }, checkers, 'analytics.metric.approval', { entityType: 'metric', entityId: id, contextText: `The Confidential metric "${d.name}" waits for a second person to publish it.`, linkPath: '/yx/analytics/metrics' }, null);
        return { id, status: 'waiting' as const, rowVersion: d.version + 1 };
      }
      await this.freeze(tx, c, d, draftChecked, note, c.userId!, null);
      return { id, status: 'published' as const, rowVersion: d.version + 1 };
    });
  }

  /** The second person: never the maker. */
  async approve(ctx: TenantContext, user: ScopeUser, id: string, body: { version: number }) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const d = await this.load(tx, c.organizationId, id, body.version);
      if (!d.pendingBy) throw new BadRequestException('Nothing waits for approval on this metric.');
      if (d.pendingBy === c.userId) throw new ForbiddenException('A second person must approve your change.');
      const draft = d.draft as unknown as Draft & { note?: string };
      await this.freeze(tx, c, d, this.check(v, { name: d.name, ...draft }), draft.note ?? '', d.pendingBy, c.userId!);
      await this.notifications.notifySystem({ organizationId: c.organizationId, isSuperAdmin: false }, [d.pendingBy], 'analytics.metric.decided', { entityType: 'metric', entityId: id, contextText: `Your change to "${d.name}" was approved and published.`, linkPath: '/yx/analytics/metrics' }, c.userId);
      return { id, status: 'published' as const, rowVersion: d.version + 1 };
    });
  }

  /** Turn the request down (or, by the maker, withdraw it); the draft stays for a fix. */
  async reject(ctx: TenantContext, user: ScopeUser, id: string, body: { version: number; reason: string }) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const d = await this.load(tx, c.organizationId, id, body.version);
      if (!d.pendingBy) throw new BadRequestException('Nothing waits for approval on this metric.');
      await tx.metricDefinition.update({ where: { id }, data: { pendingBy: null, version: { increment: 1 }, updatedAt: new Date() } });
      const withdrawn = d.pendingBy === c.userId;
      await audit(tx, c, withdrawn ? 'analytics.metric.withdrawn' : 'analytics.metric.rejected', 'metric', id, { key: d.key, reason: body.reason.trim().slice(0, 500) });
      if (!withdrawn) await this.notifications.notifySystem({ organizationId: c.organizationId, isSuperAdmin: false }, [d.pendingBy], 'analytics.metric.decided', { entityType: 'metric', entityId: id, contextText: `Your change to "${d.name}" was not approved: ${body.reason.trim()}`.slice(0, 500), linkPath: '/yx/analytics/metrics' }, c.userId);
      return { id, status: withdrawn ? ('withdrawn' as const) : ('rejected' as const), rowVersion: d.version + 1 };
    });
  }

  /** Retire a published metric (saved reports keep their pinned version); a never-published draft is removed. */
  async retire(ctx: TenantContext, user: ScopeUser, id: string, body: { version: number }) {
    const v = await this.metrics.viewerFor(user);
    this.manager(v);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const d = await this.load(tx, c.organizationId, id, body.version);
      if (d.currentVersion === 0) {
        await tx.metricDefinition.delete({ where: { id } });
        await audit(tx, c, 'analytics.metric.removed', 'metric', id, { key: d.key });
        return { id, status: 'removed' as const };
      }
      await tx.metricDefinition.update({ where: { id }, data: { status: 'retired', draft: Prisma.DbNull, pendingBy: null, version: { increment: 1 }, updatedAt: new Date() } });
      await audit(tx, c, 'analytics.metric.retired', 'metric', id, { key: d.key, version: d.currentVersion });
      return { id, status: 'retired' as const };
    });
  }

  private async freeze(tx: Tx, c: CompanyContext, d: { id: string; key: string; currentVersion: number }, draft: Draft & { inputs: string[] }, note: string, madeBy: string, approvedBy: string | null) {
    const version = d.currentVersion + 1;
    await tx.metricVersion.create({
      data: {
        organizationId: c.organizationId,
        metricId: d.id,
        version,
        formula: draft.formula,
        unit: draft.unit,
        description: draft.description,
        sensitivity: draft.sensitivity,
        // The standard versions it was built on.
        inputs: Object.fromEntries(draft.inputs.map((k) => [k, metricOf(k)!.version])),
        note: note.slice(0, 200),
        madeBy,
        approvedBy,
      },
    });
    await tx.metricDefinition.update({ where: { id: d.id }, data: { status: 'published', currentVersion: version, draft: Prisma.DbNull, draftBy: null, pendingBy: null, version: { increment: 1 }, updatedAt: new Date() } });
    await audit(tx, c, 'analytics.metric.published', 'metric', d.id, { key: d.key, version, formula: draft.formula, sensitivity: draft.sensitivity, madeBy, approvedBy });
  }
}
