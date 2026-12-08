import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantPrismaService } from '@exam-platform/shared';
import type { Tx } from '../org-structure/org-structure.service';
import { todayIst } from '../org-structure/org-validation';
import { monthEnds } from './metric-rules';

// Report builder part 6 (report-builder-design.md §7): month-end facts per company for headcount-type figures, one row
// per person's employment and day (never pre-aggregated across people: an aggregate could not be cut by scope). The
// scope, the base keys and field access are applied when they are read, exactly as on the live rows.
// Kept in step by the database: a change to an employment or an assignment deletes the snapshot days on or after the
// date it touches (trigger report_snapshots_stale); a missing past day is built when a run needs it ("on demand"); and
// every night each company's days are built again (catching a change that raced a build).

/** Builds the month-end rows of `days` for the company, from the same rows the live query reads. */
const build = (org: string, days: readonly string[]) => Prisma.sql`
  INSERT INTO report_snapshots (organization_id, source, day, employment_id, employee_id, legal_entity_id, department_id, location_id, grade_id, employment_type_id)
  SELECT DISTINCT ON (m.day, em.id) em.organization_id, 'heads', m.day, em.id, em.employee_id, a.legal_entity_id, a.department_id, a.location_id, a.grade_id, a.employment_type_id
  FROM unnest(${days as string[]}::date[]) AS m(day)
  JOIN employments em ON em.organization_id = ${org}::uuid AND em.joined_on <= m.day AND (em.exited_on IS NULL OR em.exited_on > m.day)
  JOIN employee_assignments a ON a.organization_id = em.organization_id AND a.employment_id = em.id AND a.superseded_at IS NULL
    AND a.valid_from <= m.day AND (a.valid_to IS NULL OR a.valid_to >= m.day)
  ORDER BY m.day, em.id, a.valid_from DESC
  ON CONFLICT (organization_id, source, day, employment_id) DO NOTHING`;

/** The past month-ends a run reads from snapshots: built now when missing (in the run's own transaction). */
export async function ensureSnapshots(tx: Tx, org: string, days: readonly string[]): Promise<void> {
  if (!days.length) return;
  const have = await tx.$queryRaw<{ day: string }[]>`SELECT DISTINCT day::text AS day FROM report_snapshots
    WHERE organization_id = ${org}::uuid AND source = 'heads' AND day = ANY(${days as string[]}::date[])`;
  const missing = days.filter((d) => !have.some((h) => h.day === d));
  // shortcut: a company with nobody on a month-end has no row to mark it built, so that day is built again each time
  // (cheap: it finds nobody); add a per-day marker if that ever shows up in the timings.
  if (missing.length) await tx.$executeRaw(build(org, missing));
}

/** The month-end days before today (India) among `days`: the ones snapshots hold. */
export const pastDays = (days: readonly string[], today = todayIst()) => days.filter((d) => d < today);

@Injectable()
export class ReportSnapshotsService {
  private readonly logger = new Logger(ReportSnapshotsService.name);

  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  /**
   * Nightly: every company that runs reports gets its snapshot days built again from scratch, plus the last 12
   * month-ends, so the first run of the morning reads them ready. One company per transaction.
   */
  async nightly(today = todayIst()): Promise<{ companies: number; rows: number }> {
    const orgs = await this.tenantPrisma.forTenant({ organizationId: null, isSuperAdmin: true }, (tx) =>
      tx.$queryRaw<{ org: string }[]>`SELECT DISTINCT organization_id::text AS org FROM report_snapshots`,
    );
    const [y, m] = today.split('-').map(Number) as [number, number];
    const from = new Date(Date.UTC(y, m - 13, 1)).toISOString().slice(0, 7);
    const recent = pastDays(monthEnds(from, today.slice(0, 7)), today);
    let rows = 0;
    for (const { org } of orgs) {
      try {
        rows += await this.tenantPrisma.forTenant(
          { organizationId: org, isSuperAdmin: false },
          async (tx) => {
            const had = await tx.$queryRaw<{ day: string }[]>`SELECT DISTINCT day::text AS day FROM report_snapshots WHERE organization_id = ${org}::uuid AND source = 'heads'`;
            const days = [...new Set([...had.map((d) => d.day), ...recent])].sort();
            await tx.$executeRaw`DELETE FROM report_snapshots WHERE organization_id = ${org}::uuid AND source = 'heads'`;
            return tx.$executeRaw(build(org, days));
          },
          { timeout: 600_000 },
        );
      } catch (e) {
        this.logger.error(`Report snapshots for ${org}: ${(e as Error).message}`);
      }
    }
    return { companies: orgs.length, rows };
  }
}
