import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { AuditService, PrismaService, TenantContext, TenantPrismaService, resolvePermissionGrants } from '@exam-platform/shared';
import { Prisma } from '@prisma/client';
import { WebhooksService } from '../webhooks/webhooks.service';
import { legacyIsOff, legacyOffOn } from '../public-api/legacy-key';

/** What a key may read through the public API, and the key the person making it must hold for each (least privilege). */
export const API_KEY_SCOPES = ['candidates.read', 'exams.read', 'invitations.read'] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];
export const SCOPE_NEEDS: Record<ApiKeyScope, string> = { 'candidates.read': 'candidate:manage', 'exams.read': 'exam:manage', 'invitations.read': 'exam:manage' };
/** Custom objects part 3: a key may read (view), add (create) or change (edit) one object's records through the public API. */
export const OBJECT_API_SCOPE = /^obj\.[a-z][a-z0-9_]{1,39}\.(view|create|edit)$/;
export const isKeyScope = (s: string) => (API_KEY_SCOPES as readonly string[]).includes(s) || OBJECT_API_SCOPE.test(s);
/** How long a key may live: no key lives for ever (a year at most). */
export const API_KEY_DAYS = [30, 90, 180, 365] as const;
/** Active keys a company may hold at once. */
export const MAX_ACTIVE_KEYS = 20;

export interface Maker {
  userId: string;
  role: string;
  permissionProfileId: string | null;
}

const hashOf = (key: string) => createHash('sha256').update(key).digest('hex');
/** A new key: 'yx_live_' and 43 url-safe characters (256 random bits); its first 14 characters are the shown prefix. */
export function newKey() {
  const key = `yx_live_${randomBytes(32).toString('base64url')}`;
  return { key, prefix: key.slice(0, 14), keyHash: hashOf(key) };
}
const DAY = 86_400_000;

/**
 * Platform tools group 7 part 1 (PLT-15 Developers): named company API keys and the company webhook's deliveries.
 * A key is shown once; only its hash and prefix are kept. Making, rotating and revoking are audited; a key carries only
 * scopes the person making it holds the matching key for. The older single company key (organizations) is listed too.
 */
@Injectable()
export class DevelopersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly webhooks: WebhooksService,
  ) {}

  private org(ctx: TenantContext) {
    if (!ctx.organizationId) throw new BadRequestException('No organization context for this account');
    return ctx.organizationId;
  }

  async listKeys(ctx: TenantContext) {
    const organizationId = this.org(ctx);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const rows = await tx.apiKey.findMany({ where: { organizationId }, orderBy: { createdAt: 'desc' }, take: 200 });
      const users = new Map((await tx.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => (r.createdBy ? [r.createdBy] : [])))] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u.name || u.email]));
      const now = Date.now();
      const keys = rows.map((r) => ({
        id: r.id,
        name: r.name,
        prefix: r.prefix,
        scopes: r.scopes,
        expiresAt: r.expiresAt.toISOString(),
        lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        createdBy: r.createdBy ? (users.get(r.createdBy) ?? null) : null,
        status: r.revokedAt ? ('revoked' as const) : r.expiresAt.getTime() <= now ? ('expired' as const) : ('active' as const),
      }));
      const legacy = await tx.organization.findUnique({ where: { id: organizationId }, select: { apiKeyPrefix: true, apiKeyCreatedAt: true, apiKeyHash: true } });
      // Answer 3048: the day the older key stops working, and whether that day has come.
      const offOn = await legacyOffOn(this.tenantPrisma);
      // Each live object the API serves gives three scopes (read, add, change), named after the object.
      const objects = await tx.customObject.findMany({ where: { organizationId, status: 'active', scopeModel: { not: 'restricted' } }, orderBy: { label: 'asc' }, select: { key: true, pluralLabel: true } });
      const acts = [['view', 'read'], ['create', 'add'], ['edit', 'change']] as const;
      const objectScopes = objects.flatMap((o) => acts.map(([a, word]) => ({ value: `obj.${o.key}.${a}`, label: `${o.pluralLabel}: ${word}` })));
      return { keys, legacy: legacy?.apiKeyHash ? { prefix: legacy.apiKeyPrefix, createdAt: legacy.apiKeyCreatedAt?.toISOString() ?? null, offOn, off: legacyIsOff(offOn) } : null, scopes: [...API_KEY_SCOPES, ...objectScopes.map((s) => s.value)], labels: Object.fromEntries(objectScopes.map((s) => [s.value, s.label])), days: API_KEY_DAYS };
    });
  }

  /** The scopes this person may put on a key: those whose matching key they hold. */
  private async allowed(ctx: TenantContext, maker: Maker, wanted: readonly string[] = []): Promise<Set<string>> {
    const objectScopes = wanted.filter((s) => OBJECT_API_SCOPE.test(s));
    const held = await resolvePermissionGrants(this.prisma, this.tenantPrisma, { role: maker.role, organizationId: ctx.organizationId ?? null, permissionProfileId: maker.permissionProfileId, userId: maker.userId }, [...new Set(Object.values(SCOPE_NEEDS))]);
    // Security review (part 3): an object scope reads and writes records company-wide with no place limit, so only a
    // System Admin (who defines objects) may put one on a key, never a holder of a place-scoped object key.
    return new Set([...API_KEY_SCOPES.filter((s) => held.has(SCOPE_NEEDS[s])), ...objectScopes.filter(() => maker.role === 'org_admin')]);
  }

  /** Object scopes name a live object that the API serves (restricted objects are members-only, never the API). */
  private async checkObjects(ctx: TenantContext, scopes: readonly string[]) {
    const keys = [...new Set(scopes.filter((s) => OBJECT_API_SCOPE.test(s)).map((s) => s.split('.')[1]))];
    if (!keys.length) return;
    const found = await this.tenantPrisma.forTenant(ctx, (tx) => tx.customObject.findMany({ where: { organizationId: this.org(ctx), key: { in: keys }, status: 'active', scopeModel: { not: 'restricted' } }, select: { key: true } }));
    const missing = keys.filter((k) => !found.some((f) => f.key === k));
    if (missing.length) throw new BadRequestException(`No live object the API can serve: ${missing.join(', ')}.`);
  }

  async createKey(ctx: TenantContext, maker: Maker, dto: { name: string; scopes: string[]; days: number }) {
    const organizationId = this.org(ctx);
    if (dto.scopes.some((s) => !isKeyScope(s))) throw new BadRequestException('A scope is not one a key may carry.');
    await this.checkObjects(ctx, dto.scopes);
    const allowed = await this.allowed(ctx, maker, dto.scopes);
    const beyond = dto.scopes.filter((s) => !allowed.has(s));
    if (beyond.length) throw new ForbiddenException(`You cannot give a key more than you hold: ${beyond.join(', ')}.`);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const active = await tx.apiKey.count({ where: { organizationId, revokedAt: null, expiresAt: { gt: new Date() } } });
      if (active >= MAX_ACTIVE_KEYS) throw new ConflictException(`Your company already has ${MAX_ACTIVE_KEYS} active keys. Revoke one first.`);
      const k = newKey();
      const row = await tx.apiKey.create({ data: { organizationId, name: dto.name, prefix: k.prefix, keyHash: k.keyHash, scopes: [...new Set(dto.scopes)], expiresAt: new Date(Date.now() + dto.days * DAY), createdBy: maker.userId } });
      await AuditService.recordIn(tx, ctx, { actorUserId: maker.userId, action: 'integration.api_key.created', entityType: 'api_key', entityId: row.id, metadata: { name: row.name, prefix: row.prefix, scopes: row.scopes, expiresAt: row.expiresAt.toISOString() } });
      return { id: row.id, key: k.key, prefix: k.prefix, name: row.name, expiresAt: row.expiresAt.toISOString() };
    });
  }

  /** A new key with the same name, scopes and length of life replaces this one, which stops at once. */
  async rotateKey(ctx: TenantContext, maker: Maker, id: string) {
    const organizationId = this.org(ctx);
    const before = await this.tenantPrisma.forTenant(ctx, (tx) => tx.apiKey.findFirst({ where: { id, organizationId }, select: { scopes: true } }));
    const allowed = await this.allowed(ctx, maker, before?.scopes ?? []);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const old = await tx.apiKey.findFirst({ where: { id, organizationId } });
      if (!old) throw new NotFoundException('No such API key.');
      if (old.revokedAt || old.expiresAt.getTime() <= Date.now()) throw new ConflictException('This key no longer works; create a new one instead.');
      const beyond = old.scopes.filter((s) => !allowed.has(s));
      if (beyond.length) throw new ForbiddenException(`You cannot rotate a key with more than you hold: ${beyond.join(', ')}.`);
      const life = Math.max(DAY, old.expiresAt.getTime() - old.createdAt.getTime());
      const k = newKey();
      await tx.apiKey.update({ where: { id: old.id }, data: { revokedAt: new Date(), revokedBy: maker.userId } });
      const row = await tx.apiKey.create({ data: { organizationId, name: old.name, prefix: k.prefix, keyHash: k.keyHash, scopes: old.scopes, expiresAt: new Date(Date.now() + life), createdBy: maker.userId, rotatedFrom: old.id } });
      await this.carryCaps(tx, organizationId, old.id, row.id, maker.userId);
      await AuditService.recordIn(tx, ctx, { actorUserId: maker.userId, action: 'integration.api_key.rotated', entityType: 'api_key', entityId: row.id, metadata: { from: old.id, oldPrefix: old.prefix, prefix: row.prefix, name: row.name } });
      return { id: row.id, key: k.key, prefix: k.prefix, name: row.name, expiresAt: row.expiresAt.toISOString() };
    });
  }

  /**
   * Security review (part 3): the new key keeps the old key's field access caps. Each cap is applied again for the new
   * audience as a closing from the key's full reach (an applied change carries it, as every cap must).
   */
  private async carryCaps(tx: Prisma.TransactionClient, organizationId: string, from: string, to: string, userId: string) {
    const caps = await tx.fieldAccessRule.findMany({ where: { organizationId, audience: `apikey:${from}` } });
    for (const cap of caps) {
      const now = new Date();
      const change = await tx.fieldAccessChange.create({ data: { organizationId, fieldSource: cap.fieldSource, fieldKey: cap.fieldKey, audience: `apikey:${to}`, fromLevel: 'edit', fromReach: 'company', toLevel: cap.level, toReach: cap.reach, reason: 'Kept when the API key was rotated.', status: 'applied', raisedBy: userId, raisedAt: now, decidedBy: userId, decidedAt: now } });
      await tx.fieldAccessRule.create({ data: { organizationId, fieldSource: cap.fieldSource, fieldKey: cap.fieldKey, audience: `apikey:${to}`, level: cap.level, reach: cap.reach, updatedBy: userId, changeId: change.id } });
    }
  }

  async revokeKey(ctx: TenantContext, userId: string, id: string) {
    const organizationId = this.org(ctx);
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      const old = await tx.apiKey.findFirst({ where: { id, organizationId } });
      if (!old) throw new NotFoundException('No such API key.');
      if (old.revokedAt) throw new ConflictException('This key is already revoked.');
      await tx.apiKey.update({ where: { id: old.id }, data: { revokedAt: new Date(), revokedBy: userId } });
      // The key's own field access caps go with it (owner function: the app may not delete caps; revoked keys only).
      await tx.$queryRaw`SELECT drop_api_key_caps(${organizationId}::uuid, ${old.id}::uuid) AS n`;
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'integration.api_key.revoked', entityType: 'api_key', entityId: old.id, metadata: { name: old.name, prefix: old.prefix } });
      return { revoked: true };
    });
  }

  /** Sends a failed delivery again to the company webhook (signed afresh, same delivery id, so a receiver can drop repeats). */
  async replayDelivery(ctx: TenantContext, userId: string, id: string) {
    const organizationId = this.org(ctx);
    const row = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const d = await tx.webhookDelivery.findFirst({ where: { id, organizationId }, select: { id: true, status: true, eventType: true } });
      if (!d) throw new NotFoundException('No such delivery.');
      if (d.status !== 'failed') throw new ConflictException('Only a failed delivery can be sent again.');
      const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { webhookUrl: true } });
      if (!org?.webhookUrl) throw new ConflictException('Set a webhook address first.');
      await tx.webhookDelivery.update({ where: { id: d.id }, data: { status: 'pending' } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'integration.webhook.replayed', entityType: 'webhook_delivery', entityId: d.id, metadata: { eventType: d.eventType } });
      return d;
    });
    await this.webhooks.send(row.id);
    return { queued: true };
  }

  /** A test event to the company webhook, so the receiver can check the signature. */
  async sendTest(ctx: TenantContext, userId: string) {
    const organizationId = this.org(ctx);
    const d = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { webhookUrl: true, webhookSecretEncrypted: true } });
      if (!org?.webhookUrl) throw new ConflictException('Set a webhook address first.');
      if (!org.webhookSecretEncrypted) throw new ConflictException('Make a signing secret first.');
      const row = await tx.webhookDelivery.create({ data: { organizationId, eventType: 'webhook.test', payloadJson: JSON.stringify({ event: 'webhook.test', sentAt: new Date().toISOString() }), status: 'pending' } });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'integration.webhook.tested', entityType: 'webhook_delivery', entityId: row.id });
      return row;
    });
    await this.webhooks.send(d.id, 1);
    return { queued: true, id: d.id };
  }
}
