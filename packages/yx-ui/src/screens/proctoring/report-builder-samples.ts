import type {
  LiveReportBuilder,
  ReportCatalogue,
  ReportResult,
} from "./report-builder-live";
import { METRIC_CATALOGUE } from "./metric-explorer-samples";

// Report builder part 2: sample data for the live Report builder (stories and tests).
const [HEADS, , ABSENT] = METRIC_CATALOGUE.metrics as [
  (typeof METRIC_CATALOGUE.metrics)[number],
  unknown,
  (typeof METRIC_CATALOGUE.metrics)[number],
];
const COLUMNS = [
  { key: "employee", label: "Employee", governed: false, dim: false },
  { key: "department", label: "Department", governed: false, dim: true },
  { key: "location", label: "Location", governed: false, dim: true },
  { key: "gender", label: "Gender", governed: true, dim: true },
  { key: "custom:band", label: "Band", governed: true, dim: true },
];
export const REPORT_CATALOGUE: ReportCatalogue = {
  minGroup: 5,
  can: { build: true, share: true },
  roles: [
    { id: "r-mgr", name: "Managers" },
    { id: "r-hr", name: "HR Executive" },
  ],
  values: {
    department: [
      { value: "d-ops", label: "Operations" },
      { value: "d-qa", label: "Quality" },
      { value: "d-sales", label: "Sales" },
    ],
    gender: [
      { value: "Female", label: "Female" },
      { value: "Male", label: "Male" },
    ],
  },
  sources: [
    {
      key: "people.employees",
      label: "Employees",
      measures: [HEADS],
      columns: [
        ...COLUMNS,
        { key: "joined_on", label: "Joined on", governed: false, dim: false },
      ],
    },
    {
      key: "time.attendance",
      label: "Attendance",
      measures: [ABSENT],
      columns: [
        ...COLUMNS,
        { key: "day", label: "Date", governed: false, dim: false },
      ],
    },
  ],
};

export const GROUPED_RESULT: Extract<ReportResult, { kind: "grouped" }> = {
  kind: "grouped",
  source: { key: "people.employees", label: "Employees" },
  period: { from: "2026-01", to: "2026-03" },
  minGroup: 5,
  scope: { companyWide: true, people: 241.5 },
  measures: [HEADS],
  groupBy: [{ key: "department", label: "Department" }],
  total: {
    hidden: false,
    size: 241.5,
    values: { "workforce.headcount": 241.5 },
  },
  groups: [
    {
      keys: ["d-ops"],
      names: ["Operations"],
      hidden: false,
      size: 160.3,
      values: { "workforce.headcount": 160.3 },
    },
    {
      keys: ["d-sales"],
      names: ["Sales"],
      hidden: false,
      size: 78.2,
      values: { "workforce.headcount": 78.2 },
    },
  ],
  // The API leaves hidden groups out (no names) and says that some were (security review SHOULD 4).
  someHidden: true,
  months: null,
};

export const DETAIL_RESULT: ReportResult = {
  kind: "detail",
  source: { key: "people.employees", label: "Employees" },
  period: { from: "2026-01", to: "2026-03" },
  minGroup: 5,
  scope: { companyWide: false, people: 3 },
  columns: [
    { key: "employee", label: "Employee" },
    { key: "department", label: "Department" },
    { key: "gender", label: "Gender" },
    { key: "custom:band", label: "Band" },
  ],
  total: 3,
  truncated: false,
  rows: [
    {
      id: "1",
      values: {
        employee: "Rohan Das",
        department: "Operations",
        gender: "Male",
        "custom:band": null,
      },
      hidden: ["custom:band"],
    },
    {
      id: "2",
      values: {
        employee: "Swathi Menon",
        department: "Sales",
        gender: "••••",
        "custom:band": null,
      },
      hidden: ["custom:band"],
    },
    {
      id: "3",
      values: {
        employee: "Ajay Kulkarni",
        department: "Operations",
        gender: "Male",
        "custom:band": null,
      },
      hidden: ["custom:band"],
    },
  ],
};

export function reportBuilderLive(
  over: Partial<LiveReportBuilder> = {},
): LiveReportBuilder {
  return {
    state: "ready",
    onRetry: () => {},
    catalogue: REPORT_CATALOGUE,
    plan: {
      v: 1,
      source: "people.employees",
      kind: "grouped",
      measures: ["workforce.headcount"],
      columns: [],
      filters: {
        all: [{ field: "department", op: "not_in", value: ["d-qa"] }],
      },
      groupBy: ["department"],
      period: { from: "2026-01", to: "2026-03" },
      sort: null,
      chart: "table",
    },
    onPlan: () => {},
    months: [
      { value: "2026-03", label: "Mar 2026" },
      { value: "2026-02", label: "Feb 2026" },
      { value: "2026-01", label: "Jan 2026" },
    ],
    onRun: () => {},
    result: { state: "ready", data: GROUPED_RESULT },
    saved: null,
    onSave: () => Promise.resolve(),
    onShare: () => Promise.resolve(),
    ...over,
  };
}
