import { ConflictException, ForbiddenException, Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, audit, inCompany } from '../org-structure/org-structure.service';
import { settingFor } from '../people/probation';
import { AutomationService } from '../rules-engine/automation.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import type { ScopeUser } from '../access/scope';

// Answer 3303 (13): WhatsApp messages when a claim is approved, rejected or paid. Three gates, all needed:
//   the company   expense.whatsapp is on (off by default);
//   the person    said yes (their 'expense.whatsapp' notification preference) and has a verified mobile number;
//   the channel   the company's WhatsApp provider is set up (the existing channel: WhatsappService; the provider and its
//                 key are the company's encrypted channel settings, never in code). With no provider nothing is sent:
//                 the message is logged as not sent, as the channel does for every module.
// Each outbox event is handled once (expense_event_receipts). The message names the claim and the amount, nothing else.

export const WHATSAPP_KIND = 'expense.whatsapp';
const EVENTS = ['expense.claim.approved', 'expense.claim.rejected', 'expense.claim.paid'] as const;
type Event = (typeof EVENTS)[number];
const ANY = { legalEntityId: '00000000-0000-0000-0000-000000000000' };

/** The message for each event (plain text; the amount in the claim's currency). */
export function whatsappText(event: Event, claim: { title: string; currency: string; approvedTotal: string | null; netPayable: string | null }): string {
  const t = claim.title.length > 60 ? `${claim.title.slice(0, 57)}...` : claim.title;
  if (event === 'expense.claim.approved') return `YukthiX: your expense claim "${t}" was approved${claim.approvedTotal ? ` for ${claim.currency} ${claim.approvedTotal}` : ''}.`;
  if (event === 'expense.claim.rejected') return `YukthiX: your expense claim "${t}" was rejected. Open YukthiX to see the approver's note.`;
  return `YukthiX: your expense claim "${t}" was paid${claim.netPayable ? `: ${claim.currency} ${claim.netPayable}` : ''}.`;
}

@Injectable()
export class ExpenseClaimWhatsapp implements OnModuleInit {
  private readonly logger = new Logger(ExpenseClaimWhatsapp.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly automation: AutomationService,
    @Optional() private readonly whatsapp?: WhatsappService,
  ) {}

  onModuleInit() {
    this.automation.subscribe((ev) => this.onEvent(ev));
  }

  /** What the person sees on Expenses: the company's choice, the channel, their number and their own yes. */
  async status(ctx: TenantContext, user: ScopeUser) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const enabled = (await settingFor(tx, c, 'expense.whatsapp', ANY)) === 'on';
      if (!enabled || !user.userId) return { enabled: false, connected: false, mobile: false, optedIn: false };
      const u = await tx.user.findFirst({ where: { id: user.userId }, select: { mobileNumber: true, mobileVerifiedAt: true } });
      const pref = await tx.userNotificationPreference.findFirst({ where: { organizationId: c.organizationId, userId: user.userId, type: WHATSAPP_KIND }, select: { whatsappEnabled: true } });
      return { enabled, connected: this.whatsapp ? await this.whatsapp.connected(c.organizationId) : false, mobile: Boolean(u?.mobileNumber && u.mobileVerifiedAt), optedIn: pref?.whatsappEnabled === true };
    });
  }

  async setOptIn(ctx: TenantContext, user: ScopeUser, on: boolean) {
    await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      if ((await settingFor(tx, c, 'expense.whatsapp', ANY)) !== 'on') throw new ConflictException('Your company has not turned on WhatsApp updates for expenses.');
      if (!user.userId || user.actingSuperAdmin || user.impersonatorUserId) throw new ForbiddenException('Only you choose WhatsApp updates for yourself.');
      const userId = user.userId;
      await tx.userNotificationPreference.upsert({ where: { userId_type: { userId, type: WHATSAPP_KIND } }, create: { organizationId: c.organizationId, userId, type: WHATSAPP_KIND, emailEnabled: false, whatsappEnabled: on }, update: { whatsappEnabled: on } });
      await audit(tx, c, on ? 'expense.whatsapp.opted_in' : 'expense.whatsapp.opted_out', 'user', userId, {});
    });
    return this.status(ctx, user);
  }

  async onEvent(ev: { id: string; organizationId: string; type: string; payload: Record<string, unknown> }) {
    if (!(EVENTS as readonly string[]).includes(ev.type) || typeof ev.payload.claimId !== 'string') return;
    const c = { organizationId: ev.organizationId, isSuperAdmin: false, userId: null } as unknown as CompanyContext;
    const out = await this.tenantPrisma.forTenant(c, async (tx) => {
      const fresh = await tx.expenseEventReceipt.createMany({ data: [{ eventId: ev.id, organizationId: ev.organizationId, eventType: ev.type }], skipDuplicates: true });
      if (!fresh.count || (await settingFor(tx, c, 'expense.whatsapp', ANY)) !== 'on') return null;
      const claim = await tx.expenseClaim.findFirst({ where: { organizationId: ev.organizationId, id: ev.payload.claimId as string }, select: { employeeId: true, title: true, currency: true, approvedTotal: true, netPayable: true } });
      const emp = claim ? await tx.employee.findFirst({ where: { organizationId: ev.organizationId, id: claim.employeeId }, select: { userId: true } }) : null;
      if (!claim || !emp?.userId) return null;
      const pref = await tx.userNotificationPreference.findFirst({ where: { organizationId: ev.organizationId, userId: emp.userId, type: WHATSAPP_KIND }, select: { whatsappEnabled: true } });
      const u = await tx.user.findFirst({ where: { id: emp.userId }, select: { mobileNumber: true, mobileVerifiedAt: true } });
      if (pref?.whatsappEnabled !== true || !u?.mobileNumber || !u.mobileVerifiedAt) return null;
      return { to: u.mobileNumber, body: whatsappText(ev.type as Event, { title: claim.title, currency: claim.currency, approvedTotal: claim.approvedTotal?.toFixed(2) ?? null, netPayable: claim.netPayable?.toFixed(2) ?? null }) };
    });
    if (!out) return;
    if (!this.whatsapp || !(await this.whatsapp.connected(ev.organizationId))) {
      this.logger.warn(`WHATSAPP_NOT_SENT: no WhatsApp provider for organization ${ev.organizationId}; ${ev.type} not sent`);
      return;
    }
    await this.whatsapp.send({ organizationId: ev.organizationId, to: out.to, body: out.body });
  }
}
