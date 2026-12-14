import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { hasActiveIdentityProvider } from '../auth/identity-providers';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as argon2 from 'argon2';
import { TenantPrismaService, holdsConfidential, revokeStaffSessions } from '@exam-platform/shared';
import { BlobStorageService } from '@exam-platform/shared';
import { TenantContext } from '@exam-platform/shared';
import { CreateUserDto } from './dto/create-user.dto';
import { AccessibilityPrefsDto, UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AuditService } from '@exam-platform/shared';
import { randomBytes } from 'crypto';
import { EmailService } from '../email/email.service';
import { EmailLookService } from '../email/email-look.service';
import { appUrl, inviteEmail, passwordResetEmail, staffInviteEmail, staffPromotionEmail } from '../email/account-emails';
import { ACCOUNT_SETUP_EXPIRY_HOURS, PASSWORD_RESET_EXPIRY_MINUTES, issuePasswordToken } from '../auth/password-tokens';
import { QuotaService } from '../billing/quota.service';
import { SuperAdminEmailDto } from './dto/super-admin-email.dto';
import { BulkCreateUsersDto } from './dto/bulk-create-users.dto';
import { resolvePaginationParams, buildPaginatedResponse, PaginatedResponse } from '../common/paginated-response';
import { PasswordPolicyService } from '../auth/password-policy.service';
import { securityChangeEmail } from '../email/account-emails';
import { assertAnotherSystemAdmin, SYSTEM_ADMIN_ROLE } from './system-admins';

/**
 * A User record with `passwordHash` (and any other sensitive fields) excluded.
 * This is the only shape UsersService should ever return to callers, since
 * UsersController serializes the return value directly into the HTTP response.
 */
// avatarPath is excluded alongside passwordHash, not because it is secret, but because it is a
// raw path into a PRIVATE blob container: useless to a browser and not ours to hand out. The
// "me" endpoints select it separately and return a signed avatarUrl instead (see ProfileUser).
// emailSignature is excluded here too: it can hold up to 2000 chars of free text and has no
// business being in a staff-list row -- only the "me" endpoints need it (see ProfileUser).
// notificationDigest/lastDigestSentAt are the user's own email-cadence prefs, managed via the
// /notifications/digest endpoints -- not part of the staff-user surface, so kept out of SafeUser.
export type SafeUser = Omit<User, 'passwordHash' | 'avatarPath' | 'emailSignature' | 'notificationDigest' | 'lastDigestSentAt' | 'passwordRecheckPending' | 'passwordChangeRequired' | 'mfaEnrolmentDueAt' | 'mobileNumber' | 'mobileVerifiedAt' | 'pendingMobileNumber' | 'pendingMobileSetBy' | 'pendingMobileSetAt' | 'accessibility' | 'pushPaused' | 'pushQuietFrom' | 'pushQuietTo'>;

// The staff pickers advertise "Search staff by name or email", but this filter matched email
// only, so typing a person's NAME silently returned nothing -- the audit-log actor picker looked
// broken even though the user existed. Matches either identifier, case-insensitively (ILIKE via `mode: 'insensitive'`).
function staffSearchWhere(search?: string): Prisma.UserWhereInput {
  const term = search?.trim();
  if (!term) return {};
  return { OR: [{ email: { contains: term, mode: 'insensitive' } }, { name: { contains: term, mode: 'insensitive' } }] };
}

const SAFE_USER_SELECT = {
  id: true,
  organizationId: true,
  email: true,
  name: true,
  role: true,
  status: true,
  managerId: true,
  permissionProfileId: true,
  lastLoginAt: true,
  createdAt: true,
  timeZone: true,
} as const;

// Only the "me" endpoints select avatarPath/emailSignature. avatarPath is mapped to a signed
// avatarUrl before returning; emailSignature can run up to 2000 chars and has no reason to ride
// along on every staff-list row. Neither belongs in SAFE_USER_SELECT.
const PROFILE_USER_SELECT = { ...SAFE_USER_SELECT, avatarPath: true, emailSignature: true, accessibility: true } as const;

/** What the "me" endpoints return: the safe user plus a ready-to-render avatar URL. */
export type ProfileUser = SafeUser & { avatarUrl: string | null; emailSignature: string | null; accessibility: Prisma.JsonValue | null };

const pickAccessibility = (a: AccessibilityPrefsDto) => ({
  contrast: a.contrast,
  textSize: a.textSize,
  textSpacing: a.textSpacing,
  lineHeight: a.lineHeight,
  bigCursor: a.bigCursor,
  reduceMotion: a.reduceMotion,
  strongFocus: a.strongFocus,
  underlineLinks: a.underlineLinks,
});

const ALLOWED_AVATAR_MIME_TYPES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
};
// Smaller than the 2MB org-logo cap: a logo is rendered large on a login page, an avatar is a
// 28px circle. Anything bigger is a photo straight off a phone that we would only downscale.
const MAX_AVATAR_SIZE_BYTES = 1 * 1024 * 1024;

const SUPER_ADMIN_SELECT = { id: true, email: true, createdAt: true } as const;

export type SuperAdminRecord = Pick<User, 'id' | 'email' | 'createdAt'>;


@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
    private readonly jwt: JwtService,
    private readonly emailService: EmailService,
    private readonly blobStorage: BlobStorageService,
    private readonly quota: QuotaService,
    private readonly passwordPolicy: PasswordPolicyService,
    private readonly looks: EmailLookService,
  ) {}

  async create(context: TenantContext, dto: CreateUserDto): Promise<SafeUser> {
    if (!context.organizationId) {
      throw new BadRequestException('A user must be created within an organization');
    }

    // SSO-enabled orgs authenticate staff via SAML, matched by email (see AuthService's
    // ssoExchange) -- passwordHash is never checked for these users, so a caller-supplied
    // password would just be dead weight nobody can use. Force a random, unusable one instead of
    // trusting/requiring the frontend to send one. A chosen password meets the floor
    // (YX-IAM-08); it is checked before the transaction so the breach lookup holds no DB tx open.
    const ssoEnabled = await this.tenantPrisma.forTenant(context, (tx) => hasActiveIdentityProvider(tx, context.organizationId as string));
    let chosen: { passwordHash: string; passwordRecheckPending: boolean };
    if (ssoEnabled) {
      chosen = { passwordHash: await argon2.hash(randomBytes(32).toString('hex')), passwordRecheckPending: false };
    } else if (dto.password) {
      chosen = await this.passwordPolicy.hashNewPassword(dto.password, context.organizationId);
    } else {
      throw new BadRequestException('Password is required');
    }

    const user = await this.tenantPrisma.forTenant(context, async (tx) => {
      // Pre-check, same pattern as bulkCreate below: without it, a duplicate insert throws
      // Prisma's raw P2002 straight out of this method with no exception filter anywhere in
      // the app to translate it, surfacing a generic 500 instead of a clear message (ADO #6847).
      const existing = await tx.user.findFirst({ where: { organizationId: context.organizationId as string, email: dto.email } });
      if (existing) {
        throw new ConflictException('A user with this email already exists in your organization.');
      }

      return tx.user.create({
        data: {
          organizationId: context.organizationId as string,
          email: dto.email,
          name: dto.name,
          passwordHash: chosen.passwordHash,
          passwordRecheckPending: chosen.passwordRecheckPending,
          role: dto.role,
        },
        select: SAFE_USER_SELECT,
      });
    });
    await this.audit.record(context, {
      actorUserId: null,
      action: 'user.created',
      entityType: 'user',
      entityId: user.id,
    });
    await this.warnSoftSeatLimit(context);
    return user;
  }

  // Soft limit: never blocks creating the user; warns + emails admins once per threshold/period.
  // Fired after the create's tx has committed (checkSoftLimit does its own reads + email), and
  // never allowed to fail the create -- a notification hiccup is not the caller's problem.
  private async warnSoftSeatLimit(context: TenantContext): Promise<void> {
    try {
      await this.quota.checkSoftLimit(context, 'seats');
    } catch (error) {
      this.logger.error('Soft seat-limit check failed', error as Error);
    }
  }

  async list(context: TenantContext, filters: { page?: string; pageSize?: string; search?: string; role?: string } = {}): Promise<PaginatedResponse<SafeUser>> {
    const { page, pageSize, skip, take } = resolvePaginationParams(filters.page, filters.pageSize);
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const where = {
        organizationId: context.organizationId,
        ...staffSearchWhere(filters.search),
        ...(filters.role ? { role: filters.role } : {}),
      };
      const [users, total] = await Promise.all([
        tx.user.findMany({ where, select: SAFE_USER_SELECT, orderBy: { createdAt: 'desc' }, skip, take }),
        tx.user.count({ where }),
      ]);
      return buildPaginatedResponse(users, total, page, pageSize);
    });
  }

  async listDirectory(
    context: TenantContext,
    filters: { page?: string; pageSize?: string; search?: string } = {},
  ): Promise<PaginatedResponse<SafeUser & { organizationName: string | null }>> {
    const { page, pageSize, skip, take } = resolvePaginationParams(filters.page, filters.pageSize);
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const where = staffSearchWhere(filters.search);
      const [users, total] = await Promise.all([
        tx.user.findMany({
          where,
          select: { ...SAFE_USER_SELECT, organization: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        tx.user.count({ where }),
      ]);
      const data = users.map(({ organization, ...user }) => ({
        ...user,
        organizationName: organization?.name ?? null,
      }));
      return buildPaginatedResponse(data, total, page, pageSize);
    });
  }

  // Org-scoped teammate list for the pipeline assign/@mention pickers. Unlike listDirectory (a
  // super-admin, cross-org endpoint), this is gated at results:view and returns only the caller's
  // own org's active staff — RLS via forTenant enforces the org scope. No cross-org organizationName.
  async listTeammates(context: TenantContext, filters: { search?: string } = {}): Promise<SafeUser[]> {
    return this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.findMany({
        where: { ...staffSearchWhere(filters.search), status: 'active' },
        select: SAFE_USER_SELECT,
        orderBy: { name: 'asc' },
        take: 200,
      }),
    );
  }

  async getMe(context: TenantContext, userId: string): Promise<ProfileUser> {
    const user = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.findUniqueOrThrow({ where: { id: userId }, select: PROFILE_USER_SELECT }),
    );
    return this.toProfileResponse(user);
  }

  async updateMe(context: TenantContext, userId: string, dto: UpdateProfileDto): Promise<ProfileUser> {
    // Partial update: timeZone/emailSignature are only written when the DTO field was actually
    // sent, so a name-only save (the common case) never clobbers either with undefined/null. An
    // empty string is the caller's explicit "clear" signal and is normalized to null.
    const user = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.timeZone !== undefined ? { timeZone: dto.timeZone || null } : {}),
          ...(dto.emailSignature !== undefined ? { emailSignature: dto.emailSignature || null } : {}),
          // Rebuilt field by field: only the validated keys are stored, never anything else riding on the body.
          ...(dto.accessibility !== undefined ? { accessibility: pickAccessibility(dto.accessibility) } : {}),
        },
        select: PROFILE_USER_SELECT,
      }),
    );
    return this.toProfileResponse(user);
  }

  /**
   * The blob container is private, so a stored avatarPath renders as a broken image if handed
   * to a browser as-is -- the same way org logos silently broke in invitation emails until they
   * were signed. signIfOurs passes a non-blob value (local dev, where storage is unconfigured)
   * through untouched. The path comes from our own row, never from client input.
   */
  private async toProfileResponse(user: SafeUser & { avatarPath: string | null; emailSignature: string | null; accessibility: Prisma.JsonValue | null }): Promise<ProfileUser> {
    const { avatarPath, ...safe } = user;
    return { ...safe, avatarUrl: ((await this.blobStorage.signIfOurs(avatarPath ?? null)) as string | null) ?? null };
  }

  async uploadAvatar(context: TenantContext, userId: string, file: Express.Multer.File): Promise<ProfileUser> {
    if (!file) {
      throw new BadRequestException('Choose an image to upload');
    }
    const extension = ALLOWED_AVATAR_MIME_TYPES[file.mimetype];
    if (!extension) {
      throw new BadRequestException('Profile picture must be a PNG or JPEG image');
    }
    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      throw new BadRequestException('Profile picture must be 1MB or smaller');
    }

    // Uploaded BEFORE the tenant transaction opens: every tenant-scoped query holds a pooled
    // connection for the whole transaction, and a multi-second blob PUT inside one starves the
    // pool (ADO #6810).
    const blobPath = `avatars/${userId}-${Date.now()}${extension}`;
    const avatarPath = await this.blobStorage.upload(blobPath, file.buffer, file.mimetype);

    const user = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.update({ where: { id: userId }, data: { avatarPath }, select: PROFILE_USER_SELECT }),
    );
    await this.audit.record(context, {
      actorUserId: userId,
      action: 'user.avatar_updated',
      entityType: 'user',
      entityId: userId,
    });
    return this.toProfileResponse(user);
  }

  async removeAvatar(context: TenantContext, userId: string): Promise<ProfileUser> {
    const user = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.update({ where: { id: userId }, data: { avatarPath: null }, select: PROFILE_USER_SELECT }),
    );
    await this.audit.record(context, {
      actorUserId: userId,
      action: 'user.avatar_removed',
      entityType: 'user',
      entityId: userId,
    });
    return this.toProfileResponse(user);
  }

  async update(context: TenantContext, targetUserId: string, dto: UpdateUserDto, actorUserId: string): Promise<SafeUser> {
    if (!context.organizationId) {
      throw new BadRequestException('A user must be updated within an organization');
    }
    if (dto.role === 'super_admin') {
      throw new ForbiddenException('Cannot assign the super_admin role here');
    }
    if (dto.managerId === targetUserId) {
      throw new BadRequestException('A user cannot report to themselves');
    }
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const target = await tx.user.findFirst({ where: { id: targetUserId, organizationId: context.organizationId } });
      if (!target) {
        throw new NotFoundException('User not found');
      }
      if (target.role === 'super_admin') {
        throw new ForbiddenException('Cannot modify a platform administrator');
      }
      // A non-null profile id must resolve inside the caller's own org -- without this check
      // an org admin could assign a teammate a profile (and its permissions) belonging to a
      // different tenant, which forTenant's RLS scoping alone would not catch here since we're
      // validating an arbitrary caller-supplied id, not a row already scoped by a where clause.
      if (dto.permissionProfileId !== undefined && dto.permissionProfileId !== null) {
        const profile = await tx.permissionProfile.findFirst({
          where: { id: dto.permissionProfileId, organizationId: context.organizationId as string },
        });
        if (!profile) {
          throw new NotFoundException('Permission profile not found');
        }
        // P02 §4.6: a role opening Confidential data is granted through Roles & access, where a second admin approves it.
        if (profile.id !== target.permissionProfileId && holdsConfidential(JSON.parse(profile.permissionsJson) as string[])) {
          throw new BadRequestException('This role opens Confidential data (pay, identity or bank details). Grant it in Roles & access, where another admin approves it.');
        }
      }
      if (target.role === SYSTEM_ADMIN_ROLE && dto.role !== undefined && dto.role !== SYSTEM_ADMIN_ROLE) {
        await assertAnotherSystemAdmin(tx, context.organizationId as string, targetUserId);
      }
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: {
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.managerId !== undefined ? { managerId: dto.managerId } : {}),
          ...(dto.permissionProfileId !== undefined ? { permissionProfileId: dto.permissionProfileId } : {}),
        },
        select: SAFE_USER_SELECT,
      });
      // Privileges ride in the access token (role, permission profile), so a change ends every
      // session and refresh family of the person: the new privileges apply from their next
      // sign-in, and a demoted admin keeps nothing for the rest of the token's life (ASVS V3.3).
      const privilegeChanges = {
        ...(dto.role !== undefined && dto.role !== target.role ? { role: { from: target.role, to: dto.role } } : {}),
        ...(dto.permissionProfileId !== undefined && dto.permissionProfileId !== target.permissionProfileId
          ? { permissionProfileId: { from: target.permissionProfileId, to: dto.permissionProfileId } }
          : {}),
      };
      let sessionsRevoked = 0;
      if (Object.keys(privilegeChanges).length) {
        await tx.refreshToken.updateMany({ where: { userId: targetUserId, revokedAt: null }, data: { revokedAt: new Date() } });
        sessionsRevoked = await revokeStaffSessions(tx, { userId: targetUserId }, 'privileges_changed');
      }
      // YX-IAM-10: who granted what -- from and to.
      await this.audit.record(context, {
        actorUserId,
        action: 'user.updated',
        entityType: 'user',
        entityId: targetUserId,
        ...(Object.keys(privilegeChanges).length ? { metadata: { changes: privilegeChanges, sessionsRevoked } } : {}),
      });
      if (dto.permissionProfileId !== undefined) {
        await this.audit.record(context, {
          actorUserId,
          action: 'user.permission_profile_assigned',
          entityType: 'user',
          entityId: targetUserId,
          metadata: { permissionProfileId: dto.permissionProfileId },
        });
      }
      return updated;
    });
  }

  async setStatus(
    context: TenantContext,
    targetUserId: string,
    status: 'active' | 'deactivated',
    actorUserId: string,
  ): Promise<SafeUser> {
    if (targetUserId === actorUserId) {
      throw new ForbiddenException('You cannot change your own active status');
    }
    if (!context.organizationId) {
      throw new BadRequestException('A user must be updated within an organization');
    }
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const target = await tx.user.findFirst({ where: { id: targetUserId, organizationId: context.organizationId } });
      if (!target) {
        throw new NotFoundException('User not found');
      }
      if (target.role === 'super_admin') {
        throw new ForbiddenException('Cannot change a platform administrator');
      }
      if (status === 'deactivated' && target.role === SYSTEM_ADMIN_ROLE) {
        await assertAnotherSystemAdmin(tx, context.organizationId as string, targetUserId);
      }
      const updated = await tx.user.update({ where: { id: targetUserId }, data: { status }, select: SAFE_USER_SELECT });
      if (status === 'deactivated') {
        await tx.refreshToken.updateMany({ where: { userId: targetUserId, revokedAt: null }, data: { revokedAt: new Date() } });
        await revokeStaffSessions(tx, { userId: targetUserId }, 'user_deactivated');
      }
      await this.audit.record(context, {
        actorUserId,
        action: status === 'deactivated' ? 'user.deactivated' : 'user.reactivated',
        entityType: 'user',
        entityId: targetUserId,
        // Names the person in the activity log's sentence (admin B1).
        metadata: { name: target.name || target.email },
      });
      return updated;
    });
  }

  async changePassword(
    context: TenantContext,
    userId: string,
    dto: ChangePasswordDto,
    currentRefreshToken: string | undefined,
  ): Promise<void> {
    const user = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.findUniqueOrThrow({ where: { id: userId } }),
    );

    if (!(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new UnauthorizedException('Your current password is wrong. Try again.');
    }

    const { passwordHash, passwordRecheckPending } = await this.passwordPolicy.hashNewPassword(dto.newPassword, user.organizationId);

    // Preserve the session making this request: decode its own refresh-token
    // family so the revoke-others write below can exclude it. A voluntary
    // in-session password change shouldn't log the requester out, unlike the
    // forgot-password reset flow (which has no "current session" to keep).
    let currentFamilyId: string | null = null;
    if (currentRefreshToken) {
      try {
        const payload = this.jwt.verify<{ sub: string; familyId: string }>(currentRefreshToken, {
          secret: process.env.JWT_REFRESH_SECRET,
        });
        currentFamilyId = payload.familyId;
      } catch {
        currentFamilyId = null;
      }
    }

    await this.tenantPrisma.forTenant(context, async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash, passwordRecheckPending } });
      await tx.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(currentFamilyId ? { familyId: { not: currentFamilyId } } : {}),
        },
        data: { revokedAt: new Date() },
      });
      // The refresh family is the session id: every other session ends, this one stays.
      await revokeStaffSessions(
        tx,
        { userId, ...(currentFamilyId ? { id: { not: currentFamilyId } } : {}) },
        'password_changed',
      );
    });

    await this.audit.record(context, {
      actorUserId: userId,
      action: 'password.changed',
      entityType: 'user',
      entityId: userId,
    });

    // YX-IAM-10: the owner hears about every security change, so a stolen session can't change it quietly.
    const org = user.organizationId
      ? await this.tenantPrisma.forTenant(context, (tx) => tx.organization.findUnique({ where: { id: user.organizationId! }, select: { name: true } }))
      : null;
    securityChangeEmail({
      to: user.email,
      company: org?.name,
      subject: 'Your YukthiX password was changed',
      what: 'The password for your account was just changed. You stay signed in on the device that changed it; every other device was signed out.',
      when: new Date(),
      timeZone: user.timeZone,
    })
      .then((mail) => this.emailService.send({ to: user.email, ...mail, organizationId: user.organizationId ?? undefined }))
      .catch((error) => this.logger.error(`Failed to send password-changed notice to user ${userId}`, error as Error));
  }

  async listSuperAdmins(
    context: TenantContext,
    filters: { page?: string; pageSize?: string; search?: string } = {},
  ): Promise<PaginatedResponse<SuperAdminRecord>> {
    const { page, pageSize, skip, take } = resolvePaginationParams(filters.page, filters.pageSize);
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const where = { role: 'super_admin' as const, ...staffSearchWhere(filters.search) };
      const [superAdmins, total] = await Promise.all([
        tx.user.findMany({ where, select: SUPER_ADMIN_SELECT, orderBy: { createdAt: 'desc' }, skip, take }),
        tx.user.count({ where }),
      ]);
      return buildPaginatedResponse(superAdmins, total, page, pageSize);
    });
  }

  async inviteSuperAdmin(context: TenantContext, actorUserId: string, dto: SuperAdminEmailDto): Promise<SuperAdminRecord> {
    const existing = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.findFirst({ where: { organizationId: null, email: dto.email } }),
    );
    if (existing) {
      throw new ConflictException(`A platform account for "${dto.email}" already exists`);
    }

    const passwordHash = await argon2.hash(randomBytes(32).toString('hex'));
    // YukthiX staff (P12 Q1/Q7): no enrolment grace -- a security key before any staff action.
    const newAdmin = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.user.create({
        data: { organizationId: null, email: dto.email, passwordHash, role: 'super_admin', mfaEnrolmentDueAt: new Date() },
        select: SUPER_ADMIN_SELECT,
      }),
    );

    const rawToken = await this.tenantPrisma.forTenant(context, (tx) => issuePasswordToken(tx, newAdmin.id, 'setup'));

    this.dispatchInviteEmail(dto.email, rawToken).catch((error) =>
      this.logger.error(`Failed to dispatch super_admin invite email to ${dto.email}`, error as Error),
    );

    await this.audit.record(context, {
      actorUserId,
      action: 'user.super_admin_invited',
      entityType: 'user',
      entityId: newAdmin.id,
    });
    return newAdmin;
  }

  async promoteSuperAdmin(context: TenantContext, actorUserId: string, dto: SuperAdminEmailDto): Promise<SuperAdminRecord> {
    // The (organizationId, email) unique index allows the same email string to exist under
    // multiple different orgs, so a plain findFirst could silently promote the wrong account.
    // findMany + an explicit ambiguity check makes that impossible instead of picking arbitrarily.
    const matches = await this.tenantPrisma.forTenant(context, (tx) => tx.user.findMany({ where: { email: dto.email } }));
    if (matches.length === 0) {
      throw new NotFoundException(`No user found with email "${dto.email}"`);
    }
    if (matches.length > 1) {
      throw new ConflictException(
        `"${dto.email}" matches ${matches.length} accounts across organizations; promotion requires a globally unique email`,
      );
    }
    const [user] = matches;
    if (user.role === 'super_admin') {
      throw new ConflictException(`"${dto.email}" is already a super_admin`);
    }

    // Staff (P12 Q1/Q7): no enrolment grace, and the person signs in again as staff -- their old
    // tenant sessions (and tokens claiming the old role) end here.
    const promoted = await this.tenantPrisma.forTenant(context, async (tx) => {
      const row = await tx.user.update({
        where: { id: user.id },
        data: { organizationId: null, role: 'super_admin', mfaEnrolmentDueAt: new Date() },
        select: SUPER_ADMIN_SELECT,
      });
      await tx.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await revokeStaffSessions(tx, { userId: user.id }, 'privileges_changed');
      return row;
    });

    this.dispatchPromotionEmail(dto.email).catch((error) =>
      this.logger.error(`Failed to dispatch super_admin promotion email to ${dto.email}`, error as Error),
    );

    await this.audit.record(context, {
      actorUserId,
      action: 'user.super_admin_promoted',
      entityType: 'user',
      entityId: promoted.id,
      metadata: { changes: { role: { from: user.role, to: 'super_admin' }, organizationId: { from: user.organizationId, to: null } } },
    });
    return promoted;
  }

  async requestPasswordReset(
    context: TenantContext,
    targetUserId: string,
    actorUserId: string,
  ): Promise<{ success: true; emailSent: boolean }> {
    if (!context.organizationId) {
      throw new BadRequestException('A user must be within an organization');
    }
    let ssoSkipped = false;
    // Captured inside the transaction, dispatched (and awaited) after it commits -- this is an
    // explicit, single admin action clicked once and waited on, unlike the best-effort bulk
    // invite/notification emails elsewhere in this file, so it's worth the extra round trip to
    // report whether the email actually sent instead of claiming success unconditionally
    // (ADO #6850: rakesh.t@prudentconsulting.com never got the email and nothing surfaced that).
    let pending: { email: string; rawToken: string } | null = null;
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const target = await tx.user.findFirst({ where: { id: targetUserId, organizationId: context.organizationId } });
      if (!target) {
        throw new NotFoundException('User not found');
      }
      // SSO-enabled orgs authenticate via their identity provider, matched by email -- a reset
      // link is meaningless there (see create/bulkCreate for the same reasoning), so skip the
      // token and the email rather than send a link nobody can use.
      if (await hasActiveIdentityProvider(tx, context.organizationId as string)) {
        ssoSkipped = true;
        return;
      }
      const rawToken = await issuePasswordToken(tx, target.id, 'reset');
      pending = { email: target.email, rawToken };
    });
    await this.audit.record(context, {
      actorUserId,
      action: 'user.password_reset_requested',
      entityType: 'user',
      entityId: targetUserId,
    });
    if (ssoSkipped || !pending) {
      return { success: true, emailSent: false };
    }
    const { email, rawToken } = pending as { email: string; rawToken: string };
    const result = await this.dispatchResetLink(email, rawToken, context.organizationId as string, 'password_reset');
    if (!result.success) {
      this.logger.error(`Failed to dispatch password reset email to ${email}`);
    }
    return { success: true, emailSent: result.success };
  }

  async bulkCreate(
    context: TenantContext,
    dto: BulkCreateUsersDto,
    actorUserId: string,
  ): Promise<{ created: SafeUser[]; skipped: { email: string; reason: string }[] }> {
    if (!context.organizationId) {
      throw new BadRequestException('Users must be created within an organization');
    }
    // Read once, not per email -- each of the (up to 200) emails already runs its own
    // transaction below.
    const ssoEnabled = await this.tenantPrisma.forTenant(context, (tx) => hasActiveIdentityProvider(tx, context.organizationId as string));
    const created: SafeUser[] = [];
    const skipped: { email: string; reason: string }[] = [];
    for (const email of dto.emails) {
      const outcome = await this.tenantPrisma.forTenant<
        { created: SafeUser } | { skipped: { email: string; reason: string } }
      >(context, async (tx) => {
        const existing = await tx.user.findFirst({ where: { email, organizationId: context.organizationId } });
        if (existing) {
          return { skipped: { email, reason: 'already exists' } };
        }
        const passwordHash = await argon2.hash(randomBytes(32).toString('hex'));
        const user = await tx.user.create({
          data: { organizationId: context.organizationId as string, email, passwordHash, role: dto.role },
          select: SAFE_USER_SELECT,
        });
        // SSO-enabled orgs authenticate staff via SAML, matched by email -- no set-password
        // link is ever needed, and sending one would promise an access path that doesn't
        // apply. Skip the token and the email entirely rather than send a dead link.
        if (!ssoEnabled) {
          const rawToken = await issuePasswordToken(tx, user.id, 'setup');
          this.dispatchResetLink(email, rawToken, context.organizationId as string, 'invite').catch((error) =>
            this.logger.error(`Failed to dispatch invite email to ${email}`, error as Error),
          );
        }
        return { created: user };
      });
      if ('created' in outcome) {
        created.push(outcome.created);
        await this.audit.record(context, { actorUserId, action: 'user.created', entityType: 'user', entityId: outcome.created.id });
      } else {
        skipped.push(outcome.skipped);
      }
    }
    if (created.length > 0) {
      await this.warnSoftSeatLimit(context);
    }
    return { created, skipped };
  }

  // The YukthiX account email (P04 Q5: in the company's branding and wording): an invitation for someone just added,
  // a reset when an admin asks for one.
  private async dispatchResetLink(email: string, rawToken: string, organizationId: string, type: 'invite' | 'password_reset') {
    const link = `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/yx/reset-password/${rawToken}`;
    const [{ company, firstName }, look] = await Promise.all([this.looks.recipient(organizationId, email), this.looks.forCompany(organizationId, type)]);
    const input = { to: email, link, company, firstName, look };
    const mail = await (type === 'invite'
      ? inviteEmail({ ...input, hours: ACCOUNT_SETUP_EXPIRY_HOURS })
      : passwordResetEmail({ ...input, minutes: PASSWORD_RESET_EXPIRY_MINUTES }));
    return this.emailService.send({ to: email, ...mail, organizationId });
  }

  // YukthiX staff emails: YukthiX-owned wording, never company-editable.
  private async dispatchInviteEmail(email: string, rawToken: string): Promise<void> {
    const mail = await staffInviteEmail(email, appUrl(`/yx/reset-password/${rawToken}`), ACCOUNT_SETUP_EXPIRY_HOURS);
    await this.emailService.send({ to: email, ...mail });
  }

  private async dispatchPromotionEmail(email: string): Promise<void> {
    const mail = await staffPromotionEmail(email);
    await this.emailService.send({ to: email, ...mail });
  }
}
