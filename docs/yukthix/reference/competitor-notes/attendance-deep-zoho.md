# Zoho People: Attendance and Shifts deep dive (14 Dec 2026)

Scope: the Attendance and Shifts services in Zoho People 5.0, plus the parts of Time Tracker that touch attendance (overtime, payroll hours). Covers attendance policy, check-in sources (web, mobile, GPS, face, kiosk, biometric, FTP, API, import), office-in vs remote-in, remote work policy, breaks, hourly permission, on duty, regularisation, grace and penalties, overtime, shifts (margins, night shifts, core hours, allowance, rotation, patterns, auto assignment), present by default, location tracking, reports and the payroll link.

## Method and sources

- Same method as `people-deep-zoho.md`: public help pages only, no sign-ups, logins, trials, forms, downloads or installs.
- Main source: Zoho's public help centre, Administrator Guide 5.0, Attendance Management settings articles (20 listed), the biometric plugin article, and the Shifts settings and operations articles.
- Release notes: `zoho.com/people/whats-new.html` (read to March 2025; the rest was cut off).
- Zoho Payroll KB for the People-to-Payroll LOP sync.
- Community threads [community] and review snippets [review] through search only.
- The founder's look-only walk-through in `zoho-pages.md` (17 Nov 2026) for screen layout, marked [seen].
- Key: "KB/att/..." stands for `https://help.zoho.com/portal/en/kb/people/administrator-guide/attendance-management/settings/articles/...`; "KB/shifts/..." for `.../administrator-guide/shifts/...`.
- Could not access: the "Overtime Submission, Approval, and Export" article (linked but not found by search), the IP Restrictions article body (only its search snippet), the Shift Patterns and Shift Rotation article bodies (snippets only), the API biometric method article, help videos, G2/Capterra full text.

---

## Quick map (where things live)

| Area | Path |
|---|---|
| Turn features on | Settings > Attendance > Configuration > Methods (Regularization, On Duty, Hourly Permission, Break, Kiosk, Office In and Remote In, Location Tracking) |
| General policy, round-off, payable days | Settings > Attendance > Configuration > Attendance Policy |
| Grace and penalties | Settings > Attendance > Configuration > Specific Policies |
| Overtime | Settings > Attendance > Configuration > Overtime Policies; Automation > Overtime Scheduler |
| Check-in rules, face recognition, alerts | Settings > Attendance > Configuration > Check in and Check out Policy |
| Office / remote | Settings > Attendance > Remote Work > Office in and Remote in; Remote Work Policy |
| Regularisation, On Duty, Hourly Permission, Breaks | Settings > Attendance > Configuration > (each tab) |
| Kiosk | Settings > Attendance > Kiosk Setup |
| FTP plugin | Settings > Attendance > Configuration > FTP Plugin |
| Present by default | Settings > Attendance > Automation > Present by Default |
| IP restriction | Settings > Attendance > Permissions > IP Restriction |
| Shifts | Settings > Shifts > Configuration > Manage Shifts / General / Auto Shift Assignment / Shift Patterns; Automation > Shift Rotation |
| Admin operations | Operations > Attendance (User-specific, Regularization, On Duty, Remote Work Requests, Biometric ID Mapping, Check-in/out Import & Export); Operations > Shift (Manage Shifts, Employee Shift Mapping, Map Shift Pattern, Shift Group) |
| Employee | Attendance > My Data > Attendance Summary (list, tabular, calendar), Regularization, On Duty, Remote Work Requests, Shift |
| Reports | Reports > Organization Reports > Attendance (Muster roll, Overtime policy report, Expected vs Worked Hours, Presence hour break-up, Attendance data for payroll) |

---

## 1. Attendance policy (general)

Source: KB/att/setting-up-attendance-policy-in-zoho-people

- **Total hours:** first check-in to last check-out, or every valid in/out pair (time outside between pairs is excluded).
- **Expected hours:**
  - **Strict:** fixed hours for half day and full day, or "shift hours" (full day = shift length, half day = half). Example: half = 4 h, full = 8 h; 7 h = half present, half absent, 1 h deviation; 10 h = full day + 2 h overtime.
  - **Lenient:** one valid punch marks present; hours over the minimum are overtime, under are deviation.
- **Overtime and deviation:** switch on to show them in entries and reports and use them in pay.
- **Maximum hours per day:** separate for half and full day in strict mode; overtime above the max is not counted.
- **Round-off:** early or late first check-in rounded to shift start (always, or within a buffer, example 15 min); early or late last check-out rounded to shift end; total hours rounded to expected if within N minutes (example 7:55 → 8:00 with a 10-min buffer).
- **Payable days/hours:** choose to include weekends, statutory weekends, non-statutory weekends, holidays and leave. Shown in the attendance data for payroll report.
- **Late-night hours:** window set per location (default 10 PM-6 AM in the overtime article), paid differently.
- **Effective date** and **"Update older attendance entries"** to re-apply a changed policy to past records.
- **Designation-based policies** (Mar 2026) and **division-based geo restriction and OT policy** (Jul 2026).
- **Enhanced attendance status** (Oct 2026); statuses shown: Yet to Check-in, Office-In, Remote-In, Present by default, Leave, On Duty, Weekend.

## 2. Specific policies, grace periods and penalties

Source: KB/att/specific-policies

- **Override levels:** user > employment type > department > designation > location > shift > general policy (first match wins in that order).
- Can change working hours, mode, overtime rules, round-off and grace.
- **Grace allowances:** separate for first check-in (late), last check-out (early), working hours and core working hours.
- **Count period:** week, month or pay period. Admin sets the number of free instances. "On multiples of N" option (with 2: the 2nd, 4th, 6th... are penalised).
- **Penalty:** deduct 0.25, 0.5 or 1 day from a chosen leave type. If that balance is used up, the day is marked Absent (or the next leave type in the example).
- **"Apply the highest absence penalty for multiple deviations"** (May 2026): only the biggest penalty for one day (strict 0.5 + grace 0.25 = 0.5).
- **Leave-aware grace:** check-in grace is skipped if the person has first-half, first-quarter or hourly leave in that window; check-out grace likewise for second half.
- Grace also applies to imported entries and admin-added entries.
- **Notify by email** on deduction or absence (template editable).
- **Deviation alerts** (check-in settings): late check-in, early check-out, missed check-in, insufficient hours, insufficient core hours, each with a threshold and recipients (employee, manager). Late-arrival/early-exit notifications May 2025; enhanced May 2026.

## 3. Check-in sources and rules

Source: KB/att/check-in-and-check-out-preferences

- **Web and/or mobile** punch, each with: location mandatory, notes mandatory, breaks allowed even if punching is off.
- **Web location accuracy:** under 1000 m shows lat/long; 1000-3000 m shows lat/long + accuracy; above 3000 m or none falls back to IP. Zoho itself says browser location can be faked and recommends the mobile app.
- **Rules:** show all punches or only first/last; show daily status in profile; show early/late info; **check-out must use the same source as check-in** (Web, Mobile, Biometric, Kiosk; Aug 2025); block entries from iOS assistants (Siri shortcuts); **block entries on approved leave** (also blocks regularisation, on-duty and permission; Mar 2026); block entries on weekends and/or holidays.
- **Face recognition:** capture photo only, or capture and verify against the Zoho People profile photo; web and mobile set separately. **Liveness** (head-movement prompts) on Android app only, N steps. Depth-sensing iPhones/iPads recommended.
- **Edit permissions:** who can view and edit own or reportees' entries, with notifications.
- **Reminders:** check-in and check-out reminders based on shift.
- **Predictions:** shows each person's usual in/out time from the last two months; visible to self and to manager / department / everyone as set.
- **Auto check-out** (Sep 2026, per shift): fixed time, N hours after check-in, or shift end; not for manual/imported entries.
- **Early check-in and late check-out adjustment** (Oct 2025).
- **Remote check-in with an On Duty record** (Sep 2026).

## 4. Kiosk

Source: KB/att/zoho-people-kiosk-zoho-people

- Shared iOS/Android device (Kiosk app) or browser. Setup: kiosk name, a login email (any verifiable email), time zone, country, language. Several kiosks allowed, each with its own login.
- **Face only** (no PIN or QR in the docs). Matches against People profile photos only; people without a photo must punch another way.
- Optional liveness (app only).
- **Image retention:** delete right after verification, or keep against the entry and auto-delete after 3 months (Apr 2026). Kiosk images visible in attendance summary (Jun 2025).
- IP and geo restrictions do **not** apply to kiosk punches (city from IP is still recorded).
- Professional plan and above.

## 5. Biometric devices, FTP, API and import

- **Two methods:** API (device or middleware pushes to the Zoho People attendance API) and **Plugin**. Vendor cloud APIs are not supported directly. Source: KB/people/administrator-guide/attendance-management/biometric-device-integration/articles/plugin-method
- **Plugin method:**
  - Runs on a Windows machine on site: Apache Tomcat 9 + OpenJDK, reading the device software's database (MS SQL Server, MS Access or MySQL). Cloud servers only if they have a Windows GUI. Needs an IT person or the device vendor.
  - Table needs employeeID, eventTime, isCheckin (1/0), downloadDate. Without downloadDate data can be lost; use a 1-2 hour delay.
  - Delay and sleep time minimum 5 minutes. Manual re-sync up to 31 days per run.
  - No IN/OUT direction in the device? Push each punch as both, or treat punches as alternating (odd count uses only the first two).
  - Auth with a Self Client token (scope ZohoPeople.attendance.all). Long list of Tomcat error fixes in the article.
  - No device brands named; "any device" that can use the API or meet the plugin needs.
- **Biometric ID mapping:** Operations > Attendance > Biometric ID Mapping (add, import, export) when device IDs differ from employee IDs. All shifts in use must exist in People.
- **FTP plugin:** FTP, FTPS (explicit or implicit) or SFTP; file name pattern, path, date/time format, in/out format, start row, input time zone; field mapping; time-based or day-based sync; effective date set once; one active server config; sync audit log kept 1 year; resumes after drop; Professional plan and above. Source: KB/att/ftp-plugin
- **Import/export:** Operations > Attendance > Check-in/out Import & Export, XLS/XLSX/CSV up to 5 MB; export "all entries" or first/last [seen].
- **Office-in sources** include biometric, FTP, imports, kiosk (see section 6).

## 6. Office In, Remote In and remote work policy

- **Office-In sources:** biometric, FTP, file imports, on-duty, hourly permission, regularisation, kiosk, allowed office IP ranges, geofenced office locations. Everything else is Remote-In. Source: KB/att/office-in-and-remote-in
- **Day rule when both exist (pick one):** office if any office entry; remote if any remote entry; office if office hours ≥ HH:mm; whichever has more hours; type of first punch; type of last punch.
- Labels "Office In" / "Remote In" can be renamed.
- **IP restriction:** IP ranges per user group; static IPs recommended (dynamic IPs refresh every 72 hours). **Geo restriction:** allowed geo boundaries; radius/polygon detail not public. IP + geo can be combined.
- **Remote Work Policy** (Dec 2025, enhanced Feb and Apr 2026). Source: KB/att/remote-work-policy-zoho-people
  - Default: no cap, no approval.
  - Cap remote days per week or month; restrict to chosen weekdays; restrict requests to weekends, chosen weekdays or holidays; block past dates.
  - Approval: always, never, or only beyond the cap. Approver can edit dates. Reason list, type, description and proof can be mandatory.
  - Remote check-in can auto-create a request ("Unapproved Remote-In" until approved; needs a cap). Same-day remote after office check-in allowed (optional minimum office hours). Remote allowed when an On Duty exists. Remote check-in before approval, marked approved/unapproved later.
  - Several policies: the most generous applies. **Ad-hoc remote days** (date range, reason, applicability) override everything, no request needed (for example floods or strikes).
  - Regularisation can be limited to approved remote days (May 2026 "Remote work regularization control").

## 7. Breaks

Source: KB/att/breaks

- Paid or unpaid. Fixed time (12:30-1:30) or credited by hours worked (45 min after 6 h + 15 min after 8 h; Mar 2025).
- Automatic (logged by rule, or "mark breaks from check-in/out gaps") or manual (Start / Resume Work; only after check-in). Allowed duration for manual fixed breaks.
- Breaks cannot overlap core working hours if restricted (Aug 2025); overlap emails go to employee, manager and admin.
- Admins can add breaks manually to an entry (Sep 2025).
- Paid/unpaid break visibility to employees is a report setting.

## 8. Hourly permission (short leave)

Source: KB/att/hourly-permissions

- Weekly or monthly limits: total time per period, min and max per request, number of requests per period.
- Limit to shift time, or allow after shift end if the person checked in within grace (example 30 min grace = up to 30 min after shift) (Jun 2025).
- Reason and proof mandatory switch; applicability by group or user; approvals.

## 9. On Duty

Source: KB/att/on-duty-zoho-people

- Durations: full day, half day, quarter day, hourly.
- On-duty types are a custom list (examples Client visit, Work from home).
- Restrict future dates; description and document mandatory switches; approvals.
- On-duty days count as Office-In and can count as workdays for leave accrual and payable days.

## 10. Regularisation

Source: KB/att/attendance-regularization-zp

- **Entry type:** Add a new punch (adds the From-To difference to existing hours) or Replace first check-in / last check-out (hours = From-To only).
- Reasons list, reason mandatory; description and proof mandatory switch.
- **Limits:** within N days of the date (example 7); max N days per period (example 1 per week).
- **Future dates and times** allowed if switched on (Jun 2026).
- **Only on approved remote days** option.
- With or without approval.
- Regularised days reverse LOP and sandwiched absences automatically (leave report and additional options settings).
- Employee path: Attendance > Regularization > Add Request (month stepper, status filter: All, Submitted, Cancelled) [seen].

## 11. Present by default

Source: KB/att/mark-present-by-default

- Groups (all users or criteria) with an effective date range (open end allowed). No punching needed; marked Present at 12 AM for the shift length; Absent never applies; absence only through leave.
- Full-day leave, weekends and holidays are skipped. Overtime and regularised entries still count.
- Past dates: rerun adds up to one month at a time. Deleting the group leaves created entries in place.
- Extended applicability Oct 2025. Useful for senior staff, field sales or contract staff without devices.

## 12. Location tracking (mobile)

Source: KB/att/location-tracking-using-zoho-people-mobile-application

- Captures points at a set interval (example 15 min) only between check-in and check-out; pauses on breaks.
- Org-wide or by specific policy (user, department, employment type, designation, shift).
- Max consecutive capture failures before **auto check-out**; geo-restriction breach can auto check-out and notify.
- Timeline and map markers (not a continuous route). Self, manager and admin views. Export XLS/CSV with coordinates and notes.
- Needs employee consent ("while using the app" is enough). Professional plan and above, **enabled by emailing support**. Work-location tracking in the mobile app Mar 2026.

## 13. Overtime

Source: KB/att/overtime-policy-zoho-people-attendance-service, KB/att/overtime-scheduler

- **Applicability:** location, department, division, employment type; match order employment type > department > location > division.
- **Submission:** Post-overtime (always on) and optional Pre-overtime (request first; cannot record beyond the approved time).
- **Approval** (Mar 2026): approve and track approved hours; manual approval requests (default on) or via **Overtime Scheduler** (weekly, monthly or on payroll processing day; scheduler submissions are not auto-approved/rejected by the pay period rule).
- **Thresholds, each with an "extended" tier** (Zoho's examples): daily 8 h / 10 h; weekly 40 / 48; monthly fixed 160 or by month length (28 d = 176 ... 31 d = 180); bi-monthly 320 / 352; quarterly 480 / 528; yearly 1,920 / 2,112. Overtime = capped hours − expected hours (11 h worked, 8 expected, 10 cap = 2 h).
- **Types:** weekday, weekend, holiday, late-night (regular, overtime, late-night + holiday).
- **Alerts** to employee and manager: monthly over limit, yearly over limit, monthly limit breached more than N times a year, total monthly incl. weekend extended, rolling average over consecutive months, rolling average over up to 6 weeks.
- **Overtime policy report** (Japan: "Article 36 report"); XLS/XLSX/CSV. Japan preset policy exists; **no India Factories Act preset**.
- **Shift margin rule:** overtime counts only after required hours are met inside the shift margin; time outside the margin is not payable.
- **No pay rate or multiplier in People.** Rates are applied in payroll. "Export attendance data for payroll with detailed overtime" (Jun 2026).
- Overtime can become comp-off through the leave comp-off scheduler (see `leave-deep-zoho.md` section 7).
- Timesheet overtime policy (Jul 2025) exists separately in Time Tracker.

## 14. Shifts

Source: KB/shifts/settings/articles/shift-settings, KB/shifts/operations/articles/shift-operations

- **Shift fields:** name, colour, start/end; **margin** before start and after end (only that window is payable; 9-6 with 1 h margin = 8-7).
- **Night shifts:** the day window is split around the shift using the non-working hours (10 PM-6 AM shift: window 2 PM Tue-2 PM Wed; a 3 PM Wed punch belongs to Wednesday).
- **Core working hours:** up to 5 windows per shift (May 2025); cannot overlap breaks.
- **Weekends by shift:** full, first half or second half, with statutory weekend support (Sep 2025).
- **Auto check-out:** one method per shift (fixed time, duration after check-in, shift end).
- **Shift allowance:** per-day rate; full amount after N hours; **prorated** = actual / expected x full (Zoho: ₹700 for 7 h, 4 h → ₹400) (Sep 2026). Visible in Attendance Summary and Presence Hour Break-up report.
- **Applicability:** locations, departments, divisions, streams, people with AND/OR (Oct 2026). Applicability = eligibility only; assignment is separate.
- **Default shift:** "General", used when nothing else is assigned.
- **Mapping permissions:** managers and employees can view/edit mapping; edit past schedules in current pay period or calendar year; see department schedules; reason mandatory; **minimum lead time** before shift start for change requests (hours/days); approval flow; email or feed notification on change. Enhanced Oct 2025.
- **Employee Shift Mapping:** weekly (default) or daily roster grid; filters; Change Shift (people, shift, date, reason); managers via Attendance > Team > Shift Schedule.
- **Shift patterns:** weekly, monthly or custom; gallery templates (alternate week, 4-on-4-off, monthly). Map by group, location, department, designation, role or person, with start day and effective period; optional update of past entries (last 2 months only); preview; conflict handling (exclude or overwrite). New hires must be mapped individually.
- **Shift rotation:** scheduler (daily, weekly, bi-weekly, monthly) that moves people to the next shift; audience by role, department, designation, location, user. [community] a user reported rotations never ran (no answer).
- **Auto shift assignment:** picks the shift from the check-in time (closest start, most recently started, or next to start); current day only; overridable.
- **Shift groups** for rostering [seen]. **Audit history for shifts** (Sep 2025). **Enhanced shift calendar** (Jun 2025).
- Holidays can be per shift and beat location holidays (see leave notes).

## 15. Reports and payroll link

- **Attendance Summary** (employee): list with day timeline, tabular (First In, Last Out, Total Hours, Payable Hours, Present / Late Night / Overtime), calendar; sticky footer counters (Payable Days, Present, On Duty, Paid leave, Holidays, Weekend) [seen].
- **Muster roll:** person x day with Shift and Status columns; legend P, OT, H, W, SW, NSW, A, DT (deviation), paid leave, On Duty [seen].
- **Report settings:** manager access to team reports; who can view/edit Expected vs Worked Hours; **carry forward balance hours** (unpaid hour shortfall moves to next pay period); show payable hours and paid/unpaid breaks to employees. Source: KB/att/reports-settings
- **Pay period + lock** shared with Leave: processing day computes LOP and Expected vs Worked Hours; lock blocks edits after; absences auto-converted to leave (see leave notes section 14).
- **Zoho Payroll sync:** People pay period must match the Payroll pay schedule; processing day on or before payday; LOP pushed (People: Leave > Reports > LOP Reports > Push to Payroll) or fetched in the pay run; one-way; employees and locations sync daily at 12:00 AM plus Instant Sync; monthly pay period only; only employees in the current pay run. LOP can be pushed after cut-off. Source: zoho.com/in/payroll/help/employer/integrations/integrations-people.html, zoho.com/in/payroll/kb/employer/pay-runs/fetch-lop-people.html
- Other payroll targets: greytHR, Paybooks, Xero (UK May 2025, AU Sep 2026), QuickBooks.
- Attendance metrics in performance reviews (May 2026).
- Password-protected attendance exports; "scale view" day timeline (Additional Options).

## 16. Mobile app (attendance parts)

- Check-in/out with GPS and selfie or face verify; liveness on Android; breaks; regularisation, on-duty, permission, remote requests; manager approvals including shift change; location tracking; App Lock. See `people-deep-zoho.md` section 15. [review] mobile is slower and lacks some web features; no offline punching documented.

---

## Strengths

- Covers almost every punch source: web, mobile GPS, face verify with liveness, kiosk, biometric plugin or API, FTP/SFTP, file import, plus present-by-default.
- Remote work is a first-class policy (caps, approval only beyond cap, ad-hoc remote days, office/remote day rule).
- Grace with "every Nth instance" counting, leave-deduction penalties, and the no-double-penalty rule.
- Very detailed overtime thresholds and alerts, pre-approval, schedulers.
- Shift engine: margins, night-shift windows, core hours, prorated shift allowance, patterns, rotation, auto assignment, lead time for changes.
- Tight hand-off to payroll with lock, LOP and hour carry-forward.

## Weaknesses and complaints

- Biometric plugin needs an on-site Windows box with Tomcat and DB access; no direct support for common Indian device clouds (eSSL/ZKTeco cloud APIs not named); 31-day re-sync cap. Integration is "IT person or vendor required".
- Location tracking must be enabled by support; geo-fence radius not documented.
- No overtime pay rates or multipliers in People; no India (Factories Act) overtime preset, only Japan.
- Kiosk is face-only; no PIN/QR fallback.
- Settings are spread over many pages; [review] "attendance policies ... can be a bit complex" (Indian Capterra reviewer) and support is slow (Capterra support theme mostly negative).
- Payroll LOP sync only for monthly pay periods and one-way.

---

## Things Zoho does that a small/mid Indian company would care about

1. **Biometric device sync** (plugin on a local PC, or API) with ID mapping, so existing eSSL/ZK-style machines keep working.
2. **Mobile check-in with GPS and selfie / face match**, plus geo and IP limits, for field staff and branch offices.
3. **Shared-tablet kiosk with face recognition** for factory or retail gates, with images auto-deleted after 3 months.
4. **Late-coming grace with "3 lates = half day leave" style penalties**, deducted from a chosen leave type, with no double penalty on one day.
5. **Strict half-day / full-day hours** and shift-based thresholds, matching typical Indian attendance rules.
6. **Night shifts across midnight**, rotating shifts, 4-on-4-off patterns and auto shift by punch time, for BPO, hospitals and plants.
7. **Shift allowance (night allowance) prorated by hours**, ready for payroll.
8. **Regularisation with a window and monthly cap** (forgot to punch), and **on-duty** for client visits.
9. **Hourly permission** (short leave) with monthly hour and count caps.
10. **Work-from-home caps per week or month** with approval only above the cap, and ad-hoc WFH days for emergencies.
11. **Overtime tracking with pre-approval and a scheduler**, and overtime turned into comp-off.
12. **Present by default** for senior staff or people without devices.
13. **Muster roll report** with status codes, useful for labour inspections.
14. **Pay-period lock and LOP push** to Zoho Payroll, greytHR or Paybooks, so payroll uses frozen attendance.
15. **Statutory vs non-statutory weekends and half-working Saturdays.**
