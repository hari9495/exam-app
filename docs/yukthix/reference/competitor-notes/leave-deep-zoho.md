# Zoho People: Leave deep dive (14 Dec 2026)

Scope: the Leave service in Zoho People 5.0 (called "Leave Tracker" in older screens). Covers leave types and policies, accrual, proration, carry forward, encashment, lapse, comp-off, leave grants, holidays, work calendar, sandwich rules, restrictions, cancellation and extension, approvals, LOP and the payroll hand-off, year-end, Bradford score, reports and self-service. Zoho Payroll's own small leave module is noted in section 17.

## Method and sources

- Same method as `people-deep-zoho.md`: public help pages only, no sign-ups, logins, trials, forms or downloads.
- Main source: Zoho's public help centre, Administrator Guide 5.0, Leave section (settings and operations articles), plus the Employee Handbook 5.0 Leave page.
- Older admin guide page (prezohoweb mirror of `zoho.com/people/help/adminguide/new-leave-type.html`) for carry-forward, encashment and restriction details that the 5.0 page no longer spells out. Marked [old guide] where used.
- Release notes: `zoho.com/people/whats-new.html` (read to March 2025; the rest of the page was cut off).
- Community threads on help.zoho.com for known problems. Marked [community].
- Review sites (G2, Capterra, Software Advice) through search snippets only. Marked [review].
- The founder's own look-only walk-through in `zoho-pages.md` (17 Nov 2026) is used for screen layout and is marked [seen].
- Key: "KB/leave/..." stands for `https://help.zoho.com/portal/en/kb/people/administrator-guide/leave/...`.
- Could not access: `zoho.com/people/help` older pages now redirect to the 5.0 KB; G2/Capterra full review text (only snippets); Zoho's pricing page; the three Leave help videos (embedded WorkDrive players, not read).

---

## Quick map (where things live)

| Area | Path |
|---|---|
| Leave policies (types) | Settings > Leave > Configuration > Leave Policy |
| Leave Type Gallery (country templates) | Leave Policy page > Leave Type Gallery |
| Comp-off settings | Settings > Leave > Compensatory Off |
| Comp-off scheduler | Settings > Leave > Automation > Compensatory Off Scheduler |
| Bradford score | Settings > Leave > Configuration > Bradford Score |
| Work calendar (per location) | Settings > Leave > Configuration > Work Calendar |
| Pay period | Settings > Leave / Attendance / Timesheet > Pay Period |
| Report and LOP settings | Settings > Leave > Configuration > Reports |
| Leave request (cancel, extend, advance limit) | Settings > Leave > Leave Request |
| Org-wide sandwich, export password, calendar sync | Settings > Leave > Configuration > Additional Options |
| Holiday classification, reminder template | Settings > Leave > Holidays |
| Approvals, workflows, permissions | Settings > Leave > Approvals / Automation / Permissions tabs |
| Admin operations | Operations > Leave > User-Specific Operations, Leave Requests, Holidays, Leave Grant, Customize Balance, Customize Policy, Exceptional Working Days |
| Employee | Leave > My Data > Leave Summary / Leave Requests / Compensatory Off / Leave Grant / Shift; Leave > Team; Leave > Holidays |
| Reports | Reports > Organization Reports > Leave (Leave data for payroll, Loss of pay details, Bradford score, Resource availability) |

---

## 1. Leave policy basics

- **Policy types:** Paid, Unpaid, On Duty, Restricted Holiday. (The comp-off type is created by the comp-off feature, see section 7.) Source: KB/leave/settings/articles/setting-up-leave-policies-in-zoho-people
- **Unit:** Days or Hours.
- **Details step:** name, code, icon/colour, type, unit, description, validity period. "Expires on" can be left empty (used for grant leave).
- **Preloaded policies:** some common ones come seeded (Casual, Earned, Sick, Maternity, Paternity, Sabbatical, LWP were seen [seen]). They can be edited, cloned, disabled or deleted.
- **Date of Joining is required:** without DOJ the employee's leave pages are blocked with a link to fix the record [seen].
- **Editor is a 4-step wizard:** Details > Entitlement > Applicability > Restrictions [seen].
- **Four entitlement models:**
  1. Fixed entitlement (for example 12 days a year).
  2. Experience-based (levels by years of service; "Add New Level").
  3. Grant-based (credited on request, for example maternity).
  4. Attendance-based (accrues from days or hours worked).
- **Leave Type Gallery:** ready templates for Brazil, Chile, China, France, Hong Kong, India, Italy, Japan, Malaysia, Singapore, UAE, UK and USA. Pick a country > policy > Use Template > edit each step. The template's region is not used for applicability. Italy, France, Chile, Brazil and Malaysia added May 2026. Source: whats-new.

## 2. Entitlement and accrual

- **Effective after:** a wait from joining before the employee is eligible (for example 1 year, or 3 months).
- **Accrual frequency:** yearly, monthly, weekly (on a chosen weekday) or instant (credited at 12:00 a.m. next day). Day and month of credit are set.
- **Proration (experience-based policies):**
  - Start of policy (prorate from DOJ), Start and end of policy (first and last accrual), or Do not prorate.
  - If proration is off, a joiner after the accrual date gets nothing in the first cycle.
  - Fine-tuning: count effective months or effective days; round to Nearest / Maximum / Minimum; granularity Day / Half day / Quarter day (or Hour / 30 min / 15 min for hour units).
  - **First-month and last-month rules:** day bands with a fixed credit, for example join on day 1-15 = 1 day, day 15-31 = 5 days (Zoho's own example).
- **Advanced options:**
  - Add Opening Balance. [community] note: opening balance applies only to people who join after the validity start, so existing staff need a manual balance.
  - Set Maximum Balance (cap on accumulation).
  - Credit in Next Accrual.
  - Workday Inclusions (count holidays, on-duty days, chosen paid leave types, restricted holidays, weekends as workdays for accrual).
  - Minimum Worked Days before accrual.
  - Deductible Holidays (all holidays or holidays on workdays) for experience-based policies. Zoho's example: 12 accrued minus 6 bank holidays = 6 available.
- **Attendance-based accrual:**
  - Days: per N payable days worked (for example 1 day per 22 days worked last month), worked-day ranges (1-20 days = 1, 20-22 = 2), or % of worked days (60-80% = 1, 80-100% = 2).
  - Hours: worked hours, hour ranges or % of hours, based on payable, late-night or overtime hours.
- **Postponed credit for joiners:** "Effective after" plus proration rules. No separate "probation leave" switch was found.

## 3. Reset, carry forward, encashment and lapse (year-end)

- **Reset:** on or off; monthly or yearly; day and month. If reset is on and carry forward is off, unused leave does not move on. If reset is off, the balance keeps building. For grants, reset can run N days after the grant date (for example 30 days after a 15-day paternity grant).
- **Carry forward [old guide]:**
  - Basis: units or percentage (1 unit of 1 day = 1 day; 50% of 1 day = 0.5 day).
  - Three types: simple carry forward; carry forward with expiry (carried balance dies on a date, for example end of March); carry forward with an overall limit (total carried can never pass a cap).
  - Max limit beats the percentage (50% of 10 days with a 4-day max = 4 days).
- **Encashment:**
  - Units or percentage, with a max days limit.
  - **Minimum balance to keep before encashment** (added Oct 2026). Source: whats-new, KB policy page.
  - Order: carry forward first, then encashment of the spill-over, then lapse.
  - Zoho's worked example: entitlement 12, max carry 5, max encash 3, balance 9 → 5 carried, 3 encashed, 1 lapses.
- **Encashment payout:** the pay period setting "Process leave encashment" pays the remaining paid-leave balance for the cycle into the payroll report. Source: KB/leave/settings/articles/pay-period
- **Year-end run:** there is no separate "year-end processing" screen in the docs. Reset, carry and encash happen on the policy's reset date automatically. [community] staff said financial-year (April-March) rollovers had to be done by hand in older versions; that may be outdated.
- **Leave year:** calendar year or a custom period per work calendar (see section 9).

## 4. Applicability

- Add Criteria and Add Exception rows. Criteria: department, designation, location, role, employment type, any employee-form field, and legal entity / BU / division when Organization Structure is on. Rows are joined by OR [seen].
- Named employees can be added or excluded.
- Gender-based applicability is used for maternity and paternity.
- **Per-employee override ("Customize Policy"):** Operations > Leave > Customize Policy. Changed policies show a "CUSTOMIZED" tag. Actions: Rerun Policy, View History, Refresh, Reset to default. Source: KB/leave/operations/articles/customize-policy

## 5. Restrictions (per policy)

From the 5.0 page plus [old guide] and [seen]:

- **Allowed durations:** full day, half day, quarter day, hourly (each a switch).
- **Past dates:** allow, within N days (example 10).
- **Future dates:** allow, within N days. Org-wide cap on how far ahead anyone can apply: 1, 2 or 3 years (Settings > Leave > Leave Request).
- **Apply N days in advance.**
- **Minimum and maximum leave per application** (days or hours).
- **Maximum consecutive days** (example 6).
- **Minimum gap in days between two applications.**
- **Maximum applications per period:** week, month, year, accrual period or whole tenure (example: 2 maternity leaves per tenure).
- **"Can be applied only on":** date of birth (birthday leave), work anniversary, or a restricted holiday. Birthday and anniversary recur yearly.
- **Document required** when a request is longer than N days (example more than 2 days).
- **Clubbing:** list of leave types that cannot sit next to or overlap this one.
- **Administrator-only leave:** only admins can apply, view and report it.
- **Exceeding the balance:**
  - Don't allow.
  - Allow without limit (negative balance adjusted from future credits).
  - Allow until year-end limit (can borrow up to the year's total, for example 24 a year credited 2 a month).
  - Allow and mark excess as LOP.
- **Report display to employees:** Leave Taken Alone, Simple Leave Summary (balance) or Complete Leave Summary (period, taken, balance, lapsed). Balance shown as of: request start date, year-end estimate, accrual-period balance or today.
- **Grant leave rules (example maternity):** min 150 days, max 240 days, once every 730 days; leave beyond the max is LOP.

## 6. Sandwich rule (weekends and holidays inside a leave)

- **Per policy:** separate rules for weekends and for holidays, each Include or Exclude, with a threshold (applies only when the leave is longer than N days), counted in calendar or business days, and "extend to adjacent days" (pull in the weekend or holiday just before and/or just after the leave).
- **Org-wide rule:** Settings > Leave > Configuration > Additional Options, with the same options plus "applicable leave policies". Examples from Zoho:
  - Include, calendar days, max 2: Friday + Monday leave = 4 days.
  - Exclude, calendar days, max 5: Friday to Tuesday (6 days) excludes the weekend; Friday to Monday (4 days) sandwiches it.
  - Business days: Friday + Monday = 2 days.
- **Auto-reverse sandwiched absences (Apr 2026):** if the absence that caused the sandwich is later turned into attendance, on-duty or regularisation, the sandwiched weekend/holiday goes back to weekend/holiday. If off, it stays Absent.
- "Enhanced sandwich leave policy" shipped Nov 2025 and Jan 2026.
- Source: KB/leave/settings/articles/additonal-options

## 7. Compensatory off

- **What counts:** extra hours on weekends or holidays (if the organisation allows). Weekday overtime can also earn comp-off (a scheduler checkbox). Weekends and holidays follow the employee's calendar or shift.
- **Settings cards:** Mode of requests, Restrictions, Entitlement, Expiry. Source: KB/leave/settings/articles/compensatory-off-management
- **From the screen [seen]:** request manually or auto from a scheduler; units full / half / quarter / hourly; allow future dates (take first, work later); time input; reason mandatory; credit per weekend and per holiday worked; **expiry at calendar-year end or after N days**.
- **Comp-off scheduler:** name, run time, lag in days (with 2, a run on the 3rd handles entries from the 1st), applicability (department, designation, role, location or named people), include weekday overtime. Back-dated run with a play button for a past weekend or holiday. **Scheduler entries are in days only; hours only for manual requests.**
- **Employee:** Leave > My Data > Compensatory Off > Add Request; credited comp-off is used with "Book Comp Off".
- Not in the docs: minimum hours for half or full day comp-off (this sits in the hidden settings cards), numeric expiry limits, comp-off approval detail (uses the normal approvals engine).

## 8. Holidays

- **Paths:** Operations > Leave > Holidays (admin); Leave > Holidays (employee). Source: KB/leave/operations/articles/managing-holidays
- **Holidays Gallery:** pick a country, tick holidays, set session per holiday, applicability, classification, reminder.
- **Fields:** name, date, duration (full day, first half, second half), applicability, classification, description, reminder N days before (custom email template, Jan 2026), "notify in feed now", and **"Reprocess leave applications"** (fixes balances of leave already applied over the new holiday).
- **Applicability:** by location, by shift, or by both. Shift holidays beat location holidays. Location holidays can skip people who follow shift holidays (good for night or 24x7 teams).
- **Classifications (May 2025):** Holiday, Public Holiday, Restricted Holiday plus custom ones (examples: Federal, Regional, Weekend Holiday). Shown to employees and in reports.
- **Restricted (optional) holidays:** marked as Restricted Holiday, then limited through a leave policy of type "Restricted Holiday" with "can be applied only on: restricted holiday" and a max count. Restricted-holiday leave is for the current year only.
- **Import/export:** ICS import and export from the ellipsis menu.
- **Location change:** an HR-process location change switches the holiday calendar from the effective date (see `people-deep-zoho.md` section 9).
- **Exceptional working days:** Operations > Leave > Exceptional Working Days marks a holiday or weekend as a working day [seen].
- Holiday applicability improvements Sep 2026; faster holiday add Jul 2025.
- Not found: "copy holidays to next year", rules for a holiday that falls on a weekend, any holiday count limit.

## 9. Work calendar and weekends

- **Per location** work calendar: week start day, work-week start and end, weekend days (ticks), leave year = January-December or a custom period (April-March seen) [seen]. Source: KB/leave/settings/articles/work-calendar
- **Statutory vs non-statutory weekend:** a subset of weekend days can be marked statutory. They can be paid, reported and used for overtime differently.
- **Half working day + half weekend:** one half of a weekend day can be a working day (for example Saturday first half). In strict attendance mode the minimum hours on that day are halved.
- **Shift-level weekends** override location weekends (Sep 2025, with statutory support).
- Not documented: alternate or 1st/3rd Saturday patterns. Workaround is shift patterns or exceptional working days.

## 10. Leave requests: apply, cancel, extend

- **Apply:** Leave > Leave Requests > Add Request, or Apply Leave on Leave Summary, or from an absent day under Home > My Space > Activities. The form shows leave type, dates, a leave summary, related reports, the policy document if attached, and attachments when required. Source: KB employee-handbook-5-0/leave
- **Admin on behalf:** Operations > Leave > User-Specific Operations > Apply leave / add / approve / raise comp-off / raise grant.
- **Cancellation (Settings > Leave > Leave Request):**
  - Who may cancel: record owner, reporting manager, approvers (all levels that already approved). Admins always can.
  - Unapproved requests: the employee can always cancel.
  - Partial cancellation (approved requests only).
  - Reason mandatory switch.
  - Time window: last N pay periods; current pay period all days or fixed days; with no pay period, past leave only in the current month. "Cancel past leaves in the current calendar year" option (Jun 2025). Flexibility across pay periods (Mar 2026).
- **Extension (Feb 2026):** enable per policy; allowed for past leave in the current pay period, today and upcoming, or past leave this calendar year; uses the same approval; reason mandatory switch; submitted, approved or pending requests can be extended; "Leave Extension History" on the record.
- **Calendar sync:** Google and Microsoft 365, with display format and busy/free status per leave type (Jun 2025).

## 11. Approvals

- Uses the common approvals engine (per form): up to 10 levels; Reporting To, department head, role, named employee, form field, etc.; auto-approve/auto-reject; TAT reminders; cancellation approval; forward; Approve All Levels; delegation. See `people-deep-zoho.md` section 11.
- **Pay-period auto action:** before payroll, pending leave can be auto-approved or auto-rejected (auto-reject returns the balance). Source: KB/leave/settings/articles/pay-period
- **Pay period as a criterion** in approvals and automation (Apr 2026).
- Channels: email, bell, My Space > Approvals, mobile, Slack, Teams, Cliq, WhatsApp.

## 12. Leave grants

- Admin: Operations > Leave > Leave Grant > Add Request. Employee: Leave > Leave Grant > Add Request (or Apply Leave). Fields: employee, leave type, date, number of days, reason, document if the type needs it.
- Managers "authorize" grant requests; the policy decides limits (min/max/once in N days). "Enhanced leave grant settings" (Aug 2026) and "Reset leave grants after a specified period" (Oct 2026).
- Leave Grant Request Permissions article exists (KB/leave/settings/articles/leave-grant-settings), not read in detail.

## 13. Balance operations and migration

- **Customize Balance:** set a new balance on a date with a reason. Used for migration from another HRMS, moving people between policies, or special top-ups. Grid of employees x leave types; Import, Export, PDF, Print. Source: KB/leave/operations/articles/customize-balance
- **User-specific operations:** balances per policy, all requests, apply on behalf, customize balance or policy, Bradford score, import/export, Google Calendar sync.
- Not documented: an audit trail view for balance edits (the activity log covers record edits in general).

## 14. LOP and the payroll hand-off

- **Pay period:** monthly, weekly, bi-weekly or half-monthly; set the end day (25 July gives 26 June-25 July). Several pay periods by employment type > location > role (that priority). Source: KB/leave/settings/articles/pay-period
- **Processing day:** LOP details report and Expected vs Worked Hours are processed (example the 23rd, by 11:59 PM). After the report generation day, later leave/attendance changes are not counted for that cycle. **Lock** blocks attendance edits after processing day.
- **Auto actions before payroll:** process leave encashment; auto-approve or auto-reject pending requests; **automatically convert absences to leave** from available balances in a set order, without approval, with optional notice to employee and manager (Jul 2025; notification Feb 2026).
- **Leave Data for Payroll report:** weekends and holidays as payable days on/off (if off, shown as separate columns). Source: KB/leave/settings/articles/leave-report-settings
- **Unpaid leave handling:** treated as LOP (with a max LOP per pay period; excess is carried or waived by admin) or carried to the next pay period.
- **LOP reversal:** past LOP reverses automatically when the leave becomes attendance, on-duty or regularisation; allowed for last N pay periods or current calendar year (Apr 2026).
- **Formula:** final LOP = LOP this period − LOP reversal + deferred LOP (example 3 − 2 + 1 = 2).
- **Push to payroll:** Leave > Reports > LOP Reports > ellipsis > Push to Payroll, or Zoho Payroll pulls it with "Fetch data". Integrations: Zoho Payroll, greytHR, Paybooks, QuickBooks, Xero. LOP push enhancement (Nov 2025); multiple payroll apps (Aug 2025); LOP summary on dashboard (Mar 2026).
- **Extra pay for total worked days (Oct 2026):** pay rule that gives extra pay days when an employee hits a workday threshold in the cycle; slabs, highest slab only; choose which day types count.

## 15. Bradford score

- Rolling 12 months from a chosen date. Score types each have their own leave policies and 2-5 threshold bands. Per-employee thresholds can be customised. Admins can merge or split occurrences. Report: Reports > Organization Reports > Leave > Bradford score. Workflow emails on score change are linked from settings [seen]. Source: KB/leave/settings/articles/bradford-score-zoho-people

## 16. Reports and visibility

- Leave calendar and resource availability: who can see (admins only; admins + department heads for their department; employees for own department; everyone). Show leave type names or just "Leave".
- Reports: Leave data for payroll, Loss of pay details, Bradford score, resource availability, team on leave (week and month views [seen]).
- Leave data in performance reviews (Jul 2026).
- Password-protected leave exports (password emailed).

## 17. Zoho Payroll's own leave module (for payroll-only customers)

- Premium plan only. Paid or unpaid types; days a year or month; prorate for joiners; reset yearly/monthly; carry forward with a limit; encash on reset beyond carry limit; negative balance as LOP / no limit / up to year-end; past and future windows; applicability by location, department, designation, gender; postponed credits for new hires, transfers or promotions; effective and expiry dates. Source: zoho.com/in/payroll/help/employer/leave-and-attendance/leave-types.html
- [seen] turning it on also connects Zoho People; and once Payroll is integrated with People, the Payroll leave module cannot be turned back on (help note).

## 18. 2025-2026 leave additions (from whats-new)

- 2025: Dubai sick leave template and auto absence-to-leave (Jul); calendar event status by leave type and cancel past leave in current year (Jun); holiday classification (May); enhanced sandwich (Nov).
- 2026: sandwich enhancements (Jan); leave extension and absence-conversion notice (Feb); cancel across pay periods (Mar); auto-reverse sandwiched absences and LOP reversal for past periods (Apr); new gallery countries (May); leave data in performance (Jul); enhanced grant settings (Aug); holiday applicability (Sep); minimum balance for encashment, reset grants after a period, extra pay for worked days (Oct).

---

## Strengths

- Very deep policy engine: four entitlement models, fine proration with first/last month bands, attendance-based accrual, deductible holidays, max balance.
- Carry forward with three styles (simple, expiry, overall cap) plus unit or % and caps, then encashment with a minimum balance, then lapse, all automatic.
- Sandwich rule is unusually complete: per policy or org-wide, include/exclude, threshold, calendar or business days, adjacent days, and auto-reverse.
- Strong payroll hand-off: pay period with lock, absence auto-converted to leave, auto-approve/reject before cut-off, LOP cap, LOP deferral and LOP reversal with a clear formula, encashment in the cycle.
- Holidays by location and shift, half-day holidays, reprocess existing leave, classifications, ICS import.
- Self-service flexibility: partial cancel, extension, birthday/anniversary leave, hourly and quarter-day leave.

## Weaknesses and complaints

- Settings are scattered and hard: [review] Indian Capterra reviewer said attendance policies and leave settings "can be a bit complex" and needed Zoho support. G2's top complaint is "limited customization" in leave.
- Many important rules live in sub-cards with no public doc (comp-off minimum hours, comp-off expiry numbers).
- Opening balance applies only to later joiners [community]; migration needs Customize Balance by hand or import.
- No published year-end screen or preview; financial-year rollover was manual in older versions [community].
- No alternate-Saturday pattern in the work calendar.
- Comp-off from the scheduler is days only.
- Shift holidays silently override location holidays [community, old].
- Support: [review] Capterra lists support as the most negative theme.

---

## Things Zoho does that a small/mid Indian company would care about

1. **India leave template in the gallery** so a new company starts with CL/SL/EL-style policies in minutes.
2. **Monthly accrual with proration bands** (join after the 15th = less leave) and "effective after N months" for new joiners, without custom code.
3. **Carry forward caps plus encashment, then lapse**, done automatically at reset, with a minimum balance to keep before encashing. This is how most Indian EL policies work.
4. **Sandwich rule for weekends and holidays**, with a threshold and auto-reverse if the absence is fixed later. Very common in Indian SMEs.
5. **Half-day and quarter-day leave, hourly leave, half-day holidays, half working Saturday.**
6. **Restricted (optional) holidays** limited to N per year through a policy.
7. **Location- and shift-based holiday lists**, important for multi-state companies with different state holidays.
8. **Comp-off for weekend or holiday work**, auto-created by a scheduler from attendance, with expiry.
9. **Absent days auto-converted to leave before payroll**, then remaining unpaid days as LOP with a cap and later LOP reversal. Saves the HR person's month-end.
10. **Pay period lock and auto-approve/auto-reject before cut-off**, so payroll inputs are final.
11. **Negative balance options** (block, borrow to year-end, mark as LOP).
12. **Maternity grant rules** (min/max days, once every two years, beyond max = LOP) and gender-based applicability.
13. **Partial cancel and leave extension** with approval, and a reason field.
14. **Calendar sync** (Google/Microsoft 365) and leave visible to the team by department.
15. **Customize Balance with a reason** for migrating balances from Excel or an old HRMS.
16. **Push LOP to payroll** (Zoho Payroll, greytHR, Paybooks), which suits companies that keep payroll elsewhere.
