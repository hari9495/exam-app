import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import JSZip from 'jszip';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { settingFor } from '../people/probation';
import type { ScopeUser, Viewer } from '../access/scope';
import { localOf } from '../documents/payslip-languages';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StatutoryRulesService } from '../statutory/statutory.service';
import { inForce } from '../statutory/evaluator';
import { dateOf } from '../time/time-core';
import type { ConfirmationDto } from './dto';
import type { QueryRaiseDto, QueryUpdateDto } from './dto-5d';
import { entitiesFor, payHolders, payScope, payViewer, publishesAlone, requireSelf, systemAdmins, withPayScope } from './pay-access';
import { payslipValues, renderPayslipPdf, type SlipData } from './payslip-pdf';
import { periodDates } from './pay-dates';
import { plainSalary, splitAmounts, splitsAt, SPLIT_LABEL } from '../people/pay-split';
import { sha256 } from './pay-file-store';

// Payslips to employees (M03-BUILD-DESIGN §9.8, §11.1, PAY-4.04 … 4.06): publish an approved run (step-up, typed phrase)
// with an in-app notice (no amounts outside the app, P04 Q6); the employee's own payslips and a single-use 60-second link
// to the PDF, rendered from the stored lines with a name / time watermark and audited with its hash; the PDF by email
// when the company turns it on (password protected, YX-NTF-15); payslip queries between the employee and payroll.

const LINK_SECONDS = 60;
const EMAIL_LINK_DAYS = 7;
const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');
const istNow = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' ');
type Slip = Prisma.PayslipGetPayload<object>;
type Reply = { by: string; byName: string; side: 'employee' | 'payroll'; at: string; text: string };

@Injectable()
export class PayslipsService {
  private readonly logger = new Logger(PayslipsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly rules: StatutoryRulesService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  private async viewer(user: ScopeUser) {
    const v = await payViewer(this.prisma, this.tenantPrisma, user);
    requireSelf(v);
    return v;
  }

  /** The signed-in person's employee records (their login, or a person merged into it). */
  private async mine(tx: Tx): Promise<string[]> {
    const [{ ids }] = await tx.$queryRaw<{ ids: string[] }[]>`SELECT app_current_employee_ids()::text[] AS ids`;
    return ids ?? [];
  }

  /** Which of these runs are published (a definer function: the runs table is payroll staff's). */
  private async published(tx: Tx, org: string, runIds: string[]): Promise<Set<string>> {
    if (!runIds.length) return new Set();
    const [{ ids }] = await tx.$queryRaw<{ ids: string[] }[]>`SELECT payroll_runs_published(${org}::uuid, ${[...new Set(runIds)]}::uuid[])::text[] AS ids`;
    return new Set(ids ?? []);
  }

  /** The person's own published, approved payslip; anything else is "not found". */
  private async ownSlip(tx: Tx, c: CompanyContext, id: string) {
    const me = await this.mine(tx);
    const s = await tx.payslip.findFirst({ where: { organizationId: c.organizationId, id, employeeId: { in: me }, status: 'approved' } });
    if (!s || !s.runId || !(await this.published(tx, c.organizationId, [s.runId])).has(s.runId)) throw new NotFoundException('Not found');
    return s;
  }

  // ------------------------------------------------------------------------------------------ publish (PAY-4.04)

  /** Enterprise E5 (O17): the day a run's payslips are shown to employees (null: when published). */
  private async releaseOn(tx: Tx, org: string, run: Prisma.PayrollRunGetPayload<object>) {
    if (run.runType !== 'regular') return null;
    const g = await tx.payGroup.findFirst({ where: { organizationId: org, id: run.payGroupId } });
    return g && g.frequency === 'monthly' ? (await periodDates(tx, org, g, dateOf(run.periodStart).slice(0, 7))).release : null;
  }

  /**
   * PAY-09 with answer 2657: published payslips stay hidden from employees until the pay group's release date; releasing
   * them before it ("release now") needs a reason. Employees are told on the release day (releaseDue), or now.
   */
  async publish(ctx: TenantContext, user: ScopeUser, runId: string, confirmation: ConfirmationDto, selfApprovalReason?: string, release: { now: boolean; reason?: string } = { now: false }) {
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const ids = await entitiesFor(tx, c, v, 'payroll.payslip.publish');
      await payScope(tx, ids);
      await tx.$queryRaw`SELECT id FROM payroll_runs WHERE organization_id = ${org}::uuid AND id = ${runId}::uuid FOR UPDATE`;
      const run = await tx.payrollRun.findFirst({ where: { organizationId: org, id: runId } });
      if (!run || !ids.includes(run.legalEntityId)) throw new NotFoundException('Not found');
      if (!['approved', 'paid'].includes(run.status)) throw new ConflictException('Payslips are published once the payroll is approved.');
      if (run.publishedAt) throw new ConflictException('These payslips are already published.');
      const slips = await tx.payslip.findMany({ where: { organizationId: org, runId: run.id, calcVersion: run.calcVersion, status: 'approved' } });
      const phrase = `PUBLISH ${slips.length}`;
      if (confirmation.phrase !== phrase) throw new BadRequestException(`Type ${phrase} to confirm.`);
      // PAY-09: the sole payroll admin publishes alone only with a reason; it is kept in the audit event and the System Admins are told.
      const alone = await publishesAlone(tx, org, run.legalEntityId, v.userId!);
      if (alone && !selfApprovalReason) throw new BadRequestException({ statusCode: 400, code: 'SELF_APPROVAL_REASON', message: 'No one else can publish these payslips: give a reason to publish them yourself (the System Admins are told).' });
      const releaseOn = await this.releaseOn(tx, org, run);
      const later = !!releaseOn && releaseOn > todayIst();
      if (later && release.now && !release.reason) throw new BadRequestException({ statusCode: 400, code: 'RELEASE_REASON', message: `These payslips are released on ${releaseOn}. Give a reason to release them now.` });
      const scheduled = later && !release.now;
      const now = new Date();
      await tx.payrollRun.update({ where: { id: run.id }, data: { publishedAt: now, releaseAt: scheduled ? new Date(`${releaseOn}T00:00:00+05:30`) : now, releaseReason: later && release.now ? release.reason! : null, releaseNoticedAt: scheduled ? null : now, version: { increment: 1 } } });
      await audit(tx, c, 'payslip.published', 'payroll_run', run.id, { people: slips.length, confirmed: { phrase: confirmation.phrase, impact: confirmation.impact }, selfApproval: alone, reason: alone ? selfApprovalReason : null, releaseOn: scheduled ? releaseOn : null, releasedEarly: later && release.now ? { due: releaseOn, reason: release.reason } : null });
      const people = await tx.employee.findMany({ where: { organizationId: org, id: { in: slips.map((s) => s.employeeId) } }, select: { id: true, userId: true } });
      const emailOn = (await settingFor(tx, c, 'payroll.payslip_email', { legalEntityId: run.legalEntityId })) === 'on';
      return { run, slips, users: people.map((p) => p.userId).filter((u): u is string => Boolean(u)), emailOn, admins: alone ? await systemAdmins(tx, org) : [], scheduled: scheduled ? releaseOn : null };
    });
    const org = ctx.organizationId!;
    const month = dateOf(out.run.periodStart).slice(0, 7);
    if (out.admins.length)
      await this.notifications
        .notifySystem({ organizationId: org, isSuperAdmin: false }, out.admins, 'payroll.payslip.published', { entityType: 'payroll_run', entityId: out.run.id, contextText: `Payslips for ${month} were published by the only payroll admin. Reason: ${selfApprovalReason}`, linkPath: `/yx/payroll/runs/${out.run.id}` }, { subject: 'Payslips published by the only payroll admin', html: '<p>Payslips were published by the only payroll admin, with a reason. Open YukthiX to see it.</p>' })
        .catch((e) => this.logger.warn(`self-publish notice: ${(e as Error).message}`));
    // Answer 2657: a scheduled release tells the employees on the day (releaseDue).
    if (out.scheduled) return { id: out.run.id, publishedPeople: out.slips.length, emailed: null, releaseOn: out.scheduled };
    const emailed = await this.tellReleased(org, out.run, out.slips, out.users, out.emailOn);
    return { id: out.run.id, publishedPeople: out.slips.length, emailed, releaseOn: null };
  }

  /** Tells the employees their payslips are ready (in the app, and by a link email when the company sends them). */
  private async tellReleased(org: string, run: Prisma.PayrollRunGetPayload<object>, slips: Slip[], users: string[], emailOn: boolean) {
    const out = { run, users };
    const month = dateOf(run.periodStart).slice(0, 7);
    await this.notifications
      .notifySystem(
        { organizationId: org, isSuperAdmin: false },
        out.users,
        'payroll.payslip.published',
        { entityType: 'payroll_run', entityId: out.run.id, contextText: `Your payslip for ${month} is ready.`, linkPath: '/yx/me/payslips' },
        { subject: 'Your payslip is ready', html: '<p>Your payslip is ready. Open YukthiX to see it.</p>' },
      )
      .catch((e) => this.logger.warn(`payslip notices: ${(e as Error).message}`));
    return emailOn ? this.emailAll(org, slips) : null;
  }

  /** Enterprise E5 (O17): published runs whose release time has come are told to their employees once. Returns how many. */
  async releaseDue(): Promise<number> {
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.organization.findMany({ select: { id: true } }));
    let n = 0;
    for (const o of orgs) {
      const due = await this.tenantPrisma.forTenant({ organizationId: o.id, isSuperAdmin: false }, async (tx) => {
        await payScope(tx, (await tx.legalEntity.findMany({ where: { organizationId: o.id }, select: { id: true } })).map((e) => e.id));
        const runs = await tx.payrollRun.findMany({ where: { organizationId: o.id, publishedAt: { not: null }, releaseNoticedAt: null, releaseAt: { lte: new Date() } } });
        const out = [];
        for (const run of runs) {
          // Claimed first, so two workers never tell twice.
          const claimed = await tx.payrollRun.updateMany({ where: { id: run.id, releaseNoticedAt: null }, data: { releaseNoticedAt: new Date() } });
          if (!claimed.count) continue;
          const slips = await tx.payslip.findMany({ where: { organizationId: o.id, runId: run.id, calcVersion: run.calcVersion, status: 'approved' } });
          const people = await tx.employee.findMany({ where: { organizationId: o.id, id: { in: slips.map((s) => s.employeeId) } }, select: { userId: true } });
          const emailOn = (await settingFor(tx, { organizationId: o.id, isSuperAdmin: false, userId: null } as unknown as CompanyContext, 'payroll.payslip_email', { legalEntityId: run.legalEntityId })) === 'on';
          out.push({ run, slips, users: people.map((p) => p.userId).filter((u): u is string => Boolean(u)), emailOn });
        }
        return out;
      });
      for (const d of due) {
        await this.tellReleased(o.id, d.run, d.slips, d.users, d.emailOn);
        n++;
      }
    }
    return n;
  }

  /**
   * PAY-4.05 with founder decision 5e-D1 (9 Oct 2026): never a PDF by email. Each employee with an active sign-in gets a link
   * to their payslip in the app: it works only after they sign in, only for them, only for that payslip, and expires.
   * The email has no pay figures (P04 Q6).
   * ponytail: sent one by one after publishing; move to a queue if a run's emails take too long.
   */
  private async emailAll(org: string, slips: Slip[]) {
    const base = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
    let sent = 0;
    let noEmail = 0;
    for (const s of slips) {
      try {
        const r = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, async (tx) => {
          await payScope(tx, [s.legalEntityId]);
          const e = await tx.employee.findFirst({ where: { organizationId: org, id: s.employeeId }, select: { userId: true } });
          const u = e?.userId ? await tx.user.findFirst({ where: { organizationId: org, id: e.userId, status: 'active' }, select: { id: true, email: true } }) : null;
          if (!u?.email) return null;
          const token = randomBytes(32).toString('base64url');
          await tx.payslipLink.create({
            data: {
              organizationId: org,
              legalEntityId: s.legalEntityId,
              employeeId: s.employeeId,
              payslipId: s.id,
              tokenHash: tokenHash(token),
              userId: u.id,
              purpose: 'view',
              expiresAt: new Date(Date.now() + EMAIL_LINK_DAYS * 86_400_000),
            },
          });
          return { to: u.email, token };
        });
        if (!r) {
          noEmail++;
          continue;
        }
        const month = new Date(`${dateOf(s.periodStart).slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        await this.email.send({
          to: r.to,
          subject: `Your payslip for ${month} is ready`,
          html: `<p>Your payslip for ${month} is ready in YukthiX.</p><p><a href="${base}/yx/me/payslips?open=${r.token}">Open your payslip</a> (you sign in first). The link works for ${EMAIL_LINK_DAYS} days and only for you.</p>`,
        });
        sent++;
      } catch (e) {
        noEmail++;
        this.logger.warn(`payslip email ${s.id}: ${(e as Error).message}`);
      }
    }
    return { sent, noEmail };
  }

  /** The emailed link (5e-D1): only the person it was sent to, once signed in, within its days; it opens that one payslip. */
  async openEmailLink(ctx: TenantContext, user: ScopeUser, token: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const l = await tx.payslipLink.findFirst({ where: { organizationId: c.organizationId, tokenHash: tokenHash(token), purpose: 'view' } });
      if (!l || l.userId !== v.userId || l.expiresAt < new Date()) throw new NotFoundException('This link has expired or is not yours. Your payslips are under Me › Payslips.');
      const s = await this.ownSlip(tx, c, l.payslipId);
      if (!l.usedAt) await tx.payslipLink.update({ where: { id: l.id }, data: { usedAt: new Date() } });
      await audit(tx, c, 'payroll.payslip.email_link_opened', 'payslip', s.id, { employeeId: s.employeeId });
      return { payslipId: s.id, month: dateOf(s.periodStart).slice(0, 7) };
    });
  }

  // ------------------------------------------------------------------------------------------ the employee's payslips

  async mySlips(ctx: TenantContext, user: ScopeUser) {
    await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const me = await this.mine(tx);
      const slips = await tx.payslip.findMany({
        where: { organizationId: c.organizationId, employeeId: { in: me }, status: 'approved', runId: { not: null } },
        orderBy: { periodStart: 'desc' },
        take: 120,
      });
      const pub = await this.published(
        tx,
        c.organizationId,
        slips.map((s) => s.runId!),
      );
      return slips
        .filter((s) => pub.has(s.runId!))
        .map((s) => ({
          id: s.id,
          month: dateOf(s.periodStart).slice(0, 7),
          runType: s.runType,
          gross: s.gross.toFixed(2),
          deductions: s.deductions.toFixed(2),
          net: s.net.toFixed(2),
          paymentStatus: s.paymentStatus,
          verify: s.verify,
        }));
    });
  }

  /**
   * Home's "Net pay" card (PLT-02): only when the company shows pay on the employee home (home.pay_on_employee_home,
   * off by default). The person's own latest regular published payslip and the one before it; never anyone else's.
   */
  async homePay(ctx: TenantContext, user: ScopeUser): Promise<{ shown: false } | { shown: true; latest: { id: string; month: string; net: string } | null; previous: { month: string; net: string } | null }> {
    const on = await inCompany(this.tenantPrisma, ctx, async (tx, c) => (await settingFor(tx, c, 'home.pay_on_employee_home', { legalEntityId: '' })) === 'on');
    if (!on) return { shown: false };
    const [latest, previous] = (await this.mySlips(ctx, user)).filter((s) => s.runType === 'regular');
    return { shown: true, latest: latest ? { id: latest.id, month: latest.month, net: latest.net } : null, previous: previous ? { month: previous.month, net: previous.net } : null };
  }

  /** A single-use link (60 seconds) to the PDF of one's own published payslip; asking for it is audited. */
  async pdfLink(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = await this.ownSlip(tx, c, id);
      const token = randomBytes(32).toString('base64url');
      await tx.payslipLink.create({
        data: {
          organizationId: c.organizationId,
          legalEntityId: s.legalEntityId,
          employeeId: s.employeeId,
          payslipId: s.id,
          tokenHash: tokenHash(token),
          userId: v.userId!,
          expiresAt: new Date(Date.now() + LINK_SECONDS * 1000),
        },
      });
      await audit(tx, c, 'payroll.payslip.link_issued', 'payslip', s.id, { employeeId: s.employeeId });
      return { path: `/payroll/payslip-downloads/${token}`, expiresInSeconds: LINK_SECONDS };
    });
  }

  /** T2-B 65 (answer 2863): the person's own published payslips of a tax year ("2026-27"), oldest first. */
  private async yearSlips(tx: Tx, c: CompanyContext, taxYear: string) {
    const start = Number(taxYear.slice(0, 4));
    const me = await this.mine(tx);
    const slips = await tx.payslip.findMany({
      where: { organizationId: c.organizationId, employeeId: { in: me }, status: 'approved', runId: { not: null }, periodStart: { gte: new Date(`${start}-04-01T00:00:00Z`), lt: new Date(`${start + 1}-04-01T00:00:00Z`) } },
      orderBy: [{ periodStart: 'asc' }, { runType: 'desc' }],
      take: 60,
    });
    const pub = await this.published(tx, c.organizationId, slips.map((s) => s.runId!));
    return slips.filter((s) => pub.has(s.runId!));
  }

  /** T2-B 65: a single-use 60-second link to one zip of a tax year's payslips (the person's own, published). */
  async yearLink(ctx: TenantContext, user: ScopeUser, taxYear: string) {
    const v = await this.viewer(user);
    const m = /^(\d{4})-(\d{2})$/.exec(taxYear);
    if (!m || (Number(m[1]) + 1) % 100 !== Number(m[2])) throw new BadRequestException('Give the tax year as 2026-27.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const slips = await this.yearSlips(tx, c, taxYear);
      const last = slips[slips.length - 1];
      if (!last) throw new NotFoundException('You have no payslips for that tax year.');
      const token = randomBytes(32).toString('base64url');
      await tx.payslipLink.create({
        data: { organizationId: c.organizationId, legalEntityId: last.legalEntityId, employeeId: last.employeeId, payslipId: last.id, tokenHash: tokenHash(token), purpose: 'year', userId: v.userId!, expiresAt: new Date(Date.now() + LINK_SECONDS * 1000) },
      });
      await audit(tx, c, 'payroll.payslip.year_link_issued', 'payslip', last.id, { employeeId: last.employeeId, taxYear, payslips: slips.length });
      return { path: `/payroll/payslip-downloads/${token}`, expiresInSeconds: LINK_SECONDS, payslips: slips.length };
    });
  }

  /** Uses the link once, as the person it was made for; the PDF is drawn from the stored lines and watermarked. */
  async download(ctx: TenantContext, user: ScopeUser, token: string) {
    const v = await this.viewer(user);
    return inCompany(
      this.tenantPrisma,
      ctx,
      async (tx, c) => {
        const gone = () => new NotFoundException('This link has been used or has expired. Ask for a new one.');
        const l = await tx.payslipLink.findFirst({ where: { organizationId: c.organizationId, tokenHash: tokenHash(token), purpose: { in: ['pdf', 'year'] } } });
        if (!l || l.userId !== v.userId || l.usedAt || l.expiresAt < new Date()) throw gone();
        if (!(await tx.payslipLink.updateMany({ where: { id: l.id, usedAt: null }, data: { usedAt: new Date() } })).count) throw gone();
        const s = await this.ownSlip(tx, c, l.payslipId);
        const me = await tx.user.findFirst({ where: { organizationId: c.organizationId, id: v.userId! }, select: { name: true, email: true } });
        const watermark = `${me?.name || me?.email || 'Employee'} · downloaded ${istNow()} IST`;
        if (l.purpose === 'year') {
          // T2-B 65: every published payslip of the link's tax year, each drawn and audited as a single download is.
          const month = dateOf(s.periodStart).slice(0, 7);
          const start = Number(month.slice(5)) >= 4 ? Number(month.slice(0, 4)) : Number(month.slice(0, 4)) - 1;
          const taxYear = `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
          const zip = new JSZip();
          for (const x of await this.yearSlips(tx, c, taxYear)) {
            const pdf = await this.render(tx, c.organizationId, x, { watermark });
            zip.file(`payslip-${dateOf(x.periodStart).slice(0, 7)}${x.runType === 'offcycle' ? `-offcycle-${x.id.slice(0, 8)}` : ''}.pdf`, pdf);
            await audit(tx, c, 'payroll.payslip.downloaded', 'payslip', x.id, { employeeId: x.employeeId, sha256: sha256(pdf), resultHash: x.resultHash, taxYear });
          }
          const file = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
          return { file, name: `payslips-${taxYear}.zip`, contentType: 'application/zip' };
        }
        const file = await this.render(tx, c.organizationId, s, { watermark });
        await audit(tx, c, 'payroll.payslip.downloaded', 'payslip', s.id, { employeeId: s.employeeId, sha256: sha256(file), resultHash: s.resultHash });
        return { file, name: `payslip-${dateOf(s.periodStart).slice(0, 7)}.pdf`, contentType: 'application/pdf' };
      },
      // A year is up to a dozen or so PDFs drawn in this transaction.
      { timeout: 60_000 },
    );
  }

  /**
   * PPL-46: the accounts a split pay sends this payslip's net to, with each amount (the split in force when the payslip
   * was approved; shortcut: the split as saved, not the bank file's rows; read the bank file when a split changes mid-run).
   */
  private async splitOf(tx: Tx, org: string, s: Slip) {
    const split = (await splitsAt(tx, org, [s.employeeId], s.approvedAt ?? new Date())).get(s.employeeId);
    if (plainSalary(split)) return null;
    const r = splitAmounts(s.net, split!, false);
    if (!r.ok) return null;
    const banks = await tx.employeeBankAccount.findMany({ where: { organizationId: org, employeeId: s.employeeId, validTo: null }, select: { purpose: true, accountLast4: true } });
    const abroad = await tx.employeeIntlBankAccount.findFirst({ where: { organizationId: org, employeeId: s.employeeId, validTo: null }, select: { ibanLast4: true } });
    return r.amounts
      .filter((x) => x.amount.gt(0))
      .map((x) => ({ label: SPLIT_LABEL[x.account], last4: (x.account === 'abroad' ? abroad?.ibanLast4 : banks.find((b) => b.purpose === x.account)?.accountLast4) ?? '····', amount: x.amount.toFixed(2) }));
  }

  /** Draws one payslip from its stored lines with the entity's active layout (every wage-slip particular shown). */
  private async render(tx: Tx, org: string, s: Slip, opts: { watermark?: string; password?: string }) {
    const month = dateOf(s.periodStart).slice(0, 7);
    const lines = await tx.payslipLine.findMany({ where: { organizationId: org, payslipId: s.id }, orderBy: { position: 'asc' } });
    const [entity, employee, employment, bank] = await Promise.all([
      tx.legalEntity.findFirstOrThrow({ where: { organizationId: org, id: s.legalEntityId }, select: { name: true } }),
      tx.employee.findFirstOrThrow({ where: { organizationId: org, id: s.employeeId }, select: { givenName: true, familyName: true } }),
      tx.employment.findFirstOrThrow({ where: { organizationId: org, id: s.employmentId }, select: { employeeCode: true } }),
      tx.employeeBankAccount.findFirst({ where: { organizationId: org, employeeId: s.employeeId, purpose: 'salary', validTo: null }, select: { accountLast4: true } }),
    ]);
    const asg = await tx.employeeAssignment.findFirst({
      where: { organizationId: org, employmentId: s.employmentId, supersededAt: null, validFrom: { lte: s.periodStart } },
      orderBy: { validFrom: 'desc' },
      select: { designationId: true },
    });
    const designation = asg ? ((await tx.designation.findFirst({ where: { organizationId: org, id: asg.designationId }, select: { name: true } }))?.name ?? '') : '';
    const layout = await withPayScope(tx, [s.legalEntityId], () =>
      tx.payslipLayout.findFirst({ where: { organizationId: org, legalEntityId: s.legalEntityId, status: 'active' }, orderBy: { version: 'desc' } }),
    );
    const mandatory = (inForce(await this.rules.published(), 'IN.WAGESLIP', ['IN'], `${month}-01`)?.values.mandatory as { key: string; label: string }[] | undefined) ?? [];
    const blocks = [...((layout?.blocks as { key: string; shown: boolean }[] | undefined) ?? [])];
    for (const m of mandatory) if (!blocks.some((b) => b.key === m.key && b.shown)) blocks.push({ key: m.key, shown: true });
    const data: SlipData = {
      employerName: entity.name,
      employeeName: [employee.givenName, employee.familyName].filter(Boolean).join(' '),
      employeeCode: employment.employeeCode,
      designation,
      month,
      gross: s.gross.toFixed(2),
      deductions: s.deductions.toFixed(2),
      net: s.net.toFixed(2),
      lines: lines.map((l) => ({ code: l.componentCode, name: l.name, kind: l.kind, amount: l.amount.toFixed(2), quantity: l.quantity?.toFixed(2) ?? null, ...(l.separate ? { separate: true } : {}) })),
      bankLast4: bank?.accountLast4 ?? null,
      bankSplit: await this.splitOf(tx, org, s),
      resultHash: s.resultHash,
      paidIn: s.payCurrency ? { currency: s.payCurrency, net: s.netInPayCurrency!.toFixed(2), rupeesPerUnit: s.fxRate!.toFixed(4), rateDate: dateOf(s.fxRateDate!) } : null,
    };
    const labels: Record<string, string> = Object.fromEntries(mandatory.map((m) => [m.key, m.label]));
    // D3 (M05): reimbursements are their own section, paid in net pay and not part of gross.
    if (data.lines.some((l) => l.kind === 'reimbursement' && Number(l.amount) !== 0)) {
      if (!blocks.some((b) => b.key === 'reimbursements')) blocks.push({ key: 'reimbursements', shown: true });
      labels.reimbursements ??= 'Reimbursements (in net pay, not gross)';
    }
    return renderPayslipPdf(blocks, labels, localOf(layout?.languages), payslipValues(data), { title: `Payslip ${month}`, keywords: `result:${s.resultHash}`, ...opts });
  }

  // ------------------------------------------------------------------------------------------ payslip queries (PAY-4.06)

  async raise(ctx: TenantContext, user: ScopeUser, payslipId: string, dto: QueryRaiseDto) {
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const s = await this.ownSlip(tx, c, payslipId);
      if (dto.lineCode && !(await tx.payslipLine.count({ where: { organizationId: c.organizationId, payslipId: s.id, componentCode: dto.lineCode } })))
        throw new BadRequestException('That line is not on this payslip.');
      const q = await tx.payslipQuery.create({
        data: { organizationId: c.organizationId, legalEntityId: s.legalEntityId, employeeId: s.employeeId, payslipId: s.id, lineCode: dto.lineCode ?? null, text: dto.text, raisedBy: v.userId! },
      });
      await audit(tx, c, 'payslip.query.raised', 'payslip_query', q.id, { payslipId: s.id, lineCode: q.lineCode });
      return { id: q.id, handlers: (await payHolders(tx, c.organizationId, 'payroll.query.handle', s.legalEntityId, todayIst())).filter((u) => u !== v.userId) };
    });
    await this.notifications
      .notifySystem(
        { organizationId: ctx.organizationId!, isSuperAdmin: false },
        out.handlers,
        'payslip.query.raised',
        { entityType: 'payslip_query', entityId: out.id, contextText: 'An employee asked about their payslip.', linkPath: '/yx/payroll/payslip-queries' },
        { subject: 'A payslip query is waiting', html: '<p>An employee asked about their payslip. Open YukthiX to answer.</p>' },
      )
      .catch(() => undefined);
    return { id: out.id, status: 'open' };
  }

  private view(q: Prisma.PayslipQueryGetPayload<object>, mine: boolean, line: { name: string; amount: string; explanation: string | null } | null = null) {
    return {
      line,
      id: q.id,
      payslipId: q.payslipId,
      employeeId: q.employeeId,
      lineCode: q.lineCode,
      text: q.text,
      status: q.status,
      assigneeUserId: q.assigneeUserId,
      replies: q.replies,
      createdAt: q.createdAt,
      updatedAt: q.updatedAt,
      mine,
    };
  }

  /** Payroll staff see their entities' queries (not their own, which they see as the employee); everyone sees their own. */
  async list(ctx: TenantContext, user: ScopeUser, status?: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const ids = await entitiesFor(tx, c, v, 'payroll.query.handle');
      await payScope(tx, ids);
      const me = await this.mine(tx);
      const rows = await tx.payslipQuery.findMany({
        where: { organizationId: c.organizationId, ...(status ? { status } : {}), OR: [{ legalEntityId: { in: ids } }, { employeeId: { in: me } }] },
        orderBy: { updatedAt: 'desc' },
        take: 300,
      });
      // The line the query is about (PAY-20 thread): its name, amount and the explanation the calculation saved.
      const lines = await tx.payslipLine.findMany({
        where: { organizationId: c.organizationId, OR: rows.filter((q) => q.lineCode).map((q) => ({ payslipId: q.payslipId, componentCode: q.lineCode! })) },
        select: { payslipId: true, componentCode: true, name: true, amount: true, explanation: true },
      });
      const lineOf = (q: (typeof rows)[number]) => {
        const l = q.lineCode ? lines.find((x) => x.payslipId === q.payslipId && x.componentCode === q.lineCode) : undefined;
        return l ? { name: l.name, amount: l.amount.toFixed(2), explanation: l.explanation } : null;
      };
      return rows.map((q) => this.view(q, me.includes(q.employeeId), lineOf(q)));
    });
  }

  private async askerUser(tx: Tx, org: string, employeeId: string) {
    return (await tx.employee.findFirst({ where: { organizationId: org, id: employeeId }, select: { userId: true } }))?.userId ?? null;
  }

  /** People a query can be assigned to: they handle payslip queries for its legal entity; never the person who asked. */
  async handlers(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const ids = await entitiesFor(tx, c, v, 'payroll.query.handle');
      await payScope(tx, ids);
      const q = await tx.payslipQuery.findFirst({ where: { organizationId: org, id } });
      if (!q || !ids.includes(q.legalEntityId)) throw new NotFoundException('Not found');
      const asker = await this.askerUser(tx, org, q.employeeId);
      const users = await tx.user.findMany({ where: { organizationId: org, id: { in: (await payHolders(tx, org, 'payroll.query.handle', q.legalEntityId, todayIst())).filter((u) => u !== asker) } }, select: { id: true, name: true, email: true } });
      return users.map((u) => ({ userId: u.id, name: u.name || u.email, me: u.id === v.userId })).sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  /** The employee adds a reply or closes their own query; payroll replies, assigns and closes others' (never their own). */
  async update(ctx: TenantContext, user: ScopeUser, id: string, dto: QueryUpdateDto) {
    const v = await this.viewer(user);
    const out = await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      const ids = await entitiesFor(tx, c, v, 'payroll.query.handle');
      await payScope(tx, ids);
      const me = await this.mine(tx);
      await tx.$queryRaw`SELECT id FROM payslip_queries WHERE organization_id = ${org}::uuid AND id = ${id}::uuid FOR UPDATE`;
      const q = await tx.payslipQuery.findFirst({ where: { organizationId: org, id } });
      if (!q) throw new NotFoundException('Not found');
      const own = me.includes(q.employeeId);
      const staff = !own && ids.includes(q.legalEntityId);
      if (!own && !staff) throw new NotFoundException('Not found');
      if (own && (dto.assigneeUserId || (dto.status && dto.status !== 'closed'))) throw new ForbiddenException('You can reply to or close your own query; payroll answers it.');
      if (!dto.reply && !dto.status && !dto.assigneeUserId) throw new BadRequestException('Reply, change the status or assign the query.');
      if (q.status === 'closed' && dto.status !== 'open') throw new ConflictException('This query is closed.');
      if (dto.reply && ((q.replies as Reply[]) ?? []).length >= 50) throw new ConflictException('This query has 50 replies; close it and raise a new one.');
      if (dto.assigneeUserId && !(await payHolders(tx, org, 'payroll.query.handle', q.legalEntityId, todayIst())).includes(dto.assigneeUserId))
        throw new BadRequestException('Assign the query to someone who handles payslip queries for this entity.');
      if (dto.assigneeUserId && dto.assigneeUserId === (await this.askerUser(tx, org, q.employeeId))) throw new BadRequestException('A query cannot be assigned to the person who asked it.');
      // Founder 29 Oct 2026: payroll closes a query only after answering it (the employee may close their own).
      if (staff && dto.status === 'closed' && !dto.reply && !((q.replies as Reply[]) ?? []).some((r) => r.side === 'payroll'))
        throw new ConflictException('Reply to the employee before closing the query.');
      const name = (await tx.user.findFirst({ where: { organizationId: org, id: v.userId! }, select: { name: true, email: true } })) ?? { name: '', email: '' };
      const replies = [
        ...((q.replies as Reply[]) ?? []),
        ...(dto.reply ? [{ by: v.userId!, byName: name.name || name.email, side: own ? 'employee' : 'payroll', at: new Date().toISOString(), text: dto.reply } as Reply] : []),
      ];
      const status = dto.status ?? (dto.reply && staff && q.status === 'open' ? 'answered' : dto.reply && own && q.status === 'answered' ? 'open' : q.status);
      const row = await tx.payslipQuery.update({
        where: { id },
        data: { replies: replies as unknown as Prisma.InputJsonValue, status, assigneeUserId: dto.assigneeUserId ?? q.assigneeUserId, updatedAt: new Date() },
      });
      await audit(tx, c, 'payslip.query.updated', 'payslip_query', id, { status, replied: Boolean(dto.reply), assigned: dto.assigneeUserId ?? null, side: own ? 'employee' : 'payroll' });
      const to = staff ? [(await tx.employee.findFirst({ where: { organizationId: org, id: q.employeeId }, select: { userId: true } }))?.userId] : [q.assigneeUserId];
      return { view: this.view(row, own), to: to.filter((u): u is string => Boolean(u) && u !== v.userId), staff };
    });
    if (out.to.length)
      await this.notifications
        .notifySystem(
          { organizationId: ctx.organizationId!, isSuperAdmin: false },
          out.to,
          'payslip.query.updated',
          {
            entityType: 'payslip_query',
            entityId: id,
            contextText: out.staff ? 'Payroll answered your payslip query.' : 'An employee replied to a payslip query.',
            linkPath: out.staff ? '/yx/me/payslips' : '/yx/payroll/payslip-queries',
          },
          { subject: 'A payslip query was updated', html: '<p>A payslip query was updated. Open YukthiX to see it.</p>' },
        )
        .catch(() => undefined);
    return out.view;
  }
}
