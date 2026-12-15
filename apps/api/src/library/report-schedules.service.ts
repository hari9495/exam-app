import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { audit, inCompany } from '../org-structure/org-structure.service';
import { ScopeUser, Viewer, buildViewer, has } from '../access/scope';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ExpenseReportsService, REPORTS as EXPENSE_REPORTS, toCsv, type ReportKind as ExpenseKind } from '../expenses/reports.service';
import { LearningReportsService } from '../learning/learning-reports.service';
import { CATALOGUE_KEYS, REPORT_CATALOGUE, type CatalogueEntry } from './report-catalogue';
import { ReportsService } from '../metrics/reports.service';

// G4 (answers 2690-2692): scheduled report emails and the export log.
// A schedule sends one library report daily, on weekdays, weekly (Mondays) or monthly (the 1st), at 07:00 India time.
// Each recipient's copy is built with their own rights when it is sent; anyone who no longer opens the report gets
// nothing. Confidential reports (pay, performance) are never attached: the email links to YukthiX, where the person
// signs in to see them (2691). Internal reports attach a CSV when the area can build one for the recipient; otherwise
// the email links too. Answer check 3106: a report goes only to the recipient's work email (the email of their employee
// record, which a linked login always shares); a recipient without one is skipped and the schedule's owner told.
export const FREQUENCIES = ['daily', 'weekdays', 'weekly', 'monthly'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
const webOrigin = () => (process.env.WEB_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WORD: Record<Frequency, string> = { daily: 'daily', weekdays: 'weekday', weekly: 'weekly', monthly: 'monthly' };

/** The next 07:00 India time after `from` for the frequency (weekdays skip Saturday and Sunday; weekly is Monday). */
export function nextRunAt(freq: Frequency, from: Date): Date {
  const at = (day: string) => new Date(`${day}T07:00:00+05:30`);
  const ist = new Date(from.getTime() + 5.5 * 3_600_000);
  let day = ist.toISOString().slice(0, 10);
  const step = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  if (at(day) <= from) day = step(day, 1);
  if (freq === 'monthly') {
    if (day.slice(8) !== '01') {
      const [y, m] = day.split('-').map(Number);
      day = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
    }
    return at(day);
  }
  const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
  if (freq === 'weekdays') while (dow(day) === 0 || dow(day) === 6) day = step(day, 1);
  if (freq === 'weekly') while (dow(day) !== 1) day = step(day, 1);
  return at(day);
}

@Injectable()
export class ReportSchedulesService {
  private readonly logger = new Logger(ReportSchedulesService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly email: EmailService,
    private readonly expenses: ExpenseReportsService,
    private readonly learning: LearningReportsService,
    private readonly notifications: NotificationsService,
    private readonly built: ReportsService,
  ) {}

  private opens(v: Viewer, r: CatalogueEntry) {
    return r.keys.some((k) => has(v, k)) && !v.actingForOther;
  }

  private async userAs(org: string, userId: string): Promise<ScopeUser | null> {
    const u = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.user.findFirst({ where: { organizationId: org, id: userId, status: 'active' }, select: { id: true, role: true, permissionProfileId: true } }));
    return u ? { userId: u.id, role: u.role, organizationId: org, permissionProfileId: u.permissionProfileId } : null;
  }

  /** Report builder part 3: a built report is scheduled as `built:<id>` (the same schedules, sender and checks). */
  private builtId = (reportId: string) => (/^built:[0-9a-f-]{36}$/.test(reportId) ? reportId.slice(6) : null);

  /**
   * What this person gets from the report today: nothing (and why), a link (Confidential, never attached, 2691), or
   * their own CSV built with their own rights (`build`; the preview only checks).
   */
  private async copy(org: string, reportId: string, userId: string, build: boolean): Promise<{ gets: 'nothing' | 'link' | 'attachment'; why: string; name: string; href: string; file?: { name: string; csv: string } }> {
    const u = await this.userAs(org, userId);
    const id = this.builtId(reportId);
    const r = REPORT_CATALOGUE.find((x) => x.id === reportId);
    const href = id ? `/yx/analytics/builder/${id}` : (r?.href ?? '/yx/analytics');
    if (!u) return { gets: 'nothing', why: 'Not an active person of the company', name: r?.name ?? '', href };
    if (id) {
      const out = await this.built.copyFor(org, u, id, build);
      const name = 'name' in out ? out.name : '';
      return { gets: out.gets, why: out.why, name, href, ...(out.gets === 'attachment' && out.csv !== undefined ? { file: { name: `${name.replace(/[^\w -]+/g, '').trim().slice(0, 60) || 'report'}.csv`, csv: out.csv } } : {}) };
    }
    if (!r || !r.keys.length) return { gets: 'nothing', why: 'No such report', name: '', href };
    const v = await buildViewer(this.prisma, this.tenantPrisma, u, r.keys);
    if (!r.keys.some((k) => has(v, k))) return { gets: 'nothing', why: 'Does not open this report', name: r.name, href };
    if (r.sensitivity === 'Confidential') return { gets: 'link', why: 'Confidential: a link to sign in, never attached', name: r.name, href };
    if (!build) return r.id.startsWith('exp.') || r.id === 'learning.compliance' ? { gets: 'attachment', why: 'Their own copy, built with their access when it is sent', name: r.name, href } : { gets: 'link', why: 'This report is opened in YukthiX', name: r.name, href };
    const file = await this.attachment(r, org, u);
    return file ? { gets: 'attachment', why: 'Their own copy', name: r.name, href, file } : { gets: 'link', why: 'This report is opened in YukthiX', name: r.name, href };
  }

  private workEmail(org: string, userId: string) {
    return this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.employee.findFirst({ where: { organizationId: org, userId, workEmail: { not: null } }, select: { workEmail: true } }));
  }

  /** Before a schedule is saved: per recipient, the attachment, a link or nothing, and why (design §6). */
  async preview(ctx: TenantContext, user: ScopeUser, dto: { reportId: string; recipientIds: string[] }) {
    await this.maySchedule(ctx, user, dto.reportId);
    const org = ctx.organizationId!;
    const ids = [...new Set(dto.recipientIds)];
    const people = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.user.findMany({ where: { organizationId: org, id: { in: ids } }, select: { id: true, name: true, email: true } }));
    const out = [];
    for (const id of ids) {
      const c = await this.copy(org, dto.reportId, id, false);
      const name = people.find((p) => p.id === id);
      const noEmail = c.gets !== 'nothing' && !(await this.workEmail(org, id))?.workEmail;
      out.push({ id, name: name?.name ?? name?.email ?? 'Not in this company', gets: noEmail ? ('nothing' as const) : c.gets, why: noEmail ? 'No work email on their employee record' : c.why });
    }
    return { recipients: out };
  }

  /** The owner may schedule this report: their own session (not acting for someone), and they open it. */
  private async maySchedule(ctx: TenantContext, user: ScopeUser, reportId: string) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, CATALOGUE_KEYS);
    if (v.actingForOther) throw new ForbiddenException('Schedules are made in your own session, not while acting for someone.');
    const r = REPORT_CATALOGUE.find((x) => x.id === reportId && x.keys.length);
    if (r ? !this.opens(v, r) : !this.builtId(reportId) || (await this.copy(ctx.organizationId!, reportId, user.userId ?? '', false)).gets === 'nothing') throw new NotFoundException('No such report.');
  }

  /** My schedules, the reports I may schedule (key-based ones), and the people of the company. */
  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, CATALOGUE_KEYS);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.reportSchedule.findMany({ where: { organizationId: c.organizationId, createdBy: c.userId!, active: true }, orderBy: { createdAt: 'desc' } });
      const users = await tx.user.findMany({ where: { organizationId: c.organizationId, status: 'active' }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' }, take: 1000 });
      const name = (id: string) => users.find((u) => u.id === id)?.name ?? users.find((u) => u.id === id)?.email ?? 'Someone who has left';
      // Part 3: built reports I may open (none while acting for someone) and the names of the built ones scheduled.
      const mineBuilt = v.actingForOther ? [] : await this.built.list(ctx, user).catch(() => []);
      const builtDefs = await tx.reportDefinition.findMany({ where: { organizationId: c.organizationId, id: { in: rows.map((s) => this.builtId(s.reportId)).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
      const builtOf = (reportId: string) => {
        const id = this.builtId(reportId);
        if (!id) return null;
        return { name: builtDefs.find((x) => x.id === id)?.name ?? 'A removed report', sensitivity: mineBuilt.find((x) => x.id === id)?.sensitivity ?? 'Internal' };
      };
      return {
        schedules: rows.map((s) => {
          const r = REPORT_CATALOGUE.find((x) => x.id === s.reportId) ?? builtOf(s.reportId);
          return { id: s.id, reportId: s.reportId, target: r?.name ?? s.reportId, frequency: s.frequency, recipients: s.recipients.map(name), recipientIds: s.recipients, delivery: r?.sensitivity === 'Confidential' ? 'Email · link to sign in' : 'Email · CSV attached', sensitivity: r?.sensitivity ?? 'Internal', nextRunAt: s.nextRunAt.toISOString(), lastRunAt: s.lastRunAt?.toISOString() ?? null, lastResult: s.lastResult };
        }),
        reports: [
          ...REPORT_CATALOGUE.filter((r) => r.keys.length && this.opens(v, r)).map((r) => ({ id: r.id, name: r.name, sensitivity: r.sensitivity })),
          ...mineBuilt.map((r) => ({ id: `built:${r.id}`, name: r.name, sensitivity: r.sensitivity })),
        ],
        people: users.map((u) => ({ id: u.id, name: u.name ?? u.email })),
      };
    });
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: { reportId: string; frequency: Frequency; recipientIds: string[] }) {
    await this.maySchedule(ctx, user, dto.reportId);
    const r = { id: dto.reportId };
    const ids = [...new Set(dto.recipientIds)];
    // Each recipient must open the report today; at send time it is checked again.
    for (const id of ids)
      if ((await this.copy(ctx.organizationId!, dto.reportId, id, false)).gets === 'nothing') throw new BadRequestException('Each recipient must be someone who may open this report.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = await tx.reportSchedule.create({ data: { organizationId: c.organizationId, reportId: r.id, frequency: dto.frequency, recipients: ids, nextRunAt: nextRunAt(dto.frequency, new Date()), createdBy: c.userId! } });
      await audit(tx, c, 'library.report.scheduled', 'report_schedule', s.id, { reportId: r.id, frequency: dto.frequency, recipients: ids.length });
      return { id: s.id, nextRunAt: s.nextRunAt.toISOString() };
    });
  }

  async end(ctx: TenantContext, id: string) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = await tx.reportSchedule.findFirst({ where: { organizationId: c.organizationId, id, createdBy: c.userId!, active: true } });
      if (!s) throw new NotFoundException('No such schedule of yours.');
      await tx.reportSchedule.update({ where: { id }, data: { active: false } });
      await audit(tx, c, 'library.report.schedule_ended', 'report_schedule', id, { reportId: s.reportId });
      return { ended: true };
    });
  }

  /** The CSV this recipient may see, for the Internal reports whose area can build it; null means "link only". */
  private async attachment(r: CatalogueEntry, org: string, u: ScopeUser): Promise<{ name: string; csv: string } | null> {
    if (r.sensitivity === 'Confidential') return null;
    const ctx: TenantContext = { organizationId: org, isSuperAdmin: false, userId: u.userId, role: u.role, permissionProfileId: u.permissionProfileId };
    if (r.id.startsWith('exp.')) {
      const kind = r.id.slice(4) as ExpenseKind;
      if (!(EXPENSE_REPORTS as readonly string[]).includes(kind)) return null;
      const rep = await this.expenses.report(ctx, u, kind);
      return { name: `expenses-${kind}-${rep.from}-to-${rep.to}.csv`, csv: toCsv(rep) };
    }
    if (r.id === 'learning.compliance') return { name: 'compliance-training.csv', csv: await this.learning.exportCsv(ctx, u, null) };
    return null;
  }

  /** Job: due schedules; each recipient gets their own copy (or nothing, if they lost the report). */
  async sendDue(now = new Date()): Promise<number> {
    const due = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.reportSchedule.findMany({ where: { active: true, nextRunAt: { lte: now } }, take: 100 }));
    let sent = 0;
    for (const d of due) {
      // Claim the run first, so two API instances never send the same one twice.
      const claimed = await this.tenantPrisma.forTenant({ organizationId: d.organizationId, isSuperAdmin: false }, (tx) => tx.reportSchedule.updateMany({ where: { id: d.id, active: true, nextRunAt: d.nextRunAt }, data: { nextRunAt: nextRunAt(d.frequency as Frequency, now), lastRunAt: now } }));
      if (!claimed.count) continue;
      // Part 3: a schedule whose owner no longer opens the report pauses (nothing is sent; it resumes if they regain it).
      const owner = await this.copy(d.organizationId, d.reportId, d.createdBy, false);
      if (owner.gets === 'nothing') {
        await this.tenantPrisma.forTenant({ organizationId: d.organizationId, isSuperAdmin: false }, async (tx) => {
          await tx.reportSchedule.update({ where: { id: d.id }, data: { lastResult: 'Paused: the owner no longer opens this report' } });
          await audit(tx, { organizationId: d.organizationId, isSuperAdmin: false, userId: null }, 'library.report.schedule_paused', 'report_schedule', d.id, { reportId: d.reportId });
        });
        await this.notifications
          .notifySystem({ organizationId: d.organizationId, isSuperAdmin: false }, [d.createdBy], 'library.report.schedule_paused', { entityType: 'report_schedule', entityId: d.id, contextText: `Your scheduled report "${owner.name || 'report'}" is paused: you no longer open it.`.slice(0, 500), linkPath: '/yx/analytics/schedules' }, null)
          .catch((e: Error) => this.logger.warn(`paused-schedule notice: ${e.message}`));
        continue;
      }
      let ok = 0;
      const noWork: string[] = [];
      const lost: string[] = [];
      let title = owner.name;
      for (const userId of d.recipients) {
        try {
          const to = await this.workEmail(d.organizationId, userId);
          const c = await this.copy(d.organizationId, d.reportId, userId, !!to?.workEmail);
          if (c.gets === 'nothing') {
            lost.push(userId);
            continue;
          }
          if (!to?.workEmail) {
            noWork.push(userId);
            continue;
          }
          const nm = c.name || title;
          title = nm;
          const link = `${webOrigin()}${c.href}`;
          const word = WORD[d.frequency as Frequency];
          const file = c.gets === 'attachment' ? c.file : undefined;
          await this.email.send({
            to: to.workEmail,
            organizationId: d.organizationId,
            subject: `Your ${word} report: ${nm}`,
            html: file ? `<p>Your ${word} report "${esc(nm)}" is attached. It holds only what you may see.</p>` : `<p>Your ${word} report "${esc(nm)}" is ready. ${c.why.startsWith('Confidential') ? 'It holds confidential data, so it is not attached. ' : ''}<a href="${esc(link)}">Sign in to YukthiX to open it</a>.</p>`,
            text: file ? `Your ${word} report "${nm}" is attached.` : `Your ${word} report "${nm}" is ready. Sign in to YukthiX to open it: ${link}`,
            ...(file ? { attachments: [{ filename: file.name, content: Buffer.from(file.csv) }] } : {}),
          });
          ok++;
        } catch (e) {
          this.logger.warn(`Scheduled report not sent: ${(e as Error).message}`);
        }
      }
      sent += ok;
      const skipped = `${noWork.length ? ` · ${noWork.length} without a work email` : ''}${lost.length ? ` · ${lost.length} no longer open it` : ''}`;
      const names = await this.tenantPrisma.forTenant({ organizationId: d.organizationId, isSuperAdmin: false }, async (tx) => {
        await tx.reportSchedule.update({ where: { id: d.id }, data: { lastResult: `Sent to ${ok} of ${d.recipients.length}${skipped}` } });
        await audit(tx, { organizationId: d.organizationId, isSuperAdmin: false, userId: null }, 'library.report.schedule_sent', 'report_schedule', d.id, { reportId: d.reportId, sent: ok, recipients: d.recipients.length, noWorkEmail: noWork.length, noAccess: lost.length });
        const who = async (ids: string[]) => (ids.length ? (await tx.user.findMany({ where: { organizationId: d.organizationId, id: { in: ids } }, select: { name: true, email: true } })).map((u) => u.name ?? u.email) : []);
        return { noWork: await who(noWork), lost: await who(lost) };
      });
      const list = (n: string[]) => `${n.slice(0, 5).join(', ')}${n.length > 5 ? ` and ${n.length - 5} more` : ''}`;
      const why = [names.noWork.length ? `${list(names.noWork)} (no work email on their employee record)` : '', names.lost.length ? `${list(names.lost)} (no longer open it)` : ''].filter(Boolean).join('; ');
      // The owner is told in the bell (not by email: their own login may not be a work email either).
      if (why)
        await this.notifications
          .notifySystem({ organizationId: d.organizationId, isSuperAdmin: false }, [d.createdBy], 'library.report.recipient_skipped', { entityType: 'report_schedule', entityId: d.id, contextText: `"${title}" was not sent to ${why}.`.slice(0, 500), linkPath: '/yx/analytics/schedules' }, null)
          .catch((e: Error) => this.logger.warn(`skipped-recipient notice: ${e.message}`));
    }
    return sent;
  }
}

// ------------------------------------------------------------------------------------------ the export log (2692)

/** The audit actions that are an export of company data (personal downloads of one's own payslip or review are not). */
export const EXPORT_ACTIONS: Record<string, { what: string; sensitivity: 'Internal' | 'Confidential' }> = {
  'payroll.report.exported': { what: 'Payroll report', sensitivity: 'Confidential' },
  'payroll.journal.exported': { what: 'Payroll journal', sensitivity: 'Confidential' },
  'payroll.journal.export': { what: 'Payroll journal', sensitivity: 'Confidential' },
  'payroll.file.downloaded': { what: 'Payroll bank or statutory file', sensitivity: 'Confidential' },
  'statutory.register.downloaded': { what: 'Statutory register', sensitivity: 'Confidential' },
  'time.register.exported': { what: 'Attendance register', sensitivity: 'Internal' },
  'leave.report.exported': { what: 'Leave report', sensitivity: 'Internal' },
  'expense.journal.exported': { what: 'Expense journal', sensitivity: 'Internal' },
  'expense.payout.downloaded': { what: 'Expense payout file', sensitivity: 'Confidential' },
  'people.directory.exported': { what: 'People directory', sensitivity: 'Internal' },
  // T2-G 47: headcount and attrition.
  'people.attrition.exported': { what: 'Headcount and attrition', sensitivity: 'Internal' },
  'employee.data.exported': { what: 'Employee data', sensitivity: 'Confidential' },
  'learning.report.exported': { what: 'Training compliance', sensitivity: 'Internal' },
  'learning.budgets.exported': { what: 'Training budgets', sensitivity: 'Internal' },
  'perf.dispute.exported': { what: 'Performance disputes', sensitivity: 'Confidential' },
  'desk.ticket.exported': { what: 'Helpdesk tickets', sensitivity: 'Internal' },
  'desk.ticket.export': { what: 'Helpdesk tickets', sensitivity: 'Internal' },
  'desk.change.exported': { what: 'Changes (ITSM)', sensitivity: 'Internal' },
  'desk.setup.exported': { what: 'Helpdesk set-up', sensitivity: 'Internal' },
  'staffing.invoices.exported': { what: 'Staffing invoices', sensitivity: 'Internal' },
  'clra.client_pack.downloaded': { what: 'Contract labour client pack', sensitivity: 'Internal' },
  'consultant.payout.downloaded': { what: 'Consultant payout file', sensitivity: 'Confidential' },
  'asmt.integrity_report.exported': { what: 'Test integrity report', sensitivity: 'Internal' },
  'audit.exported': { what: 'Audit log', sensitivity: 'Confidential' },
  'audit.export': { what: 'Audit log', sensitivity: 'Confidential' },
  'account.export.downloaded': { what: 'Company data export', sensitivity: 'Confidential' },
  // T2-G 45: each scheduled export to the company's storage, sent or not.
  'account.export.sent': { what: 'Scheduled company data export', sensitivity: 'Confidential' },
  'account.export.failed': { what: 'Scheduled company data export (not sent)', sensitivity: 'Confidential' },
  'exports.log.downloaded': { what: 'Export log', sensitivity: 'Internal' },
  // Report builder part 3: a built report downloaded (CSV or XLSX); its own sensitivity is in the entry.
  'analytics.report.exported': { what: 'Built report', sensitivity: 'Internal' },
};

const num = (m: Record<string, unknown>, k: string) => (typeof m[k] === 'number' ? (m[k] as number) : 0);

/** T2-G 46: the audit actions that are one import of a file, with its rows that went in and the rows that did not. */
export const IMPORT_ACTIONS: Record<string, { what: string; ok: (m: Record<string, unknown>) => number; failed: (m: Record<string, unknown>) => number }> = {
  'employee.import': { what: 'Employees', ok: (m) => num(m, 'created'), failed: (m) => num(m, 'skipped') },
  'payroll.import.staged': { what: 'Payroll inputs (checked)', ok: (m) => num(m, 'rows') - num(m, 'errors'), failed: (m) => num(m, 'errors') },
  'payroll.import.committed': { what: 'Payroll inputs (applied)', ok: (m) => num(m, 'rows'), failed: () => 0 },
  'tax.part_a.imported': { what: 'Form 16 Part A', ok: (m) => num(m, 'matched'), failed: (m) => num(m, 'unmatched') },
  'consultant.certificates.imported': { what: 'Consultant TDS certificates', ok: (m) => num(m, 'matched'), failed: (m) => num(m, 'unmatched') },
  'perf.goals.imported': { what: 'Goals', ok: (m) => num(m, 'rows'), failed: () => 0 },
  'perf.competencies.imported': { what: 'Competencies', ok: (m) => num(m, 'rows'), failed: () => 0 },
  'expense.card.statement.imported': { what: 'Card statement', ok: (m) => num(m, 'rows'), failed: () => 0 },
  'expense.fx.imported': { what: 'Exchange rates', ok: (m) => num(m, 'added') + num(m, 'changed'), failed: () => 0 },
  'desk.people.imported': { what: 'Helpdesk people', ok: (m) => num(m, 'rows'), failed: () => 0 },
  'desk.shift.imported': { what: 'Helpdesk shifts', ok: (m) => num(m, 'added'), failed: () => 0 },
  'desk.setup.imported': { what: 'Helpdesk set-up', ok: (m) => num(m, 'added'), failed: (m) => num(m, 'failed') },
  'institution.imported': { what: 'Colleges', ok: (m) => num(m, 'added'), failed: () => 0 },
};

@Injectable()
export class ExportLogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  private async must(user: ScopeUser) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, ['exports.log.view']);
    if (!has(v, 'exports.log.view') || v.actingForOther) throw new ForbiddenException('The export log needs exports.log.view.');
  }

  /** The last 500 exports (newest first), optionally from a day on. */
  async list(ctx: TenantContext, user: ScopeUser, from?: string) {
    await this.must(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.auditLog.findMany({ where: { organizationId: c.organizationId, action: { in: Object.keys(EXPORT_ACTIONS) }, ...(from ? { createdAt: { gte: new Date(`${from}T00:00:00+05:30`) } } : {}) }, orderBy: { createdAt: 'desc' }, take: 500, select: { id: true, action: true, actorName: true, actorEmail: true, metadataJson: true, createdAt: true } });
      return rows.map((r) => {
        let meta: Record<string, unknown> = {};
        try {
          meta = r.metadataJson ? (JSON.parse(r.metadataJson) as Record<string, unknown>) : {};
        } catch {
          meta = {};
        }
        const a = EXPORT_ACTIONS[r.action]!;
        const rows_ = typeof meta.rows === 'number' ? meta.rows : typeof meta.count === 'number' ? meta.count : null;
        return { id: r.id, at: r.createdAt.toISOString(), who: r.actorName ?? r.actorEmail ?? 'System', what: a.what, detail: typeof meta.name === 'string' ? meta.name : typeof meta.kind === 'string' ? meta.kind : typeof meta.report === 'string' ? meta.report : null, rows: rows_, sensitivity: meta.sensitivity === 'Confidential' ? 'Confidential' : a.sensitivity };
      });
    });
  }

  /** T2-G 46: the last 500 imports (newest first): who, when, what, rows in and rows not in. Same key as the export log. */
  async imports(ctx: TenantContext, user: ScopeUser, from?: string) {
    await this.must(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.auditLog.findMany({ where: { organizationId: c.organizationId, action: { in: Object.keys(IMPORT_ACTIONS) }, ...(from ? { createdAt: { gte: new Date(`${from}T00:00:00+05:30`) } } : {}) }, orderBy: { createdAt: 'desc' }, take: 500, select: { id: true, action: true, actorName: true, actorEmail: true, metadataJson: true, createdAt: true } });
      return rows.map((r) => {
        let meta: Record<string, unknown> = {};
        try {
          meta = r.metadataJson ? (JSON.parse(r.metadataJson) as Record<string, unknown>) : {};
        } catch {
          meta = {};
        }
        const a = IMPORT_ACTIONS[r.action]!;
        return { id: r.id, at: r.createdAt.toISOString(), who: r.actorName ?? r.actorEmail ?? 'System', what: a.what, detail: typeof meta.fileName === 'string' ? meta.fileName : typeof meta.kind === 'string' ? meta.kind : null, ok: Math.max(0, a.ok(meta)), failed: Math.max(0, a.failed(meta)) };
      });
    });
  }

  async csv(ctx: TenantContext, user: ScopeUser, from?: string) {
    const rows = await this.list(ctx, user, from);
    const cell = (v: string | number | null) => {
      const t = v == null ? '' : typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
      return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    await inCompany(this.tenantPrisma, ctx, (tx, c) => audit(tx, c, 'exports.log.downloaded', 'organization', c.organizationId, { rows: rows.length }));
    return [['When', 'Who', 'What', 'Detail', 'Rows', 'Sensitivity'], ...rows.map((r) => [r.at, r.who, r.what, r.detail, r.rows, r.sensitivity])].map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
  }
}
