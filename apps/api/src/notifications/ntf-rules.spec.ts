import { BadRequestException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';
import { NOTIFICATION_TYPES, isMandatory, isUrgent } from './notification-types';
import { localHm, pushDefault } from './push-rules';

// W-021: YX-NTF-05 (mandatory kinds can't be switched off) and YX-NTF-06 (quiet hours in the recipient's own time zone;
// only urgent kinds ignore them). Positive and negative.
const ctx = { organizationId: 'org-1', isSuperAdmin: false } as never;

describe('YX-NTF-05 mandatory notification kinds', () => {
  let tx: Record<string, Record<string, jest.Mock>>;
  let svc: NotificationsService;
  let email: { send: jest.Mock };
  beforeEach(() => {
    tx = {
      setting: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn(), findUnique: jest.fn().mockResolvedValue({ name: 'A' }) },
      employee: { findMany: jest.fn().mockResolvedValue([]) },
      userNotification: { create: jest.fn() },
      userNotificationPreference: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
      approvalEmailTemplate: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    email = { send: jest.fn().mockResolvedValue({ success: true }) };
    svc = new NotificationsService({ forTenant: jest.fn((_c, fn) => fn(tx)) } as never, email as never);
  });

  it('the catalogue marks the policy, case, speak-up, accident and bank-change notices mandatory; a mention is not', () => {
    expect(['helpdesk.policy.to_acknowledge', 'helpdesk.case.update', 'helpdesk.speakup.received', 'helpdesk.accident.reported', 'security.bank_change.applied'].every(isMandatory)).toBe(true);
    expect(isMandatory('mention')).toBe(false);
    expect(pushDefault('helpdesk.case.update')).toBe(true);
  });

  it('preferences show a mandatory kind as on and flagged, even with an old opt-out row', async () => {
    tx.userNotificationPreference.findMany.mockResolvedValue([{ type: 'helpdesk.case.update', emailEnabled: false, pushEnabled: false }, { type: 'mention', emailEnabled: false, pushEnabled: null }]);
    const prefs = await svc.getPreferences(ctx, 'u1');
    expect(prefs.find((p) => p.type === 'helpdesk.case.update')).toEqual(expect.objectContaining({ emailEnabled: true, pushEnabled: true, mandatory: true }));
    expect(prefs.find((p) => p.type === 'mention')).toEqual(expect.objectContaining({ emailEnabled: false }));
    expect(prefs.find((p) => p.type === 'mention')).not.toHaveProperty('mandatory');
    expect(prefs).toHaveLength(NOTIFICATION_TYPES.length);
  });

  it('negative: switching a mandatory kind off is refused and nothing is stored', async () => {
    await expect(svc.setPreference(ctx, 'u1', 'helpdesk.policy.to_acknowledge', false)).rejects.toThrow(BadRequestException);
    await expect(svc.setPreference(ctx, 'u1', 'helpdesk.policy.to_acknowledge', undefined, false)).rejects.toThrow("can't be switched off");
    expect(tx.userNotificationPreference.upsert).not.toHaveBeenCalled();
    await svc.setPreference(ctx, 'u1', 'mention', false);
    expect(tx.userNotificationPreference.upsert).toHaveBeenCalled();
  });

  it('a mandatory kind is emailed at once despite an opt-out row and a daily or off cadence; an ordinary kind is not', async () => {
    tx.user.findMany.mockResolvedValue([
      { id: 'u2', email: 'u2@x.test', name: 'B', notificationDigest: 'daily' },
      { id: 'u3', email: 'u3@x.test', name: 'C', notificationDigest: 'off' },
    ]);
    tx.userNotificationPreference.findMany.mockResolvedValue([{ type: 'helpdesk.case.update', emailEnabled: false }, { type: 'mention', emailEnabled: false }]);
    const target = { entityType: 'case', entityId: 'k1', contextText: null, linkPath: '/yx/cases/k1' };
    await svc.notify(ctx, 'u1', ['u2', 'u3'], 'helpdesk.case.update', target);
    expect(email.send).toHaveBeenCalledTimes(2);
    email.send.mockClear();
    await svc.notify(ctx, 'u1', ['u2', 'u3'], 'mention', target);
    expect(email.send).not.toHaveBeenCalled();
  });
});

describe('YX-NTF-06 quiet hours per recipient time zone; urgent kinds bypass', () => {
  const env = { ...process.env };
  let sent: string[];
  let tx: Record<string, Record<string, jest.Mock>>;
  let svc: PushService;
  const users = [
    { id: 'in', pushPaused: false, pushQuietFrom: '21:00', pushQuietTo: '08:00', timeZone: 'Asia/Kolkata' },
    { id: 'uk', pushPaused: false, pushQuietFrom: '21:00', pushQuietTo: '08:00', timeZone: 'Europe/London' },
    { id: 'none', pushPaused: false, pushQuietFrom: '21:00', pushQuietTo: '08:00', timeZone: null },
    { id: 'paused', pushPaused: true, pushQuietFrom: '09:00', pushQuietTo: '09:00', timeZone: 'Asia/Kolkata' },
  ];
  beforeEach(() => {
    Object.assign(process.env, { WEB_PUSH_PUBLIC_KEY: 'pub', WEB_PUSH_PRIVATE_KEY: 'priv', WEB_PUSH_SUBJECT: 'mailto:ops@x.test' });
    sent = [];
    PushService.transport = { sendNotification: jest.fn(async (s: { endpoint: string }) => { sent.push(s.endpoint); return {} as never; }) } as never;
    tx = {
      setting: { findMany: jest.fn().mockResolvedValue([{ id: 's', scopeType: 'tenant', scopeId: 'org-1', value: 'on', validFrom: null }]) },
      user: { findMany: jest.fn(async (a: { where: { id: { in: string[] } } }) => users.filter((u) => a.where.id.in.includes(u.id))) },
      userNotificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
      pushSubscription: { findMany: jest.fn().mockResolvedValue(users.map((u) => ({ id: `s-${u.id}`, userId: u.id, endpoint: u.id, p256dh: 'k', auth: 'a' }))), deleteMany: jest.fn(), updateMany: jest.fn() },
    };
    svc = new PushService({ forTenant: jest.fn((_c, fn) => fn(tx)) } as never);
  });
  afterEach(() => { process.env = { ...env }; });

  it('reads the time in the recipient\'s zone; India time when unset or unknown', () => {
    const at = new Date('2026-12-11T17:00:00Z');
    expect(localHm(at, 'Asia/Kolkata')).toBe('22:30');
    expect(localHm(at, 'Europe/London')).toBe('17:00');
    expect(localHm(at, null)).toBe('22:30');
    expect(localHm(at, 'Not/AZone')).toBe('22:30');
  });

  it('at 22:30 India time an approval reaches London (17:00) but not India or an unset zone, nor a paused person', async () => {
    await svc.send(ctx, users.map((u) => u.id), 'workflow.approval.needed', '/yx/approvals', new Date('2026-12-11T17:00:00Z'));
    expect(sent).toEqual(['uk']);
  });

  it('an urgent kind ignores quiet hours (a walk-in visitor at 22:30 India time); Pause push still holds for a non-mandatory one', async () => {
    expect(isUrgent('visitor.walkin.approval.host')).toBe(true);
    await svc.send(ctx, users.map((u) => u.id), 'visitor.walkin.approval.host', '/yx/visitors', new Date('2026-12-11T17:00:00Z'));
    expect(sent.sort()).toEqual(['in', 'none', 'uk']);
  });

  it('a mandatory and urgent kind reaches everyone, paused or in quiet hours; a per-kind opt-out is ignored', async () => {
    tx.userNotificationPreference.findMany.mockResolvedValue([{ userId: 'uk', pushEnabled: false }]);
    await svc.send(ctx, users.map((u) => u.id), 'security.bank_change.applied', '/yx/me/pay', new Date('2026-12-11T17:00:00Z'));
    expect(sent.sort()).toEqual(['in', 'none', 'paused', 'uk']);
  });

  it('negative: an ordinary kind the person switched off is not pushed, even outside quiet hours', async () => {
    tx.userNotificationPreference.findMany.mockResolvedValue([{ userId: 'uk', pushEnabled: false }]);
    await svc.send(ctx, ['uk'], 'workflow.approval.needed', '/yx/approvals', new Date('2026-12-11T12:00:00Z'));
    expect(sent).toEqual([]);
  });
});
