# Zoho People hands-on: admin settings (14 Dec 2026)

Account: a Zoho One organisation lent by the founder's friend (1 user licence; no other employees). Settings screens were only viewed; nothing was saved or changed. No personal data recorded.

## Leave Tracker settings seen
- Methods: Compensatory Off, **Bradford Score** (score = occurrences x occurrences x missed days; score types per leave type, threshold levels, workflow emails on level change).
- Leave policy steps: Details (validity from/expiry) -> Entitlement (effective after N years from joining; accrual yearly/monthly with prorate; reset yearly; carry forward with cap; encash; opening balance; maximum balance; deductible holidays; multiple levels) -> Applicability (criteria OR employee; exceptions) -> Restrictions.
- Restrictions: allow exceeding entitlement; sandwich policy (also a general one by number of days, with auto-reverse when absences become attendance); **clubbing** (cannot be taken with); report display; document upload above N days; durations **full / half / quarter day / hourly**; past N days, future N days, N days in advance; admin-only apply; min/max per request; max consecutive days; min gap between requests; **max requests per week/period**; allowed weekdays.
- Leave request: cancellation rights by who (self / manager / approver) and by time window (current pay period, current day onward, current year); **partial cancellation**; reason mandatory; **leave extension** with the same rights; future requests up to 1 year ahead.
- Additional: password-protected file export (password by email); Google / Microsoft 365 calendar sync with busy status per leave type.
- Work calendar per location (year Apr-Mar, work week).

## Attendance settings seen
- Methods: Office-In vs Remote-In, Regularization, On Duty, Hourly Permission, Break, Kiosk (photo), Location tracking (mobile GPS between check-in and check-out).
- Working hours: first-in/last-out vs every valid pair; strict / lenient / manual expected hours; full and half day from shift; overtime and deviation; max hours per day; round-off.
- Pay days include weekends / statutory weekends / holidays / leave; **late-night work hours** tracked separately per location for pay.
- **Office-In vs Remote-In** rules: which sources count as office (biometric, API, FTP, import, on-duty, regularization, IP ranges, geo ranges); day status when both (any office punch, any remote punch, office hours >= X, most hours, first punch, last punch); custom names.
- Regularization: new entry vs replace first/last; reasons list; within N days; N per week; future allowed; only on approved remote days.
- On duty: full / half / quarter / hourly; types; restrict future.
- Password-protected export.

## HR Help Desk settings seen
- Categories with FAQs, "Ask your manager" category; statuses customisable (Open, In Progress, Pending, On Hold, Closed); feedback 3 or 5 point scale; **auto-reopen on poor rating**; feedback mandatory per category.

## Performance
- Not set up in this account (Getting Started wizard only): review methods, KRA, goals, skill set, competency. Not explored further (would need setup changes).

## Checked against YukthiX code
Already have: leave extension and cancel some days (time/leave.service.ts D12), not-with types (leave.service.ts:230), min gap (:314), days per month cap (:290), hourly permission (dto.ts:277), night shift day rules, reopen window for desk.
Not found in code: **Bradford score**, **quarter-day leave**, **hourly leave units** (only permission), **max requests per week/period**, **office-in vs remote-in day rule**, **late-night hours tracked for pay**, **auto-reopen on poor rating**, **password-protected exports**.

# Part 2: deep look at every Zoho People service (view only, 14 Dec 2026 evening)

## Onboarding
- Flows switched on separately: candidate pre-onboarding (portal named by the company; welcome email link; offer acceptance), employee onboarding (flows per group), offer and appointment letters with acceptance/rejection tracking.
- Compensation in onboarding: base currency INR, Indian number format 12,34,56,789.00, extra currencies with exchange rates.
- Offer letter templates and appointment letter templates.

## Employee Information
- Dual reporting manager (on/off); "streams" grouping designations.
- Employee ID rules (pattern like prefix-number-location-state), several rules, a default.
- Employee statuses: Active, Terminated, Deceased, Resigned, Probation, Notice period (each Active or Inactive type; custom ones can be added).
- Career history visibility by role (self / reportees).
- Every service can be linked to HR Help Desk as a category, with a knowledge base (desktop, WorkDrive, cloud, URL).

## Shifts
- Who can view/edit shift mapping (manager, self); edit past schedules within pay period or year; see department members' shifts.
- Shift change: reason mandatory; at least N hours before shift; approvals; notify by email/feeds.
- Shift allowance only if at least N hours clocked.
- Auto shift assignment from check-in time (today only, past untouched).
- Shift patterns weekly / monthly / custom, mapped to employees for automatic scheduling.

## Time Tracker (timesheets)
- Methods: projects, clients, timesheets, job schedule (planned vs actual), billing, break.
- Time log by total hours, start/end, or timer; reminders; IP and geo checks on timers.
- Block logs on future / past / weekends / holidays / unpaid / paid leave; overlap allowed / blocked / warn; daily/weekly billable and non-billable caps; cap at estimated hours.
- Timesheet: period limit (day/week/month), billable filter, exclude logs without client, no overlapping timesheets, min/max hours (alert or block); specific policies per location.
- Overtime compliance policies from time logs (regular days, weekends, holidays, 7th consecutive day).
- Job schedule permissions; repeat series excludes weekends/holidays/leave; publish notifications.
- Billing: bill numbers manual/auto, taxes; pay period; include paid leave and non-billable hours in payroll data.

## LMS (learning)
- Methods: self-paced, blended (trainer-led + self), e-material manuals, learning plans; share course URL; from-address for mails.
- 21 starter categories; grading: none / total points / pass-fail / letter grades.
- Session feedback by all learners or attendees only, on trainer / course / learner; learner can see trainer feedback.
- Discussions started by admin / trainer / learner; report access admin / trainer / both; extra employee fields in export.

## Files
- Employee files (payslips, IT statements) with restricted tab; **personal uploads**: employee's private locker (passport etc.) admins see only count and space; max files per employee.
- List or folder view; team files added by department head; reportee files.

## Employee Engagement
- eNPS (0-10 single question), pulse surveys (up to 10 rating questions), engagement survey (up to 200 questions).

## HR Letters and Travel (form-based services)
- HR Letters: starter forms Address Proof, Bonafide Letter, Experience Letter; Travel: Travel Request and Travel Expense forms.
- Every form service has: custom buttons (automated actions, third-party pushes), **web forms embeddable by iframe** with styling, link to HR Help Desk as a category, knowledge base, approvals, automation, access control.

## Compensation
- Salary tracking: CTC only, or detailed breakup with benefits, with history; round-off on/off.
- **Re-authentication** before seeing compensation data after N minutes.
- Hike push sanction (hikes pushed from Performance need sanction).
- Multi-currency with exchange rates; starter salary structure (Basic 50% of salary, HRA 40% of basic, fixed/fuel/education/conveyance allowances, flexible pay yearly, PF 12% of basic).
- Revision letter templates (mail merge limit 1000 a month); revision reasons with types (initial, hike, mid-year appraisal, promotion, adjustment; revision vs correction).

## General (custom forms)
- Exit Details form; same custom button / web form engine.

## Offboarding
- Not set up (Getting Started only): flows by applicability each with own notice period and clearance, clearances (KT, assets, approvals), exit interview templates, exit documents (experience, relieving, benefit letters), tracking with timeline.

## Zia (AI assistant)
- **Bring your own key (BYOK)**; custom instructions for how Zia presents itself and answers; access by role (admins by default), data and actions limited by the role's permissions.

## Not explored
- Performance and Offboarding need setup first; Operations and Reports pages hold employee data, so skipped. Approvals / Automation / Permissions tabs of each service not opened one by one.

# Part 2b: the other tabs (Extend Service, Approvals, Automation, Permissions)

## Shared engine on every service
- Extend Service: every service is a set of forms (e.g. Leave form); companies add custom forms (from scratch or cloned), custom fields, field permissions; **custom buttons** run automated actions (update data, push to third-party apps).
- Approvals: per form, multi-level, added by the company.
- Automation: **Workflows** (date/time or event based: send emails, update fields), **Blueprints** (custom multi-stage HR processes), **Actions** (email alerts), **Templates** (email templates used by workflows, blueprints and buttons), **Workflow & Custom Button Logs**.

## Attendance automation
- **Absent Scheduler**: automatically notify or mark absent people who forgot to check in.
- **Present by Default**: groups of people marked present automatically (e.g. field staff, senior staff).

## Shifts automation
- **Shift Rotation**: change the assigned shift automatically at a set frequency.

## Time Tracker automation
- Reminders to log time and submit timesheets; **Timesheet Scheduler** collects time logs into a timesheet and submits it for approval automatically. Forms: Clients, Projects, Jobs.

## HR Help Desk (Preferences / Automation / Permissions)
- Agent notifications (each can be switched, recipients all agents / current agent): new case, reopened, category changed, cancelled, assigned, deleted, comment with mentions, SLA closure reminder, escalation for pending case.
- Requester notifications: submitted, status changed, closed, category changed, deleted, new comment.
- Cases administrators: any admin-role user can oversee all cases.

## Part 3: Zoho vs YukthiX (code check)

Read-only check of branch test/yukthix-main, 14 Dec 2026. Paths: `src/...` = `apps/api/src/...`; `schema:N` = `apps/api/prisma/schema.prisma` line N; `reg:N` = `apps/api/src/org-structure/settings-registry.ts` line N. "Already decided" = answer number in `docs/yukthix/reference/competitor-notes/compare-summary.md`.

| Feature | Zoho | YukthiX (Yes / Partial / No + file:line) | Already decided? |
|---|---|---|---|
| **Onboarding** | | | |
| Candidate pre-onboarding portal (welcome link, forms) | Yes | Yes: Preboarding + portal session schema:8150, schema:8201; joining portal text src/documents/letters/fields.ts:316 | |
| Offer accept / decline tracking | Yes | Yes: src/offers/offer-builder.service.ts:64-65; counts src/analytics/pipeline-analytics.service.ts:59 | |
| Onboarding flows per group | Yes | Yes: JourneyTemplate by entity / location / department / employment type schema:8058 | |
| Offer and appointment letter templates | Yes | Yes: offer from Letters template src/documents/letters/letters.service.ts:639; appointment src/documents/letters/fields.ts:289 | |
| INR base, Indian number format | Yes | Yes: packages/yx-ui/src/lib/format.ts:26 (en-IN) | |
| Extra pay currencies with exchange rates | Yes | Partial: Compensation has a currency schema:3402, but salary revision writes INR only src/payroll/structures.service.ts:421; FX rates only for expenses schema:10975 | |
| **Employee Information** | | | |
| Dual reporting manager | Yes | Yes: dotted-line manager schema:3371, view access src/access/scope.ts:105 | |
| Streams grouping designations | Yes | Yes: Designation.jobFamily schema:3089 | |
| Employee ID rules (pattern, several rules) | Yes | Partial: one prefix per legal entity + next number src/employee-history/employee-history.service.ts:1680; uniqueness scope reg:238; no location/state pattern, no several rules | |
| Employee statuses incl. custom ones | Yes | Partial: probation / confirmed / notice / exit types incl. death src/people/workforce.service.ts:234, src/lifecycle/exit-rules.ts:7; no custom statuses | 3247 (Pause status) |
| Career history visibility by role | Yes | Yes: self and managers for the periods they managed src/employee-history/employee-history.controller.ts:22 | |
| Each service linked to Help Desk category + knowledge base | Yes | Partial: desk categories and KB exist schema:4267, schema:5297; custom request types raise desk requests schema:5867 (effects); no per-module link setting | |
| **Shifts** | | | |
| Who sees / edits shift mapping; see team shifts | Yes | Yes: roster.manage key, `roster.staff_see_team` (off) reg:723, src/time/roster.service.ts:670 | |
| Edit past schedules only while period open | Yes | Yes: locked attendance dates block roster edits src/time/roster.service.ts:337 | |
| Shift change: reason, notice hours, approval | Yes | Yes: swap request with reason + workflow schema:6917; `roster.change_notice_hours` reg:732 | |
| Shift allowance only if N hours clocked | Yes | Partial: night-shift days (present / half day) go to payroll src/time/attendance-ops.service.ts:447, src/time/periods.service.ts:732; no minimum-hours rule, no general shift allowance | |
| Auto shift assignment from check-in time | Yes | No | |
| Shift patterns weekly / monthly / custom | Yes | Yes: patterns `weekly` or `cycle` src/time/dto.ts:706, schema:6870, assignments schema:6884; auto-roster schema:13525 | |
| **Time Tracker** | | | |
| Projects and clients | Yes | Yes: project with client and billing model schema:7066 | |
| Job schedule (planned vs actual) | Yes | Partial: allocations vs hours booked src/time/timesheet.service.ts:132; no planned job calendar | |
| Client billing, bill numbers, taxes | Yes | Yes: ProjectBilling schema:7159, invoice series src/projects/project-billing.service.ts:236 | |
| Break tracking | Yes | Yes: break punches src/time/attendance.service.ts:35 | |
| Log by total hours / start-end / timer | Yes | Partial: hours per day only (weekly grid) src/time/timesheet.service.ts:444; no timer, no start-end | |
| Timesheet reminders | Yes | Yes: reg:765-767 | gap item 23 |
| IP and geo checks on timers | Yes | Partial: geofence / IP on attendance punches src/time/attendance.service.ts:45; no timers to check | |
| Block logs on future / weekends / holidays / leave | Yes | Partial: future weeks blocked src/time/timesheet.service.ts:402, locked days; holiday / leave shown, not blocked :94 | |
| Overlap rules | Yes | No (no start-end times, so not needed) | |
| Billable / non-billable caps, cap at estimate | Yes | Partial: budget hours schema:7071, burn warning reg:514, 24 h per day cap src/time/timesheet.service.ts:444 | gap item 24 (billable totals) |
| Timesheet period day / week / month, min / max hours, per location | Yes | Partial: weekly only src/time/timesheet.service.ts:397; no min / max hours; settings tenant-wide only reg:761-768 | |
| Overtime compliance from time logs (7th day etc.) | Yes | Partial: OT rules from attendance with weekly-off / holiday buckets schema:6978; not from timesheets, no 7th-day rule | |
| Job schedule repeat series | Yes | No | |
| Hours into payroll data | Yes | Yes: timesheet minutes in payroll feed src/time/periods.service.ts:734 | |
| **LMS** | | | |
| Self-paced, classroom / virtual, e-material | Yes | Yes: course types schema:16335, items pdf / video / link / scorm schema:16371 | |
| Blended (trainer-led + self in one course) | Yes | Partial: one type per course schema:16335 | |
| Learning plans | Yes | Partial: auto-assign rules src/learning/learning-assign.service.ts:54; no ordered multi-course plan | |
| Share course URL | Yes | Yes: course page apps/web/app/yx/(app)/learning/courses/[id]/page.tsx | |
| Course categories | Yes | No (skills only) | |
| Grading (points / pass-fail / letters) | Yes | Partial: `assessment` course type uses the Assessments test schema:16335 | |
| Session feedback on trainer / course | Yes | Yes: LearningFeedback schema:16599, src/learning/learning-feedback.service.ts:55 | |
| Discussions | Yes | No | |
| Report access, extra fields in export | Yes | Partial: learning compliance pages apps/web/app/yx/(app)/learning/compliance/page.tsx | |
| **Files** | | | |
| Employee files with restricted access | Yes | Yes: data classes, managers see Public / Internal only src/documents/documents.service.ts:138 | |
| Private locker (admin sees count only) | Yes | No: own uploads are seen by HR in scope src/documents/documents.controller.ts:26 | |
| Max files per employee | Yes | No | |
| Folder view, company / team files | Yes | Yes: company folders schema:16822 | 2695 |
| Reportee files | Yes | Yes: src/documents/documents.controller.ts:101 | |
| **Employee Engagement** | | | |
| eNPS, pulse, engagement survey | Yes | Yes: src/engage/dto.ts:43 | |
| **HR Letters and Travel** | | | |
| Address proof, bonafide, experience letters | Yes | Yes: src/documents/letters/fields.ts:485, :509, :420 | |
| Travel request | Yes | Yes: Trip with approval schema:10705 | |
| Travel expense | Yes | Yes: ExpenseClaim schema:10559 | |
| Custom buttons / third-party pushes | Yes | Partial: webhooks schema:5815; workflow webhook steps not run yet src/workflows/runner.service.ts:33 | |
| Web forms embeddable by iframe | Yes | No | 3285 (careers widget only) |
| Form services with approvals, automation, access | Yes | Yes: request types schema:5867, custom objects schema:16955 | |
| **Compensation** | | | |
| CTC or detailed breakup, with history | Yes | Yes: dated Compensation schema:3396, CompensationPackage schema:9239 | |
| Round-off on / off | Yes | Yes: `payroll.net_rounding` reg:792 | |
| Re-authentication before pay data | Yes | Yes: salary re-check src/rbac/permissions.guard.ts:54 | 2360, 3111 |
| Hike from Performance needs sanction | Yes | Yes: comp cycle approve then apply src/performance/comp.service.ts:605 | |
| Multi-currency salary | Yes | Partial (see Onboarding row) | |
| Starter salary structure | Yes | Yes: src/payroll/starter.ts:91 (Basic 40 % CTC, HRA 50 % Basic, PF, ESI, PT) | |
| Revision letter template | Yes | Yes: src/documents/letters/fields.ts:327 | |
| Revision reasons with types (hike, promotion, correction) | Yes | Partial: change types salary_revision / promotion / correction src/employee-history/history-rules.ts:7; no reason list like mid-year / adjustment | |
| **General** | | | |
| Custom forms (Exit Details) | Yes | Yes: request types schema:5867; exit case schema:8374 | |
| **Offboarding** | | | |
| Flows by applicability with own notice period | Yes | Yes: offboarding checklists src/lifecycle/journeys.service.ts:262; notice by probation / confirmed reg:267-268 | |
| Clearances (KT, assets, approvals) | Yes | Yes: ClearanceItem schema:8659 | |
| Exit interview templates | Yes | Partial: one fixed form src/lifecycle/exits.service.ts:567; exit surveys in Engage src/engage/dto.ts:43 | |
| Exit documents (experience, relieving, no-dues) | Yes | Yes: src/documents/letters/fields.ts:353, :364, :420 | |
| Tracking with timeline | Yes | Yes: ExitCase schema:8374 | |
| **Zia (AI)** | | | |
| Bring your own key | Yes | Yes: company's own key / host src/copilot/copilot-settings.ts:42 | 3090 |
| Custom instructions for the assistant | Yes | No | |
| Access by role, limited to the role's permissions | Yes | Partial: company on / off reg:178; answers and actions re-checked with the user's own keys src/copilot/copilot-actions.ts:20; no per-role switch | |

Count: 40 Yes, 21 Partial, 9 No (70 rows).

### Worth adding (Indian SME / mid-market)

1. **Custom employee statuses** (Partial): already decided as Pause (3247); build it with company-set reasons, default list given, HR adds more.
2. **Employee ID rules** (Partial): a pattern setting per legal entity (prefix, number width, optional location code); default = today's prefix + number.
3. **Shift allowance with minimum hours** (Partial): an HR setting "pay shift allowance only if at least N hours worked", off by default; feeds the existing night-shift count.
4. **Auto shift from check-in** (No): setting "pick the nearest shift from the first punch, today only", off by default; useful for factories and retail with no roster.
5. **Timesheet min / max hours a week** (Partial): setting with "warn" or "block", off by default; allow location scope.
6. **Block timesheet hours on holidays / leave days** (Partial): setting "warn / block / allow", default warn.
7. **Multi-currency pay** (Partial): only for companies with staff abroad; keep INR default, allow a pay currency per employee behind a setting, off by default.
8. **Revision reasons list** (Partial): a company list of revision reasons (hike, promotion, mid-year, adjustment, correction) with starter defaults.
9. **Exit interview templates** (Partial): let HR edit the exit form questions; default = today's fixed form.
10. **Private document locker** (No): employees keep personal files HR cannot open (HR sees count only); off by default, per-employee size cap as a setting.
11. **Learning categories and learning plans** (No / Partial): starter category list HR can edit; a plan = ordered courses with due dates, using the existing auto-assign rules.
12. **Assistant custom instructions and role access** (No / Partial): a short text box for tone and rules, and an "allowed roles" setting; default = all employees, no extra text.

### Skip

- Client billing, bill numbers, taxes, job schedules and repeat series in Time Tracker: client billing and job planning are project / services work, outside core HR; YukthiX already has project billing for staffing firms.
- Timer and start-end time logs, overlap rules, IP / geo on timers: Indian SMEs fill daily hours; a timer adds a lot for little gain.
- Iframe web forms on any service: only careers needs to be public (3285); internal forms stay behind sign-in for safety.
- Course discussions and letter-grade grading: low demand in SME training; Assessments already covers tests.
- Overtime from time logs and 7th-day rule: Indian OT is paid from attendance under the Factories Act, which YukthiX already does.
- Max files per employee: storage is billed per company; a cap adds no value.
- Blended courses in one record: classroom + self-paced can run as two linked courses.

## Onboarding (other tabs)
- Onboarding survey templates (default "General Onboarding Feedback Survey", 10 questions).
- Permissions: chosen users manage offer/appointment letters; record permissions per role; **field permissions per role**; import/export per role; tabular section (e.g. Education) add/edit/delete per role.

## Employee Information (other tabs)
- **HR Process**: Department Change, Location Change, Designation Change as processes (approval flows); custom field repository shared across forms.

## LMS (other tabs)
- Course Request form; **course enrolment approval** by course admin.
- Permissions: who can create / share / moderate (publish or approve) learning plans, self-paced, blended, e-material courses (all users, selected users, conditions; all trainers).
- Record permissions per role with data scope (no data / my / reportees / reportees + my / all) and view-edit-add-delete; field-level permissions; import/export per role.

## Files (other tabs)
- Reminders to admins on organisation file expiry; **automatic archiving** of files older than a retention period.
- Restrict file admin to Super Administrator only; **IP restriction and geo restriction** for access to modules.

## Employee Engagement (other tabs)
- Engagement administrators (Super Admin only unless granted); managers add surveys only for reportees, department heads only for their department; admins see only surveys they made or that are shared with them.
- Notification templates: new survey, manual survey, reminder to complete, period extended.

## Leave Tracker (Automation, Permissions)
- **Compensatory Off Scheduler** (automatic comp-off credit on a schedule).
- Leave administrators (named employees who can view / add / edit leave entries).
- Record permissions per role with data scope; **field permissions per role** on the leave form (reason, dates, unit, days/hours...).

## Attendance (Permissions)
- Attendance administrators (view / add / edit attendance and shift entries).
- IP restriction; **geo restriction** by named range for all or specific users, applied to attendance check-in/out and breaks, timer start/stop, and file access.

## Shifts / Time Tracker / Compensation / Letters / Travel (Automation, Permissions)
- Shifts: Blueprints (multi-stage processes) available on shift forms.
- Time Tracker: timesheet administrators; IP and geo restriction (same as attendance).
- Compensation: notification when a revision letter is published (editable template).
- HR Letters and Travel: Access Control with general roles and **specific roles** per form, data scope and field permissions.

## Not checked by the Part 3 code check (found after it ran)
Absent Scheduler, Present by Default groups, Shift Rotation, Compensatory Off Scheduler, Timesheet Scheduler, field-level permissions per role, IP/geo restriction for check-in and files, file expiry reminders and automatic archiving, workflow + blueprint builder, onboarding survey templates, HR processes for department/location/designation change, help desk notification switches, engagement survey scoping by manager/department head.

## Part 4: code check of the remaining items

Read-only check of branch test/yukthix-main, 14 Dec 2026, same path short forms as Part 3 (`src/...` = `apps/api/src/...`, `schema:N`, `reg:N`). "Already decided" = answer or item number in `docs/yukthix/reference/competitor-notes/compare-summary.md`.

| Feature | Zoho | YukthiX (Yes / Partial / No + file:line) | Already decided? |
|---|---|---|---|
| Absent Scheduler (mark or remind people who did not check in) | Yes | Partial: the hourly job src/time/time-jobs.ts:37 re-checks yesterday and today src/time/attendance.service.ts:926 and marks a day with no punch, leave or request as an exception src/time/attendance-ops.service.ts:252; reminders are by hand only (manager or HR "Nudge", once a day) src/time/attendance.service.ts:637; no automatic check-in reminder | |
| Present by Default groups | Yes | Partial: `attendance.mode` = `assumed_present` per legal entity / location / department / employment type, dated reg:627-633, used by the day engine src/time/day-engine.service.ts:56; no grade or named-people scope (e.g. "senior staff") | |
| Shift Rotation | Yes | Yes: shift patterns `weekly` or N-day `cycle` src/time/dto.ts:705, crew offset so crews rotate src/time/time-rules.ts:38-43; auto-roster schema:13525 | 2335 |
| Compensatory Off Scheduler | Yes | Yes: credits run with the 6-hourly accrual job src/time/time-jobs.ts:63 (holiday on a weekly off, roster-worked days src/time/leave-v2.service.ts:1394, expiry); `leave.comp_off.auto_from_roster` (off) reg:647, claim window and expiry reg:645, reg:652 | item 40 (D9), 2757, 2834 |
| Timesheet Scheduler (collect logs and submit automatically) | Yes | Partial: a timesheet is already one weekly grid src/time/timesheet.service.ts:397; daily nudge and cut-off reminder reg:765-767, job src/time/time-jobs.ts:63; no automatic submit at cut-off | gap item 23 |
| Field-level permissions per role | Yes | Partial: field access per role / self / manager with levels hidden / masked / view / edit and reach schema:4764, src/field-access/field-access.service.ts:181; applied to people profile, letters, documents, custom objects src/custom-objects/custom-objects.service.ts:364; not on leave / attendance / travel request forms | item 106, 3038, 3060, 3064, 3070 |
| IP / geo restriction for check-in and files | Yes | Partial: check-in geofence and office networks src/time/attendance.service.ts:24, :44; company sign-in IP allow-lists for the desk and admin surfaces src/auth/security-policy.service.ts:143, src/auth/auth.service.ts:270; no per-module (e.g. Files only) IP or geo rule | 2475, 3225 (D-069) |
| File expiry reminders and automatic archiving | Yes | Partial: company documents remind the uploader and document managers once before expiry src/library/company-docs.service.ts:166-193, days reg:215; employee documents remind the person src/documents/documents.service.ts:26; no automatic archiving of old files (only leaver data retention reg:441-443) | item 21, 2695-2697 |
| Workflow + blueprint builder | Yes | Yes: Workflow studio with event / time triggers, conditions, waits, approval steps and retries src/workflows/runner.service.ts:17-32, screen apps/web/app/yx/(app)/settings/workflows/page.tsx; webhook steps not run yet src/workflows/runner.service.ts:33 | 3040, 3062-3063 |
| Onboarding survey templates | Yes | Yes: `onboarding` survey type src/engage/dto.ts:43 with starter questions src/engage/engage-rules.ts:53, sent automatically after joining src/engage/dto.ts:91 | 2604, 2664 |
| HR processes for department / location / designation change | Yes | Partial: typed changes `transfer`, `redesignation`, `promotion` src/employee-history/history-rules.ts:7, requested then approved by someone else, previewed and lettered src/employee-history/employee-history.service.ts:49, :239; approval is one `employee.change.approve` holder, not in the approval rules editor src/workflow/approval-policies.ts:38-72 | |
| Help desk notification switches | Yes | Partial: each person turns kinds on or off (mandatory ones stay on) src/notifications/notification-types.ts:3, desk kinds :24-71; desk rules can add notices src/service-desk/desk-automation.ts:13-17; no desk-admin switch per event for all agents or requesters | 2877 |
| Engagement survey scoping by manager / department head | Yes | Partial: surveys are built company-wide by `engage.survey.manage` src/engage/surveys.service.ts:37-38, audience by location / department / group :126; managers see their own team's results only :15-16; a manager or department head cannot create a survey for their own people | 2669 |

Count: 4 Yes, 9 Partial, 0 No (13 rows).

### Worth adding

1. **Automatic check-in reminder** (Absent Scheduler): setting "remind people who have not checked in N minutes after shift start" (off / 30 / 60 / 120), off by default; marking absent is already automatic.
2. **Present by default for a grade or named people** (Present by Default): add grade and person scopes to `attendance.mode`; default stays `punch`.
3. **Automatic timesheet submit** (Timesheet Scheduler): setting "submit the week for approval at the cut-off", off by default; empty weeks never submitted.
4. **Auto-archive expired company documents** (Files): setting "archive company documents N days after expiry" (off / 30 / 90 / 180), off by default; archived files stay downloadable to document managers.
5. **Job changes in the approval rules editor** (HR processes): add transfer, redesignation and promotion as approval types; default = today's single `employee.change.approve` step.
6. **Desk notification switches** (Help desk): per desk, on / off per requester and agent event (submitted, status changed, closed, category changed, new comment); default all on, mandatory kinds locked on.
7. **Team surveys by managers** (Engagement): setting "managers and department heads may send surveys to their own people", off by default; the company's smallest-group rule still hides small teams.

### Skip

- Field-level permissions on leave / attendance / travel request forms: these forms hold few fields and record access already limits who sees them; field access on people data covers the sensitive fields.
- IP / geo rules per module (e.g. Files only): the company sign-in IP allow-lists and check-in geofence already cover the real risk; per-module rules add setup most Indian SMEs will not use (see D-069, 3225).
- Shift rotation, comp-off scheduler, workflow + blueprint builder and onboarding survey templates: already built (Yes rows); webhook steps in workflows are already planned.

# Part 5: Performance service (14 Dec 2026, after the account owner pressed "Getting started")
View only. Nothing saved; no appraisal cycle created (stopped at the "Create" step).

## Configuration
- **Primary methods**: KRA, Goals, KRA and Goals (independent), or **KRA vs Goals (goals linked under KRAs)**; plus feedback, skill set, competency, summary questionnaire with a final rating.
- **KRA**: who can view / add / tag-edit / delete (employee for self, reporting-to); approval when an employee adds or tags a KRA; **weights** with limits (tagged KRAs must not exceed 100 % or must equal 100 %), a weight range, sort by weight.
- **Goals**: SMART; extra access through employee look-up fields; weights; **archiving** (own goals only or all).
- **Feedback**: to anyone in the department or the whole organisation; **peer-to-peer** (not to people higher up) or **360** (including managers); **anonymous feedback**; categories (positive, negative, training, observation, reward); **request feedback** from anyone.
- **Skill set**: permissions (view / tag / upgrade / delete for self, manager, department head); approval for tagging and level upgrades; **mandatory document and reason for a level upgrade**; **skill matrix** with who can see it; skill levels 1–4 with colours; weights; **potential** derived from skills and levels, bands feed the **nine-box matrix**.
- Competency weights (not over 100 %). Salary link to the compensation service.
- **Appraisal templates**: yearly with hike (self + manager; goals, KRA, review questions; reviewer 1 level of reporting-to; stars with one decimal; hike appraiser = reporting manager; hike approval off), yearly with self and multi-rater, yearly with self and review.
- **Appraisal review**: order of sections; **employee feedback on the appraisal experience** with **automatic reopen** on conditions; hike as % or amount; multi-rater types (with "disable decline rating"); **normalisation** with mandatory reason and **an option for the employee to decline the normalised result**; restrictions: hide self-review from the reviewer until published, **final reviewer can close the review early**, reviewers can't also be multi-raters, **exclude people on notice or probation**, hide multi-rater status from employees, supporting documents when rating goals, module ratings in mail merge; **appraisal cycle built from continuous-review scores**.
- **Integration**: LMS courses in the appraisal cycle (reviewer can suggest courses); **attendance and leave figures shown on the review page**.
- **Continuous review**: monthly (or other) cadence on goals (incl. pending ones), KRA, competency, questions; review window day X to Y; self review first; reviewers by reporting level; guideline document; notifications; applicability and exemptions; exclude notice/probation; rating 0–5 numbers with comments; who shares results.
- Reports: admins-only export; extra employee fields in exports; **nine-box category names editable**.
- **Rename terms** (KRA, goals, multi-rater → "360 degree", hike...). **E-signature for appraisal letters**.

## Extend service, automation, permissions
- Forms: self appraisal, performance appraisal, goals, multi-rater review (custom fields, custom buttons).
- System notifications for self appraisal (start, submitted, end reminder), appraisal (start, **one digest email per reviewer listing all appraisees**, end reminder, final review done, published, **reviewer changed**), skills (assigned, upgraded, to employee and manager), feedback (requested, received), goals (assigned, completed).
- **Performance administrators** limited to chosen admins; custom admins; access by look-up fields; **normalisation managers**; **only selected admins can delete appraisal cycles**.
- Record permissions per role (no data / my data / reportees / reportees + mine / all) and field permissions per role on goals.

## Operations
- Methods per designation, department, location: KRA, competency, skill set, review questions, summary.
- Appraisal: appraisal cycles, **salary hike cycle** (separate), **review extension**; create a cycle from a template or from scratch choosing self / multi-rater / manager review and post-steps normalisation and salary hike. Import and export.

## Part 5 YukthiX code check

Read-only, 14 Dec 2026, in `C:\D-drive\exam-app-org` (no build, tests or browser). Paths: `API` = apps/api/src, bare file names = API/performance, `REG` = API/org-structure/settings-registry.ts, `SCH` = apps/api/prisma/schema.prisma, `KIT` = packages/yx-ui/src. Bullets that bundle several features are split into rows. Note: REG line numbers in the functional review and matrix are about 3 lines off today (e.g. `perf.goal.approval` is now REG:317, not 314).

| # | Zoho item | YukthiX | Evidence | Already decided |
|---|---|---|---|---|
| **Configuration** | | | | |
| 1 | Primary methods: KRA, goals, goals linked under KRAs; plus feedback, skills, competency, summary questions | Yes | OKR and KPI goals dto.ts:307; a goal links to a parent SCH:11329, cascade goals.controller.ts:150; review sections goals / competencies / values / questions / overall perf-rules.ts:6 | |
| 2 | KRA access: view, add, edit, delete for self and reporting-to | Yes | owner, manager chain and HR goals.service.ts:252-280 (scope check :265) | |
| 3 | Approval when an employee adds a KRA | Yes | `perf.goal.approval` manager / none REG:317; submit goals.service.ts:634-646 | |
| 4 | KRA weight limits (not over 100 / exactly 100), weight range, sort by weight | Partial | goal weights kept and the total shown as "X of 100" goals.service.ts:280, 640-643, but never enforced; review section weights must add to 100 perf-rules.ts:74-75 | |
| 5 | Goals: SMART, weights | Partial | weights yes (SCH `Goal.weight`); no SMART check | AI goal suggestions 3291 (off) |
| 6 | Extra goal access through employee look-up fields | No | access is the fixed chain rule only (row 2) | |
| 7 | Goal archiving (own or all) | Partial | drop a goal goals.service.ts:679; close a goal period :197; no archive list | |
| 8 | Feedback to anyone in the department or company; request feedback from anyone | Yes | "any colleague" feedback.service.ts:13; give feedback.controller.ts:84, requests :103-114 | |
| 9 | Peer-to-peer only (not upward) or 360 | Partial | quick feedback goes to anyone; 360 has peer / report / other peer-rules.ts:4; no company rule to stop upward feedback | |
| 10 | Anonymous feedback | Partial | anonymous only inside 360, groups of 3+ peer-rules.ts:44-48, REG:320; quick feedback is always named feedback.service.ts:13 | not decided |
| 11 | Feedback categories (positive, negative, training, observation, reward) | Partial | two kinds only: praise, suggestion dto.ts:446-447 | |
| 12 | Skill permissions; approval for tagging and level upgrades | Yes | person adds, manager confirms API/learning/learning-skills.service.ts:196, 161; manager assesses learning.controller.ts:545-549; all audited | 2673 |
| 13 | Mandatory document and reason for a skill level upgrade | Partial | optional 200-character note learning.controller.ts:177-181; a manager's assessment takes no reason learning-skills.service.ts:175 | |
| 14 | Skill matrix and who can see it | Yes | team matrix learning.controller.ts:521, person :540 (person, manager chain, L&D) | 2671 |
| 15 | Skill levels with colours | Yes | levels 1-5 learning.controller.ts:174, 179; competency levels starters.ts:97 | |
| 16 | Skill weights; potential worked out from skills, feeding the 9-box | No | potential is set by hand with a reason calibration.service.ts:226-238, from the manager's proposal (SCH `Review.proposedPotential`) | |
| 17 | Competency weights (not over 100 %) | No | role map holds an expected level only SCH:11296 | kept as is (2880) |
| 18 | Salary link to compensation | Yes | comp cycle built from released reviews comp.service.ts:23-27; routes comp.controller.ts:52-122 | |
| 19 | Appraisal templates (yearly with hike, with multi-rater, with review) | Yes | starters starters.ts:42, from-starter setup.controller.ts:18; versioned templates :49-86. Ratings in whole or half points perf-rules.ts:12 (not one decimal) | |
| 20 | Order of sections | Yes | `ReviewTemplateSection.seq` SCH:11226 | |
| 21 | Employee feedback on the appraisal, with automatic reopen | Partial | acknowledge with comment reviews.controller.ts:176, disagree :189, escalated dispute b3.controller.ts:87-147; reopen is by HR with a reason reviews.service.ts:946, never automatic | |
| 22 | Hike as % or amount | Partial | % only review-dto.ts:457-461; amount is worked out comp-rules.ts:50-53 | |
| 23 | Multi-rater types; "disable decline rating" | Yes | peer / report / other; manager approves or declines nominations peer.service.ts:207-228 | Q4 |
| 24 | Normalisation with a mandatory reason | Yes | reason required calibration-rules.ts:73-79; `CalibrationChange` SCH:11827; facilitators only (`perf.calibration.facilitate`) | |
| 25 | Employee may decline the normalised result | Partial | disagree within 15 days of release REG:319 and dispute; not tied to the calibration change, and the person is not told a change was made | |
| 26 | Hide self review from the reviewer until … | Yes | `perf.self_review.visible_to_manager` REG:318 | |
| 27 | Final reviewer can close the review early | No | optional stages and send back reviews.controller.ts:163 exist; no early close | |
| 28 | Reviewers cannot also be multi-raters | Yes | nominees are never the employee or their manager peer.service.ts:14-15 | |
| 29 | Exclude people on notice or probation | No | eligibility has only cut-off months, leavers whose exit date has passed, and protected leave review-rules.ts:9-15, 50-59; a person serving notice is reviewed | |
| 30 | Hide multi-rater status from employees | Yes | no response carries its author peer.service.ts:16-19 | |
| 31 | Supporting documents when rating goals | No | `ReviewEntry` holds answers only SCH:11607; check-ins hold a note | |
| 32 | Module ratings in mail merge | No | letters come only from comp apply comp.service.ts:648 | |
| 33 | Appraisal cycle built from continuous-review scores | No | | |
| 34 | LMS courses in the cycle; reviewer suggests courses | Partial | a training need with source "review" is raised by hand learning.controller.ts:195 | idea C (Q8) |
| 35 | Attendance and leave figures on the review page | No | leave is read only for protected-leave eligibility reviews.service.ts:223 | |
| 36 | Continuous review (monthly, window, self first, 0-5 ratings) | Partial | goal check-ins with confidence (SCH `GoalCheckin`), reminder REG:378; quarterly cycles review-dto.ts:55; no rated monthly review | |
| 37 | Reports: admin-only export, extra employee fields | Partial | CSV behind `perf.report.view` calibration.controller.ts:85-91; fixed columns | |
| 38 | 9-box box names editable | No | names fixed in KIT/screens/growth/growth-logic.ts:197-203 | |
| 39 | Rename terms (KRA, goals, 360, hike) | No | no label setting | |
| 40 | E-signature for appraisal letters | Partial | comp letters are DSC-signed comp.service.ts:14, API/documents/letters/letters.service.ts:14; the review itself is acknowledged, not signed | |
| **Extend, automation, permissions** | | | | |
| 41 | Custom fields and buttons on performance forms | No | custom fields exist (SCH:1954) but nothing in API/performance uses them | |
| 42 | Notifications (self, appraisal, skills, feedback, goals; reviewer digest; reviewer changed) | Partial | stage due, released, feedback requested and received, nominations, hand-overs, goal check-in due (reviews.service.ts:89, feedback.service.ts:103, goals.service.ts:796, handovers.service.ts); no per-reviewer digest | |
| 43 | Performance admins limited; normalisation managers | Yes | `perf.*` keys REG:54; `perf.calibration.facilitate` calibration.controller.ts | |
| 44 | Only selected admins can delete appraisal cycles | No | cycles cannot be deleted by anyone (no delete route in reviews.controller.ts:26-232) | |
| 45 | Record permissions per role (none / mine / reportees / all) | Yes | scope engine API/access/scope.ts, used in goals.service.ts:265 | |
| 46 | Field permissions on goals per role | No | | |
| **Operations** | | | | |
| 47 | Methods per designation, department, location | Partial | goal templates by department or designation (SCH `GoalTemplate`), competencies by designation (SCH:11296), cycle population; nothing by location | 2844 |
| 48 | Appraisal cycles, separate salary hike cycle, review extension | Yes | cycles reviews.controller.ts:44-110, extend :103; comp cycles comp.controller.ts:52-122 | |
| 49 | Create a cycle from a template or from scratch, with calibration and hike after | Yes | cycle templates reviews.controller.ts:32; calibration plan in the wizard SCH:11536; comp cycle linked to the review cycle | |
| 50 | Import and export | Partial | goal CSV (KPI only) goals.controller.ts:100, competency import setup.controller.ts:100, CSV reports; no import of past ratings | 2881, 3293; B10 |

Totals (50 rows): Yes 19, Partial 17, No 14.

### Worth adding (new, not already decided)
Each one gets a default and an HR setting per company; off by default where it changes behaviour.
1. Goal weight rule: `perf.goal.weight_rule` none / at most 100 / exactly 100, checked when goals are sent to the manager. Default none (as today).
2. Anonymous quick feedback: `perf.feedback.anonymous` off by default. When on, nobody sees the author (not the person, the manager or HR). Show the week, not the time. Hold it until the person has 3+ givers in the period. The author can be revealed only through the existing audited reveal (reason, admins told). No other export or report carries the author.
3. Feedback categories: `perf.feedback.kinds`, a company list. Default praise and suggestion (as today).
4. Leave out people on notice or on probation from a cycle: two cycle eligibility switches, with company defaults `perf.cycle.exclude_notice` and `perf.cycle.exclude_probation`. Default off. Each person left out shows in the eligibility list with the rule, and HR can still override with a reason (as today).
5. Reason, and an optional file, for a skill level raise: `learning.skill.raise_evidence` off / reason / reason and file. Default off. Audited.
6. Tell the person when calibration changed their rating: `perf.calibration.tell_employee` off / on. When on, the released review shows "changed in calibration" with the facilitator's reason, and the existing disagreement and dispute route applies. Default off. The reason and audit trail stay as they are.
7. Supporting files on goal check-ins and on the self review's goal answers: `perf.review.attachments` off / on. Default off.
8. One daily email per reviewer listing every review waiting for them: `perf.notify.reviewer_digest`. Default off (separate emails, as today).
9. Hike as an amount: the manager may type an amount and it turns into a % against the matrix cell. `perf.comp.entry` pct / pct or amount. Default pct.
10. Company names for the 9-box boxes: `perf.nine_box.labels`. Default today's names.
11. Company names for "Goals" ("KRA", "Objectives"), "360" and "Hike": `perf.terms`. Default today's words.

### Skip
- Attendance and leave figures on the review page: leave includes maternity and other protected leave, which must never lower a rating. Showing it to reviewers invites that bias.
- Potential worked out from skill levels, and skill weights: potential stays a person's call with a reason (calibration.service.ts:226-238). A formula would hide why someone sits in a box.
- Automatic reopen from the employee's feedback: a reopen changes a rating, so it stays HR's decision with a reason. Disagreement and dispute already cover the employee's side.
- Competency weights: already decided to keep them without weights (2880).
- Final reviewer closes early: send back, extend and HR reopen cover it, and an early close skips people who are owed a say.
- Continuous rated monthly reviews, and cycles built from those scores: check-ins plus quarterly cycles cover it, and a second rating stream would double the work for managers.
- Peer-only (no upward) feedback rule: 360 already handles report-to-manager feedback anonymously. Blocking upward feedback cuts the most useful signal.
- Look-up-field access, field permissions on goals, custom fields and buttons on performance forms: goals hold few fields and the role scope already limits who sees them.
- "Only selected admins delete cycles": cycles cannot be deleted at all, which is safer.
- Module ratings in mail merge, extra employee fields in exports, methods by location: low value; cycle population and templates by department or designation cover the real need.
- LMS course suggestions from the reviewer: already listed as idea C (Q8, learning from review gaps).
- E-signature on appraisal letters: comp letters are already DSC-signed, and the review has acknowledgement.
- Data and law items (POSH reassignment, retention, PIP exit checks, outcomes by group, AI help, Slack and Teams, goal progress import): already decided in 3287-3293.

# Part 6: Offboarding service (14 Dec 2026, owner OK'd "Getting started", told not to save)
View only. The 3-step setup (preferences, permissions, clearances) was read but **not saved**; the settings pages behind it were read. No request was raised.

## Setup steps (not saved)
- Preferences: enable notice period, either **standard days** or **from an employee-form field**; default HR partner.
- Permissions: resignation raised by employee / reporting manager / HR partner; **termination** by reporting manager / HR partner; **deceased record** by HR partner. Termination and deceased records with no approval set are **finalised automatically**.
- Clearances to pick: IT, HR, admin.

## Exit flows
- Three flow types: **resignation, termination, deceased record**, each with its own flows **by criteria** (department, employee type...).
- A flow has 5 steps: preferences (notice period, **update employee status on approval**, HR partner, approval: 1 level of reporting-to then HR partner), clearances (owner, **due on the last working date**), exit interview (template, when to start), documents (experience letter, relieving letter), workflows on events (request added / edited / completed / status updated / cancelled / revoked: email alerts, checklists, custom functions).
- **Last working date**: employees may propose their own (else calculated from notice); **LWD only on working days** (shift to next or previous working day); show LWD to the employee **at submission or only after approval**.
- **Date of exit** on the employee record: set on approval (resignation) / on submission (termination), or only **on the last working date**; deceased always immediate.

## Extend service
- Forms: resignation, termination, deceased; clearance forms (IT, HR, admin) with custom fields; related custom forms; custom buttons.
- Clearance processes: process, form, owner, due date.
- **Exit interview template "General": 13 questions** (most / least engaging parts, one thing to change, support from manager and colleagues, workload and work-life balance, what would have made you stay, would you recommend us, enjoyed aspects, **1–10 rating**, growth opportunities, felt valued, pay and benefits, manager acknowledged feedback), plus intro and thank-you messages.
- Offboarding documents: experience letter, relieving letter templates.
- **Exit reasons list** (editable, reorderable): career opportunities, own business, moving abroad, higher studies, personal, work-life balance.

## Automation
- Emails per stage for the **manager, HR partner and exiting employee**: submitted, approved, rejected, cancelled, **revoked**, login disabled, completed. Termination and deceased have their own sets.
- Clearance emails: owner when a clearance starts, **due date changed**, **clearance reopened**; employee / HR partner / manager when all clearances are done. Exit interview: started, completed, HR told when done. Exit documents sent.
- **Exit scheduler**: runs daily at a set time; **disables login and updates employee status the day after the last working date**.
- Email templates for new / approved / rejected / **cancellation waiting for approval** per flow type. Workflow logs.

## Operations
- Track offboarding: in progress / completed / rejected / cancelled / **revoked**, filter by exit type and last-working-date year; manage requests; clearances list; add request.

## Part 6 YukthiX code check
Read-only check of the code on 14 Dec 2026 (no build, no tests). Paths are under apps/api/src unless they say otherwise. "Answer" is the decided answer in compare-summary.md.

| # | Zoho item | YukthiX | Evidence | Answer |
|---|---|---|---|---|
| 1 | Notice period: standard days, or from an employee-form field | Partial | Standard notice by legal entity, employment type and grade, dated (org-structure/settings-registry.ts:270-271; lifecycle/exits.service.ts:187-193). No notice taken from a field on the person | - |
| 2 | Default HR partner | Yes | HR step and case owner are the holders of lifecycle.exit.manage over the person, else the System Admins (lifecycle/exits.service.ts:196-201) | - |
| 3 | Resignation raised by employee / manager / HR partner | Partial | Employee only; acting for someone else is refused (lifecycle/exits.service.ts:295) | - |
| 4 | Termination raised by manager / HR partner | Partial | HR (lifecycle.exit.manage) only (lifecycle/exits.service.ts:399); a manager needs that key given to them | - |
| 5 | Deceased record raised by HR partner | Yes | Exit type `death`, date must be today or past (lifecycle/exit-rules.ts:7; lifecycle/exits.service.ts:449) | 3168 (deceased-person privacy requests need a second person) |
| 6 | Termination and deceased with no approval set are finalised at once | Yes | Only termination, probation termination and retrenchment need approval; the rest are accepted at once (lifecycle/exit-rules.ts:11; lifecycle/exits.service.ts:403) | 2644, 924 (exits take add-on approval steps only) |
| 7 | Clearances: IT, HR, admin | Yes | Five items: handover, IT, admin, finance, HR, plus one per asset and licence seat (lifecycle/exit-rules.ts:60; lifecycle/exits.service.ts:552) | 2718, 2825 |
| 8 | Three flow types, each with flows by criteria | Partial | Nine exit types (lifecycle/exit-rules.ts:7). The offboarding checklist template is picked by entity, location, department and employment type (lifecycle/journeys.service.ts:259-260) but not by exit type | - |
| 9 | Flow preferences: notice, status change on approval, HR partner, approval manager then HR | Yes | Manager step then HR step (lifecycle/exits.service.ts:327); status moves to "notice" on acceptance (lifecycle/exits.service.ts:519) | 2644 |
| 10 | Clearance owner, due on the last working date | Partial | Owners set (lifecycle/exits.service.ts:545-555). Clearance items have no due date (apps/api/prisma/schema.prisma:8663-8688); checklist tasks do (lifecycle/starters.ts:81-87) | - |
| 11 | Exit interview: template, when to start | Partial | Opens when the exit is accepted (lifecycle/exits.service.ts:567); one fixed form in code (lifecycle/exit-rules.ts:69-70) | 2604, 2664 (exit survey sent when a resignation is accepted) |
| 12 | Documents: experience and relieving letters | Yes | Issued the day after the last working day (lifecycle/last-day.service.ts:113-114). The experience letter can still be held (`true` at :114) | 3246 (experience letter never held; not built yet) |
| 13 | Workflows on events: email alerts, checklists, custom functions | Partial | Checklist with desk requests (lifecycle/exits.service.ts:529); events written to the outbox (lifecycle/exits.service.ts:336); no custom functions | 3250 (leaver webhooks) |
| 14 | Employee may propose their own last working date | Yes | `requestedLwd` used when later than the notice date (lifecycle/exits.service.ts:512); earlier goes through HR early release (lifecycle/exits.service.ts:831) | - |
| 15 | Last working date only on a working day | No | Calendar days and months only (lifecycle/exit-rules.ts:45) | - |
| 16 | Show the last working date at submission or only after approval | No | Always shown at submission (lifecycle/exits.service.ts:317-321) | - |
| 17 | Date of exit: on approval / submission, or on the last working date | Partial | Always on the last working date; a death or absconding case ends at once (lifecycle/last-day.service.ts:219, :63) | - |
| 18 | Custom fields on resignation, termination and deceased forms; custom forms and buttons | No | Fixed DTO (lifecycle/exit-dto.ts:13) | - |
| 19 | Clearance forms with custom fields; clearance processes | No | Item has note and recovery amount only (apps/api/prisma/schema.prisma:8663-8688) | - |
| 20 | Editable exit interview template (13 questions, 1-10 rating, intro and thank-you text) | No | Constant 5-question form (lifecycle/exit-rules.ts:70) | - |
| 21 | Offboarding document templates | Yes | Letter templates with relieving, experience, no-dues and family letters (documents/letters/fields.ts:419, :458) | - |
| 22 | Editable exit reasons list | No | Constant list (lifecycle/exit-rules.ts:22; lifecycle/exit-dto.ts:13) | 2747 (attrition split voluntary / involuntary) |
| 23 | Emails per stage (submitted, approved, rejected, cancelled, revoked, login disabled, completed) | Partial | Approval engine notices; HR withdrawal notice (lifecycle/exits.service.ts:434); withdrawal after acceptance needs approval (lifecycle/exits.service.ts:365). No "login closed" or "completed" notice | 2648 (approval email texts per event) |
| 24 | Clearance emails: owner on start, due date changed, reopened, all done | Partial | Owners told on start (lifecycle/exits.service.ts:802). No due date, no reopen, nobody told when all are done (lifecycle/offboarding.service.ts:239-247) | - |
| 25 | Exit interview emails: started, completed, HR told | Yes | Leaver told (lifecycle/exits.service.ts:812); HR told when answered (lifecycle/offboarding.service.ts:322) | - |
| 26 | Exit documents sent | Yes | "Your letter is ready" notice and email (documents/letters/letters.service.ts:950-962) | - |
| 27 | Exit scheduler: login off and status updated the day after the last working date | Yes | Hourly sweep (lifecycle/lifecycle-jobs.ts:60); login closed and employment ended (lifecycle/last-day.service.ts:89, :219) | - |
| 28 | Email templates per flow; workflow logs | Partial | Step panel with retry (lifecycle/last-day.service.ts:266) and audit rows; exit email texts are fixed | 2648 |
| 29 | Track offboarding: in progress, completed, rejected, cancelled, revoked; filter by type and year | Partial | The list leaves out withdrawn and rejected cases (lifecycle/exits.service.ts:901); legal entity filter only | 2994, 3015 (leaver's own exit view) |

Totals: 11 Yes, 12 Partial, 6 No.

Already built and ahead of Zoho: maternity-leave block on termination, retrenchment basis and IR permission, VRS, absconding timeline, death claim forms and nominees as payees, notice buy-out and early release, F&F hand-off, encrypted exit interview answers seen only with lifecycle.exit.confidential.view (lifecycle/offboarding.service.ts:313, :335).

Bug found in this check:
- A death in service emails the person who died. The family letter and the no-dues certificate are issued for the deceased person's record (lifecycle/last-day.service.ts:116-117). Issuing a letter tells the user linked to that record "Your ... is ready" by bell and email (documents/letters/letters.service.ts:950-962), and notifySystem does not skip closed logins (notifications/notifications.service.ts:154-157). Fix: on a death case, never send to the person's own account; send the notice to the family contact (HR) instead.
- Small: the exit notices in lifecycle/exit-extras.service.ts:89 put the company id where the exit case id belongs (`entityId: org`). The link is still right.

### Worth adding (new, not already decided)
Each has a default and an HR setting per company. Where it changes behaviour, it is off by default.
1. Deceased-person guard (with the bug fix above): once a death is recorded, nothing goes to the person's own account or email (no letters, payslips, surveys or reminders). Notices go to the family contact. Letters and dues go to the nominees or legal heirs (exit payees). Wording stays plain and kind. Always on (not a setting).
2. A second HR person confirms a death record before login closes and dues go to nominees. Setting off by default (today it is recorded at once).
3. Exit reasons list per company: add, rename, reorder and retire reasons, each marked voluntary or involuntary for attrition (2747). Default: today's 10 reasons.
4. Exit interview form per company: edit questions, an optional intro and thank-you text, versioned. Answers stay encrypted and private to HR. Default: today's 5-question form.
5. Clearance list per company: items, owner team and due day counted from the last working day. Owners get a reminder when an item is overdue. A signed-off item can be reopened with a reason (audited). Default: today's 5 items, due on the last working day.
6. Last working day on a weekly off or holiday: no change (default) / previous working day / next working day, from the person's holiday calendar.
7. HR records a resignation that came by email or on paper, with the file attached. The employee is told and can dispute it. Setting off by default.
8. Leaver notices: "your clearance is complete" to the leaver, the manager and HR, and "your staff login closes after your last day; use the alumni sign-in" a day before. On by default (notice only, no change to the flow).
9. Exit cases list shows withdrawn and rejected cases too, with filters for status, exit type and last-working-day year. No setting needed.

### Skip
- Custom fields, custom forms, custom buttons and custom functions on exit forms: covered by the general custom fields work and the leaver webhooks (3250); no exit-only builder.
- Separate flows per exit type: the checklist already picks by entity, location, department and employment type, and each exit type follows its own legal rules in code.
- Notice period from a field on the person: notice by entity, employment type and grade, dated, covers it; one-off changes go through early release or buy-out.
- Hiding the last working day until approval: the date comes from the company's own notice policy, so hiding it does not help anyone.
- Date of exit on approval or submission: YukthiX ends employment on the last working day, which PF, ESI and payroll need; an earlier date would make them wrong.
- Editable email texts per exit stage: approval texts per event are already decided (2648); other exit notices stay plain.
- Zoho's 13-question, 1-10 rating form as the starter: the shorter starter stays; item 4 lets HR add questions.
- Workflow logs: the step panel and audit already cover it.

# Part 7: Zoho Learn (14 Dec 2026, StromBay's hub on its own domain)
View only. Only features and settings noted, not the company's documents. The **Learning (courses) module is switched off** in this hub, so course screens could not be seen and were not switched on; this hub is used as a wiki (knowledge base).

## Structure
- **Hub** → **spaces** (each with logo, banner, description, and who can see it, e.g. "founders and CFO only", "admins only") → **manuals** → **articles**. Personal "my manuals / my articles", bookmarks, shared, explore.
- **Default spaces and default courses**: new members are enrolled automatically. Landing page choice. Hub name.

## Settings (18 pages)
- Users: managed from the Zoho One panel; roles (admin...); **user fields** by category with visibility (hub and portal users), field type, user-editable, mandatory.
- Branding: logo (with or without hub name), favicon light/dark, **theme colours** (accent, header background, header text, selected tab). **Custom domain** (wiki.company.com) and **custom sender email**.
- **Custom portals** for outside people (customers, partners) to see chosen articles and training; portal users counted separately.
- **Badges** to reward learners, mapped to courses/paths.
- Modules on/off: Knowledge (with **download every article's URL as CSV**), Learning, **integration with Zoho People**.
- Manage spaces, manuals, **tags** (shared by articles and courses).
- **External sharing** of manuals/articles with **password and expiry date**, listed in one place.
- **Article templates** (for example an SOP layout: purpose, scope, roles, steps, safety, revisions), draft or published.
- Policies: who can create spaces (everyone / admins / chosen users); external sharing on/off; private manuals; **archived articles in search** on/off; email notifications (user preference wins); **article export and print** on/off; chat bar; **AI article summary** on/off.
- Plan usage (users, spaces, manuals, courses, portals, storage). **Audit log** of every hub change. Integrations: **OpenAI AI assistant**.

## Reports
- Knowledge analytics, last 7 days: spaces / manuals / articles created, comments; new articles, edits, comments; **user activity** for each.

## Part 7 YukthiX code check
Read-only check of the code on 14 Dec 2026 (no build, no tests). Paths are under apps/api/src unless they say otherwise; "schema" is apps/api/prisma/schema.prisma. In YukthiX the "wiki" parts of Zoho Learn sit in Helpdesk knowledge (spaces, categories, articles), Policies (with acknowledgement) and People › Company documents; courses sit in Learning. "Answer" is the decided answer in compare-summary.md. There is no Learning functional review in docs/yukthix/review yet (only 01-07).

| # | Zoho item | YukthiX | Evidence | Answer |
|---|---|---|---|---|
| 1 | Hub → spaces (logo, banner, description, who can see) → manuals → articles | Partial | Spaces per desk or company-wide, audience agents / employees / public (schema:5270-5286; service-desk/kb.service.ts:175-190). Categories nest (parentId) and act as manuals (schema:5288-5298). No logo, banner or description; "who can see" is one of 3 audiences, not named people | 3298 (article visibility by group or entity) |
| 2 | Personal "my manuals / my articles", bookmarks, shared, explore | Partial | Follow an article and be told when it changes (service-desk/kb.service.ts:715, :671-673); employee help home with featured and recent (service-desk/kb.service.ts:1025). Learning catalogue and My learning (apps/web/app/yx/(app)/learning/catalogue). No saved list | - |
| 3 | Default spaces and default courses; new members enrolled automatically | Yes | Course rules by entity, location, department, designation and group; the daily check enrols joiners and movers (learning/learning-assign.service.ts:15, :183; schema:16390-16411). A company-wide employee space is open to every employee (service-desk/kb.service.ts:19-20) | 2606, 2745 |
| 4 | Landing page choice; hub name | No | Help home is fixed per space (/yx/help/<company>/<space>); only the space name is set | - |
| 5 | User fields by category: visibility, type, user-editable, mandatory | Partial | Company custom fields with a data class and "required" (custom-fields/custom-fields.service.ts:40; schema:1962). Not a separate set for a learning hub | - |
| 6 | Branding: logo, theme colours | Yes | Company logo and colours (organizations/organizations.controller.ts:247, :254; organizations/dto/update-branding-colors.dto.ts:8-12). No favicon per hub | - |
| 7 | Custom domain (wiki.company.com) | No | No domain field in the schema; help lives on the YukthiX domain | - |
| 8 | Custom sender email | Yes | Company sender addresses (organizations/org-sender-addresses.service.ts:30) | - |
| 9 | Portals for outside people to see chosen articles and training | Partial | Public spaces open without sign-in (service-desk/kb.service.ts:1100-1105); portal users read the employee spaces of their desks (service-desk/kb.service.ts:876-882). No training for outsiders | 2670 (external-trainer portal later), 3174-3188 |
| 10 | Badges for learners, mapped to courses / paths | No | Badges exist only on kudos (engage/dto.ts:220). Learning gives certificates with expiry and a verify code (schema:16482-16499). No learning paths table | 2603 (badges only on kudos); gamification and Open Badges later (batch G plan, M07 waves 5-6) |
| 11 | Modules on/off (Knowledge, Learning) | Yes | Settings › Modules (org-structure/modules.ts:37-38; org-structure/settings-registry.ts:88). Knowledge goes off with Helpdesk; Policies stay on (org-structure/modules.ts:23-25) | - |
| 12 | Download every article's URL as CSV | Partial | XML sitemap of a public space (service-desk/kb.service.ts:1144). No CSV, nothing for internal spaces | - |
| 13 | Integration with Zoho People | Yes | Same product and database: learning rules read job data; the person has a Learning tab | - |
| 14 | Tags shared by articles and courses | No | Articles have keywords (schema:5328), courses have skills (schema:16354); nothing shared | - |
| 15 | External sharing of manuals / articles with password and expiry, listed in one place | Partial | Only an employee's own letters and payslips: 1, 7 or 30 days, hashed token, stop sharing, every open audited, own list (documents/shares.service.ts:10-14, :36, :64, :73). No password. Articles: a whole public space only, no one-article link | - |
| 16 | Article templates (for example SOP), draft or published | Partial | Templates kept by publishers (service-desk/kb.service.ts:763-780; schema:5392); a new article can start from one (service-desk/kb.service.ts:444). Templates have no draft state; no SOP starter | - |
| 17 | Who can create spaces | Yes | Desk admins for their desk, Service Desk admin for company-wide spaces (service-desk/kb.service.ts:180). Fixed rule, not a setting | - |
| 18 | External sharing on/off | Partial | Public is a choice per space; no company-wide switch | - |
| 19 | Private manuals | Partial | Private only per space (agents audience); categories have no audience of their own (schema:5288-5298) | 3298 |
| 20 | Archived articles in search on/off | No | Retired articles never show to readers (service-desk/kb.service.ts:901-903) | - |
| 21 | Email notifications, the user's choice wins | Yes | Per-person notification choices (schema:1121) | - |
| 22 | Article export and print on/off | Partial | Print / Save as PDF on help pages (apps/web/app/yx/help/[org]/[space]/help-client.tsx:72). No switch | - |
| 23 | Chat bar | Yes | Ask YukthiX, the one floating assistant, answers from help articles (copilot/copilot-tools.ts:71; service-desk/kb.service.ts:1009) | Ask YukthiX decision (one assistant) |
| 24 | AI article summary on/off | No | The summary is typed by the author (schema:5314). A per-article "use in assistant" flag exists (schema:5329) | - |
| 25 | Plan usage (users, spaces, courses, storage) | Partial | Company usage page (billing/billing.controller.ts:22). No counts per module | - |
| 26 | Audit log of every hub change | Yes | Every space, category, article, review, publish, retire and delete is audited (service-desk/kb.service.ts:190, :473, :645, :665, :684, :710); courses too (learning/learning.service.ts:566, :586) | - |
| 27 | AI assistant integration (OpenAI) | Partial | Ask YukthiX reads YukthiX's own help space only, not the company's articles yet (service-desk/kb.service.ts:1009-1013) | 3298 (Ask YukthiX reads the desk's own articles) |
| 28 | Knowledge analytics: created, edited, comments, activity per user | Partial | Content-gap report: searches with no result or no click, solved tickets with no article (service-desk/kb.service.ts:1159); health score from views and feedback (service-desk/kb.service.ts:72, :302); feedback with a comment (schema:5418-5428). No weekly created / edited counts. Reading is counted without a user id on purpose (service-desk/kb.service.ts:22) | - |

Totals: 9 Yes, 13 Partial, 6 No.

Already built and ahead of Zoho: a second person approves each article version before it is published (service-desk/kb.service.ts:630-665); review-due and expiry dates that flag or hide an article (service-desk/kb.service.ts:1213); Hindi, Tamil and Telugu translations; Policies with versions, click or code acknowledgement, reminders, a second-person publish and an evidence CSV (policies/policies.service.ts:615; org-structure/settings-registry.ts:162-194); company documents with expiry (library/company-docs.service.ts); SCORM, sessions with QR check-in, mandatory training rules and certificates with a public verify page.

No bug found in this check. (Changing a space's audience does update its articles, through a database trigger: apps/api/prisma/migrations/20261018000000_service_desk_knowledge/migration.sql:300-315.)

Gap against a decided plan: learning paths (ordered courses, for example an onboarding path) are in the batch G plan but no table or screen exists.

### Worth adding (new, not already decided)
Each has a default and an HR setting per company. Where it changes behaviour, it is off by default.
1. Share one help article or policy with an outsider (a candidate before joining, a contractor, an auditor): link for 1, 7 or 30 days, plus a password or sign-in by an email code, stop sharing at once, every open audited, all live links listed in one place for HR. Built on the existing letter-share code. Setting off by default; Special-class content can never be shared.
2. Company switch "public help spaces allowed", off by default. Making a space public publishes every article in it at once, so it asks for a confirmation and a second person, and is audited.
3. Starter templates for HR: SOP (purpose, scope, roles, steps, safety, revisions), how-to and onboarding page; templates get draft and published states. On by default (only adds choices).
4. Saved items for employees: save articles, policies and courses to one "Saved" list. No setting needed.
5. Knowledge activity report for staff: articles created, edited, published and retired, and feedback comments per week, by space and author. Counts only; readers stay unnamed (DPDP). No setting needed.
6. CSV of the article list for HR (number, title, space, state, owner, review due, address), audited on export. No setting needed.
7. AI article summary: the company's AI drafts the short summary, the author checks it before publish. Setting off by default (AI credits).
8. Shared tags on articles, courses, policies and company documents (for example "new joiner", "safety"), so one tag shows a person everything on that topic. Default: no tags.

### Skip
- Custom domain and per-hub favicon: help stays on the YukthiX domain with the company's logo and colours; a custom domain needs certificates and DNS work for little HR value.
- Landing page choice and hub name: one help home per space is enough for an HR suite.
- Logo, banner and description per space: decoration, not HR value.
- A separate user-field set for the learning hub: company custom fields already cover it.
- Learner badges: decided to wait (2603; gamification and Open Badges later); certificates cover proof of training.
- "Archived articles in search": retired articles stay hidden; showing old SOPs or policies in search can mislead people.
- A switch to block print and export: people can still take screenshots, so it gives false comfort; the sharing rules in item 1 are the real control.
- Separate chat bar and OpenAI integration: there is one assistant, Ask YukthiX (decided); reading company articles is already decided (3298).
- Per-person reading activity: reading is counted without names on purpose (privacy); mandatory reading is done through policy acknowledgement or a training rule.
- Plan usage counts per module and separately counted portal users: billing matter, not part of this area.
- General wiki features with no HR use (open space creation by everyone, personal manuals, explore feeds): YukthiX is an HR suite, not a general wiki.

# Part 7b: Zoho Learn courses (14 Dec 2026, Learning switched on with the founder's OK, one test course "YX test - delete me" with one quiz lesson made, read, then the course deleted and Learning switched back off; it shows in StromBay's audit log)

## Admin (only when Learning is on)
- Settings add **Courses, Question banks, Categories (with subcategories)**, and a policy **who can create courses** (everyone / admins / chosen users). **Default courses**: new members enrolled automatically.
- Learning menu: My learning, My authoring, Explore (public courses), Question bank. Create: **course, learning path** (courses in a set order), **question bank**, **SCORM import**.

## Course builder
- Lessons and **chapters**; **AI course outline**; course branding, tags, **co-authors**, resources; preview; publish.
- Lesson content types: **video, blocks, text, assignment, quiz, document, SCORM**.
- Tabs: Overview; **Reports** (total learners, yet to start / in progress / completed, average progress, **time spent**, per-lesson table, by users or **cohorts**, **funnel** started → completed, **export XLSX**); **Learners** (direct users or **cohorts = whole spaces**, completion %, status); **Automation = course reminders** (event: **days after enrolment / days before course expiry / on a date**; to all / yet to start / in progress; once or repeat; **email, in-app, or both**); Settings.
- Course settings: name, description, permalink; **expiry date-time** (or never); **enrolment: hub users self-enrol (optionally with admin approval) or added learners only (auto-enrolled)**; **expected duration**; navigation **free or sequential**; let learners mark complete themselves; ratings; **certificates (custom or default designs)**; **badges**; rename the completion buttons; **read acknowledgement after each lesson**; delete course.

## Quiz
- Question types: **single choice, multiple choice, fill in the blank, descriptive**, or **from a question bank (pick or random)**. Per question: custom feedback, score.
- Quiz settings: **pass mark required to continue**, pass score, show score, **attempts (limit or unlimited)**, **block copying questions / pasting answers**; evaluation: **manual marking for descriptive / all / failed attempts**; **overall timer (auto-submit) or per-question timer**; reveal correct answers; review answers; **randomise questions, shuffle choices**, allow skip, allow going back; **drip release date**; lesson discussions; quiz URL.

Not seen: the learning-path builder and the question-bank editor (both need saving a record; skipped to keep changes to one test course).

## Part 7b YukthiX code check
Read-only check of the code on 14 Dec 2026 (no build, no tests). Paths are under apps/api/src unless they say otherwise; "schema" is apps/api/prisma/schema.prisma; "runtime" is apps/exam-runtime/src. "Answer" is the decided answer in compare-summary.md. Not repeated from Part 7: default courses and auto-enrolment (#3), badges (#10), modules on/off (#11), shared tags (#14), audit (#26).

Key point: YukthiX has a full quiz engine, but it is the **assessments** engine for candidates (an invitation belongs to a candidate, schema:1030). Learning courses have no quiz item yet: items are PDF, video, link or SCORM only (schema:16374-16375). The plan is to add a "test" course item that uses the assessments engine and its question bank (2677, 3020). So the quiz rows below say what the engine already does; none of it is reachable from a course today.

| # | Zoho item | YukthiX | Evidence | Answer |
|---|---|---|---|---|
| 1 | Settings: courses, question banks, categories with subcategories | Partial | Course list for L&D with item and learner counts (learning/learning.service.ts:526-537). Question bank lives in Assessments (questions/bank/question-bank.service.ts; questions/questions.controller.ts:29). No course categories; courses carry skills only (schema:16354) | 2677, 3020 |
| 2 | Who can create courses (everyone / admins / chosen users) | Yes | Only people with learning.manage (learning/learning.controller.ts:352-353); roles decide who has it. Not "everyone" | - |
| 3 | Menu: My learning, My authoring, Explore, Question bank | Partial | My learning, catalogue, courses, certificates, sessions, compliance, skills (apps/web/app/yx/(app)/learning/*). No question bank in Learning | 2677 |
| 4 | Create: course, learning path, question bank, SCORM import | Partial | Course (learning/learning.service.ts:565); SCORM 1.2 / 2004 (learning/scorm.ts; schema:16448-16470). Learning paths are drawn only (packages/yx-ui/src/screens/growth/learn-admin.tsx:36, :113), no table | 2781; paths in batch G plan |
| 5 | Lessons and chapters | Partial | Ordered items, each required or optional (schema:16368-16385). No chapters | - |
| 6 | AI course outline | No | Design only (packages/yx-ui/src/screens/growth/lrn-16.stories.tsx) | 2607, 3021 |
| 7 | Course branding, tags, co-authors, resources | Partial | Optional items act as resources (schema:16377 required). Skills act as tags (schema:16354). One creator only (schema:16359); no branding | - |
| 8 | Preview; publish | Partial | Publish needs a required item; retire takes it off the catalogue (learning/learning.service.ts:737-746). No learner preview for the author | - |
| 9 | Lesson types: video, blocks, text, assignment, quiz, document, SCORM | Partial | Video, PDF, link, SCORM (schema:16374-16375). No text/blocks, assignment or quiz item | 2606, 3020, 3021 |
| 10 | Reports: totals, status counts, average progress, time spent, per-lesson table, cohorts, funnel, export | Partial | Learner count per course (learning/learning.service.ts:533-534); compliance dashboard and audited CSV for mandatory courses only (learning/learning-reports.service.ts:1-4, :113-130); one person's progress (learning/learning-reports.service.ts:164-198). No per-course status, per-item, funnel or time spent | 2608 (scores Confidential) |
| 11 | Learners: direct users or cohorts, completion %, status | Partial | Rules by entity, location, department, designation and groups (schema:16390-16411); managers nominate to sessions (learning/learning-sessions.service.ts:316). No "add these named people" for a self-paced course; no per-course learner list | 2745 (groups) |
| 12 | Course reminders: days after enrolment / before expiry / on a date; to all / not started / in progress; once or repeat; email, in-app or both | Partial | Fixed 7 and 2 days before the due date, then manager and HR after a set number of days (learning/learning-assign.service.ts:14-17, :232-233; settings-registry.ts:217, :219). Only enrolments with a due date get them; nothing for "not started N days after enrolment" | 2609 |
| 13 | Name, description, permalink | Yes | schema:16337-16338; each course has its own address (/yx/learning/courses/<id>) | - |
| 14 | Course expiry date-time | Partial | Certificate valid for N months (schema:16349) and a renewal enrolment 30 days before. No date when the course itself closes | 2609 |
| 15 | Enrolment: self-enrol (optionally with approval) or added learners only | Partial | Self-enrol, or ask through Approvals (schema:16347; learning/learning.service.ts:218-237, :279-280). Every published course shows in the catalogue (learning/learning.service.ts:152); no "assigned only" course | - |
| 16 | Expected duration | Yes | Course minutes and item minutes (schema:16344, :16376) | - |
| 17 | Navigation free or sequential | Partial | Free only: any item can be marked done in any order (learning/learning.service.ts:367-392) | - |
| 18 | Learners mark complete themselves | Yes | learning/learning.controller.ts:306; learning/learning.service.ts:367 | - |
| 19 | Ratings | Partial | Session ratings only (learning/learning-feedback.service.ts:120; learning/learning.controller.ts:609). No rating of a self-paced course | - |
| 20 | Certificates, custom or default designs | Partial | One fixed design with validity and a verify code (learning/learning.service.ts:784-797). The test certificate template (schema:2105) is not used for courses | - |
| 21 | Rename completion buttons | No | - | - |
| 22 | Read acknowledgement after each lesson | Yes | Marking an item done is the learner's own confirmation (learning/learning.service.ts:367) | - |
| 23 | Delete course | Partial | Retire, blocked while an active rule uses it (learning/learning.service.ts:746); items can be deleted (learning/learning.controller.ts:389). No hard delete, so training records stay | - |
| 24 | Question types: single, multiple, fill in the blank, descriptive | Partial | Engine: single_mcq, multi_mcq, true_false, code, essay, file_upload, spoken (questions/dto/create-question.dto.ts:36). No fill in the blank. Not in courses | 3020 |
| 25 | Questions from a bank, picked or random | Partial | Engine: fixed sections or a random pool by tags (schema:901, :941; exams/exams.service.ts:1140). Not in courses | 2677, 3020 |
| 26 | Per question: custom feedback, score | Partial | Engine: marks and negative marks (schema:606-607), rubric for essays. No feedback text per question for the learner | - |
| 27 | Pass mark required to continue; pass score | Partial | Engine: pass % (schema:818) and a section minimum. No course to "continue" in | 3020 |
| 28 | Show score | Partial | Engine: none / pass-fail / score / breakdown (exams/dto/create-exam.dto.ts:4; runtime attempts/attempt.service.ts:2350-2356) | - |
| 29 | Attempts: limit or unlimited | No | One invitation is one candidate attempt (schema:1027-1030); no retake count | - |
| 30 | Block copying questions / pasting answers | Partial | Engine: copy_paste signal with block enforcement (exams/dto/create-exam.dto.ts:25; schema:861 proctoringEnforcement). Candidate tests only | - |
| 31 | Manual marking: descriptive / all / failed attempts | Partial | Engine: written answers marked by hand, blind and second marker (schema:1244; assessments/marking/marking.service.ts; settings-registry.ts:127-128). No "mark all" or "failed only" mode | - |
| 32 | Overall timer with auto-submit, or per-question timer | Partial | Engine: overall time with auto-submit (schema:817; runtime grading/attempt-settlement.service.ts:211). No per-question timer | - |
| 33 | Reveal correct answers; review answers | No | "Breakdown" shows score parts, not the right answers (runtime attempts/attempt.service.ts:2356) | - |
| 34 | Randomise questions, shuffle choices | Partial | Engine: both (schema:819; runtime attempts/attempt.service.ts:746, :761). Not in courses | - |
| 35 | Allow skip, allow going back | Partial | Engine: free movement and "mark for review" (runtime attempts/attempt.service.ts:888). No switch to stop going back | - |
| 36 | Drip release date | Partial | Engine: test availability window (schema:831-832). No release date on course items | - |
| 37 | Lesson discussions | No | - | - |
| 38 | Quiz URL | Partial | Engine: invite and walk-in links for candidates. Nothing for employees | - |

Totals: 5 Yes, 28 Partial, 5 No.

Gaps against decided plans: learning paths (batch G plan, "courses, paths and the player") have no table or screen; quiz courses "through the assessment engine" (2606) were not built in G3 and moved to the "test" course item (3020).

Bug seen: a declined or refused enrolment can be brought back to life. `markDone` blocks only `requested` and `cancelled` (learning/learning.service.ts:371-372); `itemDone` then sets the status to `in_progress` with only a version check, no status check (learning/learning.service.ts:389-390). So a person whose course request was refused (status `declined`, learning/learning.service.ts:328), or who declined a nomination (learning/learning-sessions.service.ts:336), can open the old enrolment, mark one item done, become `in_progress`, then finish the course and get a certificate (`completeIn` accepts `in_progress`, learning/learning.service.ts:465). The same goes for `no_show`, `failed` and `waitlisted`. Fix: allow item progress only when the status is `enrolled` or `in_progress`, and add that status filter to the update.

### Worth adding (new, not already decided)
Each has a default and an HR setting per company where noted. Where it changes behaviour, it is off by default. Quiz items reuse the assessments engine and question bank when the "test" course item (3020) is built; no second quiz engine.
1. Course report for L&D: learners by status (not started, in progress, completed, overdue), average progress, how many finished each item, started → completed, CSV export (audited). People in the viewer's scope only; scores stay Confidential (2608). No setting.
2. "Not started" reminder: N days after enrolment if nothing is done, for courses with or without a due date. Setting learning.reminder.not_started_days: off (default) / 3 / 7 / 14.
3. Items in order: a course option "open items one after another". Off by default (free order, as today).
4. Assigned-only courses: a course option "show in the catalogue". On by default (as today); off means only rules or L&D can enrol people.
5. Assign named people to a self-paced course from the course page, with a due date, audited. No setting.
6. A help article or policy as a course item (links to the existing knowledge or policy page, so there is no second text editor). No setting.
7. Learner rating of a self-paced course after completion (1-5 and a comment), shown to L&D as an average once 5 people have rated. Setting learning.course_rating: off by default.
8. Certificate signatory name and company logo on the learning certificate, reusing the company logo and the test certificate signatory field. Default: today's design.
9. With the test item: attempts limit for employee tests (setting per company, default 3, retake allowed after the result).
10. With the test item: a short explanation per question and "show correct answers after submit" per test. Off by default, so hiring-test banks are never shown.
11. With the test item: fill-in-the-blank question type in the shared bank (list of accepted answers, case ignored, auto-marked).
12. With the test item: "must pass to complete the course" per test item. On by default for new test items (nothing existing changes).

### Skip
- Course categories and subcategories: skills and the shared tags (Part 7 item 8) already group courses.
- Chapters: ordered items are enough for HR courses.
- Co-authors: everyone with learning.manage can edit every course, and the audit shows who changed what.
- Course branding, permalink choice, renaming completion buttons: decoration.
- Course expiry date-time: retire plus certificate validity and renewal (2609) cover it.
- Time spent: not reliable (a tab left open) and close to monitoring people; completion and progress are enough.
- Choosing email, in-app or both per reminder: each person's notification choice already wins (Part 7 item 21).
- Text and blocks lesson editor: item 6 reuses help articles and policies instead.
- Assignment lesson: the test item with a file_upload question and manual marking does the same job.
- Per-question timer, copy and paste blocking, manual marking modes: exam-grade controls; training tests should stay simple and unproctored.
- Drip release date: mandatory training is about finishing by a due date; release dates add little.
- Lesson discussions: the Engage feed and the helpdesk exist; another discussion place needs moderation.
- Quiz URL and public "Explore" courses: no outsiders in Learning (external-trainer portal is later, 2670).
- Hard delete of a course: retire keeps completions and certificates as training records.
- Learning paths, AI course outline, badges, question bank in Learning: already decided (batch G plan, 2607 / 3021, 2603, 2677 / 3020), so not new.

# Part 7c: Zoho Learn learning path and question bank (14 Dec 2026, founder said "check and delete it")
Learning switched on again; test learning path "YX test path - delete me" and test question bank "YX test bank - delete me" (one topic "test topic", no questions) created, read, both deleted; courses, question banks lists empty again; Learning switched back off.

- **Learning path**: outline of **sections and courses** (add existing courses); branding, tags, co-authors; tabs Overview, **Reports** (learners by status, average progress, time spent, per-course table, users or cohorts, funnel, XLSX export), **Learners** (users or cohorts), **Automation** (path reminders, same as course reminders), Settings (name, description, permalink; enrolment self / with admin approval / invited only and auto-enrolled; duration; **free or sequential order**; rating; **certificate**; badges; delete).
- **Question bank**: questions grouped by **topics**; types single choice, multiple choice, fill in the blank, descriptive; **CSV import**; share (co-owners); settings; **its own audit log**; delete. Courses pull from it by picking or at random.

# Part 7d: Zoho Learn remaining screens (14 Dec 2026, founder said "do it create it and delete it")
Created and removed: test manual "YX test manual - delete me" with a draft article (manual moved to the Company space trash; only a space admin can restore), test course "YX test course 2 - delete me" with one empty lesson (deleted permanently). Nothing published, nobody added, no key entered. Learning switched back off; checked after a page reload it shows Disabled. (Found that the earlier 14 Dec "switched off" had not stuck; the audit log shows only this account changed the hub settings today.)

- **Space settings**: General (name and description; policy "who can create manuals": everyone in the space / admins only / selected users; delete space), Members (search, Add members by name or email or Import; roles), Templates (space templates). Space menu: Info, Manage Members, Reorder Manuals, Templates, Settings, Trashed Manuals.
- **Knowledge menus**: My Manuals, My Articles, Bookmarks (manuals and articles), Shared (manuals shared with me), Explore (manuals shared with the whole hub); right-hand Activity feed.
- **Manual**: Share (space members as Reader / Contributor / Admin, named people, "everyone in the hub" switch); reading display (font, banner, full width, apply to everyone); menu Follow, Bookmark, Favourite, Notification settings (email / in-app per manual), Archived articles, Manage drafts, **Articles to verify**, Copy link, Move, Duplicate, Templates, **Mandatory read**, **Approval flow**, Trashed articles, Export (HTML zip or PDF), Audit log, Settings (ratings, comments, show views, allow export and print; move to trash).
- **New article**: blank, from template, import a file, or embed a PDF; default or Markdown editor; chapter. Editor menus: Insert (image, table, drawing, equation, embed or video, table of contents, link, bookmark, comment, page break, line, code), Widgets (audio, video, PDF viewer), Tools (AI "Ask Zia", spell check, word count); Publish with version notes or without notifying. (Publishing the test draft failed on Zoho's side, so the per-article options were not seen.)
- **Create forms**: badge (name, description); custom portal (name, description, public or private by invite); user fields (categories of profile fields with visibility, type, user-editable, mandatory); OpenAI integration asks for the customer's own OpenAI key (for AI course content).
- **Course**: Add learners by person, by whole space, or import; Publish choices: all hub users (option: admin approval) or added learners only (auto-enrolled); learner view: banner, continue course, % complete, lessons / incomplete / completed counts, Overview, Lessons, Ratings tabs, follow bell. Certificate: custom or about 8 default designs; the editor opened blank (Zoho error), not seen.

## Code check (done myself)
- Mandatory read = **Yes**: company documents carry an acknowledgement with a due date (library/company-docs.service.ts; schema ack_due_on).
- Article approval = **Yes**: help articles publish only after someone other than the author approves (service-desk/kb.service.ts:21, 637-654).
- Space roles, PDF/HTML export of a whole manual, per-manual notification choice, external portals, user's own OpenAI key: skipped (portals and outside sharing already decided in 3310 item 1; Ask YukthiX is our own assistant).
- Nothing new worth adding beyond 3309-3310.

Cleanup finished 14 Dec 2026 (founder: "delete it from trash too"): test manual permanently deleted from the Company space trash (trash shows "It's clean here"). StromBay Learn hub is back to its state before our visits: no test manuals, articles, courses, learning paths or question banks; Learning module Disabled. Zoho Learn review closed; answers 3309-3310.

# Part 8: Zoho People remaining screens (14 Dec 2026, founder said "do it"; view only, nothing saved, no check-in, no personal data recorded)

- **Employee home (My Space)**: check-in card with timer; tabs Activities, Feeds (status, announcements, approvals, mail alerts, holidays), Profile, Approvals, Leave, Attendance; week work schedule; "time logs not submitted today" nudge. Dashboard widgets: birthdays, new hires, favourites, quick links, announcements, leave report, holidays, my goals, pending tasks, my files, work and wedding anniversaries, engagement, sessions. Calendar; **Delegation** (hand approvals to someone for a date range).
- **Quick-add (+)**: candidate, offer and appointment letters, employee, department, designation, leave, address proof, bonafide and experience letters, travel request and expense, task, exit details.
- **Leave (employee)**: leave summary, requests, shift; apply form (type, dates, team email, reason); **Bradford score** shown to the employee (absence-pattern score). Team: who is on leave this week. Holidays by year.
- **Attendance (employee)**: week view with hours worked, check-in, payable / present days; regularisation and on-duty requests; shift.
- **Timesheets (employee)**: log time (project, job, billable), timesheets, jobs, projects, job schedule (day/week, clone, publish); team: clients.
- **Learning (employee)**: courses, learning plans, notes, assessments, skills, competencies; catalog, calendar, moderation, course requests.
- **Help desk (employee)**: Ask Us page with FAQ search and categories; request form: priority, subject, rich description, up to 5 files of 5 MB; My Requests.
- **Files**: personal uploads (private), department files, organisation files, shared with me / my role. **Engagement**: eNPS, pulse and engagement surveys. **Letters, Travel, Tasks**: form lists (Tasks also checklists, track tasks). **Compensation**: asks the person to sign in again before showing pay.
- **Team (manager)**: team space, department members with check-in state, approvals inbox with filters (status, approver, employee status).
- **Organisation**: announcements, policies (files), employee tree, department tree and directory, birthdays, new hires, calendar, locations.
- **Operations**: per-service admin lists; all-approvals inbox; employee list (Aadhaar / PAN / UAN masked); departments, designations; per-employee operations; leave: requests, holidays, customise balance. **Data administration**: import log, export log, activity log, localisation (rename system terms per language), monthly full backup (5 a month) with schedule, recycle bin (restore within 180 days).
- **Reports**: my / team / organisation reports; leave (daily status, availability, balances, encashment, loss of pay, data for payroll), attendance (daily status, late/early, office-in vs remote-in, presence hours, data for payroll, **muster roll**, **consecutive absences**), timesheets (logged hours by client, scheduled vs worked, data for payroll), performance (appraisal ratings and history, nine-box), learning, files (acknowledgement and consent receipts), compensation (salary distribution, trend, revisions); headcount, joiners and attrition trends, diversity, exits by experience; custom report builder on any form; **report schedules** emailed to people.
- **Company-wide settings**: users (login enabled / disabled / invited); organisation details; organisation policy (notifications on/off, chat bar, let employees hide birthday / anniversary / mobile, search by mobile, who changes profile photo and whether it needs approval); organisation structure (legal entity, business unit, division); locations (code, time zone), departments (code, lead, parent), designations; own domains and branded login URL; sender addresses; email authentication (DKIM, DMARC). Roles: general roles (admin, director, manager, team in-charge, team member), specific roles (data admin), function permissions per role (search, delegation, trees, birthdays, API access ...), service administrators with full / partial / no access, **applicability groups** (rule-based employee groups by role, designation, location, department, type, reused for access, forms, workflows, policies). Automation: workflows, blueprints (multi-stage processes), actions (email alerts, field updates, checklists, webhooks, custom functions, e-sign flow), templates, logs.
- **Marketplace**: Zoho and third-party integrations, FTP. **Developer space**: API per form, connections, functions, widgets, web tabs.
- **Zia (AI)**: off until enabled; Zoho key or bring your own key; custom instructions for tone; role-based access (admins by default); sensitive data not sent.
- Not seen: mobile app (not visible in a browser).

## Code check (done myself, 14 Dec 2026)
| Zoho item | YukthiX | Evidence |
|---|---|---|
| Approval delegation | Yes | workflow/approvals-engine.service.ts, time/leave.service.ts |
| Hide birthday / anniversary | Yes | engage/celebrations.service.ts, people/profile.dto.ts |
| Profile change approval (incl. photo) | Yes | people/profile.service.ts:43 correction tiers |
| Report schedules | Yes | jobs/scheduled-sweeps.module.ts, dashboard |
| Masked IDs | Yes | contract-labour and people masking |
| Sign in again for sensitive pages | Yes | step-up in access / account controllers |
| DKIM / DMARC check for sender domains | Yes | email/email.service.ts, service-desk/mail-auth.ts |
| eNPS and surveys | Yes | engage/surveys.service.ts |
| Nine-box | Yes | performance/calibration.service.ts |
| Scheduled full backup / export | Yes | account/scheduled-export |
| Rename company terms | Decided | 3306 item 11 |
| Muster roll | Partial | contract labour only (contract-labour/clra-rules.ts) |
| **Consecutive absences report / alert** | **No** | no match; absconding exists only as an exit type (lifecycle/exit-rules.ts:7) |
| **Absence-pattern (Bradford) score** | **No** | no match |
| **Rule-based employee groups reused everywhere** | **Partial** | applicability is per feature (payroll structures, statutory evaluator); no shared group |
| **Ask YukthiX: company instructions, which roles can use it** | **No** | no match |
