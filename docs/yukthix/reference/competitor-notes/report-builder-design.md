# Metric layer and report builder: design note (105, 2694)

Builder 1, 4 Dec 2026. A design note only: nothing here is built. Plan group 5, item 105 (`platform-tools-plan.md`
section 5); founder answer 2694: the ANL-05 report builder comes **with the metric layer** (P09), metric layer first;
build order 3040 puts it after custom objects. Security comes first in every part: a report is a new way to read the
same data, so it must never show a row, a field or a figure the person could not already see one record at a time.

Screens it serves (all drawn, under `screens/proctoring/analytics.tsx`): Metric explorer (ANL-04, live today only for
headcount and attrition, T2-G 47), Report builder (ANL-05, design only), Report library (ANL-06, live), Metric
catalogue and calculated-metric builder (ANL-07, design only), Schedules and exports (ANL-08, live), role dashboards
(ANL-02) and the dashboard builder (ANL-03) later on the same layer. Ask analytics (ANL-09) is out of this note.

## 1. What exists today, and what to reuse

| Today | What it is | How the design uses it |
| --- | --- | --- |
| Report library (`library/library.service.ts`, `report-catalogue.ts`, ANL-06) | A catalogue of fixed area reports (pay, expenses, performance, learning, desk, statutory), each with the keys that open it, its question and sensitivity (Internal / Confidential); favourites. Nothing is computed there: Open goes to the area's own page. | Built reports are saved **into the same library** as entries of kind `built`, with the same sensitivity badge and favourites. Fixed area reports stay as they are. |
| Scheduled reports (`library/report-schedules.service.ts`, ANL-08; answers 2690-2692) | Daily / weekdays / weekly / monthly at 07:00 IST; each recipient's copy built **with their own rights at send time**; anyone who no longer opens the report gets nothing; Confidential reports are never attached (a link to sign in). | Built reports use this sender unchanged; only a new "build the CSV for this recipient" adapter is added (section 6). |
| Export log (`ExportLogService`, `exports.log.view`, answer 2692) | Exports are audit rows (`EXPORT_ACTIONS`) listed with who, what and how many rows; the import log beside it. | Every built-report export and scheduled send writes one audit row of the same shape (report id and version, row count, field keys, a hash of the filters; never values). |
| Attrition and headcount (`people/attrition.ts`, `attrition.service.ts`, T2-G 47) | Monthly headcount and exits from the dated assignments, split by entity / department / location / grade, `MIN_GROUP = 5` with **secondary suppression**, CSV, the `people.analytics.view` key. | The first two governed metrics (`workforce.headcount`, `workforce.attrition_rate`) move onto the layer with the same numbers (a test pins them equal); `figures` / `splitBy` become the suppression step for every metric. |
| Scope (`access/scope.ts`: `buildViewer`, `has`, `tenantWide`, `inScopeSql`, `grantPeriodsFor`, `managerViewScope`) | Which records a key opens for a person, as dated periods; `inScopeSql` is the SQL predicate the lists use. | Every source's rows are cut by `inScopeSql` for the source's key **before** anything is joined, grouped or counted (section 5.1). |
| Field access (item 106: `field-access-rules.ts`, `FieldAccessService.gate` / `gates`) | The ONE step every read of a governed employee field goes through: the lower of the viewer's baseline and the company cap, per record (own / team / entity / company reach), with floors for Special and statutory fields; custom fields as `custom:<id>` (3061). | The report's field step calls the same `gates` (section 5.2). No second rule set: a cap set on Settings › Field access narrows reports on the next run. |
| Custom objects (`custom-objects-design.md`, section 5 "Reports") | Objects register as a report source with their fields and classes; `redactRecord` is the one step for object fields; Special fields never a dimension; groups under 5 suppressed (3069). | Custom objects become sources in part 5 below through the same source contract. |
| Small-group rules elsewhere | Engage surveys (`engage.survey.min_group`, default 5), assessment fairness (`asmt.fairness_min_group`), attrition `MIN_GROUP`. | One company setting `analytics.min_group` (default 5; a company may raise it, never lower it; question 3074) used by every metric and report. |

Not reused: the exam-app `reports` / `analytics` / `scheduled-reports` modules (assessment reports for the proctoring
product; they keep working and are not touched).

## 2. The metric layer

A **metric** is a named, governed number: a measure on a source at a grain, with an owner, a definition, a version and
a sensitivity. People pick metrics and dimensions; nobody writes a query.

### 2.1 Sources (in code, like `RecordTypeHandler`)

A module registers a **source** (`analytics/sources/*.ts`), the only place SQL for reports is written:

| Part of the contract | Meaning |
| --- | --- |
| `key`, `label`, `module` | e.g. `people.employees`, `time.attendance_days`, `leave.requests`, `exits`, `desk.tickets`, `expense.claims`, `pay.lines`; a disabled module hides its sources. |
| `grain` | What one row is: one employee on a day, one attendance day, one leave request, one ticket, one payroll line. Measures declare it; a metric is never summed across a finer grain (no fan-out). |
| `scopeKey` and `employee` column | The key whose scope cuts the rows (`employee.view`, `leave.approve`, `payroll.reports.view` ...) and the column naming the person each row is about (for `inScopeSql` and the field gate). A source with no person (a desk queue) states its own scope predicate. |
| `fields` | Each field's key, label, type, **class** (public, internal, personal, confidential, special; as field access) and, for employee fields, the **governed key** it maps to (`dateOfBirth`, `custom:<id>` ...). Unclassified fields are refused at start-up (a test lists them). |
| `dimensions` | Fields a person may group or filter by, with buckets for continuous ones (tenure bands; age bands from date of birth only where the gate allows the field, section 5.2). Special fields are never dimensions. |
| `joins` | Declared, many-to-one only (an attendance day → its employee → their assignment on that day → department), each with the scope it needs. No free joins; no one-to-many join in an aggregate. |
| `time` | The date column and how "as of" works (dated assignments: the row on that day, like attrition). |
| `build(tx, c, plan)` | Returns parameterised `Prisma.sql` for the plan (section 3.3). |

### 2.2 Metric definitions

- **Standard metrics** ship in code with the source (`workforce.headcount`, `workforce.attrition_rate`,
  `time.overtime_hours`, `leave.days_taken`, `desk.first_response_hours` ...), owner "YukthiX", fixed definition text and
  formula, version bumped only by a release with a note.
- **Calculated metrics** (ANL-07) a company adds from standard ones: a formula of metric keys, numbers and + − × ÷
  (parsed by a small arithmetic parser like `conditions.ts`, never `eval`, never SQL), a unit, an **owner** (a person
  with `analytics.metrics.manage`), a description, and a **sensitivity inherited** from its most restrictive input (it
  can be raised, never lowered).
- **Versions**: a definition is frozen once published (`metric_versions`, like `workflow_versions`); a saved report
  pins the metric versions it uses and shows "a newer definition exists" with a compare, so a number never changes
  silently. Changing a Confidential metric's formula needs a second person (maker-checker, audited).
- **Grain and time**: each metric states its grain and how it rolls up over time (sum over days, average of month-end
  headcount, rate = exits ÷ average headcount); the explorer offers only roll-ups the metric allows.
- **Keys**: each metric names the key that opens it (`people.analytics.view`, `payroll.reports.view`,
  `perf.report.view` ...). A person sees only metrics whose key they hold; Confidential metrics also need the
  field-level rights of every governed field the metric reads (section 5.2).

### 2.3 Data model

All tables carry `organization_id`, forced RLS (`tenant_isolation` and `support_session_excluded`), a
`(organization_id, id)` key, and go on the `rls-isolation` list. No column holds a file; exports stream, they are not
stored (as today).

| Table | Holds |
| --- | --- |
| `metric_definitions` | A company's calculated metric: key (`custom.<slug>`), name, owner, status (draft / published / retired), current version, row-lock version. Standard metrics are not rows. |
| `metric_versions` | Frozen formula, unit, sensitivity, inputs (metric key and version), published by and at, note. No UPDATE (trigger, as `workflow_versions`). |
| `report_definitions` | A built report: name, owner, sharing (private / roles listed), status, current version. |
| `report_versions` | The frozen JSON plan (section 3.2) with the metric versions it pins. |
| `report_snapshots` (part 6) | Month-end facts per company and source, one row per person (section 7). |

## 3. The report builder (ANL-05)

### 3.1 What a person does

Start from a source ("Exits", "Employees", "Leave", "Claims" ...), pick **measures** (metrics) or **columns** (a
detail report: rows of the source), **filters**, up to three **group-bys**, a **period**, a sort and a chart (table,
bar, line, single figure), then save to the library, share with roles, export or schedule. The drawn screen already
shows locked columns ("Confidential: you need salary access") and the scope chip; the live screen keeps both.

### 3.2 The plan (JSON, versioned, checked by one parser)

`parseReport(input, ctx)` checks the plan as `parseWorkflow` does: the shape, the limits, the source exists and is on,
every field and metric is the source's and the viewer may use it **in that role** (column, filter, group, sort:
section 5.2), operators per field type (the P19 operators), the period within 24 months, joins only those declared.
Unknown keys are refused. Limits (refused with the number in the message):

| Limit | Value |
| --- | --- |
| Measures / columns | 10 / 25 |
| Group-bys | 3 |
| Filters | 20 conditions, nesting depth 3 |
| Groups returned | 500 (more: "narrow the filters") |
| Detail rows on screen / in an export | 5,000 / 50,000 (question 3076) |
| Period | 24 months; daily grain at most 92 days |
| Saved reports per company | 500 |

### 3.3 From plan to SQL

The plan never becomes text SQL: the source's `build` composes `Prisma.sql` fragments (parameters only; field keys
mapped to columns through the source's own table), always in this order (section 5 explains why):

1. the source rows **in the viewer's scope** (`inScopeSql` for the source's key, the dated periods);
2. the declared joins (many-to-one), each cut by its own scope;
3. the filters (only on fields the viewer may filter by);
4. grouping and the measures;
5. the **suppression step** (groups under the minimum; secondary suppression);
6. for detail reports, the **one redaction step** on each row (section 5.2).

## 4. Charts, sharing and the library

- Charts reuse the kit's `BarChart` / `LineChart` with `groupSizes` and `minGroupSize` (already drawn: a suppressed bar
  shows "Suppressed (under 5)"), and the single-figure card.
- A saved report is **private** to its owner or shared with roles. Sharing shares the **definition, never the
  result**: each viewer runs it with their own scope and field gates, so two people can see different numbers for the
  same report (the scope chip says whose view it is). A shared report a viewer cannot open at all (a metric key they
  lack) is not listed for them.
- Saved reports appear in the library under their question and sensitivity; Confidential if any metric or column is.

## 5. Security (the rules every part must keep)

### 5.1 Rows: scope first, always

- The scope predicate is applied to the **base rows before** joins, filters, grouping or counting. An aggregate is
  computed only over rows the person could open one by one. A manager's "Exits by department" counts only their team.
- Joined rows are cut by their own scope too: joining "employee → their salary" needs the pay key for that employee,
  not just the employee key.
- Dated scope: a grant that started on 1 October does not open September's rows (`grantPeriodsFor`, as the area pages).
- Each report shows its scope ("Your team · 14 people", "Hosur plant", "Whole company") in the scope chip.

### 5.2 Fields: the ONE redaction step (field access, item 106)

- Every governed field (built-in employee fields, **custom fields** `custom:<id>`, **custom object fields**) is read
  through `FieldAccessService.gates` for the rows in the result, exactly as the profile and letters do. There is no
  second rule set and nothing cached: a cap changed on Settings › Field access applies on the next run.
- **Detail rows** go through one function, `redactReportRow(source, row, gate, channel)` (the report twin of
  `redactRecord` and `answer-access.ts`): hidden fields are dropped (the cell says "Not shown"), masked ones masked on the
  server, and the channel's ceiling applied (an export never carries more than the screen; Special never leaves).
- **Using a field in an aggregate** needs more than seeing it on some rows. A field may be a **filter, group-by, sort
  key or metric input** only when the viewer's gate gives at least **View** on that field for **every** record in the
  report's scope (the gate's reach covers the whole scope). Masked is not enough: you cannot filter by a masked date of
  birth. Otherwise `parseReport` refuses with the reason ("You can't group by Gender: it is hidden for some people in
  your scope"). This stops "count where salary > X" or "group by disability" from revealing what a row would hide.
- **Special data** (health, disability, caste, religion, and any Special custom field) is never a dimension, filter,
  sort or metric input, for anyone; it appears only in detail rows, through the gate, and never in exports or emails.
- **Confidential metrics** (pay, performance ratings) need the metric's key **and** View on each governed input field
  across the scope; otherwise the metric is listed locked with the reason, as the drawn ANL-05 column lock.

### 5.3 No inference through filters, groups or time

- **Small-group suppression**: any cell (group, chart bar, single figure, total) built from fewer than the company's
  minimum (`analytics.min_group`, default **5**, never lower) distinct people is shown as "Suppressed (under 5)", on
  screen, in exports and in scheduled emails alike. People-based metrics count distinct people, not rows.
- **Secondary suppression** (as `attrition.ts`): when one group is hidden and a total is shown, the next smallest group
  is hidden too, so the hidden one cannot be found by subtraction; totals of a split are shown only when no group was
  hidden, or computed over the shown groups and labelled so.
- **The whole result counts too**: a filter that leaves fewer than the minimum people suppresses the whole aggregate
  ("Engineering · women · joined in March" → under 5 → suppressed), not just its groups.
- **Differencing** (two near-identical reports subtracted): limited by the rules above, plus the same minimum applied
  to the *filter population* of every saved and ad-hoc run; repeated runs that differ by one filter on a small
  population are recorded in the audit (report id, filter hash, row count) for review, and runs per person are capped
  (question 3077).
- **Time slicing**: the minimum applies per period bucket (a month with 3 exits in a department is suppressed).
- **Detail reports** are not aggregates: a person sees the rows they may open and no more; the minimum does not apply,
  the field gate does.

### 5.4 Acting, support and the rest of the house rules

- **Acting for someone** (impersonation, delegated access): reports never widen. A run while acting uses the narrower
  of the two people's scopes and gates; exports and schedules **cannot be created or sent** while acting (the API
  refuses, as other exports do). The audit names both people.
- **Support sessions**: report tables are `support_session_excluded`; a support engineer sees no results and cannot
  export or schedule.
- **YukthiX staff**: no cross-company reports; product analytics stays as it is (companies under 5 already hidden).
- **Keys**: `analytics.reports.build` (build and save), `analytics.reports.share` (share with roles),
  `analytics.metrics.manage` (calculated metrics), plus each metric's own key. Defaults per role: question 3075.
- **Rate limits**: run and export endpoints on the existing throttler tiers; a long run is queued (section 7) and
  counts against a per-company concurrency cap.
- **Audit**: report created / changed / shared / run (row count and filter hash) / exported / scheduled / sent; never
  values.

## 6. Exports and schedules

- **Exports**: CSV and XLSX of what the screen shows, built again on the server with the same steps (never from the
  browser's copy), cells escaped against formula injection (the existing `toCsv`), at most 50,000 rows; above that
  "narrow the filters". Confidential reports export only for people holding the metric's key; Special never leaves.
  Each export writes the export-log audit row (report, version, rows, field keys, filter hash).
- **Schedules**: through `ReportSchedulesService` unchanged: each recipient gets **their own copy built with their
  own rights at send time** (scope, field gates, suppression); a recipient who no longer opens the report gets nothing
  and the owner is told; Confidential reports are a link to sign in, never an attachment (2691). A schedule whose
  owner loses access pauses. Recipients are people of the company only (question 3078).
- **Who receives what**: before a schedule is saved it shows, per recipient, whether they will get the attachment, a
  link or nothing, and why.

## 7. Performance at large tenants

- **Statement timeout** on every report query (`SET LOCAL statement_timeout`: 15 s on screen, 60 s queued); a timeout
  says "this report is too large: narrow the period or the filters".
- **Planner check**: before running, `EXPLAIN` (no ANALYZE) estimates the rows; above 2 million the run is queued,
  above 20 million it is refused with the reason.
- **Queued runs** (BullMQ, as the workflow runner): big runs and every scheduled send run in the background, 2 at a
  time per company; the result (already scoped, gated and suppressed for that viewer) is kept 15 minutes for that viewer
  and report version only, never shared between people.
- **Indexes**: each source states the indexes its common filters need (organization_id, date, employee); a test checks
  they exist.
- **Snapshots** (part 6): month-end facts per company for headcount-type metrics (`report_snapshots`, refreshed nightly
  and on demand), one row per person so scope and field gates still apply at read. Never pre-aggregated across people:
  an aggregate snapshot could not be cut by scope.
- **Read replica**: none is configured today. Sources run through one `ReportsDb` handle, so a replica can be added
  later (`REPORTS_DATABASE_URL`, the same app role, so RLS still applies) without changing a source; replica lag shows
  on the scope chip ("data as of 07:02"). Question 3079.

## 8. Size in parts

| Part | Size | What |
| --- | --- | --- |
| 1 | M | The metric layer core: the source contract, People and Time sources (employees, assignments, exits, attendance days, leave), standard metrics (headcount and attrition moved onto it with identical numbers), `analytics.min_group`, the suppression step, the Metric explorer (ANL-04) live for every standard metric. |
| 2 | M | The report builder (ANL-05): `parseReport`, the plan-to-SQL order, grouped and detail reports, the field-use rules, `redactReportRow`, charts, save, share and the library entries. |
| 3 | S | Exports and schedules for built reports through the existing sender and export log. |
| 4 | S | The metric catalogue (ANL-07) live and calculated metrics (arithmetic parser, owners, versions, maker-checker for Confidential). |
| 5 | M | More sources: Pay (payroll lines, with the pay key and Confidential metrics), Expenses, Desk, Performance, Learning, custom objects. |
| 6 | S | Performance: queued runs, the planner check, snapshots, the `ReportsDb` handle. |
| — | — | Role dashboards and the dashboard builder (ANL-02, ANL-03) on the same layer later; Ask analytics (ANL-09) separately. |

Overall: L, as the plan says.

## 9. Test plan

- **Unit**: `parseReport` at every limit and one over; unknown sources, fields, metrics and operators refused; a
  one-to-many join refused; the arithmetic parser (no names outside the metric list, no functions, division by zero);
  suppression with secondary suppression (one hidden group → the next smallest hidden; totals); sensitivity
  inheritance (never lower than the most restrictive input); the attrition numbers equal before and after the move.
- **Security e2e (real database, forced RLS, the app role)**:
  - company B sees none of A's metrics, reports, snapshots or results; a schedule of A never sends B's data;
  - a manager's report counts only their team; a dated grant does not open months before it started;
  - a field capped Hidden for a role: refused as a filter / group / sort / metric input, "Not shown" in detail rows,
    absent from exports; capped Masked: masked in rows, still refused as a filter; the cap changed → the next run
    follows it (nothing cached);
  - custom fields and custom object fields obey the same caps;
  - Special data is never accepted as a dimension, filter or sort, for anyone, and never appears in an export;
  - groups under 5 are suppressed, with secondary suppression; a filter leaving under 5 people suppresses the whole
    figure; a company setting of 10 is used; a setting below 5 is refused;
  - a differencing pair (two runs one filter apart on a small group) never shows the hidden person's value;
  - acting for someone never widens and cannot export or schedule; a support session sees no results;
  - people without `analytics.reports.build` cannot save; without the metric's key cannot run it;
  - a scheduled recipient who lost access gets nothing; a Confidential report is never attached; each recipient's copy
    follows their own scope.
- **Performance**: a seeded tenant of 50,000 employees and 3 years of attendance: the standard reports finish within the
  on-screen timeout; a report over the planner threshold is queued; one over the hard limit is refused with the reason;
  the timeout path returns the friendly message.
- **Kit and walk**: the builder, explorer and catalogue at 1278 x 635 (no page scroll); locked fields show the reason;
  suppressed cells and bars; the scope chip; an employee and a manager walk as themselves.

## 10. Questions for the founder (3074-3079)

- **3074**: the small-group minimum: 5 for everyone, and a company may raise it (never lower)? Suggested: yes, default 5.
- **3075**: who builds reports by default: HR admins and System admins build and share; managers run shared reports for
  their team only; employees none? Suggested: yes.
- **3076**: an export limit of 50,000 rows a file (larger: narrow the filters)? Suggested: yes.
- **3077**: cap runs at 60 an hour per person, and flag near-identical runs on small groups in the audit? Suggested: yes.
- **3078**: schedules only to people of the company (no outside email addresses)? Suggested: yes.
- **3079**: no read replica in the first release (timeouts, the planner check and snapshots instead); add one when a
  company passes 20,000 employees? Suggested: yes.
