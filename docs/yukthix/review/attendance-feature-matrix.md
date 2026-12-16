# Attendance feature matrix: YukthiX vs Keka, greytHR, Zoho People, Darwinbox (version 2, 14 Dec 2026)

Inputs: `functional-review-02-attendance.md` (this folder), founder decisions 3236-3240 in `../reference/competitor-notes/compare-summary.md`, and the deep competitor notes in `../reference/competitor-notes/`: `attendance-deep-keka.md`, `attendance-deep-greythr.md`, `attendance-deep-zoho.md`, `attendance-deep-darwinbox.md`.

**How this was built**
- **YukthiX column:** every row re-checked in the code on 14 Dec 2026 (repo `C:\D-drive\exam-app-org`, branch `test/yukthix-main`, read-only, by search only, no build). Paths are relative to the repo root. `API` = `apps/api/src`, `REG` = `apps/api/src/org-structure/settings-registry.ts`, `UI` = `packages/yx-ui/src/screens/time`, `WEB` = `apps/web/app/yx/(app)/time`. A file path without a prefix is in `API/time`. No "Yes" without a file and line.
- **Competitor columns:** from the deep notes. A tag like `[Kd§4]` means section 4 of `attendance-deep-keka.md`; `Gd` = greytHR, `Zd` = Zoho, `Dd` = Darwinbox. Each deep note lists its URLs (Keka by help-centre article id). Where a deep note says nothing, the cell keeps its first-version value and tag (K40, G12, Z11, D2 and so on, listed under Sources).
- **Values:** Yes / Partial / No / ?. "?" means the public sources do not say either way. It is not a "No". "mkt" means the only source is the vendor's product page or blog.
- **Row numbers:** rows 1-58 keep their first-version numbers. New rows (59-82) sit at the end of their group.

**Source limits (read before quoting)**
- **Keka:** help-centre pages still refuse automated reads, but the public Zendesk Help Center API returned all 2,435 articles. All 231 attendance articles were read in full. Keka cells now rest on full articles, not titles. Product-page claims (selfie, Wi-Fi clock-in, "200+ devices") are marked as such and not counted as Yes. Three cells (55, 56, 57) keep first-version tags.
- **greytHR:** about 50 admin help articles and 29 monthly release digests were read. The setting screens behind sign-in were not seen. The Visage kiosk, Office Locator and Astra apps were not installed. Cells 15, 18, 32, 33, 35, 36, 40, 52, 54, 55 and 56 keep first-version tags.
- **Zoho People:** Administrator Guide 5.0 attendance and shift articles were read. The IP restriction, shift pattern and shift rotation articles were snippets only. Release notes were readable only up to March 2025. Cells 24, 25, 27, 51, 54, 55 and 56 keep first-version tags.
- **Darwinbox:** the help centre still needs a sign-in. The deep note uses product pages, the public list of Darwinbox's own connector tool names (proof that an action exists, not its rules), the API directory, an old blog and review snippets. Many "?" are now answered, but often only by marketing ("mkt"). Late-mark rules, OT formulas and device models are still not public.

## Matrix

| # | Feature | YukthiX | YukthiX evidence | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|---|---|
| **Capture** | | | | | | | |
| 1 | Web clock-in | Yes | attendance.service.ts:250, 263 (`record`, source `web`) | Yes [Kd§1] | Yes [Gd§4] | Yes [Zd§3] | Yes [Dd§1 mkt] |
| 2 | Clock-in from a phone | Yes (phone browser) | devices.controller.ts:186 (`me/punch`); source `mobile` in attendance.service.ts:263 | Yes [Kd§1] | Yes [Gd§4] | Yes [Zd§3] | Yes [Dd§14 mkt] |
| 3 | Selfie on punch | **No** | No selfie code in API/time. The design only shows "Selfie check-in isn't on for your company yet" (UI/field.tsx:238). Decided in 3240 | Partial [Kd§1] (product page only, no help article) | Yes [Gd§4] (photo sent to the manager) | Yes [Zd§3] (capture, or match to the profile photo) | ? [Dd§3] |
| 4 | Face liveness check | **No** | providers/face-match.ts:7-15 (enrol, identify, forget only) | ? [Kd§1] (not in any of the 231 articles) | Yes [Gd§4] (blink; anti-spoofing Sep 2025) | Yes [Zd§3] (Android app) | ? [Dd§3] |
| 5 | Geofence, several points per site | Yes | time-maths.ts:328 (`geoPointsOf`), :356 (`checkInVerdict`) | Yes [Kd§1] (several locations, radius each) | Yes [Gd§4] (6-8 points per office) | Partial [Zd§6] (geo boundaries; shape not public) | Partial [Dd§2 mkt] |
| 6 | Geofence auto sign-in (app in background) | **No** | No such code in API/time | No [Kd§1, §20] (leaving the fence is not even an auto clock-out) | Yes [Gd§4] (50 m minimum radius) | Partial [Zd§12] (auto check-out on breach only) | ? [Dd§2] |
| 7 | IP restriction | Yes | attendance.service.ts:44 (`networkOf`); location `ipRanges` (time-maths.ts:336) | Yes [Kd§1] | Yes [Gd§1] | Yes [Zd§6] | Yes [Dd§1 mkt] |
| 8 | Wi-Fi name (SSID) check | Yes | time-maths.ts:360 (`wifiNames` match) | ? [Kd§1] (product page claim only) | Partial [Gd§4a] (Wi-Fi details kept per office) | ? [Zd§3] | ? [Dd§1] |
| 9 | Device binding (phone / computer) | Yes | REG:737 `attendance.phone_binding`, REG:739 `attendance.web_device_approval`; devices.controller.ts:149 `me/bind` | ? [Kd§1] | Yes [Gd§4c] (DeviceDetect; change by workflow) | ? [Zd§3] | ? [Dd§1] |
| 10 | Kiosk on a shared tablet | Yes | kiosk.controller.ts:31-86; REG:741 `kiosk.methods` pin / qr / face | Yes [Kd§1] (paid add-on, face) | Yes [Gd§4d] | Yes [Zd§4] (face only, no PIN or QR) | ? [Dd§3] |
| 11 | Face recognition match | Partial | providers/face-match.ts:3-5 (provider "to decide"), :21 (dev fake refused in production); consent kept (devices.service.ts:542) | Yes [Kd§1] (kiosk) | Yes [Gd§4] | Yes [Zd§3, §4] | Yes [Dd§3 mkt] |
| 12 | Biometric device link (push / SDK / SQL / API) | Partial | Generic JSON batch only: API/payroll/payroll.controller.ts:155 `POST device-batches`, API/payroll/dto.ts:130-143; device-backfill.service.ts:10-15 | Yes [Kd§1] (SQL, SDK, push, API; Keka's team sets it up) | Yes [Gd§5] (Astra PC connector; signed swipe API) | Yes [Zd§5] (API, Windows plugin, FTP / SFTP) | Partial [Dd§4] (punch API; method not public) |
| 13 | Named device brands (eSSL, ZKTeco, Matrix) | **No** | No ADMS / iclock / vendor adapter in apps/api/src. Decided in 3237 | ? [Kd§1] ("200+ devices" on the product page only) | ? [Gd§5] | No [Zd§5] (no brands named; vendor cloud APIs not supported) | Partial [Dd§4] (third-party eSSL / Matrix bridge) |
| 14 | Offline punch, synced later | Yes | devices.controller.ts:193 `me/sync`; kiosk.controller.ts:86 `sync`; device-rules.ts:20; age limit message UI/attendance.tsx:259 | Yes [Kd§1] (Android, kiosk) | ? [Gd§4] | ? [Zd§16] (none documented) | ? [Dd§3] |
| 15 | CSV / Excel punch import | **No** | Punch intake is the JSON batch only (row 12); CSV is export only (UI/ops.tsx:1665, 1766). Decided in 3237 | Partial [Kd§1] (log import; past-date clock times not allowed from Excel) | Partial [G12] (Excel muster) | Yes [Zd§5] (XLS / CSV up to 5 MB) | Yes [Dd§1] (backdated attendance API) |
| 59 | Device user ID mapped to the employee | **No** | Device punches must carry the employee code itself (API/payroll/dto.ts:130-134 `employeeCode`); no mapping table | Yes [Kd§1] (attendance number per person, bulk import) | Yes [Gd§1, §5] (card number; employee number as card) | Yes [Zd§5] (Biometric ID Mapping) | ? [Dd§4] |
| 60 | Device and sync health alerts | Partial | Kiosk turns "stale", then "offline" after 60 min (device-rules.ts:6-8); nothing for biometric readers (no link yet) | Yes [Kd§1] (sync tool alert email) | Yes [Gd§5] (Astra health, resync) | Partial [Zd§5] (sync audit log) | ? [Dd§4] |
| 61 | Present by default (no punching) | Yes | REG:622-626 `attendance.mode` = `assumed_present` (dated; by location, department, employment type); day-engine.service.ts:56 | Partial [Kd§2] (switch tracking off per person, no bulk) | ? [Gd§3] | Yes [Zd§11] | ? [Dd§1] |
| 62 | Timesheet-based attendance | Yes | REG:626 `timesheet` mode; day status `no_timesheet` (time-maths.ts:455); timesheet.service.ts:49 | Partial [Kd§18] (PSA timesheets kept apart; product page claim) | Partial [Gd§11] (timesheets Jun 2026; link to attendance not stated) | Partial [Zd§13] (Time Tracker kept apart) | Partial [Dd§12] (project timesheets; link not stated) |
| 63 | Break punches (start and end a break) | Yes | dto.ts:228-229 (`break_start`, `break_end`); attendance.service.ts:288-289; frequent-breaks report REG:840-841 | No [Kd§3] (fixed break windows instead) | ? [Gd§6] | Yes [Zd§7] (manual or automatic; paid or unpaid) | ? [Dd§1] |
| 64 | Punch window around the shift | Partial | Check-in opens N minutes before the shift (REG:707); no closing window after the shift ends | Yes [Kd§7] (slot duration, auto clock-out) | Yes [Gd§6] (in and out margin) | Yes [Zd§14] (margin before and after) | ? [Dd§5] |
| **Shifts** | | | | | | | |
| 16 | Several shift types | Yes | REG:712-716 (fixed, flexi, split); roster-rules.ts:137 | Yes [Kd§7] | Yes [Gd§6] | Yes [Zd§14] | Yes [Dd§5 mkt] |
| 17 | Night shift across midnight | Yes | roster-rules.ts:133 (a shift ending before it starts runs into the next day) | Yes [Kd§5, §7] (day definition for overnight shifts) | Yes [Gd§6] (overstay up to 12 h) | Yes [Zd§14] | Yes [D2] |
| 18 | Flexi shift with core hours | Yes | REG:712, 714-715 `attendance.flexi.*`; time-maths.ts:425, 631 | Partial [Kd§7] (gross hours, no core hours) | Partial [G14] | Yes [Zd§14] (up to 5 core windows) | ? [Dd§5] |
| 19 | Split shift | Yes | REG:713, 716 `attendance.split.min_gap_minutes`; time-maths.ts:409 | Yes [Kd§7] (up to 3 shifts a day) | Yes [Gd§6] (2 sessions, 2 h gap) | ? [Zd§14] | ? [Dd§5] |
| 20 | Auto shift detection from punch time | **No** | No detection code in API/time | Yes [Kd§7] | Yes [Gd§3] | Yes [Zd§14] | ? [Dd§5] |
| 21 | Shift rotation | Yes | dto.ts:698-710 (`PatternDto`, kind `cycle`) | Yes [Kd§8] (Scheduler add-on) | Yes [Gd§6] (up to 4 weeks) | Yes [Zd§14] | Partial [Dd§5 mkt] (shift patterns) |
| 22 | Weekly-off patterns | Yes | dto.ts:710 (a null cycle day = weekly off); REG:725 `roster.min_weekly_offs` | Partial [Kd§9] (half days; no 2nd/4th Saturday pattern) | Yes [Gd§3] (weekend policy; 2nd and 4th Saturday) | Yes [Zd§14] (statutory and half weekends) | Yes [Dd§5] |
| 65 | Shift allowance from attendance | **No** | No shift or night allowance anywhere in apps/api/src | Yes [Kd§11] (by shift or clock-in time; formula) | Partial [Gd§6] (Request Hub use case) | Yes [Zd§14] (per day, prorated by hours) | ? [Dd§5] |
| 66 | More than two shifts a day for one person | Partial | A split shift has two parts (time-maths.ts:409) | Yes [Kd§7] (up to 3) | Partial [Gd§6] (2 sessions) | ? [Zd§14] | ? [Dd§5] |
| **Roster** | | | | | | | |
| 23 | Draft and publish a roster | Yes | roster.service.ts:311-376 (draft vs published); REG:727 `roster.change_notice_hours` | Yes [Kd§8] (Shift Board, publish) | Partial [Gd§6] (manager upload, override) | Partial [Zd§14] (mapping grid, no publish step) | Partial [Dd§6 mkt] |
| 24 | Shift swap between staff | Yes | roster.service.ts:25, 42 (`time.shift_swap` with approval), checked by roster-guard.ts | Partial [Kd§8] (change request only) | Partial [Gd§6] (change request only) | Yes [Z12] (support must enable) | Yes [Dd§5] (swap tool) |
| 25 | Open shifts (staff claim or bid) | Yes | open-shifts.service.ts; REG:729 `roster.open_shift_rule` | ? [Kd§8] | ? [Gd§6] | ? [Z11] (only in the separate Zoho Shifts) | ? [Dd§6] |
| 26 | Auto-roster from demand | Yes | auto-roster.service.ts (people needed per shift and weekday) | ? [Kd§8] | ? [Gd§6] | Partial [Zd§14] (patterns) | Partial [Dd§6 mkt] (demand-based schedules) |
| 27 | Roster law checks (rest, hours, spread, weekly off) | Yes | roster-rules.ts:10, 36 (blocking rules); REG:710, 721-725 | ? [Kd§8] | ? [Gd§6] | Partial [Z11] (max hours, no rest) | Partial [Dd§13 mkt] (location hour limits, rest) |
| 67 | Employee asks to change a shift or weekly off | **No** | Only a peer swap exists (roster.service.ts:42); no other roster request type is registered | Yes [Kd§8] | Yes [Gd§6] (limits, notice, auto-approve) | Yes [Zd§14] (lead time, approval) | Yes [Dd§5] (shift change, weekly-off change) |
| 68 | Roster import from Excel | **No** | In-app bulk change and copy-week only (time-ops.controller.ts:160, 167; dto.ts:753-765) | Yes [Kd§8] (WO / WOF / WOS codes) | Yes [Gd§6] (manager upload) | ? [Zd§14] | Partial [D2] (import) |
| **Daily status rules** | | | | | | | |
| 28 | Grace period | Yes | dto.ts:533, 593 `graceMinutes`; attendance-ops.service.ts:110 | Yes [Kd§4] | Yes [Gd§6] | Yes [Zd§2] | Yes [Dd§8] |
| 29 | Half day by hours worked | Yes | time-maths.ts:600 (`half_day` from worked minutes) | Yes [Kd§4] (% of shift hours, tiers) | Yes [Gd§6] | Yes [Zd§1] | Partial [Dd§8] |
| 30 | Late-in and early-out tracking | Yes | attendance-ops.service.ts:324-327 (late marks, early exits); WEB/reports/page.tsx:13 | Yes [Kd§16] | Yes [Gd§2] | Yes [Zd§2] | Yes [Dd§8] |
| 31 | Penalties (leave or loss of pay) | Partial | REG:833-834, time-rules.ts:263: late marks over a free count cost days of pay (default 0). No leave option, no early-out or short-hours penalty (rows 69, 70); no 3% cap yet (decided in 3239) | Yes [Kd§4] | Yes [Gd§2] | Yes [Zd§2] | Partial [Dd§8] |
| 32 | Missing punch auto-handling | **No** | Day stays `missing_in` / `missing_out` (attendance-ops.service.ts:24); REG:854-860 only blocks payroll or warns; the daily job only re-works days (attendance.service.ts:926-938). Decided in 3238 | Partial [Kd§4, §7] (missing-log penalty; auto clock-out at slot end) | Partial [G11] (auto sign-out) | Yes [Zd§3] (auto check-out per shift) | ? [Dd§9] |
| 33 | Missing punch reminder | Partial | Manual only: HR "remind to fix" (attendance.service.ts:681), check-in nudge (:642); next day's card shows a missed check-out (attendance-ops.service.ts:150). No scheduled reminder. Decided in 3238 | Yes [Kd§15] | ? [G22] | Yes [Zd§2] (missed check-in alert) | Yes [Dd§9 mkt] (nudges) |
| 69 | Early-out and short-hours penalties | **No** | Short hours is a report only (REG:837-839); only late marks can cost pay (time-rules.ts:263) | Yes [Kd§4] (early leaving Aug 2026; hours shortage) | Yes [Gd§2] | Yes [Zd§2] | Partial [Dd§8] (early-out policy exists) |
| 70 | Penalty taken from leave before loss of pay | **No** | Late marks cost days of pay only (REG:834; periods.service.ts:707) | Yes [Kd§4] (LOP or paid leave) | Yes [Gd§1] (leave order, then LOP) | Yes [Zd§2] (chosen leave type, then absent) | Partial [Dd§8 mkt] |
| 71 | Weekly off between absences counted as absent (sandwich) | Partial | Sandwich is per leave type only (time-maths.ts:44-49); an unexplained absence beside a weekly off is not counted | Yes [Kd§4] | Yes [Gd§2] ("convert weekly off to absent") | Yes [Zd§10] (reversed on regularisation) | ? [Dd§8] |
| 72 | Automatic late / early alerts | **No** | Only manual nudges (attendance.service.ts:642, 681) | Partial [Kd§15] (penalty reminder emails) | Yes [Gd§2] (late-in / early-out emails with times) | Yes [Zd§2] (deviation alerts) | Partial [Dd§11 mkt] (email digests) |
| 73 | Absconding started from attendance | Alert only (answer 3335: HR starts it) | API/time/attendance-alerts.service.ts absenceAlerts (absent days in a row alert the manager and HR, link to the start form) | Partial [Kd§4] (tracks no-shows; no automatic workflow) | ? [Gd§2] | ? [Zd§2] | Yes [Dd§10 mkt] |
| **Requests** | | | | | | | |
| 34 | Regularisation | Yes | REG:684 `attendance.regularise_monthly_limit`; attendance.service.ts:334-359 (approval steps) | Yes [Kd§5] | Yes [Gd§9] | Yes [Zd§10] | Yes [Dd§9] |
| 35 | On duty | Yes | on-duty-rules.ts; REG:693-699 | Yes [Kd§6] | Yes [G24] | Yes [Zd§9] | ? [Dd§9] |
| 36 | Work from home request | Yes | REG:686, 705 (`wfh_monthly_limit`, `wfh_same_day`) | Yes [Kd§6] (half day, hourly) | Yes [G25] | Yes [Zd§6] | Yes [Dd§6] |
| 37 | Hourly permission (short leave) | Yes | REG:697-698 `attendance.permission.*` | Yes [Kd§5] (partial day in minutes) | Yes [Gd§9] | Yes [Zd§8] | Partial [D2] |
| 38 | Partial-day request | Partial | Covered by hourly permission (row 37); no separate partial-day type | Yes [Kd§5] | Partial [Gd§9] (session-wise) | Yes [Zd§9] (quarter day) | ? [Dd§9] |
| 74 | Regularisation limits: how far back, hard cap | Partial | The monthly count is a soft cap: past it HR approves too (attendance.service.ts:353-359; REG:684); look-back is any open month (attendance.service.ts:342) | Yes [Kd§5] (count, days back, cut-off, cycle) | Yes [Gd§9] (daily, weekly, monthly caps; past days) | Yes [Zd§10] (within N days; N per period) | ? [Dd§9] |
| 75 | Live request counters (used / left) | Yes | attendance.service.ts:207-212 (regularise, WFH, permission: limit and used) | Yes [Kd§5] (hard block over quota) | ? [Gd§9] | ? [Zd§10] | ? [Dd§9] |
| 76 | Bulk regularise / waive penalties | Yes | Mark present for up to 300 people (attendance-ops.controller.ts:90; ops-dto.ts:61-69); late-mark waivers and undo (attendance-ops.controller.ts:123-138) | Yes [Kd§5] (skips approval, marked R) | Yes [Gd§9] (bulk apply, post transaction) | ? [Zd§10] | No [Dd§9] (review complaint) |
| **Overtime** | | | | | | | |
| 39 | Overtime rules | Yes | overtime.service.ts:17-25 (minimum, rounding, daily cap); time-rules.ts:156-164 | Yes [Kd§12] | Yes [Gd§7] | Yes [Zd§13] | Partial [Dd§7] (thresholds; formula not public) |
| 40 | OT approval and pre-approval | Yes | REG:689-690 `attendance.overtime.pre_approval`; ot-plan-rules.ts | Yes [Kd§12] | Yes [G29] | Yes [Zd§13] (pre-overtime, Mar 2026) | Yes [D2] |
| 41 | Comp-off from extra work | Yes | REG:640-647 `leave.comp_off.*`; overtime.service.ts:20-21 (credited once, in the approval) | Yes [Kd§12] (instant credit) | Yes [Gd§7] | Yes [Zd§13] | Yes [Dd§7] |
| 42 | OT caps (daily, quarterly, per state) | Yes | overtime.service.ts:94-100 (state table); time-rules.ts:160-162; over-cap paid only after HR override (overtime.service.ts:461-476) | Partial [Kd§12] (hours per request only) | Yes [Gd§7] (day, week, month, quarter) | Partial [Zd§13] (thresholds and alerts; Japan preset, no India) | Partial [Dd§13 mkt] |
| 77 | OT pay rate by day type | Yes | OtRuleDto `rateNormal`, `rateWeeklyOff`, `rateHoliday` (dto.ts:914-924) | Yes [Kd§12] (plus holiday-specific and custom events) | Yes [Gd§7] (0x-4x) | No [Zd§13] (rates only in payroll) | ? [Dd§7] |
| 78 | Weekly OT (not only daily) | **No** | OT is worked out per day only (time-rules.ts:156-164). Decided in 3236 | Yes [Kd§12] | Partial [Gd§7] (weekly cap) | Yes [Zd§13] (weekly thresholds) | ? [Dd§7] |
| 79 | OT rounding choices | Partial | Rounds down only, in 1-60 minute units (dto.ts:903; time-rules.ts:159). r.69 rounding decided in 3236 | Yes [Kd§12] (up, down, nearest) | Yes [Gd§7] (up, down, normal) | ? [Zd§13] | ? [Dd§7] |
| 80 | OT consent recorded | **No** | No consent field on OT plans or claims (dto.ts:880-925). Decided in 3236 | ? [Kd§12] | ? [Gd§7] | ? [Zd§13] | ? [Dd§7] |
| **Lock and payroll** | | | | | | | |
| 43 | Attendance lock per period | Yes | periods.service.ts:21-27 (lock with second sign-in; two-step HR then payroll); REG:829 | Partial [Kd§13] (no lock control found; cut-off and cycle only) | Yes [Gd§10] | Yes [Zd§15] | ? [Dd§13] |
| 44 | Payroll feed (loss of pay, OT) | Yes | periods.service.ts:262, 644 (`feedRows`, frozen at lock) | Yes [Kd§13] | Yes [Gd§10] | Yes [Zd§15] | Yes [Dd§13 mkt] |
| 45 | Corrections after lock go to the next payroll | Yes | device-backfill.service.ts:10-15 (locked month = corrections paid next payroll); REG:767 `payroll.late_request_max_days` | Partial [Kd§5] (locked penalties stay locked) | Partial [Gd§10] (payroll asked to reprocess) | Partial [Zd§15] (LOP pushed after cut-off) | Partial [D2] |
| 81 | Attendance cycle other than the calendar month (e.g. 26th-25th) | **No** | Periods are calendar months (time-core.ts:585; periods.service.ts:177) | Yes [Kd§5] (cycle, e.g. reset on the 25th) | Yes [Gd§10] (e.g. 26th-25th; several cycles) | Yes [Zd§15] (pay period) | ? [Dd§13] |
| **Field and hybrid** | | | | | | | |
| 46 | GPS tracking on duty | Yes | field.service.ts:14-18 (consent, on duty only, stops at check-out); REG:750-753. Maps provider still "to decide" (providers/maps.ts:1-2) | Yes [Kd§1] (continuous punches) | Yes [Gd§4b] | Yes [Zd§12] | ? [Dd§2] |
| 47 | Client visit check-ins / beat plan | Yes | field.service.ts:14 (TIM-33 visits and beat plan) | Partial [Kd§1] (location punches only) | Partial [Gd§4b] (visits in GPS report) | Partial [Zd§9] (on-duty type) | ? [Dd§2] |
| 48 | Hybrid office-days policy | Yes | hybrid.service.ts; REG:733-735 `hybrid.office_days`, `anchor_days`, `evidence` | Partial [Kd§6] (WFH caps only) | ? [Gd§4] | Partial [Zd§6] (remote caps, weekdays) | Partial [Dd§6] (home / office roster) |
| **Reports and dashboards** | | | | | | | |
| 49 | Muster roll and standard reports | Yes | WEB/muster, WEB/reports/page.tsx:13 (late, OT, night, short hours) | Yes [Kd§16] | Yes [Gd§12] | Yes [Zd§15] | Partial [Dd§11] |
| 50 | Today's presence dashboard | Yes | team-today.ts; WEB/today, WEB/presence | Yes [Kd§16] | Yes [Gd§12] | Partial [Zd§1] | Yes [Dd§11 mkt] |
| 51 | Custom report builder for attendance | Partial | The report builder has an Attendance source with absent and late days only (API/metrics/report-rules.ts:117-127); attendance pages are fixed reports with CSV / XLSX (UI/ops.tsx:1766) | Yes [Kd§16] | Partial [Gd§12] (Custom Attendance Info) | Partial [Z25] (via Zoho Analytics) | ? [Dd§11] |
| **Notifications and mobile** | | | | | | | |
| 52 | Clock-in / clock-out reminders | Partial | Manager nudge only (attendance.service.ts:642); web push exists (apps/web/lib/yx-push.ts) but no shift-start reminder | Yes [Kd§15] | Partial [G22] | Yes [Zd§3] | ? [Dd§14] |
| 53 | Native mobile app | **No** | `apps/` holds api, web, site, exam-runtime, ocr-worker. Phones use the installable web app (apps/web/app/manifest.ts, apps/web/public/yx-sw.js) | Yes [Kd§14] | Yes [Gd§4] | Yes [Zd§16] | Partial [Dd§14] (app lacks some attendance) |
| **AI and integrations** | | | | | | | |
| 54 | AI assistant for attendance | Yes | Read: API/copilot/copilot-tools.ts:123 `attendance.my_days`; act: API/copilot/copilot-actions.ts:174-202 `attendance.regularise` (the person checks and confirms) | ? [Kd§18] | Yes [G37] (NAVOS) | Yes [Z26] (Zia: check-in, regularisation) | Yes [Dd§9, §14] (connector tools record attendance and submit fixes) |
| 55 | Teams / Slack clock-in | Partial | API/copilot/copilot-channels.ts:3-8 (Teams, Slack, WhatsApp: read answers and a leave draft only; no clock-in) | Yes [K40] (Slack) | ? [G38] | Yes [Z27] (Teams) | ? [Dd§11] (WhatsApp notices only) |
| 56 | Calendar sync | Partial | calendar-feed.service.ts:10-14 (private link: leave, holidays, 1:1s, learning; no shifts) | Partial [K41] (1:1s only) | ? [G39] | Partial [Z28] (leave, holidays) | ? [Dd§11] |
| **Compliance** | | | | | | | |
| 57 | Statutory registers (muster, FORM XIV) | Partial | periods.service.ts:22-23, 811-892 (PDF / XLSX); formats only Karnataka and Tamil Nadu, flagged "verify" (apps/api/prisma/migrations/20261023000000_time_leave_b2/migration.sql:26, 29); no FORM XIV (decided in 3236) | ? [K42] | Yes [Gd§12] (Form 25 TN, Form 28 GJ, Form T KA, CLRA) | Partial [Zd§15] (muster roll, not state forms) | ? [Dd§13] |
| 58 | Women night-shift consent | Yes | night-work.service.ts:10-16 (consent confirmed by one-time code); roster `night` guard (roster-rules.ts:10); register in WEB/reports | ? [Kd§7] | ? [Gd§6] | ? [Zd§14] | ? [Dd§13] |
| 82 | Face data erased when someone leaves | Partial | Erased when consent is withdrawn (devices.service.ts:548-556), not on exit. Decided in 3236 | ? [Kd§1] | ? [Gd§4d] | Partial [Zd§4] (kiosk images auto-deleted after 3 months) | ? [Dd§3] |

## Scores (82 rows)

| Vendor | Yes | Partial | No | ? |
|---|---|---|---|---|
| YukthiX | 47 | 17 | 18 | 0 |
| Keka | 52 | 16 | 2 | 12 |
| greytHR | 51 | 15 | 0 | 16 |
| Zoho People | 51 | 16 | 2 | 13 |
| Darwinbox | 21 | 21 | 1 | 39 |

First version (58 rows, Yes / Partial / No or ?): YukthiX 39 / 10 / 9, Keka 36 / 8 / 14, greytHR 35 / 12 / 11, Zoho 37 / 11 / 10, Darwinbox 9 / 11 / 38. The new rows were picked because the deep notes show competitors have them, so the new count leans against YukthiX; the old rows alone now score YukthiX 40 / 10 / 8.

## Sources

**Deep notes (version 2, all read 14 Dec 2026)** in `docs/yukthix/reference/competitor-notes/`:
- `Kd§N` = `attendance-deep-keka.md`, section N. Each block cites Keka help-centre article ids (open at `https://help.keka.com/hc/en-us/articles/<id>`).
- `Gd§N` = `attendance-deep-greythr.md`, section N (base `https://www.greythr.com/help-admin/`).
- `Zd§N` = `attendance-deep-zoho.md`, section N (base `https://help.zoho.com/portal/en/kb/people/administrator-guide/`).
- `Dd§N` = `attendance-deep-darwinbox.md`, section N (product pages, connector tool lists, API directory, reviews).

**First-version sources still cited** (the deep notes do not cover these cells):
- K40 https://help.keka.com/hc/en-us/articles/39946724410897-Slack-Integration-for-Time-Tracking-and-Leave-Management
- K41 https://help.keka.com/hc/en-us/articles/39946742256017-Google-Calendar-integration-with-1-1-meetings
- K42 https://help.keka.com/hc/en-us/articles/41464340017937-Labour-Codes-2025-HR-Payroll-Compliance-Guide-for-Keka-Users
- G11 https://www.greythr.com/help-ess-mobile/attendance-updates/track-work-time-duration
- G12 https://greythr.freshdesk.com/support/solutions/articles/1060000050646
- G14 https://admin-help.greythr.com/admin/answers/yvhgrli_qfyugdxdkskvzg/
- G22 https://www.greythr.com/help-admin/attendance-management/enhanced-email-notifications-attendance
- G24 https://www.greythr.com/help-admin/attendance-management/attendance-labels-greythr
- G25 https://www.greythr.com/help-ess-mobile/attendance-updates/apply-permission-greythr-app
- G29 https://www.greythr.com/help-admin/attendance-management/approve-overtime-requests
- G37 https://www.greythr.com/help-admin/greythr-navos/navos-ai-assistant-greythr
- G38 https://www.greythr.com/help-admin/attendance-management/attendance-marking-methods (Teams appears only for recruiting)
- G39 https://greythr.freshdesk.com/support/solutions/articles/1060000138935 (calendar sync is for Recruit only)
- Z11 https://help.zoho.com/portal/en/kb/people/administrator-guide/shifts/operations/articles/shift-operations
- Z12 https://help.zoho.com/portal/en/kb/people/administrator-guide/shifts/settings/articles/shift-swap-zoho-people
- Z25 https://help.zoho.com/portal/en/kb/people/administrator-guide/reports/articles/analytics-in-zohopeople
- Z26 https://help.zoho.com/portal/en/kb/people/administrator-guide/zia-zoho-people/articles/zia-prompts
- Z27 https://help.zoho.com/portal/en/kb/people/administrator-guide/marketplace/third-party-integrations/articles/zoho-people-for-microsoft-teams
- Z28 https://www.zoho.com/people/help/adminguide/integrations.html
- D2 https://api-docs.darwinbox.com/view/SWDzg2Pp (official API reference; API access is on request)

## What changed from the first version

**Rows:** 58 became 82. The 24 new rows (59-82) cover device ID mapping, device health, present-by-default, timesheet-based attendance, break punches, the punch window, shift allowance, three shifts a day, shift / weekly-off change requests, roster import, early-out and short-hours penalties, leave-before-LOP penalties, the absence sandwich, automatic late alerts, absconding, regularisation limits, request counters, bulk regularisation, OT rate by day type, weekly OT, OT rounding, OT consent, the attendance cycle and face-data erasure on exit.

**YukthiX (code re-check):**
- Row 54 AI assistant: Partial to **Yes**. Ask YukthiX can now raise a regularisation that the person checks and confirms (API/copilot/copilot-actions.ts:174-202).
- Row 51 custom report builder: No to **Partial**. The report builder now has an Attendance source, but only absent and late days (API/metrics/report-rules.ts:117-127).
- Row 33 missing-punch reminder: still Partial, but there is now an HR "remind to fix" action (attendance.service.ts:681) beside the check-in nudge.
- Row 46: the field trail only runs between check-in and check-out (field.service.ts:14-18), so review item A7 is met.
- Row 53: still No, but the evidence now names the installable web app (manifest and service worker).
- Every other YukthiX cell was re-checked and kept its value. Line references were refreshed. The settings registry has no new attendance keys since the first version (no selfie, missing-punch auto-close, attendance cycle or CSV import settings yet).

**Competitors (from the deep notes):**
- **Keka** (full article reads replaced title guesses): selfie Yes to Partial (product page only), liveness Partial to ?, flexi core hours Yes to Partial, weekly-off patterns Yes to Partial, post-lock corrections Yes to Partial. Up: night shift ? to Yes, half day and hourly permission Partial to Yes, CSV import, visits and hybrid ? to Partial. Geofence auto sign-in ? to No.
- **greytHR:** night shift (overstay), device binding (DeviceDetect) and statutory registers (Form 25, 28, T) up to Yes; Wi-Fi ? to Partial. Custom report builder Yes to Partial (only "Custom Attendance Info").
- **Zoho People:** missing-punch reminder and OT pre-approval up to Yes; registers and roster publish ? to Partial. Geofence points Yes to Partial (shape no longer public); named device brands ? to No (vendor clouds not supported).
- **Darwinbox:** 24 cells moved, mostly ? to Yes or Partial from connector tool names and product pages (shift swap, regularisation, WFH roster, grace, AI connector). Biometric link and OT rules Yes to Partial (method and formula not public). Custom report builder Yes to ? (an API is not a report builder).

## Where YukthiX is behind

Rows where YukthiX is No or Partial and at least two competitors are Yes. Rows already decided are marked with the decision number; they need building, not asking.

| Priority | Gap (rows) | Who has it | Status |
|---|---|---|---|
| High | Biometric link with eSSL / ZKTeco / Matrix, device ID mapping, device health (12, 13, 59, 60) | All four (Darwinbox through a bridge) | Decided 3237. Add the ID-mapping table and health alert to the build brief. |
| High | CSV / Excel punch import (15) | Zoho, Darwinbox (Keka, greytHR partly) | Decided 3237 |
| High | Missing-punch auto-handling and reminder (32, 33) | Keka, greytHR, Zoho, Darwinbox | Decided 3238 |
| High | Selfie on phone punch (3) | greytHR, Zoho | Decided 3240 |
| High | Employee asks to change a shift or weekly off (67) | All four | **New question 3** |
| High | Penalty from leave before pay, early-out and short-hours penalties, absence sandwich (31, 69, 70, 71) | Keka, greytHR, Zoho (Darwinbox partly) | **New question 1** (3239 covers only the pay cut) |
| High | Attendance cycle other than the calendar month (81) | Keka, greytHR, Zoho | **New question 2** |
| High | Real face-match provider and liveness (4, 11) | greytHR, Zoho (Keka kiosk) | **New question 7** |
| Medium | Weekly OT, OT rounding, OT consent (78, 79, 80) | Keka, Zoho (greytHR partly) | Decided 3236 |
| Medium | Shift-start reminders and automatic late alerts (52, 72) | Keka, Zoho, greytHR | **New question 4** |
| Medium | Shift allowance from attendance (65) | Keka, Zoho (greytHR partly) | **New question 5** |
| Medium | Roster import from Excel (68) | Keka, greytHR | **New question 6** |
| Medium | Regularisation hard limits: days back and hard cap (74) | Keka, greytHR, Zoho | **New question 8** |
| Medium | Punch window after the shift ends (64) | Keka, greytHR, Zoho | Small; can ride with 3238 auto-close |
| Medium | Auto shift detection from the first punch (20) | Keka, greytHR, Zoho | Listed as a later idea in the review (section C) |
| Medium | Native mobile app, geofence auto sign-in (53, 6) | Keka, greytHR, Zoho | **New question 9** |
| Medium | Statutory registers: FORM XIV and more states (57) | greytHR | FORM XIV decided 3236; more states follow the state table |
| Low | Custom attendance reports beyond absent and late days (51) | Keka | Add more measures to the report builder's Attendance source |
| Low | Separate partial-day request, three shifts a day (38, 66) | Keka, Zoho | Hourly permission and split shifts cover most cases |
| Low | Clock-in from Slack or Teams, shifts in the calendar feed (55, 56) | Keka (Slack), Zoho (Teams) | Chat is read-only by decision 3098 |

## Where YukthiX is ahead

None of these are documented by the competitors in the deep notes:

- **Roster law guard that blocks (27).** Rest between shifts, daily and weekly hours, spread-over, weekly off, licence and night checks stop a publish, swap, open-shift award or auto-roster placement (roster-rules.ts:10, 36). Zoho documents a max-hours limit only; Darwinbox claims "rest periods" on its product page only.
- **Women night-shift consent (58).** HR records it, the worker confirms by one-time code, only the worker can withdraw it, and the roster blocks night shifts without it (night-work.service.ts).
- **Open shifts with bids, and demand-based auto-roster (25, 26).** None of the four documents open shifts; Darwinbox's demand scheduling is a product-page claim.
- **Peer shift swap checked against the law (24).** Keka and greytHR only offer a change request. Darwinbox has a swap tool, rules unknown.
- **State OT caps with an HR override (42).** Daily and quarterly limits come from a per-state table; over-cap minutes are paid only after an HR override with a reason. greytHR has caps but no state table.
- **Month close (43, 45).** Two-step lock (HR sends, payroll approves, never the same person) with a second sign-in, and late device punches previewed and applied once as next-payroll corrections. Keka has no documented lock.
- **Absconding started from attendance (73).** Unauthorised absence starts the notice timeline automatically. Keka says its rule does not; Darwinbox claims a workflow on its product page.
- **Network and device controls (8, 9).** Wi-Fi name check, phone binding and web-computer approval, each audited. Only greytHR has phone binding.
- **Hybrid office days with evidence (48).** Office and anchor days, met only by a geofence, office-network or kiosk punch.
- **Privacy-first field tracking (46, 47).** Consent with notice version, tracking only between check-in and check-out, trail erased on withdrawal, integrity flags never penalised, plus visits and beat plans.
- **Bulk fixes with audit (76).** Mark present for up to 300 people and waive late marks with a reason and undo. Darwinbox reviewers complain there is no bulk regularisation.
- **Break punches (63), present-by-default and timesheet modes (61, 62)** as dated company settings. Keka has no break punch.
- **Extras no competitor documents:** strike, lockout and lay-off day statuses (industrial-action.service.ts), standby and call-out minimum pay (standby.service.ts), presence-based work from home with consent (presence.service.ts), and the fire roll-call (REG:845).

The legal fixes in `functional-review-02-attendance.md` section A are decided (3236, 3239) and still apply. Nothing in this matrix changes them.

## New questions for the founder

Only gaps not already covered by decisions 3236-3240. Each policy choice gets a default plus an HR setting per company (and per legal entity or location where it says so).

**1. Should late marks, early exits and short days be able to cost leave instead of pay?** (rows 31, 69, 70, 71)
Today only late marks can cost pay (off by default, 3239). Keka, greytHR and Zoho let HR take the penalty from a leave type first, then unpaid, and also penalise early exits and short days.
- (a) Keep it as today: late marks only, pay only.
- (b) Add "take from leave first (HR picks the leave types in order), then unpaid" for late marks.
- (c) Option (b), plus early-out and short-hours penalties on the same rules (N free a month, then a quarter, half or full day), plus the absence sandwich (a weekly off between two unexplained absences counts as absent).
- **Recommended: (c).** Every rule off by default; HR switches each on per company, legal entity or location. Any part that ends in unpaid days keeps the 3239 fine warning and the 3% cap.

**2. Should a company be able to run its attendance month as, say, the 26th to the 25th?** (row 81)
Today every attendance month is the calendar month.
- (a) Calendar month only.
- (b) HR picks the day the cycle starts, per legal entity. Default: the 1st (calendar month). Lock, payroll feed and limits follow the cycle.
- (c) A different cycle per pay group.
- **Recommended: (b).** It matches how many Indian payrolls close early; (c) adds work few buyers need.

**3. Should employees be able to ask for a different shift or weekly off, not only swap with a colleague?** (row 67)
All four competitors have this; we only have the peer swap.
- (a) Swap only, as today.
- (b) Add a "change my shift / weekly off" request to the manager, checked by the same roster law guard. HR settings: requests a month (default 2) and notice before the day (default 24 hours, the same as the roster change notice).
- (c) Option (b), plus auto-approve when the manager does not act in N days.
- **Recommended: (b).** Auto-approval on a roster could break staffing without anyone noticing.

**4. Should YukthiX remind people to check in and out, and tell managers about late arrivals automatically?** (rows 52, 72)
3238 covers the next-morning missing-punch reminder only. Web push already exists.
- (a) No automatic messages; managers nudge by hand, as today.
- (b) A push and in-app reminder N minutes after the shift starts with no check-in, and at shift end with no check-out. HR setting, default on at 15 minutes.
- (c) Option (b), plus a daily late-arrivals digest to the manager. HR setting, default off.
- **Recommended: (c).** The reminder prevents missing punches; the digest stays off so managers are not flooded.

**5. Should attendance work out the shift (night) allowance for payroll?** (row 65)
Keka and Zoho do; today payroll would need it typed in.
- (a) No; payroll handles it as a manual input.
- (b) HR sets an amount per shift per day; attendance counts the days worked on that shift and sends them in the payroll feed.
- (c) Option (b), with a choice to pay it in proportion to hours worked (Zoho's way).
- **Recommended: (c).** Default: no allowance on any shift until HR sets one.

**6. Should managers be able to fill a roster in Excel and upload it?** (row 68)
Keka and greytHR allow it; we have in-app bulk change and copy week.
- (a) No; the in-app grid only.
- (b) Download the week or month as XLSX, fill it, upload it. Every row goes through the roster law guard and a preview before anything saves.
- **Recommended: (b).** Large shop-floor rosters are still planned in Excel.

**7. Which face check should go live: plain match, or match with liveness?** (rows 4, 11)
The kiosk face option has only a laptop fake today; 3240 adds selfies on phones. greytHR and Zoho check that the face is live (blink or head turn).
- (a) Plain match, no liveness.
- (b) Match with liveness wherever face is used (kiosk and selfie). Company setting, default on when face is switched on.
- **Recommended: (b),** and pick a provider that supports it. Without liveness a printed photo can pass.

**8. Should regularisation have a hard limit, and a limit on how far back?** (row 74)
Today the monthly number is soft (past it, HR approves too), and any day of an open month can be fixed.
- (a) Keep as today.
- (b) Add two HR settings: how many days back a fix may be asked (default: any open month, as today), and what happens at the monthly number: HR also approves (default, as today) or the request is refused.
- **Recommended: (b).** Today's behaviour stays the default, so nothing changes for current companies.

**9. Do we build a store phone app?** (rows 53, 6)
Keka, greytHR and Zoho have one. Today phones use the installable web app. Background geofence sign-in and reliable offline punching need a store app.
- (a) Stay with the installable web app.
- (b) A small store app for attendance only (punch, selfie, offline queue, background geofence); everything else stays in the web app.
- (c) A full store app.
- **Recommended: (b),** after the biometric link (3237). It closes the field-staff gap without rebuilding the whole product.
