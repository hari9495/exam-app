import { Injectable, Logger } from '@nestjs/common';
import { TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { NotificationsService } from '../notifications/notifications.service';

const ANY_ENTITY = { legalEntityId: '00000000-0000-0000-0000-000000000000' };
const WEEK = 7 * 86_400_000;

/** Answer 3303 (5): a weekly reminder to people with saved spends not yet on a claim (company setting, default off). */
@Injectable()
export class ExpenseSavedReminders {
  private readonly logger = new Logger(ExpenseSavedReminders.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async remindAll(now = new Date()) {
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.$queryRaw<{ id: string }[]>`SELECT DISTINCT organization_id::text AS id FROM expense_items WHERE claimed_line_id IS NULL AND removed_at IS NULL`);
    for (const { id } of orgs) await this.remindOrg(id, now).catch((e: Error) => this.logger.warn(`saved-spend reminders ${id}: ${e.message}`));
  }

  /** Each person at most once a week (safe to run daily and again). Returns how many were reminded. */
  async remindOrg(org: string, now = new Date()) {
    const c: CompanyContext = { organizationId: org, isSuperAdmin: false, userId: null };
    const users = await this.tenantPrisma.forTenant(c, async (tx) => {
      if ((await settingFor(tx, c, 'expense.saved_items.reminder', ANY_ENTITY)) !== 'weekly') return [];
      const items = await tx.expenseItem.findMany({ where: { organizationId: org, claimedLineId: null, removedAt: null }, select: { id: true, employeeId: true, remindedAt: true } });
      const due = new Map<string, string[]>();
      const recent = new Set(items.filter((i) => i.remindedAt && now.getTime() - i.remindedAt.getTime() < WEEK).map((i) => i.employeeId));
      for (const i of items) if (!recent.has(i.employeeId)) due.set(i.employeeId, [...(due.get(i.employeeId) ?? []), i.id]);
      if (!due.size) return [];
      await tx.expenseItem.updateMany({ where: { organizationId: org, id: { in: [...due.values()].flat() } }, data: { remindedAt: now } });
      const rows = await tx.employee.findMany({ where: { organizationId: org, id: { in: [...due.keys()] } }, select: { userId: true } });
      return rows.map((r) => r.userId).filter((u): u is string => Boolean(u));
    });
    if (users.length)
      await this.notifications
        .notifySystem({ organizationId: org, isSuperAdmin: false }, users, 'expense.saved.reminder', { entityType: 'expense_item', entityId: org, contextText: 'You have saved expenses not yet on a claim. Add them to a claim to get paid.', linkPath: '/yx/expenses' }, { subject: 'Expenses: saved spends not yet claimed', html: '<p>You have saved expenses in YukthiX that are not on a claim yet.</p>' })
        .catch(() => undefined);
    return users.length;
  }
}
