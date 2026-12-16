import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  OrgSecretsCryptoService,
  PrismaService,
  TenantContext,
  TenantPrismaService,
} from "@exam-platform/shared";
import {
  CompanyContext,
  Tx,
  audit,
  inCompany,
} from "../org-structure/org-structure.service";
import { todayIst } from "../org-structure/org-validation";
import {
  buildViewer,
  has,
  inScopeSql,
  type ScopeUser,
  type Viewer,
} from "../access/scope";
import { settingFor } from "../people/probation";
import {
  FieldAccessService,
  type FieldGate,
} from "../field-access/field-access.service";
import {
  customField,
  fieldOf,
  type Level,
} from "../field-access/field-access-rules";
import {
  AGE_BANDS_DEFAULT,
  SERVICE_BANDS_DEFAULT,
  ageBand,
  bandLimits,
  bandNames,
  metricOf,
  minGroupOf,
  monthCells,
  monthEnds,
  offeredField,
  type EventRow,
  type HeadRow,
  type MetricDef,
  thinEvents,
} from "./metric-rules";
import { MetricsService } from "./metrics.service";
import { ShownSetsService } from "./shown-sets.service";
import { monthSets, spanOf } from "./shown-sets";
import { findingsOf, LAST_YEAR_DROPPED } from "./findings";
import { calcLookup, keysOf } from "./calc-metrics.store";
import { objectMetrics } from "./object-sources";
import { CustomObjectsService } from "../custom-objects/custom-objects.service";
import { toCsv, toXlsx } from "../expenses/reports.service";
import { randomUUID } from "crypto";
import { Queue } from "bullmq";
import type Redis from "ioredis";
import { withSnapshots } from "./snapshots";
import { QUEUED_STATEMENT_MS, QUEUED_TX_MS, SCREEN_STATEMENT_MS, SCREEN_TX_MS, TOO_LARGE, QueueRun, limitStatements, plannerDb, refusedSize, runSize, tooSlow, type RunMode } from "./reports-db";
import { KEEP_RUN_S, PERSON_LEASE_S, REPORT_RUNS_QUEUE, RUNS_PER_PERSON, dropLease, personLeases, takeLease, type ReportRunJob, type ReportRunOutcome, type RunUser } from "./report-runs.queue";
import {
  LIMITS,
  REPORT_SCOPE_KEYS,
  REPORT_SOURCES,
  ReportError,
  columnsOf,
  filterFields,
  governedOf,
  groupCells,
  parseReport,
  REPORT_RECORD_KEYS,
  filterConds,
  oneStepApart,
  passes,
  redactReportRow,
  type RunShape,
  sensitivityOf,
  sourceOf,
  type CustomDef,
  type ReportPlan,
  type ReportSource,
  type ObjectMetric,
} from "./report-rules";

// Report builder part 2 (ANL-05; report-builder-design.md §3-§5; answers 3074-3077): build, save, share and run reports
// on the metric layer. The order is fixed and is the security, the same as the explorer's: (1) the source rows IN THE
// VIEWER'S SCOPE for the source's key (dated); (2) a filter, group or sort on a governed field only when field access
// gives the viewer at least View on it for EVERY person in the result (masked is not enough; Special data never);
// (3) the filters; (4) the figures; (5) suppression: the whole result and every group under the company's minimum show
// no number, with secondary suppression; detail rows instead go through the ONE redaction step. Sharing shares the
// definition, never a result: every viewer runs it with their own scope and gates. Never while acting for someone or
// in a support session (the tables are support_session_excluded too). Every run is audited (keys and per-company keyed
// filter hashes, never values) and counts against the per-person cap, refused runs too.

const ZERO = "00000000-0000-0000-0000-000000000000";
export const BUILD_KEY = "analytics.reports.build";
export const SHARE_KEY = "analytics.reports.share";
const BASE_KEYS = [
  "employee.personal.view",
  "employee.profile.view",
  "employee.identity.view",
];

const PLACE = ["entity", "department", "location", "grade", "employment_type"];
const GENDERS = [
  "Female",
  "Male",
  "Transgender",
  "Non binary",
  "Prefer not to say",
];
const options = (json: string | null): string[] => {
  try {
    const a: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(a)
      ? a.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
};

type Def = {
  id: string;
  name: string;
  ownerUserId: string;
  sharedRoleIds: string[];
  status: string;
  currentVersion: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
};
const PLAN_SIZE = 16_000;
/** Part 3: the most rows an export may hold (above it: narrow the filters). */
export const EXPORT_ROWS = 50_000;

/** Part 4: whether this person holds the key of every metric a plan's figures are built from. */
const opens = (v: Viewer, plan: ReportPlan, calc: MetricDef[]) =>
  plan.measures.every((k) => {
    const m = metricOf(k) ?? calc.find((x) => x.key === k);
    return !m || keysOf(m).every((key) => has(v, key));
  });

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly fieldAccess: FieldAccessService,
    private readonly metrics: MetricsService,
    private readonly crypto: OrgSecretsCryptoService,
    private readonly shown: ShownSetsService,
    private readonly objects: CustomObjectsService,
    @Inject(REPORT_RUNS_QUEUE) private readonly runs: Queue,
  ) {}

  private async viewer(user: ScopeUser): Promise<Viewer> {
    // Part 5: the view key of each custom object that is a source (restricted objects never are).
    const objectKeys = user.organizationId
      ? (
          await this.tenantPrisma.forTenant({ organizationId: user.organizationId, isSuperAdmin: false }, (tx) =>
            tx.customObject.findMany({ where: { organizationId: user.organizationId!, status: "active", publishedVersion: { not: null }, scopeModel: { not: "restricted" } }, select: { key: true } }),
          )
        ).map((o) => `obj.${o.key}.view`)
      : [];
    const v = await buildViewer(this.prisma, this.tenantPrisma, user, [
      ...objectKeys,
      ...REPORT_SCOPE_KEYS,
      ...REPORT_RECORD_KEYS,
      ...BASE_KEYS,
      BUILD_KEY,
      SHARE_KEY,
      // Part 5: the desks a desk report reads (every desk with this key, else the person's seats).
      "desk.desk.create",
    ]);
    if (v.actingForOther)
      throw new ForbiddenException(
        "Reports run only in your own session, not while acting for someone or in a support session.",
      );
    // The report screens open to a holder of a source's key: a built-in one, or a custom object's view key (the
    // route no longer lists them, as objects are the company's own).
    if (![...REPORT_SCOPE_KEYS, ...objectKeys].some((k) => has(v, k)) && user.role !== "org_admin")
      throw new ForbiddenException(`Missing any of required permission(s): ${REPORT_SCOPE_KEYS.join(", ")}`);
    // A System Admin reads every object company-wide (object-scope.ts), so its figures too.
    if (user.role === "org_admin" && objectKeys.length) {
      const scopes = new Map(v.scopes);
      for (const k of objectKeys) scopes.set(k, [{ type: "tenant", id: null }]);
      return { ...v, grants: new Set([...v.grants, ...objectKeys]), scopes };
    }
    return v;
  }

  /**
   * Part 4's calculated metrics and part 5's custom object figures, read once per request. An object's figures follow
   * its published definition (no versions to pin), so a saved report always gets them current.
   */
  private async lookup(tx: Tx, org: string) {
    const look = await calcLookup(tx, org);
    const objects: MetricDef[] = await objectMetrics(tx, org);
    return { ...look, published: [...look.published, ...objects], pinned: (pins: Record<string, number>) => [...look.pinned(pins), ...objects] };
  }

  /**
   * Part 5: a custom object's records as the source's rows, through the object's ONE scope predicate and field access
   * (custom-objects.service.ts reportRows). The people counted for the minimum are the records' people (else the
   * records): each one once on every month-end, so a group is its number of people or records, never a headcount.
   */
  private async objectRows(tx: Tx, c: CompanyContext, v: Viewer, key: string, days: string[], plan: ReportPlan, mode: RunMode) {
    const used = [...new Set([...plan.groupBy, ...filterFields(plan.filters), ...(plan.sort ? [plan.sort.field] : [])])]
      // Part 5 verify: object fields are keyed by object and field (objf:<object>.<field>), so choices never collide.
      .filter((k) => k.startsWith(`objf:${key}.`))
      .map((k) => k.slice(`objf:${key}.`.length));
    const sumOf = `object.${key}.sum.`;
    const sums = plan.measures.filter((m) => m.startsWith(sumOf)).map((m) => m.slice(sumOf.length));
    const events: EventRow[] = await this.objects.reportRows(tx, c, v, key, `${days[0]!.slice(0, 7)}-01`, days[days.length - 1]!, used, sums);
    const first = new Map<string, EventRow>();
    for (const e of events) if (!first.has(e.emp)) first.set(e.emp, e);
    // Part 6 review: the records are capped per object, but each person or record is repeated on every month-end;
    // sized exactly (before the repeats are built) with the planner's limits.
    const rows = events.length + first.size * days.length;
    const size = runSize(rows, mode);
    if (size === "refuse") throw new BadRequestException(refusedSize(rows));
    if (size === "queue") throw new QueueRun(rows);
    const heads: HeadRow[] = days.flatMap((day) => [...first.values()].map((e) => ({ emp: e.emp, day, dims: e.dims })));
    return { heads, events };
  }

  private customDefs(
    tx: Tx,
    org: string,
  ): Promise<(CustomDef & { optionsJson: string | null })[]> {
    return tx.customFieldDefinition.findMany({
      where: { organizationId: org, entityType: "employee", archivedAt: null },
      select: {
        id: true,
        label: true,
        fieldType: true,
        dataClass: true,
        optionsJson: true,
      },
      orderBy: { position: "asc" },
    });
  }

  private parse(input: unknown, custom: CustomDef[], calc: MetricDef[] = []): ReportPlan {
    if (JSON.stringify(input ?? null).length > PLAN_SIZE)
      throw new BadRequestException("This report is too large.");
    try {
      return parseReport(input, custom, calc);
    } catch (e) {
      if (e instanceof ReportError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  /** The company roles (permission profiles) the person holds today: what a report is shared with. */
  private async myRoles(
    tx: Tx,
    c: CompanyContext,
    user: ScopeUser,
  ): Promise<Set<string>> {
    const today = todayIst();
    const grants = await tx.roleGrant.findMany({
      where: {
        organizationId: c.organizationId,
        userId: c.userId!,
        status: "active",
        validFrom: { lte: new Date(today) },
        OR: [{ validTo: null }, { validTo: { gte: new Date(today) } }],
      },
      select: { permissionProfileId: true },
    });
    return new Set([
      ...(user.permissionProfileId ? [user.permissionProfileId] : []),
      ...grants.map((g) => g.permissionProfileId),
    ]);
  }

  /** What the builder offers this person: the sources they hold the key for, their figures and columns. */
  async catalogue(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      // Special company fields are never a column, filter or group, so they are not offered at all.
      const custom = (await this.customDefs(tx, c.organizationId)).filter(
        (d) => d.dataClass !== "special",
      );
      // A governed field is a filter or group choice only when the viewer holds a key that opens it (the run still
      // checks every person through the gate and refuses with a 400).
      const offered = (key: string) => {
        const g = governedOf(key);
        if (!g) return true;
        const def = custom.find((d) => `custom:${d.id}` === g);
        const f = def ? customField(def) : fieldOf(g);
        return Boolean(f && offeredField(f, (k) => has(v, k)));
      };
      const look = await this.lookup(tx, c.organizationId);
      const roles = has(v, SHARE_KEY)
        ? await tx.permissionProfile.findMany({
            where: { organizationId: c.organizationId, archivedAt: null },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
          })
        : [];
      // The choices a filter offers (names of places and options, never anyone's value).
      const values: Record<string, { value: string; label: string }[]> = {
        ...(offered("gender")
          ? { gender: GENDERS.map((g) => ({ value: g, label: g })) }
          : {}),
        // Answer 3315 (3): the company's own age and length-of-service bands.
        service: bandNames(bandLimits(await settingFor(tx, c, "analytics.service_bands", { legalEntityId: ZERO }), SERVICE_BANDS_DEFAULT), "service").map((g) => ({ value: g, label: g })),
        ...(offered("age_band")
          ? { age_band: bandNames(await this.ageLimits(tx, c), "age").map((g) => ({ value: g, label: g })) }
          : {}),
      };
      for (const d of PLACE)
        values[d] = [...(await this.metrics.dimNames(tx, c.organizationId, d))]
          .map(([value, label]) => ({ value, label }))
          .sort((a, b) => a.label.localeCompare(b.label));
      for (const d of custom.filter(
        (x) => x.fieldType === "select" && offered(`custom:${x.id}`),
      ))
        values[`custom:${d.id}`] = options(d.optionsJson).map((o) => ({
          value: o,
          label: o,
        }));
      for (const s of objectSourcesOf(look.published))
        if (has(v, s.scopeKey)) Object.assign(values, s.choices);
      return {
        minGroup: minGroupOf(
          await settingFor(tx, c, "analytics.min_group", {
            legalEntityId: ZERO,
          }),
        ),
        values,
        can: { build: has(v, BUILD_KEY), share: has(v, SHARE_KEY) },
        limits: LIMITS,
        roles,
        sources: [...REPORT_SOURCES, ...objectSourcesOf(look.published)].filter((s) => has(v, s.scopeKey)).map((s) => ({
          key: s.key,
          label: s.label,
          // Rows open records: only with a record key (security review MUST 1).
          rows: s.recordKeys.some((k) => has(v, k)),
          // Part 4: the company's calculated metrics on this source's rows, for people who hold every input's key.
          measures: [
            ...s.measures.flatMap((k) => metricOf(k) ?? []),
            ...look.published.filter(
              (m) =>
                m.source === s.metricSource &&
                keysOf(m).every((k) => has(v, k)),
            ),
          ].map(({ value: _v, thinInputs: _t, ...m }) => ({ ...m, reportSource: undefined })),
          columns: columnsOf(s, custom).map((col) =>
            col.dim && !offered(col.key) ? { ...col, dim: false } : col,
          ),
        })),
      };
    });
  }

  /** Per (person, day) and base key: is the person in the viewer's scope for that key that day (item 106 baseline). */
  private async baseIn(
    tx: Tx,
    c: CompanyContext,
    v: Viewer,
    own: string | null,
    keys: readonly string[],
    pairs: readonly { emp: string; day: string }[],
  ): Promise<Map<string, Set<string>>> {
    const out = new Map<string, Set<string>>();
    if (!keys.length || !pairs.length) return out;
    const emps = pairs.map((p) => p.emp);
    const days = pairs.map((p) => p.day);
    const cols = Prisma.join(
      keys.map(
        (k, i) =>
          Prisma.sql`${inScopeSql(c, v, k, Prisma.sql`x.emp`, Prisma.sql`x.day`, own)} AS ${Prisma.raw(`k${i}`)}`,
      ),
    );
    const rows = await tx.$queryRaw<
      Record<string, unknown>[]
    >`SELECT x.emp::text AS emp, x.day::text AS day, ${cols} FROM unnest(${emps}::uuid[], ${days}::date[]) AS x(emp, day)`;
    for (const r of rows)
      out.set(
        `${r.emp}|${r.day}`,
        new Set(keys.filter((_k, i) => r[`k${i}`] === true)),
      );
    return out;
  }

  /** The governed field definition behind a column (null when it is not governed or no longer exists). */
  private fieldFor(key: string, custom: CustomDef[]) {
    const g = governedOf(key);
    if (!g) return null;
    if (!g.startsWith("custom:")) return fieldOf(g)!;
    const def = custom.find((d) => `custom:${d.id}` === g);
    if (!def)
      throw new BadRequestException(
        "A company field this report uses was removed. Edit the report.",
      );
    return customField(def);
  }

  /** Answer 3315 (3): the company's age band limits (analytics.age_bands). */
  private async ageLimits(tx: Tx, c: CompanyContext) {
    return bandLimits(await settingFor(tx, c, "analytics.age_bands", { legalEntityId: ZERO }), AGE_BANDS_DEFAULT);
  }

  /** The values of the governed columns for the people in the result (read only after the parser and the gate). */
  private async governedValues(
    tx: Tx,
    org: string,
    keys: readonly string[],
    ids: string[],
    last: string,
    ages: readonly number[],
  ): Promise<Map<string, Record<string, string | null>>> {
    const out = new Map<string, Record<string, string | null>>(
      ids.map((id) => [id, {}]),
    );
    if (!ids.length || !keys.length) return out;
    if (
      keys.some(
        (k) => k === "gender" || k === "dateOfBirth" || k === "age_band",
      )
    ) {
      const rows = await tx.employeePersonalDetails.findMany({
        where: { organizationId: org, employeeId: { in: ids } },
        select: { employeeId: true, gender: true, dateOfBirth: true },
      });
      for (const r of rows) {
        const dob = r.dateOfBirth
          ? r.dateOfBirth.toISOString().slice(0, 10)
          : null;
        Object.assign(out.get(r.employeeId)!, {
          gender: r.gender
            ? r.gender.charAt(0).toUpperCase() +
              r.gender.slice(1).replace(/_/g, " ")
            : null,
          dateOfBirth: dob,
          age_band: ageBand(dob, last, ages),
        });
      }
    }
    const customIds = keys
      .filter((k) => k.startsWith("custom:"))
      .map((k) => k.slice(7));
    if (customIds.length) {
      const rows = await tx.customFieldValue.findMany({
        where: {
          organizationId: org,
          definitionId: { in: customIds },
          entityType: "employee",
          entityId: { in: ids },
        },
        select: {
          entityId: true,
          definitionId: true,
          valueText: true,
          valueNumber: true,
          valueDate: true,
        },
      });
      for (const r of rows)
        out.get(r.entityId)![`custom:${r.definitionId}`] =
          r.valueText?.trim() ||
          (r.valueNumber != null
            ? String(r.valueNumber)
            : r.valueDate
              ? r.valueDate.toISOString().slice(0, 10)
              : null);
    }
    return out;
  }

  /** Runs a plan with the viewer's own rights (an unsaved one needs the build key; a saved one is checked by `get`). */
  private async execute(
    tx: Tx,
    c: CompanyContext,
    v: Viewer,
    plan: ReportPlan,
    custom: CustomDef[],
    report: { id: string; version: number } | null,
    /** Rows kept: the screen's limit, or the export's (part 3). */
    rowLimit: number = LIMITS.detailRows,
    /** Part 4: the calculated metrics the plan may use (current, or a saved report's pinned versions). */
    calc: MetricDef[] = [],
    /** Part 6: on screen (15 s statements, queued when large), or in the worker / inline (60 s, never queued: RunMode). */
    mode: RunMode = "screen",
  ) {
    await this.metrics.capRuns(tx, c);
    await limitStatements(tx, mode === "screen" ? SCREEN_STATEMENT_MS : QUEUED_STATEMENT_MS);
    const s = sourceOf(plan.source, calc)!;
    if (!has(v, s.scopeKey))
      throw new ForbiddenException(
        `${s.label} reports need a key you do not hold.`,
      );
    // Security review MUST 1: rows open records, so they need a record key; the analytics key gives figures only.
    if (plan.kind === "detail" && !s.recordKeys.some((k) => has(v, k)))
      throw new ForbiddenException(
        `Rows of ${s.label.toLowerCase()} need a key that opens their records. You can see figures only.`,
      );
    const org = c.organizationId;
    const min = minGroupOf(
      await settingFor(tx, c, "analytics.min_group", { legalEntityId: ZERO }),
    );
    const own = c.userId
      ? ((
          await tx.employee.findFirst({
            where: { organizationId: org, userId: c.userId },
            select: { id: true },
          })
        )?.id ?? null)
      : null;
    const allDays = monthEnds(plan.period.from, plan.period.to);
    const last = allDays[allDays.length - 1]!;
    if (last > todayIst().slice(0, 7) + "-31")
      throw new BadRequestException("Choose months up to this month.");
    // (1) Scope first: the source's rows in the viewer's scope for its key, on each row's own day.
    const m0 = metricOf(s.measures[0]!) ?? calc.find((x) => x.key === s.measures[0])!;
    const objectKey = s.key.startsWith("object:") ? s.key.slice("object:".length) : null;
    // Part 6: the planner's estimate before the run (QUEUE_ROWS queued, REFUSE_ROWS refused); a custom object source is
    // sized from its records instead (objectRows).
    if (!objectKey) {
      const planner = plannerDb(tx);
      await this.metrics.sourceRows(tx, c, v, m0, allDays, own, null, planner);
      const size = runSize(planner.estimate(), mode);
      if (size === "refuse") throw new BadRequestException(refusedSize(planner.estimate()));
      if (size === "queue") throw new QueueRun(planner.estimate());
    }
    const { heads: allHeads, events } = objectKey
      ? await this.objectRows(tx, c, v, objectKey, allDays, plan, mode)
      : await this.metrics.sourceRows(tx, c, v, m0, allDays, own, null);
    const heads = allHeads;
    const rows: (HeadRow | EventRow)[] =
      s.rows === "heads" ? heads.filter((h) => h.day === last) : events;
    // (2) The field-use rule: a filter, group or sort on a governed field needs View on it for every person in scope.
    const usedAs = new Map<string, string>();
    for (const f of filterFields(plan.filters)) usedAs.set(f, "filter by");
    for (const g of plan.groupBy) usedAs.set(g, "group by");
    if (plan.sort && governedOf(plan.sort.field))
      usedAs.set(plan.sort.field, "sort by");
    const governedUsed = [...usedAs.keys()].filter((k) => governedOf(k));
    const governedCols = plan.columns.filter((k) => governedOf(k));
    const fields = new Map(
      [...governedUsed, ...governedCols].map((k) => [
        k,
        this.fieldFor(k, custom)!,
      ]),
    );
    const pairs = [
      ...new Map(
        [...heads, ...events].map((r) => [
          `${r.emp}|${r.day}`,
          { emp: r.emp, day: r.day },
        ]),
      ).values(),
    ];
    const ids = [...new Set(pairs.map((p) => p.emp))];
    const baseKeys = [
      ...new Set([...fields.values()].flatMap((f) => f.baseKeys)),
    ];
    const base = await this.baseIn(tx, c, v, own, baseKeys, pairs);
    const gates: Map<string, FieldGate> = fields.size
      ? await this.fieldAccess.gates(tx, c, v, ids)
      : new Map();
    const levelAt = (key: string, emp: string, day: string): Level => {
      const f = fields.get(key)!;
      const held = base.get(`${emp}|${day}`);
      const baseline: Level = f.baseKeys.some((k) => held?.has(k))
        ? "view"
        : "hidden";
      const gate = gates.get(emp);
      return gate ? gate(f.key, baseline) : baseline;
    };
    for (const key of governedUsed) {
      const label =
        columnsOf(s, custom).find((x) => x.key === key)?.label ?? key;
      if (fields.get(key)!.cls === "special")
        throw new BadRequestException(
          `You can't ${usedAs.get(key)} ${label}: Special data is never used in reports.`,
        );
      for (const p of pairs) {
        const l = levelAt(key, p.emp, p.day);
        if (l !== "view" && l !== "edit")
          throw new BadRequestException(
            `You can't ${usedAs.get(key)} ${label}: it is hidden or masked for some people in your scope.`,
          );
      }
    }
    // The governed values the filters, groups and columns read (only now, after the rule above).
    const values = await this.governedValues(
      tx,
      org,
      [...fields.keys()],
      ids,
      last,
      await this.ageLimits(tx, c),
    );
    for (const r of [...heads, ...events])
      for (const k of governedUsed) r.dims[k] = values.get(r.emp)?.[k] ?? null;
    // (3) The filters.
    const keep = <T extends { dims: Record<string, string | null> }>(
      list: T[],
    ) => list.filter((r) => passes(plan.filters, r.dims));
    const H = keep(heads);
    const E = keep(events);
    // Security review SHOULD 3: the filter conditions as hashes keyed per company (never values, not reversible).
    const conds = filterConds(plan.filters).map((x) =>
      this.crypto.hmac("analytics.report.filter", `${org}:${x}`).slice(0, 24),
    );
    const shape: RunShape = {
      source: s.key,
      from: plan.period.from,
      to: plan.period.to,
      groupBy: plan.groupBy,
      conds,
    };
    const names = new Map<string, Map<string, string>>();
    for (const d of new Set([...plan.groupBy, ...plan.columns]))
      if (PLACE.includes(d))
        names.set(d, await this.metrics.dimNames(tx, org, d));
    const nameOf = (dim: string, id: string | null) =>
      id === null
        ? "Not set"
        : (names.get(dim)?.get(id) ??
          (s.choices?.[dim]?.find((o) => o.value === id)?.label ?? (governedOf(dim) || dim.startsWith("objf:") || dim === "service" ? id : "Removed")));
    const scope = {
      companyWide: (v.scopes.get(s.scopeKey) ?? []).some(
        (x) => x.type === "tenant",
      ),
    };
    const done = async (
      n: number,
      suppressed: boolean,
      hidden = 0,
      near: string | null = null,
    ) =>
      audit(
        tx,
        c,
        "analytics.report.run",
        report ? "report" : "organization",
        report?.id ?? org,
        {
          report: report?.id ?? null,
          version: report?.version ?? null,
          source: s.key,
          kind: plan.kind,
          rows: n,
          suppressed,
          hidden,
          // Keys only, never values: what was shown, grouped and filtered, and the governed fields it read.
          columns: plan.columns,
          groupBy: plan.groupBy,
          filterFields: filterFields(plan.filters),
          governed: [...fields.keys()],
          // Only grouped runs are compared for differencing (rows are not figures).
          ...(plan.kind === "grouped" ? { shape, differencing: near } : {}),
        },
      );

    if (plan.kind === "grouped") {
      // (4)-(5) The figures, suppressed: the whole result, then each group (and each month for a line).
      const measures = plan.measures.map(
        (k) => metricOf(k) ?? calc.find((x) => x.key === k)!,
      );
      // Part 4: a calculated figure needs the key of every metric it is built from.
      const locked = measures.find((m) => !keysOf(m).every((k) => has(v, k)));
      if (locked)
        throw new ForbiddenException(`${locked.name} needs a key you do not hold.`);
      const size = allDays.length
        ? Math.round((H.length / allDays.length) * 10) / 10
        : 0;
      // Part 5 security review MUST: too few people behind the events hides the whole result as well.
      const tooFew = size < min || measures.some((m) => thinEvents(m, E, min));
      let groups: ReturnType<typeof groupCells> = [];
      try {
        if (!tooFew)
          groups = groupCells(measures, plan.groupBy, allDays, H, E, min);
      } catch (e) {
        throw e instanceof ReportError ? new BadRequestException(e.message) : e;
      }
      if (plan.sort) {
        const { field, dir } = plan.sort;
        const i = plan.groupBy.indexOf(field);
        const val = (g: (typeof groups)[number]) =>
          i >= 0
            ? nameOf(field, g.keys[i] ?? null)
            : g.hidden
              ? null
              : g.values[field];
        groups = [...groups].sort(
          (a, b) =>
            Number(a.hidden) - Number(b.hidden) ||
            (dir === "asc" ? 1 : -1) *
              String(val(a) ?? "").localeCompare(
                String(val(b) ?? ""),
                undefined,
                { numeric: true },
              ),
        );
      }
      const hidden = tooFew ? 1 : groups.filter((g) => g.hidden).length;
      const months =
        plan.chart === "line" && !tooFew
          ? monthCells(measures[0]!, allDays, H, E, min)
          : null;
      // Answer 3315 (2): the same period last year beside the total and each shown group, hidden by the same rules. A
      // plan on a governed field is not carried to last year (the gate was for this period's people).
      let lastYear: { hidden: true } | { hidden: false; size: number; values: Record<string, number | null> } | null = null;
      const lastYearOf = new Map<string, Record<string, number | null> | null>();
      const lySets: { people: string[]; span: string }[] = [];
      let compareNote: string | null = null;
      if (plan.compare === "last_year" && !tooFew && !objectKey && !governedUsed.length) {
        const back = (ym: string) => `${Number(ym.slice(0, 4)) - 1}${ym.slice(4)}`;
        const lyDays = monthEnds(back(plan.period.from), back(plan.period.to));
        const prev = await this.metrics.sourceRows(tx, c, v, m0, lyDays, own, null);
        const PH = keep(prev.heads);
        const PE = keep(prev.events);
        const lySize = lyDays.length ? Math.round((PH.length / lyDays.length) * 10) / 10 : 0;
        const lySpan = spanOf(back(plan.period.from), back(plan.period.to));
        if (lySize < min || measures.some((m) => thinEvents(m, PE, min))) lastYear = { hidden: true };
        else {
          lastYear = { hidden: false, size: lySize, values: Object.fromEntries(measures.map((m) => [m.key, m.value(lyDays, PH, PE)])) };
          lySets.push({ people: [...PH, ...PE].map((r) => r.emp), span: lySpan });
          if (plan.groupBy.length) {
            const keyOfLy = (dims: Record<string, string | null>) => JSON.stringify(plan.groupBy.map((g) => dims[g] ?? null));
            for (const g of groupCells(measures, plan.groupBy, lyDays, PH, PE, min)) {
              const k = JSON.stringify(g.keys);
              lastYearOf.set(k, g.hidden ? null : g.values);
              if (!g.hidden) lySets.push({ people: [...PH, ...PE].filter((r) => keyOfLy(r.dims) === k).map((r) => r.emp), span: lySpan });
            }
          }
        }
      }
      // Part 3 (differencing): the people behind every figure shown, compared with what this viewer saw before.
      if (!tooFew) {
        const keyOf = (dims: Record<string, string | null>) => JSON.stringify(plan.groupBy.map((g) => dims[g] ?? null));
        const shownKeys = new Set(groups.filter((g) => !g.hidden).map((g) => JSON.stringify(g.keys)));
        const byGroup = new Map<string, string[]>();
        for (const r of [...H, ...E]) {
          const k = keyOf(r.dims);
          if (shownKeys.has(k)) (byGroup.get(k) ?? byGroup.set(k, []).get(k)!).push(r.emp);
        }
        const span = spanOf(plan.period.from, plan.period.to);
        const kept = await this.shown.guardWithExtra(
          tx,
          c,
          // The comparison adds last year only; this period's figures are the same plan's (as in the explorer).
          { ...plan, compare: undefined },
          [
            { people: [...H, ...E].map((r) => r.emp), span },
            ...(plan.groupBy.length ? [...byGroup.values()].map((people) => ({ people, span })) : []),
            // Security review MUST 2: each month of a line chart is a figure too.
            ...(months ? monthSets(months, [...H, ...E]) : []),
          ],
          // Last year is an extra: if it would trip the guard (or is itself hidden) the report goes without it, with a note.
          lySets,
          min,
        );
        if (lastYear && (!kept || lastYear.hidden)) {
          lastYear = null;
          lastYearOf.clear();
          compareNote = LAST_YEAR_DROPPED;
        }
      }
      const near = await this.differencing(tx, c, shape);
      await done(H.length + E.length, tooFew, hidden, near);
      if (near)
        await audit(
          tx,
          c,
          "analytics.report.differencing",
          report ? "report" : "organization",
          report?.id ?? org,
          {
            report: report?.id ?? null,
            source: s.key,
            earlierRun: near,
            hidden,
          },
        );
      return {
        kind: "grouped" as const,
        source: { key: s.key, label: s.label },
        period: plan.period,
        minGroup: min,
        scope: { ...scope, people: tooFew ? null : size },
        measures: measures.map(({ value: _v, thinInputs: _t, ...m }) => m),
        groupBy: plan.groupBy.map((g) => ({
          key: g,
          label: columnsOf(s, custom).find((x) => x.key === g)?.label ?? g,
        })),
        total: tooFew
          ? { hidden: true as const }
          : {
              hidden: false as const,
              size,
              values: Object.fromEntries(
                measures.map((m) => [m.key, m.value(allDays, H, E)]),
              ),
            },
        // Security review SHOULD 4: a hidden group is left out (not even its name, which could say who left).
        groups: groups
          .filter((g) => !g.hidden)
          .map((g) => ({
            ...g,
            names: g.keys.map((id, i) => nameOf(plan.groupBy[i]!, id)),
            ...(lastYear ? { lastYear: lastYearOf.get(JSON.stringify(g.keys)) ?? null } : {}),
          })),
        lastYear,
        compareNote,
        // Answer 3316 (2): written findings for the first figure, from shown groups only.
        findings: tooFew
          ? []
          : findingsOf({
              unit: measures[0]!.unit,
              dimWord: plan.groupBy.map((g) => (columnsOf(s, custom).find((x) => x.key === g)?.label ?? g).toLowerCase()).join(" and ") || "group",
              total: { hidden: false, value: measures[0]!.value(allDays, H, E) },
              lastYear: lastYear && !lastYear.hidden ? { hidden: false, value: lastYear.values[measures[0]!.key] ?? null } : lastYear,
              groups: groups.filter((g) => !g.hidden).map((g) => ({ name: g.keys.map((id, i) => nameOf(plan.groupBy[i]!, id)).join(" · "), hidden: false as const, value: g.hidden ? null : (g.values[measures[0]!.key] ?? null) })),
            }),
        someHidden: hidden > 0,
        months,
      };
    }

    // Detail rows: the people the viewer may open, each through the ONE redaction step. No suppression (not a figure).
    const rec = await this.baseIn(
      tx,
      c,
      v,
      own,
      s.recordKeys,
      rows.map((r) => ({ emp: r.emp, day: r.day })),
    );
    const kept = rows.filter(
      (r) =>
        s.recordKeys.some((k) => rec.get(`${r.emp}|${r.day}`)?.has(k)) &&
        passes(plan.filters, r.dims),
    );
    // Security review SHOULD 4: an export over its limit is refused before any lookup or redaction runs.
    if (rowLimit > LIMITS.detailRows && kept.length > rowLimit)
      throw new BadRequestException(
        `This report has more than ${rowLimit.toLocaleString("en-IN")} rows. Narrow the filters and export again.`,
      );
    const people = await tx.employee.findMany({
      where: {
        organizationId: org,
        id: { in: [...new Set(kept.map((r) => r.emp))] },
      },
      select: {
        id: true,
        givenName: true,
        familyName: true,
        preferredName: true,
      },
    });
    const emps = await tx.employment.findMany({
      where: {
        organizationId: org,
        employeeId: { in: people.map((p) => p.id) },
      },
      select: { employeeId: true, employeeCode: true, joinedOn: true },
      orderBy: { joinedOn: "asc" },
    });
    const who = new Map(
      people.map((p) => [
        p.id,
        [p.preferredName ?? p.givenName, p.familyName]
          .filter(Boolean)
          .join(" "),
      ]),
    );
    const job = new Map(emps.map((e) => [e.employeeId, e]));
    const KIND: Record<string, string> = {
      employee: "Employee",
      company: "Company",
      absent: "Absent",
      late: "Late",
      leave: "Leave",
      // Part 5 sources.
      submitted: "Submitted",
      sent_back: "Sent back",
      approved: "Approved",
      partly_approved: "Partly approved",
      rejected: "Rejected",
      withdrawn: "Withdrawn",
      assigned: "Assigned",
      assigned_completed: "Assigned (since completed)",
      completed: "Completed",
      scored: "Yes",
      unscored: "No score",
      gross: "Gross",
      net: "Net",
      cost: "Employer cost",
    };
    let out = kept.map((r, i) => {
      const raw: Record<string, string | number | null> = {
        employee: who.get(r.emp) ?? "Removed",
        code: job.get(r.emp)?.employeeCode ?? null,
        joined_on: job.get(r.emp)?.joinedOn.toISOString().slice(0, 10) ?? null,
        day: r.day,
        kind:
          "kind" in r && r.kind
            ? (KIND[r.kind] ?? r.kind)
            : "kind" in r
              ? "Not recorded"
              : null,
        weight: "weight" in r ? r.weight : null,
        ...Object.fromEntries(
          PLACE.map((d) => [
            d,
            r.dims[d] === undefined ? null : nameOf(d, r.dims[d] ?? null),
          ]),
        ),
        ...values.get(r.emp),
      };
      return redactReportRow(
        plan.columns,
        `${r.emp}|${r.day}|${i}`,
        raw,
        (col) => levelAt(col, r.emp, r.day),
      );
    });
    if (plan.sort) {
      const { field, dir } = plan.sort;
      out = out.sort(
        (a, b) =>
          (dir === "asc" ? 1 : -1) *
          String(a.values[field] ?? "").localeCompare(
            String(b.values[field] ?? ""),
            undefined,
            { numeric: true },
          ),
      );
    }
    await done(out.length, false);
    return {
      kind: "detail" as const,
      source: { key: s.key, label: s.label },
      period: plan.period,
      minGroup: min,
      scope: { ...scope, people: new Set(kept.map((r) => r.emp)).size },
      columns: plan.columns.map((k) => ({
        key: k,
        label: columnsOf(s, custom).find((x) => x.key === k)?.label ?? k,
      })),
      total: out.length,
      truncated: out.length > rowLimit,
      rows: out.slice(0, rowLimit),
    };
  }

  /**
   * Security review SHOULD 2 (differencing): a grouped run one step from a grouped run by the same person in the last
   * 24 hours (same source and period, one group-by or one filter condition different) could be subtracted from it to
   * show a group under the minimum. It is flagged: the run's audit says so and a separate
   * analytics.report.differencing entry names both runs for the admins' review (Settings › Audit log).
   * shortcut: flagged, not refused, since drilling down one step is the everyday use; upgrade to refusing (or to
   * suppressing by the earlier run's group sizes) if the flags show abuse.
   */
  private async differencing(
    tx: Tx,
    c: CompanyContext,
    shape: RunShape,
  ): Promise<string | null> {
    const recent = await tx.auditLog.findMany({
      where: {
        organizationId: c.organizationId,
        actorUserId: c.userId ?? undefined,
        action: "analytics.report.run",
        createdAt: { gte: new Date(Date.now() - 86_400_000) },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, metadataJson: true },
    });
    for (const r of recent) {
      let m: { shape?: RunShape } = {};
      try {
        m = JSON.parse(String(r.metadataJson ?? "{}")) as typeof m;
      } catch {
        continue;
      }
      if (m.shape && oneStepApart(shape, m.shape)) return r.id;
    }
    return null;
  }

  /** Security review SHOULD 4: a refused run (400) is audited outside the rolled-back run and counts toward the cap. */
  private async refusedToo<T>(
    ctx: TenantContext,
    report: string | null,
    fn: () => Promise<T>,
  ): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      // Part 6: a run stopped by its statement timeout says the report is too large (and is audited as refused).
      const e = tooSlow(err) ? new BadRequestException(TOO_LARGE) : err;
      if (e instanceof BadRequestException)
        await inCompany(this.tenantPrisma, ctx, (tx, c) =>
          audit(
            tx,
            c,
            "analytics.report.refused",
            report ? "report" : "organization",
            report ?? c.organizationId,
            { report, reason: String(e.message).slice(0, 300) },
          ),
        );
      throw e;
    }
  }

  /** An unsaved plan, from the builder (the build key). */
  async run(ctx: TenantContext, user: ScopeUser, input: unknown, queued = false) {
    const v = await this.viewer(user);
    if (!has(v, BUILD_KEY))
      throw new ForbiddenException(
        "Building reports needs the report builder key.",
      );
    return this.queuedIfLarge(ctx, user, { kind: "plan", plan: input }, () =>
      this.refusedToo(ctx, null, () => withSnapshots(this.tenantPrisma, () =>
        inCompany(this.tenantPrisma, ctx, async (tx, c) => {
          const custom = await this.customDefs(tx, c.organizationId);
          const calc = (await this.lookup(tx, c.organizationId)).published;
          return this.execute(tx, c, v, this.parse(input, custom, calc), custom, null, LIMITS.detailRows, calc, queued ? "worker" : "screen");
        }, { timeout: queued ? QUEUED_TX_MS : SCREEN_TX_MS })),
      ),
    );
  }

  /**
   * Part 6: a run the planner says is large is queued; the person gets its id and asks for the result. The queueing is
   * audited outside the rolled-back run (and counts toward the hourly cap); a person has at most RUNS_PER_PERSON
   * waiting or running.
   */
  private async queuedIfLarge<T>(
    ctx: TenantContext,
    user: RunUser,
    job: { kind: "plan"; plan: unknown } | { kind: "saved"; id: string },
    fn: () => Promise<T>,
  ): Promise<T | { queued: true; runId: string }> {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof QueueRun)) throw e;
      const runId = randomUUID();
      // N1: one lease per waiting or running run (atomic in Redis, so two requests at once cannot both pass).
      const redis = (await this.runs.client) as unknown as Redis;
      const lease = personLeases(ctx.organizationId ?? "", user.userId ?? "");
      if (!(await takeLease(redis, lease, runId, RUNS_PER_PERSON, PERSON_LEASE_S)))
        throw new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `You already have ${RUNS_PER_PERSON} large reports running. Wait for one to finish.` }, HttpStatus.TOO_MANY_REQUESTS);
      const data: ReportRunJob = { ctx, user: { userId: user.userId, role: user.role, organizationId: user.organizationId, permissionProfileId: user.permissionProfileId, actingSuperAdmin: user.actingSuperAdmin, impersonatorUserId: user.impersonatorUserId, session: user.session ? { assuranceLevel: user.session.assuranceLevel ?? null } : null, sessionId: user.sessionId }, ...job };
      try {
        await inCompany(this.tenantPrisma, ctx, (tx, c) =>
          audit(tx, c, "analytics.report.queued", job.kind === "saved" ? "report" : "organization", job.kind === "saved" ? job.id : c.organizationId, { report: job.kind === "saved" ? job.id : null, run: runId, rows: e.rows }),
        );
        await this.runs.add("run", data, { jobId: runId, removeOnComplete: { age: KEEP_RUN_S }, removeOnFail: { age: KEEP_RUN_S } });
      } catch (err) {
        await dropLease(redis, lease, runId);
        throw err;
      }
      return { queued: true as const, runId };
    }
  }

  /**
   * Part 6: a queued run's state, for the person who asked, from the same session, only (anyone else: not found). A
   * result older than KEEP_RUN_S is gone (removed on this fetch if BullMQ has not removed it yet).
   */
  async queuedResult(ctx: TenantContext, user: RunUser, runId: string) {
    const job = await this.runs.getJob(runId);
    const d = job?.data as ReportRunJob | undefined;
    if (!job || !d || d.ctx.organizationId !== ctx.organizationId || !user.userId || d.user.userId !== user.userId || !d.user.sessionId || d.user.sessionId !== user.sessionId)
      throw new NotFoundException("No such report run.");
    if (job.finishedOn && Date.now() - job.finishedOn > KEEP_RUN_S * 1000) {
      await job.remove().catch(() => undefined);
      throw new NotFoundException("No such report run.");
    }
    const state = await job.getState();
    if (state === "completed") {
      const out = job.returnvalue as ReportRunOutcome;
      return out.kind === "ready" ? { state: "ready" as const, result: JSON.parse(this.crypto.decrypt(out.sealed)) as unknown } : { state: "refused" as const, message: out.message };
    }
    if (state === "failed") return { state: "refused" as const, message: "This report could not be run. Try again." };
    return { state: "running" as const };
  }

  /** May this person open the saved report: theirs, or shared with a role they hold, and they hold its source's key. */
  private async opened(
    tx: Tx,
    c: CompanyContext,
    v: Viewer,
    user: ScopeUser,
    id: string,
  ) {
    const d = await tx.reportDefinition.findFirst({
      where: { organizationId: c.organizationId, id, status: "active" },
    });
    if (!d) throw new NotFoundException("No such report.");
    const roles = await this.myRoles(tx, c, user);
    const mine = d.ownerUserId === c.userId;
    if (!mine && !d.sharedRoleIds.some((r) => roles.has(r)))
      throw new NotFoundException("No such report.");
    const ver = await tx.reportVersion.findFirst({
      where: {
        organizationId: c.organizationId,
        reportId: id,
        version: d.currentVersion,
      },
    });
    const plan = ver!.plan as unknown as ReportPlan;
    // Part 4: calculated figures at the versions the report pinned (a number never changes silently).
    const look = await this.lookup(tx, c.organizationId);
    if (!has(v, sourceOf(plan.source, look.published)?.scopeKey ?? ""))
      throw new NotFoundException("No such report.");
    const pins = ver!.metricVersions as Record<string, number>;
    const calc = look.pinned(pins);
    // A report with a figure this person cannot open at all is not theirs to open (design §4).
    if (!opens(v, plan, calc)) throw new NotFoundException("No such report.");
    return { d, ver: ver!, plan, mine, calc, look };
  }

  private view(
    d: Def,
    plan: ReportPlan,
    pins: Record<string, number>,
    mine: boolean,
    custom: CustomDef[],
    calc: MetricDef[],
    /** The current published calculated metrics, for "a newer definition exists". */
    current: MetricDef[],
  ) {
    return {
      id: d.id,
      name: d.name,
      mine,
      sharedRoleIds: mine ? d.sharedRoleIds : [],
      version: d.version,
      reportVersion: d.currentVersion,
      plan,
      sensitivity: sensitivityOf(plan, custom, calc),
      // A pinned figure whose definition has a newer version: shown, never changed silently.
      newerDefinition:
        Object.entries(pins).some(
          ([k, ver]) =>
            (metricOf(k)?.version ?? current.find((x) => x.key === k)?.version ?? ver) > ver,
        ) || calc.some((m) => (m as { newerInputs?: boolean }).newerInputs === true),
      updatedAt: d.updatedAt,
    };
  }

  /** Saved reports this person may open (built reports in the library). */
  async list(ctx: TenantContext, user: ScopeUser) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const roles = [...(await this.myRoles(tx, c, user))];
      const defs = await tx.reportDefinition.findMany({
        where: {
          organizationId: c.organizationId,
          status: "active",
          OR: [
            { ownerUserId: c.userId! },
            { sharedRoleIds: { hasSome: roles } },
          ],
        },
        orderBy: { name: "asc" },
      });
      const vers = await tx.reportVersion.findMany({
        where: {
          organizationId: c.organizationId,
          OR: defs.map((d) => ({ reportId: d.id, version: d.currentVersion })),
        },
      });
      const custom = await this.customDefs(tx, c.organizationId);
      const look = await this.lookup(tx, c.organizationId);
      return defs.flatMap((d) => {
        const ver = vers.find(
          (x) => x.reportId === d.id && x.version === d.currentVersion,
        );
        const plan = ver?.plan as unknown as ReportPlan | undefined;
        if (!plan || !has(v, sourceOf(plan.source, look.published)?.scopeKey ?? "")) return [];
        const calc = look.pinned(ver!.metricVersions as Record<string, number>);
        if (!opens(v, plan, calc)) return [];
        return [
          {
            id: d.id,
            name: d.name,
            source: sourceOf(plan.source, look.published)!.label,
            kind: plan.kind,
            chart: plan.chart,
            mine: d.ownerUserId === c.userId,
            shared: d.sharedRoleIds.length > 0,
            sensitivity: sensitivityOf(plan, custom, calc),
          },
        ];
      });
    });
  }

  async get(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, ver, plan, mine, calc, look } = await this.opened(tx, c, v, user, id);
      return this.view(
        d,
        plan,
        ver.metricVersions as Record<string, number>,
        mine,
        await this.customDefs(tx, c.organizationId),
        calc,
        look.published,
      );
    });
  }

  async runSaved(ctx: TenantContext, user: ScopeUser, id: string, queued = false) {
    const v = await this.viewer(user);
    return this.queuedIfLarge(ctx, user, { kind: "saved", id }, () =>
      this.refusedToo(ctx, id, () => withSnapshots(this.tenantPrisma, () =>
        inCompany(this.tenantPrisma, ctx, async (tx, c) => {
          const { d, plan, calc } = await this.opened(tx, c, v, user, id);
          const custom = await this.customDefs(tx, c.organizationId);
          // Re-checked at every run: a field removed or a limit changed since it was saved refuses with the reason.
          return this.execute(tx, c, v, this.parse(plan, custom, calc), custom, {
            id: d.id,
            version: d.currentVersion,
          }, LIMITS.detailRows, calc, queued ? "worker" : "screen");
        }, { timeout: queued ? QUEUED_TX_MS : SCREEN_TX_MS })),
      ),
    );
  }

  private pins(plan: ReportPlan, calc: MetricDef[]) {
    return Object.fromEntries(
      plan.measures.map((k) => [k, (metricOf(k) ?? calc.find((x) => x.key === k))!.version]),
    );
  }

  private async checkRoles(tx: Tx, org: string, roleIds: string[]) {
    if (roleIds.length > 50)
      throw new BadRequestException("Share with at most 50 roles.");
    const n = await tx.permissionProfile.count({
      where: { organizationId: org, id: { in: roleIds }, archivedAt: null },
    });
    if (n !== new Set(roleIds).size)
      throw new BadRequestException("Choose roles from the list.");
  }

  async create(
    ctx: TenantContext,
    user: ScopeUser,
    body: { name: string; plan: unknown; sharedRoleIds?: string[] },
  ) {
    const v = await this.viewer(user);
    if (!has(v, BUILD_KEY))
      throw new ForbiddenException(
        "Saving reports needs the report builder key.",
      );
    const share = body.sharedRoleIds ?? [];
    if (share.length && !has(v, SHARE_KEY))
      throw new ForbiddenException("Sharing reports needs the share key.");
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const custom = await this.customDefs(tx, c.organizationId);
      // Part 4: a new or changed version pins the current published calculated metrics.
      const current = (await this.lookup(tx, c.organizationId)).published;
      const plan = this.parse(body.plan, custom, current);
      if (!has(v, sourceOf(plan.source, current)?.scopeKey ?? "") || !opens(v, plan, current))
        throw new ForbiddenException("You can only save reports you can run.");
      if (
        (await tx.reportDefinition.count({
          where: { organizationId: c.organizationId, status: "active" },
        })) >= LIMITS.saved
      )
        throw new BadRequestException(
          `A company keeps at most ${LIMITS.saved} reports. Remove one first.`,
        );
      await this.checkRoles(tx, c.organizationId, share);
      const name = body.name.trim();
      if (
        await tx.reportDefinition.findFirst({
          where: {
            organizationId: c.organizationId,
            ownerUserId: c.userId!,
            status: "active",
            name: { equals: name, mode: "insensitive" },
          },
        })
      )
        throw new ConflictException(
          "You already have a report with this name.",
        );
      const d = await tx.reportDefinition.create({
        data: {
          organizationId: c.organizationId,
          name,
          ownerUserId: c.userId!,
          sharedRoleIds: share,
          currentVersion: 1,
        },
      });
      await tx.reportVersion.create({
        data: {
          organizationId: c.organizationId,
          reportId: d.id,
          version: 1,
          plan: plan as unknown as Prisma.InputJsonValue,
          metricVersions: this.pins(plan, current),
          savedBy: c.userId!,
        },
      });
      await audit(tx, c, "analytics.report.created", "report", d.id, {
        name,
        source: plan.source,
        kind: plan.kind,
        shared: share.length,
      });
      return this.view(d, plan, this.pins(plan, current), true, custom, current, current);
    });
  }

  /** A change is a new frozen version (the owner, with the build key); the row lock stops a lost update. */
  async update(
    ctx: TenantContext,
    user: ScopeUser,
    id: string,
    body: { name: string; plan: unknown; version: number },
  ) {
    const v = await this.viewer(user);
    if (!has(v, BUILD_KEY))
      throw new ForbiddenException(
        "Changing reports needs the report builder key.",
      );
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { d, mine } = await this.opened(tx, c, v, user, id);
      if (!mine)
        throw new ForbiddenException(
          "Only the person who made this report can change it. Save a copy instead.",
        );
      const custom = await this.customDefs(tx, c.organizationId);
      // Part 4: a new or changed version pins the current published calculated metrics.
      const current = (await this.lookup(tx, c.organizationId)).published;
      const plan = this.parse(body.plan, custom, current);
      if (!has(v, sourceOf(plan.source, current)?.scopeKey ?? "") || !opens(v, plan, current))
        throw new ForbiddenException("You can only save reports you can run.");
      const next = d.currentVersion + 1;
      const n = await tx.reportDefinition.updateMany({
        where: { organizationId: c.organizationId, id, version: body.version },
        data: {
          name: body.name.trim(),
          currentVersion: next,
          version: { increment: 1 },
          updatedAt: new Date(),
        },
      });
      if (!n.count)
        throw new ConflictException(
          "Someone changed this report. Reload it and try again.",
        );
      await tx.reportVersion.create({
        data: {
          organizationId: c.organizationId,
          reportId: id,
          version: next,
          plan: plan as unknown as Prisma.InputJsonValue,
          metricVersions: this.pins(plan, current),
          savedBy: c.userId!,
        },
      });
      await audit(tx, c, "analytics.report.changed", "report", id, {
        version: next,
        source: plan.source,
        kind: plan.kind,
      });
      const fresh = (await tx.reportDefinition.findFirst({
        where: { organizationId: c.organizationId, id },
      }))!;
      return this.view(fresh, plan, this.pins(plan, current), true, custom, current, current);
    });
  }

  /** Sharing shares the definition with roles, never a result (the owner, with the share key). */
  async share(
    ctx: TenantContext,
    user: ScopeUser,
    id: string,
    roleIds: string[],
  ) {
    const v = await this.viewer(user);
    if (!has(v, SHARE_KEY))
      throw new ForbiddenException("Sharing reports needs the share key.");
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { mine } = await this.opened(tx, c, v, user, id);
      if (!mine)
        throw new ForbiddenException(
          "Only the person who made this report can share it.",
        );
      await this.checkRoles(tx, c.organizationId, roleIds);
      const ids = [...new Set(roleIds)];
      await tx.reportDefinition.updateMany({
        where: { organizationId: c.organizationId, id },
        data: {
          sharedRoleIds: ids,
          version: { increment: 1 },
          updatedAt: new Date(),
        },
      });
      await audit(tx, c, "analytics.report.shared", "report", id, {
        roles: ids,
      });
      return { sharedRoleIds: ids };
    });
  }

  /** Removing a report retires it (its versions stay for the audit); the owner only. */
  async remove(ctx: TenantContext, user: ScopeUser, id: string) {
    const v = await this.viewer(user);
    return inCompany(this.tenantPrisma, ctx, async (tx, c) => {
      const { mine } = await this.opened(tx, c, v, user, id);
      if (!mine)
        throw new ForbiddenException(
          "Only the person who made this report can remove it.",
        );
      await tx.reportDefinition.updateMany({
        where: { organizationId: c.organizationId, id },
        data: {
          status: "retired",
          version: { increment: 1 },
          updatedAt: new Date(),
        },
      });
      await audit(tx, c, "analytics.report.removed", "report", id, {});
      return { removed: true };
    });
  }

  // ---------------------------------------------------------------- part 3: exports and scheduled copies (design §6)

  /**
   * The saved report as a table, built again on the server for this person (their scope, field access, suppression;
   * never the browser's copy). Refused while acting for someone (viewer()), above EXPORT_ROWS rows, and for a
   * Confidential report without every figure's own key. The export audit is written by the caller.
   */
  private async table(tx: Tx, c: CompanyContext, v: Viewer, user: ScopeUser, id: string) {
    const { d, plan, calc } = await this.opened(tx, c, v, user, id);
    const custom = await this.customDefs(tx, c.organizationId);
    const parsed = this.parse(plan, custom, calc);
    const sensitivity = sensitivityOf(parsed, custom, calc);
    const def = (k: string) => metricOf(k) ?? calc.find((x) => x.key === k);
    if (sensitivity === "Confidential" && !parsed.measures.every((k) => keysOf(def(k)!).every((key) => has(v, key))))
      throw new ForbiddenException("This report is Confidential: exporting it needs the key of each of its figures.");
    // Part 6: exports and scheduled copies are not queued (shortcut: a queued export is not built yet); they get the
    // background limits (60 s statements) and are refused above QUEUE_ROWS rows (inline: held in the request).
    const r = await this.execute(tx, c, v, parsed, custom, { id: d.id, version: d.currentVersion }, EXPORT_ROWS, calc, "inline");
    let columns: { key: string; label: string }[];
    let rows: Record<string, string | number | null>[];
    if (r.kind === "detail") {
      if (r.total > EXPORT_ROWS)
        throw new BadRequestException(`This report has more than ${EXPORT_ROWS.toLocaleString("en-IN")} rows. Narrow the filters and export again.`);
      columns = r.columns;
      rows = r.rows.map((x) => Object.fromEntries(r.columns.map((col) => [col.key, x.hidden.includes(col.key) ? "Not shown" : (x.values[col.key] ?? null)])));
    } else {
      if (r.total.hidden)
        throw new BadRequestException(`Fewer than ${r.minGroup} people are in this report, so it has no figures to export.`);
      columns = [
        ...r.groupBy.map((g, i) => ({ key: `g${i}`, label: g.label })),
        { key: "people", label: "People (average)" },
        ...r.measures.map((m) => ({ key: m.key, label: m.name })),
      ];
      rows = r.groups.map((g) => ({ ...Object.fromEntries(g.names.map((n, i) => [`g${i}`, n])), people: g.size, ...g.values }));
      rows.push({ ...(r.groupBy.length ? { g0: "Total" } : {}), people: r.total.size, ...r.total.values });
      if (r.someHidden) rows.push({ [columns[0]!.key]: `Groups under ${r.minGroup} people are not shown` });
    }
    return { d, plan: parsed, sensitivity, columns, rows };
  }

  /** Download a saved report as CSV or XLSX, with the export-log audit (report, version, rows, field keys, filter hash). */
  async exportSaved(ctx: TenantContext, user: ScopeUser, id: string, format: "csv" | "xlsx") {
    const v = await this.viewer(user);
    return this.refusedToo(ctx, id, () => withSnapshots(this.tenantPrisma, () =>
      inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const t = await this.table(tx, c, v, user, id);
        const conds = filterConds(t.plan.filters).sort();
        await audit(tx, c, "analytics.report.exported", "report", id, {
          report: id,
          name: t.d.name,
          version: t.d.currentVersion,
          format,
          rows: t.rows.length,
          sensitivity: t.sensitivity,
          fields: [...new Set([...t.plan.measures, ...t.plan.groupBy, ...t.plan.columns])],
          filterHash: conds.length ? this.crypto.hmac("analytics.report.filter", `${c.organizationId}:${JSON.stringify(conds)}`).slice(0, 24) : null,
        });
        const base = t.d.name.replace(/[^\w -]+/g, "").trim().slice(0, 60) || "report";
        return format === "csv"
          ? { name: `${base}.csv`, type: "text/csv; charset=utf-8", body: Buffer.from(toCsv(t), "utf8") }
          : { name: `${base}.xlsx`, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", body: await toXlsx({ kind: "Report", columns: t.columns, rows: t.rows } as unknown as Parameters<typeof toXlsx>[0]) };
      }, { timeout: QUEUED_TX_MS })),
    );
  }

  /**
   * For a schedule (ReportSchedulesService): what this person gets from the saved report today. "nothing" when they no
   * longer open it; "link" for a Confidential report (never attached, 2691); otherwise their own CSV, built with their
   * own rights at send time (`build` true) or only checked (`build` false, the preview).
   */
  async copyFor(org: string, user: ScopeUser, id: string, build: boolean): Promise<
    { gets: "nothing"; why: string } | { gets: "link"; name: string; why: string } | { gets: "attachment"; name: string; csv?: string; why: string }
  > {
    const ctx: TenantContext = { organizationId: org, isSuperAdmin: false, userId: user.userId, role: user.role, permissionProfileId: user.permissionProfileId };
    let v: Viewer;
    try {
      v = await this.viewer(user);
    } catch (e) {
      // Part 5: no source key at all is refused by the service now (it was the route's guard).
      if (e instanceof ForbiddenException && /^Missing any/.test(e.message))
        return { gets: "nothing", why: "Does not open this report (not shared with them, or no key for its source)" };
      return { gets: "nothing", why: "Cannot open reports now" };
    }
    try {
      return await withSnapshots(this.tenantPrisma, () => inCompany(this.tenantPrisma, ctx, async (tx, c) => {
        const { d, plan, calc } = await this.opened(tx, c, v, user, id);
        const custom = await this.customDefs(tx, c.organizationId);
        if (sensitivityOf(plan, custom, calc) === "Confidential") return { gets: "link" as const, name: d.name, why: "Confidential: a link to sign in, never attached" };
        if (!build) return { gets: "attachment" as const, name: d.name, why: "Their own copy, built with their access when it is sent" };
        const t = await this.table(tx, c, v, user, id);
        await audit(tx, c, "analytics.report.sent", "report", id, { report: id, version: d.currentVersion, rows: t.rows.length });
        return { gets: "attachment" as const, name: d.name, csv: toCsv(t), why: "Their own copy" };
      }, { timeout: QUEUED_TX_MS }));
    } catch (e) {
      if (tooSlow(e)) return { gets: "link", name: "", why: TOO_LARGE };
      if (e instanceof NotFoundException) return { gets: "nothing", why: "Does not open this report (not shared with them, or no key for its source)" };
      if (e instanceof BadRequestException || e instanceof ForbiddenException) return { gets: "link", name: "", why: String(e.message) };
      throw e;
    }
  }
}

/** Part 5: the custom object sources among a request's figures (each object once). */
const objectSourcesOf = (calc: readonly MetricDef[]): ReportSource[] => [
  ...new Map(
    (calc as readonly Partial<ObjectMetric>[]).flatMap((m) => (m.reportSource ? [[m.reportSource.key, m.reportSource] as const] : [])),
  ).values(),
];
