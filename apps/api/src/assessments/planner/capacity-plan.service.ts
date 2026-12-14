import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService, TenantContext, TenantPrismaService } from '@exam-platform/shared';
import { EmailService } from '../../email/email.service';
import { escapeHtml } from '../../notifications/notification-email-render';
import { PLATFORM } from '../../platform/platform.service';
import { staffHolding } from '../../platform/incidents.service';
import { StaffNoticesService } from '../../platform/staff-notices.service';
import { companySetting } from '../asmt-rules';
import { PLAN_THRESHOLD_DEFAULT, PLAN_THRESHOLD_KEY, RATIO_KEY, WAVE_CAPACITY_DEFAULT, WAVE_CAPACITY_KEY, needFor, needsProctors, planProblems, wavesOf, type PlanInput } from './planner-rules';

// Proctoring part 6 (PRC-09; answer 3231): a drive's capacity plan. The company sets the expected candidates, the wave
// size, the gap and the first wave; the waves are worked out. Nothing is approved or blocked: a wave above the reserved
// capacity shows on the plan, and a plan above the platform threshold alerts YukthiX support (console notice + email).
// "Create sessions from waves" makes the drive's sessions, one per wave, in one go.

export interface CapacityView {
  drive: { id: string; name: string };
  plan: { expected: number; perWave: number; gapMinutes: number; firstWaveAt: string } | null;
  waves: { n: number; size: number; startsAt: string; endsAt: string }[];
  limits: { threshold: number; waveCapacity: number };
  sessions: number;
  /** The drive's tests' upcoming online slots that need proctors, and how many are short. */
  staffing: { slots: number; short: number };
}

type Tx = Prisma.TransactionClient;
const fmt = (d: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);

@Injectable()
export class CapacityPlanService {
  private readonly logger = new Logger(CapacityPlanService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly email: EmailService,
  ) {}

  /** Answer 3231: the platform's numbers, read-only to the company. */
  async limits(): Promise<CapacityView['limits']> {
    const rows = await this.tenantPrisma.forTenant(PLATFORM, (tx) => tx.platformSetting.findMany({ where: { key: { in: [PLAN_THRESHOLD_KEY, WAVE_CAPACITY_KEY] } } }));
    const num = (key: string, def: number) => {
      const v = Number(rows.find((r) => r.key === key)?.value);
      return Number.isInteger(v) && v > 0 ? v : def;
    };
    return { threshold: num(PLAN_THRESHOLD_KEY, PLAN_THRESHOLD_DEFAULT), waveCapacity: num(WAVE_CAPACITY_KEY, WAVE_CAPACITY_DEFAULT) };
  }

  async get(ctx: TenantContext, groupId: string, now = new Date()): Promise<CapacityView> {
    const limits = await this.limits();
    return this.tenantPrisma.forTenant(ctx, (tx) => this.view(tx, ctx, groupId, limits, now));
  }

  async save(ctx: TenantContext, userId: string, groupId: string, dto: PlanInput, now = new Date()): Promise<CapacityView> {
    const errors = planProblems(dto);
    if (Object.keys(errors).length) throw new BadRequestException({ statusCode: 400, code: 'FIELD_ERRORS', message: Object.values(errors)[0], errors });
    const limits = await this.limits();
    const org = ctx.organizationId as string;
    const data = { expected: dto.expected, perWave: dto.perWave, gapMinutes: dto.gapMinutes, firstWaveAt: new Date(dto.firstWaveAt), updatedBy: userId, updatedAt: now };
    const view = await this.tenantPrisma.forTenant(ctx, async (tx) => {
      await this.group(tx, groupId);
      await tx.driveCapacityPlan.upsert({ where: { walkInGroupId: groupId }, create: { organizationId: org, walkInGroupId: groupId, ...data }, update: data });
      await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'asmt.capacity_plan.saved', entityType: 'walk_in_group', entityId: groupId, metadata: { expected: dto.expected, perWave: dto.perWave, gapMinutes: dto.gapMinutes, firstWaveAt: data.firstWaveAt.toISOString() } });
      return this.view(tx, ctx, groupId, limits, now);
    });
    if (dto.expected > limits.threshold) await this.alertSupport(org, view);
    return view;
  }

  /** Q8: one session per wave, named "Wave N", all or none (a window that overlaps a session already there is refused). */
  async createSessions(ctx: TenantContext, userId: string, groupId: string): Promise<{ created: number }> {
    const org = ctx.organizationId as string;
    return this.tenantPrisma.forTenant(ctx, async (tx) => {
      await this.group(tx, groupId);
      const plan = await tx.driveCapacityPlan.findUnique({ where: { walkInGroupId: groupId } });
      if (!plan) throw new BadRequestException('Save the plan first.');
      const waves = wavesOf(plan);
      const clash = await tx.driveSession.findFirst({ where: { walkInGroupId: groupId, OR: waves.map((w) => ({ startsAt: { lt: w.endsAt }, endsAt: { gt: w.startsAt } })) }, select: { name: true } });
      if (clash) throw new BadRequestException(`The drive already has a session in a wave's time (${clash.name}). Move the first wave or remove that session.`);
      for (const w of waves) {
        const s = await tx.driveSession.create({ data: { organizationId: org, walkInGroupId: groupId, name: `Wave ${w.n}`, startsAt: w.startsAt, endsAt: w.endsAt }, select: { id: true } });
        await AuditService.recordIn(tx, ctx, { actorUserId: userId, action: 'drive.created', entityType: 'drive_session', entityId: s.id, metadata: { name: `Wave ${w.n}`, groupId, fromPlan: true } });
      }
      return { created: waves.length };
    });
  }

  private async group(tx: Tx, groupId: string) {
    const g = await tx.walkInGroup.findFirst({ where: { id: groupId, deletedAt: null }, select: { id: true, name: true } });
    if (!g) throw new NotFoundException('Drive not found');
    return g;
  }

  private async view(tx: Tx, ctx: TenantContext, groupId: string, limits: CapacityView['limits'], now: Date): Promise<CapacityView> {
    const g = await this.group(tx, groupId);
    const [plan, sessions, slots, ratio] = await Promise.all([
      tx.driveCapacityPlan.findUnique({ where: { walkInGroupId: groupId } }),
      tx.driveSession.count({ where: { walkInGroupId: groupId } }),
      tx.assessmentSlot.findMany({
        where: { cancelledAt: null, endsAt: { gt: now }, exam: { walkInGroupId: groupId } },
        take: 500,
        select: { centreId: true, booked: true, exam: { select: { enableAntiCheating: true } }, _count: { select: { shifts: { where: { removedAt: null } } } } },
      }),
      companySetting(tx, ctx.organizationId as string, RATIO_KEY).then(Number),
    ]);
    const watched = slots.filter((s) => needsProctors({ centreId: s.centreId, proctored: s.exam.enableAntiCheating }));
    return {
      drive: g,
      plan: plan && { expected: plan.expected, perWave: plan.perWave, gapMinutes: plan.gapMinutes, firstWaveAt: plan.firstWaveAt.toISOString() },
      waves: plan ? wavesOf(plan).map((w) => ({ n: w.n, size: w.size, startsAt: w.startsAt.toISOString(), endsAt: w.endsAt.toISOString() })) : [],
      limits,
      sessions,
      staffing: { slots: watched.length, short: watched.filter((s) => s._count.shifts < needFor(s.booked, ratio)).length },
    };
  }

  /** Answer 3231: the support desk's staff get a console notice and an email with the waves. Never fails the save. */
  private async alertSupport(org: string, v: CapacityView) {
    try {
      const over = v.waves.filter((w) => w.size > v.limits.waveCapacity).length;
      const lines = v.waves.map((w) => `Wave ${w.n}: ${w.size.toLocaleString('en-IN')} at ${fmt(new Date(w.startsAt))}`);
      const { company, to } = await this.tenantPrisma.forTenant(PLATFORM, async (tx) => {
        const company = (await tx.organization.findUnique({ where: { id: org }, select: { name: true } }))?.name ?? '';
        const staff = await staffHolding(tx, 'platform.support_desk.work');
        await StaffNoticesService.notify(tx, staff.map((u) => u.id), {
          kind: 'capacity_plan_over',
          title: `Big drive planned: ${company}, ${v.drive.name}`,
          body: `${v.plan!.expected.toLocaleString('en-IN')} candidates expected (above ${v.limits.threshold.toLocaleString('en-IN')}). ${lines.join('; ')}.${over ? ` ${over} wave(s) above the ${v.limits.waveCapacity.toLocaleString('en-IN')} reserved.` : ''}`,
          linkPath: `/staff/companies/${org}`,
          entityType: 'company',
          entityId: org,
        });
        return { company, to: staff.map((u) => u.email) };
      });
      const subject = `Big drive planned: ${company}, ${v.drive.name}`.slice(0, 150);
      const html = `<p>${escapeHtml(company)} saved a plan for the drive ${escapeHtml(v.drive.name)}: ${v.plan!.expected.toLocaleString('en-IN')} candidates expected, above the ${v.limits.threshold.toLocaleString('en-IN')} threshold.</p><ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>${over ? `<p>${over} wave(s) are above the ${v.limits.waveCapacity.toLocaleString('en-IN')} reserved per wave.</p>` : ''}`;
      for (const email of to) await this.email.send({ to: email, subject, html }).catch((e: unknown) => this.logger.warn(`Drive plan alert to support failed: ${e instanceof Error ? e.message : String(e)}`));
    } catch (e) {
      this.logger.warn(`Drive plan alert failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
