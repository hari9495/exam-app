import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService, TenantPrismaService } from '@exam-platform/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PLATFORM } from './platform.service';
import type { SubProcessorDto, VulnerabilityCloseDto, VulnerabilityDto } from './security-registers.dto';
import { earliestEffective, vulnDueAt, vulnOverdue, SUBPROCESSOR_NOTICE_DAYS } from './security-registers.rules';

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * W-021. YX-SECOPS-05: the vulnerability register; each one gets its fix-by time from its severity's SLA when recorded.
 * YX-SECOPS-09: the sub-processor register, public; an addition or removal takes effect at least 30 days after every
 * company's System Admins are told. Staff only (the Security lead's incidents key), audited on the platform log.
 */
@Injectable()
export class SecurityRegistersService {
  private readonly logger = new Logger(SecurityRegistersService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  vulnerabilities(now = new Date()) {
    return this.tenantPrisma.forTenant(PLATFORM, async (tx) =>
      (await tx.platformVulnerability.findMany({ orderBy: [{ status: 'asc' }, { dueAt: 'asc' }], take: 500 })).map((v) => ({ ...v, overdue: vulnOverdue(v, now) })),
    );
  }

  recordVulnerability(actorUserId: string, dto: VulnerabilityDto, now = new Date()) {
    return this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      const v = await tx.platformVulnerability.create({ data: { title: dto.title, severity: dto.severity, source: dto.source, triagedAt: now, dueAt: vulnDueAt(dto.severity, now), recordedBy: actorUserId } });
      await AuditService.recordIn(tx, PLATFORM, { actorUserId, action: 'platform.vulnerability.recorded', entityType: 'platform_vulnerability', entityId: v.id, metadata: { severity: v.severity, dueAt: v.dueAt.toISOString() } });
      return v;
    });
  }

  async closeVulnerability(actorUserId: string, id: string, dto: VulnerabilityCloseDto, now = new Date()) {
    if (dto.status === 'accepted' && (dto.note ?? '').trim().length < 10) throw new BadRequestException('Say why the risk is accepted (at least 10 characters).');
    return this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      const v = await tx.platformVulnerability.findUnique({ where: { id } });
      if (!v) throw new NotFoundException('Not found');
      if (v.status !== 'open') throw new ConflictException('This vulnerability is already closed.');
      const done = await tx.platformVulnerability.update({ where: { id }, data: { status: dto.status, closedAt: now, closedBy: actorUserId, note: dto.note?.trim() || null } });
      await AuditService.recordIn(tx, PLATFORM, { actorUserId, action: 'platform.vulnerability.closed', entityType: 'platform_vulnerability', entityId: id, metadata: { status: dto.status, late: now > v.dueAt } });
      return done;
    });
  }

  /** The published list (APX-G): the ones in use or announced, and those announced to go. No staff names. */
  async subProcessors(now = new Date()) {
    const today = now.toISOString().slice(0, 10);
    const rows = await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.platformSubProcessor.findMany({ where: { OR: [{ removedOn: null }, { removedOn: { gt: day(today) } }] }, orderBy: { name: 'asc' } }));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      purpose: r.purpose,
      location: r.location,
      dataCategories: r.dataCategories,
      effectiveOn: iso(r.effectiveOn),
      removedOn: iso(r.removedOn),
      status: r.removedOn ? 'leaving' : iso(r.effectiveOn)! > today ? 'announced' : 'in_use',
      nextReviewOn: iso(r.nextReviewOn),
    }));
  }

  async addSubProcessor(actorUserId: string, dto: SubProcessorDto, now = new Date()) {
    const earliest = earliestEffective(now);
    if (dto.effectiveOn < earliest) throw new BadRequestException(`Companies are told ${SUBPROCESSOR_NOTICE_DAYS} days ahead: the earliest start is ${earliest}.`);
    if (dto.assessedOn > now.toISOString().slice(0, 10)) throw new BadRequestException('The security assessment must be done before it is added.');
    const assessed = day(dto.assessedOn);
    const nextReview = new Date(assessed);
    nextReview.setUTCFullYear(nextReview.getUTCFullYear() + 1);
    const row = await this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      if (await tx.platformSubProcessor.findFirst({ where: { name: { equals: dto.name, mode: 'insensitive' }, removedOn: null } })) throw new ConflictException('This sub-processor is already on the list.');
      const r = await tx.platformSubProcessor.create({ data: { name: dto.name, purpose: dto.purpose, location: dto.location, dataCategories: dto.dataCategories, assessedOn: assessed, nextReviewOn: new Date(nextReview.getTime() - 86_400_000), announcedAt: now, effectiveOn: day(dto.effectiveOn), recordedBy: actorUserId } });
      await AuditService.recordIn(tx, PLATFORM, { actorUserId, action: 'platform.subprocessor.announced', entityType: 'platform_sub_processor', entityId: r.id, metadata: { name: r.name, effectiveOn: dto.effectiveOn } });
      return r;
    });
    await this.tellCompanies(row.id, `YukthiX will start using a new sub-processor on ${dto.effectiveOn}`, `${dto.name} (${dto.purpose}, ${dto.location}) will process ${dto.dataCategories} for YukthiX from ${dto.effectiveOn}.`);
    return row;
  }

  async removeSubProcessor(actorUserId: string, id: string, removedOn: string, now = new Date()) {
    const earliest = earliestEffective(now);
    if (removedOn < earliest) throw new BadRequestException(`Companies are told ${SUBPROCESSOR_NOTICE_DAYS} days ahead: the earliest end is ${earliest}.`);
    const row = await this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
      const r = await tx.platformSubProcessor.findUnique({ where: { id } });
      if (!r) throw new NotFoundException('Not found');
      if (r.removedOn) throw new ConflictException('Its end is already announced.');
      const done = await tx.platformSubProcessor.update({ where: { id }, data: { removedOn: day(removedOn), removalAnnouncedAt: now } });
      await AuditService.recordIn(tx, PLATFORM, { actorUserId, action: 'platform.subprocessor.removal_announced', entityType: 'platform_sub_processor', entityId: id, metadata: { name: r.name, removedOn } });
      return done;
    });
    await this.tellCompanies(row.id, `YukthiX will stop using a sub-processor on ${removedOn}`, `${row.name} (${row.purpose}) will stop processing data for YukthiX on ${removedOn}.`);
    return row;
  }

  /** Every company's System Admins: bell and email (best effort, after the change is saved). */
  private async tellCompanies(entityId: string, subject: string, text: string) {
    // One read across companies (staff, platform context): every active System Admin, grouped by company.
    const rows = await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.user.findMany({ where: { organizationId: { not: null }, role: 'org_admin', status: 'active' }, select: { id: true, organizationId: true } }));
    const byOrg = new Map<string, string[]>();
    for (const u of rows) byOrg.set(u.organizationId!, [...(byOrg.get(u.organizationId!) ?? []), u.id]);
    for (const [org, admins] of byOrg) {
      const ctx = { organizationId: org, isSuperAdmin: false };
      await this.notifications
          .notifySystem(ctx, admins, 'yukthix.admin_message', { entityType: 'platform_sub_processor', entityId, contextText: subject, linkPath: '/yx/settings/support-access' }, { subject, html: `<p>${text}</p>` })
        .catch((e) => this.logger.warn(`Sub-processor notice for ${org} failed: ${(e as Error).message}`));
    }
  }
}
