import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { NETWORK_NOT_ALLOWED_MESSAGE, TenantPrismaService, ipAllowedForSurface, loadTenantSecurityPolicy } from '@exam-platform/shared';
import { legacyIsOff, legacyOffMessage, legacyOffOn } from './legacy-key';

/**
 * P11 YX-API-12 (US-E-226): a route that writes payroll or statutory data names the scope the company API key must
 * carry ('payroll-write'); a key without it is refused. P03 approvals, maker ≠ checker and period locks still apply.
 */
export const API_SCOPE = 'yx:api-scope';
/** PLT-15: a route (or a whole controller) names the scope a key must carry; read scopes are on the named keys. */
export const RequireApiScope = (scope: 'payroll-write' | 'candidates.read' | 'exams.read' | 'invitations.read') => SetMetadata(API_SCOPE, scope);
/** The older single company key (organizations.api_key_hash) reads everything it always could. */
const LEGACY_READ = ['candidates.read', 'exams.read', 'invitations.read'];

@Injectable()
export class ApiKeyAuthGuard implements CanActivate {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** The day the older company key stops working (answer 3048; a platform setting). */
  protected legacyOffOn(): Promise<string> {
    return legacyOffOn(this.tenantPrisma);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      // Same message as the no-match case below -- don't let callers distinguish
      // "bad format" from "well-formed but wrong key" (see plan's Error Handling section).
      throw new UnauthorizedException('Invalid API key');
    }
    const apiKey = authHeader.slice('Bearer '.length);
    const apiKeyHash = createHash('sha256').update(apiKey).digest('hex');

    // No tenant context exists yet -- resolving which org this key belongs to is
    // exactly what this lookup is for, so it uses the same super-admin-bootstrap
    // pattern established for resolving tenant from an opaque credential elsewhere
    // (e.g. AttemptService.resolveContext() in exam-runtime).
    // PLT-15: a named key first (not revoked, not past its last day), then the older single company key.
    const SUPER = { organizationId: null, isSuperAdmin: true };
    const named = await this.tenantPrisma.forTenant(SUPER, (tx) => tx.apiKey.findUnique({ where: { keyHash: apiKeyHash } }));
    const now = new Date();
    if (named && (named.revokedAt || named.expiresAt <= now)) throw new UnauthorizedException('Invalid API key');
    const organization = await this.tenantPrisma.forTenant(SUPER, (tx) =>
      named ? tx.organization.findUnique({ where: { id: named.organizationId } }) : tx.organization.findFirst({ where: { apiKeyHash } }),
    );
    if (!organization) {
      throw new UnauthorizedException('Invalid API key');
    }
    // Answer 3048: the older single company key is refused from its switch-off day, saying how to move (only a caller
    // holding that key ever sees this).
    if (!named) {
      const offOn = await this.legacyOffOn();
      if (legacyIsOff(offOn)) throw new UnauthorizedException(legacyOffMessage(offOn));
    }
    // The company's API IP allow-list (YX-IAM-09). Checked only after the key matched, so the
    // refusal reveals nothing to a caller without a valid key.
    if (!ipAllowedForSurface(await loadTenantSecurityPolicy(this.tenantPrisma, organization.id), 'api', request.ip)) {
      throw new ForbiddenException(NETWORK_NOT_ALLOWED_MESSAGE);
    }
    const scope: string | undefined =
      (typeof context.getHandler === 'function' ? Reflect.getMetadata(API_SCOPE, context.getHandler()) : undefined) ??
      (typeof context.getClass === 'function' ? Reflect.getMetadata(API_SCOPE, context.getClass()) : undefined);
    const scopes = named ? named.scopes : [...LEGACY_READ, ...(organization.apiKeyScopes ?? [])];
    if (scope && !scopes.includes(scope)) {
      throw new ForbiddenException(`This API key may not do this: it needs the ${scope} scope.`);
    }
    // Last use, at most once a minute per key (no write on every call).
    if (named && (!named.lastUsedAt || now.getTime() - named.lastUsedAt.getTime() > 60_000)) {
      await this.tenantPrisma.forTenant(SUPER, (tx) => tx.apiKey.update({ where: { id: named.id }, data: { lastUsedAt: now } })).catch(() => undefined);
    }
    request.apiKeyOrg = { organizationId: organization.id };
    // Custom objects part 3: routes whose scope depends on the object read the key's id and scopes (older key: no objects).
    request.apiKey = { id: named?.id ?? null, name: named?.name ?? null, scopes };
    return true;
  }
}
