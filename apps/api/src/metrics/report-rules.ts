// Report builder part 2 (ANL-05; report-builder-design.md §3, §5): the pure rules of a built report. A report is a
// plan (JSON, versioned) checked by ONE parser, `parseReport`, before anything runs: the shape, the limits, the source,
// every measure and column the source's own, filters and groups only on the source's dimensions, Special data never.
// The service then applies the order that is the security: scope first, the field-use rule through the one gate, the
// filters, the figures, suppression (the whole result and every group under the company's minimum, with secondary
// suppression), and for detail rows the ONE redaction step, `redactReportRow`.
import { maskValue, type Level } from "../field-access/field-access-rules";
import { fieldOf } from "../field-access/field-access-rules";
import {
  DIM_WORDS,
  PLACE_DIMS,
  RECORD_DIMS,
  metricOf,
  type EventRow,
  type HeadRow,
  type MetricDef,
  type Source,
  thinEvents,
} from "./metric-rules";

export class ReportError extends Error {}

/** §3.2 limits (answer 3076: 50,000 rows a file is part 3's export). */
export const LIMITS = {
  measures: 10,
  columns: 25,
  groupBy: 3,
  conditions: 20,
  depth: 3,
  groups: 500,
  detailRows: 5000,
  months: 24,
  values: 50,
  saved: 500,
} as const;

export type SourceKey =
  | "people.employees"
  | "people.exits"
  | "leave.days"
  | "time.attendance"
  | "expense.claims"
  | "learning.enrolments"
  | "performance.reviews"
  | "pay.payslips"
  | "desk.tickets"
  | `object:${string}`;
export interface ReportSource {
  key: SourceKey;
  label: string;
  /** The metric layer's rows it reads (part 1): month-end heads or the period's events. */
  metricSource: Source;
  rows: "heads" | "events";
  /** The key whose scope cuts its rows (the metrics' key): figures only, suppressed. */
  scopeKey: string;
  /**
   * Security review MUST 1: detail rows open people's records, so they need a key that opens those records (any one),
   * in scope for each row's person and day, on top of the scope key. The analytics key alone gives figures only.
   */
  recordKeys: readonly string[];
  measures: readonly string[];
  /** Columns only this source has. */
  own: readonly { key: string; label: string }[];
  /** Part 5: its rows are Confidential (pay): a report on it is Confidential whatever it shows. */
  confidential?: true;
  /** Part 5: a custom object's own columns (its places and Public or Internal choice fields), instead of the people ones. */
  columns?: readonly ColumnInfo[];
  /** Part 5: the options of a custom object's choice fields, for filters. */
  choices?: Readonly<Record<string, readonly { value: string; label: string }[]>>;
}
/** Part 5: a custom object's figure carries its source (the company's objects are read per request, like calculated metrics). */
export type ObjectMetric = MetricDef & { reportSource: ReportSource };

export const REPORT_SOURCES: readonly ReportSource[] = [
  {
    key: "people.employees",
    label: "Employees",
    metricSource: "workforce",
    rows: "heads",
    scopeKey: "people.analytics.view",
    recordKeys: ["employee.profile.view"],
    measures: ["workforce.headcount"],
    own: [{ key: "joined_on", label: "Joined on" }],
  },
  {
    key: "people.exits",
    label: "Exits",
    metricSource: "workforce",
    rows: "events",
    scopeKey: "people.analytics.view",
    recordKeys: ["lifecycle.exit.view", "lifecycle.exit.manage"],
    measures: [
      "workforce.exits",
      "workforce.attrition_rate",
      "workforce.voluntary_attrition_rate",
      "workforce.headcount",
    ],
    own: [
      { key: "day", label: "Last working day" },
      { key: "kind", label: "Exit started by" },
    ],
  },
  {
    key: "leave.days",
    label: "Leave",
    metricSource: "leave",
    rows: "events",
    scopeKey: "leave.view",
    recordKeys: ["leave.view"],
    measures: ["leave.days_taken", "leave.days_per_head"],
    own: [
      { key: "day", label: "Leave day" },
      { key: "weight", label: "Days" },
    ],
  },
  {
    key: "time.attendance",
    label: "Attendance",
    metricSource: "attendance",
    rows: "events",
    scopeKey: "attendance.view",
    recordKeys: ["attendance.view"],
    measures: ["time.absent_days", "time.late_days"],
    own: [
      { key: "day", label: "Date" },
      { key: "kind", label: "Marked" },
    ],
  },
  // Part 5 (report-builder-design.md §8): more sources, each with its own key, the records key its rows need and the
  // same columns as the rest (who, where that day, governed fields) plus its own.
  {
    key: "expense.claims",
    label: "Expense claims",
    metricSource: "expense",
    rows: "events",
    scopeKey: "expense.report.view",
    recordKeys: ["expense.claim.view"],
    measures: ["expense.claims", "expense.approved_amount", "expense.claims_per_head"],
    own: [
      { key: "day", label: "Submitted on" },
      { key: "kind", label: "Status" },
      { key: "weight", label: "Approved amount (₹)" },
    ],
  },
  {
    key: "learning.enrolments",
    label: "Learning",
    metricSource: "learning",
    rows: "events",
    scopeKey: "learning.report.view",
    recordKeys: ["learning.manage"],
    measures: ["learning.enrolments", "learning.completions", "learning.completion_rate"],
    own: [
      { key: "day", label: "Date" },
      { key: "kind", label: "What happened" },
    ],
  },
  {
    key: "performance.reviews",
    label: "Performance reviews",
    metricSource: "performance",
    rows: "events",
    scopeKey: "perf.report.view",
    recordKeys: ["perf.review.view"],
    measures: ["perf.reviews_released", "perf.average_score"],
    own: [
      { key: "day", label: "Released on" },
      { key: "kind", label: "Scored" },
    ],
  },
  {
    key: "pay.payslips",
    label: "Payslips",
    metricSource: "pay",
    rows: "events",
    scopeKey: "payroll.reports.view",
    recordKeys: ["payroll.run.view"],
    measures: ["pay.gross", "pay.employer_cost", "pay.average_gross"],
    own: [
      { key: "day", label: "Pay period" },
      { key: "kind", label: "Figure" },
      { key: "weight", label: "Amount (₹)" },
    ],
    confidential: true,
  },
  // Desk tickets: figures only (no record key opens rows here; a ticket's visibility is the desk's own).
  {
    key: "desk.tickets",
    label: "Helpdesk tickets",
    metricSource: "desk",
    rows: "events",
    scopeKey: "desk.report.view",
    recordKeys: [],
    measures: ["desk.tickets_created", "desk.solved_rate", "desk.first_response_hours"],
    own: [],
  },
];
export const sourceOf = (key: string, calc: readonly MetricDef[] = []) =>
  REPORT_SOURCES.find((s) => s.key === key) ??
  (calc as readonly Partial<ObjectMetric>[]).find((m) => m.reportSource?.key === key)?.reportSource;
export const REPORT_SCOPE_KEYS = [
  ...new Set(REPORT_SOURCES.map((s) => s.scopeKey)),
];
export const REPORT_RECORD_KEYS = [
  ...new Set(REPORT_SOURCES.flatMap((s) => s.recordKeys)),
];

/** A company's employee field as the parser sees it (the definition, never a value). */
export interface CustomDef {
  id: string;
  label: string;
  fieldType: string;
  dataClass: string;
}

/** Columns every source has: who, where (the assignment that day), and the governed employee fields. */
const COMMON = [
  { key: "employee", label: "Employee" },
  { key: "code", label: "Employee code" },
  ...PLACE_DIMS.map((d) => ({ key: d, label: DIM_WORDS[d] })),
  { key: "gender", label: "Gender" },
  { key: "dateOfBirth", label: "Date of birth" },
  { key: "age_band", label: "Age band" },
  // Answer 3315 (3): length of service on the row's day (from the joining date; not a governed field).
  { key: "service", label: "Length of service" },
];
/** The governed field (item 106) a column, filter or group reads; null for the plain ones. */
export const governedOf = (key: string): string | null =>
  key === "gender"
    ? "gender"
    : key === "dateOfBirth" || key === "age_band"
      ? "dateOfBirth"
      : key.startsWith("custom:")
        ? key
        : null;

export interface ColumnInfo {
  key: string;
  label: string;
  governed: boolean;
  /** May be a filter or a group (a dimension): the places, gender, age band and a company choice field. */
  dim: boolean;
}

/** A source's columns with the company's own employee fields (never the Special ones). */
export function columnsOf(
  s: ReportSource,
  custom: readonly CustomDef[],
): ColumnInfo[] {
  if (s.columns) return [...s.columns];
  const dims = new Set<string>([...PLACE_DIMS, ...Object.keys(RECORD_DIMS), "service"]);
  return [
    ...COMMON.map((c) => ({
      ...c,
      governed: governedOf(c.key) !== null,
      dim: dims.has(c.key),
    })),
    ...s.own.map((c) => ({ ...c, governed: false, dim: false })),
    // Special company fields (3080) are never a column, a filter or a group.
    ...custom
      .filter((d) => d.dataClass !== "special")
      .map((d) => ({
        key: `custom:${d.id}`,
        label: d.label,
        governed: true,
        dim: d.fieldType === "select",
      })),
  ];
}

export type Op = "is" | "is_not" | "in" | "not_in";
export interface Cond {
  field: string;
  op: Op;
  value: string | string[];
}
export interface CondGroup {
  all?: CondNode[];
  any?: CondNode[];
}
export type CondNode = Cond | CondGroup;
export interface ReportPlan {
  v: 1;
  source: SourceKey;
  kind: "grouped" | "detail";
  measures: string[];
  columns: string[];
  filters: CondGroup | null;
  groupBy: string[];
  period: { from: string; to: string };
  sort: { field: string; dir: "asc" | "desc" } | null;
  chart: "table" | "bar" | "line" | "figure";
  /** Answer 3315 (2): grouped figures beside the same period last year (absent: no comparison). */
  compare?: "last_year";
}

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const OPS: readonly Op[] = ["is", "is_not", "in", "not_in"];
const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const only = (
  o: Record<string, unknown>,
  keys: readonly string[],
  what: string,
) => {
  const extra = Object.keys(o).filter((k) => !keys.includes(k));
  if (extra.length)
    throw new ReportError(`${what} has a part we don't know: ${extra[0]}.`);
};
const strings = (x: unknown, what: string): string[] => {
  if (
    !Array.isArray(x) ||
    x.some((s) => typeof s !== "string" || s.length > 60)
  )
    throw new ReportError(`${what} is a list of names.`);
  return x as string[];
};
const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7)) +
  1;

/** Special data (health, disability, Aadhaar ...) is never a column, a filter, a group or a sort, for anyone. */
const special = (key: string, custom: readonly CustomDef[] = []) =>
  fieldOf(key)?.cls === "special" ||
  custom.some((d) => `custom:${d.id}` === key && d.dataClass === "special");
const refuseSpecial = (key: string, custom: readonly CustomDef[]) => {
  if (special(key, custom))
    throw new ReportError("Special data is never used in reports.");
};

/**
 * The one parser: refuses anything it does not know, every limit with its number, and Special data. It knows the
 * definitions only; whether THIS viewer may use a governed field as a filter, group or sort is checked by the service
 * against field access for every person in the result.
 */
export function parseReport(
  input: unknown,
  custom: readonly CustomDef[],
  /** Part 4: the company's calculated metrics this plan may use (a figure of the source's own rows). */
  calc: readonly MetricDef[] = [],
): ReportPlan {
  if (!isObj(input)) throw new ReportError("A report plan is an object.");
  only(
    input,
    [
      "v",
      "source",
      "kind",
      "measures",
      "columns",
      "filters",
      "groupBy",
      "period",
      "sort",
      "chart",
      "compare",
    ],
    "The report",
  );
  if (input.v !== 1)
    throw new ReportError(
      "This report was made by a newer version. Reload the page.",
    );
  const s =
    typeof input.source === "string" ? sourceOf(input.source, calc) : undefined;
  if (!s) throw new ReportError("Choose what the report starts from.");
  const kind = input.kind;
  if (kind !== "grouped" && kind !== "detail")
    throw new ReportError("Choose figures or rows.");
  const cols = columnsOf(s, custom);
  const col = (key: string) => cols.find((c) => c.key === key);
  const measures =
    input.measures === undefined ? [] : strings(input.measures, "Measures");
  const columns =
    input.columns === undefined ? [] : strings(input.columns, "Columns");
  const groupBy =
    input.groupBy === undefined ? [] : strings(input.groupBy, "Group by");
  for (const k of [...columns, ...groupBy]) refuseSpecial(k, custom);
  if (kind === "grouped") {
    if (!measures.length) throw new ReportError("Choose at least one figure.");
    if (measures.length > LIMITS.measures)
      throw new ReportError(`Choose at most ${LIMITS.measures} figures.`);
    for (const m of measures)
      if (
        !(s.measures.includes(m) && metricOf(m)) &&
        !calc.some((x) => x.key === m && x.source === s.metricSource)
      )
        throw new ReportError(`${s.label} has no figure ${m}.`);
    if (columns.length)
      throw new ReportError(
        "A report of figures has no columns; choose rows instead.",
      );
    if (groupBy.length > LIMITS.groupBy)
      throw new ReportError(`Group by at most ${LIMITS.groupBy} things.`);
    for (const g of groupBy)
      if (!col(g)?.dim)
        throw new ReportError(`You can't group by ${col(g)?.label ?? g}.`);
    if (new Set(groupBy).size !== groupBy.length)
      throw new ReportError("Group by each thing once.");
  } else {
    if (!columns.length) throw new ReportError("Choose at least one column.");
    if (columns.length > LIMITS.columns)
      throw new ReportError(`Choose at most ${LIMITS.columns} columns.`);
    for (const c of columns)
      if (!col(c)) throw new ReportError(`${s.label} has no column ${c}.`);
    if (new Set(columns).size !== columns.length)
      throw new ReportError("Choose each column once.");
    if (measures.length || groupBy.length)
      throw new ReportError(
        "A report of rows has columns only; choose figures to group.",
      );
  }
  // Filters: conditions on dimensions, at most 20, nested at most 3 deep.
  let n = 0;
  const node = (x: unknown, depth: number): CondNode => {
    if (!isObj(x)) throw new ReportError("A filter is an object.");
    if ("all" in x || "any" in x) {
      only(x, ["all", "any"], "A filter group");
      if (depth > LIMITS.depth)
        throw new ReportError(`Filters nest at most ${LIMITS.depth} deep.`);
      const which = "all" in x ? "all" : "any";
      if ("all" in x && "any" in x)
        throw new ReportError("A filter group is all or any, not both.");
      const list = x[which];
      if (!Array.isArray(list) || !list.length)
        throw new ReportError("A filter group needs a condition.");
      return { [which]: list.map((y) => node(y, depth + 1)) };
    }
    only(x, ["field", "op", "value"], "A filter");
    if (++n > LIMITS.conditions)
      throw new ReportError(
        `Use at most ${LIMITS.conditions} filter conditions.`,
      );
    const field = String(x.field ?? "");
    refuseSpecial(field, custom);
    if (!col(field)?.dim)
      throw new ReportError(
        `You can't filter by ${col(field)?.label ?? field}.`,
      );
    const op = x.op as Op;
    if (!OPS.includes(op))
      throw new ReportError("Choose is, is not, is one of or is none of.");
    const many = op === "in" || op === "not_in";
    const value = many ? strings(x.value, "The values") : x.value;
    if (
      many
        ? !(value as string[]).length ||
          (value as string[]).length > LIMITS.values
        : typeof value !== "string" || !value || value.length > 60
    )
      throw new ReportError(
        many ? `Choose 1 to ${LIMITS.values} values.` : "Choose a value.",
      );
    return { field, op, value: value as string | string[] };
  };
  const filters =
    input.filters === undefined || input.filters === null
      ? null
      : (node(input.filters, 1) as CondGroup);
  if (filters && !("all" in filters || "any" in filters))
    throw new ReportError("Filters start with all or any.");
  // Period: months, at most 24.
  const p = input.period;
  if (!isObj(p)) throw new ReportError("Choose a period.");
  only(p, ["from", "to"], "The period");
  if (
    typeof p.from !== "string" ||
    typeof p.to !== "string" ||
    !MONTH.test(p.from) ||
    !MONTH.test(p.to)
  )
    throw new ReportError("The period is months, for example 2026-04.");
  if (p.from > p.to) throw new ReportError("The period starts after it ends.");
  if (monthsBetween(p.from, p.to) > LIMITS.months)
    throw new ReportError(`Choose at most ${LIMITS.months} months.`);
  // Sort: a figure or a group (figures), a column (rows).
  let sort: ReportPlan["sort"] = null;
  if (input.sort !== undefined && input.sort !== null) {
    if (!isObj(input.sort))
      throw new ReportError("Sort is a field and a direction.");
    only(input.sort, ["field", "dir"], "Sort");
    const field = String(input.sort.field ?? "");
    refuseSpecial(field, custom);
    const dir =
      input.sort.dir === "desc"
        ? "desc"
        : input.sort.dir === "asc"
          ? "asc"
          : null;
    if (!dir) throw new ReportError("Sort up or down.");
    const ok =
      kind === "grouped"
        ? measures.includes(field) || groupBy.includes(field)
        : columns.includes(field);
    if (!ok) throw new ReportError("Sort by something the report shows.");
    sort = { field, dir };
  }
  const chart = input.chart ?? "table";
  if (
    chart !== "table" &&
    chart !== "bar" &&
    chart !== "line" &&
    chart !== "figure"
  )
    throw new ReportError("Choose a table, bars, a line or one figure.");
  if (kind === "detail" && chart !== "table")
    throw new ReportError("Rows show as a table.");
  if (chart === "line" && groupBy.length)
    throw new ReportError(
      "A line shows one figure month by month; remove the groups.",
    );
  if (chart === "figure" && groupBy.length)
    throw new ReportError("One figure has no groups; remove them.");
  const compare = input.compare ?? "none";
  if (compare !== "none" && compare !== "last_year")
    throw new ReportError("Compare with the same period last year, or nothing.");
  if (compare === "last_year" && kind !== "grouped")
    throw new ReportError("Rows are not compared with last year; choose figures.");
  return {
    v: 1,
    source: s.key,
    kind,
    measures,
    columns,
    filters,
    groupBy,
    period: { from: p.from, to: p.to },
    sort,
    chart,
    ...(compare === "last_year" ? { compare } : {}),
  };
}

/** Every field a plan's filters read. */
export function filterFields(g: CondGroup | null): string[] {
  if (!g) return [];
  const out: string[] = [];
  const walk = (x: CondNode) =>
    "field" in x
      ? out.push(x.field)
      : [...(x.all ?? []), ...(x.any ?? [])].forEach(walk);
  walk(g);
  return [...new Set(out)];
}

/** Every condition of the filters, flattened (field, op and values), for the differencing check. */
export function filterConds(g: CondGroup | null): string[] {
  if (!g) return [];
  const out: string[] = [];
  const walk = (x: CondNode) =>
    "field" in x
      ? out.push(
          JSON.stringify([
            x.field,
            x.op,
            [...(Array.isArray(x.value) ? x.value : [x.value])].sort(),
          ]),
        )
      : [...(x.all ?? []), ...(x.any ?? [])].forEach(walk);
  walk(g);
  return out.sort();
}

/** What a grouped run is, for the differencing check (filter conditions as per-company keyed hashes, never values). */
export interface RunShape {
  source: string;
  from: string;
  to: string;
  groupBy: readonly string[];
  conds: readonly string[];
}
const oneApart = (a: readonly string[], b: readonly string[]) => {
  const x = [...a].sort();
  const y = [...b].sort();
  const extra = (p: string[], q: string[]) => {
    const left = [...q];
    return p.filter((v) => {
      const i = left.indexOf(v);
      if (i < 0) return true;
      left.splice(i, 1);
      return false;
    });
  };
  return extra(x, y).length + extra(y, x).length === 1;
};
/**
 * Security review SHOULD 2 (differencing): two grouped runs of the same source and period that differ by exactly one
 * group-by or one filter condition can be subtracted to reveal a hidden group. shortcut: a nested any/all filter is
 * compared as its flat list of conditions; upgrade to comparing the filter trees if reports start nesting them often.
 */
export function oneStepApart(a: RunShape, b: RunShape): boolean {
  if (a.source !== b.source || a.from !== b.from || a.to !== b.to) return false;
  const sameGroups =
    [...a.groupBy].sort().join() === [...b.groupBy].sort().join();
  const sameConds = [...a.conds].sort().join() === [...b.conds].sort().join();
  return (
    (sameConds && oneApart(a.groupBy, b.groupBy)) ||
    (sameGroups && oneApart(a.conds, b.conds))
  );
}

/** Does a row's dimensions pass the filters? */
export function passes(
  g: CondGroup | null,
  dims: Readonly<Record<string, string | null>>,
): boolean {
  if (!g) return true;
  const test = (x: CondNode): boolean => {
    if ("field" in x) {
      const v = dims[x.field] ?? "";
      const list = Array.isArray(x.value) ? x.value : [x.value];
      return x.op === "is" || x.op === "in"
        ? list.includes(v)
        : !list.includes(v);
    }
    return x.all ? x.all.every(test) : (x.any ?? []).some(test);
  };
  return test(g);
}

/** The Confidential badge: any Confidential figure or column (a Confidential company field). */
export function sensitivityOf(
  plan: ReportPlan,
  custom: readonly CustomDef[],
  calc: readonly MetricDef[] = [],
): "Internal" | "Confidential" {
  const def = (k: string) => metricOf(k) ?? calc.find((x) => x.key === k);
  const conf =
    sourceOf(plan.source, calc)?.confidential === true ||
    plan.measures.some((m) => def(m)?.sensitivity === "Confidential") ||
    plan.columns.some((c) =>
      custom.some(
        (d) => `custom:${d.id}` === c && d.dataClass === "confidential",
      ),
    );
  return conf ? "Confidential" : "Internal";
}

export type GroupOut =
  | { keys: (string | null)[]; hidden: true }
  | {
      keys: (string | null)[];
      hidden: false;
      size: number;
      values: Record<string, number | null>;
    };

/**
 * The figures by group, suppressed: a group whose people (average month-end heads) are under `min` shows no number,
 * and while exactly one group is hidden the smallest shown one is hidden too (secondary suppression), the same groups
 * for every figure so no figure gives a hidden group away. More than LIMITS.groups groups: refused.
 */
export function groupCells(
  measures: readonly MetricDef[],
  groupBy: readonly string[],
  days: readonly string[],
  heads: readonly HeadRow[],
  events: readonly EventRow[],
  min: number,
): GroupOut[] {
  const keyOf = (dims: Record<string, string | null>) =>
    JSON.stringify(groupBy.map((g) => dims[g] ?? null));
  const keys = [
    ...new Set([
      ...heads.map((h) => keyOf(h.dims)),
      ...events.map((e) => keyOf(e.dims)),
    ]),
  ];
  if (keys.length > LIMITS.groups)
    throw new ReportError(
      `This makes more than ${LIMITS.groups} groups. Narrow the filters or group by less.`,
    );
  const all = keys.map((k) => {
    const h = heads.filter((x) => keyOf(x.dims) === k);
    const e = events.filter((x) => keyOf(x.dims) === k);
    return {
      k,
      size: days.length ? Math.round((h.length / days.length) * 10) / 10 : 0,
      h,
      e,
    };
  });
  // Part 5 security review MUST: a group whose events have fewer than `min` people behind them is hidden too.
  const hide = new Set(
    all
      .filter((g) => g.size < min || measures.some((m) => thinEvents(m, g.e, min)))
      .map((g) => g.k),
  );
  while (hide.size === 1 && all.length > 1) {
    const next = all
      .filter((g) => !hide.has(g.k))
      .sort((a, b) => a.size - b.size || a.k.localeCompare(b.k))[0];
    if (!next) break;
    hide.add(next.k);
  }
  return all.map((g) => {
    const ids = JSON.parse(g.k) as (string | null)[];
    if (hide.has(g.k)) return { keys: ids, hidden: true as const };
    return {
      keys: ids,
      hidden: false as const,
      size: g.size,
      values: Object.fromEntries(
        measures.map((m) => [m.key, m.value(days, g.h, g.e)]),
      ),
    };
  });
}

export type Channel = "screen" | "export";
export interface ReportRow {
  id: string;
  values: Record<string, string | number | null>;
  /** Columns field access hides for this row ("Not shown"). */
  hidden: string[];
}

/**
 * The ONE redaction step for a detail row (the report twin of redactRecord): each governed column at the level the
 * gate gives for this row (`level(column)`, already the lower of the viewer's base keys that day and the company's
 * cap): hidden is dropped ("Not shown"), masked is masked here on the server, view is the value. An export never
 * carries more than the screen, and Special data never leaves (the parser refuses it before this).
 */
export function redactReportRow(
  columns: readonly string[],
  id: string,
  raw: Readonly<Record<string, string | number | null>>,
  level: (column: string) => Level,
  channel: Channel = "screen",
): ReportRow {
  const values: Record<string, string | number | null> = {};
  const hidden: string[] = [];
  for (const c of columns) {
    const g = governedOf(c);
    if (!g) {
      values[c] = raw[c] ?? null;
      continue;
    }
    const at = special(g) && channel === "export" ? "hidden" : level(c);
    if (at === "hidden") {
      values[c] = null;
      hidden.push(c);
    } else
      values[c] =
        at === "masked"
          ? maskValue(raw[c] == null ? null : String(raw[c]), true)
          : (raw[c] ?? null);
  }
  return { id, values, hidden };
}
