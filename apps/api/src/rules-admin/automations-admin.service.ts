import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { Tx, inCompany } from '../org-structure/org-structure.service';
import { AutomationService, type RecordTypeHandler, type Trigger } from '../rules-engine/automation.service';
import type { FieldDef, TraceRow } from '../rules-engine/conditions';
import { explain } from './why';

// Platform tools group 3 part 1 (PLT-35): the company-wide Automations list and record over the shared P19 engine,
// for System admins (org.settings.manage). Each module keeps its own rule editor (Desk set-up › Rules); here an
// admin sees every module's automations in one place, their run log and failures, runs a dry run (changes nothing)
// and pauses or resumes one. A run on a record the module keeps private shows that it ran, never the record.
const DAY = 86_400_000;
const MODULE_LABEL: Record<string, string> = { desk: 'Service Desk', M14: 'Service Desk' };

export type AutomationStatus = 'Active' | 'Paused' | 'Draft' | 'Failing';

@Injectable()
export class AutomationsAdminService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: AutomationService,
  ) {}

  private handlerOf(recordType: string): RecordTypeHandler | null {
    try {
      return this.engine.handler(recordType);
    } catch {
      return null;
    }
  }

  private static status(status: string, failures7: number): AutomationStatus {
    if (status === 'active') return failures7 > 0 ? 'Failing' : 'Active';
    return status === 'paused' ? 'Paused' : 'Draft';
  }

  private async triggerLabel(tx: Tx, org: string, h: RecordTypeHandler | null, ruleId: string, version: number) {
    const v = await tx.ruleVersion.findFirst({ where: { organizationId: org, ruleId, version }, select: { trigger: true } });
    const t = (v?.trigger ?? {}) as unknown as Trigger;
    const def = h?.triggers.find((x) => x.key === t.type);
    const label = def?.label ?? t.type ?? 'Unknown trigger';
    return def?.time && t.hours ? `${label} (${t.hours} h)` : label;
  }

  /** Every module's automations (not retired), with 30 days of runs and failures, the owner and the last run. */
  list(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const rules = await tx.rule.findMany({ where: { organizationId: org, kind: 'automation', status: { not: 'retired' } }, orderBy: [{ ownerModule: 'asc' }, { name: 'asc' }], take: 500 });
      const ids = rules.map((r) => r.id);
      const since30 = new Date(Date.now() - 30 * DAY);
      const counts = ids.length ? await tx.automationRun.groupBy({ by: ['ruleId', 'outcome'], where: { organizationId: org, ruleId: { in: ids }, at: { gte: since30 } }, _count: { _all: true }, _max: { at: true } }) : [];
      const recentFail = ids.length ? await tx.automationRun.groupBy({ by: ['ruleId'], where: { organizationId: org, ruleId: { in: ids }, outcome: { in: ['failed', 'loop_stopped', 'limit_stopped'] }, at: { gte: new Date(Date.now() - 7 * DAY) } }, _count: { _all: true } }) : [];
      const owners = new Map((await tx.user.findMany({ where: { organizationId: org, id: { in: rules.map((r) => r.createdBy).filter((x): x is string => Boolean(x)) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
      const today = new Date(new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10) + 'T00:00:00+05:30');
      const runsToday = ids.length ? await tx.automationRun.count({ where: { organizationId: org, ruleId: { in: ids }, outcome: 'matched', at: { gte: today } } }) : 0;
      const items = [];
      for (const r of rules) {
        const mine = counts.filter((x) => x.ruleId === r.id);
        const failures = mine.filter((x) => ['failed', 'loop_stopped', 'limit_stopped'].includes(x.outcome)).reduce((a, x) => a + x._count._all, 0);
        const last = mine.map((x) => x._max.at).filter((x): x is Date => Boolean(x)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
        items.push({
          id: r.id,
          name: r.name,
          module: MODULE_LABEL[r.ownerModule] ?? r.ownerModule,
          trigger: await this.triggerLabel(tx, org, this.handlerOf(r.recordType), r.id, r.currentVersion),
          status: AutomationsAdminService.status(r.status, recentFail.find((x) => x.ruleId === r.id)?._count._all ?? 0),
          runs30: mine.filter((x) => x.outcome === 'matched').reduce((a, x) => a + x._count._all, 0),
          failures,
          owner: (r.createdBy && owners.get(r.createdBy)) || '',
          lastRun: last,
          version: r.version,
        });
      }
      return { items, runsToday };
    });
  }

  private async rule(tx: Tx, org: string, id: string) {
    const r = await tx.rule.findFirst({ where: { organizationId: org, id, kind: 'automation' } });
    if (!r) throw new NotFoundException('No such automation.');
    return r;
  }

  /** One automation: its trigger, condition and actions (read only here), the fields it may read and its run log. */
  detail(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const r = await this.rule(tx, org, id);
      const h = this.handlerOf(r.recordType);
      const view = (await this.engine.view(tx, org, id))!;
      const fields: FieldDef[] = h ? await h.fields(tx, org, r.scopeId) : [];
      if (h) await h.system(tx);
      const runs = await this.engine.runs(tx, org, id);
      const labels = new Map<string, string | null>();
      for (const recordId of [...new Set(runs.map((x) => x.recordId))].slice(0, 100)) {
        const l = h ? await h.load(tx, org, recordId) : null;
        labels.set(recordId, l && !l.hide ? l.label : null);
      }
      const owner = r.createdBy ? (await tx.user.findFirst({ where: { organizationId: org, id: r.createdBy }, select: { name: true } }))?.name ?? '' : '';
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        module: MODULE_LABEL[r.ownerModule] ?? r.ownerModule,
        status: r.status,
        version: r.version,
        owner,
        pausedReason: r.pausedReason,
        trigger: await this.triggerLabel(tx, org, h, r.id, r.currentVersion),
        condition: view.condition,
        actions: (view.actions as unknown as { type: string }[]).map((a) => a.type),
        fields: fields.map((f) => ({ key: f.key, label: f.label, type: f.type, ...(f.options ? { options: f.options } : {}) })),
        // PLT-37: each run's trace in words; a record the reader cannot open keeps its values out.
        runs: runs.map((x) => ({ id: x.id, at: x.at, record: labels.get(x.recordId) ?? null, outcome: x.outcome, error: x.error, actions: x.actions, version: x.ruleVersion, steps: explain(Array.isArray(x.trace) ? (x.trace as unknown as TraceRow[]) : [], fields, { hideActual: labels.get(x.recordId) == null }) })),
      };
    });
  }

  /** Which recent records it would change (nothing is changed); a private record shows only that it would. */
  dryRun(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const r = await this.rule(tx, org, id);
      const h = this.handlerOf(r.recordType);
      if (!h) throw new NotFoundException('This automation belongs to a module that is not available.');
      await h.system(tx);
      const out = await this.engine.dryRun(tx, org, h, id);
      const records = [];
      for (const x of out.records) {
        const l = await h.load(tx, org, x.recordId);
        records.push(l && !l.hide ? { label: x.label, match: x.match } : { label: null, match: x.match });
      }
      return { checked: out.checked, matched: out.matched, records };
    });
  }

  /** Pause or resume (audited by the engine; the version guards against two people at once). */
  setStatus(ctx: TenantContext, userId: string, id: string, version: number, status: 'active' | 'paused') {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const r = await this.rule(tx, c.organizationId, id);
      const h = this.handlerOf(r.recordType);
      if (!h) throw new NotFoundException('This automation belongs to a module that is not available.');
      const updated = await this.engine.setStatus(tx, c, userId, h, id, version, status);
      return { id: updated.id, status: updated.status, version: updated.version };
    });
  }
}
