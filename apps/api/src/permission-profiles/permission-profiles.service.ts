import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PAY_ACCESS_ROLE, REPORTS_READ_ROLE } from '../access/role-templates';
import { Prisma, PermissionProfile } from '@prisma/client';
import {
  PrismaService,
  TenantPrismaService,
  TenantContext,
  AuditService,
  UserFieldPermissionConfig,
  parseUserFieldPermissions,
  validateUserFieldPermissions,
  holdsConfidential,
} from '@exam-platform/shared';
import { assignablePermissions, isAssignableKey, AssignablePermission } from '../rbac/assignable-permissions';
import { UpsertPermissionProfileDto, UpdatePermissionProfileDto } from './dto/upsert-permission-profile.dto';

export interface PermissionProfileDto {
  id: string;
  organizationId: string;
  name: string;
  permissions: string[];
  fieldPermissions: UserFieldPermissionConfig;
  assignedUserCount: number;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class PermissionProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
  ) {}

  // The catalog a profile editor may pick from: the global catalog plus, for the company, the keys generated for its
  // live custom objects (item 103: obj.<key>.view / create / edit / delete / special, under the object's name).
  async assignablePermissions(context?: TenantContext): Promise<AssignablePermission[]> {
    return [...(await assignablePermissions(this.prisma)), ...(context ? await this.objectKeys(context) : [])];
  }

  private async objectKeys(context: TenantContext): Promise<AssignablePermission[]> {
    if (!context.organizationId) return [];
    const objects = (await this.tenantPrisma.forTenant(context, (tx) => tx.customObject?.findMany({ where: { organizationId: context.organizationId as string, status: 'active' }, select: { key: true, label: true } }))) ?? [];
    const words: Record<string, string> = { view: 'see records of', create: 'add records to', edit: 'change records of', delete: 'delete records of', special: 'read Special and statutory fields of' };
    return objects.flatMap((o) => Object.entries(words).map(([a, w]) => ({ key: `obj.${o.key}.${a}`, description: `${o.label}: ${w} this object` })));
  }

  async list(context: TenantContext): Promise<PermissionProfileDto[]> {
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const profiles = await tx.permissionProfile.findMany({
        where: { organizationId, archivedAt: null },
        orderBy: { name: 'asc' },
      });
      return Promise.all(
        profiles.map(async (profile) => {
          const assignedUserCount = await tx.user.count({ where: { permissionProfileId: profile.id } });
          return this.toDto(profile, assignedUserCount);
        }),
      );
    });
  }

  async create(context: TenantContext, actorUserId: string, dto: UpsertPermissionProfileDto): Promise<PermissionProfileDto> {
    await this.validatePermissions(dto.permissions, context);
    const fieldPermissions = this.validateFieldPermissions(dto.fieldPermissions);

    let created: PermissionProfile;
    try {
      created = await this.tenantPrisma.forTenant(context, (tx) =>
        tx.permissionProfile.create({
          data: {
            organizationId: context.organizationId as string,
            name: dto.name,
            permissionsJson: JSON.stringify(dto.permissions),
            fieldPermissionsJson: fieldPermissions ? JSON.stringify(fieldPermissions) : null,
            templateChecked: true,
          },
        }),
      );
    } catch (error) {
      throw this.mapDuplicateName(error, dto.name);
    }

    await this.audit.record(context, {
      actorUserId,
      action: 'permission_profile.created',
      entityType: 'permission_profile',
      entityId: created.id,
      metadata: { name: created.name, permissions: dto.permissions },
    });
    return this.toDto(created, 0);
  }

  async update(context: TenantContext, actorUserId: string, id: string, dto: UpdatePermissionProfileDto): Promise<PermissionProfileDto> {
    if (dto.permissions !== undefined) {
      await this.validatePermissions(dto.permissions, context);
    }
    const fieldPermissions = dto.fieldPermissions !== undefined ? this.validateFieldPermissions(dto.fieldPermissions) : undefined;

    let result: { row: PermissionProfile; assignedUserCount: number };
    try {
      result = await this.tenantPrisma.forTenant(context, async (tx) => {
        const organizationId = context.organizationId as string;
        const existing = await tx.permissionProfile.findFirst({ where: { id, organizationId } });
        if (!existing) throw new NotFoundException(`Permission profile ${id} not found`);
        // P02 §4.6: adding Confidential access to a role people already hold would hand it out without the
        // second admin's approval a grant needs. Make a new role and grant it instead.
        // The role team pay access grants use holds employee.salary.view only, whatever a later edit would add.
        if (dto.permissions !== undefined && existing.templateKey === PAY_ACCESS_ROLE) {
          throw new ConflictException('This role is kept by YukthiX for team pay access that two HR people approve; its permissions cannot be changed.');
        }
        if (dto.permissions !== undefined && existing.templateKey === REPORTS_READ_ROLE) {
          throw new ConflictException('This role is kept by YukthiX for payroll reports access given on request; its permissions cannot be changed.');
        }
        if (dto.permissions !== undefined) {
          const before = new Set(JSON.parse(existing.permissionsJson) as string[]);
          const added = dto.permissions.filter((k) => !before.has(k));
          const held = (await tx.user.count({ where: { permissionProfileId: id } })) + (await tx.roleGrant.count({ where: { organizationId, permissionProfileId: id, status: { in: ['active', 'pending'] } } }));
          if (held && holdsConfidential(added)) {
            throw new ConflictException('People hold this role, so Confidential access cannot be added to it. Create a new role and grant it (another admin approves).');
          }
        }

        const data: Prisma.PermissionProfileUpdateInput = {};
        if (dto.name !== undefined) data.name = dto.name;
        if (dto.permissions !== undefined) {
          data.permissionsJson = JSON.stringify(dto.permissions);
          const same = JSON.stringify([...new Set(dto.permissions)].sort()) === JSON.stringify([...new Set(JSON.parse(existing.permissionsJson) as string[])].sort());
          if (!same) data.templateKey = null;
        }
        // undefined = leave field rules untouched; {} clears them to null (inherit role).
        if (fieldPermissions !== undefined) {
          data.fieldPermissionsJson = Object.keys(fieldPermissions).length ? JSON.stringify(fieldPermissions) : null;
        }
        const row = await tx.permissionProfile.update({ where: { id }, data });
        const assignedUserCount = await tx.user.count({ where: { permissionProfileId: id } });
        return { row, assignedUserCount };
      });
    } catch (error) {
      throw this.mapDuplicateName(error, dto.name);
    }

    await this.audit.record(context, {
      actorUserId,
      action: 'permission_profile.updated',
      entityType: 'permission_profile',
      entityId: id,
      metadata: { name: dto.name, permissions: dto.permissions },
    });
    return this.toDto(result.row, result.assignedUserCount);
  }

  async remove(context: TenantContext, actorUserId: string, id: string): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const organizationId = context.organizationId as string;
      const existing = await tx.permissionProfile.findFirst({ where: { id, organizationId } });
      if (!existing) throw new NotFoundException(`Permission profile ${id} not found`);

      const assignedUserCount = await tx.user.count({ where: { permissionProfileId: id } });
      // Granted roles keep their history (P02 §3): a role ever granted stays.
      if (await tx.roleGrant.count({ where: { organizationId, permissionProfileId: id } })) {
        throw new ConflictException('Cannot delete: this role has been granted in Roles & access. Revoke the grants; the role stays for the record.');
      }
      if (assignedUserCount > 0) {
        // Do NOT cascade/null the assignees -- surface the count and let an admin reassign
        // them first (assignment UI lands in Task 5).
        throw new ConflictException(`Cannot delete: ${assignedUserCount} user(s) are assigned to this profile`);
      }

      await tx.permissionProfile.delete({ where: { id } });
    });

    await this.audit.record(context, {
      actorUserId,
      action: 'permission_profile.deleted',
      entityType: 'permission_profile',
      entityId: id,
    });
    return { success: true };
  }

  // permissions must be a subset of the assignable catalog: reject a non-assignable key (even if
  // it's a real permission) and reject any key the Permission catalog doesn't recognize at all.
  private async validatePermissions(permissions: string[], context?: TenantContext): Promise<void> {
    // Only a profile naming an object key reads the company's objects.
    const catalog = await this.assignablePermissions(permissions.some((k) => k.startsWith('obj.')) ? context : undefined);
    const catalogKeys = new Set(catalog.map((p) => p.key));
    for (const key of permissions) {
      if (!isAssignableKey(key)) {
        throw new BadRequestException(`Permission "${key}" is not assignable to a profile`);
      }
      if (!catalogKeys.has(key)) {
        throw new BadRequestException(`Unknown permission "${key}"`);
      }
    }
  }

  // Delegates to the shared strict validator; re-wraps its Error as a 400.
  private validateFieldPermissions(input: Record<string, unknown> | undefined): UserFieldPermissionConfig | undefined {
    if (input === undefined) return undefined;
    try {
      return validateUserFieldPermissions(input);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  private mapDuplicateName(error: unknown, name: string | undefined): unknown {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return new ConflictException(`A permission profile named "${name}" already exists`);
    }
    return error;
  }

  private toDto(profile: PermissionProfile, assignedUserCount: number): PermissionProfileDto {
    return {
      id: profile.id,
      organizationId: profile.organizationId,
      name: profile.name,
      permissions: JSON.parse(profile.permissionsJson),
      fieldPermissions: parseUserFieldPermissions(profile.fieldPermissionsJson),
      assignedUserCount,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }
}
