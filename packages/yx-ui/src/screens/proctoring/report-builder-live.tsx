// Report builder part 2, live (ANL-05; report-builder-design.md §3-§5): start from a source, pick figures (grouped by up
// to three things) or columns (rows), filters and a period, see it as a table, bars, a line or one figure, then save it
// to the library and share it with roles. Every figure and row comes from the API already cut to the person's scope,
// through field access and suppressed under the company's minimum; this screen shows what it is given and says why a
// number or a cell is missing ("Not shown", "Fewer than 5 people", or the API's refusal for a field it may not use).
import { useState } from "react";
import { Download, Plus, X } from "lucide-react";
import { Button, IconButton } from "../../components/button";
import { BarChart, LineChart } from "../../components/charts";
import { Badge } from "../../components/display";
import {
  ErrorState,
  InlineAlert,
  NoAccessState,
  Skeleton,
} from "../../components/feedback";
import { FormField } from "../../components/field";
import { Dialog } from "../../components/overlay";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../../components/menu";
import { useToastIfAny } from "../../components/notify";
import { MultiSelect, Select } from "../../components/select";
import { Segment } from "../../components/segment";
import { TextField } from "../../components/inputs";
import { PageHeader } from "../../components/shell";
import { DataTable } from "../../components/table";
import { formatDate } from "../../lib/format";
import { AnlFrame, ScopeChip } from "./proctoring-shared";
import { changeFromLastYear, type MetricInfo } from "./metric-explorer-live";

export interface ReportColumnInfo {
  key: string;
  label: string;
  governed: boolean;
  dim: boolean;
}
export interface ReportSourceInfo {
  key: string;
  label: string;
  measures: MetricInfo[];
  columns: ReportColumnInfo[];
  /** Rows open people's records: only with a record key for this source; figures need the analytics key only. */
  rows?: boolean;
}
export interface ReportCatalogue {
  minGroup: number;
  can: { build: boolean; share: boolean };
  roles: { id: string; name: string }[];
  values: Record<string, { value: string; label: string }[]>;
  sources: ReportSourceInfo[];
}
export interface ReportCond {
  field: string;
  op: "is" | "is_not" | "in" | "not_in";
  value: string | string[];
}
export interface ReportPlanView {
  v: 1;
  source: string;
  kind: "grouped" | "detail";
  measures: string[];
  columns: string[];
  filters: { all: ReportCond[] } | null;
  groupBy: string[];
  period: { from: string; to: string };
  sort: { field: string; dir: "asc" | "desc" } | null;
  chart: "table" | "bar" | "line" | "figure";
  /** Answer 3315 (2): figures beside the same period last year. */
  compare?: "last_year";
}
type Hidden = { keys: (string | null)[]; names: string[]; hidden: true };
type Shown = {
  keys: (string | null)[];
  names: string[];
  hidden: false;
  size: number;
  values: Record<string, number | null>;
  /** Answer 3315 (2): the group's figures a year before (null: not shown then). */
  lastYear?: Record<string, number | null> | null;
};
export type ReportResult =
  | {
      kind: "grouped";
      source: { key: string; label: string };
      period: { from: string; to: string };
      minGroup: number;
      scope: { companyWide: boolean; people: number | null };
      measures: MetricInfo[];
      groupBy: { key: string; label: string }[];
      total:
        | { hidden: true }
        | {
            hidden: false;
            size: number;
            values: Record<string, number | null>;
          };
      groups: (Hidden | Shown)[];
      /** Groups under the minimum were left out (not even their names are sent). */
      someHidden?: boolean;
      /** Answer 3315 (2): the same period last year (null: not carried, e.g. a plan on a governed field). */
      lastYear?: { hidden: true } | { hidden: false; size: number; values: Record<string, number | null> } | null;
      /** Answer 3316 (2): written findings for the first figure (never a hidden group). */
      findings?: string[];
      /** Set when last year was left out so the report could still be shown (it would have shown a small group). */
      compareNote?: string | null;
      months: { month: string; value: number | null; hidden: boolean }[] | null;
    }
  | {
      kind: "detail";
      source: { key: string; label: string };
      period: { from: string; to: string };
      minGroup: number;
      scope: { companyWide: boolean; people: number };
      columns: { key: string; label: string }[];
      total: number;
      truncated: boolean;
      rows: {
        id: string;
        values: Record<string, string | number | null>;
        hidden: string[];
      }[];
    };
export interface SavedReportInfo {
  id: string;
  name: string;
  mine: boolean;
  sharedRoleIds: string[];
  sensitivity: "Internal" | "Confidential";
  newerDefinition: boolean;
}
export interface LiveReportBuilder {
  state: "loading" | "error" | "no-access" | "ready";
  onRetry: () => void;
  catalogue: ReportCatalogue | null;
  plan: ReportPlanView;
  onPlan: (plan: ReportPlanView) => void;
  /** Month choices for the period (YYYY-MM, newest first). */
  months: { value: string; label: string }[];
  onRun: () => void;
  /** The last run; `refused` carries the API's reason (a field the person may not use, a limit). */
  result: {
    state: "idle" | "loading" | "ready" | "error" | "refused";
    data: ReportResult | null;
    message?: string;
    /** Part 6: a large run is running in the background (the planner queued it); shown while loading. */
    queued?: boolean;
  };
  /** The saved report open in the builder (null: a new one). */
  saved: SavedReportInfo | null;
  onSave: (name: string, sharedRoleIds: string[]) => Promise<unknown>;
  onShare: (roleIds: string[]) => Promise<unknown>;
  /** Part 3: download the saved report, built again on the server for this person (absent while acting for someone). */
  onExport?: (format: "csv" | "xlsx") => Promise<unknown>;
}

const OPS = [
  { value: "in", label: "is" },
  { value: "not_in", label: "is not" },
] as const;
const fmt = (m: MetricInfo | undefined, v: number | null | undefined) =>
  v == null ? "—" : m?.unit === "percent" ? `${v} %` : String(v);
const monthWord = (ym: string) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const NOT_SHOWN = "Not shown";
/** Dates read "3 Nov 2026" (house rule 8); a masked value stays masked. */
const cellText = (v: string | number | null | undefined) =>
  v == null
    ? "—"
    : typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
      ? formatDate(new Date(`${v}T12:00:00`))
      : String(v);

/** Starting a new plan on a source: its first figure, grouped by department, the last full year. */
export function startPlan(
  s: ReportSourceInfo,
  months: { value: string }[],
): ReportPlanView {
  const to = months[1]?.value ?? months[0]?.value ?? "2026-01";
  const from = months[Math.min(12, months.length - 1)]?.value ?? to;
  return {
    v: 1,
    source: s.key,
    kind: "grouped",
    measures: s.measures.slice(0, 1).map((m) => m.key),
    columns: [],
    filters: null,
    groupBy: ["department"],
    period: { from, to },
    sort: null,
    chart: "table",
  };
}

export function LiveReportBuilderScreen({ live }: { live: LiveReportBuilder }) {
  const toast = useToastIfAny()?.toast;
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{
    field: string | null;
    op: "in" | "not_in";
    value: string[];
  }>({ field: null, op: "in", value: [] });
  const [saving, setSaving] = useState<null | "save" | "share">(null);
  const [name, setName] = useState(live.saved?.name ?? "");
  const [roles, setRoles] = useState<string[]>(live.saved?.sharedRoleIds ?? []);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Confirm buttons are never disabled: pressed too early, they say what is missing (house rule 3).
  const [missing, setMissing] = useState<{
    field?: string;
    value?: string;
    name?: string;
  }>({});
  const cat = live.catalogue;
  const title = live.saved?.name ?? "New report";
  if (live.state !== "ready" || !cat)
    return (
      <AnlFrame page="Reports">
        <PageHeader
          title={title}
          description="Build a report from the metric layer"
        />
        {live.state === "loading" && <Skeleton height={320} />}
        {live.state === "error" && (
          <ErrorState
            title="We couldn't load the report builder."
            description="Check your connection and try again."
            onRetry={live.onRetry}
          />
        )}
        {live.state === "no-access" && (
          <NoAccessState what="reports" grantedBy="your System Admin" />
        )}
      </AnlFrame>
    );
  const p = live.plan;
  const s = cat.sources.find((x) => x.key === p.source) ?? cat.sources[0]!;
  const set = (patch: Partial<ReportPlanView>) =>
    live.onPlan({ ...p, ...patch });
  const label = (k: string) => s.columns.find((c) => c.key === k)?.label ?? k;
  const conds = p.filters?.all ?? [];
  const valueWord = (c: ReportCond) =>
    (Array.isArray(c.value) ? c.value : [c.value])
      .map((v) => cat.values[c.field]?.find((o) => o.value === v)?.label ?? v)
      .join(", ");
  const r = live.result;
  const d = r.state === "ready" ? r.data : null;
  const canSave = cat.can.build && (!live.saved || live.saved.mine);
  // Without the build key a shared report is run as saved: its choices are shown, not changed.
  const editable = cat.can.build;
  const submit = async () => {
    if (saving === "save" && !name.trim())
      return setMissing({ name: "Enter a name for the report." });
    setBusy(true);
    setSaveError(null);
    try {
      if (saving === "share") await live.onShare(roles);
      else await live.onSave(name.trim(), cat.can.share ? roles : []);
      setSaving(null);
    } catch (e) {
      setSaveError(
        e instanceof Error ? e.message : "That did not work. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const small = d
    ? d.kind === "grouped" && d.someHidden
      ? `Some groups had fewer than ${d.minGroup} people and are left out (with one left out, the next smallest is too), so no one person can be picked out.`
      : `Groups under ${d.minGroup} people show no figure; with one group hidden, the next smallest is hidden too.`
    : "";
  // Answer 3316 (2): the written findings go first in the note under the chart or table.
  const noted = d?.kind === "grouped" ? [d.compareNote, ...(d.findings ?? []), small].filter(Boolean).join(" ") : small;
  const scopeWord = d
    ? d.kind === "grouped" && d.total.hidden
      ? "Fewer than the minimum of people in your scope"
      : `${d.source.label} · ${d.scope.companyWide ? "Whole company" : "Your scope"} · ${d.scope.people} people${d.kind === "grouped" ? " on average" : ""}`
    : "";

  return (
    <AnlFrame page="Reports">
      <PageHeader
        title={title}
        description="Each person who runs it sees their own scope."
        actions={
          <>
            {live.saved && (
              <Badge
                tone={
                  live.saved.sensitivity === "Confidential"
                    ? "warning"
                    : "neutral"
                }
              >
                {live.saved.sensitivity}
              </Badge>
            )}
            {live.saved && live.onExport && (
              <Menu>
                <MenuTrigger asChild>
                  <Button icon={Download}>Download</Button>
                </MenuTrigger>
                <MenuContent align="end">
                  {(["csv", "xlsx"] as const).map((f) => (
                    <MenuItem
                      key={f}
                      onSelect={() =>
                        void live.onExport!(f).then(
                          () => toast?.({ tone: "success", title: `${f === "csv" ? "CSV" : "Excel file"} downloaded.` }),
                          (e: unknown) => toast?.({ tone: "error", title: e instanceof Error && e.message ? e.message : "That did not work. Try again." }),
                        )
                      }
                    >
                      {f === "csv" ? "CSV" : "Excel (XLSX)"}
                    </MenuItem>
                  ))}
                </MenuContent>
              </Menu>
            )}
            {live.saved?.mine && cat.can.share && (
              <Button
                onClick={() => (
                  setRoles(live.saved?.sharedRoleIds ?? []),
                  setSaveError(null),
                  setSaving("share")
                )}
              >
                Share
              </Button>
            )}
            {editable && (
              <Button
                icon={Plus}
                onClick={() => (
                  setDraft({ field: null, op: "in", value: [] }),
                  setMissing({}),
                  setAdding(true)
                )}
              >
                Add filter
              </Button>
            )}
            {canSave && (
              <Button
                onClick={() => (
                  setName(live.saved?.name ?? ""),
                  setSaveError(null),
                  setMissing({}),
                  setSaving("save")
                )}
              >
                {live.saved ? "Save changes" : "Save report"}
              </Button>
            )}
            <Button
              variant="primary"
              onClick={live.onRun}
              loading={r.state === "loading"}
            >
              Run
            </Button>
          </>
        }
      />
      {editable ? (
        <div className="yx-prc-grid4" data-dense>
          <FormField label="Start from">
            <Select
              value={s.key}
              onChange={(v) =>
                v &&
                v !== s.key &&
                live.onPlan(
                  startPlan(
                    cat.sources.find((x) => x.key === v)!,
                    live.months,
                  ),
                )
              }
              options={cat.sources.map((x) => ({
                value: x.key,
                label: x.label,
              }))}
            />
          </FormField>
          <FormField label="Show">
            <Segment
              label="Show"
              value={p.kind}
              onChange={(k) =>
                set(
                  k === "grouped"
                    ? {
                        kind: k,
                        columns: [],
                        measures: s.measures.slice(0, 1).map((m) => m.key),
                        groupBy: ["department"],
                        sort: null,
                      }
                    : {
                        kind: k,
                        measures: [],
                        groupBy: [],
                        columns: ["employee", "department", "location"],
                        chart: "table",
                        compare: undefined,
                        sort: null,
                      },
                )
              }
              options={[
                { value: "grouped", label: "Figures" },
                ...(s.rows === false
                  ? []
                  : [{ value: "detail" as const, label: "Rows" }]),
              ]}
            />
          </FormField>
          {p.kind === "grouped" ? (
            <>
              <FormField label="Figures">
                <MultiSelect
                  aria-label="Figures"
                  value={p.measures}
                  onChange={(v) => set({ measures: v, sort: null })}
                  options={s.measures.map((m) => ({
                    value: m.key,
                    label: m.name,
                  }))}
                  maxChips={1}
                />
              </FormField>
              <FormField label="Group by (up to 3)">
                <MultiSelect
                  aria-label="Group by"
                  value={p.groupBy}
                  onChange={(v) =>
                    set({
                      groupBy: v.slice(0, 3),
                      chart:
                        v.length && (p.chart === "line" || p.chart === "figure")
                          ? "table"
                          : p.chart,
                      sort: null,
                    })
                  }
                  options={s.columns
                    .filter((c) => c.dim)
                    .map((c) => ({ value: c.key, label: c.label }))}
                  maxChips={1}
                />
              </FormField>
            </>
          ) : (
            <div className="yx-prc-span2">
              <FormField label="Columns">
                <MultiSelect
                  aria-label="Columns"
                  value={p.columns}
                  onChange={(v) => set({ columns: v, sort: null })}
                  options={s.columns.map((c) => ({
                    value: c.key,
                    label: c.label,
                    description: c.governed
                      ? "Field access applies"
                      : undefined,
                  }))}
                  maxChips={2}
                />
              </FormField>
            </div>
          )}
          <FormField label="From">
            <Select
              value={p.period.from}
              onChange={(v) => v && set({ period: { ...p.period, from: v } })}
              options={live.months}
            />
          </FormField>
          <FormField label="To">
            <Select
              value={p.period.to}
              onChange={(v) => v && set({ period: { ...p.period, to: v } })}
              options={live.months}
            />
          </FormField>
          {p.kind === "grouped" && (
            <div className="yx-prc-span2 yx-prc-row">
              <FormField label="Show as">
                <Segment
                  label="Show as"
                  value={p.chart}
                  onChange={(chart) =>
                    set({
                      chart,
                      ...(chart === "line" || chart === "figure"
                        ? { groupBy: [] }
                        : {}),
                    })
                  }
                  options={[
                    { value: "table", label: "Table" },
                    { value: "bar", label: "Bars" },
                    { value: "line", label: "Line" },
                    { value: "figure", label: "Figure" },
                  ]}
                />
              </FormField>
              <FormField label="Compare with">
                <Segment
                  label="Compare with"
                  value={p.compare ?? "none"}
                  onChange={(c) => set({ compare: c === "last_year" ? "last_year" : undefined })}
                  options={[
                    { value: "none", label: "Nothing" },
                    { value: "last_year", label: "Last year" },
                  ]}
                />
              </FormField>
            </div>
          )}
        </div>
      ) : (
        <p className="yx-prc-small yx-prc-muted">
          {p.kind === "grouped"
            ? `${p.measures.map((k) => s.measures.find((m) => m.key === k)?.name ?? k).join(", ")}${p.groupBy.length ? ` by ${p.groupBy.map((g) => label(g).toLowerCase()).join(" and ")}` : ""}`
            : `Rows: ${p.columns.map(label).join(", ")}`}{" "}
          · {monthWord(p.period.from)} to {monthWord(p.period.to)} · shared with
          you: you see only your own scope.
        </p>
      )}
      {(conds.length > 0 || d) && (
        <div className="yx-prc-row">
          {conds.length > 0 && (
            <ul className="yx-prc-row yx-prc-chips" aria-label="Filters">
              {conds.map((c, i) => (
                <li key={`${c.field}-${i}`} className="yx-prc-row">
                  <Badge tone="neutral">
                    {label(c.field)}{" "}
                    {c.op === "not_in" || c.op === "is_not" ? "is not" : "is"}{" "}
                    {valueWord(c)}
                  </Badge>
                  {editable && (
                    <IconButton
                      icon={X}
                      size="sm"
                      label={`Remove filter ${label(c.field)}`}
                      onClick={() =>
                        set({
                          filters:
                            conds.length > 1
                              ? { all: conds.filter((_x, j) => j !== i) }
                              : null,
                        })
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {d && (
            <ScopeChip
              scope={scopeWord}
              period={`${monthWord(d.period.from)} to ${monthWord(d.period.to)}`}
              fresh="as of now"
            />
          )}
        </div>
      )}
      {live.saved?.newerDefinition && (
        <InlineAlert
          tone="info"
          title="A newer definition exists for a figure in this report. Save it again to use the new one."
        />
      )}
      {r.state === "idle" ? (
        <InlineAlert tone="info" title="Choose what to show, then Run." />
      ) : r.state === "refused" ? (
        <InlineAlert tone="warning" title="This report can't run as it is">
          {r.message}
        </InlineAlert>
      ) : r.state === "error" ? (
        <ErrorState
          title="We couldn't run this report."
          description="Try again."
          onRetry={live.onRun}
        />
      ) : r.state === "loading" && r.queued ? (
        <div className="yx-prc-stack">
          <InlineAlert tone="info" title="This report is large, so it runs in the background">
            It shows here when it is ready, usually within a few minutes. Keep this page open.
          </InlineAlert>
          <Skeleton height={200} />
        </div>
      ) : !d ? (
        <Skeleton height={260} />
      ) : (
        <div className="yx-prc-stack">
          {d.kind === "grouped" ? (
            <Grouped d={d} chart={p.chart} small={noted} />
          ) : (
            <Detail d={d} />
          )}
        </div>
      )}
      <Dialog
        open={adding}
        onOpenChange={setAdding}
        title="Add a filter"
        description="Filters on gender, age or a company field work only when you may see that field for everyone in your scope."
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!draft.field || !draft.value.length)
                  return setMissing(
                    !draft.field
                      ? { field: "Choose a field." }
                      : { value: "Choose at least one value." },
                  );
                set({
                  filters: {
                    all: [
                      ...conds,
                      { field: draft.field!, op: draft.op, value: draft.value },
                    ],
                  },
                });
                setAdding(false);
              }}
            >
              Add filter
            </Button>
          </>
        }
      >
        <div className="yx-prc-stack">
          <FormField label="Field" error={missing.field}>
            <Select
              value={draft.field}
              onChange={(v) => (
                setDraft({ ...draft, field: v, value: [] }),
                setMissing({})
              )}
              options={s.columns
                .filter((c) => c.dim)
                .map((c) => ({ value: c.key, label: c.label }))}
              placeholder="Choose"
            />
          </FormField>
          <Segment
            label="Match"
            value={draft.op}
            onChange={(op) => setDraft({ ...draft, op })}
            options={OPS.map((o) => ({ value: o.value, label: o.label }))}
          />
          <FormField label="Values" error={missing.value}>
            <MultiSelect
              aria-label="Values"
              value={draft.value}
              onChange={(v) => (
                setDraft({ ...draft, value: v }),
                setMissing({})
              )}
              options={draft.field ? (cat.values[draft.field] ?? []) : []}
              placeholder={draft.field ? "Choose" : "Choose a field first"}
              disabled={!draft.field}
            />
          </FormField>
        </div>
      </Dialog>
      <Dialog
        open={saving !== null}
        onOpenChange={(o) => !o && !busy && setSaving(null)}
        title={
          saving === "share"
            ? `Share ${live.saved?.name ?? "this report"}`
            : live.saved
              ? "Save changes"
              : "Save report"
        }
        description="Sharing shares the report, never its figures: each person who opens it sees only their own scope."
        notice={
          saveError ? (
            <InlineAlert tone="danger" title={saveError} />
          ) : undefined
        }
        preventClose={busy}
        footer={
          <>
            <Button onClick={() => setSaving(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void submit()}
              loading={busy}
            >
              {saving === "share" ? "Share" : "Save"}
            </Button>
          </>
        }
      >
        <div className="yx-prc-stack">
          {saving === "save" && (
            <FormField label="Name" required error={missing.name}>
              <TextField
                value={name}
                onChange={(v) => (setName(v), setMissing({}))}
                maxLength={100}
                aria-label="Name"
              />
            </FormField>
          )}
          {cat.can.share && (saving === "share" || !live.saved) && (
            <FormField
              label="Share with roles"
              helper="Leave empty to keep it to yourself."
            >
              <MultiSelect
                aria-label="Share with roles"
                value={roles}
                onChange={setRoles}
                options={cat.roles.map((x) => ({ value: x.id, label: x.name }))}
                searchable
              />
            </FormField>
          )}
        </div>
      </Dialog>
    </AnlFrame>
  );
}

function Grouped({
  d,
  chart,
  small,
}: {
  d: Extract<ReportResult, { kind: "grouped" }>;
  chart: ReportPlanView["chart"];
  small: string;
}) {
  if (d.total.hidden)
    return (
      <InlineAlert
        tone="info"
        title={`Fewer than ${d.minGroup} people in this result`}
      >
        No figures are shown, so no one person can be picked out. Widen the
        period or remove a filter.
      </InlineAlert>
    );
  const m0 = d.measures[0];
  const shown = d.groups.filter((g): g is Shown => !g.hidden);
  const groupWord = (g: { names: string[] }) => g.names.join(" · ") || "All";
  if (chart === "figure")
    return (
      <div className="yx-prc-grid4">
        {d.measures.map((m) => (
          <div key={m.key} className="yx-prc-stack" data-gap="sm">
            <span className="yx-prc-small yx-prc-muted">{m.name}</span>
            <strong className="yx-prc-big">
              {fmt(m, d.total.hidden ? null : d.total.values[m.key])}
            </strong>
            {d.lastYear && (
              <span className="yx-prc-small">
                {d.lastYear.hidden
                  ? `Same period last year: fewer than ${d.minGroup} people, so no figure.`
                  : `Same period last year: ${fmt(m, d.lastYear.values[m.key])}${changeFromLastYear(m, d.total.hidden ? null : d.total.values[m.key], d.lastYear.values[m.key]) ? ` · ${changeFromLastYear(m, d.total.hidden ? null : d.total.values[m.key], d.lastYear.values[m.key])}` : ""}`}
              </span>
            )}
          </div>
        ))}
      </div>
    );
  if (chart === "line" && d.months)
    return (
      <LineChart
        height={110}
        title={`${m0?.name} by month`}
        categories={d.months.map((x) => monthWord(x.month))}
        series={[
          { name: m0?.name ?? "", values: d.months.map((x) => x.value) },
        ]}
        footnote={
          d.months.some((x) => x.hidden)
            ? `Months with fewer than ${d.minGroup} people show no figure.`
            : undefined
        }
      />
    );
  if (chart === "bar")
    return (
      <BarChart
        height={110}
        title={`${m0?.name} by ${d.groupBy.map((g) => g.label.toLowerCase()).join(" and ")}`}
        categories={shown.map(groupWord)}
        series={d.measures.map((m) => ({
          name: m.name,
          values: shown.map((g) => g.values[m.key] ?? null),
        }))}
        groupSizes={shown.map((g) => g.size)}
        minGroupSize={d.minGroup}
        footnote={small}
      />
    );
  type G = (typeof d.groups)[number];
  return (
    <>
      <DataTable
        label="Report"
        columns={[
          ...d.groupBy.map((g, i) => ({
            key: `g${i}`,
            header: g.label,
            value: (r: G) => r.names[i] ?? "",
            width: 180,
          })),
          ...d.measures.map((m) => ({
            key: m.key,
            header: m.name,
            type: "number" as const,
            value: (r: G) => (r.hidden ? null : (r.values[m.key] ?? null)),
            render: (r: G) => (r.hidden ? NOT_SHOWN : fmt(m, r.values[m.key])),
            width: 160,
          })),
          // Answer 3315 (2): each figure's same period last year beside it.
          ...(d.lastYear
            ? d.measures.map((m) => ({
                key: `ly:${m.key}`,
                header: `${m.name}, last year`,
                type: "number" as const,
                value: (r: G) => (r.hidden ? null : (r.lastYear?.[m.key] ?? null)),
                render: (r: G) => (r.hidden ? "" : r.lastYear?.[m.key] == null ? NOT_SHOWN : fmt(m, r.lastYear[m.key])),
                width: 150,
              }))
            : []),
          {
            key: "size",
            header: "People (average)",
            type: "number" as const,
            value: (r: G) => (r.hidden ? null : r.size),
            render: (r: G) => (r.hidden ? "" : String(r.size)),
            width: 150,
          },
        ]}
        rows={
          d.groupBy.length
            ? d.groups
            : [
                {
                  keys: [],
                  names: [],
                  hidden: false,
                  size: d.total.size,
                  values: d.total.values,
                  lastYear: d.lastYear && !d.lastYear.hidden ? d.lastYear.values : null,
                },
              ]
        }
        getRowId={(r) => JSON.stringify(r.keys)}
        // A pager only when the groups do not fit, so the page needs no scroll bar at 1278 x 635.
        pageSize={d.groups.length > 3 ? 3 : undefined}
      />
      <p className="yx-prc-small">{small}</p>
    </>
  );
}

function Detail({ d }: { d: Extract<ReportResult, { kind: "detail" }> }) {
  type R = (typeof d.rows)[number];
  return (
    <>
      <DataTable
        label="Report rows"
        columns={d.columns.map((c) => ({
          key: c.key,
          header: c.label,
          value: (r: R) => r.values[c.key] ?? null,
          render: (r: R) =>
            r.hidden.includes(c.key) ? NOT_SHOWN : cellText(r.values[c.key]),
          width: 160,
        }))}
        rows={d.rows}
        getRowId={(r) => r.id}
        // The rows scroll inside the table (header frozen), so the page itself needs no scroll bar at 1278 x 635.
        virtual
        height={140}
      />
      <p className="yx-prc-small">
        {d.truncated
          ? `Showing the first ${d.rows.length} of ${d.total} rows. `
          : ""}
        A cell reads Not shown where field access hides it from you.
      </p>
    </>
  );
}
