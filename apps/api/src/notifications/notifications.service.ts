import { BadRequestException, Injectable, Optional, Logger } from '@nestjs/common';
import { TenantPrismaService, TenantContext, isApprovalEmailEventType, renderTemplateString } from '@exam-platform/shared';
import { NOTIFICATION_TYPES, NOTIFICATION_TYPE_BY_KEY, isMandatory } from './notification-types';
import { renderNotificationEmail, escapeHtml, buildNotificationEmailFooter } from './notification-email-render';
import { Prisma } from '@prisma/client';
import { EmailService } from '../email/email.service';
import { companySetting } from '../time/time-core';
import { pushDefault } from './push-rules';
import { PushService } from './push.service';
import { HINDI_TEMPLATES, hindiEmail } from './notification-hindi';
import { hindiReaders } from '../org-structure/ui-locale';
import type { CompanyContext } from '../org-structure/org-structure.service';

export const DIGEST_MODES = ['immediate', 'daily', 'off'];

export interface NotificationView {
  id: string;
  type: string;
  actorUserId: string | null;
  actorName: string | null;
  entityType: string;
  entityId: string;
  contextText: string | null;
  linkPath: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface MentionTarget {
  entityType: string;
  entityId: string;
  contextText?: string | null;
  linkPath: string;
  /** Human label for the subject/body of an org-configured approval email template, e.g. the
   *  requisition or offer's display name. Unused outside the approval-template render branch. */
  subjectLabel?: string;
}

/**
 * Answer 3307: nothing ever goes to a deceased person's own login. A user whose employee record has a death-in-service
 * exit (not withdrawn) is dropped from every bell, email and push here, the one path all notices take.
 */
async function alive<U extends { id: string }>(tx: Prisma.TransactionClient, context: TenantContext, users: U[]): Promise<U[]> {
  if (!users.length) return users;
  const org = context.organizationId as string;
  const emps = await tx.employee.findMany({ where: { organizationId: org, userId: { in: users.map((u) => u.id) } }, select: { id: true, userId: true } });
  if (!emps.length) return users;
  const dead = await tx.exitCase.findMany({ where: { organizationId: org, employeeId: { in: emps.map((e) => e.id) }, exitType: 'death', status: { not: 'withdrawn' } }, select: { employeeId: true } });
  const gone = new Set(emps.filter((e) => dead.some((d) => d.employeeId === e.id)).map((e) => e.userId));
  return gone.size ? users.filter((u) => !gone.has(u.id)) : users;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly emailService: EmailService,
    // T2-E 52: Web Push after each notice (optional so unit tests and other modules can make the service without it).
    @Optional() private readonly push?: PushService,
  ) {}

  // Core: notify teammates of some event. Validated: only users that actually belong to the same
  // org, never the actor themselves (you don't get notified for your own action).
  // Bell rows are created inside the tenant tx (must not be lost). Email is best-effort and runs
  // AFTER the tx commits -- an SMTP failure must never roll back or block the bell notification.
  async notify(
    context: TenantContext,
    actorUserId: string,
    recipientUserIds: string[],
    type: string,
    target: MentionTarget,
  ): Promise<void> {
    const ids = [...new Set(recipientUserIds)].filter((id) => id && id !== actorUserId);
    if (ids.length === 0) return;

    const { outbox, actorName, approvalTemplate } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const valid = await alive(tx, context, await tx.user.findMany({
        where: { id: { in: ids }, organizationId: context.organizationId as string },
        select: { id: true, email: true, name: true, notificationDigest: true },
      }));
      // S-8 (5.4): the company may turn notification emails off; the bell row below is always written.
      const emailsOn = await this.emailsOn(tx, context);
      const outbox: { to: string; prefMap: Map<string, boolean>; digest: string; hi: boolean }[] = [];
      // T2-G 84b: people who read Hindi get the kind's Hindi template (where there is one).
      const hindi = HINDI_TEMPLATES[type] ? await hindiReaders(tx, { organizationId: context.organizationId as string, isSuperAdmin: false } as CompanyContext, valid.map((u) => u.id)).catch(() => new Set<string>()) : new Set<string>();
      let actorName: string | null = null;
      if (valid.length > 0) {
        const actor = await tx.user.findUnique({ where: { id: actorUserId }, select: { name: true } });
        actorName = actor?.name ?? null;
      }
      // Gated to approval event types only -- no extra query for mentions/assignments/etc.
      const approvalTemplate = isApprovalEmailEventType(type)
        ? await tx.approvalEmailTemplate.findFirst({
            where: { organizationId: context.organizationId as string, eventType: type },
          })
        : null;
      for (const u of valid) {
        await tx.userNotification.create({
          data: {
            organizationId: context.organizationId as string,
            recipientUserId: u.id,
            actorUserId,
            type,
            entityType: target.entityType,
            entityId: target.entityId,
            contextText: target.contextText ?? null,
            linkPath: target.linkPath,
          },
        });
        if (u.email && emailsOn) {
          const prefMap = await this.resolveEmailEnabledByType(tx, u.id);
          outbox.push({ to: u.email, prefMap, digest: u.notificationDigest, hi: hindi.has(u.id) });
        }
      }
      return { outbox, actorName, approvalTemplate };
    });

    if (outbox.length === 0) return;

    // Best-effort, post-commit: never let an email failure surface out of notify().
    try {
      const appBaseUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';
      const typeDef = NOTIFICATION_TYPE_BY_KEY.get(type);
      const sends = outbox
        // Only 'immediate' users get a per-event email; 'daily' is batched by the digest sweep and
        // 'off' gets none. The per-type opt-out still applies on top.
        // YX-NTF-05: a mandatory kind is emailed at once whatever the person chose (cadence and per-kind switch).
        .filter((entry) => isMandatory(type) || (entry.digest === 'immediate' && (entry.prefMap.get(type) ?? true)))
        .map((entry) => {
          // Behavior-preserving fallback: no template, disabled template, or a non-approval type
          // all fall straight through to the existing generic render -- byte-for-byte unchanged.
          const { subject, html } = (entry.hi ? hindiEmail(type, target.contextText, target.linkPath, appBaseUrl) : null) ?? (approvalTemplate?.enabled
            ? this.renderApprovalTemplateEmail(approvalTemplate, actorName, target, appBaseUrl)
            : renderNotificationEmail(typeDef, {
                actorName,
                contextText: target.contextText ?? null,
                linkPath: target.linkPath,
                appBaseUrl,
              }));
          return this.emailService.send({ to: entry.to, subject, html, organizationId: context.organizationId as string });
        });
      await Promise.allSettled(sends);
    } catch (error) {
      this.logger.error('Failed to send notification email(s)', error as Error);
    }
  }

  // System notification (no human actor) — used by the daily reminder sweep. Same bell-row +
  // per-user-email-preference behavior as notify(), but the caller supplies the email subject/html
  // (reminders aren't "{actor} did X") and actorUserId is null. Best-effort email, post-commit.
  async notifySystem(
    context: TenantContext,
    recipientUserIds: string[],
    type: string,
    target: MentionTarget,
    /** One email for everyone, or one per recipient address (the designed email names who it was sent to). */
    /** null: the bell only (batch G2: an announcement the author chose not to email). */
    email: { subject: string; html: string } | ((to: string) => Promise<{ subject: string; html: string }>) | null,
    /** The person the notice is about, for the bell row's avatar (never the recipient themselves). */
    aboutUserId: string | null = null,
  ): Promise<void> {
    const ids = [...new Set(recipientUserIds)].filter((id) => Boolean(id));
    if (ids.length === 0) return;

    const { box: outbox, sent } = await this.tenantPrisma.forTenant(context, async (tx) => {
      const valid = await alive(tx, context, await tx.user.findMany({
        where: { id: { in: ids }, organizationId: context.organizationId as string },
        select: { id: true, email: true, notificationDigest: true },
      }));
      const emailsOn = await this.emailsOn(tx, context);
      const box: { to: string; prefMap: Map<string, boolean>; digest: string; hi: boolean }[] = [];
      const hindi = HINDI_TEMPLATES[type] && email ? await hindiReaders(tx, { organizationId: context.organizationId as string, isSuperAdmin: false } as CompanyContext, valid.map((u) => u.id)).catch(() => new Set<string>()) : new Set<string>();
      for (const u of valid) {
        await tx.userNotification.create({
          data: {
            organizationId: context.organizationId as string,
            recipientUserId: u.id,
            actorUserId: aboutUserId && aboutUserId !== u.id ? aboutUserId : null,
            type,
            entityType: target.entityType,
            entityId: target.entityId,
            contextText: target.contextText ?? null,
            linkPath: target.linkPath,
          },
        });
        if (u.email && emailsOn && email) {
          const prefMap = await this.resolveEmailEnabledByType(tx, u.id);
          box.push({ to: u.email, prefMap, digest: u.notificationDigest, hi: hindi.has(u.id) });
        }
      }
      return { box, sent: valid.map((u) => u.id) };
    });

    // T2-E 52: a push to each recipient's devices where their choices allow (after the bell rows are saved).
    if (this.push && sent.length) void this.push.send(context, sent, type, target.linkPath).catch(() => undefined);
    if (outbox.length === 0) return;
    try {
      const sends = outbox
        // Same cadence gate as notify(): 'immediate' only; 'daily' is batched by the digest sweep
        // (the bell row created above is what the digest collects), 'off' gets none.
        .filter((entry) => entry.digest === 'immediate' && (entry.prefMap.get(type) ?? true))
        .map(async (entry) => {
          const e = (entry.hi ? hindiEmail(type, target.contextText, target.linkPath, process.env.FRONTEND_URL ?? 'http://localhost:3000') : null) ?? (typeof email === 'function' ? await email(entry.to) : email!);
          return this.emailService.send({ to: entry.to, subject: e.subject, html: e.html, organizationId: context.organizationId as string });
        });
      await Promise.allSettled(sends);
    } catch (error) {
      this.logger.error('Failed to send reminder email(s)', error as Error);
    }
  }

  /** S-8 (5.4): whether the company sends notification emails (`notify.email.enabled`, on by default). */
  async emailsOn(tx: Prisma.TransactionClient, context: TenantContext): Promise<boolean> {
    return (await companySetting(tx, { organizationId: context.organizationId as string, isSuperAdmin: false } as never, 'notify.email.enabled')) === 'on';
  }

  // Renders an org-configured approval email template: plain-text subject (no escaping needed --
  // never inserted into HTML), HTML body built from the same shell + footer as the generic
  // renderNotificationEmail, with every substituted value HTML-escaped before substitution so a
  // hostile actor name / contextText can't inject markup into an admin-authored template.
  private renderApprovalTemplateEmail(
    approvalTemplate: { subject: string; body: string },
    actorName: string | null,
    target: MentionTarget,
    appBaseUrl: string,
  ): { subject: string; html: string } {
    const vars = {
      actorName: actorName ?? 'Someone',
      subjectLabel: target.subjectLabel ?? '',
      contextText: target.contextText ?? '',
      link: `${appBaseUrl}${target.linkPath}`,
    };
    const subject = renderTemplateString(approvalTemplate.subject, vars);
    const escapedVars = {
      actorName: escapeHtml(vars.actorName),
      subjectLabel: escapeHtml(vars.subjectLabel),
      contextText: escapeHtml(vars.contextText),
      link: escapeHtml(vars.link),
    };
    const html = `<div>${renderTemplateString(approvalTemplate.body, escapedVars)}</div>` + buildNotificationEmailFooter(appBaseUrl);
    return { subject, html };
  }

  // @mentions in candidate feedback.
  createMentions(context: TenantContext, actorUserId: string, mentionedUserIds: string[], target: MentionTarget): Promise<void> {
    return this.notify(context, actorUserId, mentionedUserIds, 'mention', target);
  }

  async list(context: TenantContext, userId: string): Promise<NotificationView[]> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const rows = await tx.userNotification.findMany({
        where: { recipientUserId: userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      const actorIds = [...new Set(rows.map((r) => r.actorUserId).filter((id): id is string => Boolean(id)))];
      const actors = actorIds.length
        ? await tx.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } })
        : [];
      const nameById = new Map(actors.map((a) => [a.id, a.name]));
      return rows.map((r) => ({
        id: r.id,
        type: r.type,
        actorUserId: r.actorUserId,
        actorName: r.actorUserId ? (nameById.get(r.actorUserId) ?? null) : null,
        entityType: r.entityType,
        entityId: r.entityId,
        contextText: r.contextText,
        linkPath: r.linkPath,
        readAt: r.readAt,
        createdAt: r.createdAt,
      }));
    });
  }

  async unreadCount(context: TenantContext, userId: string): Promise<{ count: number }> {
    const count = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.userNotification.count({ where: { recipientUserId: userId, readAt: null } }),
    );
    return { count };
  }

  // recipientUserId in the WHERE is the per-recipient guard: a user can only mark their OWN
  // notifications read, never a colleague's (RLS scopes the org; this scopes the person).
  async markRead(context: TenantContext, userId: string, id: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.userNotification.updateMany({ where: { id, recipientUserId: userId, readAt: null }, data: { readAt: new Date() } }),
    );
    return { success: true };
  }

  async markAllRead(context: TenantContext, userId: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.userNotification.updateMany({ where: { recipientUserId: userId, readAt: null }, data: { readAt: new Date() } }),
    );
    return { success: true };
  }

  // Full catalog with effective per-type email preference: stored row wins, missing row = ON.
  async getPreferences(context: TenantContext, userId: string) {
    const rows = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.userNotificationPreference.findMany({ where: { userId }, select: { type: true, emailEnabled: true, pushEnabled: true } }),
    );
    const byType = new Map(rows.map((r) => [r.type, r]));
    // T2-E 52 (2877): push per kind, on by default for approvals, off for the rest.
    // YX-NTF-05: a mandatory kind always reads on, flagged so the page shows it can't be switched off.
    return NOTIFICATION_TYPES.map((t) =>
      t.mandatory
        ? { type: t.type, group: t.group, label: t.label, emailEnabled: true, pushEnabled: true, mandatory: true }
        : { type: t.type, group: t.group, label: t.label, emailEnabled: byType.get(t.type)?.emailEnabled ?? true, pushEnabled: byType.get(t.type)?.pushEnabled ?? pushDefault(t.type) },
    );
  }

  // Sparse storage: the defaults (email on, push by kind) are the absence of a row, so going back to both deletes it.
  async setPreference(context: TenantContext, userId: string, type: string, emailEnabled?: boolean, pushEnabled?: boolean): Promise<{ success: true }> {
    if (!NOTIFICATION_TYPE_BY_KEY.has(type)) throw new BadRequestException('Unknown notification type');
    if (emailEnabled === undefined && pushEnabled === undefined) throw new BadRequestException('Say what to change: email or push.');
    if (isMandatory(type)) throw new BadRequestException('This notice is always sent; it can\'t be switched off.');
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const was = await tx.userNotificationPreference.findUnique({ where: { userId_type: { userId, type } } });
      const email = emailEnabled ?? was?.emailEnabled ?? true;
      const push = pushEnabled === undefined ? (was?.pushEnabled ?? null) : pushEnabled === pushDefault(type) ? null : pushEnabled;
      if (email && push === null) {
        await tx.userNotificationPreference.deleteMany({ where: { userId, type } });
      } else {
        await tx.userNotificationPreference.upsert({
          where: { userId_type: { userId, type } },
          create: { organizationId: context.organizationId as string, userId, type, emailEnabled: email, pushEnabled: push },
          update: { emailEnabled: email, pushEnabled: push },
        });
      }
    });
    return { success: true };
  }

  // Per-user email cadence. 'immediate' (default) | 'daily' (digest sweep) | 'off' (mute all).
  async getDigestMode(context: TenantContext, userId: string): Promise<{ mode: string }> {
    const user = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.findUnique({ where: { id: userId }, select: { notificationDigest: true } }),
    );
    return { mode: user?.notificationDigest ?? 'immediate' };
  }

  async setDigestMode(context: TenantContext, userId: string, mode: string): Promise<{ mode: string }> {
    if (!DIGEST_MODES.includes(mode)) throw new BadRequestException('Unknown digest mode');
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.update({ where: { id: userId }, data: { notificationDigest: mode } }),
    );
    return { mode };
  }

  // tx-scoped: returns ONLY the user's opt-out rows; caller treats a missing type as ON.
  async resolveEmailEnabledByType(tx: any, userId: string): Promise<Map<string, boolean>> {
    const rows = await tx.userNotificationPreference.findMany({ where: { userId }, select: { type: true, emailEnabled: true } });
    return new Map(rows.map((r: { type: string; emailEnabled: boolean }) => [r.type, r.emailEnabled]));
  }
}
