import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, TenantContext, TenantPrismaService, loadTenantSecurityPolicy } from '@exam-platform/shared';
import { CompanyContext, Tx, audit, inCompany } from '../org-structure/org-structure.service';
import { buildViewer, has, inScopeSql, tenantWide, type ScopeUser, type Viewer } from '../access/scope';
import { todayIst } from '../org-structure/org-validation';
import { entitiesFor, withPayScope } from '../payroll/pay-access';
import { settingFor } from '../people/probation';
import { period } from '../people/attrition.service';
import { FieldAccessService } from '../field-access/field-access.service';
import { CUSTOM, customField, fieldOf } from '../field-access/field-access-rules';
import { AGE_BANDS_DEFAULT, DIM_WORDS, EVENT_DIMS, METRIC_KEYS, SERVICE_BANDS_DEFAULT, SERVICE_DIM, thinEvents, PLACE_DIMS, STANDARD_METRICS, ageBand, bandLimits, cell, earlyExit, governedFieldOf, isDim, isEventDim, metricOf, offeredField, minGroupOf, monthCells, monthMinFor, monthEnds, serviceBand, splitCells, wordDim, type Dim, type EventRow, type HeadRow, type MetricDef } from './metric-rules';
import { findingsOf, LAST_YEAR_DROPPED } from './findings';
import { REASON_OF_CODE } from '../lifecycle/exit-rules';
import { ShownSetsService } from './shown-sets.service';
import { calcDefs, keysOf } from './calc-metrics.store';
import { monthSets, spanOf, type PeopleSet } from './shown-sets';
import { SCREEN_STATEMENT_MS, SCREEN_TX_MS, TOO_LARGE, limitStatements, liveDb, plannerDb, refusedSize, runSize, tooSlow, type ReportsDb } from './reports-db';
import { ensureSnapshots, pastDays, withSnapshots } from './snapshots';

// Report builder part 1 (report-builder-design.md §2, §5, §7; answers 3074-3079): the metric explorer's API. The order is
// fixed and is the security: (1) the source rows IN THE VIEWER'S SCOPE for the metric's key (inScopeSql, dated: a row
// counts only when the person was in scope that day); (2) a split or filter on a governed field (gender, age, a company
// field) only when field access gives the viewer at least View on it for EVERY person in the result (the ONE gate,
// FieldAccessService.gates; masked is not enough; Special data never); (3) the filter; (4) the figures; (5) suppression:
// the whole result, each month and each group under the company's minimum shows no number, with secondary suppression.
// Never while acting for someone or in a support session. Every run is audited and capped per person (answer 3077).

const ZERO = '00000000-0000-0000-0000-000000000000';

/** Part 6: a run stopped by its statement timeout (or its transaction expiring) says the report is too large. */
export async function onTime<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw tooSlow(e) ? new BadRequestException(TOO_LARGE) : e;
  }
}

/** Reads desk tickets past their per-ticket visibility for a figure, as the desk's own reports do, then puts it back. */
async function deskRead<T>(tx: Tx, fn: () => Promise<T>): Promise<T> {
  const [{ prev }] = await tx.$queryRaw<{ prev: string | null }[]>`SELECT current_setting('app.sd_system', true) AS prev`;
  await tx.$executeRaw`SELECT set_config('app.sd_system', 'on', true)`;
  try {
    return await fn();
  } finally {
    await tx.$executeRaw`SELECT set_config('app.sd_system', ${prev ?? ''}, true)`;
  }
}
/** Answer 3317 (1): the exit's HR-only facts, readable for one read under the confidential flag (restored after). */
async function confidentialRead<T>(tx: Tx, fn: () => Promise<T>): Promise<T> {
  const [{ prev }] = await tx.$queryRaw<{ prev: string | null }[]>`SELECT current_setting('app.lifecycle_confidential', true) AS prev`;
  await tx.$executeRaw`SELECT set_config('app.lifecycle_confidential', 'on', true)`;
  try {
    return await fn();
  } finally {
    await tx.$executeRaw`SELECT set_config('app.lifecycle_confidential', ${prev ?? ''}, true)`;
  }
}
/** Answer 3077: runs per person per hour. */
export const RUNS_PER_HOUR = 60;

export interface SeriesQuery {
  metric: string;
  from?: string;
  to?: string;
  by?: string;
  /** One filter, `dim:value` (part 2's builder adds more). */
  where?: string;
  compare?: 'none' | 'last_year';
}

type Raw = { emp: string; day: Date; entity: string | null; department: string | null; location: string | null; grade: string | null; employment_type: string | null; kind?: string | null; weight?: number | null; base_ok?: boolean | null; joined?: Date | null; reason?: string | null; case_id?: string | null; leave_type?: string | null };

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly fieldAccess: FieldAccessService,
    private readonly shownSets: ShownSetsService,
  ) {}

  /** The viewer, refused while acting for someone or in a support session (their own session only). */
  private async viewer(user: ScopeUser): Promise<Viewer> {
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [...METRIC_KEYS, 'desk.desk.create', 'analytics.metrics.manage', 'employee.personal.view', 'employee.profile.view', 'employee.identity.view', 'lifecycle.exit.view', 'lifecycle.exit.manage', 'lifecycle.exit.confidential.view']);
    if (v.actingForOther) throw new ForbiddenException('Metrics answer only in your own session, not while acting for someone or in a support session.');
    return v;
  }

  private async own(tx: Tx, c: CompanyContext): Promise<string | null> {
    if (!c.userId) return null;
    return (await tx.employee.findFirst({ where: { organizationId: c.organizationId, userId: c.userId }, select: { id: true } }))?.id ?? null;
  }

  /** The metrics this person may open, and the splits on offer (governed splits are checked when used). */
  async catalogue(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const custom = await tx.customFieldDefinition.findMany({ where: { organizationId: c.organizationId, entityType: 'employee', fieldType: 'select', archivedAt: null }, select: { id: true, label: true, dataClass: true }, orderBy: { position: 'asc' } });
      const min = minGroupOf(await settingFor(tx, c, 'analytics.min_group', { legalEntityId: ZERO }));
      return {
        minGroup: min,
        // Part 4: the company's published calculated metrics, for people who hold every input's key.
        metrics: [...STANDARD_METRICS, ...(await calcDefs(tx, c.organizationId))].filter((m) => keysOf(m).every((k) => has(v, k))).map(({ value: _v, thinInputs: _t, ...m }) => m),
        dims: [
          ...PLACE_DIMS.map((d) => ({ key: d, label: DIM_WORDS[d], governed: false })),
          // Special fields and fields hidden to this viewer are never offered (the run refuses them with a 400 too).
          ...(['gender', 'age_band'] as const).filter((d) => offeredField(fieldOf(governedFieldOf(d)!)!, (k) => has(v, k))).map((d) => ({ key: d, label: DIM_WORDS[d], governed: true })),
          ...custom.filter((d) => offeredField(customField({ ...d, fieldType: 'select' }), (k) => has(v, k))).map((d) => ({ key: `custom:${d.id}`, label: d.label, governed: true })),
          // Answers 3315 (3) and 3317 (1), (3): length of service, and the splits only some figures have (`metrics`).
          { key: SERVICE_DIM, label: DIM_WORDS[SERVICE_DIM], governed: false },
          ...(await this.eventDims(tx, c, v)).map((d) => ({ key: d, label: DIM_WORDS[d], governed: false, metrics: [...EVENT_DIMS[d]] })),
        ],
      };
    });
  }

  /**
   * Answer 3317 (1): the event-only splits on offer. Why people left needs a key that opens exit cases; regrettable or
   * not (HR's tick on the exit's HR-only facts) needs the confidential exit key too, and the company's setting
   * (exit.regrettable, off unless turned on).
   */
  private async eventDims(tx: Tx, c: CompanyContext, v: Viewer): Promise<(keyof typeof EVENT_DIMS)[]> {
    const exits = has(v, 'lifecycle.exit.view') || has(v, 'lifecycle.exit.manage');
    const regrettable = exits && has(v, 'lifecycle.exit.confidential.view') && (await settingFor(tx, c, 'exit.regrettable', { legalEntityId: ZERO })) === 'on';
    return [...(exits ? (['exit_reason'] as const) : []), ...(regrettable ? (['regrettable'] as const) : []), 'leave_type'];
  }

  /** (1) The month-end heads and the events of the metric's source, in the viewer's scope for its key. */
  /** Shared with the report builder (part 2): the same scoped rows. */
  async sourceRows(tx: Tx, c: CompanyContext, v: Viewer, m: MetricDef, days: string[], own: string | null, baseKeys: readonly string[] | null, db: ReportsDb = liveDb(tx)): Promise<{ heads: HeadRow[]; events: EventRow[]; baseOk: boolean }> {
    const org = c.organizationId;
    const first = `${days[0]!.slice(0, 7)}-01`;
    const last = days[days.length - 1]!;
    const scope = (emp: Prisma.Sql, day: Prisma.Sql) => inScopeSql(c, v, m.scopeKey, emp, day, own);
    // The governed split's base keys on the same row and day (item 106: the gate lowers this baseline, never raises it).
    const base = (emp: Prisma.Sql, day: Prisma.Sql) => (baseKeys?.length ? Prisma.sql`(${Prisma.join(baseKeys.map((k) => inScopeSql(c, v, k, emp, day, own)), ' OR ')})` : Prisma.sql`TRUE`);
    const place = (a: string) => Prisma.raw(`${a}.legal_entity_id::text AS entity, ${a}.department_id::text AS department, ${a}.location_id::text AS location, ${a}.grade_id::text AS grade, ${a}.employment_type_id::text AS employment_type`);
    const at = (emp: Prisma.Sql, day: Prisma.Sql) => Prisma.sql`LEFT JOIN LATERAL (SELECT * FROM employee_assignments x WHERE x.organization_id = ${org}::uuid AND x.employee_id = ${emp} AND x.superseded_at IS NULL
        AND x.valid_from <= ${day} AND (x.valid_to IS NULL OR x.valid_to >= ${day}) ORDER BY x.valid_from DESC LIMIT 1) a ON TRUE`;
    // Part 6: past month-ends come from the month-end snapshot (built when missing; scope and base keys still applied
    // here, at read); this month is read live. The planner estimates the live query for every day (the worst case).
    const built = db.planning ? [] : pastDays(days);
    const readLive = await ensureSnapshots(tx, org, built);
    const past = built.filter((d) => !readLive.includes(d));
    const live = days.filter((d) => !past.includes(d));
    const snapped = past.length
      ? await db.rows<Raw>(Prisma.sql`
      SELECT s.employee_id::text AS emp, s.day, ${place('s')}, ${base(Prisma.sql`s.employee_id`, Prisma.sql`s.day`)} AS base_ok, se.joined_on AS joined
      FROM report_snapshots s
      LEFT JOIN employments se ON se.organization_id = s.organization_id AND se.id = s.employment_id
      WHERE s.organization_id = ${org}::uuid AND s.source = 'heads' AND s.day = ANY(${past}::date[])
        AND ${scope(Prisma.sql`s.employee_id`, Prisma.sql`s.day`)}`)
      : [];
    const heads = !live.length ? snapped : [...snapped, ...(await db.rows<Raw>(Prisma.sql`
      SELECT DISTINCT ON (m.day, em.id) em.employee_id::text AS emp, m.day, ${place('a')}, ${base(Prisma.sql`em.employee_id`, Prisma.sql`m.day`)} AS base_ok, em.joined_on AS joined
      FROM unnest(${live}::date[]) AS m(day)
      JOIN employments em ON em.organization_id = ${org}::uuid AND em.joined_on <= m.day AND (em.exited_on IS NULL OR em.exited_on > m.day)
      JOIN employee_assignments a ON a.organization_id = em.organization_id AND a.employment_id = em.id AND a.superseded_at IS NULL
        AND a.valid_from <= m.day AND (a.valid_to IS NULL OR a.valid_to >= m.day)
      WHERE ${scope(Prisma.sql`em.employee_id`, Prisma.sql`m.day`)}
      ORDER BY m.day, em.id, a.valid_from DESC`))];
    let events: Raw[] = [];
    if (m.source === 'workforce')
      events = await db.rows<Raw>(Prisma.sql`
        SELECT em.employee_id::text AS emp, em.exited_on AS day, ${place('a')}, ec.initiated_by AS kind, 1::float AS weight, ${base(Prisma.sql`em.employee_id`, Prisma.sql`em.exited_on`)} AS base_ok,
          em.joined_on AS joined, ec.reason_code AS reason, ec.id::text AS case_id
        FROM employments em
        LEFT JOIN LATERAL (SELECT * FROM employee_assignments x WHERE x.organization_id = em.organization_id AND x.employment_id = em.id AND x.superseded_at IS NULL
          AND x.valid_from <= em.exited_on ORDER BY x.valid_from DESC LIMIT 1) a ON TRUE
        LEFT JOIN LATERAL (SELECT ec.id, ec.initiated_by, ec.reason_code FROM exit_cases ec WHERE ec.organization_id = em.organization_id AND ec.employment_id = em.id AND ec.status NOT IN ('withdrawn', 'rejected') ORDER BY ec.created_at DESC LIMIT 1) ec ON TRUE
        WHERE em.organization_id = ${org}::uuid AND em.exited_on BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`em.employee_id`, Prisma.sql`em.exited_on`)}`);
    if (m.source === 'workforce' && m.adds?.includes('hire'))
      // Answer 3315 (1): one row per employment that started in the period, placed where it started.
      events.push(...(await db.rows<Raw>(Prisma.sql`
        SELECT em.employee_id::text AS emp, em.joined_on AS day, ${place('a')}, 'hire' AS kind, 1::float AS weight, ${base(Prisma.sql`em.employee_id`, Prisma.sql`em.joined_on`)} AS base_ok, em.joined_on AS joined
        FROM employments em
        ${at(Prisma.sql`em.employee_id`, Prisma.sql`em.joined_on`)}
        WHERE em.organization_id = ${org}::uuid AND em.joined_on BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`em.employee_id`, Prisma.sql`em.joined_on`)}`)));
    if (m.source === 'workforce' && m.adds?.includes('probation'))
      // Answer 3317 (3): one row per person on probation on each month-end (started, not past its planned end, no
      // confirmation recorded by that day).
      events.push(...(await db.rows<Raw>(Prisma.sql`
        SELECT DISTINCT ON (m.day, em.id) em.employee_id::text AS emp, m.day, ${place('a')}, 'probation' AS kind, 1::float AS weight, ${base(Prisma.sql`em.employee_id`, Prisma.sql`m.day`)} AS base_ok, em.joined_on AS joined
        FROM unnest(${days}::date[]) AS m(day)
        JOIN employments em ON em.organization_id = ${org}::uuid AND em.joined_on <= m.day AND (em.exited_on IS NULL OR em.exited_on > m.day)
        JOIN probations p ON p.organization_id = em.organization_id AND p.employment_id = em.id AND p.start_on <= m.day AND p.planned_end_on >= m.day
        JOIN employee_assignments a ON a.organization_id = em.organization_id AND a.employment_id = em.id AND a.superseded_at IS NULL
          AND a.valid_from <= m.day AND (a.valid_to IS NULL OR a.valid_to >= m.day)
        WHERE NOT EXISTS (SELECT 1 FROM probation_reviews pr WHERE pr.organization_id = em.organization_id AND pr.employment_id = em.id AND pr.outcome = 'confirm'
            AND (pr.created_at AT TIME ZONE 'Asia/Kolkata')::date <= m.day)
          AND ${scope(Prisma.sql`em.employee_id`, Prisma.sql`m.day`)}
        ORDER BY m.day, em.id, a.valid_from DESC`)));
    if (m.source === 'workforce') {
      /* the source's rows are complete */
    } else if (m.source === 'leave_balance')
      // Answer 3317 (3): the leave ledger in the period: days given (opening, accrual, carry-forward, comp-off and
      // adjustments, signed) and days taken (taken less cancelled), by leave type.
      events = await db.rows<Raw>(Prisma.sql`
        SELECT l.employee_id::text AS emp, l.entry_on AS day, ${place('a')}, CASE WHEN l.kind IN ('taken', 'cancelled') THEN 'taken' ELSE 'given' END AS kind,
          (CASE WHEN l.kind IN ('taken', 'cancelled') THEN -l.days ELSE l.days END)::float AS weight, ${base(Prisma.sql`l.employee_id`, Prisma.sql`l.entry_on`)} AS base_ok, l.leave_type_id::text AS leave_type
        FROM leave_ledger l
        ${at(Prisma.sql`l.employee_id`, Prisma.sql`l.entry_on`)}
        WHERE l.organization_id = ${org}::uuid AND l.kind <> 'lapse' AND l.entry_on BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`l.employee_id`, Prisma.sql`l.entry_on`)}`);
    else if (m.source === 'leave')
      events = await db.rows<Raw>(Prisma.sql`
        SELECT d.employee_id::text AS emp, d.leave_on AS day, ${place('a')}, 'leave' AS kind, d.portion::float AS weight, ${base(Prisma.sql`d.employee_id`, Prisma.sql`d.leave_on`)} AS base_ok, r.leave_type_id::text AS leave_type
        FROM leave_request_days d
        JOIN leave_requests r ON r.organization_id = d.organization_id AND r.id = d.request_id AND r.status = 'approved'
        ${at(Prisma.sql`d.employee_id`, Prisma.sql`d.leave_on`)}
        WHERE d.organization_id = ${org}::uuid AND d.active AND d.counted_as IN ('leave', 'sandwich') AND d.leave_on BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`d.employee_id`, Prisma.sql`d.leave_on`)}`);
    else if (m.source === 'expense') {
      // Part 5: one row per claim submitted in the period; the weight is the approved amount of claims in rupees.
      const day = Prisma.sql`(c.submitted_at AT TIME ZONE 'Asia/Kolkata')::date`;
      events = await db.rows<Raw>(Prisma.sql`
        SELECT c.employee_id::text AS emp, ${day} AS day, ${place('a')}, c.status AS kind,
          (CASE WHEN c.currency = 'INR' THEN COALESCE(c.approved_total, 0) ELSE 0 END)::float AS weight, ${base(Prisma.sql`c.employee_id`, day)} AS base_ok
        FROM expense_claims c
        ${at(Prisma.sql`c.employee_id`, day)}
        WHERE c.organization_id = ${org}::uuid AND c.submitted_at IS NOT NULL AND c.status <> 'draft' AND ${day} BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`c.employee_id`, day)}`);
    } else if (m.source === 'learning') {
      // A row when a course is assigned in the period (marked when that enrolment is completed), and one when a course
      // is completed in the period.
      const done = Prisma.sql`(e.completed_at AT TIME ZONE 'Asia/Kolkata')::date`;
      events = await db.rows<Raw>(Prisma.sql`
        SELECT e.employee_id::text AS emp, e.assigned_on AS day, ${place('a')}, CASE WHEN e.status = 'completed' THEN 'assigned_completed' ELSE 'assigned' END AS kind, 1::float AS weight,
          ${base(Prisma.sql`e.employee_id`, Prisma.sql`e.assigned_on`)} AS base_ok
        FROM learning_enrolments e
        ${at(Prisma.sql`e.employee_id`, Prisma.sql`e.assigned_on`)}
        WHERE e.organization_id = ${org}::uuid AND e.status IN ('enrolled', 'in_progress', 'completed', 'no_show', 'failed') AND e.assigned_on BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`e.employee_id`, Prisma.sql`e.assigned_on`)}
        UNION ALL
        SELECT e.employee_id::text, ${done}, ${place('a')}, 'completed', 1::float, ${base(Prisma.sql`e.employee_id`, done)}
        FROM learning_enrolments e
        ${at(Prisma.sql`e.employee_id`, done)}
        WHERE e.organization_id = ${org}::uuid AND e.status = 'completed' AND e.completed_at IS NOT NULL AND ${done} BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`e.employee_id`, done)}`);
    } else if (m.source === 'performance') {
      // One row per review released in the period; the weight is its calibrated (else final) score.
      const day = Prisma.sql`(r.released_at AT TIME ZONE 'Asia/Kolkata')::date`;
      events = await db.rows<Raw>(Prisma.sql`
        SELECT r.employee_id::text AS emp, ${day} AS day, ${place('a')}, CASE WHEN COALESCE(r.calibrated_score, r.final_score) IS NULL THEN 'unscored' ELSE 'scored' END AS kind,
          COALESCE(r.calibrated_score, r.final_score, 0)::float AS weight, ${base(Prisma.sql`r.employee_id`, day)} AS base_ok
        FROM reviews r
        ${at(Prisma.sql`r.employee_id`, day)}
        WHERE r.organization_id = ${org}::uuid AND r.released_at IS NOT NULL AND ${day} BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`r.employee_id`, day)}`);
    } else if (m.source === 'pay') {
      // Approved payslips (a revised one is no longer approved) whose pay period starts in the period: three rows each,
      // gross, net and employer cost. Off-cycle payslips count too.
      // The database pay guard opens only the legal entities the payroll reports key reaches (pay-access.ts).
      events = await withPayScope(tx, await entitiesFor(tx, c, v, 'payroll.reports.view'), () => db.rows<Raw>(Prisma.sql`
        SELECT p.employee_id::text AS emp, p.period_start AS day, ${place('a')}, f.kind, f.amount::float AS weight, ${base(Prisma.sql`p.employee_id`, Prisma.sql`p.period_start`)} AS base_ok
        FROM payslips p
        CROSS JOIN LATERAL (VALUES ('gross', p.gross), ('net', p.net), ('cost', p.employer_cost)) AS f(kind, amount)
        ${at(Prisma.sql`p.employee_id`, Prisma.sql`p.period_start`)}
        WHERE p.organization_id = ${org}::uuid AND p.status = 'approved' AND p.period_start BETWEEN ${first}::date AND ${last}::date
          AND ${scope(Prisma.sql`p.employee_id`, Prisma.sql`p.period_start`)}`));
    } else if (m.source === 'desk') {
      // Desk (report-builder-design.md §2.1: a source with no person of its own states its own scope): tickets on the
      // desks the viewer reports on, as the desk's own reports decide (service-desk/reports.service.ts deskScope):
      // every desk with desk.desk.create, else the desks where they hold a seat other than collaborator today. The
      // person is the requester's employee record, else the requester (a customer has no place, so no group of their
      // own); figures only, never rows (ticket visibility is the desk's own).
      const desks = (
        tenantWide(v, 'desk.desk.create')
          ? await tx.sdDesk.findMany({ where: { organizationId: org }, select: { id: true } })
          : // Security review SHOULD: a seat opens its desk only as the desk itself allows (desk-access.ts actorOf): where
            // the company asks two-step verification of everyone, only in a session that used it.
            !v.twoStep && (await loadTenantSecurityPolicy(this.tenantPrisma, org)).mfaScope === 'all'
            ? []
            : await tx.sdDeskMember.findMany({ where: { organizationId: org, userId: v.userId ?? ZERO, role: { not: 'collaborator' }, validFrom: { lte: new Date(`${todayIst()}T00:00:00Z`) }, OR: [{ validTo: null }, { validTo: { gte: new Date(`${todayIst()}T00:00:00Z`) } }] }, select: { deskId: true } }).then((r) => r.map((x) => ({ id: x.deskId })))
      ).map((d) => d.id);
      const day = Prisma.sql`(t.created_at AT TIME ZONE 'Asia/Kolkata')::date`;
      const who = Prisma.sql`COALESCE((SELECT e.id FROM employees e WHERE e.organization_id = t.organization_id AND e.person_id = t.requester_person_id ORDER BY e.created_at DESC LIMIT 1), t.requester_person_id, t.id)`;
      events = await deskRead(tx, () => db.rows<Raw>(Prisma.sql`
        WITH k AS (
          SELECT ${who} AS emp, ${day} AS day, t.created_at, t.first_response_at, t.resolved_at FROM sd_tickets t
          WHERE t.organization_id = ${org}::uuid AND t.desk_id = ANY(${desks}::uuid[]) AND t.merged_into_id IS NULL AND ${day} BETWEEN ${first}::date AND ${last}::date
        )
        SELECT k.emp::text AS emp, k.day, ${place('a')}, f.kind, f.w::float AS weight, ${base(Prisma.sql`k.emp`, Prisma.sql`k.day`)} AS base_ok
        FROM k
        CROSS JOIN LATERAL (VALUES ('created', 1::numeric), ('solved', CASE WHEN k.resolved_at IS NOT NULL THEN 1::numeric END),
          ('responded', (extract(epoch FROM k.first_response_at - k.created_at) / 3600)::numeric)) AS f(kind, w)
        ${at(Prisma.sql`k.emp`, Prisma.sql`k.day`)}
        WHERE f.w IS NOT NULL`));
    } else
      events = await db.rows<Raw>(Prisma.sql`
        SELECT d.employee_id::text AS emp, d.work_on AS day, ${place('a')}, CASE WHEN d.status = 'absent' THEN 'absent' ELSE 'late' END AS kind, 1::float AS weight, ${base(Prisma.sql`d.employee_id`, Prisma.sql`d.work_on`)} AS base_ok
        FROM attendance_days d
        ${at(Prisma.sql`d.employee_id`, Prisma.sql`d.work_on`)}
        WHERE d.organization_id = ${org}::uuid AND d.work_on BETWEEN ${first}::date AND ${last}::date AND (d.status = 'absent' OR COALESCE(d.late_minutes, 0) > 0)
          AND ${scope(Prisma.sql`d.employee_id`, Prisma.sql`d.work_on`)}`);
    const ymd = (d: Date) => d.toISOString().slice(0, 10);
    // Answers 3315 (1) and (3), 3317 (1): the company's service bands, the months that make an exit early, and the
    // event-only splits (leaving reason, regrettable, leave type).
    const service = bandLimits(await settingFor(tx, c, 'analytics.service_bands', { legalEntityId: ZERO }), SERVICE_BANDS_DEFAULT);
    const earlyMonths = Number(await settingFor(tx, c, 'analytics.early_turnover_months', { legalEntityId: ZERO })) || 6;
    const dims = (r: Raw) => ({
      entity: r.entity, department: r.department, location: r.location, grade: r.grade, employment_type: r.employment_type,
      [SERVICE_DIM]: serviceBand(r.joined ? ymd(r.joined) : null, ymd(r.day), service),
      ...(r.kind !== 'hire' && r.kind !== 'probation' && m.source === 'workforce'
        ? { exit_reason: r.reason ? (REASON_OF_CODE[r.reason] ?? r.reason) : null, exit_case: r.case_id ?? null }
        : {}),
      ...(r.leave_type !== undefined ? { leave_type: r.leave_type ?? null } : {}),
    });
    const exitRow = (r: Raw) => m.source === 'workforce' && r.kind !== 'hire' && r.kind !== 'probation';
    return {
      heads: heads.map((r) => ({ emp: r.emp, day: ymd(r.day), dims: dims(r) })),
      events: events.map((r) => ({ emp: r.emp, day: ymd(r.day), weight: Number(r.weight ?? 1), kind: r.kind ?? null, dims: dims(r), ...(exitRow(r) && r.joined ? { early: earlyExit(ymd(r.joined), ymd(r.day), earlyMonths) } : {}) })),
      baseOk: [...heads, ...events].every((r) => r.base_ok !== false),
    };
  }

  /** The governed field behind a split, refused with the reason when it cannot be used (or does not exist). */
  private async governed(tx: Tx, org: string, dim: Dim) {
    const key = governedFieldOf(dim)!;
    if (!key.startsWith(CUSTOM)) return { key, field: fieldOf(key)!, label: DIM_WORDS[dim as keyof typeof DIM_WORDS] };
    const def = await tx.customFieldDefinition.findFirst({ where: { organizationId: org, id: key.slice(CUSTOM.length), entityType: 'employee', archivedAt: null } });
    if (!def || def.fieldType !== 'select') throw new BadRequestException('Choose a split from the list.');
    return { key, field: customField(def), label: def.label };
  }

  /**
   * (2) The field-use rule: every person behind the figures must be readable at View on the field (their base key in
   * scope that day, and the company's cap through the one gate). Otherwise the split or filter is refused with the
   * reason, so "group by" or "where" can never reveal what a record would hide.
   */
  private async mayUse(tx: Tx, c: CompanyContext, v: Viewer, g: { key: string; field: { cls: string }; label: string }, ids: string[], baseOk: boolean, role: 'split by' | 'filter by') {
    const refuse = () => new BadRequestException(`You can't ${role} ${g.label}: it is hidden or masked for some people in your scope.`);
    if (g.field.cls === 'special') throw new BadRequestException(`You can't ${role} ${g.label}: Special data is never used in reports.`);
    if (!baseOk) throw refuse();
    const gates = await this.fieldAccess.gates(tx, c, v, ids);
    for (const id of ids) {
      const level = gates.get(id)?.(g.key, 'view') ?? 'view';
      if (level !== 'view' && level !== 'edit') throw refuse();
    }
  }

  /** The governed values for the people in the result (read only after the gate allowed it). */
  private async governedValues(tx: Tx, org: string, key: string, ids: string[], last: string, ages: readonly number[]): Promise<Map<string, string | null>> {
    if (!ids.length) return new Map();
    if (key.startsWith(CUSTOM)) {
      const rows = await tx.customFieldValue.findMany({ where: { organizationId: org, definitionId: key.slice(CUSTOM.length), entityType: 'employee', entityId: { in: ids } }, select: { entityId: true, valueText: true } });
      return new Map(rows.map((r) => [r.entityId, r.valueText?.trim() || null]));
    }
    const rows = await tx.employeePersonalDetails.findMany({ where: { organizationId: org, employeeId: { in: ids } }, select: { employeeId: true, gender: true, dateOfBirth: true } });
    return new Map(rows.map((r) => [r.employeeId, key === 'gender' ? (r.gender ? r.gender.charAt(0).toUpperCase() + r.gender.slice(1).replace(/_/g, ' ') : null) : ageBand(r.dateOfBirth ? r.dateOfBirth.toISOString().slice(0, 10) : null, last, ages)]));
  }

  async dimNames(tx: Tx, org: string, dim: string): Promise<Map<string, string>> {
    const where = { organizationId: org };
    const list =
      dim === 'entity' ? await tx.legalEntity.findMany({ where, select: { id: true, name: true } })
      : dim === 'department' ? await tx.department.findMany({ where, select: { id: true, name: true } })
      : dim === 'location' ? await tx.location.findMany({ where, select: { id: true, name: true } })
      : dim === 'grade' ? await tx.grade.findMany({ where, select: { id: true, name: true } })
      : dim === 'employment_type' ? await tx.employmentType.findMany({ where, select: { id: true, name: true } })
      : dim === 'leave_type' ? await tx.leaveType.findMany({ where, select: { id: true, name: true } })
      : [];
    return new Map(list.map((x) => [x.id, String(x.name)]));
  }

  /** Answer 3077: at most RUNS_PER_HOUR runs per person per hour (explorer and built reports together, audited runs counted). */
  async capRuns(tx: Tx, c: CompanyContext) {
    const n = await tx.auditLog.count({ where: { organizationId: c.organizationId, actorUserId: c.userId ?? undefined, action: { in: ['analytics.metric.run', 'analytics.metric.refused', 'analytics.report.run', 'analytics.report.refused', 'analytics.report.queued'] }, createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
    if (n >= RUNS_PER_HOUR) throw new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `You have run ${RUNS_PER_HOUR} reports in the last hour. Try again later.`, retryAfterSeconds: 3600 }, HttpStatus.TOO_MANY_REQUESTS);
  }

  async series(ctx: TenantContext, user: ScopeUser, q: SeriesQuery) {
    const v = await this.viewer(user);
    // Part 6: every statement stops after 15 s on screen; too slow reads as too large.
    try {
      return await onTime(() =>
        withSnapshots(this.tenantPrisma, () =>
          inCompany(this.tenantPrisma, ctx, async (tx, c) => {
            await limitStatements(tx, SCREEN_STATEMENT_MS);
            // Part 4: a calculated metric runs exactly like a standard one (its current published version).
            const m = metricOf(q.metric) ?? (await calcDefs(tx, c.organizationId)).find((x) => x.key === q.metric);
            if (!m) throw new NotFoundException('No such metric.');
            return this.seriesOf(tx, c, v, m, q, true);
          }, { timeout: SCREEN_TX_MS }),
        ),
      );
    } catch (e) {
      await this.refused(ctx, e, { metric: q.metric, from: q.from ?? null, to: q.to ?? null });
      throw e;
    }
  }

  /** Part 6 review: a refused figure (too large, too slow) is audited outside the rolled-back run and counts toward the cap. */
  async refused(ctx: TenantContext, e: unknown, meta: Record<string, string | null>): Promise<void> {
    if (e instanceof BadRequestException)
      await inCompany(this.tenantPrisma, ctx, (tx, c) =>
        audit(tx, c, 'analytics.metric.refused', 'organization', c.organizationId, { ...meta, reason: String(e.message).slice(0, 300) }),
      );
  }

  /** Part 4: the preview of an unsaved calculated metric: its total for one month, through every step above. */
  async previewOf(tx: Tx, c: CompanyContext, v: Viewer, m: MetricDef, month: string) {
    const r = await this.seriesOf(tx, c, v, m, { metric: m.key, from: month, to: month }, false);
    return { month, total: r.total, minGroup: r.minGroup, scope: r.scope };
  }

  /**
   * Answers 3316 (1) and 3317 (4): one subscriber's figure for a metric alert, through every step of a run (their keys,
   * scope, field access, the minimum group, the differencing check, the run cap and the audit). Null when they may not
   * see it or it is hidden: an alert never fires on it.
   */
  async alertFigure(ctx: TenantContext, user: ScopeUser, metric: string, from: string, to: string): Promise<number | null> {
    try {
      const v = await this.viewer(user);
      return await inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        await limitStatements(tx, SCREEN_STATEMENT_MS);
        const m = metricOf(metric) ?? (await calcDefs(tx, c.organizationId)).find((x) => x.key === metric);
        if (!m) return null;
        const r = await this.seriesOf(tx, c, v, m, { metric, from, to }, false);
        return r.total.hidden ? null : (r.total.value ?? null);
      }, { timeout: SCREEN_TX_MS });
    } catch (e) {
      if (e instanceof HttpException) return null;
      throw e;
    }
  }

  async viewerFor(user: ScopeUser): Promise<Viewer> {
    return this.viewer(user);
  }

  private async seriesOf(tx: Tx, c: CompanyContext, v: Viewer, m: MetricDef, q: SeriesQuery, withGroups: boolean) {
    if (!keysOf(m).every((k) => has(v, k))) throw new ForbiddenException(`${m.name} needs a key you do not hold.`);
    const p = period(q.from, q.to);
    const days = monthEnds(p.from, p.to);
    const by = (q.by ?? 'department') as Dim;
    if (!isDim(by)) throw new BadRequestException('Choose a split from the list.');
    const [fDim, ...rest] = q.where ? q.where.split(':') : [];
    const fValue = rest.join(':');
    const filter = q.where ? ((fDim === 'custom' ? `custom:${rest[0]}` : fDim) as Dim) : null;
    const filterValue = q.where ? (fDim === 'custom' ? rest.slice(1).join(':') : fValue) : null;
    if (filter && (!isDim(filter) || !filterValue)) throw new BadRequestException('Choose a filter from the list.');
    // Answer 3317: an event-only split works on the figures it belongs to, and is never a filter (it has no headcount).
    if (filter && isEventDim(filter)) throw new BadRequestException(`${DIM_WORDS[filter]} is a split, not a filter.`);
    if (isEventDim(by)) {
      if (!(EVENT_DIMS[by] as readonly string[]).includes(m.key)) throw new BadRequestException(`${DIM_WORDS[by]} splits only ${EVENT_DIMS[by].map((k) => metricOf(k)!.name.toLowerCase()).join(', ')}.`);
      if (!(await this.eventDims(tx, c, v)).includes(by)) throw new BadRequestException(`You can't split by ${DIM_WORDS[by].toLowerCase()}.`);
    }
    await this.capRuns(tx, c);
    const org = c.organizationId;
    const min = minGroupOf(await settingFor(tx, c, 'analytics.min_group', { legalEntityId: ZERO }));
    const own = await this.own(tx, c);
    const gSplit = governedFieldOf(by) ? await this.governed(tx, org, by) : null;
    const gFilter = filter && governedFieldOf(filter) ? await this.governed(tx, org, filter) : null;
    const baseKeys = [...new Set([...(gSplit?.field.baseKeys ?? []), ...(gFilter?.field.baseKeys ?? [])])];
    // Part 6: the planner's estimate first; the explorer and the calculated-metric preview run inline (never queued),
    // so above QUEUE_ROWS they are refused with the reason.
    const planner = plannerDb(tx);
    await this.sourceRows(tx, c, v, m, days, own, baseKeys.length ? baseKeys : null, planner);
    if (runSize(planner.estimate(), 'inline') === 'refuse') throw new BadRequestException(refusedSize(planner.estimate()));
    // (1) Scope first.
    const { heads, events, baseOk } = await this.sourceRows(tx, c, v, m, days, own, baseKeys.length ? baseKeys : null);
    const ids = [...new Set([...heads.map((h) => h.emp), ...events.map((e) => e.emp)])];
    // (2) Governed splits and filters through the one gate, then their values.
    const last = days[days.length - 1]!;
    for (const [g, role] of [[gSplit, 'split by'], [gFilter, 'filter by']] as const) {
      if (!g) continue;
      await this.mayUse(tx, c, v, g, ids, baseOk, role);
      const values = await this.governedValues(tx, org, g.key, ids, last, bandLimits(await settingFor(tx, c, 'analytics.age_bands', { legalEntityId: ZERO }), AGE_BANDS_DEFAULT));
      const dim = role === 'split by' ? by : filter!;
      for (const r of [...heads, ...events]) r.dims[dim] = values.get(r.emp) ?? null;
    }
    // Answer 3317 (1): HR's regrettable tick lives in the HR-only exit facts; read only for this split, under the
    // confidential flag, and only for the exits already in the viewer's scope.
    if (by === 'regrettable') {
      const cases = [...new Set(events.map((e) => e.dims.exit_case).filter((x): x is string => !!x))];
      const ticks = await confidentialRead(tx, () => tx.exitCaseHr.findMany({ where: { organizationId: org, exitCaseId: { in: cases } }, select: { exitCaseId: true, regretted: true } }));
      const tick = new Map(ticks.map((t) => [t.exitCaseId, t.regretted]));
      for (const e of events) {
        const t = e.dims.exit_case ? tick.get(e.dims.exit_case) : null;
        e.dims.regrettable = t == null ? null : t ? 'Regrettable' : 'Not regrettable';
      }
    }
    // (3) The filter.
    const keep = <T extends { dims: Record<string, string | null> }>(rows: T[]) => (filter ? rows.filter((r) => (r.dims[filter] ?? '') === filterValue) : rows);
    const H = keep(heads);
    const E = keep(events);
    // (4)-(5) The figures, suppressed under the minimum: the whole result, each month, each group.
    const total = cell(m, days, H, E);
    // Part 5 security review MUST: too few people behind the events hides the figure, company-wide or not.
    const thin = thinEvents(m, E, min);
    const tooFew = total.size < min || thin;
    // Answer check 3103: a company under the minimum still sees its own whole-company figures (as on People ›
    // Headcount and attrition), never a split; a scoped or filtered result under the minimum stays hidden.
    const companyWide = (v.scopes.get(m.scopeKey) ?? []).some((s) => s.type === 'tenant');
    const shown = !thin && (!tooFew || (companyWide && !filter));
    const monthMin = monthMinFor(companyWide, !!filter, min);
    const names = await this.dimNames(tx, org, by);
    // Place splits name their ids; governed splits are already words (Female, 25–34, the field's option).
    const name = (id: string | null) => (id === null ? 'Not set' : wordDim(by) ? id : (names.get(id) ?? 'Removed'));
    const groups = tooFew || !withGroups
      ? []
      : splitCells(m, by, days, H, E, min)
          .map((g) => ({ ...g, name: name(g.id) }))
          .sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.name.localeCompare(b.name));
    let compare: { month: string; value: number | null; hidden: boolean }[] | null = null;
    let compareSets: PeopleSet[] = [];
    // Answer 3315 (2): the same period last year beside the figure and each group, hidden by the same rules.
    let lastYear: { hidden: true } | { hidden: false; size: number; value: number | null } | null = null;
    let lastYearOf: Map<string | null, number | null> | null = null;
    let compareNote: string | null = null;
    if (q.compare === 'last_year' && shown) {
      const back = (ym: string) => `${Number(ym.slice(0, 4)) - 1}${ym.slice(4)}`;
      const ly = monthEnds(back(p.from), back(p.to));
      const prev = await this.sourceRows(tx, c, v, m, ly, own, null);
      // A filter on a governed field is not carried to last year (its gate was for this period's people).
      compare = gFilter ? null : monthCells(m, ly, keep(prev.heads), keep(prev.events), monthMin, min);
      if (compare) {
        const PH = keep(prev.heads);
        const PE = keep(prev.events);
        compareSets = monthSets(compare, [...PH, ...PE]);
        const lt = cell(m, ly, PH, PE);
        const lyShown = !thinEvents(m, PE, min) && (lt.size >= min || (companyWide && !filter));
        lastYear = lyShown ? { hidden: false, ...lt } : { hidden: true };
        const lySpan = spanOf(back(p.from), back(p.to));
        if (lyShown) compareSets.push({ people: [...PH, ...PE].map((r) => r.emp), span: lySpan });
        // Groups too, unless the split reads a governed field or HR-only facts (read for this period's people only).
        if (lyShown && withGroups && !tooFew && !gSplit && by !== 'regrettable') {
          const lg = splitCells(m, by, ly, PH, PE, min);
          lastYearOf = new Map(lg.map((g) => [g.id, g.hidden ? null : g.value]));
          for (const g of lg) if (!g.hidden) compareSets.push({ people: [...PH, ...PE].filter((r) => (r.dims[by] ?? null) === g.id).map((r) => r.emp), span: lySpan });
        }
      }
    }
    const months = shown ? monthCells(m, days, H, E, monthMin, min) : days.map((d) => ({ month: d.slice(0, 7), value: null, hidden: true }));
    // Report builder part 3 (differencing): the people behind the total and every shown group, against earlier views.
    if (shown) {
      const rows = [...H, ...E];
      const span = spanOf(p.from, p.to);
      const sets: PeopleSet[] = [{ people: rows.map((r) => r.emp), span }];
      for (const g of groups) if (!g.hidden) sets.push({ people: rows.filter((r) => (r.dims[by] ?? null) === g.id).map((r) => r.emp), span });
      // Security review MUST 2: every month shown on the chart (and last year's) is a figure too.
      sets.push(...monthSets(months, rows));
      // Last year is an extra: if it would trip the guard (or is itself hidden) the view goes without it, with a note.
      const kept = await this.shownSets.guardWithExtra(tx, c, { metric: m.key, by, filter: filter ?? null, filterValue, from: p.from, to: p.to }, sets, lastYear?.hidden ? [] : compareSets, min);
      if (q.compare === 'last_year' && (!kept || lastYear?.hidden)) {
        compare = null;
        lastYear = null;
        lastYearOf = null;
        compareNote = LAST_YEAR_DROPPED;
      }
    }
    await audit(tx, c, 'analytics.metric.run', 'organization', org, { metric: m.key, version: m.version, by, filter: filter ?? null, from: p.from, to: p.to, rows: H.length + E.length, suppressed: tooFew });
    const { value: _v, thinInputs: _t, ...def } = m;
    return {
      metric: def,
      from: p.from,
      to: p.to,
      by,
      filter: filter ? { by: filter, value: filterValue } : null,
      minGroup: min,
      // The scope chip: whose figures these are.
      scope: { people: shown ? total.size : null, companyWide },
      total: shown ? { hidden: false as const, ...total } : { hidden: true as const },
      months,
      compare,
      lastYear,
      compareNote,
      groups: lastYearOf ? groups.map((g) => (g.hidden ? g : { ...g, lastYear: lastYearOf!.get(g.id) ?? null })) : groups,
      // Answer 3316 (2): plain sentences from the figures above (never a hidden group).
      findings: shown ? findingsOf({ unit: m.unit, dimWord: (DIM_WORDS[by as keyof typeof DIM_WORDS] ?? 'group').toLowerCase(), total: { hidden: false, value: total.value }, lastYear, groups }) : [],
    };
  }
}
