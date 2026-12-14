# Attendance feature matrix: YukthiX vs Keka, greytHR, Zoho People, Darwinbox (14 Dec 2026)

Inputs: `functional-review-02-attendance.md` (this folder) and `../reference/competitor-notes/attendance-research-2026-12.md`.

**How this was built**
- **YukthiX column:** each row checked in the code (repo `C:\D-drive\exam-app-org`, read-only). Paths are relative to the repo root. `API` = `apps/api/src`, `REG` = `apps/api/src/org-structure/settings-registry.ts`, `UI` = `packages/yx-ui/src/screens/time`, `WEB` = `apps/web/app/yx/(app)/time`.
- **Competitor columns:** taken only from official help centres and docs. No marketing pages, sign-ups, logins or forms. Each cell carries a source tag; the URLs are listed under the table.
- **Values:** Yes / Partial / No / ?. "?" means the public help centre does not say either way. It is not a "No".

**Source limits (read before quoting)**
- **Keka:** help.keka.com sent 403 to automated reads, and `/admin/` pages need a sign-in. Keka cells rest on help.keka.com article titles and search summaries, not full reads.
- **greytHR:** help-admin, help-ess and the greythr.freshdesk.com knowledge base were readable. A few cells (35, 36, 40, 47, 51, 54) rest on short summaries.
- **Zoho People:** help.zoho.com was readable. Cells 7, 26, 37, 51 and 56 rest on titles or snippets.
- **Darwinbox:** help.darwinbox.com, docs. and support. all need a login. The only public official source is the API reference (api-docs.darwinbox.com), so most cells are "?". Darwinbox "Yes" means an API endpoint or field exists, not a documented feature guide.

## Matrix

| # | Feature | YukthiX | YukthiX evidence | Keka | greytHR | Zoho People | Darwinbox |
|---|---|---|---|---|---|---|---|
| **Capture** | | | | | | | |
| 1 | Web clock-in | Yes | API/time/attendance.service.ts:263 (`record`, source `web`) | Yes [K1] | Yes [G1] | Yes [Z1] | ? [D1] |
| 2 | Clock-in from a phone | Yes (phone browser) | API/time/devices.controller.ts:186 (`me/punch`), source `mobile` in attendance.service.ts:263 | Yes [K2] | Yes [G2] | Yes [Z1] | Partial [D2] (request source "Mobile") |
| 3 | Selfie on punch | **No** | No selfie on web or phone punches in API/time/attendance.service.ts; photos are only for kiosk face consent (API/time/devices.service.ts:532) | Yes [K3] | Yes [G3] | Yes [Z1] | ? [D1] |
| 4 | Face liveness check | **No** | API/time/providers/face-match.ts: adapter has enrol / match / remove only, no liveness | Partial [K3] (full liveness "upcoming") | Yes [G4] (blink on Visage) | Yes [Z1] (Android) | ? [D1] |
| 5 | Geofence, several points per site | Yes | API/time/time-maths.ts:325-340 (`geoPointsOf`, TIM-31 multi-point), :356 `checkInVerdict` | Yes [K4] | Yes [G5] | Yes [Z2] (circle, polygon) | Partial [D2] |
| 6 | Geofence auto sign-in (app in background) | **No** | No such code in API/time | ? [K4] | Yes [G6] | Partial [Z3] (auto check-out only) | ? [D1] |
| 7 | IP restriction | Yes | API/time/attendance.service.ts:44 (`networkOf`, location `ipRanges`) | Yes [K5] | Yes [G7] | Yes [Z4] | Partial [D2] |
| 8 | Wi-Fi name (SSID) check | Yes | API/time/time-maths.ts:359-360 (`wifiNames` match) | ? [K6] | ? [G7] | ? [Z1] | ? [D1] |
| 9 | Device binding (phone / computer) | Yes | REG:737 `attendance.phone_binding`, REG:739 `attendance.web_device_approval`; API/time/devices.controller.ts:149 `me/bind` | ? [K6] | Partial [G8] (DeviceDetect) | ? [Z1] | ? [D1] |
| 10 | Kiosk on a shared tablet | Yes | API/time/kiosk.controller.ts; REG `kiosk.methods` pin / qr / face | Yes [K7] | Yes [G9] | Yes [Z5] | ? [D1] |
| 11 | Face recognition match | Partial | API/time/providers/face-match.ts: provider "to decide", only a dev fake; consent kept (devices.service.ts:533) | Yes [K3] | Yes [G4] | Yes [Z5] | ? [D1] |
| 12 | Biometric device link (push / SDK / SQL / API) | Partial | Generic JSON batch only: API/payroll/payroll.controller.ts:155 `POST device-batches`, API/time/device-backfill.service.ts | Yes [K8] (SQL, SDK, push, API) | Yes [G10] (SQL / MySQL / Access, API, SFTP) | Yes [Z6] (API, SQL plugin, FTP) | Yes [D2] (punch API with machine id) |
| 13 | Named device brands (eSSL, ZKTeco, Matrix) | **No** | No ADMS / iclock / vendor adapter anywhere in API/time | ? [K9] | ? [G10] | ? [Z6] | ? [D1] |
| 14 | Offline punch, synced later | Yes | API/time/devices.controller.ts:193 `me/sync`, API/time/kiosk.controller.ts:86 `sync`; age limit message UI/attendance.tsx:259 | Yes [K10] (Android, kiosk) | ? [G11] | ? [Z5] | ? [D1] |
| 15 | CSV / Excel punch import | **No** | Punch intake is the JSON batch only (row 12); CSV appears only as export (UI/ops.tsx:1663) | ? [K11] (API only) | Partial [G12] (Excel muster) | Yes [Z7] | Yes [D2] |
| **Shifts** | | | | | | | |
| 16 | Several shift types | Yes | REG:712-716 (fixed, flexi, split) | Yes [K12] | Yes [G13] | Yes [Z8] | Partial [D2] |
| 17 | Night shift across midnight | Yes | API/time/roster-rules.ts:133 (a shift ending before it starts runs into the next day) | ? [K12] | Partial [G14] | Yes [Z8] | Yes [D2] |
| 18 | Flexi shift with core hours | Yes | REG:712, 714-715 `attendance.flexi.*` | Yes [K13] | Partial [G14] | Yes [Z8] (5 core periods) | ? [D1] |
| 19 | Split shift | Yes | REG:713, 716 `attendance.split.min_gap_minutes` | Yes [K14] | Yes [G15] | ? [Z8] | ? [D1] |
| 20 | Auto shift detection from punch time | **No** | No detection code in API/time | Yes [K15] | Yes [G11] | Yes [Z9] | ? [D1] |
| 21 | Shift rotation | Yes | API/time/dto.ts:698-710 (`PatternDto`, kind `cycle`) | Yes [K16] | Yes [G16] | Yes [Z10] | ? [D1] |
| 22 | Weekly-off patterns | Yes | API/time/dto.ts:708 (null cycle day = weekly off); REG `roster.min_weekly_offs` | Yes [K17] | Yes [G17] | Yes [Z8] | Yes [D2] |
| **Roster** | | | | | | | |
| 23 | Draft and publish a roster | Yes | API/time/roster.service.ts:311-376 (draft vs published); REG `roster.change_notice_hours` | Yes [K16] | Partial [G18] (upload / override) | ? [Z11] | Partial [D2] (import) |
| 24 | Shift swap between staff | Yes | API/time/roster.service.ts:25, 42 (`time.shift_swap` with approval), checked by roster-guard.ts | Partial [K18] (change request only) | Partial [G19] (change request only) | Yes [Z12] (support must enable) | ? [D1] |
| 25 | Open shifts (staff claim or bid) | Yes | API/time/open-shifts.service.ts; REG `roster.open_shift_rule` | ? [K16] | ? [G20] | ? [Z11] (only in separate Zoho Shifts) | ? [D1] |
| 26 | Auto-roster from demand | Yes | API/time/auto-roster.service.ts (people needed per shift and weekday) | ? [K16] | ? [G16] | Partial [Z13] (pattern-based) | ? [D1] |
| 27 | Roster law checks (rest, hours, spread, weekly off) | Yes | API/time/roster-rules.ts:10, 36 (blocking rules); REG `roster.max_*`, `attendance.min_rest_hours` | ? [K16] | ? [G13] | Partial [Z11] (max hours, no rest) | ? [D1] |
| **Daily status rules** | | | | | | | |
| 28 | Grace period | Yes | API/time/dto.ts:533, 593 `graceMinutes` | Yes [K19] | Yes [G13] | Yes [Z14] | ? [D1] |
| 29 | Half day by hours worked | Yes | API/time/time-maths.ts:600 (`half_day` from worked minutes) | Partial [K20] | Yes [G13] | Yes [Z15] | ? [D1] |
| 30 | Late-in and early-out tracking | Yes | API/time/attendance-ops.service.ts:326 (late marks, early exits); WEB/reports/page.tsx | Yes [K21] | Yes [G21] | Yes [Z14] | Yes [D2] |
| 31 | Penalties (leave or loss of pay) | Partial | REG:833-834: late marks over a free count cost days of pay (default 0). No leave-deduction option, no cumulative minutes, no early-out penalty | Yes [K22] | Yes [G21] | Yes [Z14] | ? [D1] |
| 32 | Missing punch auto-handling | **No** | Day stays `missing_in` / `missing_out` (API/time/attendance-ops.service.ts:24); REG:854 only blocks payroll or warns | Partial [K23] (penalty) | Partial [G11] (auto sign-out) | Yes [Z8] (auto check-out) | ? [D1] |
| 33 | Missing punch reminder | Partial | Next day's card shows a missed check-out (API/time/attendance-ops.service.ts:150); manual manager nudge (API/time/attendance.service.ts:637); no scheduled reminder | Yes [K24] | ? [G22] | Partial [Z1] | ? [D1] |
| **Requests** | | | | | | | |
| 34 | Regularisation | Yes | REG:684 `attendance.regularise_monthly_limit`; API/time/attendance.service.ts:358 approval steps | Yes [K25] | Yes [G23] | Yes [Z16] | Partial [D2] |
| 35 | On duty | Yes | API/time/on-duty-rules.ts; REG:693-699 | Yes [K26] | Yes [G24] | Yes [Z17] | ? [D1] |
| 36 | Work from home request | Yes | REG:686, 705 (`wfh_monthly_limit`, `wfh_same_day`) | Yes [K26] | Yes [G25] | Yes [Z18] | ? [D1] |
| 37 | Hourly permission (short leave) | Yes | REG:697-698 `attendance.permission.*` | Partial [K27] | Yes [G26] | Yes [Z19] | Partial [D2] |
| 38 | Partial-day request | Partial | Covered by hourly permission (row 37); no separate partial-day type | Yes [K27] | Partial [G27] | Yes [Z17] | ? [D1] |
| **Overtime** | | | | | | | |
| 39 | Overtime rules | Yes | API/time/overtime.service.ts:18-20, 69 (minimum, rounding, daily cap) | Yes [K28] | Yes [G28] | Yes [Z20] | Yes [D2] |
| 40 | OT approval and pre-approval | Yes | REG:689-690 `attendance.overtime.pre_approval`; API/time/ot-plan-rules.ts | Yes [K29] | Yes [G29] | Partial [Z21] (after the fact) | Yes [D2] |
| 41 | Comp-off from extra work | Yes | REG `leave.comp_off.*` (claim, expiry, auto from roster) | Yes [K30] | Yes [G28] | Yes [Z22] | Yes [D2] |
| 42 | OT caps (daily, quarterly, per state) | Yes | API/time/overtime.service.ts:94-100 (state table: daily max, quarterly OT); over-cap paid only after HR override | Partial [K28] | Yes [G28] | Partial [Z20] (alert only) | ? [D1] |
| **Lock and payroll** | | | | | | | |
| 43 | Attendance lock per period | Yes | API/time/periods.service.ts:21-27 (lock with second sign-in; two-step HR then payroll); REG:829 | Partial [K31] (cut-off date) | Yes [G7] | Yes [Z23] | ? [D1] |
| 44 | Payroll feed (loss of pay, OT) | Yes | API/time/periods.service.ts:22, 262 (`feedRows`, frozen at lock) | Yes [K32] | Yes [G30] | Yes [Z23] | Partial [D2] |
| 45 | Corrections after lock go to the next payroll | Yes | API/time/device-backfill.service.ts header (locked month = corrections paid next payroll); REG `payroll.late_request_max_days` | Yes [K31] | Partial [G30] | ? [Z23] | Partial [D2] |
| **Field and hybrid** | | | | | | | |
| 46 | GPS tracking on duty | Yes | API/time/field.service.ts (consent, on duty only); REG `field.*`. Maps provider still "to decide" (API/time/providers/maps.ts) | Yes [K33] | Yes [G31] | Yes [Z3] | ? [D1] |
| 47 | Client visit check-ins / beat plan | Yes | API/time/field.service.ts header (TIM-33 visits and beat plan) | ? [K34] | Partial [G32] | Partial [Z17] (on-duty type) | ? [D1] |
| 48 | Hybrid office-days policy | Yes | API/time/hybrid.service.ts; REG `hybrid.office_days`, `anchor_days`, `evidence` | ? [K35] | ? [G5] | Partial [Z18] (remote-day caps) | ? [D1] |
| **Reports and dashboards** | | | | | | | |
| 49 | Muster roll and standard reports | Yes | WEB/muster, WEB/reports/page.tsx (late, early exits, OT, short hours) | Yes [K36] | Yes [G33] | Yes [Z24] | Partial [D2] |
| 50 | Today's presence dashboard | Yes | API/time/team-today.ts; WEB/today, WEB/presence | Yes [K37] | Yes [G34] | Partial [Z24] | ? [D1] |
| 51 | Custom report builder for attendance | **No** | Fixed reports with CSV / XLSX export only (UI/ops.tsx:1703, 1766) | Yes [K38] | Yes [G35] | Partial [Z25] (via Zoho Analytics) | Yes [D2] |
| **Notifications and mobile** | | | | | | | |
| 52 | Clock-in / clock-out reminders | Partial | Manager nudge only (API/time/attendance.service.ts:637); web push exists (apps/web/lib/yx-push.ts) but no shift-start reminder | Yes [K24] | Partial [G22] | Yes [Z1] | ? [D1] |
| 53 | Native mobile app | **No** | `apps/` holds api, web, site, exam-runtime, ocr-worker; no mobile app. Phone use is the responsive web | Yes [K39] | Yes [G36] | Yes [Z3] | Partial [D2] |
| **AI and integrations** | | | | | | | |
| 54 | AI assistant for attendance | Partial | API/copilot/copilot-tools.ts:123 `attendance.my_days` (read-only; cannot fix a punch) | ? [K43] | Yes [G37] (NAVOS) | Yes [Z26] (Zia: check-in, regularisation) | ? [D1] |
| 55 | Teams / Slack clock-in | Partial | API/copilot/copilot-channels.ts:10 (Teams, Slack: read answers only, no clock-in); Teams presence "later" (API/time/presence.service.ts) | Yes [K40] (Slack) | ? [G38] | Yes [Z27] (Teams) | ? [D1] |
| 56 | Calendar sync | Partial | API/time/calendar-feed.service.ts (private link: leave, holidays, 1:1s, training; no shifts) | Partial [K41] (1:1s only) | ? [G39] | Partial [Z28] (leave, holidays) | ? [D1] |
| **Compliance** | | | | | | | |
| 57 | Statutory registers (muster, FORM XIV) | Partial | API/time/periods.service.ts (registers PDF / XLSX); formats only KA and TN, flagged "verify" (apps/api/prisma/migrations/20261023000000_time_leave_b2/migration.sql:15-30); no FORM XIV | ? [K42] | Partial [G40] (Gujarat forms) | ? [Z24] | ? [D1] |
| 58 | Women night-shift consent | Yes | API/time/night-work.service.ts (consent confirmed by one-time code); roster `night` guard (API/time/roster-rules.ts:10); register in WEB/reports | ? [K42] | ? [G21] | ? [Z8] | ? [D1] |

**Tally (Yes / Partial / No or ?):** YukthiX 39 / 10 / 9. Keka 36 / 8 / 14. greytHR 35 / 12 / 11. Zoho 37 / 11 / 10. Darwinbox 9 / 11 / 38 (help centre needs a login).

## Sources

**Keka** (help.keka.com)
- K1 https://help.keka.com/admin/admin-help/how-to-enable-web-clock-in
- K2 https://help.keka.com/hc/en-us/articles/39946615276177-How-can-we-enable-disable-remote-clock-in
- K3 https://help.keka.com/hc/en-us/articles/45953553521553-Facial-Recognition-Based-Clock-In-System
- K4 https://help.keka.com/admin/admin-help/how-to-create-geo-locations-and-assign-them-to-employees
- K5 https://help.keka.com/hc/en-us/articles/39946498852881-How-do-I-remove-the-restriction-of-the-IP-address-for-Web-Clock-in-in-the-Time-Tracking-Policy
- K6 https://help.keka.com/hc/en-us/articles/40274759959953-Keka-mobile-app-troubleshooting
- K7 https://help.keka.com/hc/en-us/articles/39946777733521-CORE-HR-Keka-Kiosk-A-dedicated-attendance-app-for-blue-collar-teams
- K8 https://help.keka.com/hc/en-us/articles/39946668716817-A-Simple-Guide-to-Supported-Integration-Methods
- K9 https://help.keka.com/hc/en-us/articles/39946694933009-Getting-started-with-biometric-device-integration
- K10 https://help.keka.com/hc/en-us/articles/39946785089041-MOBILE-APP-New-feature-release-Offline-attendance-for-Android-users
- K11 https://help.keka.com/hc/en-us/articles/39946756738577-API-Guide-for-Attendance-Log-Ingestion
- K12 https://help.keka.com/hc/en-us/articles/39946616397329-Creating-and-Managing-Shifts
- K13 https://help.keka.com/admin/admin-help/how-to-configure-flexible-shift
- K14 https://help.keka.com/hc/en-us/articles/49548664317457-Multiple-Shifts-in-Keka
- K15 https://help.keka.com/hc/en-us/articles/39946624203409-Creating-auto-shift-assignment
- K16 https://help.keka.com/hc/en-us/articles/39946666949521-Creating-and-managing-Shift-Boards-and-Shift-Rotations-using-the-Scheduler
- K17 https://help.keka.com/hc/en-us/articles/39946725502609-Creating-and-Managing-Weekly-Offs
- K18 https://help.keka.com/hc/en-us/articles/39946813188497-How-employees-can-request-for-shift-and-week-off
- K19 https://help.keka.com/admin/admin-help/how-to-add-grace-period-for-late-arrival
- K20 https://help.keka.com/admin/admin-help/how-to-configure-settings-to-mark-employees-as-absent-if-they-have-not-completed-the-minimum-number-of-working-hours
- K21 https://help.keka.com/hc/en-us/articles/49983880761233-Help-Article-Configure-Early-Leaving-Penalisation
- K22 https://help.keka.com/hc/en-us/articles/39946747232529-Setting-up-a-Penalization-Policy
- K23 https://help.keka.com/admin/admin-help/how-to-configure-penalty-for-missing-swipe
- K24 https://help.keka.com/hc/en-us/articles/39946811861009-Proactive-Attendance-Leave-Reminders
- K25 https://help.keka.com/hc/en-us/articles/39946614770321-How-can-an-employee-Regularize-his-attendance
- K26 https://help.keka.com/hc/en-us/articles/39946870714385-How-to-apply-WFH-OD-Partial-day-Regularization
- K27 https://help.keka.com/admin/admin-help/how-to-setup-partial-day-policy
- K28 https://help.keka.com/hc/en-us/articles/39946620393361-Creating-Overtime-Policies-on-Keka
- K29 https://help.keka.com/hc/en-us/articles/49984319712529-Help-Article-Configure-Weekly-Overtime-Approval-Chain
- K30 https://help.keka.com/hc/en-us/articles/39946758577169-Configuring-a-Comp-off
- K31 https://help.keka.com/hc/en-us/articles/39946655720209-How-to-set-up-attendance-cut-off-date-for-payroll-processing
- K32 https://help.keka.com/hc/en-us/articles/39946662129169-How-does-the-Penalisation-policy-impact-LOP-days
- K33 https://help.keka.com/hc/en-us/articles/39946587365521-How-to-setup-policy-for-continuous-Punch-In-Mobile-Application
- K34 https://help.keka.com/admin/admin-help/how-to-check-the-location-punches-of-employees
- K35 https://help.keka.com/admin/admin-help/how-to-edit-work-from-home-wfh-policy
- K36 https://help.keka.com/hc/en-us/articles/39946612402193-Using-Attendance-Reports
- K37 https://help.keka.com/hc/en-us/articles/39946619415313-Where-can-we-check-all-employees-who-have-punched-in-on-a-particular-day-daily-status-of-attendance
- K38 https://help.keka.com/hc/en-us/articles/49941067506833-Creating-Custom-Reports-Using-Custom-Report-Builder
- K39 https://help.keka.com/hc/en-us/articles/39946863995153-Manage-Your-Leave-Attendance-with-the-Keka-Mobile-app
- K40 https://help.keka.com/hc/en-us/articles/39946724410897-Slack-Integration-for-Time-Tracking-and-Leave-Management
- K41 https://help.keka.com/hc/en-us/articles/39946742256017-Google-Calendar-integration-with-1-1-meetings
- K42 https://help.keka.com/hc/en-us/articles/41464340017937-Labour-Codes-2025-HR-Payroll-Compliance-Guide-for-Keka-Users
- K43 https://help.keka.com (no attendance AI article found)

**greytHR** (greythr.com/help-*, greythr.freshdesk.com, admin-help.greythr.com)
- G1 https://greythr.freshdesk.com/support/solutions/articles/1060000081462
- G2 https://www.greythr.com/help-ess-mobile/attendance-updates/mark-attendance-greythr-app
- G3 https://www.greythr.com/help-ess-mobile/attendance-updates/mark-attendance-selfie-greythr
- G4 https://www.greythr.com/help-admin/attendance-management/employee-attendance-marking-methods/
- G5 https://www.greythr.com/help-admin/attendance-settings/geofence-office-locator-setup
- G6 https://www.greythr.com/help-ess-mobile/attendance-updates/geofence-auto-signin
- G7 https://www.greythr.com/help-admin/attendance-settings/configure-attendance-settings/
- G8 https://www.greythr.com/help-admin/attendance-settings/enable-devicedetect-feature
- G9 https://www.greythr.com/help-admin/attendance-settings/configure-greythr-visage-kiosk
- G10 https://greythr.freshdesk.com/support/solutions/articles/1060000049837
- G11 https://www.greythr.com/help-ess-mobile/attendance-updates/track-work-time-duration
- G12 https://greythr.freshdesk.com/support/solutions/articles/1060000050646
- G13 https://www.greythr.com/help-admin/shift-management/create-manage-employee-shifts/
- G14 https://admin-help.greythr.com/admin/answers/yvhgrli_qfyugdxdkskvzg/
- G15 https://www.greythr.com/help-admin/shift-management/enable-split-shift-greythr/
- G16 https://www.greythr.com/help-admin/shift-management/create-shift-rotation-policy/
- G17 https://greythr.freshdesk.com/support/solutions/articles/1060000049550
- G18 https://www.greythr.com/help-admin/shift-management/shift-roster-upload-managers/
- G19 https://www.greythr.com/help-ess-web/attendance-activities/shift-change-request-greythr
- G20 https://www.greythr.com/help-ess-web/attendance-activities/
- G21 https://www.greythr.com/help-admin/attendance-settings/create-attendance-policy-rules/
- G22 https://www.greythr.com/help-admin/attendance-management/enhanced-email-notifications-attendance
- G23 https://www.greythr.com/help-ess-web/attendance-activities/apply-attendance-regularization
- G24 https://www.greythr.com/help-admin/attendance-management/attendance-labels-greythr
- G25 https://www.greythr.com/help-ess-mobile/attendance-updates/apply-permission-greythr-app
- G26 https://www.greythr.com/help-admin/attendance-management/apply-short-leave-permission
- G27 https://www.greythr.com/help-ess-web/attendance-activities/apply-permission-greythr-ess
- G28 https://www.greythr.com/help-admin/attendance-settings/define-comp-off-overtime-policy
- G29 https://www.greythr.com/help-admin/attendance-management/approve-overtime-requests
- G30 https://greythr.freshdesk.com/support/solutions/articles/1060000152745
- G31 https://www.greythr.com/help-admin/attendance-settings/gps-live-tracking
- G32 https://www.greythr.com/help-ess-mobile/attendance-updates/gps-live-tracking-managers
- G33 https://www.greythr.com/help-ess-web/attendance-activities/view-attendance-muster-team
- G34 https://www.greythr.com/help-admin/attendance-management/view-employee-sign-in-status
- G35 https://www.greythr.com/help-admin/leave-and-attendance-reports/attendance-leave-reports-guide/
- G36 https://www.greythr.com/help-ess-mobile/attendance-updates
- G37 https://www.greythr.com/help-admin/greythr-navos/navos-ai-assistant-greythr
- G38 https://www.greythr.com/help-admin/attendance-management/attendance-marking-methods (Teams appears only for recruiting)
- G39 https://greythr.freshdesk.com/support/solutions/articles/1060000138935 (calendar sync is for Recruit only)
- G40 https://greythr.freshdesk.com/support/solutions/articles/1060000086842

**Zoho People** (base: https://help.zoho.com/portal/en/kb/people/administrator-guide/)
- Z1 attendance-management/settings/articles/check-in-and-check-out-preferences
- Z2 common-settings/articles/geo-restrictions
- Z3 attendance-management/settings/articles/location-tracking-using-zoho-people-mobile-application
- Z4 common-settings/articles/ip-restrictions-zoho-people
- Z5 attendance-management/settings/articles/zoho-people-kiosk-zoho-people
- Z6 attendance-management/biometric-device-integration/articles/biometric-device-integration-overview
- Z7 attendance-management/operations/articles/import-export-check-in-check-out-data
- Z8 shifts/settings/articles/shift-settings
- Z9 shifts/settings/articles/auto-shift-assignment
- Z10 shifts/settings/articles/shift-rotation
- Z11 shifts/operations/articles/shift-operations
- Z12 shifts/settings/articles/shift-swap-zoho-people
- Z13 shifts/settings/articles/shift-patterns-zoho-people
- Z14 attendance-management/settings/articles/specific-policies
- Z15 attendance-management/settings/articles/setting-up-attendance-policy-in-zoho-people
- Z16 attendance-management/settings/articles/attendance-regularization-zp
- Z17 attendance-management/settings/articles/on-duty-zoho-people
- Z18 attendance-management/settings/articles/remote-work-policy-zoho-people
- Z19 attendance-management/settings/articles/hourly-permissions
- Z20 attendance-management/settings/articles/overtime-policy-zoho-people-attendance-service
- Z21 attendance-management/settings/articles/overtime-scheduler
- Z22 leave/settings/articles/compensatory-off-management
- Z23 leave/settings/articles/pay-period
- Z24 reports/articles/attendance-reports
- Z25 reports/articles/analytics-in-zohopeople
- Z26 zia-zoho-people/articles/zia-prompts
- Z27 marketplace/third-party-integrations/articles/zoho-people-for-microsoft-teams
- Z28 https://www.zoho.com/people/help/adminguide/integrations.html

**Darwinbox**
- D1 https://help.darwinbox.com (needs a login; nothing public)
- D2 https://api-docs.darwinbox.com/view/SWDzg2Pp (official API reference; access to the API itself is on request)

## Gaps we must close (competitors have it, we do not)

| Priority | Gap (rows) | Who has it | Why |
|---|---|---|---|
| High | Biometric device link: eSSL / ZKTeco ADMS push, plus a SQL / SDK connector for Matrix (12, 13) | All four | Most Indian factories and SME offices punch on these machines; a JSON batch API is not a link a buyer can set up. |
| High | Missing-punch auto-handling and scheduled reminders (32, 33) | Keka, greytHR, Zoho | Today a missed check-out stays open until someone fixes it, and that blocks the payroll approval by default. |
| High | Selfie on phone punch, with liveness (3, 4) | Keka, greytHR, Zoho | The standard answer to buddy punching on phones; buyers ask for it by name. |
| High | Native mobile app, or an installable app with offline queue and background geofence (53, 6) | Keka, greytHR, Zoho | Field and shop-floor staff expect a store app; background auto sign-in needs one. |
| High | Real face-match provider for the kiosk (11) | Keka, greytHR, Zoho | Only a dev fake today; the kiosk face option cannot go live without it. |
| Medium | Auto shift detection from the first punch (20) | Keka, greytHR, Zoho | Saves rostering for rotating shop-floor shifts; already listed as a later idea in the review. |
| Medium | CSV / Excel punch import (15) | Zoho, Darwinbox (greytHR partial) | Day-one migration and devices with no network. |
| Medium | Richer penalty rules: leave deduction instead of pay, cumulative late minutes, early-out penalty, alert-only mode (31) | Keka, greytHR, Zoho | Buyers expect them. A leave-deduction option is also the safer legal path (review item A4). |
| Medium | Shift-start clock-in / clock-out reminders (52) | Keka, Zoho | Web push is already built; only the trigger is missing. |
| Medium | Ask YukthiX attendance actions, such as "fix my missed punch" (54) | greytHR NAVOS, Zoho Zia | Ours only reads attendance; competitors let the assistant raise a regularisation. |
| Medium | Custom report builder for attendance (51) | Keka, greytHR, Darwinbox | HR teams build their own cuts. Ours are fixed reports with export. |
| Low | Clock-in from Slack or Teams (55) | Keka (Slack), Zoho (Teams) | Useful for office staff; our chat channels answer questions only. |
| Low | Separate partial-day request type (38) | Keka, Zoho | Hourly permission covers most cases. |
| Low | Shifts in the personal calendar feed (56) | Partly anyone | No competitor syncs shifts either; cheap to add to the existing feed. |

## Where YukthiX leads

None of these were found in the competitors' public help centres (Darwinbox's help centre could not be read):

- **Roster law guard that blocks, not reports (27).** Rest between shifts, daily and weekly hours, spread-over, weekly off, licence and night-work checks stop a publish, swap, open-shift award or auto-roster placement (API/time/roster-rules.ts). Zoho documents a max-hours alert only.
- **Women night-shift consent (58).** HR records it and the worker confirms by one-time code; only the worker can withdraw it; the roster blocks night shifts without it; there is a register (API/time/night-work.service.ts).
- **Open shifts with bids and demand-based auto-roster (25, 26).** None of the four documents either inside the HR product.
- **Real peer shift swap with law checks (24).** Keka and greytHR only offer a shift change request.
- **State OT caps with an HR override (42).** Quarterly and daily limits come from a per-state table; over-cap minutes are paid only after an HR override with a reason (API/time/overtime.service.ts:94-100). There is also a dated Factories Act setting for the legal pay rate.
- **Month close (43, 45).** Two-step lock (HR sends, payroll approves, never the same person) with a second sign-in, plus late device punches previewed and applied once, flowing into the next payroll as corrections.
- **Network and device controls (8, 9).** Wi-Fi name check, phone binding and web-computer approval, each audited.
- **Hybrid office days with evidence (48).** Office days and anchor days, met only with a geofence, office-network or kiosk punch.
- **Privacy-first field tracking (46, 47).** Consent with notice version, tracking only on duty, trail erased on withdrawal, integrity flags shown but never penalised, plus visits and beat plans.
- **Extras no competitor documents:** strike, lockout and layoff day statuses (API/time/industrial-action.service.ts), standby and call-out minimum pay (API/time/standby.service.ts), presence-based work-from-home with consent (API/time/presence.service.ts), and the fire roll-call (REG:845).

The legal fixes in `functional-review-02-attendance.md` section A (OT rounding r.69, better-of daily or weekly OT, OT consent, the 3% fine cap, FORM XIV, face-data erasure on exit) still apply. Nothing in this matrix changes them.
