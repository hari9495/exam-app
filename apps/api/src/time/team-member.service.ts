import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { buildViewer, type ScopeUser } from '../access/scope';
import { LeaveService } from './leave.service';
import { TIME_KEYS, asDate, factsOn, inReportingLine, leaveDays, monthRange } from './time-core';
import { teamTodayState } from './team-today';

// 2995 Team member (Home › Team › a person, M04 Q5): a manager's summary of one direct or indirect report: role, team,
// today, attendance this month, leave balances and the person's open leave and attendance requests. Only the manager
// chain (today) reads it; anyone else, the person themselves, and another company get "not found". Never salary, bank,
// ID, address, medical or any other personal field: only the names below leave this method.
@Injectable()
export class TeamMemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly leave: LeaveService,
  ) {}

  async summary(ctx: TenantContext, user: ScopeUser, employeeId: string) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, TIME_KEYS);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const today = todayIst();
      const own = v.userId && !v.actingForOther ? ((await tx.employee.findFirst({ where: { organizationId: org, userId: v.userId }, select: { id: true } }))?.id ?? null) : null;
      if (!own || !(await inReportingLine(tx, c, own, [employeeId], today)).has(employeeId)) throw new NotFoundException('No such person in your team.');
      const f = await factsOn(tx, org, employeeId, today);
      if (!f) throw new NotFoundException('No such person in your team.');
      const [designation, department, location] = await Promise.all([
        f.designationId ? tx.designation.findFirst({ where: { organizationId: org, id: f.designationId }, select: { name: true } }) : null,
        f.departmentId ? tx.department.findFirst({ where: { organizationId: org, id: f.departmentId }, select: { name: true } }) : null,
        tx.location.findFirst({ where: { organizationId: org, id: f.locationId }, select: { name: true } }),
      ]);
      const manager = f.managerEmployeeId ? await tx.employee.findFirst({ where: { organizationId: org, id: f.managerEmployeeId }, select: { preferredName: true, givenName: true, familyName: true } }) : null;
      // Today, as Home › Team shows it.
      const day = await tx.attendanceDay.findFirst({ where: { organizationId: org, employeeId, workOn: asDate(today) }, select: { status: true, firstIn: true, lateMinutes: true } });
      const away = await tx.attendanceRequest.findMany({ where: { organizationId: org, employeeId, status: 'approved', kind: { in: ['wfh', 'on_duty'] }, workOn: asDate(today) }, select: { kind: true } });
      const leaveToday = (await leaveDays(tx, org, employeeId, today, today)).get(today) ?? null;
      const state = teamTodayState({ status: day?.status, leave: leaveToday, firstIn: day?.firstIn, lateMinutes: day?.lateMinutes, wfh: away.some((r) => r.kind === 'wfh'), onDuty: away.some((r) => r.kind === 'on_duty') });
      // This month so far.
      const { from } = monthRange(today.slice(0, 7));
      const month = await tx.attendanceDay.groupBy({ by: ['status'], where: { organizationId: org, employeeId, workOn: { gte: asDate(from), lte: asDate(today) } }, _count: { _all: true } });
      const late = await tx.attendanceDay.count({ where: { organizationId: org, employeeId, workOn: { gte: asDate(from), lte: asDate(today) }, lateMinutes: { gt: 0 } } });
      const n = (s: string) => month.find((m) => m.status === s)?._count._all ?? 0;
      // Open requests: leave and attendance only (never pay, loans or other kinds that carry amounts).
      const types = new Map((await tx.leaveType.findMany({ where: { organizationId: org }, select: { id: true, name: true } })).map((t) => [t.id, t.name]));
      const leaveOpen = await tx.leaveRequest.findMany({ where: { organizationId: org, employeeId, status: 'pending' }, orderBy: { fromOn: 'asc' }, take: 20, select: { id: true, leaveTypeId: true, fromOn: true, toOn: true, days: true } });
      const attOpen = await tx.attendanceRequest.findMany({ where: { organizationId: org, employeeId, status: 'pending' }, orderBy: { workOn: 'asc' }, take: 20, select: { id: true, kind: true, workOn: true } });
      const iso = (d: Date) => d.toISOString().slice(0, 10);
      return {
        today,
        person: {
          id: employeeId,
          name: f.name,
          role: designation?.name ?? null,
          team: department?.name ?? null,
          location: location?.name ?? null,
          manager: manager ? [manager.preferredName ?? manager.givenName, manager.familyName].filter(Boolean).join(' ') : null,
          direct: f.managerEmployeeId === own,
        },
        todayState: { state, firstIn: day?.firstIn ?? null, lateMinutes: state === 'late' ? (day?.lateMinutes ?? 0) : null },
        month: { present: n('present') + n('half_day'), late, missing: n('missing_in') + n('missing_out'), absent: n('absent'), leave: n('leave') },
        requests: [
          ...leaveOpen.map((r) => ({ id: r.id, kind: 'leave' as const, title: types.get(r.leaveTypeId) ?? 'Leave', from: iso(r.fromOn), to: iso(r.toOn), days: Number(r.days) })),
          ...attOpen.map((r) => ({ id: r.id, kind: r.kind, title: r.kind, from: iso(r.workOn), to: iso(r.workOn), days: null })),
        ],
      };
    });
    // Balances through the leave service's own check (the manager chain passes; it returns balances only).
    const { balances } = await this.leave.personBalances(ctx, user, employeeId);
    return { ...out, balances: balances.filter((b) => b.hasBalance).map((b) => ({ name: b.name, available: b.available })) };
  }
}
