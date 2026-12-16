import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import * as argon2 from 'argon2';
import { PrismaService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { ScopeUser, buildViewer, tenantWide } from '../access/scope';
import { OtpService, parseOtpIdentifier } from '../auth/otp.service';
import { KbService, SHARE_MAX_DAYS_KEY, SHARE_ON_KEY } from './kb.service';

// Answer 3310 (1): share one help article or policy with someone outside the company (setting off by default).
//   - the link token is 32 random bytes; only its SHA-256 is stored, so the table never holds a usable link;
//   - the link lasts 1, 7 or 30 days, never more than the company's maximum (and never over 30 days: CHECK);
//   - it opens only with a password (stored as an argon2 hash) or a code emailed to the named person (OtpService:
//     per-link and per-IP send limits, 5 tries a code); 5 wrong passwords lock the link for 15 minutes;
//   - every open re-reads the link, so "Stop sharing", the expiry, or the company turning sharing off ends it at once;
//   - only the published text is shared: no files, no agent-only articles, no person data; every open is audited.
export type ShareKind = 'article' | 'policy';
export const SHARE_KEY: Record<ShareKind, string> = { article: 'desk.kb.author', policy: 'policy.manage' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const MAX_TRIES = 5;
const LOCK_MS = 15 * 60_000;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const gone = () => new NotFoundException('This link has expired or was stopped. Ask the person who shared it for a new one.');
const maskEmail = (e: string) => {
  const [name, domain] = e.split('@');
  return `${name!.slice(0, 1)}${'•'.repeat(Math.max(1, name!.length - 1))}@${domain}`;
};

@Injectable()
export class KbShareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly otp: OtpService,
    private readonly kb: KbService,
  ) {}

  private async setting(tx: Tx, org: string, key: string) {
    return (await tx.setting.findFirst({ where: { organizationId: org, key, scopeType: 'tenant', scopeId: org } }))?.value;
  }
  private async on(tx: Tx, org: string) {
    return (await this.setting(tx, org, SHARE_ON_KEY)) === 'on';
  }

  private async editor(user: ScopeUser, kind: ShareKind) {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [SHARE_KEY[kind]]);
    if (!tenantWide(v, SHARE_KEY[kind]) || v.actingForOther || !v.userId) throw new ForbiddenException(`Sharing a ${kind} outside needs ${SHARE_KEY[kind]}.`);
    return v;
  }

  /** The published text an outsider may read: a published article for employees or the public, or a policy's published version. */
  private async content(tx: Tx, org: string, kind: ShareKind, id: string): Promise<{ title: string; bodyHtml: string } | null> {
    if (kind === 'article') return this.kb.sharedArticle(tx, org, id);
    const p = await tx.policyDocument.findFirst({ where: { organizationId: org, id }, select: { id: true, title: true } });
    if (!p) return null;
    const v = await tx.policyVersion.findFirst({ where: { organizationId: org, policyId: p.id, status: 'published' }, orderBy: { number: 'desc' }, select: { bodyHtml: true } });
    return v ? { title: p.title, bodyHtml: v.bodyHtml } : null;
  }

  async settings(ctx: TenantContext) {
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => ({ on: await this.on(tx, c.organizationId), maxDays: Number((await this.setting(tx, c.organizationId, SHARE_MAX_DAYS_KEY)) ?? 30) }));
  }

  async create(ctx: TenantContext, user: ScopeUser, dto: { kind: ShareKind; refId: string; days: 1 | 7 | 30; password?: string; email?: string }) {
    const v = await this.editor(user, dto.kind);
    if ((dto.password ? 1 : 0) + (dto.email ? 1 : 0) !== 1) throw new BadRequestException('Choose a password or an email code for the link.');
    const email = dto.email ? parseOtpIdentifier(dto.email) : null;
    if (dto.email && email?.kind !== 'email') throw new BadRequestException('Enter a valid email address.');
    if (dto.password && (dto.password.length < 10 || dto.password.length > 128)) throw new BadRequestException('The password needs 10 to 128 characters.');
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const org = c.organizationId;
      if (!(await this.on(tx, org))) throw new ConflictException({ code: 'KB_SHARE_OFF', message: 'Sharing outside the company is turned off in Help settings.' });
      const max = Number((await this.setting(tx, org, SHARE_MAX_DAYS_KEY)) ?? 30);
      if (dto.days > max) throw new BadRequestException(`Your company allows links for at most ${max} day${max === 1 ? '' : 's'}.`);
      const item = await this.content(tx, org, dto.kind, dto.refId);
      if (!item) throw new NotFoundException(`Only a published ${dto.kind} for employees can be shared outside.`);
      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + dto.days * 86_400_000);
      const s = await tx.kbOutsideShare.create({
        data: {
          organizationId: org,
          kind: dto.kind,
          refId: dto.refId,
          title: item.title.slice(0, 200),
          createdBy: v.userId!,
          tokenHash: hash(token),
          gate: email ? 'email' : 'password',
          passwordHash: dto.password ? await argon2.hash(dto.password, { type: argon2.argon2id }) : null,
          email: email?.value ?? null,
          expiresAt,
        },
      });
      // The audit row never holds the password, the email or the token.
      await audit(tx, c, 'kb.share.created', 'kb_outside_share', s.id, { kind: dto.kind, refId: dto.refId, days: dto.days, gate: s.gate });
      return { id: s.id, path: `/yx/share/${org}/${token}`, expiresAt: expiresAt.toISOString(), gate: s.gate };
    });
  }

  /** The item's links that still work (the editors see who made them and how often they were opened). */
  async list(ctx: TenantContext, user: ScopeUser, kind: ShareKind, refId: string) {
    await this.editor(user, kind);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const rows = await tx.kbOutsideShare.findMany({ where: { organizationId: c.organizationId, kind, refId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, take: 100 });
      return rows.map((s) => ({ id: s.id, gate: s.gate, email: s.email ? maskEmail(s.email) : null, expiresAt: s.expiresAt.toISOString(), opens: s.opens, lastOpenedAt: s.lastOpenedAt?.toISOString() ?? null, createdAt: s.createdAt.toISOString(), mine: s.createdBy === user.userId }));
    });
  }

  /** "Stop sharing": any editor of the kind may stop a link at once. */
  async stop(ctx: TenantContext, user: ScopeUser, id: string) {
    const row = await inCompany(this.tenantPrisma, ctx, (tx, c) => tx.kbOutsideShare.findFirst({ where: { organizationId: c.organizationId, id }, select: { kind: true } }));
    if (!row) throw new NotFoundException('No such link.');
    const v = await this.editor(user, row.kind as ShareKind);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const done = await tx.kbOutsideShare.updateMany({ where: { organizationId: c.organizationId, id, revokedAt: null }, data: { revokedAt: new Date(), revokedBy: v.userId! } });
      if (!done.count) throw new NotFoundException('This link was already stopped.');
      await audit(tx, c, 'kb.share.stopped', 'kb_outside_share', id);
      return { stopped: true };
    });
  }

  // ---- The outsider's side: no sign-in. Every call re-reads the link. ----

  private async live(tx: Tx, org: string, token: string) {
    if (!UUID.test(org) || !TOKEN.test(token)) throw gone();
    const s = await tx.kbOutsideShare.findFirst({ where: { organizationId: org, tokenHash: hash(token) } });
    if (!s || s.revokedAt || s.expiresAt <= new Date() || !(await this.on(tx, org))) throw gone();
    return s;
  }
  private ctxOf(org: string): CompanyContext {
    return { organizationId: org, isSuperAdmin: false, userId: null };
  }
  private otpKey = (id: string) => `kb-share-otp:${id}`;

  /** What the visitor sees before opening: the title, how it opens, and until when. */
  async gate(org: string, token: string) {
    return this.tenantPrisma.forTenant(this.ctxOf(org), async (tx) => {
      const s = await this.live(tx, org, token);
      return { title: s.title, gate: s.gate, email: s.email ? maskEmail(s.email) : null, expiresAt: s.expiresAt.toISOString() };
    });
  }

  /** Email gate: send a code to the person the link was made for (never to an address the visitor types). */
  async sendCode(org: string, token: string, ip: string | null) {
    const s = await this.tenantPrisma.forTenant(this.ctxOf(org), (tx) => this.live(tx, org, token));
    if (s.gate !== 'email' || !s.email) throw new BadRequestException('This link opens with a password.');
    await this.otp.reserveSend(`kb-share:${s.id}`, ip);
    this.otp.deliver('email', s.email, await this.otp.issue(this.otpKey(s.id), { share: s.id }), 'mfa', org, { userId: '' });
    return { sent: true, email: maskEmail(s.email) };
  }

  async open(org: string, token: string, proof: { password?: string; code?: string }, ip: string | null) {
    const c = this.ctxOf(org);
    const s = await this.tenantPrisma.forTenant(c, (tx) => this.live(tx, org, token));
    if (s.lockedUntil && s.lockedUntil > new Date()) throw new UnauthorizedException('Too many wrong tries. Try again in 15 minutes.');
    const ok =
      s.gate === 'password'
        ? Boolean(proof.password && s.passwordHash && (await argon2.verify(s.passwordHash, proof.password.slice(0, 128))))
        : Boolean(proof.code && /^\d{6}$/.test(proof.code) && (await this.otp.check(this.otpKey(s.id), proof.code))?.share === s.id);
    if (!ok) {
      // Its own transaction, committed before the refusal is thrown (a throw inside would roll the count and audit back).
      await this.tenantPrisma.forTenant(c, async (tx) => {
        // Counted atomically, so wrong tries sent at the same moment still add up.
        const { failedTries } = await tx.kbOutsideShare.update({ where: { id: s.id }, data: { failedTries: { increment: 1 } }, select: { failedTries: true } });
        const locked = failedTries >= MAX_TRIES;
        if (locked) await tx.kbOutsideShare.update({ where: { id: s.id }, data: { failedTries: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } });
        await audit(tx, c, 'kb.share.open_refused', 'kb_outside_share', s.id, { ip, locked });
      });
      throw new UnauthorizedException(s.gate === 'password' ? 'That password is not right.' : 'That code is not right or has expired. Ask for a new one.');
    }
    return this.tenantPrisma.forTenant(c, async (tx) => {
      // Re-read inside the same transaction as the open, so a stop between the check and now still wins.
      const now = await this.live(tx, org, token);
      const item = await this.content(tx, org, now.kind as ShareKind, now.refId);
      if (!item) throw gone();
      await tx.kbOutsideShare.update({ where: { id: now.id }, data: { opens: { increment: 1 }, lastOpenedAt: new Date(), failedTries: 0, lockedUntil: null } });
      await audit(tx, c, 'kb.share.opened', 'kb_outside_share', now.id, { kind: now.kind, refId: now.refId, ip });
      return { title: item.title, bodyHtml: item.bodyHtml, kind: now.kind, expiresAt: now.expiresAt.toISOString() };
    });
  }
}
