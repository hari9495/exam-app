import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService, TenantPrismaService, resolvePermissionGrants } from '@exam-platform/shared';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { OBJECT_ACTIONS, objectKey } from './object-rules';

// Record, file, view, pick and import routes check obj.<key>.* in the service, so they declare no keys and
// PermissionsGuard returned before its two-step and salary floors. This runs those floors on the obj keys the person holds.
@Injectable()
export class ObjectSessionGuard implements CanActivate {
  private readonly permissions: PermissionsGuard;

  constructor(reflector: Reflector, private readonly prisma: PrismaService, private readonly tenantPrisma: TenantPrismaService) {
    this.permissions = new PermissionsGuard(reflector, prisma, tenantPrisma);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user) throw new ForbiddenException('Not authenticated');
    const key = typeof req.params?.key === 'string' ? req.params.key.slice(0, 40) : '';
    const candidates = key ? OBJECT_ACTIONS.map((a) => objectKey(key, a)) : [];
    const held = candidates.length && !user.actingSuperAdmin
      ? [...(await resolvePermissionGrants(this.prisma, this.tenantPrisma, { role: user.role, organizationId: user.organizationId ?? null, permissionProfileId: user.permissionProfileId, userId: user.userId ?? null }, candidates))]
      : [];
    await this.permissions.checkMfa(user, held, false);
    await this.permissions.checkSalaryRecheck(user, held);
    return true;
  }
}
