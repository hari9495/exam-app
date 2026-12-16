import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { audit, inCompany, type CompanyContext, type Tx } from '../org-structure/org-structure.service';
import { buildViewer, has, type ScopeUser, type Viewer } from '../access/scope';
import { NotificationsService } from '../notifications/notifications.service';
import { settingFor } from '../people/probation';
import { calcDefs, keysOf } from './calc-metrics.store';
import { METRIC_KEYS, STANDARD_METRICS, metricOf, type MetricDef } from './metric-rules';
import { MetricsService } from './metrics.service';
import { ALERT_LIMITS, alertMonths, fires, nextCheckAt, type AlertDay, type AlertOperator, type AlertPeriod } from './alert-rules';

// Answers 3316 (1) and 3317 (4): metric alerts. HR (analytics.metrics.manage) sets a rule on a governed metric; people
// who hold the metric's keys subscribe themselves (HR may add people who hold them). Each check runs the metric for each
// subscriber with their own access, through the metric layer: a figure they cannot see, or one under the minimum group,
// never alerts. Off by default (analytics.alerts).
const ZERO = '00000000-0000-0000-0000-000000000000';
const MANAGE = 'analytics.metrics.manage';
const DAY_WORD: Record<AlertDay, string> = { daily: 'every day', mon: 'on Mondays', tue: 'on Tuesdays', wed: 'on Wednesdays', thu: 'on Thursdays', fri: 'on Fridays', sat: 'on Saturdays', sun: 'on Sundays' };
const PERIOD_WORD: Record<AlertPeriod, string> = { last_1: 'last month', last_3: 'the last three months' };

export interface AlertInput {
  name: string;
  metric: string;
  period: AlertPeriod;
  operator: AlertOperator;
  threshold: number;
  checkDay: AlertDay;
  checkHour: number;
  onlyIfChanged: boolean;
  /** HR may put people on the rule; each must hold the metric's keys. */
  userIds?: string[];
}

@Injectable()
export class MetricAlertsService {
  private readonly logger = new Logger(MetricAlertsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly metrics: MetricsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async viewer(user: ScopeUser, extra: string[] = []): Promise<Viewer> {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [...METRIC_KEYS, MANAGE, ...extra]);
    if (v.actingForOther) throw new ForbiddenException('Alerts are set only in your own session.');
    return v;
  }

  private async on(tx: Tx, c: CompanyContext) {
    return (await settingFor(tx, c, 'analytics.alerts', { legalEntityId: ZERO })) === 'on';
  }

  private async defs(tx: Tx, org: string): Promise<MetricDef[]> {
    return [...STANDARD_METRICS, ...(await calcDefs(tx, org))];
  }

  private async metricFor(tx: Tx, org: string, key: string): Promise<MetricDef> {
    const m = metricOf(key) ?? (await calcDefs(tx, org)).find((x) => x.key === key);
    if (!m) throw new BadRequestException('Choose a metric from the list.');
    return m;
  }

  private async holds(org: string, userId: string, m: MetricDef): Promise<boolean> {
    const u = await this.userAs(org, userId);
    if (!u) return false;
    const v = await buildViewer(this.prisma, this.tenantPrisma, u, keysOf(m));
    return keysOf(m).every((k) => has(v, k));
  }

  private async userAs(org: string, userId: string): Promise<ScopeUser | null> {
    const u = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.user.findFirst({ where: { organizationId: org, id: userId, status: 'active' }, select: { id: true, role: true, permissionProfileId: true } }));
    return u ? { userId: u.id, role: u.role, organizationId: org, permissionProfileId: u.permissionProfileId } : null;
  }

  private check(dto: AlertInput) {
    if (!Number.isFinite(dto.threshold)) throw new BadRequestException('The level is a number.');
  }

  /** The rules this person may see: all of them for HR; for others, the rules on metrics they hold. */
  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const manage = has(v, MANAGE);
      const defs = await this.defs(tx, c.organizationId);
      const rows = await tx.metricAlert.findMany({ where: { organizationId: c.organizationId }, include: { subscriptions: { select: { userId: true, lastAlertedAt: true } } }, orderBy: { createdAt: 'asc' } });
      const mine = (r: (typeof rows)[number]) => r.subscriptions.find((s) => s.userId === c.userId);
      const visible = rows.filter((r) => {
        const m = defs.find((d) => d.key === r.metricKey);
        return manage || (m && keysOf(m).every((k) => has(v, k)));
      });
      // HR picks followers from the company's active people (each is checked against the metric's keys on save).
      const people = manage ? await tx.user.findMany({ where: { organizationId: c.organizationId, status: 'active' }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' }, take: 300 }) : [];
      return {
        enabled: await this.on(tx, c),
        canManage: manage,
        people: people.map((p) => ({ id: p.id, name: p.name ?? p.email })),
        metrics: defs.filter((m) => keysOf(m).every((k) => has(v, k))).map((m) => ({ key: m.key, name: m.name, unit: m.unit })),
        rules: visible.map((r) => ({
          id: r.id,
          name: r.name,
          metric: r.metricKey,
          metricName: defs.find((d) => d.key === r.metricKey)?.name ?? 'Removed metric',
          period: r.period,
          operator: r.operator,
          threshold: r.threshold,
          checkDay: r.checkDay,
          checkHour: r.checkHour,
          onlyIfChanged: r.onlyIfChanged,
          active: r.active,
          nextCheckAt: r.nextCheckAt.toISOString(),
          when: `${PERIOD_WORD[r.period as AlertPeriod]}, checked ${DAY_WORD[r.checkDay as AlertDay]} at ${String(r.checkHour).padStart(2, '0')}:00`,
          subscribed: !!mine(r),
          lastAlertedAt: mine(r)?.lastAlertedAt?.toISOString() ?? null,
          // Who is on a rule is for HR only.
          ...(manage ? { subscribers: r.subscriptions.length } : {}),
        })),
      };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: AlertInput) {
    const v = await this.viewer(user);
    if (!has(v, MANAGE)) throw new ForbiddenException('Setting alerts needs the metrics manage key.');
    this.check(dto);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await this.on(tx, c))) throw new BadRequestException('Metric alerts are turned off. Turn them on in Settings › Transparency and analytics.');
      const m = await this.metricFor(tx, c.organizationId, dto.metric);
      if (!keysOf(m).every((k) => has(v, k))) throw new ForbiddenException(`${m.name} needs a key you do not hold.`);
      if ((await tx.metricAlert.count({ where: { organizationId: c.organizationId } })) >= ALERT_LIMITS.rules) throw new BadRequestException(`A company keeps at most ${ALERT_LIMITS.rules} alerts. End one first.`);
      const people = [...new Set(dto.userIds ?? [])];
      for (const id of people) if (!(await this.holds(c.organizationId, id, m))) throw new BadRequestException(`Someone you chose cannot see ${m.name}, so they cannot get this alert.`);
      const r = await tx.metricAlert.create({
        data: { organizationId: c.organizationId, name: dto.name.trim(), metricKey: m.key, period: dto.period, operator: dto.operator, threshold: dto.threshold, checkDay: dto.checkDay, checkHour: dto.checkHour, onlyIfChanged: dto.onlyIfChanged, nextCheckAt: nextCheckAt(dto.checkDay, dto.checkHour, new Date()), createdBy: c.userId! },
      });
      if (people.length) await tx.metricAlertSubscription.createMany({ data: people.map((userId) => ({ organizationId: c.organizationId, alertId: r.id, userId })) });
      await audit(tx, c, 'analytics.alert.created', 'metric_alert', r.id, { metric: m.key, operator: dto.operator, threshold: dto.threshold, people: people.length });
      return { id: r.id };
    });
  }

  async update(ctx: TenantContext, user: ScopeUser, id: string, dto: AlertInput & { active: boolean }) {
    const v = await this.viewer(user);
    if (!has(v, MANAGE)) throw new ForbiddenException('Changing alerts needs the metrics manage key.');
    this.check(dto);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await tx.metricAlert.findFirst({ where: { id, organizationId: c.organizationId } });
      if (!r) throw new NotFoundException('No such alert.');
      const m = await this.metricFor(tx, c.organizationId, dto.metric);
      if (!keysOf(m).every((k) => has(v, k))) throw new ForbiddenException(`${m.name} needs a key you do not hold.`);
      await tx.metricAlert.update({
        where: { id },
        data: { name: dto.name.trim(), metricKey: m.key, period: dto.period, operator: dto.operator, threshold: dto.threshold, checkDay: dto.checkDay, checkHour: dto.checkHour, onlyIfChanged: dto.onlyIfChanged, active: dto.active, nextCheckAt: nextCheckAt(dto.checkDay, dto.checkHour, new Date()), updatedAt: new Date() },
      });
      // A changed rule starts afresh: "only if it changed" compares with figures of the new rule.
      if (m.key !== r.metricKey || dto.period !== r.period) await tx.metricAlertSubscription.updateMany({ where: { alertId: id }, data: { lastValue: null } });
      await audit(tx, c, 'analytics.alert.changed', 'metric_alert', id, { metric: m.key, operator: dto.operator, threshold: dto.threshold, active: dto.active });
      return { id };
    });
  }

  async remove(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    if (!has(v, MANAGE)) throw new ForbiddenException('Ending alerts needs the metrics manage key.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await tx.metricAlert.deleteMany({ where: { id, organizationId: c.organizationId } });
      if (!r.count) throw new NotFoundException('No such alert.');
      await audit(tx, c, 'analytics.alert.ended', 'metric_alert', id, {});
      return { ended: true };
    });
  }

  /** Per-user: a person puts themselves on a rule, only for a metric they hold. */
  async subscribe(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await this.on(tx, c))) throw new BadRequestException('Metric alerts are turned off.');
      const r = await tx.metricAlert.findFirst({ where: { id, organizationId: c.organizationId }, include: { _count: { select: { subscriptions: true } } } });
      if (!r) throw new NotFoundException('No such alert.');
      const m = await this.metricFor(tx, c.organizationId, r.metricKey);
      if (!keysOf(m).every((k) => has(v, k))) throw new ForbiddenException(`You cannot see ${m.name}, so you cannot get this alert.`);
      if (r._count.subscriptions >= ALERT_LIMITS.subscribers) throw new BadRequestException(`An alert has at most ${ALERT_LIMITS.subscribers} people.`);
      await tx.metricAlertSubscription.upsert({ where: { alertId_userId: { alertId: id, userId: c.userId! } }, create: { organizationId: c.organizationId, alertId: id, userId: c.userId! }, update: {} });
      await audit(tx, c, 'analytics.alert.subscribed', 'metric_alert', id, {});
      return { subscribed: true };
    });
  }

  async unsubscribe(ctx: TenantContext, user: ScopeUser, id: string) {
    await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await tx.metricAlertSubscription.deleteMany({ where: { alertId: id, organizationId: c.organizationId, userId: c.userId! } });
      await audit(tx, c, 'analytics.alert.unsubscribed', 'metric_alert', id, {});
      return { subscribed: false };
    });
  }

  /** Job: due rules (only in companies with alerts on); each subscriber is checked with their own access. */
  async checkDue(now = new Date()): Promise<number> {
    const due = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.metricAlert.findMany({ where: { active: true, nextCheckAt: { lte: now } }, take: 100 }));
    let sent = 0;
    for (const r of due) {
      const base = { organizationId: r.organizationId, isSuperAdmin: false };
      // Claim the check first, so two API instances never check the same one twice.
      const claimed = await this.tenantPrisma.forTenant(base, (tx) => tx.metricAlert.updateMany({ where: { id: r.id, active: true, nextCheckAt: r.nextCheckAt }, data: { nextCheckAt: nextCheckAt(r.checkDay as AlertDay, r.checkHour, now) } }));
      if (!claimed.count) continue;
      if (!(await inCompany(this.tenantPrisma, base, (tx, c) => this.on(tx, c)))) continue;
      const subs = await this.tenantPrisma.forTenant(base, (tx) => tx.metricAlertSubscription.findMany({ where: { alertId: r.id } }));
      const { from, to } = alertMonths(r.period as AlertPeriod, now);
      for (const s of subs) {
        try {
          const u = await this.userAs(r.organizationId, s.userId);
          const value = u ? await this.metrics.alertFigure({ ...base, userId: u.userId, role: u.role }, u, r.metricKey, from, to) : null;
          const hit = fires({ operator: r.operator as AlertOperator, threshold: r.threshold, onlyIfChanged: r.onlyIfChanged }, value, s.lastValue);
          await this.tenantPrisma.forTenant(base, (tx) => tx.metricAlertSubscription.update({ where: { id: s.id }, data: { lastCheckedAt: now, ...(value != null ? { lastValue: value } : {}), ...(hit ? { lastAlertedAt: now } : {}) } }));
          if (!hit) continue;
          const word = r.operator === 'above' ? 'above' : 'below';
          await this.notifications.notifySystem(base, [s.userId], 'analytics.metric.alert', { entityType: 'metric_alert', entityId: r.id, contextText: `${r.name}: ${value} for ${PERIOD_WORD[r.period as AlertPeriod]}, ${word} your level of ${r.threshold}.`.slice(0, 500), linkPath: `/yx/analytics/explorer?metric=${encodeURIComponent(r.metricKey)}` }, null);
          sent++;
        } catch (e) {
          this.logger.warn(`metric alert ${r.id} for ${s.userId}: ${(e as Error).message}`);
        }
      }
    }
    return sent;
  }
}
