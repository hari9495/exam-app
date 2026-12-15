# Leave feature matrix: YukthiX vs Keka, greytHR, Zoho People, Darwinbox (14 Dec 2026)

Inputs: `functional-review-01-leave.md` (this folder), `../reference/competitor-notes/leave-deep-keka.md`, `leave-deep-greythr.md`, `leave-deep-zoho.md`, `leave-deep-darwinbox.md`, and `../reference/statutory/state-leave-minimums-2026.md`. Decisions already made are in `../reference/competitor-notes/compare-summary.md` (answers 2477, 2741, 3233-3240). They are marked "decided" below and are not asked again.

**How this was built**
- **YukthiX column:** each row checked in the code (repo `C:\D-drive\exam-app-org`, read-only, branch not changed). Paths are relative to the repo root. `API` = `apps/api/src`, `REG` = `apps/api/src/org-structure/settings-registry.ts`, `SCHEMA` = `apps/api/prisma/schema.prisma`, `UI` = `packages/yx-ui/src/screens/time`. "Yes" only where the code does it; a rule in the API with no screen is "Partial".
- **Competitor columns:** taken only from the four deep notes, which used official help centres and docs. No marketing pages were trusted on their own. Each cell carries a source tag; the URLs are listed under the table.
- **Values:** Yes / Partial / No / ?. "?" means the public source does not say either way. It is not a "No".

**Source limits (read before quoting)**
- **Keka:** all 209 Leave articles were read through the public Zendesk API. Article ids open at `https://help.keka.com/hc/en-us/articles/<id>`. Keka's mobile app is not covered by any Leave article, so mobile cells rest on the product page [marketing].
- **greytHR:** about 20 admin help articles and 29 monthly release digests. There is no article on the sandwich rule, and the plan comparison table is images only.
- **Zoho People:** Administrator Guide 5.0 (Leave) was readable. Some details (carry forward styles) come from the older admin guide. The approvals engine is described in `people-deep-zoho.md`.
- **Darwinbox:** the help centre needs a login and there is no leave product page. The best public evidence is Darwinbox's own connector tool list (names of actions, not their rules). So: **Darwinbox "Yes" = a named action exists in the tool list or API; "Partial" = marketing claim only or a narrower action; "?" = nothing public.**

## Matrix

| # | Feature | YukthiX | YukthiX evidence (file:line) | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|---|---|
| **Leave types and policy** | | | | | | | |
| 1 | Custom leave types, with a starter set of Indian types | Yes | API/time/time.controller.ts:289 (`setup/types`), :296 (starters); API/time/setup.service.ts:39-47 (CL, SL, EL, ML, PL, CO, LWP) | Yes [K1] | Yes [G1] (types gallery) | Yes [Z1] (India template) | Partial [D1] (`get_leave_types` only) |
| 2 | Eligibility by gender, employment type or months worked | Yes | API/time/time-core.ts:54, 84, 86; HR one-person override, audited: API/time/leave.service.ts:478-491 | Yes [K1] (gender, marital status) | Partial [G27] (age only) | Yes [Z1] (gender, any employee field) | ? [D4] |
| 3 | Age limits on a leave type | **No** | No age rule in `LeaveRules` (API/time/time-core.ts:30-89) | Yes [K2] | Yes [G27] (added for menstrual leave) | ? [Z1] | ? [D4] |
| 4 | Policy by group (location, department, grade, employment type, entity, person) | Yes | API/time/dto.ts:419 (assignment scopes); ranking API/time/leave-rules.ts:143 (`pickPolicy`) | Yes [K3] | Yes [G2] (scheme by employee filter) | Yes [Z1] (+ per-person [Z2]) | Partial [D3] |
| 5 | Dated versions of leave rules and policies | Yes | SCHEMA:6447 (`LeaveTypeVersion`), :6474 (`LeavePolicyVersion`); a version in force never changes | No [K3] (a change hits everyone at once) | ? [G2] | Partial [Z2] (history, rerun) | ? [D4] |
| 6 | Leave year from any month, and change it later | Yes | REG:630 `leave.year_start_month`; short-year change API/time/leave-rules.ts:256, API/time/time.controller.ts:478-485 | Partial [K4] (fixed once the plan is made) | Partial [G4] (leave year setting) | Partial [Z6] (custom period per work calendar) | ? [D4] |
| **Accrual** | | | | | | | |
| 7 | Monthly or yearly credit | Yes | API/time/time-core.ts:185 (`frequency`); API/time/time-maths.ts:200 (`accrualsDue`) | Yes [K5] | Yes [G5] | Yes [Z1] | ? [D4] |
| 8 | Quarterly or half-yearly credit | **No** | API/time/time-core.ts:207 accepts only `yearly` or `monthly` | Yes [K5] | Yes [G5] | No [Z1] (yearly, monthly, weekly, instant) | ? [D4] |
| 9 | Pro-rata for joiners and leavers | Yes | API/time/time-core.ts:186 (`proRata`); API/time/time-maths.ts:200 (`joinedOn`, `exitedOn`) | Yes [K6] | Yes [G5] (joiners), [G22] (leavers) | Yes [Z1] | ? [D4] |
| 10 | Joining cut-off day (join after a set day, less or no leave that month) | **No** | Pro-rata is on or off plus rounding only (API/time/time-core.ts:186-187) | Yes [K6] | ? [G5] | Yes [Z1] (first and last month day bands) | ? [D4] |
| 11 | Credit by days worked (1 day per N days) | **No** | No worked-day credit in API/time/time-maths.ts:200; the factory rule only checks 240 days (API/time/leave-rules.ts:85-93) | Yes [K7] | Partial [G6] (grant from work days; "1 per 20, carry the rest" not possible [G5]) | Yes [Z1] | Partial [D7] |
| 12 | More leave with service (bands) | Yes | API/time/time-core.ts:193 (`bands`); API/time/time-maths.ts:137-158 | Yes [K8] | ? [G5] | Yes [Z1] (experience-based) | ? [D4] |
| 13 | Probation rules and a wait before the first credit | Yes | REG:636 `leave.probation.leave`; API/time/time-core.ts:48, 88; API/time/time-maths.ts:172 (`afterWait`) | Yes [K10] | Partial [G5] (no auto grant for joiners) | Partial [Z1] ("effective after" only) | ? [D4] |
| 14 | Balance ceiling | Yes | API/time/time-core.ts:191 (`maxBalance`); API/time/time-maths.ts:182 (`ceilingLapses`) | Yes [K9] | ? [G3] | Yes [Z1] | ? [D4] |
| 15 | No credit during long unpaid leave or sabbatical | Yes | REG:668 `leave.long_absence.accrues`; API/time/time-core.ts:80; API/time/leave-v2.controller.ts:168 | Yes [K11] | ? [G5] | Partial [Z1] (minimum worked days) | ? [D4] |
| **Carry forward and year end** | | | | | | | |
| 16 | Carry-forward cap, the rest lapses | Yes | API/time/time-core.ts:189 (`carryForwardMax`); API/time/leave-rules.ts:214 | Yes [K12] | Yes [G7] | Yes [Z10] | ? [D4] |
| 17 | Carried-forward leave expires on a date | **No** | Carried days stay until used; only comp-off expires (API/time/leave-rules.ts:18) | Yes [K13] | ? [G7] | Yes [Z10] | ? [D4] |
| 18 | Year-end run (carry, pay out, lapse), pending requests checked first | Yes | API/time/time.controller.ts:468; API/time/leave.service.ts:1671 (pending), :1687 (posting) | Yes [K14] | Yes [G7] (auto run, rollback) | Yes [Z1] (automatic at reset) | ? [D4] |
| 19 | Year-end preview | Yes | API/time/time.controller.ts:462; API/time/leave.service.ts:1583 | Yes [K14] | ? [G7] | ? [Z1] (no preview documented) | ? [D4] |
| **Encashment** | | | | | | | |
| 20 | Cash in leave while working, with limits | Yes | API/time/leave-v2.controller.ts:62-67; REG:650-652; API/time/leave-rules.ts:39 | Yes [K15] | Yes [G8] | Partial [Z10] (at reset only) | Yes [D1] (`submit_leave_encashment`) |
| 21 | Year-end pay-out sent to payroll | Yes | API/time/leave.service.ts:1687 (one-time pay `leave_encashment`); REG:655-656 | Yes [K14] | Yes [G7] | Yes [Z7] | ? [D4] |
| 22 | Encashment at exit (F&F) with the tax exemption | Yes | API/payroll/fnf.service.ts:28; API/statutory/evaluator.ts:422 (`leaveEncashmentExempt`) | Yes [K16] | Yes [G8] | ? [Z7] | ? [D4] |
| **Comp-off** | | | | | | | |
| 23 | Comp-off claim with a time limit, expiry and half days | Yes | API/time/leave-v2.controller.ts:50; API/time/leave-v2.dto.ts:11 (0.5 or 1); REG:640, 647; API/time/leave-rules.ts:18 | Yes [K17] | Yes [G9] | Yes [Z4] | Partial [D1] (balance only) |
| 24 | Comp-off credited automatically from work | Yes | REG:642 `leave.comp_off.auto_from_roster`; API/time/leave-rules.ts:325; OT settled as comp-off API/time/time-rules.ts:175 | Yes [K18] | Yes [G10] | Yes [Z4] (scheduler) | ? [D4] |
| 25 | No OT pay and comp-off for the same day | Yes | API/time/leave-rules.ts:325-327 (a day already claimed or credited gets nothing more) | ? [K17] | Yes [G9] | ? [Z4] | ? [D4] |
| **Applying leave** | | | | | | | |
| 26 | Half-day leave | Yes | API/time/time-core.ts:34 (`halfDays`); `fromHalf` / `toHalf` on SCHEMA `LeaveRequest` | Yes [K19] | Yes [G16] | Yes [Z1] | ? [D4] |
| 27 | Quarter-day leave | **No** (decided, answer 2477: hourly permission instead) | Half days only (API/time/time-core.ts:34) | Yes [K19] | No [G5] (0.25 not allowed) | Yes [Z1] | ? [D4] |
| 28 | Hourly leave | Partial (decided, answer 2477) | Hourly permission in attendance, not a leave unit: REG:697-698 | Yes [K44] | Partial [G26] (short-leave permission) | Yes [Z1] | Partial [D1] (`submit_short_leave`) |
| 29 | Sandwich rule (weekly offs, holidays, half-day exception) | Yes | API/time/time-core.ts:31-33; API/time/time-maths.ts:44 | Yes [K19] | ? [G24] (no setting by name) | Yes [Z3] | ? [D4] |
| 30 | Sandwich only when leave is longer than N days | **No** | No threshold in the sandwich rules (API/time/time-core.ts:31-33) | Yes [K20] | ? [G24] | Yes [Z3] | ? [D4] |
| 31 | Notice days (refuse or warn) | Yes | REG:659 `leave.notice_days.default`; API/time/leave.service.ts:276-286 | Yes [K19] | Yes [G3] | Yes [Z1] | ? [D4] |
| 32 | Backdated leave limit HR can set | Partial | Fixed at 60 days, then HR records it (API/time/leave.service.ts:274); not a setting | Yes [K21] | Partial [G4] (previous year only) | Yes [Z1] | ? [D4] |
| 33 | Usage limits (min / max per request, per month, gap, days in a row) | Yes | API/time/time-core.ts:58-68; API/time/leave.service.ts:287-330 | Yes [K45] | Partial [G3] (limits exist, fields not listed) | Yes [Z1] | ? [D4] |
| 34 | Leave types that cannot be taken next to each other | Yes | API/time/time-core.ts:70 (`notWithTypes`); API/time/leave.service.ts:333-334 | Yes [K19] | ? [G3] | Yes [Z1] | ? [D4] |
| 35 | Certificate or document after N days | Partial | Employee ticks "I will give it", HR verifies (API/time/leave.service.ts:741; API/time/time.controller.ts:198); no upload until Documents (P05) | Yes [K22] | ? [G16] | Yes [Z1] | ? [D4] |
| 36 | Negative balance with a limit | Yes | API/time/time-core.ts:46 (`negativeLimit`); negative report API/time/leave-v2.dto.ts:135 | Yes [K23] | Yes [G20] | Yes [Z1] (block, borrow, mark as LOP) | ? [D4] |
| 37 | HR or manager applies on someone's behalf, with override | Yes | API/time/leave-v2.controller.ts:149; REG:660, 663; eligibility override API/time/leave.service.ts:478 | Yes [K24] | Yes [G14] | Yes [Z11] | ? [D4] |
| **Approvals** | | | | | | | |
| 38 | Multi-level approval set by HR, with reminders and escalation | Yes | API/workflow/approval-policies.ts:38 (`leave.request`, days condition); HR step API/time/leave.service.ts:778-786; remind 24 h, escalate 72 h, never auto-decides: :777 | Yes [K25] | Yes [G13] | Yes [Z13] | ? [D4] |
| 39 | Delegate approvals while away | Yes | API/workflow/approvals-engine.service.ts:452; per-request delegate API/time/leave.service.ts:742 | ? [K25] | Partial [G13] (forward) | Yes [Z13] | ? [D4] |
| 40 | Bulk approve | Yes | API/workflow/approvals-engine.service.ts:721 | Yes [K26] | Yes [G13] | ? [Z13] | ? [D4] |
| 41 | Approve from email, chat or phone | Partial | Teams, Slack and push cards with a single-use link (API/workflow/approval-channels.ts:8-17); sending is a go-live item; no approve-from-email | Partial [K43] | Yes [G13] (email) | Yes [Z13] (email, mobile, Slack, Teams, WhatsApp) | Partial [D2] |
| **Changes after approval** | | | | | | | |
| 42 | Cancel approved leave, all or some days, through approval | Yes | API/time/time.controller.ts:90, 97; API/time/leave.service.ts:159-160; HR: API/time/leave-v2.controller.ts:140 | Partial [K27] (whole request) | Partial [G14] | Yes [Z11] (partial cancel) | Partial [D1] (`revoke_leave`, some leaves) |
| 43 | Extend leave | Yes | API/time/time.controller.ts:104 | ? [K28] | ? [G14] | Yes [Z11] | ? [D4] |
| 44 | Change the type or dates of approved leave | Partial | Only cancel some days or extend; no type change | Yes [K28] | ? [G16] | Partial [Z11] | ? [D4] |
| **Holidays and weekly offs** | | | | | | | |
| 45 | Holiday calendar per location | Yes | SCHEMA:6284 (`HolidayCalendar.locationId`) | Yes [K29] | Yes [G11] | Yes [Z5] (location, shift) | Partial [D1] (`fetch_holidays`) |
| 46 | Optional / restricted holidays with a yearly cap | Yes | SCHEMA:6286 (`optionalLimit`); API/time/leave.service.ts:1465; REG:670 (pro-rata after a move) | Yes [K29] | Yes [G11] | Yes [Z5] | Yes [D1] (`apply_optional_holiday`) |
| 47 | State holiday list ready to use | Partial | State template draft (API/time/time.controller.ts:395); feed provider "to decide", dev fake only (API/time/holiday-feed.provider.ts:1) | Partial [K29] (country list) | Yes [G11] (state holiday master) | Partial [Z5] (country gallery) | ? [D4] |
| 48 | Weekly-off patterns (2nd and 4th Saturday) | Yes | API/time/time-maths.ts:22-31 | Yes [K30] | Yes [G12] | Partial [Z6] (no alternate Saturday) | ? [D4] |
| 49 | Holiday changes handled (substitute day off, leave recounted) | Yes | SCHEMA:6287 (`onWeeklyOff`); API/time/holiday-rules.ts:60; API/time/leave-v2.service.ts:1470 | ? [K29] | ? [G11] | Partial [Z5] (reprocess leave only) | ? [D4] |
| **Loss of pay and payroll** | | | | | | | |
| 50 | Unpaid leave and absence flow to payroll as LOP, with a month lock | Yes | API/time/periods.service.ts:265 (paid / LOP days frozen at lock), :651; API/time/time-rules.ts:235; lock check API/time/leave.service.ts:268 | Yes [K31], [K33] | Yes [G4], [G15] | Yes [Z7] | Partial [D2] |
| 51 | Absent days changed to leave from the balance | Partial | Employee may apply leave up to 60 days back for an absent day (API/time/leave.service.ts:274); nothing automatic | Partial [K31] (swap penalty leave type) | ? [G4] | Yes [Z7] (auto, before payroll) | Yes [D1] (`replace_unpaid_leave`) |
| 52 | Attendance penalties taken from leave | **No** | Late marks cost pay only (REG:833-834) | Yes [K32] | Yes [G21] | Yes [Z14] | Partial [D2] |
| **Company rules** | | | | | | | |
| 53 | Company block dates and required block leave | Yes | API/time/leave-v2.controller.ts:190-232; REG:638, 677-680 | ? [K19] | Partial [G15] (lock leave apply between dates) | ? [Z1] | ? [D4] |
| 54 | Part-paid leave (pay steps, e.g. 10 days full then half pay) | Partial | API full (API/time/time-core.ts:56 `paySteps`); screen offers one step only (UI/leave-admin.tsx:2723) | ? [K19] | ? [G3] | ? [Z1] | ? [D4] |
| **India law** | | | | | | | |
| 55 | Earned leave under the OSH Code 2020 (180 days, 1 per 20, refused leave carried uncapped) | **No** (decided, answer 3233) | Factories Act s.79 240-day check only (API/time/leave-rules.ts:85-93; API/time/leave.service.ts:436-443) | No [K46] | No [G5] | ? [Z1] | ? [D4] |
| 56 | State Shops Act minimums applied | Partial | Floors raise policy days for KA, TN, MH, TS, DL (API/time/time-core.ts:373; API/time/leave.service.ts:182; apps/api/prisma/migrations/20261022000000_time_leave/migration.sql:35-38), all "verify"; no warning to HR yet (decided, answer 3234) | No [K46] | No [G29] | ? [Z1] (country template only) | ? [D4] |
| 57 | Maternity (26 weeks, cases, eligibility) and paternity | Yes | API/time/time-rules.ts:188-200 (birth, third child, adoption, miscarriage, tubectomy); 80 days worked API/time/leave.service.ts:451-474; statutory lock API/time/leave-rules.ts:190; paternity starter API/time/setup.service.ts:45 | Partial [K47] (incident type, set by hand) | Yes [G19] (182 days, split across years) | Partial [Z1] (grant rules, gender) | ? [D4] |
| 58 | Statutory leave register | Partial | API/time/periods.service.ts:23 (registers per state); formats only KA and TN, flagged "verify" | ? [K46] | Partial [G29] (Form A, state muster) | ? [Z8] | ? [D4] |
| **Balances** | | | | | | | |
| 59 | Opening-balance import (CSV / Excel) | **No** (decided, answer 3234) | One person at a time only (API/time/time.controller.ts:267, 274) | Yes [K34] | Partial [G16] (post by hand) | Yes [Z9] | ? [D4] |
| 60 | Manual adjustment with a reason, and an audit trail | Yes | API/time/leave.service.ts:1419, 1441 (stale-balance check); append-only ledger SCHEMA:6500; audit e.g. API/time/leave.service.ts:491 | Yes [K35] | Partial [G16] | Partial [Z9] | ? [D4] |
| **Self-service, team and reports** | | | | | | | |
| 61 | Employee sees balance history with reasons | Yes | API/time/leave-v2.controller.ts:40 (`me/leave/ledger`) | Yes [K36] | Yes [G4] | Yes [Z1] | Partial [D5] (API only) |
| 62 | Team leave calendar, and who else is off when approving | Yes | API/time/time.controller.ts:182 (`team/calendar`); approver card API/time/leave.service.ts:793 | Yes [K37] | Yes [G17] | Yes [Z8] | ? [D4] |
| 63 | Standard reports with export, and a leave dashboard | Yes | API/time/leave-v2.dto.ts:135 (balances, taken, ledger, LOP, negative, liability); CSV API/time/leave-v2.service.ts:901; API/time/leave-v2.controller.ts:93 (`hr/leave-home`) | Yes [K38], [K39] | Yes [G18], [G28] | Yes [Z8] | Partial [D7] |
| 64 | Custom report builder for leave | **No** | Fixed reports only; API/reports has no leave source | Yes [K40] | Yes [G18] (Query Builder) | Partial [Z15] (via Zoho Analytics) | ? [D4] |
| 65 | Leave liability (money owed) report | Yes | REG:666 `leave.liability.divisor`; API/time/leave-v2.dto.ts:135 (`liability`) | ? [K39] | ? [G18] | ? [Z8] | ? [D4] |
| **Mobile, notifications and integrations** | | | | | | | |
| 66 | Native mobile app | **No** (decided, answer 2741: installable web app first) | No app in `apps/`; web push apps/web/lib/yx-push.ts | Partial [K43] | Yes [G25] | Yes [Z13] | Partial [D6] |
| 67 | Notifications and reminders on requests | Yes | API/time/leave-v2.service.ts:724 (remind approver); API/time/leave.service.ts:916 (colleagues told, dates only) | Yes [K25], [K48] | Yes [G23] | Yes [Z13] | Partial [D2] |
| 68 | Leave or comp-off expiry reminder | **No** | No expiry reminder in API/time (licence reminders only, API/time/licences.service.ts:205) | Yes [K41] | Partial [G30] | ? [Z4] | ? [D4] |
| 69 | Leave in the person's own calendar | Yes | API/time/calendar-feed.service.ts:11 (private ICS link); REG:646 | Partial [K43] | ? [G17] | Yes [Z11] (Google, Microsoft 365) | ? [D4] |
| 70 | AI assistant or chat app for leave | Partial (apply decided, answer 3234) | Read-only: API/copilot/copilot-tools.ts:86 (team leave), :100 (balance); chat apps answer only (API/copilot/copilot-channels.ts:5) | Partial [K42] (Slack apply, no AI) | ? [G25] | Partial [Z16] (approvals in Teams) | Yes [D1] (connector `submit_leave`) |

**Tally (Yes / Partial / No / ?), 70 rows:** YukthiX 46 / 11 / 13 / 0. Keka 50 / 9 / 3 / 8. greytHR 34 / 14 / 3 / 19. Zoho People 44 / 13 / 1 / 12. Darwinbox 4 / 14 / 0 / 52 (help centre needs a login). Keka scores highest because its 209 Leave articles were all readable; many YukthiX "No" rows are already decided (see below).

## Sources

**Keka** (article ids open at `https://help.keka.com/hc/en-us/articles/<id>`)
- K1 39946598356497 (leave type master, families, gender and marital limits)
- K2 52860050401425 (age range eligibility, Nov 2026)
- K3 39946715159953 (leave plans by department, location or group; changes apply to everyone on the plan)
- K4 39946542199825, 40771908339857 (calendar year cannot be changed after the plan is made)
- K5 39946576049809 (periodic accrual: monthly, quarterly, half-yearly, annual)
- K6 39946531846673 (first-month proration), 39946786434961 (joining date rule; exit proration)
- K7 41824622752401 (accrual by attendance or hours worked)
- K8 39946666968465 (tenure-based accrual named)
- K9 39946523401745 (no accrual above a balance)
- K10 39946636706193 (accrual during probation)
- K11 39946804839825 (no accrual when on leave over N days)
- K12 39946621400977 (carry forward options)
- K13 39946752097041 (enhanced expiry)
- K14 39946768176529 (year-end processing, preview, encashment step)
- K15 39946515607953 (encashment any time in the year)
- K16 39946532602257 (F&F encashment and tax exemption)
- K17 39946758577169 (comp-off configuration)
- K18 48024681611025 (instant comp-off credit, Jun 2026)
- K19 39946786434961 (regular leave settings: half / quarter day, sandwich, notice, combination, probation, notice period)
- K20 39946524303889 (sandwich threshold)
- K21 39946617653649 (backdated limit)
- K22 39946655849489 (attachments after X days)
- K23 39946594112913 (extra leave, negative balance)
- K24 39946600671377 (apply on behalf), 39946533088273 (manager override)
- K25 39946668778001 (approval chain), 52907189347089 (skip a step after X days)
- K26 42526815934481 (bulk approvals)
- K27 39946657366417 (cancel leave)
- K28 39946570879889 (change type or dates of approved leave)
- K29 40486462300433 (holiday plans, floater holidays, country list)
- K30 39946725502609 (weekly offs)
- K31 39946779391249 (unpaid leave), 52946890818577 (employee changes the leave type of penalised days)
- K32 39946817055761 (penalisation policy deducts leave)
- K33 39946655720209 (attendance cut-off for payroll)
- K34 39946717558289 (initial adjustments: import consumed and carryover)
- K35 39946790867729 (edit balance; who, when, how much)
- K36 39946842886545 (employee balance history)
- K37 39946766627857 (My Team > Leave)
- K38 39946612283153 (leave dashboard)
- K39 39946772266257 (standard leave reports)
- K40 49584202724369 (custom leave reports, Aug 2026)
- K41 39946814142993 (leave expiry reminder)
- K42 39946724410897 (Slack: apply leave, leave stats)
- K43 https://www.keka.com/leave-management-system [marketing: mobile app, Google Calendar, approvals on mobile]
- K44 39946769660689 (hourly leave)
- K45 39946523814161 (usage limits; paternity example)
- K46 None of the 209 Leave articles covers this (see `leave-deep-keka.md`)
- K47 39946791537297 (maternity across calendar years)
- K48 39946818139025 (employee apply; Notify colleagues)

**greytHR** (base `https://www.greythr.com/help-admin/`)
- G1 leave-settings/manage-leave-types-organization
- G2 leave-settings/configure-leave-scheme-organization
- G3 leave-settings/configure-leave-rules-employees
- G4 leave-settings/customize-leave-options-guide
- G5 leave-management/grant-leave-employees-guide (and its FAQ: 0.5 / 1 day units, no "1 per 20 with remainder")
- G6 greythr-monthly-update/ (June 2026 digest: grant from work days)
- G7 leave-management/process-leave-year-end-activities
- G8 leave-settings/leave-encashment-unused-balance
- G9 attendance-settings/define-comp-off-overtime-policy (and March 2026 digest: no OT and comp-off on one day)
- G10 admin-tools/view-auto-granted-ot-comp-off
- G11 admin-tools/create-holiday-list-guide
- G12 leave-settings/define-weekend-policy-guidelines
- G13 admin-tools/add-leave-reviewer-guide, leave-settings/configure-leave-reviewer-settings (April 2025 email actions, May 2026 bulk actions digests)
- G14 leave-settings/enable-manager-leave-access
- G15 admin-tools/lock-configuration-details-setup
- G16 leave-management/manage-employee-leave-details
- G17 leave-management/view-leave-calendar
- G18 leave-and-attendance-reports/attendance-leave-reports-guide
- G19 request-hub-use-cases/setup-maternity-leave-policy, greythr-monthly-update/august-september-2026-product-updates-greythr
- G20 leave-settings/enable-future-leave-balance
- G21 attendance-settings/create-attendance-policy-rules
- G22 leave-management/recalculate-employee-leave-balance
- G23 leave-settings/add-edit-leave-event-reminder
- G24 https://community.greythr.com/t/holiday-and-week-off-for-holidays/1478 (no sandwich setting in the docs)
- G25 https://www.greythr.com/help-ess-mobile/
- G26 attendance-management/apply-short-leave-permission
- G27 greythr-monthly-update/ (January 2026 digest: minimum and maximum age, menstrual leave)
- G28 leave-management/employee-leave-summary-view
- G29 No state-wise leave table found in the help centre; statutory registers (Form A, state muster) come from the payroll notes (`leave-deep-greythr.md` section 15)
- G30 greythr.com leave blog [marketing: alerts before comp-off expiry]

**Zoho People** (base `https://help.zoho.com/portal/en/kb/people/administrator-guide/leave/`)
- Z1 settings/articles/setting-up-leave-policies-in-zoho-people
- Z2 operations/articles/customize-policy
- Z3 settings/articles/additonal-options (sandwich rule)
- Z4 settings/articles/compensatory-off-management
- Z5 operations/articles/managing-holidays
- Z6 settings/articles/work-calendar
- Z7 settings/articles/pay-period
- Z8 settings/articles/leave-report-settings
- Z9 operations/articles/customize-balance
- Z10 https://www.zoho.com/people/help/adminguide/new-leave-type.html [older admin guide: carry forward styles, encashment]
- Z11 https://help.zoho.com/portal/en/kb/people/employee-handbook-5-0/leave, and Settings > Leave > Leave Request (cancel, partial cancel, extension, calendar sync; `leave-deep-zoho.md` section 10)
- Z12 https://www.zoho.com/people/whats-new.html
- Z13 Approvals engine and channels (`leave-deep-zoho.md` section 11, `people-deep-zoho.md` section 11)
- Z14 https://help.zoho.com/portal/en/kb/people/administrator-guide/attendance-management/settings/articles/specific-policies
- Z15 https://help.zoho.com/portal/en/kb/people/administrator-guide/reports/articles/analytics-in-zohopeople
- Z16 https://help.zoho.com/portal/en/kb/people/administrator-guide/marketplace/third-party-integrations/articles/zoho-people-for-microsoft-teams

**Darwinbox**
- D1 https://agentman.ai/agentskills/connections/mcp-server/darwinbox-mcp (Darwinbox's own connector tool names)
- D2 https://darwinbox.com/products/time-and-attendance [marketing]
- D3 https://darwinbox.com/products/workforce-management [marketing]
- D4 https://help.darwinbox.com (needs a login; nothing public)
- D5 https://getknit.dev/blog/a-to-z-of-integrating-with-darwinbox-api (balance and transactions API)
- D6 https://darwinbox.com/innovations/mobile-hrms [marketing]
- D7 https://darwinbox.com/blog/track-better-act-smarter-with-our-leave-and-attendance-module [blog, 2019]

## Where YukthiX is behind

Rows where two or more competitors are "Yes" and YukthiX is "No" or "Partial".

| Rows | Gap | Who has it | Status |
|---|---|---|---|
| 11, 55 | Credit by days worked (1 day per 20) | Keka, Zoho | Decided (3233): OSH Code preset |
| 59 | Opening-balance import | Keka, Zoho | Decided (3234): next after OSH fixes |
| 27, 28 | Quarter-day and hourly leave | Keka, Zoho | Decided (2477): hourly permission instead |
| 66 | Native mobile app | greytHR, Zoho | Decided (2741): installable web app first |
| 35 | Certificate upload | Keka, Zoho | Planned: waits on Documents (P05), review item B3 |
| 52 | Attendance penalties taken from leave | Keka, greytHR, Zoho | New question 1 |
| 51 | Absent days changed to leave | Zoho, Darwinbox | New question 2 |
| 30 | Sandwich only above N days | Keka, Zoho | New question 3 |
| 32 | Backdated leave limit as a setting | Keka, Zoho | New question 4 |
| 8 | Quarterly or half-yearly credit | Keka, greytHR | New question 5 |
| 10 | Joining cut-off day | Keka, Zoho | New question 6 |
| 17 | Carried-forward leave expiry | Keka, Zoho | New question 7 |
| 3 | Age limits on a leave type | Keka, greytHR | New question 8 |
| 41 | Approve from email | greytHR, Zoho | New question 9 |
| 64 | Custom report builder for leave | Keka, greytHR | New question 10 |

## Where YukthiX is ahead

YukthiX has these and at most one competitor documents them (Darwinbox's help centre could not be read):

- **Dated rules and policies (5).** A leave type or policy change takes effect from a date, and a version in force never changes. Keka applies a change to everyone at once.
- **Change the leave year (6).** A short year, then full years from the new month. Keka needs a new plan and loses history.
- **Maternity done by the law (57).** Five cases (birth, third child, adoption, miscarriage, tubectomy), the 80-days-worked check, and a statutory lock: HR cannot make it shorter, unpaid or refusable for short notice.
- **State minimums applied automatically (56).** A policy below the state floor is raised to it (KA, TN, MH, TS, DL). No competitor documents this. The figures still need the check in answer 3235.
- **Company block dates and required block leave (53).** No planned leave on stock-take days; a required run of 5, 10 or 15 working days for audit roles.
- **Part-paid leave (54).** Pay steps such as 10 days full then 20 at half pay (screen still needs multi-step, review item B4).
- **Leave liability report (65).** The money owed for leave balances, at the company's divisor.
- **Holiday changes handled (49).** A holiday on a weekly off gives a substitute day, and leave already applied is recounted when a holiday moves or goes.
- **Extend leave and cancel some days (42, 43)** through approval. Keka and greytHR cancel whole requests only.
- **Approver sees who else is off (62)** on the approval card, and colleagues are told the dates but never the type or reason (67).
- **No double pay for one day (25).** A day already claimed or credited as OT or comp-off gets nothing more.
- **Leave never decides itself on a timeout (38).** It reminds and escalates instead of auto-approving.
- **Other extras:** approvers can send a request back for changes (REG:673); a sabbatical or long unpaid leave stops credit (15); a balance correction is refused if someone changed the balance since HR looked (API/time/leave.service.ts:1441).

## New questions for the founder

Only gaps not covered by answers 2477, 2741 and 3233-3240. Each choice would be a company setting with a default.

1. **Late marks: take leave instead of pay? (row 52)** When HR turns on the late-mark penalty (off by default, answer 3239), what does it take?
   - a) Pay only, as today.
   - b) Leave first (a type HR picks, e.g. casual leave), then pay when the leave runs out.
   - c) HR chooses a) or b) per company.
   - **Recommended: c), default b).** Keka, greytHR and Zoho all deduct leave. It is also the safer legal path (attendance review item A4), and the 3% wage cap still applies to any pay cut.

2. **Absent days: change them to leave automatically? (row 51)** When a day is absent at month close:
   - a) Leave it as loss of pay; the employee may apply leave for it (today).
   - b) Before the month is locked, change absent days to paid leave from the balance, in an order HR sets, and tell the employee.
   - c) Ask the employee first and change it only if they agree.
   - **Recommended: a) as the default, with b) as an HR setting.** Zoho does b) and Darwinbox lets the employee swap. Some companies want LOP to stay a visible signal.

3. **Sandwich rule only for longer leave? (row 30)** Should weekends and holidays count as leave only when the leave is longer than N days?
   - a) No threshold, as today.
   - b) A per-type number (e.g. only when leave is 3 days or more).
   - **Recommended: b), default no threshold.** Keka and Zoho both have it, and it stops a Friday + Monday request from costing 4 days when the company does not want that.

4. **Backdated leave: how far back? (row 32)** Today an employee can apply up to 60 days back, then HR records it.
   - a) Keep 60 days, fixed.
   - b) An HR setting: 7, 15, 30, 60 or 90 days, and optionally "not after the month is locked" (that already applies).
   - **Recommended: b), default 30 days.** Keka and Zoho let HR set it; most companies want a short window so payroll inputs settle.

5. **Credit quarterly or half-yearly? (row 8)** Today leave is credited monthly or once a year.
   - a) Keep monthly and yearly only.
   - b) Add quarterly and half-yearly.
   - **Recommended: b).** Maharashtra's casual leave is credited quarterly by law (MH S&E Act s.18(2)), and Keka and greytHR offer it.

6. **Joiners after a set day of the month (row 10).** Someone who joins on the 20th:
   - a) Gets a share of that month by days, as today (pro-rata on or off).
   - b) Gets nothing for that month if they join after a day HR sets (e.g. the 15th), and a full month if before.
   - c) Gets a fixed amount by day bands (e.g. 1-15: full credit, 16-31: half).
   - **Recommended: keep a) as the default, add b) as an HR setting.** It is the common Indian rule and simple to explain. Keka and Zoho both have it.

7. **Carried-forward leave that expires (row 17).** Should carried days of a type lapse on a date (e.g. end of June)?
   - a) No, carried days stay until used (today).
   - b) A per-type expiry for carried days, but never for earned leave covered by the OSH Code or a state Act.
   - **Recommended: b), off by default.** Useful for company-only types; the law types stay protected.

8. **Age limits on a leave type (row 3).** Should HR be able to set a minimum and maximum age (checked on the leave's first day)?
   - a) No.
   - b) Yes, optional on any type.
   - **Recommended: b).** The optional Karnataka menstrual leave starter (answer 3234) needs it, and Keka and greytHR have it.

9. **Approve leave from the email itself? (row 41)** Approvals already work from Teams, Slack and phone push with a single-use link.
   - a) No, email only links to the app (today).
   - b) Yes, for normal leave requests: the same single-use, short-lived link in the email; sensitive requests still need sign-in.
   - **Recommended: b), on by default.** greytHR and Zoho do it, and small-company managers often do not open the app daily.

10. **Custom report builder for leave (row 64).** Today there are six fixed reports with CSV export.
    - a) Keep fixed reports and add more on request.
    - b) Add leave to a general report builder (pick fields, filters, grouping, save).
    - **Recommended: a) now, b) after the build.** The six reports cover the common needs; a builder is a cross-module piece of work.

The legal fixes in `functional-review-01-leave.md` section A (OSH Code earned leave, refused leave carry-over, encashment on request, exit payout timing, adoption, state minimums, polling day, registers) still apply. Nothing in this matrix changes them.
