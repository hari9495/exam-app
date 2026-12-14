import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { OtpService } from '../../auth/otp.service';
import { todayIst } from '../../org-structure/org-validation';
import { boardOf } from './centres.service';
import { dayRange, idDecision } from './centre-rules';

// Proctoring part 5 (answers 3176, 3192, 3196, 3202; PRC-30): the invigilator portal. A person on a centre's list signs
// in with a one-time code to that email (always "sent": no telling who is on a list; STRICT_AUTH_THROTTLE and the OTP
// limits per email and IP). The session lives in the one shared portal_sessions table (kind 'invigilator', its token
// kept only as a SHA-256) and ends when the centre's day of slots ends, or at once when they are removed or the centre
// is archived. It reaches one centre and that day only: each candidate's name, booking reference and seat (no photo,
// no email), the roll call, the photo ID decision (no image stored: 3196) and an incident report for the reviewer.
// Every action is audited with the invigilator's name.

type Tx = Prisma.TransactionClient;
type Session = { org: string; c: TenantContext; invigilatorId: string; name: string; userId: string | null; centreId: string; day: string };

const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');
/** The session outlives the last slot of the day by this much (late submissions, the last incident note). */
const GRACE_MS = 30 * 60_000;
const INCIDENTS: Record<string, string> = { talking: 'Talking to another candidate', device: 'Phone or device', notes: 'Notes or paper', health: 'Health issue', other: 'Other' };

@Injectable()
export class InvigilatorPortalService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly otp: OtpService,
  ) {}

  private async orgOf(slug: string) {
    const o = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) => tx.organization.findUnique({ where: { slug }, select: { id: true } }));
    if (!o) throw new NotFoundException('No such company.');
    return o.id;
  }

  /** The person's list rows at centres in use, each with the end of that centre's slots today (none: no day today). */
  private async rows(tx: Tx, email: string, now: Date) {
    const day = todayIst(now);
    const { start, end } = dayRange(day);
    const people = await tx.centreInvigilator.findMany({ where: { email: { equals: email, mode: 'insensitive' }, removedAt: null, centre: { archivedAt: null } }, orderBy: { createdAt: 'asc' }, select: { id: true, centreId: true, name: true, userId: true } });
    const out: ((typeof people)[number] & { until: Date })[] = [];
    for (const p of people) {
      const last = await tx.assessmentSlot.findFirst({ where: { centreId: p.centreId, cancelledAt: null, startsAt: { gte: start, lt: end } }, orderBy: { endsAt: 'desc' }, select: { endsAt: true } });
      if (last && last.endsAt.getTime() + GRACE_MS > now.getTime()) out.push({ ...p, until: new Date(last.endsAt.getTime() + GRACE_MS) });
    }
    return out;
  }

  private otpKey = (org: string, email: string) => `invigilator-portal-otp:${org}:${tokenHash(email)}`;

  /** Always "sent"; a code goes only to someone on a centre's list with slots today. */
  async code(slug: string, email: string, ip: string | null, now = new Date()) {
    const org = await this.orgOf(slug);
    const e = email.trim().toLowerCase();
    await this.otp.reserveSend(`invigilator-portal:${org}:${e}`, ip);
    const ok = await this.tenantPrisma.forTenant({ organizationId: org, isSuperAdmin: false }, async (tx) => (await this.rows(tx, e, now)).length > 0);
    if (ok) this.otp.deliver('email', e, await this.otp.issue(this.otpKey(org, e), { email: e }), 'sign_in', org, { userId: '' });
    return { sent: true };
  }

  async verify(slug: string, email: string, code: string, now = new Date()) {
    const org = await this.orgOf(slug);
    const e = email.trim().toLowerCase();
    const data = await this.otp.check(this.otpKey(org, e), code);
    const wrong = () => new UnauthorizedException('That code is not right or has expired. Ask for a new one.');
    if (!data || data.email !== e) throw wrong();
    const c: TenantContext = { organizationId: org, isSuperAdmin: false };
    return this.tenantPrisma.forTenant(c, async (tx) => {
      // shortcut: someone on two centres' lists with slots the same day signs in to the first; a picker comes if that happens.
      const [row] = await this.rows(tx, e, now);
      if (!row) throw wrong();
      const token = randomBytes(32).toString('base64url');
      await tx.portalSession.create({ data: { organizationId: org, kind: 'invigilator', subjectId: row.id, tokenHash: tokenHash(token), expiresAt: row.until } });
      await AuditService.recordIn(tx, c, { actorUserId: row.userId, action: 'asmt.invigilator.signed_in', entityType: 'centre_invigilator', entityId: row.id, metadata: { centreId: row.centreId, name: row.name } });
      return { token, expiresAt: row.until.toISOString() };
    });
  }

  /** Every portal call: a live session of a person still on the list of a centre in use; today only. */
  private async inPortal<T>(slug: string, token: string | undefined, fn: (tx: Tx, s: Session) => Promise<T>, now = new Date()): Promise<T> {
    if (!token) throw new UnauthorizedException('Sign in again.');
    const org = await this.orgOf(slug);
    const c: TenantContext = { organizationId: org, isSuperAdmin: false };
    return this.tenantPrisma.forTenant(c, async (tx) => {
      const s = await tx.portalSession.findFirst({ where: { organizationId: org, kind: 'invigilator', tokenHash: tokenHash(token), revokedAt: null, expiresAt: { gt: now } }, select: { subjectId: true } });
      const p = s && (await tx.centreInvigilator.findFirst({ where: { id: s.subjectId, removedAt: null, centre: { archivedAt: null } }, select: { id: true, name: true, userId: true, centreId: true } }));
      if (!p) throw new UnauthorizedException('Sign in again.');
      return fn(tx, { org, c, invigilatorId: p.id, name: p.name, userId: p.userId, centreId: p.centreId, day: todayIst(now) });
    });
  }

  /** Today's slots at the person's centre, with the candidates' name, reference and seat only. */
  me(slug: string, token: string | undefined) {
    return this.inPortal(slug, token, async (tx, s) => {
      const [centre, company] = await Promise.all([
        tx.testCentre.findFirstOrThrow({ where: { id: s.centreId }, select: { name: true, address: true } }),
        tx.organization.findUniqueOrThrow({ where: { id: s.org }, select: { name: true } }),
      ]);
      return { company: company.name, you: s.name, centre, day: s.day, slots: await boardOf(tx, s.centreId, s.day) };
    });
  }

  /** A booking of a live slot at this centre today, or not found (another centre, another day, another company). */
  private async booking(tx: Tx, s: Session, bookingId: string) {
    const { start, end } = dayRange(s.day);
    const b = await tx.slotBooking.findFirst({
      where: { id: bookingId, status: 'booked', slot: { centreId: s.centreId, cancelledAt: null, startsAt: { gte: start, lt: end } } },
      select: { id: true, invitationId: true, invitation: { select: { attempt: { select: { id: true } } } } },
    });
    if (!b) throw new NotFoundException('This candidate is not on your list today.');
    return b;
  }

  /** Roll call and seat. */
  async mark(slug: string, token: string | undefined, bookingId: string, dto: { status?: 'present' | 'late' | 'absent'; seat?: string }) {
    if (dto.status === undefined && dto.seat === undefined) throw new BadRequestException('Mark attendance or a seat.');
    return this.inPortal(slug, token, async (tx, s) => {
      const b = await this.booking(tx, s, bookingId);
      const data = { ...(dto.status !== undefined ? { status: dto.status } : {}), ...(dto.seat !== undefined ? { seat: dto.seat.trim().slice(0, 12) || null } : {}), updatedBy: s.userId, updatedAt: new Date() };
      await tx.slotCheckin.upsert({ where: { bookingId: b.id }, create: { organizationId: s.org, bookingId: b.id, ...data }, update: data });
      await AuditService.recordIn(tx, s.c, { actorUserId: s.userId, action: 'asmt.checkin.marked', entityType: 'slot_booking', entityId: b.id, metadata: { invigilatorId: s.invigilatorId, by: s.name, ...dto } });
      return { ok: true };
    });
  }

  /** The photo ID decision at the desk: seen, or admit / do not admit with a reason. No image (3196). */
  async idCheck(slug: string, token: string | undefined, bookingId: string, dto: { result: string; reason?: string }) {
    const d = idDecision(dto.result, dto.reason);
    return this.inPortal(slug, token, async (tx, s) => {
      const b = await this.booking(tx, s, bookingId);
      // Checked at the desk means here: present unless already marked (late stays late); refused means absent.
      const cur = await tx.slotCheckin.findUnique({ where: { bookingId: b.id }, select: { status: true } });
      const status = d.idCheck === 'refused' ? 'absent' : (cur?.status ?? 'present');
      const data = { ...d, status, idBy: s.userId, idAt: new Date(), updatedBy: s.userId, updatedAt: new Date() };
      await tx.slotCheckin.upsert({ where: { bookingId: b.id }, create: { organizationId: s.org, bookingId: b.id, ...data }, update: data });
      await AuditService.recordIn(tx, s.c, { actorUserId: s.userId, action: 'asmt.checkin.id_checked', entityType: 'slot_booking', entityId: b.id, metadata: { invigilatorId: s.invigilatorId, by: s.name, result: d.idCheck, reason: d.idReason } });
      return { idCheck: d.idCheck };
    });
  }

  /** An incident seen in the room: an event on the attempt and an incident for the reviewer (opened if none). */
  async incident(slug: string, token: string | undefined, bookingId: string, dto: { type: string; note: string; seat?: string }) {
    if (!INCIDENTS[dto.type]) throw new BadRequestException('Choose what happened.');
    const note = dto.note?.trim() ?? '';
    if (note.length < 10) throw new BadRequestException('Write what you saw, at least 10 characters.');
    return this.inPortal(slug, token, async (tx, s) => {
      const b = await this.booking(tx, s, bookingId);
      const attemptId = b.invitation.attempt?.id;
      if (!attemptId) throw new ConflictException('This candidate has not started the test, so there is nothing to attach the report to yet.');
      await tx.proctoringEvent.create({ data: { attemptId, eventType: 'invigilator_report', severity: 'high', metadataJson: JSON.stringify({ type: dto.type, label: INCIDENTS[dto.type], seat: dto.seat?.trim().slice(0, 12) || null, note: note.slice(0, 1000), by: s.name }) } });
      const open = await tx.integrityIncident.findUnique({ where: { attemptId }, select: { id: true } });
      const incident = open ?? (await tx.integrityIncident.create({ data: { attemptId, level: 'manual' }, select: { id: true } }));
      await AuditService.recordIn(tx, s.c, { actorUserId: s.userId, action: 'asmt.invigilator.incident_reported', entityType: 'integrity_incident', entityId: incident.id, metadata: { invigilatorId: s.invigilatorId, by: s.name, bookingId: b.id, type: dto.type } });
      return { incidentId: incident.id };
    });
  }

  signOut(slug: string, token: string | undefined) {
    return this.inPortal(slug, token, async (tx) => {
      await tx.portalSession.updateMany({ where: { tokenHash: tokenHash(token!) }, data: { revokedAt: new Date() } });
      return { signedOut: true };
    });
  }
}
