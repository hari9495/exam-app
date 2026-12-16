import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit } from '../../org-structure/org-structure.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { EmailService } from '../../email/email.service';
import { OtpService } from '../../auth/otp.service';
import { appUrl, button, noticeEmail, text } from '../../email/account-emails';
import { FilesService } from '../files.service';
import { sha256 } from '../file-store';
import { cosignCertificate } from './pdf';
import { settingFor } from '../../people/probation';
import { todayIst } from '../../org-structure/org-validation';
import { addDays } from '../../lifecycle/journey-rules';

/** An opened step whose link goes out by email after the commit (the raw token is never stored). */
export type CosignLink = { org: string; to: string; name: string; role: string; title: string; token: string; reminder?: boolean };

const GONE = 'This signing link is not in use. Ask the company that sent it for a new one.';

/**
 * Answer 3327: the extra signers of a letter, after the person accepts. Each step gets an email link only when the one
 * before has signed; the signer sees only that letter, signs with "I accept" plus an email one-time code, or declines
 * with a reason (the letter stops and HR is told). Each signature adds a certificate page to the sealed copy; the letter
 * is final when the last one signs. Public by design (like the careers and web-form pages): the company comes from the
 * link and the token is checked inside its forced-RLS tenant; only its hash is kept.
 */
@Injectable()
export class LetterCosignService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly files: FilesService,
    private readonly otp: OtpService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Opens a waiting step (a new link each time: a reminder replaces the old link). */
  async openStep(tx: Tx, org: string, letterId: string, step: number, reminder = false): Promise<CosignLink | null> {
    const s = await tx.letterCosigner.findFirst({ where: { organizationId: org, letterIssueId: letterId, step, status: reminder ? 'open' : 'waiting' } });
    if (!s) return null;
    const token = randomBytes(32).toString('base64url');
    const l = await tx.letterIssue.findFirstOrThrow({ where: { organizationId: org, id: letterId }, select: { title: true, legalEntityId: true } });
    // Answer 3327: the step's own accept-by date, from when its first link goes out (a reminder keeps it).
    const c = { organizationId: org, isSuperAdmin: false } as CompanyContext;
    const by = reminder || (await settingFor(tx, c, 'letters.accept.reminders', { legalEntityId: l.legalEntityId })) !== 'on' ? undefined : new Date(`${addDays(todayIst(), Number(await settingFor(tx, c, 'letters.accept.within_days', { legalEntityId: l.legalEntityId })))}T00:00:00Z`);
    await tx.letterCosigner.update({ where: { id: s.id }, data: { status: 'open', tokenHash: sha256(Buffer.from(token)), remindedAt: new Date(), ...(by ? { acceptBy: by, overdueToldAt: null } : {}) } }); // remindedAt: when the last link went out
    return { org, to: s.email, name: s.name, role: s.roleLabel, title: l.title, token, reminder };
  }

  async sendLink(link: CosignLink | null) {
    if (!link) return;
    const company = await this.tenantPrisma.forTenant({ organizationId: link.org, isSuperAdmin: false }, (tx) => tx.organization.findUnique({ where: { id: link.org }, select: { name: true } }));
    const name = company?.name ?? 'A company';
    const mail = await noticeEmail({
      to: link.to,
      company: name,
      subject: `${link.reminder ? 'Reminder: ' : ''}${name} asks you to sign a letter`,
      heading: `Dear ${link.name}, please sign as ${link.role}`,
      blocks: [text(`${name} asks you to read and sign "${link.title}" as ${link.role}. Open the link, read the letter, then sign with a one-time code sent to this email, or decline with a reason.${link.reminder ? ' Earlier links no longer work.' : ''}`), button('Read and sign', appUrl(`/yx/sign/${encodeURIComponent(link.org)}/${encodeURIComponent(link.token)}`))],
    });
    await this.email.send({ to: link.to, organizationId: link.org, subject: mail.subject, html: mail.html }).catch(() => undefined);
  }

  /** An extra signer who already signed hears that the letter was recalled (answer 3327). */
  async sendRecalled(org: string, s: { to: string; name: string }, what: string) {
    const company = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, (tx) => tx.organization.findUnique({ where: { id: org }, select: { name: true } }));
    const mail = await noticeEmail({ to: s.to, company: company?.name ?? 'A company', subject: 'A letter you signed was recalled', heading: `Dear ${s.name}, a letter you signed was recalled`, blocks: [text(`${what}. Your signature no longer counts, and there is nothing more to do.`)] });
    await this.email.send({ to: s.to, organizationId: org, subject: mail.subject, html: mail.html }).catch(() => undefined);
  }

  private async asPublic<T>(org: string, fn: (tx: Tx, c: CompanyContext) => Promise<T>): Promise<T> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(org)) throw new NotFoundException(GONE);
    const c = { organizationId: org, isSuperAdmin: false, userId: null } as CompanyContext;
    return this.tenantPrisma.forTenant(c, (tx) => fn(tx, c)).catch((e: unknown) => {
      if (e instanceof HttpException) throw e;
      if (/invalid input syntax for type uuid/i.test(String((e as Error).message))) throw new NotFoundException(GONE);
      throw e;
    });
  }

  private async step(tx: Tx, org: string, token: string) {
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw new NotFoundException(GONE);
    const s = await tx.letterCosigner.findFirst({ where: { organizationId: org, tokenHash: sha256(Buffer.from(token)) } });
    if (!s) throw new NotFoundException(GONE);
    const l = await tx.letterIssue.findFirstOrThrow({ where: { organizationId: org, id: s.letterIssueId } });
    const steps = await tx.letterCosigner.count({ where: { organizationId: org, letterIssueId: l.id } });
    return { s, l, steps };
  }

  /** The copy this signer reads and signs: the acceptance copy, or the copy with the step before's certificate. */
  private async copyFor(tx: Tx, org: string, l: { id: string; acceptanceFileId: string | null }, step: number) {
    const before = step > 1 ? await tx.letterCosigner.findFirst({ where: { organizationId: org, letterIssueId: l.id, step: step - 1, status: 'signed' }, select: { fileId: true } }) : null;
    const id = before?.fileId ?? l.acceptanceFileId;
    if (!id) throw new ConflictException(GONE);
    return tx.file.findFirstOrThrow({ where: { organizationId: org, id } });
  }

  /** What the signer sees: that letter only (its title, reference, company), their own role and where it stands. */
  view(org: string, token: string) {
    return this.asPublic(org, async (tx) => {
      const { s, l, steps } = await this.step(tx, org, token);
      if (s.status === 'open' && !s.openedAt) await tx.letterCosigner.update({ where: { id: s.id }, data: { openedAt: new Date() } });
      const company = await tx.organization.findUnique({ where: { id: org }, select: { name: true } });
      return {
        company: company?.name ?? '',
        letter: { title: l.title, referenceNo: l.referenceNo, issuedAt: l.issuedAt?.toISOString() ?? null },
        signer: { name: s.name, role: s.roleLabel, step: s.step, steps },
        // The letter stopped (recalled, or an earlier signer declined): nothing more to do here.
        status: l.status !== 'issued' ? 'stopped' : s.status,
        signedAt: s.signedAt?.toISOString() ?? null,
      };
    });
  }

  /** The PDF they read: the copy they are asked to sign, or, once signed, the copy with their own page. */
  file(org: string, token: string) {
    return this.asPublic(org, async (tx) => {
      const { s, l } = await this.step(tx, org, token);
      if (l.status !== 'issued' || !['open', 'signed'].includes(s.status)) throw new NotFoundException(GONE);
      const f = s.status === 'signed' ? await tx.file.findFirstOrThrow({ where: { organizationId: org, id: s.fileId! } }) : await this.copyFor(tx, org, l, s.step);
      await audit(tx, { organizationId: org, isSuperAdmin: false, userId: null } as CompanyContext, 'letter.cosign_viewed', 'letter_issue', l.id, { step: s.step });
      return { file: await this.files.bytes(f), name: `${(l.referenceNo ?? 'letter').replace(/[^A-Za-z0-9]+/g, '-')}.pdf`, contentType: 'application/pdf' };
    });
  }

  private otpKey = (org: string, stepId: string) => `letter-cosign:${org}:${stepId}`;

  /** A one-time code to the signer's email (the same send limits as every code). Never logged; only its hash is kept. */
  async code(org: string, token: string, ip: string | null) {
    const s = await this.asPublic(org, async (tx) => {
      const { s, l } = await this.step(tx, org, token);
      if (l.status !== 'issued' || s.status !== 'open') throw new ConflictException('This letter is not waiting for your signature.');
      return s;
    });
    await this.otp.reserveSend(this.otpKey(org, s.id), ip);
    const code = await this.otp.issue(this.otpKey(org, s.id), { channel: 'email' });
    this.otp.deliver('email', s.email, code, 'mfa', org, { userId: '' });
    return { sent: true, channel: 'email' as const, to: s.email.replace(/^(.).*(@.*)$/, '$1•••$2') };
  }

  /** "I accept" plus the code: their certificate page is added; the next step opens, or the letter is final. */
  async sign(org: string, token: string, dto: { code: string; accept: boolean }, ev: { ip: string | null; device: string | null }) {
    if (!dto.accept) throw new BadRequestException('Tick "I accept" to sign the letter.');
    const pre = await this.asPublic(org, async (tx) => {
      const { s, l, steps } = await this.step(tx, org, token);
      if (l.status !== 'issued' || s.status !== 'open') throw new ConflictException('This letter is not waiting for your signature.');
      const f = await this.copyFor(tx, org, l, s.step);
      return { s, l, steps, copy: await this.files.bytes(f) };
    });
    if (!(await this.otp.check(this.otpKey(org, pre.s.id), dto.code))) throw new UnauthorizedException('That code is not right or has expired. Ask for a new one.');
    const at = new Date();
    const { s, l, steps } = pre;
    const signed = await cosignCertificate(pre.copy, { title: l.title, referenceNo: l.referenceNo!, letterSha256: l.sha256!, copySha256: sha256(pre.copy), step: s.step, steps, name: s.name, role: s.roleLabel, at: at.toISOString(), ip: ev.ip, device: ev.device });
    const out = await this.asPublic(org, async (tx, c) => {
      const file = await this.files.storeIn(tx, c, { area: 'letters', name: `${l.referenceNo!.replace(/[^A-Za-z0-9]+/g, '-')}-signed-${s.step}.pdf`, data: signed, allowedMime: ['application/pdf'], maxMb: 30, via: 'system' });
      await tx.file.update({ where: { id: file.id }, data: { scanStatus: 'clean', scanDetail: 'generated by YukthiX', scannedAt: new Date() } });
      const evidence = { at: at.toISOString(), ip: ev.ip, device: ev.device, channel: 'email', name: s.name, role: s.roleLabel, step: s.step, letterSha256: l.sha256, copySha256: sha256(signed) };
      const n = await tx.letterCosigner.updateMany({ where: { organizationId: org, id: s.id, status: 'open' }, data: { status: 'signed', signedAt: at, evidence, fileId: file.id } });
      if (!n.count) throw new ConflictException('This letter is not waiting for your signature.');
      await audit(tx, c, 'letter.cosigned', 'letter_issue', l.id, evidence);
      const next = await this.openStep(tx, org, l.id, s.step + 1);
      if (!next) {
        await tx.letterIssue.update({ where: { id: l.id }, data: { finalFileId: file.id, completedAt: at } });
        await audit(tx, c, 'letter.completed', 'letter_issue', l.id, { steps, finalSha256: sha256(signed) });
      }
      return { next };
    });
    await this.sendLink(out.next);
    if (!out.next && l.requestedBy) await this.notifications.notifySystem({ organizationId: org, isSuperAdmin: false }, [l.requestedBy], 'letter.signed', { entityType: 'letter_issue', entityId: l.id, contextText: `${l.title} was signed by everyone`, linkPath: '/yx/people/letters' }, { subject: 'A letter was signed by everyone', html: '<p>Every signer has signed a letter you issued in YukthiX.</p>' }).catch(() => undefined);
    return { signed: true, signedAt: at.toISOString(), final: !out.next };
  }

  /** A decline stops the letter: later steps are cancelled and HR is told, with the reason. */
  async decline(org: string, token: string, reason: string) {
    const why = reason.trim().slice(0, 500);
    if (why.length < 3) throw new BadRequestException('Say why you decline (3 characters or more).');
    const l = await this.asPublic(org, async (tx, c) => {
      const { s, l } = await this.step(tx, org, token);
      if (l.status !== 'issued' || s.status !== 'open') throw new ConflictException('This letter is not waiting for your signature.');
      await tx.letterCosigner.update({ where: { id: s.id }, data: { status: 'declined', declineReason: why, tokenHash: null } });
      await tx.letterCosigner.updateMany({ where: { organizationId: org, letterIssueId: l.id, step: { gt: s.step }, status: 'waiting' }, data: { status: 'cancelled' } });
      await audit(tx, c, 'letter.cosign_declined', 'letter_issue', l.id, { step: s.step, role: s.roleLabel, reason: why });
      return { ...l, role: s.roleLabel, name: s.name, stepId: s.id };
    });
    await this.otp.discard(this.otpKey(org, l.stepId));
    const to = [l.requestedBy, l.issuedBy].filter((x): x is string => Boolean(x));
    if (to.length) await this.notifications.notifySystem({ organizationId: org, isSuperAdmin: false }, [...new Set(to)], 'letter.cosign_declined', { entityType: 'letter_issue', entityId: l.id, contextText: `${l.name} (${l.role}) declined ${l.title}: ${why}`, linkPath: '/yx/people/letters' }, { subject: 'An extra signer declined a letter', html: `<p>${`${l.name} (${l.role}) declined ${l.title}: ${why}`.replace(/[<>&]/g, '')}</p>` }).catch(() => undefined);
    return { declined: true };
  }
}
