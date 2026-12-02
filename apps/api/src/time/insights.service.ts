import { BadRequestException, Injectable } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { Tx, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { settingFor } from '../people/probation';
import { addDays } from './time-maths';
import { factsOn, myEmployeeId } from './time-core';

// Tier 3 items 88 and 89 (Keka A5, C3): a quiet "me vs my team" strip on My attendance and My leave, and the leave used
// over a year by type, for me and, for a manager, their team. Only averages and totals ever leave here: a team average
// needs at least MIN_OTHERS other people (so it never gives away one person's numbers), and the company can turn the
// comparison off (leave.team_compare).
export const MIN_OTHERS = 3;
const LEAVE_STATUSES = ['approved', 'cancel_pending'];

export type Compare = { me: number; team: number | null; teamSize: number };
export type Usage = { types: { id: string; name: string }[]; months: number[][] };

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

const pad = (n: number) => String(n).padStart(2, '0');
/**
 * 3014: the company's leave year (leave.year_start_month) that starts in `year`: its first and last day, its months in
 * order (1 = January) and its label ("2026" from January, "2026-27" when it crosses a January).
 */
export function leaveYearSpan(startMonth: number, year: number) {
  // The day before the same month a year on (day 0 of that month).
  const last = new Date(Date.UTC(year + 1, startMonth - 1, 0)).toISOString().slice(0, 10);
  return {
    year,
    startMonth,
    from: `${year}-${pad(startMonth)}-01`,
    to: last,
    months: Array.from({ length: 12 }, (_, i) => ((startMonth - 1 + i) % 12) + 1),
    label: startMonth === 1 ? String(year) : `${year}-${String(year + 1).slice(2)}`,
  };
}

/** The leave year (by its starting year) that holds a day. */
export const leaveYearOf = (startMonth: number, day: string) => (Number(day.slice(5, 7)) >= startMonth ? Number(day.slice(0, 4)) : Number(day.slice(0, 4)) - 1);

/** The averages for a strip: me, and the others' average only when there are enough of them. */
export function compareOf(mine: number, others: number[]): Compare {
  return { me: round1(mine), team: others.length >= MIN_OTHERS ? round1(mean(others)) : null, teamSize: others.length };
}

@Injectable()
export class TimeInsightsService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** Employees whose current manager is `managerId` (today, India time). */
  private async reportsOf(tx: Tx, org: string, managerId: string, today: string): Promise<string[]> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT a.employee_id::text AS id FROM employee_assignments a
      JOIN employments m ON m.organization_id = a.organization_id AND m.id = a.employment_id
      WHERE a.organization_id = ${org}::uuid AND a.manager_employee_id = ${managerId}::uuid AND a.superseded_at IS NULL
        AND ${today}::date <@ daterange(a.valid_from, a.valid_to, '[]') AND (m.exited_on IS NULL OR m.exited_on >= ${today}::date)`;
    return rows.map((r) => r.id);
  }

  /** Average worked hours a day over a window, per person (days with hours only). */
  private async hoursPerDay(tx: Tx, org: string, ids: string[], from: string, to: string): Promise<Map<string, number>> {
    if (!ids.length) return new Map();
    const rows = await tx.$queryRaw<{ id: string; avg: number }[]>`
      SELECT employee_id::text AS id, avg(worked_minutes)::float / 60 AS avg FROM attendance_days
      WHERE organization_id = ${org}::uuid AND employee_id = ANY(${ids}::uuid[]) AND work_on BETWEEN ${from}::date AND ${to}::date AND worked_minutes > 0
      GROUP BY employee_id`;
    return new Map(rows.map((r) => [r.id, Number(r.avg)]));
  }

  /** Leave days taken (approved) per person, per type and month, between two dates. */
  private async leaveRows(tx: Tx, org: string, ids: string[], from: string, to: string) {
    if (!ids.length) return [];
    return tx.$queryRaw<{ id: string; type: string; month: number; days: number }[]>`
      SELECT d.employee_id::text AS id, r.leave_type_id::text AS type, extract(month FROM d.leave_on)::int AS month, sum(d.portion)::float AS days
      FROM leave_request_days d JOIN leave_requests r ON r.organization_id = d.organization_id AND r.id = d.request_id
      WHERE d.organization_id = ${org}::uuid AND d.employee_id = ANY(${ids}::uuid[]) AND d.active AND d.portion > 0
        AND d.leave_on BETWEEN ${from}::date AND ${to}::date AND r.status = ANY(${LEAVE_STATUSES}::text[])
      GROUP BY 1, 2, 3`;
  }

  /** Days per type, a value per month in the leave year's order (`months`, 1 = January). */
  private async usage(tx: Tx, org: string, rows: { type: string; month: number; days: number }[], months: number[]): Promise<Usage> {
    const typeIds = [...new Set(rows.map((r) => r.type))];
    const types = await tx.leaveType.findMany({ where: { organizationId: org, id: { in: typeIds } }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
    return { types, months: types.map((t) => months.map((m) => round1(rows.filter((r) => r.type === t.id && r.month === m).reduce((a, r) => a + r.days, 0)))) };
  }

  /**
   * GET /time/me/insights?year=YYYY: my strip (hours a day, leave taken this leave year) and a leave year's leave by type.
   * 3014: the company's leave year; `year` is the leave year starting in that year (default: the one holding today).
   */
  mine(ctx: TenantContext, yearIn?: number) {
    const today = todayIst();
    if (yearIn !== undefined && (!Number.isInteger(yearIn) || yearIn < 2000 || yearIn > 2100)) throw new BadRequestException('Give a year such as 2026.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const me = await myEmployeeId(tx, org, c.userId);
      const f = await factsOn(tx, org, me, today);
      const startMonth = Number(await settingFor(tx, c, 'leave.year_start_month', { legalEntityId: f?.legalEntityId ?? '' })) || 1;
      const current = leaveYearSpan(startMonth, leaveYearOf(startMonth, today));
      const span = leaveYearSpan(startMonth, yearIn ?? current.year);
      const on = (await settingFor(tx, c, 'leave.team_compare', { legalEntityId: f?.legalEntityId ?? '' })) !== 'off';
      const peers = on && f?.managerEmployeeId ? (await this.reportsOf(tx, org, f.managerEmployeeId, today)).filter((id) => id !== me) : [];
      // Hours: the last 30 days up to yesterday; leave: this leave year so far.
      const hours = await this.hoursPerDay(tx, org, [me, ...peers], addDays(today, -30), addDays(today, -1));
      const taken = await this.leaveRows(tx, org, [me, ...peers], current.from, today);
      const daysOf = (id: string) => taken.filter((r) => r.id === id).reduce((a, r) => a + r.days, 0);
      const compare = on
        ? { hoursPerDay: compareOf(hours.get(me) ?? 0, peers.filter((p) => hours.has(p)).map((p) => hours.get(p)!)), leaveDays: compareOf(daysOf(me), peers.map(daysOf)) }
        : null;
      // The chart: my year, and my team's (my reports, totals only) when I manage enough people.
      const { from, to, months } = span;
      const reports = await this.reportsOf(tx, org, me, today);
      const team = reports.length >= MIN_OTHERS ? { size: reports.length, ...(await this.usage(tx, org, await this.leaveRows(tx, org, reports, from, to), months)) } : null;
      return { year: span.year, startMonth, label: span.label, compare, usage: { me: await this.usage(tx, org, await this.leaveRows(tx, org, [me], from, to), months), team } };
    });
  }
}
