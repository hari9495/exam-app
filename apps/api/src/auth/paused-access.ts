import { UnauthorizedException } from '@nestjs/common';
import type { TenantPrismaService } from '@exam-platform/shared';

export const DEACTIVATED_MESSAGE = 'This account has been deactivated';
/** Security review F11: what a wrong password gets; a deactivated account gets the same, so it confirms no password. */
export const INVALID_CREDENTIALS = 'Invalid credentials';
export const pausedMessage = (until: Date, why = 'for block leave') =>
  `Your access is paused${why ? ` ${why}` : ''} until ${until.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}. Ask HR if you need access sooner.`;

/**
 * The refusal for an account that is not active (after the password, code or provider proved who it is). TIM-39
 * Suspend: an account paused for a block-leave plan that is running says so with the block's last day. Anything else
 * gets the wrong-password answer (security review F11: a former employee's right password is never confirmed).
 */
export async function inactiveAccountError(tenantPrisma: TenantPrismaService, user: { id: string; organizationId: string | null; status: string }, now = new Date()): Promise<UnauthorizedException> {
  if (user.status !== 'paused' || !user.organizationId) return new UnauthorizedException(INVALID_CREDENTIALS);
  const org = user.organizationId;
  const today = new Date(`${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T00:00:00Z`);
  const plan = await tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, async (tx) => {
    const emp = await tx.employee.findFirst({ where: { organizationId: org, userId: user.id }, select: { id: true } });
    if (!emp) return null;
    const block = await tx.blockLeavePlan.findFirst({ where: { organizationId: org, employeeId: emp.id, accessPause: 'scheduled', fromOn: { lte: today }, toOn: { gte: today } }, orderBy: { toOn: 'desc' }, select: { toOn: true } });
    if (block?.toOn) return { toOn: block.toOn, why: 'for block leave' };
    // Answer 3300 (1): an employee pause that stops sign-in (the reason stays with HR).
    const pause = await tx.longAbsence.findFirst({ where: { organizationId: org, employeeId: emp.id, kind: 'pause', accessPause: 'active', fromOn: { lte: today }, toOn: { gte: today } }, orderBy: { toOn: 'desc' }, select: { toOn: true } });
    return pause ? { toOn: pause.toOn, why: '' } : null;
  });
  return plan ? new UnauthorizedException(pausedMessage(plan.toOn, plan.why)) : new UnauthorizedException(INVALID_CREDENTIALS);
}
