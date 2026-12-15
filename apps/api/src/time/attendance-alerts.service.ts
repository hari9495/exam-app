import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { NotificationsService } from '../notifications/notifications.service';
import { escapeHtml } from '../notifications/notification-email-render';
import { DayEngine } from './day-engine.service';
import { ScheduleBook } from './schedule';
import { asDate, dateOf, factsOn, holdersOf, leaveDays, settingOn } from './time-core';
import { addDays, instantAt, minutesInto } from './time-maths';
import { WatchAction, absenceRun, punchWatch, shiftEndMinute } from './punch-watch';

const WATCH_KEYS = ['attendance.punch_reminder_minutes', 'attendance.auto_clock_out_hours'];
const fmtDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

type Send = { to: string; employeeId: string; type: string; text: string; link: string; about: string | null };

/**
 * Attendance alerts (Zoho comparison answers): the 5-minute punch watch (3301 (1), 3320 (1): reminders to the person,
 * then the manager, once a shift; 3320 (4): the automatic clock-out H hours after the shift ends, flagged to the manager,
 * at the shift's end so it never makes overtime by itself).
 */
@Injectable()
export class AttendanceAlertsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
    private readonly days: DayEngine,
  ) {}

  async punchWatch(org: string, now = new Date()): Promise<number> {
    const ctx = { organizationId: org, isSuperAdmin: false };
    const sends = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      // Both settings are off unless set somewhere: a company that never set them costs one count.
      if (!(await tx.setting.count({ where: { organizationId: org, key: { in: WATCH_KEYS } } }))) return [];
      const today = todayIst(now);
      const ids = await tx.$queryRaw<{ id: string }[]>`
        SELECT DISTINCT a.employee_id::text AS id FROM employee_assignments a JOIN employments m ON m.organization_id = a.organization_id AND m.id = a.employment_id
        WHERE a.organization_id = ${org}::uuid AND a.superseded_at IS NULL AND m.exited_on IS NULL
          AND daterange(a.valid_from, a.valid_to, '[]') && daterange(${addDays(today, -1)}::date, ${today}::date, '[]')`;
      const book = await ScheduleBook.load(tx, org);
      const out: Send[] = [];
      for (const { id } of ids)
        for (const on of [addDays(today, -1), today]) {
          const f = await factsOn(tx, org, id, on);
          if (!f || on < f.joinedOn || (await settingOn(tx, c, 'attendance.mode', f, on)) !== 'punch') continue;
          const remind = await settingOn(tx, c, 'attendance.punch_reminder_minutes', f, on);
          const auto = await settingOn(tx, c, 'attendance.auto_clock_out_hours', f, on);
          if (remind === 'off' && auto === 'off') continue;
          const shift = (await book.day(f, on)).shift;
          if (!shift) continue;
          const day = await tx.attendanceDay.findFirst({ where: { organizationId: org, employeeId: id, workOn: asDate(on) }, select: { status: true } });
          if (day && ['leave', 'holiday', 'weekly_off'].includes(day.status)) continue;
          const punches = await tx.punch.findMany({ where: { organizationId: org, employeeId: id, workOn: asDate(on), accepted: true, kind: { in: ['in', 'out'] } }, orderBy: { punchedAt: 'asc' }, select: { kind: true } });
          const actions = punchWatch({
            nowMin: minutesInto(on, f.zone, now),
            shift,
            hasIn: punches.some((p) => p.kind === 'in'),
            hasOut: punches.at(-1)?.kind === 'out',
            remindAfter: remind === 'off' ? null : Number(remind),
            managerAfter: Number(await settingOn(tx, c, 'attendance.punch_reminder_manager_minutes', f, on)),
            autoOutHours: auto === 'off' ? null : Number(auto),
          });
          if (!actions.length) continue;
          const manager = f.managerEmployeeId ? ((await factsOn(tx, org, f.managerEmployeeId, on))?.userId ?? null) : null;
          for (const a of actions) {
            // Once a shift: claimed in the audit log under a lock, so a re-run or a second worker never repeats it.
            const key = `${on}:${a}`;
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`punch-watch:${org}:${id}:${key}`}))`;
            if (await tx.auditLog.findFirst({ where: { organizationId: org, entityType: 'employee', entityId: id, action: 'time.punch_watch', metadataJson: { contains: `"${key}"` } }, select: { id: true } })) continue;
            await audit(tx, c, 'time.punch_watch', 'employee', id, { key });
            const send = await this.act(tx, c, a, { id, on, name: f.name, zone: f.zone, userId: f.userId, manager, shift, now });
            if (send) out.push(send);
          }
        }
      return out;
    });
    for (const s of sends) await this.notifications.notifySystem(ctx, [s.to], s.type, { entityType: 'employee', entityId: s.employeeId, contextText: s.text, linkPath: s.link }, null, s.about).catch(() => undefined);
    return sends.length;
  }

  /**
   * Answer 3311 (1): people in scope absent N working days in a row (attendance.absence_alert_days; off: none) with no
   * leave or attendance fix, approved or waiting, up to yesterday. Shared by the alert and the exceptions report.
   */
  static async absenceRuns(tx: Tx, c: CompanyContext, ids: readonly string[] | null, today: string) {
    const org = c.organizationId;
    const from = addDays(today, -45);
    const to = addDays(today, -1);
    if (!(await tx.setting.count({ where: { organizationId: org, key: 'attendance.absence_alert_days' } }))) return [];
    const absent = await tx.attendanceDay.findMany({ where: { organizationId: org, status: 'absent', workOn: { gte: asDate(from), lte: asDate(to) }, ...(ids ? { employeeId: { in: [...ids] } } : {}) }, select: { employeeId: true }, distinct: ['employeeId'] });
    const out: { employeeId: string; name: string; code: string | null; from: string; to: string; days: number; lastPresentOn: string; managerEmployeeId: string | null; userId: string | null }[] = [];
    for (const { employeeId } of absent) {
      const f = await factsOn(tx, org, employeeId, today);
      if (!f) continue;
      const n = await settingOn(tx, c, 'attendance.absence_alert_days', f, today);
      if (n === 'off') continue;
      const days = await tx.attendanceDay.findMany({ where: { organizationId: org, employeeId, workOn: { gte: asDate(from), lte: asDate(to) } }, orderBy: { workOn: 'asc' }, select: { workOn: true, status: true } });
      const fixes = await tx.attendanceRequest.findMany({ where: { organizationId: org, employeeId, status: 'pending', kind: { notIn: ['wfh', 'permission'] }, workOn: { gte: asDate(from), lte: asDate(to) } }, select: { workOn: true } });
      const covered = new Set([...(await leaveDays(tx, org, employeeId, from, to, ['pending'])).keys(), ...fixes.map((x) => dateOf(x.workOn))]);
      const run = absenceRun(days.map((d) => ({ on: dateOf(d.workOn), status: d.status })), covered);
      if (run && run.days >= Number(n)) out.push({ employeeId, name: f.name, code: f.code, from: run.from, to: run.to, days: run.days, lastPresentOn: run.lastPresentOn ?? addDays(run.from, -1), managerEmployeeId: f.managerEmployeeId, userId: f.userId });
    }
    return out;
  }

  /** Answer 3311 (1): hourly; once a run, the manager and HR (absconding holders) hear, with the start form's link. */
  async absenceAlerts(org: string, now = new Date()): Promise<number> {
    const ctx = { organizationId: org, isSuperAdmin: false };
    const sends = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const today = todayIst(now);
      const out: Send[] = [];
      for (const r of await AttendanceAlertsService.absenceRuns(tx, c, null, today)) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`absence-run:${org}:${r.employeeId}:${r.from}`}))`;
        if (await tx.auditLog.findFirst({ where: { organizationId: org, entityType: 'employee', entityId: r.employeeId, action: 'time.absence_run.alerted', metadataJson: { contains: `"${r.from}"` } }, select: { id: true } })) continue;
        await audit(tx, c, 'time.absence_run.alerted', 'employee', r.employeeId, { from: r.from, days: r.days });
        const manager = r.managerEmployeeId ? ((await factsOn(tx, org, r.managerEmployeeId, today))?.userId ?? null) : null;
        const to = [...new Set([...(manager ? [manager] : []), ...(await holdersOf(tx, org, 'lifecycle.exit.manage', r.employeeId, today))])];
        const text = `${r.name} has been absent ${r.days} working days in a row since ${fmtDay(r.from)}, with no leave or attendance fix. If they have stopped coming, HR can start the absconding process.`;
        const link = `/yx/people/absconding?start=${r.employeeId}&last=${r.lastPresentOn}`;
        for (const u of to) out.push({ to: u, employeeId: r.employeeId, type: 'time.absence_run', text, link, about: r.userId });
      }
      return out;
    });
    for (const s of sends) await this.notifications.notifySystem(ctx, [s.to], s.type, { entityType: 'employee', entityId: s.employeeId, contextText: s.text, linkPath: s.link }, { subject: 'Absent days in a row', html: `<p>${escapeHtml(s.text)}</p>` }, s.about).catch(() => undefined);
    return sends.length;
  }

  private async act(
    tx: Tx,
    c: CompanyContext,
    a: WatchAction,
    p: { id: string; on: string; name: string; zone: string; userId: string | null; manager: string | null; shift: { name: string; shiftStart: number; shiftEnd: number }; now: Date },
  ): Promise<Send | null> {
    const shift = `${p.shift.name} (${hm(p.shift.shiftStart)}–${hm(p.shift.shiftEnd)})`;
    if (a === 'remind_in' || a === 'remind_out')
      return p.userId ? { to: p.userId, employeeId: p.id, type: 'time.punch_reminder', text: a === 'remind_in' ? `Your ${shift} shift has started and you have not checked in.` : `Your ${shift} shift has ended and you have not checked out.`, link: '/yx/time/attendance', about: null } : null;
    if (a === 'manager_in' || a === 'manager_out')
      return p.manager ? { to: p.manager, employeeId: p.id, type: 'time.punch_reminder.manager', text: a === 'manager_in' ? `${p.name} has not checked in for the ${shift} shift.` : `${p.name} has not checked out after the ${shift} shift.`, link: '/yx/time/team', about: p.userId } : null;
    // Auto clock-out: at the shift's end (never overtime by itself), marked, and the manager is told.
    const end = shiftEndMinute(p.shift);
    await tx.punch.create({ data: { organizationId: c.organizationId, employeeId: p.id, punchedAt: instantAt(p.on, p.zone, end), workOn: asDate(p.on), kind: 'out', source: 'web', accepted: true, verdict: 'no_location', note: 'Clocked out automatically at the shift end (no check-out)' } });
    await audit(tx, c, 'time.punch.auto_out', 'employee', p.id, { on: p.on, at: hm(end) });
    await this.days.evaluate(tx, c, p.id, p.on, p.on, p.now);
    return p.manager ? { to: p.manager, employeeId: p.id, type: 'time.punch.auto_out', text: `${p.name} did not check out after the ${shift} shift, so YukthiX clocked them out at ${hm(end)}. Check the day and fix it if they worked longer.`, link: '/yx/time/team', about: p.userId } : null;
  }
}
