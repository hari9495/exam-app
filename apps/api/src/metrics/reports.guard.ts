import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService, TenantPrismaService, resolvePermissionGrants } from '@exam-platform/shared';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { REPORT_SCOPE_KEYS } from './report-rules';

type RequestUser = Parameters<PermissionsGuard['checkMfa']>[0] & { actingSuperAdmin?: boolean };

/**
 * Part 5 verify MUST 1: the report routes declare no keys (a custom object's view key is the company's own), so
 * PermissionsGuard alone would skip the two-step floor and the salary re-check. This guard runs both on the source keys
 * the person holds: built-in report keys and the company's object view keys. The service still checks each source.
 */
@Injectable()
export class ReportsGuard implements CanActivate {
  private readonly guard: PermissionsGuard;

  constructor(reflector: Reflector, private readonly prisma: PrismaService, private readonly tenantPrisma: TenantPrismaService) {
    this.guard = new PermissionsGuard(reflector, prisma, tenantPrisma);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest().user as RequestUser | undefined;
    if (!user) throw new ForbiddenException('Not authenticated');
    const org = user.organizationId ?? null;
    const objectKeys = org
      ? (
          await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) =>
            tx.customObject.findMany({ where: { organizationId: org, status: 'active', publishedVersion: { not: null }, scopeModel: { not: 'restricted' } }, select: { key: true } }),
          )
        ).map((o) => `obj.${o.key}.view`)
      : [];
    const all = [...REPORT_SCOPE_KEYS, ...objectKeys];
    const held = user.actingSuperAdmin
      ? new Set(all)
      : await resolvePermissionGrants(this.prisma, this.tenantPrisma, { role: user.role, organizationId: org, permissionProfileId: user.permissionProfileId, userId: user.userId ?? null }, all);
    // A System Admin reads every object (reports.service viewer), so its object keys count as used.
    const used = all.filter((k) => held.has(k) || (user.role === 'org_admin' && objectKeys.includes(k)));
    await this.guard.checkMfa(user, used, false);
    await this.guard.checkSalaryRecheck(user, used);
    return true;
  }
}
