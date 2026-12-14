# Zoho Analytics hands-on (15 Dec 2026)

Account: friend's StromBay Zoho One. Their workspaces (Books finance, CRM, pitch deck, vehicle data) were NOT opened. Only the home page, the data-import list (cancelled at the first step) and Zoho's public **HR sample workspaces** (made-up data) were used. Nothing created or changed.

## What Zoho Analytics offers for HR
- **Connectors** under Human Resources: Zoho People, Recruit, Payroll, Expense, Shifts; samples also for BambooHR and greytHR. Setup: sign in to the app, pick a time zone, choose a periodic sync time, then ready-made reports (50+).
- **Zoho People sample** dashboards: Overview, Employee, Hiring vs Attrition, Tasks, Time Tracking.
  - Overview tiles: active employees, effective growth rate (this year vs last), churn rate, male / female counts, joining and relieving in the next 90 days, hiring YTD / MTD, attrition YTD / MTD (each with last year's figure).
  - Report folders: Employee (birthday and work-anniversary lists, managers vs employees by department, count by age group, role, gender, department, location, designation, status, active on a given date, experience of active and exited people); Time logs (billable vs non-billable, logged hours by approval status, client, project, month, people who haven't logged); **Hiring, attrition and retention** (attrition count by month, churn rate by department / quarter / year, **retention rate by month / quarter**, **early turnover**, exit percentage by age and experience, hiring vs attrition, **year-on-year attrition and effective growth rate**); Tasks; Jobs.
- **Ask Zia**: type a question, get a chart with a one-line reading of how it understood the question; voice input; "conversation mode". Tried "attrition rate by department this year" on the sample: it read "this year" as "joined this year" and showed departments as raw ID numbers, all zero.

## Code check (YukthiX)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Headcount, exits, attrition rate, voluntary attrition | Yes | metrics/metric-rules.ts workforce.* |
| Breakdown by department, grade, location, gender | Yes | metrics/metric-rules.ts dimensions |
| Custom reports, saved and scheduled by email | Yes | metrics/report-rules.ts, library/report-schedules.service.ts |
| Birthday / work-anniversary lists | Yes | engage/celebrations.service.ts |
| Small-group privacy on people figures | Yes (Zoho has none seen) | metrics/shown-sets.ts |
| **Hires / joiners as a metric** (hiring vs attrition) | **No** | no workforce.hires key |
| **Net growth rate, retention rate** | **No** | not in metric-rules |
| **Early turnover** (left within the first N months) | **No** | not in metric-rules |
| **Same period last year shown beside a figure** | **No** | no period compare in report-rules |
| **Breakdown by age band and length of service** | **No** | dimensions are department, grade, location, gender only |
| Ask a report question in plain words | Not in reports | Ask YukthiX answers how-to questions; no report-from-question |

## Second pass: create and delete (15 Dec 2026, founder OK'd)
Made "YX test workspace - delete me" with a typed 4-row table (department, city, status, salary; all invented), looked around, then deleted the workspace (confirmation named it; afterwards only the friend's 5 original workspaces remain). Nothing shared, emailed or sent; no alert saved.
- **Entering data**: a grid; column types guessed (text / number). Tab does not move between cells; each cell is edited on its own.
- **Create menu**: chart, pivot, summary, tabular views; query table (SQL); data pipeline; dashboard; **auto-generate** (like another table, auto analysis, Ask Zia).
- **Auto analysis** made a whole dashboard from 4 rows: number tiles, pie / bar charts, range buckets, a filter. Several tiles were meaningless ("average 1.50" of a salary column, counts of distinct salaries).
- **Pivot builder**: drag fields to columns / rows / data; grand totals; table, sparkline or bar view; **underlying data** opens the rows behind a figure.
- **Insights** button: short written findings per chart (largest contributor, highest vs lowest, difference in percent); optional AI summary.
- **Share**: to users or groups; permissions (read, export, view underlying data, drill down / through, comment, AI insights, reshare); **row limits typed as an SQL-style rule** with variables (viewer's login email or name); invitation email.
- **Email / schedule**: Excel, HTML, PDF (dashboard layout or a page per report); repeat daily / weekly / monthly / yearly; option "apply each recipient's share filter"; 15 MB limit.
- **Export**: CSV, Excel, HTML, PDF, PowerPoint, template.
- **Workspace settings**: fiscal year start, week start and ISO week mode, users, groups, tags, email schedules, variables, slideshows, **data alerts** (notify on a key business event), data archives, backup and restore.

## Code check, second pass
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Each recipient's scheduled copy built with their own access | Yes, by default (Zoho: an opt-in tick box) | library/report-schedules.service.ts:14 |
| Row limits per viewer | Yes, automatic from access scope (Zoho: a hand-typed rule) | access/scope, report-schedules userAs |
| Export CSV / Excel | Yes | metrics/reports.controller.ts:57 |
| Rows behind a figure | Yes | metrics/reports.service.ts (drill) |
| **Alert when a figure crosses a limit** | **No** | no metric alert in metrics, library, dashboard |
| **Short written findings under a chart** | **No** | no narration in metrics |
| Auto-built dashboard from a table | No, not worth it | its output here was mostly meaningless |
