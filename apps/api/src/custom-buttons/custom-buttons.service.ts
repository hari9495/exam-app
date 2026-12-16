import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuditService, PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { buildViewer, has, tenantWide, type ScopeUser } from '../access/scope';
import { CustomObjectsService } from '../custom-objects/custom-objects.service';
import { EmployeeHistoryService, type RequestUser } from '../employee-history/employee-history.service';
import { FieldAccessService } from '../field-access/field-access.service';
import { CompanyContext, Tx, inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { AutomationService } from '../rules-engine/automation.service';
import { DeskAccessService, ticketAccess } from '../service-desk/desk-access';
import { DESK_TICKET } from '../service-desk/desk-automation';
import { MANUAL_TRIGGER, type Definition } from '../workflows/definition';
import { WorkflowRunner } from '../workflows/runner.service';
import { OBJECT_RECORD, PERSON } from './record-handlers';

const SETTINGS = 'org.settings.manage';
const INTEGRATIONS = 'desk.integration.manage';
export const BUTTONS_SETTING = 'workflow.custom_buttons';
const RECORD_TYPES = [DESK_TICKET, PERSON, OBJECT_RECORD] as const;
/** The signed-in person (the JWT guard sets it on every route here). */
const me = (u: { userId?: string }) => u.userId as string;
const ZERO = '00000000-0000-0000-0000-000000000000';
/** A field of these classes never leaves in a webhook, whatever the clicker may see (pay, bank, ID numbers, health). */
const SENT_CLASSES = ['public', 'internal'];

export interface ButtonInput {
  label: string;
  workflowId: string;
  profileIds: string[];
  confirmText?: string | null;
}

/**
 * Answer 3332 (1): custom buttons. A System Admin puts a button on a record page that starts one published workflow with
 * the 'manual' trigger. Each press is checked again on the server: the company switch, one of the button's profiles,
 * that the presser can open the record, and every right the workflow's steps need; then the run starts with who pressed
 * it and the fields they could see (all a webhook step sends). Every press is audited with the run id.
 */
@Injectable()
export class CustomButtonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly engine: AutomationService,
    private readonly runner: WorkflowRunner,
    private readonly fieldAccess: FieldAccessService,
    private readonly history: EmployeeHistoryService,
    private readonly desk: DeskAccessService,
    private readonly objects: CustomObjectsService,
  ) {}

  private async admin(user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [SETTINGS]);
    if (!tenantWide(v, SETTINGS) || v.actingForOther) throw new ForbiddenException('Custom buttons are company-wide. Ask a System admin who holds the settings key for the whole company.');
  }

  private on(tx: Tx, c: CompanyContext) {
    return settingFor(tx, c, BUTTONS_SETTING, { legalEntityId: ZERO }).then((v) => v === 'on');
  }

  /** The workflows a button may start: switched on, published, started by the manual trigger, on a record type with pages. */
  private async manualWorkflows(tx: Tx, org: string) {
    const wfs = await tx.workflow.findMany({ where: { organizationId: org, status: 'active', recordType: { in: [...RECORD_TYPES] }, currentVersion: { not: null } } });
    if (!wfs.length) return [];
    const vs = await tx.workflowVersion.findMany({ where: { organizationId: org, OR: wfs.map((w) => ({ workflowId: w.id, version: w.currentVersion! })) } });
    return wfs.filter((w) => (vs.find((v) => v.workflowId === w.id)?.definition as unknown as Definition | undefined)?.trigger?.type === MANUAL_TRIGGER.key);
  }

  private async checkInput(tx: Tx, org: string, x: ButtonInput) {
    if (!(await this.manualWorkflows(tx, org)).some((w) => w.id === x.workflowId)) throw new BadRequestException('Choose a switched-on workflow that a custom button starts (its trigger is "A person presses a custom button").');
    const ids = [...new Set(x.profileIds)];
    if (!ids.length || ids.length > 50) throw new BadRequestException('Choose 1 to 50 roles that see the button.');
    if ((await tx.permissionProfile.count({ where: { organizationId: org, id: { in: ids } } })) !== ids.length) throw new BadRequestException('Choose the roles from the list.');
    return ids;
  }

  list(ctx: TenantContext, user: ScopeUser) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const org = c.organizationId;
      const [buttons, wfs, profiles] = await Promise.all([
        tx.customButton.findMany({ where: { organizationId: org }, orderBy: { createdAt: 'asc' } }),
        this.manualWorkflows(tx, org),
        tx.permissionProfile.findMany({ where: { organizationId: org }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      ]);
      const names = new Map((await tx.workflow.findMany({ where: { organizationId: org, id: { in: buttons.map((b) => b.workflowId) } }, select: { id: true, name: true, recordType: true } })).map((w) => [w.id, w]));
      const typeLabel = (k: string) => this.engine.handler(k).label ?? k;
      return {
        on: await this.on(tx, c),
        buttons: buttons.map((b) => ({ id: b.id, label: b.label, workflowId: b.workflowId, workflow: names.get(b.workflowId)?.name ?? null, recordType: names.has(b.workflowId) ? typeLabel(names.get(b.workflowId)!.recordType) : null, profileIds: b.profileIds, confirmText: b.confirmText, active: b.active, version: b.version })),
        workflows: wfs.map((w) => ({ id: w.id, name: w.name, recordType: typeLabel(w.recordType) })),
        profiles,
      };
    });
  }

  create(ctx: TenantContext, user: ScopeUser, x: ButtonInput) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const profileIds = await this.checkInput(tx, c.organizationId, x);
      const b = await tx.customButton.create({ data: { organizationId: c.organizationId, label: x.label, workflowId: x.workflowId, profileIds, confirmText: x.confirmText || null, createdBy: me(user) } });
      await AuditService.recordIn(tx, c, { actorUserId: me(user), action: 'custom_button.created', entityType: 'custom_button', entityId: b.id, metadata: { label: b.label, workflowId: b.workflowId, profileIds } });
      return { id: b.id, version: b.version };
    });
  }

  update(ctx: TenantContext, user: ScopeUser, id: string, x: ButtonInput & { version: number; active: boolean }) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const profileIds = await this.checkInput(tx, c.organizationId, x);
      const n = await tx.customButton.updateMany({ where: { organizationId: c.organizationId, id, version: x.version }, data: { label: x.label, workflowId: x.workflowId, profileIds, confirmText: x.confirmText || null, active: x.active, version: { increment: 1 }, updatedAt: new Date() } });
      if (!n.count) {
        if (await tx.customButton.findFirst({ where: { organizationId: c.organizationId, id }, select: { id: true } })) throw new ConflictException('Someone changed this button meanwhile. Reload and try again.');
        throw new NotFoundException('No such button.');
      }
      await AuditService.recordIn(tx, c, { actorUserId: me(user), action: 'custom_button.changed', entityType: 'custom_button', entityId: id, metadata: { label: x.label, workflowId: x.workflowId, profileIds, active: x.active } });
      return { id, version: x.version + 1 };
    });
  }

  remove(ctx: TenantContext, user: ScopeUser, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      await this.admin(user);
      const n = await tx.customButton.deleteMany({ where: { organizationId: c.organizationId, id } });
      if (!n.count) throw new NotFoundException('No such button.');
      await AuditService.recordIn(tx, c, { actorUserId: me(user), action: 'custom_button.removed', entityType: 'custom_button', entityId: id });
      return { removed: true };
    });
  }

  /**
   * Whether this person may open the record, and the fields they could see on it then (what a webhook step may send):
   * the record page's own check and field access. Null: not theirs to open (the caller answers 404).
   */
  private async opens(ctx: TenantContext, user: RequestUser, recordType: string, scopeId: string | null, recordId: string): Promise<Record<string, unknown> | null> {
    if (recordType === DESK_TICKET) {
      const a = await this.desk.actor({ user } as never, ctx);
      return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
        const t = await tx.sdTicket.findFirst({ where: { organizationId: c.organizationId, id: recordId, mergedIntoId: null }, select: { id: true, deskId: true, sensitive: true, private: true, customerAccountId: true } });
        // A ticket's workflow changes the ticket: only someone who works it (an agent on its desk) may start one.
        if (!t || t.deskId !== scopeId || (await ticketAccess(tx, a, t)) !== 'agent') return null;
        return {};
      });
    }
    if (recordType === PERSON) {
      const v = await this.history.viewer(user);
      return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const a = await this.history.access(tx, c, v, recordId).catch(() => null);
        if (!a || (!a.self && !a.hr)) return null;
        const e = await tx.employee.findFirst({ where: { organizationId: c.organizationId, id: recordId }, select: { givenName: true, familyName: true, preferredName: true, workEmail: true } });
        const job = await tx.employment.findFirst({ where: { organizationId: c.organizationId, employeeId: recordId }, orderBy: { joinedOn: 'desc' }, select: { employeeCode: true, joinedOn: true } });
        if (!e) return null;
        // Plain work fields only: the governed ones (personal, identity, statutory, bank, pay) are never sent.
        return { employee_code: job?.employeeCode ?? null, name: [e.preferredName || e.givenName, e.familyName].filter(Boolean).join(' '), work_email: e.workEmail, joined_on: job?.joinedOn.toISOString().slice(0, 10) ?? null };
      });
    }
    // A custom object record: the record page's own read (scope, layouts, field access), as the presser.
    const o = scopeId ? await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.customObject.findFirst({ where: { organizationId: c.organizationId, id: scopeId }, select: { key: true } })) : null;
    if (!o) return null;
    const r = await this.objects.record(ctx, user, o.key, recordId).catch(() => null);
    if (!r) return null;
    const classOf = new Map(r.fields.map((f: { key: string; dataClass: string; type: string }) => [f.key, f]));
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(r.record.values ?? {})) {
      const f = classOf.get(k) as { dataClass: string; type: string } | undefined;
      if (f && SENT_CLASSES.includes(f.dataClass) && f.type !== 'file' && ['view', 'edit'].includes(r.record.levels?.[k])) out[k] = val;
    }
    return out;
  }

  /** The buttons this person sees on one record: switched on, one of their roles, and a record they can open. */
  async forRecord(ctx: TenantContext, user: RequestUser, recordType: string, recordId: string) {
    const found = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await this.on(tx, c))) return [];
      const mine = new Set((await this.fieldAccess.roles(tx, c.organizationId, me(user))).map((r) => r.id));
      const buttons = await tx.customButton.findMany({ where: { organizationId: c.organizationId, active: true }, orderBy: { createdAt: 'asc' } });
      const wfs = new Map((await this.manualWorkflows(tx, c.organizationId)).filter((w) => w.recordType === recordType).map((w) => [w.id, w]));
      return buttons.filter((b) => wfs.has(b.workflowId) && b.profileIds.some((p) => mine.has(p))).map((b) => ({ b, wf: wfs.get(b.workflowId)! }));
    });
    const out: { id: string; label: string; confirmText: string | null }[] = [];
    for (const { b, wf } of found) if (await this.opens(ctx, user, recordType, wf.scopeId, recordId)) out.push({ id: b.id, label: b.label, confirmText: b.confirmText });
    return { buttons: out };
  }

  /** One press: every check again, then the run as this person (never more than they could do). */
  async press(ctx: TenantContext, user: RequestUser, id: string, recordId: string) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [INTEGRATIONS]);
    if (v.actingForOther) throw new ForbiddenException('A custom button is pressed by the person themselves, never while acting for someone.');
    const got = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if (!(await this.on(tx, c))) throw new NotFoundException('No such button.');
      const b = await tx.customButton.findFirst({ where: { organizationId: c.organizationId, id, active: true } });
      const wf = b && (await this.manualWorkflows(tx, c.organizationId)).find((w) => w.id === b.workflowId);
      const mine = new Set((await this.fieldAccess.roles(tx, c.organizationId, me(user))).map((r) => r.id));
      if (!b || !wf || !b.profileIds.some((p) => mine.has(p))) throw new NotFoundException('No such button.');
      const def = (await tx.workflowVersion.findFirstOrThrow({ where: { organizationId: c.organizationId, workflowId: wf.id, version: wf.currentVersion! } })).definition as unknown as Definition;
      return { b, wf, def };
    });
    const fields = await this.opens(ctx, user, got.wf.recordType, got.wf.scopeId, recordId);
    if (!fields) throw new NotFoundException('No such record.');
    // The run does what the presser could: a webhook step needs the integrations key (a ticket's own actions need an
    // agent on its desk, checked above).
    if (got.def.steps.some((s) => s.kind === 'action' && s.action.type === 'webhook') && !has(v, INTEGRATIONS)) throw new ForbiddenException('This button sends the record to another system, which needs the integrations permission. Ask your System admin.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const h = this.engine.handler(got.wf.recordType);
      await h.system(tx);
      const runId = await this.runner.startIn(tx, c.organizationId, got.wf, recordId, MANUAL_TRIGGER.key, { id: randomUUID(), depth: 0, fired: [] }, null, { userId: me(user), fields });
      if (!runId) throw new ConflictException('It did not start: this workflow is already running on this record, or the company started too many runs this minute. Try again later.');
      await AuditService.recordIn(tx, c, { actorUserId: me(user), action: 'custom_button.pressed', entityType: 'custom_button', entityId: got.b.id, metadata: { workflowId: got.wf.id, recordType: got.wf.recordType, recordId, runId } });
      return { runId };
    });
  }
}
