import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, WalkInGroup } from '@prisma/client';
import { TenantPrismaService, TenantContext, AuditService } from '@exam-platform/shared';
import { PipelineService } from '../pipeline/pipeline.service';
import { WALKIN_AUTO_LIST_KEY, companySetting } from '../assessments/asmt-rules';

export interface WalkInGroupExamSummary {
  id: string;
  title: string;
}

export type WalkInGroupWithExams = WalkInGroup & { exams: WalkInGroupExamSummary[] };

export interface EligibleWalkInExam {
  id: string;
  title: string;
  walkInGroupId: string | null;
  /** W-022a: shown in the company-wide picker of the public walk-in page. */
  walkInListed: boolean;
}

@Injectable()
export class WalkInGroupsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly audit: AuditService,
    private readonly pipeline: PipelineService,
  ) {}

  async list(context: TenantContext): Promise<WalkInGroupWithExams[]> {
    return this.tenantPrisma.forTenant(context, (tx) =>
      tx.walkInGroup.findMany({
        where: { organizationId: context.organizationId as string },
        include: { exams: { select: { id: true, title: true } } },
        orderBy: { name: 'asc' },
      }),
    );
  }

  // Every walk-in-enabled exam in the org, regardless of current group membership --
  // this is the pool a recruiter picks a group's members from (see setExams), so it must
  // include exams already in another group too, to make moving one between groups possible.
  async listEligibleExams(context: TenantContext): Promise<EligibleWalkInExam[]> {
    return this.tenantPrisma.forTenant(context, (tx) =>
      tx.exam.findMany({
        where: { organizationId: context.organizationId as string, walkInEnabled: true },
        select: { id: true, title: true, walkInGroupId: true, walkInListed: true },
        orderBy: { title: 'asc' },
      }),
    );
  }

  async create(context: TenantContext, actorUserId: string, name: string): Promise<WalkInGroup> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new BadRequestException('Group name is required');
    }
    let created: WalkInGroup;
    try {
      created = await this.tenantPrisma.forTenant(context, (tx) =>
        tx.walkInGroup.create({ data: { organizationId: context.organizationId as string, name: trimmed } }),
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`A group named "${trimmed}" already exists`);
      }
      throw error;
    }
    await this.audit.record(context, {
      actorUserId,
      action: 'walk_in_group.created',
      entityType: 'walk_in_group',
      entityId: created.id,
      metadata: { name: trimmed },
    });
    return created;
  }

  async rename(context: TenantContext, actorUserId: string, id: string, name: string): Promise<WalkInGroup> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new BadRequestException('Group name is required');
    }
    const existing = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.walkInGroup.findFirst({ where: { id, organizationId: context.organizationId as string } }),
    );
    if (!existing) {
      throw new NotFoundException(`Walk-in group ${id} not found`);
    }
    let updated: WalkInGroup;
    try {
      updated = await this.tenantPrisma.forTenant(context, (tx) => tx.walkInGroup.update({ where: { id }, data: { name: trimmed } }));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`A group named "${trimmed}" already exists`);
      }
      throw error;
    }
    await this.audit.record(context, {
      actorUserId,
      action: 'walk_in_group.updated',
      entityType: 'walk_in_group',
      entityId: id,
      metadata: { name: trimmed },
    });
    return updated;
  }

  async remove(context: TenantContext, actorUserId: string, id: string): Promise<{ success: true }> {
    const existing = await this.tenantPrisma.forTenant(context, (tx) =>
      tx.walkInGroup.findFirst({ where: { id, organizationId: context.organizationId as string } }),
    );
    if (!existing) {
      throw new NotFoundException(`Walk-in group ${id} not found`);
    }
    // Drives are the FK-non-cascading side of this group (unlike member exams, which just get
    // ungrouped) -- block with a friendly message rather than letting the DB reject the delete.
    const driveCount = await this.tenantPrisma.forTenant(context, (tx) => tx.driveSession.count({ where: { walkInGroupId: id } }));
    if (driveCount > 0) {
      throw new BadRequestException('This group has drives and cannot be deleted. Delete its drives first.');
    }
    // onDelete: SetNull on Exam.walkInGroupId -- member exams simply become ungrouped,
    // still walk-in-enabled, still reachable via their own exam-specific link.
    await this.tenantPrisma.forTenant(context, (tx) =>
      tx.walkInGroup.update({ where: { id }, data: { deletedAt: new Date(), deletedByUserId: actorUserId } }),
    );
    await this.audit.record(context, {
      actorUserId,
      action: 'walk_in_group.deleted',
      entityType: 'walk_in_group',
      entityId: id,
      metadata: { name: existing.name },
    });
    return { success: true };
  }

  // Full replacement, mirroring replaceSectionQuestions -- the caller sends the complete
  // desired membership, not a diff. Every exam is in at most one group, so adding one here
  // silently moves it out of whatever group it was in before.
  async setExams(context: TenantContext, actorUserId: string, id: string, examIds: string[]): Promise<WalkInGroupWithExams> {
    const uniqueIds = [...new Set(examIds)];
    return this.tenantPrisma.forTenant(context, async (tx) => {
      const group = await tx.walkInGroup.findFirst({ where: { id, organizationId: context.organizationId as string } });
      if (!group) {
        throw new NotFoundException(`Walk-in group ${id} not found`);
      }
      if (uniqueIds.length > 0) {
        const matchingCount = await tx.exam.count({ where: { id: { in: uniqueIds }, organizationId: context.organizationId as string } });
        if (matchingCount !== uniqueIds.length) {
          throw new BadRequestException('One or more exams were not found');
        }
      }
      const currentMembers = await tx.exam.findMany({ where: { walkInGroupId: id }, select: { id: true } });
      // Answer 3219: a test newly added to the drive is listed on the public walk-in page only when the company's
      // setting says so (default off: link-only); the row menu still lists or unlists each test.
      const added = uniqueIds.filter((examId) => !currentMembers.some((m) => m.id === examId));
      if (added.length > 0) {
        const listed = (await companySetting(tx, context.organizationId as string, WALKIN_AUTO_LIST_KEY)) === 'on';
        await tx.exam.updateMany({ where: { id: { in: added }, organizationId: context.organizationId as string }, data: { walkInListed: listed } });
      }
      const toRemove = currentMembers.map((exam) => exam.id).filter((examId) => !uniqueIds.includes(examId));
      if (toRemove.length > 0) {
        await tx.exam.updateMany({ where: { id: { in: toRemove } }, data: { walkInGroupId: null } });
      }
      if (uniqueIds.length > 0) {
        await tx.exam.updateMany({
          where: { id: { in: uniqueIds }, organizationId: context.organizationId as string },
          data: { walkInGroupId: id },
        });
      }
      await this.audit.record(context, {
        actorUserId,
        action: 'walk_in_group.updated',
        entityType: 'walk_in_group',
        entityId: id,
        metadata: { examCount: uniqueIds.length },
      });
      return tx.walkInGroup.findFirstOrThrow({ where: { id }, include: { exams: { select: { id: true, title: true } } } });
    });
  }

  async setJob(context: TenantContext, actorUserId: string, groupId: string, jobId: string | null): Promise<{ success: true }> {
    await this.tenantPrisma.forTenant(context, async (tx) => {
      const orgId = context.organizationId as string;
      const group = await tx.walkInGroup.findFirst({ where: { id: groupId, organizationId: orgId } });
      if (!group) throw new NotFoundException(`Walk-in group ${groupId} not found`);
      if (jobId) {
        const job = await tx.job.findFirst({ where: { id: jobId, organizationId: orgId } });
        if (!job) throw new NotFoundException(`Job ${jobId} not found`);
      }
      await tx.walkInGroup.update({ where: { id: groupId }, data: { jobId } });
      if (jobId) {
        // Backfill: everyone already registered via this group (invitations to the group's exams).
        const invitations = await tx.invitation.findMany({ where: { exam: { walkInGroupId: groupId } }, select: { candidateId: true } });
        const candidateIds = [...new Set(invitations.map((i) => i.candidateId))];
        for (const candidateId of candidateIds) {
          await this.pipeline.upsertDriveEntry(tx, context, jobId, candidateId);
        }
      }
      await this.audit.record(context, {
        actorUserId,
        action: jobId ? 'walk_in_group.job_linked' : 'walk_in_group.job_unlinked',
        entityType: 'walk_in_group',
        entityId: groupId,
        metadata: { jobId },
      });
    });
    return { success: true };
  }
}
