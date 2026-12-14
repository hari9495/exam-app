import { BadRequestException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NOTIFICATION_TYPES } from './notification-types';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let tenantPrisma: { forTenant: jest.Mock };
  let email: { send: jest.Mock };
  const context = { organizationId: 'org-1', isSuperAdmin: false } as any;

  beforeEach(() => {
    tenantPrisma = { forTenant: jest.fn() };
    email = { send: jest.fn().mockResolvedValue({ success: true }) };
    service = new NotificationsService(tenantPrisma as any, email as any);
  });

  const target = { entityType: 'pipeline_entry', entityId: 'en1', contextText: 'Asha Rao', linkPath: '/candidates/c1' };

  describe('createMentions', () => {
    it('creates one notification per valid teammate, dropping the actor and unknown/cross-org ids', async () => {
      const create = jest.fn();
      // user.findMany returns only the org-valid ids (simulates the org filter): user-2 valid, user-9 not returned
      const tx = {
        setting: { findMany: jest.fn().mockResolvedValue([]) },
        user: {
          findMany: jest.fn().mockResolvedValue([{ id: 'user-2', email: null, name: null }]),
          findUnique: jest.fn().mockResolvedValue({ name: 'User One' }),
        },
        employee: { findMany: jest.fn().mockResolvedValue([]) },
        userNotification: { create },
        userNotificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
      };
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn(tx));

      await service.createMentions(context, 'user-1', ['user-2', 'user-9', 'user-1'], target);

      // user.findMany was asked about user-2 and user-9 (self 'user-1' filtered before the query)
      expect(tx.user.findMany.mock.calls[0][0].where.id.in).toEqual(['user-2', 'user-9']);
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ recipientUserId: 'user-2', actorUserId: 'user-1', type: 'mention', linkPath: '/candidates/c1', contextText: 'Asha Rao' }) }),
      );
      // user-2 has no email on file, so no email is attempted (only the bell row is created)
      expect(email.send).not.toHaveBeenCalled();
    });

    it('is a no-op when only the actor is mentioned (never opens a tx)', async () => {
      await service.createMentions(context, 'user-1', ['user-1'], target);
      expect(tenantPrisma.forTenant).not.toHaveBeenCalled();
    });
  });

  describe('notify: email delivery', () => {
    let tx: {
      setting: { findMany: jest.Mock };
      user: { findMany: jest.Mock; findUnique: jest.Mock };
      employee: { findMany: jest.Mock };
      userNotification: { create: jest.Mock };
      userNotificationPreference: { findMany: jest.Mock };
      approvalEmailTemplate: { findFirst: jest.Mock };
    };

    beforeEach(() => {
      tx = {
        setting: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn(), findUnique: jest.fn().mockResolvedValue({ name: 'U One' }) },
        employee: { findMany: jest.fn().mockResolvedValue([]) },
        userNotification: { create: jest.fn() },
        userNotificationPreference: { findMany: jest.fn() },
        approvalEmailTemplate: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn(tx));
    });

    it('emails opted-in recipients after creating bell rows, best-effort', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'immediate' }]);
      tx.userNotificationPreference.findMany.mockResolvedValue([]); // all ON
      email.send.mockResolvedValue({ success: true });

      await service.notify(context, 'u1', ['u2'], 'mention', target);

      expect(tx.userNotification.create).toHaveBeenCalled();
      expect(email.send).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'u2@x.test', organizationId: context.organizationId }),
      );
    });

    it('does not throw when send fails', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'immediate' }]);
      tx.userNotificationPreference.findMany.mockResolvedValue([]);
      email.send.mockRejectedValue(new Error('smtp down'));

      await expect(service.notify(context, 'u1', ['u2'], 'mention', target)).resolves.toBeUndefined();
      expect(tx.userNotification.create).toHaveBeenCalled();
    });

    it('S-8 (5.4): with the company switch off, no email; the bell row is still created', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'immediate' }]);
      tx.userNotificationPreference.findMany.mockResolvedValue([]);
      tx.setting.findMany.mockImplementation(async (a: { where: { key: string } }) => (a.where.key === 'notify.email.enabled' ? [{ id: 's1', scopeType: 'tenant', scopeId: 'org-1', value: 'off', validFrom: null }] : []));

      await service.notify(context, 'u1', ['u2'], 'mention', target);

      expect(tx.userNotification.create).toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('skips email for an opted-out recipient but still creates the bell row', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'immediate' }]);
      tx.userNotificationPreference.findMany.mockResolvedValue([{ type: 'mention', emailEnabled: false }]);

      await service.notify(context, 'u1', ['u2'], 'mention', target);

      expect(tx.userNotification.create).toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('never emails the actor even if somehow present after filtering', async () => {
      tx.user.findMany.mockResolvedValue([]);
      await service.notify(context, 'u1', ['u1'], 'mention', target);
      // actor-only recipient list is filtered before the tx even opens
      expect(tenantPrisma.forTenant).not.toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('suppresses the immediate email for a daily-digest recipient but still creates the bell row', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'daily' }]);
      tx.userNotificationPreference.findMany.mockResolvedValue([]);
      await service.notify(context, 'u1', ['u2'], 'mention', target);
      expect(tx.userNotification.create).toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('suppresses the immediate email for an off recipient', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'off' }]);
      tx.userNotificationPreference.findMany.mockResolvedValue([]);
      await service.notify(context, 'u1', ['u2'], 'mention', target);
      expect(email.send).not.toHaveBeenCalled();
    });
  });

  describe('notifySystem (reminders)', () => {
    let tx: {
      setting: { findMany: jest.Mock };
      user: { findMany: jest.Mock };
      employee: { findMany: jest.Mock };
      exitCase?: { findMany: jest.Mock };
      userNotification: { create: jest.Mock };
      userNotificationPreference: { findMany: jest.Mock };
    };
    beforeEach(() => {
      tx = {
        setting: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([{ id: 'u2', email: 'u2@x.test', notificationDigest: 'immediate' }]) },
        employee: { findMany: jest.fn().mockResolvedValue([]) },
        userNotification: { create: jest.fn() },
        userNotificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
      };
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn(tx));
    });

    it('creates an actor-less bell row and emails opted-in recipients with the supplied copy', async () => {
      await service.notifySystem(context, ['u2'], 'reminder.offer_expiring', target, { subject: 'Offer expiring', html: '<p>x</p>' });
      expect(tx.userNotification.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorUserId: null, type: 'reminder.offer_expiring' }) }));
      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'u2@x.test', subject: 'Offer expiring', organizationId: 'org-1' }));
    });

    it('skips the email for a recipient opted out of that reminder type but still creates the bell row', async () => {
      tx.userNotificationPreference.findMany.mockResolvedValue([{ type: 'reminder.offer_expiring', emailEnabled: false }]);
      await service.notifySystem(context, ['u2'], 'reminder.offer_expiring', target, { subject: 'Offer expiring', html: '<p>x</p>' });
      expect(tx.userNotification.create).toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('answer 3307: a deceased person (death-in-service exit) gets no bell, email or push; the others still do', async () => {
      tx.user.findMany.mockResolvedValue([{ id: 'u2', email: 'u2@x.test', notificationDigest: 'immediate' }, { id: 'u3', email: 'u3@x.test', notificationDigest: 'immediate' }]);
      tx.employee.findMany.mockResolvedValue([{ id: 'e2', userId: 'u2' }, { id: 'e3', userId: 'u3' }]);
      tx.exitCase = { findMany: jest.fn().mockResolvedValue([{ employeeId: 'e2' }]) };
      await service.notifySystem(context, ['u2', 'u3'], 'reminder.offer_expiring', target, { subject: 'Offer expiring', html: '<p>x</p>' });
      expect(tx.exitCase.findMany.mock.calls[0][0].where).toMatchObject({ exitType: 'death', status: { not: 'withdrawn' } });
      expect(tx.userNotification.create.mock.calls.map((c) => c[0].data.recipientUserId)).toEqual(['u3']);
      expect(email.send.mock.calls.map((c) => c[0].to)).toEqual(['u3@x.test']);
    });

    it('answer 3307: a living leaver (any other exit) is still told', async () => {
      tx.employee.findMany.mockResolvedValue([{ id: 'e2', userId: 'u2' }]);
      tx.exitCase = { findMany: jest.fn().mockResolvedValue([]) };
      await service.notifySystem(context, ['u2'], 'reminder.offer_expiring', target, { subject: 'Offer expiring', html: '<p>x</p>' });
      expect(tx.userNotification.create).toHaveBeenCalledTimes(1);
      expect(email.send).toHaveBeenCalledTimes(1);
    });

    it('no-ops on an empty recipient list', async () => {
      await service.notifySystem(context, [], 'reminder.offer_expiring', target, { subject: 's', html: 'h' });
      expect(tenantPrisma.forTenant).not.toHaveBeenCalled();
    });
  });

  describe('notify: approval-template render branch', () => {
    let tx: {
      setting: { findMany: jest.Mock };
      user: { findMany: jest.Mock; findUnique: jest.Mock };
      employee: { findMany: jest.Mock };
      userNotification: { create: jest.Mock };
      userNotificationPreference: { findMany: jest.Mock };
      approvalEmailTemplate: { findFirst: jest.Mock };
    };
    // Hostile actorName exercises the HTML-escape path; contextText/subjectLabel are plain.
    const approvalTarget = {
      entityType: 'requisition',
      entityId: 'req1',
      contextText: 'Senior Engineer req',
      linkPath: '/requisitions/req1',
      subjectLabel: 'REQ-1042',
    };

    beforeEach(() => {
      // The link base comes from FRONTEND_URL; a developer's apps/api/.env (loaded on import) must not change it here.
      process.env.FRONTEND_URL = 'http://localhost:3000';
      tx = {
        setting: { findMany: jest.fn().mockResolvedValue([]) },
        user: { findMany: jest.fn().mockResolvedValue([{ id: 'u2', email: 'u2@x.test', name: 'U Two', notificationDigest: 'immediate' }]), findUnique: jest.fn().mockResolvedValue({ name: '<b>Actor</b>' }) },
        employee: { findMany: jest.fn().mockResolvedValue([]) },
        userNotification: { create: jest.fn() },
        userNotificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
        approvalEmailTemplate: { findFirst: jest.fn() },
      };
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn(tx));
    });

    it('renders the org template when enabled: vars substituted, subject plain text, body HTML-escaped', async () => {
      tx.approvalEmailTemplate.findFirst.mockResolvedValue({
        subject: '[{{subjectLabel}}] Action needed from {{actorName}}',
        body: '<p>{{actorName}} requests approval for {{subjectLabel}}: {{contextText}}</p><p><a href="{{link}}">Review</a></p>',
        enabled: true,
      });

      await service.notify(context, 'u1', ['u2'], 'approval.requested', approvalTarget);

      expect(tx.approvalEmailTemplate.findFirst).toHaveBeenCalledWith({
        where: { organizationId: 'org-1', eventType: 'approval.requested' },
      });
      const [[sendArg]] = email.send.mock.calls;
      // subject is plain text -- NOT escaped
      expect(sendArg.subject).toBe('[REQ-1042] Action needed from <b>Actor</b>');
      // body substitution is HTML-escaped
      expect(sendArg.html).toContain('&lt;b&gt;Actor&lt;/b&gt; requests approval for REQ-1042: Senior Engineer req');
      expect(sendArg.html).not.toContain('<b>Actor</b>');
      expect(sendArg.html).toContain('http://localhost:3000/requisitions/req1');
      expect(sendArg.html).toContain('Manage your notification emails'); // shared shell/footer reused
    });

    it('falls back to the generic render (fallback path/output unchanged) when no template exists for the event', async () => {
      tx.approvalEmailTemplate.findFirst.mockResolvedValue(null);

      await service.notify(context, 'u1', ['u2'], 'approval.requested', approvalTarget);

      const [[sendArg]] = email.send.mock.calls;
      expect(sendArg.subject).toBe('<b>Actor</b> — A request needs your approval');
      expect(sendArg.html).toContain('Senior Engineer req');
    });

    it('falls back to the generic render when the org template is disabled', async () => {
      tx.approvalEmailTemplate.findFirst.mockResolvedValue({ subject: 'x {{actorName}}', body: 'y', enabled: false });

      await service.notify(context, 'u1', ['u2'], 'approval.requested', approvalTarget);

      const [[sendArg]] = email.send.mock.calls;
      expect(sendArg.subject).toBe('<b>Actor</b> — A request needs your approval');
    });

    it('never queries the template for a non-approval type, and uses the generic render', async () => {
      await service.notify(context, 'u1', ['u2'], 'mention', approvalTarget);

      expect(tx.approvalEmailTemplate.findFirst).not.toHaveBeenCalled();
      const [[sendArg]] = email.send.mock.calls;
      expect(sendArg.subject).toBe('<b>Actor</b> — You are @mentioned in feedback');
    });
  });

  describe('markRead', () => {
    it('scopes the update to the recipient (a user cannot mark a colleague\'s notification read)', async () => {
      const updateMany = jest.fn().mockResolvedValue({ count: 1 });
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn({ userNotification: { updateMany } }));

      await service.markRead(context, 'user-2', 'notif-1');

      expect(updateMany).toHaveBeenCalledWith({ where: { id: 'notif-1', recipientUserId: 'user-2', readAt: null }, data: { readAt: expect.any(Date) } });
    });
  });

  describe('unreadCount', () => {
    it('counts only the recipient\'s unread notifications', async () => {
      const count = jest.fn().mockResolvedValue(3);
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn({ userNotification: { count } }));

      expect(await service.unreadCount(context, 'user-2')).toEqual({ count: 3 });
      expect(count).toHaveBeenCalledWith({ where: { recipientUserId: 'user-2', readAt: null } });
    });
  });

  describe('email preferences', () => {
    let tx: { userNotificationPreference: { findMany: jest.Mock; findUnique: jest.Mock; upsert: jest.Mock; deleteMany: jest.Mock } };
    const ctx = context;

    beforeEach(() => {
      tx = { userNotificationPreference: { findMany: jest.fn(), findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn(), deleteMany: jest.fn() } };
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn(tx));
    });

    it('getPreferences defaults every type to ON when no rows', async () => {
      tx.userNotificationPreference.findMany.mockResolvedValue([]);
      const prefs = await service.getPreferences(ctx, 'u1');
      expect(prefs).toHaveLength(NOTIFICATION_TYPES.length);
      expect(prefs.every((p) => p.emailEnabled)).toBe(true);
    });

    it('getPreferences reflects an opt-out row', async () => {
      tx.userNotificationPreference.findMany.mockResolvedValue([{ type: 'assigned', emailEnabled: false }]);
      const prefs = await service.getPreferences(ctx, 'u1');
      expect(prefs.find((p) => p.type === 'assigned')?.emailEnabled).toBe(false);
    });

    it('setPreference(false) upserts, (true) deletes', async () => {
      await service.setPreference(ctx, 'u1', 'assigned', false);
      expect(tx.userNotificationPreference.upsert).toHaveBeenCalled();
      await service.setPreference(ctx, 'u1', 'assigned', true);
      expect(tx.userNotificationPreference.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ userId: 'u1', type: 'assigned' }) }),
      );
    });

    it('T2-E 52: push per kind defaults to on for approvals and off for the rest; a push choice keeps the row, email kept', async () => {
      tx.userNotificationPreference.findMany.mockResolvedValue([]);
      const prefs = await service.getPreferences(ctx, 'u1');
      expect(prefs.find((p) => p.type === 'approval.requested')?.pushEnabled).toBe(true);
      expect(prefs.find((p) => p.type === 'assigned')?.pushEnabled).toBe(false);
      await service.setPreference(ctx, 'u1', 'assigned', undefined, true);
      expect(tx.userNotificationPreference.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ emailEnabled: true, pushEnabled: true }) }));
      // Back to the default for the kind (off for assignments) and email on: no row.
      tx.userNotificationPreference.findUnique.mockResolvedValue({ emailEnabled: true, pushEnabled: true });
      await service.setPreference(ctx, 'u1', 'assigned', undefined, false);
      expect(tx.userNotificationPreference.deleteMany).toHaveBeenCalled();
    });

    it('negative: a change that names neither email nor push is refused', async () => {
      await expect(service.setPreference(ctx, 'u1', 'assigned')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('setPreference rejects an unknown type', async () => {
      await expect(service.setPreference(ctx, 'u1', 'bogus', false)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('digest mode', () => {
    const ctx = { organizationId: 'org-1', isSuperAdmin: false } as any;

    it('getDigestMode returns the stored mode, defaulting to immediate', async () => {
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn({ user: { findUnique: jest.fn().mockResolvedValue({ notificationDigest: 'daily' }) } }));
      expect(await service.getDigestMode(ctx, 'u1')).toEqual({ mode: 'daily' });

      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn({ user: { findUnique: jest.fn().mockResolvedValue(null) } }));
      expect(await service.getDigestMode(ctx, 'u1')).toEqual({ mode: 'immediate' });
    });

    it('setDigestMode updates a valid mode and rejects an invalid one', async () => {
      const update = jest.fn();
      tenantPrisma.forTenant.mockImplementation((_c, fn) => fn({ user: { update } }));
      expect(await service.setDigestMode(ctx, 'u1', 'daily')).toEqual({ mode: 'daily' });
      expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'u1' }, data: { notificationDigest: 'daily' } }));

      await expect(service.setDigestMode(ctx, 'u1', 'bogus')).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
