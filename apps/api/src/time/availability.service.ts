import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import type { ScopeUser } from '../access/scope';
import { AvailabilityDto } from './dto';
import { asDate, dateOf, factsOn, myEmployeeId, settingOn, type Facts } from './time-core';
import { addDays } from './time-maths';
import { type Unavailable } from './availability-rules';

const MAX_ROWS = 30;
const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Answer 3320 (2): staff availability. A person says which days they cannot work, every week or one date, at least
 * the company's notice ahead (roster.availability_notice_days; off: not used). The auto roster never places them on
 * such a day; a planner who does sees a warning on the roster, never a block.
 */
@Injectable()
export class AvailabilityService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /** The notice in days, or null when the company does not use availability for the person. */
  static async noticeDays(tx: Tx, c: CompanyContext, f: Facts, on: string): Promise<number | null> {
    const v = await settingOn(tx, c, 'roster.availability_notice_days', f, on);
    return v === 'off' ? null : Number(v);
  }

  /** Each person's rows that touch the range (ended ones before `from` left out). */
  static async rowsOf(tx: Tx, org: string, ids: readonly string[], from: string, to: string): Promise<Map<string, Unavailable[]>> {
    const rows = ids.length ? await tx.staffUnavailability.findMany({ where: { organizationId: org, employeeId: { in: [...ids] }, validFrom: { lte: asDate(to) }, OR: [{ validTo: null }, { validTo: { gte: asDate(from) } }] }, orderBy: { createdAt: 'asc' } }) : [];
    const out = new Map<string, Unavailable[]>();
    for (const r of rows) out.set(r.employeeId, [...(out.get(r.employeeId) ?? []), view(r)]);
    return out;
  }

  /** My shifts: the notice, the first day a change can touch, and my rows still in force. */
  async mineIn(tx: Tx, c: CompanyContext, me: string, today: string) {
    const f = await factsOn(tx, c.organizationId, me, today);
    const notice = f ? await AvailabilityService.noticeDays(tx, c, f, today) : null;
    if (notice === null) return null;
    const rows = (await AvailabilityService.rowsOf(tx, c.organizationId, [me], today, '9999-12-31')).get(me) ?? [];
    return { noticeDays: notice, earliest: addDays(today, notice), items: rows };
  }

  async add(ctx: TenantContext, user: ScopeUser, dto: AvailabilityDto) {
    if (user.impersonatorUserId || user.actingSuperAdmin) throw new ForbiddenException('Not available while acting for someone else.');
    if ((dto.weekday == null) === (dto.on == null)) throw new BadRequestException('Choose a day of the week or one date.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const me = await myEmployeeId(tx, org, c.userId);
      const today = todayIst();
      const f = await factsOn(tx, org, me, today);
      const notice = f ? await AvailabilityService.noticeDays(tx, c, f, today) : null;
      if (notice === null) throw new BadRequestException('Your company does not use availability. Ask your manager about the days you cannot work.');
      const earliest = addDays(today, notice);
      if (dto.on && dto.on < earliest) throw new BadRequestException({ statusCode: 400, message: `Change your availability at least ${notice} days ahead: the first date you can choose is ${fmt(earliest)}.`, field: 'on' });
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`availability:${org}:${me}`}))`;
      const mine = (await AvailabilityService.rowsOf(tx, org, [me], today, '9999-12-31')).get(me) ?? [];
      if (mine.length >= MAX_ROWS) throw new ConflictException(`You can keep up to ${MAX_ROWS} days you cannot work. Remove one first.`);
      if (mine.some((r) => (dto.on ? r.onDate === dto.on : r.weekday === dto.weekday && !r.validTo))) throw new ConflictException('That day is already in your list.');
      const row = await tx.staffUnavailability.create({ data: { organizationId: org, employeeId: me, weekday: dto.weekday ?? null, onDate: dto.on ? asDate(dto.on) : null, validFrom: asDate(dto.on ?? earliest), note: dto.note || null, createdBy: c.userId ?? null } });
      await audit(tx, c, 'time.availability.added', 'staff_unavailability', row.id, { weekday: dto.weekday ?? null, on: dto.on ?? null, from: dateOf(row.validFrom) });
      return view(row);
    });
  }

  /** Ends a row: a weekly one still applies inside the notice; a date inside the notice can't be removed. */
  async end(ctx: TenantContext, user: ScopeUser, id: string) {
    if (user.impersonatorUserId || user.actingSuperAdmin) throw new ForbiddenException('Not available while acting for someone else.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const me = await myEmployeeId(tx, org, c.userId);
      const row = await tx.staffUnavailability.findFirst({ where: { organizationId: org, id, employeeId: me } });
      if (!row) throw new NotFoundException('No such day in your list.');
      if (row.endedAt) throw new ConflictException('That day is already removed.');
      const today = todayIst();
      const f = await factsOn(tx, org, me, today);
      const notice = (f ? await AvailabilityService.noticeDays(tx, c, f, today) : null) ?? 0;
      const last = addDays(today, notice - 1);
      if (row.onDate && dateOf(row.onDate) <= last) throw new BadRequestException(`That date is less than ${notice} days away, so it stays. Ask your manager if it changes.`);
      const from = dateOf(row.validFrom);
      const validTo = row.onDate ? addDays(from, -1) : from > last ? addDays(from, -1) : last;
      await tx.staffUnavailability.update({ where: { id }, data: { validTo: asDate(validTo), endedAt: new Date() } });
      await audit(tx, c, 'time.availability.ended', 'staff_unavailability', id, { validTo });
      return { id, validTo };
    });
  }
}

function view(r: { id: string; weekday: number | null; onDate: Date | null; validFrom: Date; validTo: Date | null; note: string | null }): Unavailable {
  return { id: r.id, weekday: r.weekday, onDate: r.onDate ? dateOf(r.onDate) : null, validFrom: dateOf(r.validFrom), validTo: r.validTo ? dateOf(r.validTo) : null, note: r.note };
}
