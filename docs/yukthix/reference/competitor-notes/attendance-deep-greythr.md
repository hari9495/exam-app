# greytHR: Attendance, shifts and overtime, a deep dive

Researched 14 Dec 2026 from public sources only. No sign-ups, logins, forms, downloads or app installs were used.

## Method and sources

- **Admin help centre** (`https://www.greythr.com/help-admin/`). I read the full article list from the Gatsby page-data JSON, because the topic pages show only 16 links. Then I read the article bodies as text. Topics: attendance-management, attendance-settings, shift-management, admin-tools, workflows, request-hub, request-hub-use-cases, leave-and-attendance-reports.
- **Monthly release digests** (Apr 2024 to Oct 2026). I pulled every attendance, shift and OT line.
- **greythr.com attendance product pages and blog**, marked [marketing]. Review sites only through search snippets, marked [review].
- Pages read: about 50 help articles, plus the 29 release digests that all three notes share.
- Not available: the leave and attendance plan comparison is only screenshots. Anything behind login (the actual setting screens) was not seen. The Visage kiosk app, Office Locator app and Astra connector were not installed.

Base URL for the paths below: `https://www.greythr.com/help-admin/`.

## Quick map (where things live)

| Need | Nav path |
|---|---|
| Company-wide attendance switches | Settings icon > System Settings > Attendance > Attendance Options |
| Status, penalty and regularisation rules | Settings > System Settings > Attendance > Attendance Policy |
| Bundle of shift, weekend, punch method and policy for a group | Settings > System Settings > Attendance > Attendance Scheme |
| Cycles | Settings > System Settings > Attendance > Attendance Cycle |
| Shifts and rotations | Settings > System Settings > Attendance > Shift / Shift Rotation Policy |
| OT and comp-off policy | Settings > System Settings > Attendance > Overtime Policy |
| Face recognition, GPS tracking and other add-ons | Settings > Account Settings > New Features (most are switched on by support) |
| Office locations and geofences | Settings > System Settings > Attendance > office location / Setup Guide |
| Regularisation, permission, shift change, DeviceDetect approvals | Workflow > Setup > Workflow Levels |
| Daily attendance, swipes, overrides | 9 dots > Workforce Management > Attendance > Attendance Info / Swipes / Manual Override / Exception |
| Process and finalise | Workforce Management > Attendance > Process Attendance / Attendance Period Finalisation |
| Shift roster, overrides | Workforce Management > Shift > ... |
| Assign scheme, working days, lock, auto OT | Workforce Management > Admin Tools |
| Reports | Reports > Reports Gallery (Attendance section) |

---

## 1. Attendance Options (company switches)

- **Path:** Settings > System Settings > Attendance > Attendance Options.
- **Allowed IP addresses** for web sign-in.
- **Daily processor time.** It processes the **previous day**. Changes to this setting take effect after **48 hours**.
- "Identify every In/Out swipe type": treat swipes as typed IN/OUT, or work out direction from the order.
- Attendance year. **Cut-off date** for the cycle.
- Let managers assign shifts or attendance for themselves (on or off).
- **Mandatory reason for regularisation**, plus a list of predefined reasons.
- Regularisation reviewer.
- **Attendance penalty leave order:** which leave types a penalty deducts from, in order (then LOP).
- Fields shown on the attendance info screen.
- **Use the employee number as the access card number** (useful for biometric mapping).
- "Consider Overstay" (section 6).
- URLs: attendance-settings/configure-attendance-settings

## 2. Attendance Policy (status, penalty, regularisation rules)

- **Path:** Settings > System Settings > Attendance > Attendance Policy. Three groups: **Attendance Status Criteria**, **Penalty Rules**, **Regularisation Rules**.
- A policy can be cloned and edited. It can be deleted **only if no scheme uses it**.
- **Penalty rule shape:** after **N grace instances** in the cycle, if there is no swipe within X minutes, **deduct sessions** as LOP or leave (in **0.25-day steps**), set a status, notify, and skip when certain conditions hold ("ignore if").
- **Rule types:** session minimum hours, in-time, out-time, late in or early out (with a consecutive-days option), late in only, early out only.
- **"Convert Weekly Off to Absent"** after N days absent in a row.
- For **split shifts**, regularisation rules don't apply. Use the Regularisation and Permission workflow instead (section 9).
- **Late in and early out emails** carry the actual times (Jun-Jul 2024).
- URLs: attendance-settings/create-attendance-policy-rules, attendance-management/enhanced-email-notifications-attendance

## 3. Attendance Scheme (the bundle per group)

- **Fields:**
  - shifts or rotation (with **auto-detect shift**)
  - weekend policy
  - **swipe capturing method**
  - **selfie verification method**
  - location selection
  - how actual hours are computed (the article names the setting but not every option)
  - attendance policy, plus a separate policy for split shifts
  - employee filter
- **The policy now follows the shift** (newer behaviour): an employee on shift X gets policy X.
- **Auto shift assignment** is possible from the scheme.
- Assign to employees from Admin Tools > Assign Attendance Scheme.
- URLs: attendance-settings/assign-attendance-scheme, admin-tools/assign-attendance-scheme-employees

## 4. Marking methods (how people punch)

- **Methods:** web sign-in; mobile manual; **geofence**; **geofence auto sign-in** (minimum radius **50 m**); **geo tracking / geomark** (captures the address with each swipe); **Visage kiosk** (face); **GPS live tracking**; biometric devices through Astra or the API (section 5).
- **Verification on mobile:** **selfie capture** (the photo is sent to the manager) or **face recognition**. Face recognition must be switched on by support under New Features. **Advanced face detection and anti-spoofing** came in Sep 2025.
- Geo tracking and manual mobile sign-in **can't both be on**.
- **Basement or weak-GPS fix:** add 6 to 8 coordinates within a 200 m radius for the same office.
- **Mobile:** the sign-in button is hidden if the scheme doesn't allow mobile (Jul 2026). Managers can **reject swipes on mobile** (Sep 2025). Optional elapsed-time timer.
- **VPN-based attendance is not supported** (FAQ).
- URLs: attendance-management/attendance-marking-methods, attendance-management/employee-attendance-marking-methods, attendance-settings/enable-elapsed-timer-visibility

### 4a. Geofence and office locator

- The **Office Locator app** captures each office's coordinates and radius. A Setup Guide page lists the steps.
- **Access codes** go to employees by SMS to activate the app. Wi-Fi details can be stored per office.
- An **employee filter per location** controls who can sign in where.
- The auto-geofence library was upgraded in May 2026.
- URLs: attendance-settings/geofence-office-locator-setup, attendance-settings/setup-office-locations-guide, attendance-settings/generate-access-codes-employees

### 4b. GPS live tracking (field staff)

- Switched on by support. Swipe method set to Live Tracking plus Geo Tracking.
- **Reports:** GPS Daily Summary (distance, travel time, visits, time with GPS lost), Event Wise, Check-In/Out Summary.
- URLs: attendance-settings/gps-live-tracking

### 4c. DeviceDetect (anti-proxy)

- **One registered phone per employee.** Changing the phone needs a **device change request** that goes through a workflow. This stops a friend punching in from another phone.
- URLs: attendance-settings/enable-devicedetect-feature, workflows/create-devicedetect-workflow-levels, workflows/activate-devicedetect-workflow-policy, workflows/prevent-proxy-attendance

### 4d. Visage kiosk (shared face terminal)

- **Hardware:** an Android 10+ tablet with **4 GB RAM** and a **5 MP camera**. **Blink liveness** check.
- **Face photos:** uploaded through the Photo Checker (the face must fill **60%** of the image, file **under 5 MB**) or registered at the kiosk.
- Shows IN or OUT straight away (Mar 2026). Kiosk security was improved in Feb 2025.
- URLs: attendance-settings/configure-greythr-visage-kiosk

## 5. Biometric devices and the swipe API

- **Greytip Astra** is a connector installed on a local PC. It reads biometric machines and syncs the swipes.
- The **swipe management** page shows Astra health, resync requests, history, and lets the admin delete swipes.
- **Attendance Swipe API** (Growth and Enterprise plans only):
  - `POST https://<domain>.greythr.com/v2/attendance/asca/swipes`
  - Params: `id`, `swipes`, `sign`.
  - Each swipe line looks like `2017-03-10T13:46:58.260+05:30,658,Main Door,1`: timestamp, card number, door, then 1 for in or 0 for out.
  - `sign` is a SHA1withRSA signature, Base64 encoded. Several keys are allowed.
  - Minimum **10 seconds** between uploads.
- **Door and address filter** on swipe screens (Jul and Oct 2026). "All swipes" gap-hours option (Aug 2024).
- URLs: attendance-management/generate-api-key-attendance-swipe, attendance-management/resynchronize-swipes-attendance-data, attendance-management/review-employee-swipe-details

## 6. Shifts

- **Shift fields:**
  - name, code
  - **2 sessions**, each with in and out times
  - grace in and grace out
  - in and out margin (the window in which swipes count for this shift)
  - **minimum hours for a half day and a full day**
  - optional shift time zone
- **Split shift:** 2 sessions with **at least 2 hours** between them. Regularisation rules don't apply (section 2).
- **Enable or disable a shift** without deleting it (Jan 2026).
- **Rotation policy** up to **4 weeks**.
- **Precedence:** a setting decides whether Shift Override or the Shift Roster wins.
- **Overstay (Jul 2025):** extend the shift up to **12 hours**, with a gap limit, inside a **36-hour** window. Not for split shifts.
- **Manager roster upload:** managers import an Excel roster from ESS (Jul 2025).
- **Shift change workflow** in Request Hub (Nov 2025):
  - limits per day, week and month
  - past and future days allowed
  - restricted shifts
  - maximum days in a row
  - advance notice
  - auto-approve after N days
  - reason
  - It can't be edited once active.
- **Shift allowance** as a Request Hub use case (paid through payroll).
- Manual override shift-wise, employee-wise or date-wise.
- URLs: shift-management/create-manage-employee-shifts, shift-management/create-shift-rotation-policy, shift-management/enable-disable-attendance-shift, shift-management/enable-split-shift-greythr, shift-management/manage-split-shift-attendance, shift-management/manage-overstay-shifts, shift-management/override-employee-shifts, shift-management/shift-roster-upload-managers, attendance-settings/configure-shift-precedence, request-hub/setup-shift-change-workflow, request-hub-use-cases/shift-allowance-payment-workflow

## 7. Overtime and comp-off policy

- **Path:** Settings > System Settings > Attendance > Overtime Policy. Assign policies by category (auto-assign). Name up to 60 characters.
- **Break hours** per day type: regular, rest day, off day, holiday, half day.
- **Maximum OT** per day, week, month and quarter (for the statutory caps).
- **Minimum hours** to earn a half or full **comp-off** or OT.
- **Block time** rounding: up, down, normal or none.
- **Payout** by day type or shift:
  - flat ₹ per hour, or
  - a salary component × a multiplier from **0x to 4x**, with custom values allowed (for example 1.25x).
- **Grant mode:** manual (employee applies) or **auto grant**.
- A policy is **read-only once active**.
- Auto-granted OT and comp-off page (Admin Tools). "Auto OT - Override" right (Jan 2025).
- Managers can apply for OT on behalf of a team member (May 2024). Shift and category filters on OT screens (Jan-Feb 2026). Bulk approve OT (Apr-May 2026).
- **OT finalisation** feeds payroll: an OT register and a separate **OT payslip**.
- The Code on Wages guide says OT must be **2× the wage rate** using the new wage definition. greytHR leaves the formula change to the admin.
- URLs: attendance-settings/define-comp-off-overtime-policy, attendance-management/assign-overtime-policy-employees, attendance-management/approve-overtime-requests, attendance-management/manage-overtime-records, admin-tools/view-auto-granted-ot-comp-off

## 8. Daily processing, exceptions and overrides

- **Process Attendance** by hand. A duplicate run is blocked for **1 hour** (Apr 2026).
- **Attendance Exception** page: add exceptions for an employee and date.
- **Manual Override** of status, shift-wise, employee-wise or date-wise. Bulk view of many employees.
- **Labels:** HOP, WOP and ROP (holiday, weekly off and rest day "present"). Only greytHR's backend can configure these (Apr 2026).
- **Multi-region time zones** (Apr 2024).
- **Change working days** per employee (Admin Tools).
- URLs: attendance-management/process-employee-attendance, attendance-management/add-attendance-exception, attendance-management/override-employee-attendance, attendance-management/view-employees-attendance-bulk, attendance-management/attendance-labels-greythr, admin-tools/change-employee-working-days

## 9. Regularisation and permission (short leave)

- **Path:** Workflow > Setup > Workflow Levels. **1 to 5 levels** by job role. Actions: forward, accept, reject.
- **Hour-wise or session-wise.** Minimum slab. **Daily, weekly and monthly caps** on hours and on count. The caps are not shared across types.
- Allowed past and future dates. Work-hours restriction. Attendance-status restriction. **Auto-approve after N days.** Self-approval allowed or not.
- The **reviewer can change the hours**. An employee can withdraw **only before the first action**.
- Attachments (Apr 2025).
- **Admin:** apply on behalf (goes through review), or **post a transaction** (no review, with "Allow override of rules"). Override permission hours.
- **Bulk admin approve** for regularisation, permission and OT (Apr-May 2026). Bulk apply permissions.
- URLs: workflows/regularization-permission-policy, workflows/regularization-permissions-workflow, attendance-management/apply-short-leave-permission, attendance-management/bulk-apply-attendance-permissions, attendance-management/override-permission-hours-greythr

## 10. Cycles, finalisation and the link to payroll

- **Attendance cycle** (for example 26th to 25th) can differ from the payroll month. **Multiple attendance cycles** (Dec 2024), with overlap handling and **locks by category**.
- **Attendance Period Finalisation:** for each exception, choose **Deduct** (becomes LOP or leave) or **Ignore**.
- The result feeds payroll through the payroll setting **"Attendance LOPs"**. The LOP days screen in payroll then becomes read-only.
- If attendance changes after payroll has run, payroll shows a **banner asking to reprocess**.
- Lock Configuration (Admin Tools) freezes mass overrides and leave for a cycle.
- URLs: attendance-management/customize-attendance-cycles, attendance-management/finalize-attendance-greythr, admin-tools/lock-configuration-details-setup

## 11. Timesheets (Jun 2026)

- Timesheet policy, projects, billable flag, daily summary report.
- URLs: admin-tools/setup-timesheet-policies

## 12. Reports

- **Reports Gallery, Attendance:** Absent, Consolidated, Muster Info, Regularisation, Summary, Consolidated Work Hours, OT Monthly Summary, Shift Summary (with a choice of statuses), Custom Attendance Info (Oct 2025), Attendance Overview dashboard (Nov 2025), GPS reports (section 4b).
- **Statutory muster forms:** for example Form 25 (Tamil Nadu), Form 28 (Gujarat), Form T (Karnataka combined muster-cum-wages) and CLRA muster rolls (see the payroll note).
- Employee views: sign-in status, attendance info, summary, overview.
- URLs: leave-and-attendance-reports/attendance-leave-reports-guide, attendance-management/view-attendance-summary, attendance-management/employee-attendance-overview, attendance-management/view-employee-sign-in-status, attendance-management/employee-attendance-info

## 13. Plans

- Attendance, shifts and OT are in **Growth** (₹5,495 per month for 50 employees, plus ₹85 for each extra employee) [marketing, see people-deep-greythr.md]. The Swipe API is Growth and Enterprise only. Face recognition, GPS live tracking and DeviceDetect are switched on by support and may cost extra (the docs don't give prices).

---

## Strengths

- **Every punch method an Indian SMB asks for:** biometric (Astra or API), web with IP lock, mobile with selfie or face, geofence with auto sign-in, a face kiosk on a cheap tablet, GPS tracking for field staff.
- **Anti-proxy by design:** one phone per person (DeviceDetect), face liveness, anti-spoofing, selfie to the manager.
- **Penalty rules with grace counts** and 0.25-day deductions that use leave first, then LOP.
- **Shift tools:** split shifts, overstay up to 12 h for night work, rotations, manager roster upload, a shift change workflow with limits.
- **OT policy depth:** day-type rates, multipliers up to 4x, statutory caps, rounding, auto grant, separate OT payslip.
- **Clean hand-off to payroll:** finalise exceptions (deduct or ignore), LOP flows in, and payroll is told to reprocess if attendance changes.

## Weaknesses and gaps

From the docs (my reading):
- **Many features need support to switch on** (face recognition, GPS tracking, labels, New Features). Labels can only be set by greytHR's backend.
- **Policies lock once active** (OT policy, shift change workflow). Changes mean making a new one.
- **Split shifts are second class:** no regularisation rules, no overstay.
- **No VPN-based attendance.**
- Changes to the processor time take effect after 48 hours. Duplicate processing is blocked for 1 hour.
- Biometric needs a local PC running Astra, or API work with RSA signing.

From reviews [review]:
- **Biometric sync glitches** and missing swipes are a common complaint. Mobile app gaps. Slow pages at month end.
- Attendance and leave are praised as easy for employees once set up.

## Things greytHR does that a small/mid Indian company would care about

1. **Works with the biometric machine they already have** (through Astra), and **face kiosk on a cheap Android tablet** for a new site.
2. **Selfie or face plus geofence on mobile** for field and sales staff, with **GPS distance reports** for travel claims.
3. **One phone per employee** to stop buddy punching.
4. **Grace minutes and "3 lates = half day"** type rules, deducting leave before LOP.
5. **2nd and 4th Saturday, rotating shifts, night shifts** (overstay up to 12 h) and **split shifts** for retail and restaurants.
6. **OT at 1.5x or 2x** of a chosen component, with **monthly and quarterly caps** for Factories Act limits, and an **OT payslip**.
7. **Comp-off when someone works a holiday**, and no double claim of OT plus comp-off.
8. **Regularisation and short-leave (permission) requests** with monthly caps and auto-approve.
9. **Attendance cycle different from the payroll month** (for example 26th to 25th), with a lock once finalised.
10. **LOP flows into payroll automatically** and payroll flags when attendance changed later.
11. **State muster registers** ready for labour inspections.
12. **Manager uploads the shift roster from Excel.**
