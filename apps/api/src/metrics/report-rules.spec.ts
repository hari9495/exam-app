import {
  filterConds,
  oneStepApart,
  LIMITS,
  ReportError,
  filterFields,
  groupCells,
  parseReport,
  passes,
  redactReportRow,
  sensitivityOf,
} from "./report-rules";
import { metricOf, type HeadRow } from "./metric-rules";
import { calcMetric } from "./calc-metrics";

// Report builder part 2: the one parser at every limit and one over, the filters, the group suppression (with secondary
// suppression, the same groups for every figure) and the ONE redaction step for detail rows.
const base = {
  v: 1,
  source: "people.employees",
  kind: "grouped",
  measures: ["workforce.headcount"],
  groupBy: ["department"],
  period: { from: "2026-01", to: "2026-03" },
  chart: "table",
};
const custom = [
  {
    id: "00000000-0000-0000-0000-00000000000a",
    label: "Shift",
    fieldType: "select",
    dataClass: "personal",
  },
  {
    id: "00000000-0000-0000-0000-00000000000b",
    label: "Band",
    fieldType: "select",
    dataClass: "confidential",
  },
  {
    id: "00000000-0000-0000-0000-00000000000c",
    label: "Notes",
    fieldType: "text",
    dataClass: "internal",
  },
  {
    id: "00000000-0000-0000-0000-00000000000d",
    label: "Disability",
    fieldType: "select",
    dataClass: "special",
  },
];
const ok = (p: object) => parseReport({ ...base, ...p }, custom);
const no = (p: object, msg: RegExp) =>
  expect(() => parseReport({ ...base, ...p }, custom)).toThrow(msg);
const cond = { field: "department", op: "is", value: "x" };

describe("parseReport", () => {
  it("answer 3315 (2): grouped figures may be compared with the same period last year; rows may not", () => {
    expect(ok({ compare: "last_year" }).compare).toBe("last_year");
    expect("compare" in ok({})).toBe(false);
    expect("compare" in ok({ compare: "none" })).toBe(false);
    no({ compare: "last_month" }, /same period last year, or nothing/);
    no({ kind: "detail", measures: [], groupBy: [], columns: ["employee"], compare: "last_year" }, /Rows are not compared/);
  });

  it("answer 3315 (3): length of service is a column and a group", () => {
    expect(ok({ groupBy: ["service"] }).groupBy).toEqual(["service"]);
  });

  it("accepts a plan at every limit", () => {
    expect(ok({}).groupBy).toEqual(["department"]);
    expect(
      ok({ groupBy: ["department", "location", "gender"] }).groupBy,
    ).toHaveLength(3);
    expect(ok({ period: { from: "2024-04", to: "2026-03" } }).period.from).toBe(
      "2024-04",
    );
    expect(
      ok({
        filters: { all: Array.from({ length: LIMITS.conditions }, () => cond) },
      }).filters?.all,
    ).toHaveLength(20);
    expect(
      ok({ filters: { all: [{ any: [{ all: [cond] }] }] } }).filters,
    ).toBeTruthy();
    expect(
      ok({
        source: "people.exits",
        measures: [
          "workforce.exits",
          "workforce.attrition_rate",
          "workforce.voluntary_attrition_rate",
          "workforce.headcount",
        ],
      }).measures,
    ).toHaveLength(4);
    const cols = [
      "employee",
      "code",
      "entity",
      "department",
      "location",
      "grade",
      "employment_type",
      "gender",
      "dateOfBirth",
      "age_band",
      "joined_on",
      ...custom
        .filter((d) => d.dataClass !== "special")
        .map((d) => `custom:${d.id}`),
    ];
    expect(
      ok({ kind: "detail", measures: [], groupBy: [], columns: cols }).columns,
    ).toHaveLength(cols.length);
    expect(
      ok({
        groupBy: [`custom:${custom[0]!.id}`],
        sort: { field: "workforce.headcount", dir: "desc" },
      }).sort,
    ).toEqual({ field: "workforce.headcount", dir: "desc" });
  });

  it("refuses one over every limit, unknown parts, Special data and mismatches", () => {
    no({ groupBy: ["department", "location", "gender", "grade"] }, /at most 3/);
    no({ period: { from: "2024-03", to: "2026-03" } }, /at most 24 months/);
    no({ period: { from: "2026-04", to: "2026-03" } }, /starts after it ends/);
    no(
      {
        filters: {
          all: Array.from({ length: LIMITS.conditions + 1 }, () => cond),
        },
      },
      /at most 20/,
    );
    no(
      { filters: { all: [{ any: [{ all: [{ any: [cond] }] }] }] } },
      /nest at most 3 deep/,
    );
    no(
      { filters: { all: [cond], any: [cond] } },
      /part we don't know|not both/,
    );
    no({ extra: 1 }, /part we don't know: extra/);
    no({ v: 2 }, /newer version/);
    no({ source: "pay.lines" }, /starts from/);
    no({ measures: ["time.absent_days"] }, /no figure/);
    no({ measures: [] }, /at least one figure/);
    no({ groupBy: ["aadhaar"] }, /Special data/);
    no(
      { filters: { all: [{ field: "aadhaar", op: "is", value: "x" }] } },
      /Special data/,
    );
    no({ sort: { field: "aadhaar", dir: "asc" } }, /Special data/);
    // A Special company field (3080) is refused like Aadhaar as a group, filter, column and sort.
    const sp = `custom:${custom[3]!.id}`;
    no({ groupBy: [sp] }, /Special data/);
    no(
      { filters: { all: [{ field: sp, op: "is", value: "x" }] } },
      /Special data/,
    );
    no(
      { kind: "detail", measures: [], groupBy: [], columns: ["employee", sp] },
      /Special data/,
    );
    no({ sort: { field: sp, dir: "asc" } }, /Special data/);
    no({ groupBy: ["dateOfBirth"] }, /can't group by Date of birth/);
    no({ groupBy: [`custom:${custom[2]!.id}`] }, /can't group by Notes/);
    no(
      { filters: { all: [{ field: "salary", op: "is", value: "x" }] } },
      /can't filter by salary/,
    );
    no({ filters: { all: [{ ...cond, op: "gt" }] } }, /is not, is one of/);
    no(
      { filters: { all: [{ ...cond, op: "in", value: [] }] } },
      /1 to 50 values/,
    );
    no(
      { sort: { field: "location", dir: "asc" } },
      /something the report shows/,
    );
    no({ chart: "line" }, /remove the groups/);
    no({ chart: "pie" }, /table, bars/);
    no(
      {
        kind: "detail",
        measures: [],
        groupBy: [],
        columns: ["employee"],
        chart: "bar",
      },
      /Rows show as a table/,
    );
    no(
      {
        kind: "detail",
        measures: [],
        groupBy: [],
        columns: ["employee", "employee"],
      },
      /each column once/,
    );
    no(
      {
        kind: "detail",
        measures: [],
        groupBy: [],
        columns: Array.from({ length: LIMITS.columns + 1 }, () => "employee"),
      },
      /at most 25 columns/,
    );
  });

  it("filters: all, any, is one of, is none of; the fields they read", () => {
    const f = ok({
      filters: {
        all: [
          { field: "department", op: "in", value: ["a", "b"] },
          {
            any: [
              { field: "gender", op: "is", value: "Female" },
              { field: "location", op: "not_in", value: ["l"] },
            ],
          },
        ],
      },
    }).filters;
    expect(filterFields(f)).toEqual(["department", "gender", "location"]);
    expect(passes(f, { department: "a", gender: "Male", location: "m" })).toBe(
      true,
    );
    expect(passes(f, { department: "a", gender: "Male", location: "l" })).toBe(
      false,
    );
    expect(
      passes(f, { department: "c", gender: "Female", location: "m" }),
    ).toBe(false);
    expect(passes(null, {})).toBe(true);
  });

  it("a Confidential column makes the report Confidential", () => {
    expect(sensitivityOf(ok({}), custom)).toBe("Internal");
    expect(
      sensitivityOf(
        ok({
          kind: "detail",
          measures: [],
          groupBy: [],
          columns: [`custom:${custom[1]!.id}`],
        }),
        custom,
      ),
    ).toBe("Confidential");
  });
});

describe("calculated metrics in a report (part 4)", () => {
  const leavePer10 = calcMetric({
    key: "custom.leave_per_ten",
    name: "Leave per 10 people",
    description: "",
    formula: "leave.days_taken × 10 ÷ workforce.headcount",
    unit: "number",
    version: 2,
    sensitivity: "Confidential",
    owner: "A",
  });
  const leave = { source: "leave.days", measures: ["custom.leave_per_ten"] };

  it("a calculated figure is a measure of the source its rows come from, and keeps its sensitivity", () => {
    const plan = parseReport({ ...base, ...leave }, custom, [leavePer10]);
    expect(plan.measures).toEqual(["custom.leave_per_ten"]);
    expect(sensitivityOf(plan, custom, [leavePer10])).toBe("Confidential");
  });

  it("negative: unknown to the company, or on another source's rows, it is refused", () => {
    expect(() => parseReport({ ...base, ...leave }, custom)).toThrow(/has no figure/);
    expect(() =>
      parseReport({ ...base, measures: ["custom.leave_per_ten"] }, custom, [leavePer10]),
    ).toThrow(/has no figure/);
  });
});

describe("groupCells", () => {
  const heads = (dept: string, n: number): HeadRow[] =>
    Array.from({ length: n }, (_x, i) => ({
      emp: `${dept}${i}`,
      day: "2026-01-31",
      dims: { department: dept, gender: i % 2 ? "Male" : "Female" },
    }));
  const m = [metricOf("workforce.headcount")!];
  it("hides groups under the minimum and, with exactly one hidden, the smallest shown one too; the same groups for every figure", () => {
    const g = groupCells(
      m,
      ["department"],
      ["2026-01-31"],
      [...heads("ops", 12), ...heads("qa", 3), ...heads("sales", 6)],
      [],
      5,
    );
    expect(
      g
        .filter((x) => x.hidden)
        .map((x) => x.keys[0])
        .sort(),
    ).toEqual(["qa", "sales"]);
    expect(g.find((x) => x.keys[0] === "ops")).toMatchObject({
      hidden: false,
      size: 12,
      values: { "workforce.headcount": 12 },
    });
    // Two groups hidden: no secondary suppression needed.
    const two = groupCells(
      m,
      ["department", "gender"],
      ["2026-01-31"],
      [...heads("ops", 12), ...heads("qa", 3)],
      [],
      5,
    );
    expect(two.filter((x) => !x.hidden).map((x) => x.keys.join())).toEqual([
      "ops,Female",
      "ops,Male",
    ]);
  });
  it("refuses more than 500 groups", () => {
    const many: HeadRow[] = Array.from({ length: 501 }, (_x, i) => ({
      emp: `e${i}`,
      day: "2026-01-31",
      dims: { department: `d${i}` },
    }));
    expect(() =>
      groupCells(m, ["department"], ["2026-01-31"], many, [], 5),
    ).toThrow(ReportError);
  });
});

describe("redactReportRow", () => {
  const raw = {
    employee: "Asha",
    gender: "Female",
    dateOfBirth: "1990-04-01",
    "custom:b": "A",
  };
  it("view shows, masked masks on the server, hidden is dropped; plain columns never touch the gate", () => {
    const levels: Record<string, "view" | "masked" | "hidden"> = {
      gender: "view",
      dateOfBirth: "masked",
      "custom:b": "hidden",
    };
    const r = redactReportRow(
      ["employee", "gender", "dateOfBirth", "custom:b"],
      "r1",
      raw,
      (c) => levels[c]!,
    );
    expect(r.values).toEqual({
      employee: "Asha",
      gender: "Female",
      dateOfBirth: "••••",
      "custom:b": null,
    });
    expect(r.hidden).toEqual(["custom:b"]);
    const gate = jest.fn(() => "view" as const);
    redactReportRow(["employee"], "r2", raw, gate);
    expect(gate).not.toHaveBeenCalled();
  });
  it("an export never carries more than the screen", () => {
    const r = redactReportRow(["gender"], "r1", raw, () => "masked", "export");
    expect(r.values.gender).toBe("••••");
  });
});

describe("differencing (security review SHOULD 2)", () => {
  const base = {
    source: "people.employees",
    from: "2026-01",
    to: "2026-03",
    groupBy: ["department"],
    conds: ["a"],
  };
  it("one group-by or one filter condition apart, same source and period, is caught", () => {
    expect(
      oneStepApart(base, { ...base, groupBy: ["department", "gender"] }),
    ).toBe(true);
    expect(oneStepApart(base, { ...base, conds: ["a", "b"] })).toBe(true);
    expect(oneStepApart(base, { ...base, conds: [] })).toBe(true);
    expect(oneStepApart(base, { ...base, conds: ["b"] })).toBe(false); // two changes (one out, one in)
  });
  it("the same run, two changes, or another source or period is not", () => {
    expect(oneStepApart(base, base)).toBe(false);
    expect(
      oneStepApart(base, {
        ...base,
        groupBy: ["department", "gender"],
        conds: [],
      }),
    ).toBe(false);
    expect(
      oneStepApart(base, { ...base, source: "people.exits", conds: [] }),
    ).toBe(false);
    expect(oneStepApart(base, { ...base, to: "2026-04", conds: [] })).toBe(
      false,
    );
  });
  it("filter conditions are compared whatever their order or nesting", () => {
    const a = filterConds({
      all: [
        { field: "department", op: "in", value: ["y", "x"] },
        { any: [{ field: "gender", op: "is", value: "Male" }] },
      ],
    });
    const b = filterConds({
      any: [
        { field: "gender", op: "is", value: "Male" },
        { field: "department", op: "in", value: ["x", "y"] },
      ],
    });
    expect(a).toEqual(b);
  });
});

describe("part 5 sources", () => {
  it("a report on payslips is Confidential even with no Confidential measure or column", () => {
    const pay = ok({ source: "pay.payslips", kind: "detail", measures: [], groupBy: [], columns: ["day", "kind", "weight"] });
    expect(sensitivityOf(pay, custom)).toBe("Confidential");
    expect(sensitivityOf(ok({ source: "expense.claims", kind: "detail", measures: [], groupBy: [], columns: ["day", "kind"] }), custom)).toBe("Internal");
  });

  it("negative: a source takes only its own measures", () => {
    no({ source: "expense.claims", measures: ["pay.gross"] }, /./);
    no({ source: "learning.enrolments", measures: ["workforce.headcount"] }, /./);
    expect(ok({ source: "performance.reviews", measures: ["perf.average_score"] }).measures).toEqual(["perf.average_score"]);
  });
});

describe("security review MUST: figures of events need 5 people behind them", () => {
  it("one released review in a department of 12 shows no average; a department with 5 reviewed people does", () => {
    const heads = (dept: string, n: number): HeadRow[] => Array.from({ length: n }, (_x, i) => ({ emp: `${dept}${i}`, day: "2026-03-31", dims: { department: dept } }));
    const ev = (dept: string, i: number) => ({ emp: `${dept}${i}`, day: "2026-03-10", weight: 3, kind: "scored", dims: { department: dept } });
    const g = groupCells([metricOf("perf.average_score")!], ["department"], ["2026-03-31"], [...heads("fin", 12), ...heads("ops", 12), ...heads("hr", 12)], [ev("fin", 0), ...[0, 1, 2, 3, 4].map((i) => ev("ops", i)), ...[0, 1, 2, 3, 4, 5].map((i) => ev("hr", i))], 5);
    expect(g.find((x) => x.keys[0] === "fin")!.hidden).toBe(true);
    // Exactly one hidden: the smallest shown group goes too (secondary suppression), by headcount then value.
    expect(g.filter((x) => !x.hidden)).toHaveLength(1);
  });
});

