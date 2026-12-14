# Keka: Attendance, deep competitor notes

Researched 14 Dec 2026 from public sources only. No sign-ups, logins or forms were used.

## Method and sources
- **Help centre.** The pages at help.keka.com (`/admin/...` and `/hc/en-us/articles/...`) sit behind a Zendesk sign-in or a Cloudflare 403. The public Zendesk Help Center API (`https://help.keka.com/api/v2/help_center/en-us/articles.json`) does work. It returned all **2,435 articles in 278 sections** as of 14 Dec 2026.
  - **231 articles were in scope for Attendance and all of them were read.** By section:
    - Leave & Attendance > Attendance Tracking (19);
    - Leave & Attendance FAQs > Attendance Tracking (79);
    - Managing Shifts, Weekly Offs & Holidays (15) and its FAQs (23);
    - Overtime (6) and the Overtime FAQ (1);
    - Leave & Attendance Reports (7) and the Reports FAQs (18);
    - Leave & Attendance > Feature Updates (6);
    - attendance-related Feature updates from 2025 and 2026 (24, incl. the Keka Kiosk launch note);
    - FAQs > Leave & Attendance (11, mostly video stubs);
    - Admin Actions video academy (8), Employee Actions (1), the Employee's User Guide (4);
    - Manager Actions (5, incl. regularising in the Kiosk app);
    - Mobile App > Leave & Attendance (4);
    - timesheet items that touch attendance (3 PSA feature updates).
  - There is no separate Kiosk section in the API dump; Kiosk is covered by the launch note and one manager article.
  - A few in-scope feature updates are about Leave, Perform or PSA invoicing, not attendance (noted where useful, otherwise skipped).
  - Each block cites its source. A bare number such as `39946633063697` is a help-centre article id. Open it at `https://help.keka.com/hc/en-us/articles/<id>`.
  - "Upd" is the date the article was last updated, not the release date.
- **[marketing]** marks the keka.com product page https://www.keka.com/attendance-management-system (fetched 14 Dec 2026). These are vendor claims that I did not verify.
- Holidays are covered here from the attendance side. Holiday plans, floater holidays and the leave side are also covered in `leave-deep-keka.md`.
- Navigation paths are written as the help centre gives them. The module is called **Time Attend** (sometimes "Time & Attendance") in the left nav.

## Quick map of the Attendance module
- **Time Attend > Dashboard:** Attendance Summary, Attendance Analytics, Leave Summary and Leave Analytics tabs.
- **Time Attend > Attendance Tracking:**
  - Time Tracking Policy (the capture scheme), Penalisation Policy (the "tracking policy");
  - Time Tracking Policy Allocation, Penalisation Policy Allocation;
  - Regularize & Cancel Penalties (bulk).
- **Time Attend > Shifts/Weekly Offs & Holidays:**
  - Shifts & Weekly Offs (Shifts, Weekly Offs, Shift & Weekly Off Rules);
  - Holidays;
  - Shift Allowance (Shift Allowance Code, Shift Allowance Policy);
  - Scheduler add-on (Shift Board, Shift Rotation, Multiple Shift Board);
  - Assignments (Shift & Weekly Off Assignments, Shift Allowance Assignments, Shift & Weekly Off Rules Assignments).
- **Time Attend > Overtime:** Policies, Overtime Policy Allocation, Pay Codes, Import Overtime Policies.
- **Time Attend > Approvals:** tabs per request type, for example Leave, WFH/OD, Overtime, regularisation and shift requests. Import Overtime Requests also lives here.
- **Time Attend > Reports:**
  - Leave Reports, Attendance Reports, Negligence Reports, Punctuality Reports, Attendance Request Reports;
  - Scheduled Reports, Custom Reports.
- **Time Attend > Settings:**
  - General: Attendance tracking settings, Attendance Display Settings, Additional Settings;
  - Geo Locations (incl. the Employees sub-tab);
  - Device Clocking: Summary, Location & Groups, Manage Access Area.
- **Employee profile > Job > Employee Time:**
  - Attendance Number, Time Tracking Policy, Attendance Penalisation Policy;
  - Shift Policy, Weekly Off Policy, Holiday List/Calendar, Shift Allowance Policy, Overtime Policy;
  - Disable Attendance Tracking toggle, "Employee can work in multiple shifts".
- **Employee profile > Time > Attendance:** Logs & Requests. Admins act on behalf of the employee here.
- **Me > Attendance:**
  - Attendance Stats, Timings, Actions (Web Clock In, Remote Clock In, WFH, OD, Partial Day), Attendance Policy;
  - Logs & Requests: Attendance Log, Shift Schedule/Calendar, Attendance Requests, Overtime Requests, Shift/Weekly-off Requests.
- **My Team > Attendance:**
  - Attendance Approvals, OT, Bulk Regularisation, Shift & Weekly Approvals;
  - Efforts/Punctuality, Negligence, Employee Assignment, Reports.
- **Global Settings:**
  - Communications > Event Triggers > Attendance;
  - Data Imports > Attendance;
  - Roles & Permissions.

---

## 1. Attendance capture (Time Tracking Policy)

### Time Tracking Policy setup
- A Time Tracking Policy (older name: "capture scheme") defines how attendance is recorded.
- Path: Time Attend > Attendance Tracking > Time Tracking Policy > +Add Time Tracking policy. Pick the capture methods, name the scheme, and configure each method in the left panel. The right panel shows help text. Save each method before switching.
- To add a method later, open the policy > pencil > Add time tracking methods. [39946785598993]
- The methods are Web Clock In, Mobile Clock In, Remote Work (WFH/OD) and Regularise (Adjustment, Regularisation, Partial Day, Past-date restrictions). You can set an approval chain for all regularisation requests.
- Biometric device configuration is handled separately, through Keka Support.
- Src: 39946633063697 (Upd 2026-08-13)
- An employee sees their own Time Tracking Policy and Penalisation Policy at Me > Attendance > Attendance Policy. [39946690402321]
- Change one employee's policy: profile > Job > Employee Time > hover Time Tracking Policy > pen. Choose "Correction of Data" (fixes a past error) or "Attendance Time Tracking Policy Change" (a transition), pick the policy, then Update. [39946690183825]
- Onboarding (Dec 2025):
  - one-click attendance templates (for example a standard 9 AM–6 PM setup);
  - skip paths for policies that do not apply, such as Penalisation and Overtime;
  - in-flow guidance for self-serve setup.
  - Src: 43010881192977 (Upd 2026-01-20)

### Web clock-in and IP restriction
- Web Clock In is meant for office staff. Options: a mandatory comment at first clock-in, and **Enable IP restriction** (select one or more IPs, +Add more). Unchecking the restriction removes all IP limits. [39946613979665; 39946498852881]
- Location is **not mandatory** for web clock-in. If the browser's location prompt is denied, the punch is still recorded but no location is captured. [39946622273041]
- IP audit: Time Attend > Reports > Attendance Request Reports > **Web Clock-ins** lists each In/Out web punch with its IP address. A separate "Web Clock-ins (includes Forgot ID requests)" report includes web punches raised because an employee forgot their ID card. [39946665003665; 39946624223505; 39946516613777]

### Mobile / remote clock-in, geo-fencing, continuous punches
- Mobile Clock In options:
  - geo-fencing (clock-in/out only inside designated areas);
  - automatic location capture every X minutes;
  - a mandatory comment for the first clock-in;
  - an approval chain for the first clock-in.
  - [39946633063697]
- Location access is **mandatory** for Mobile Clock-in; no punch is recorded without it. It works in a browser and in the app; the app gives more accurate location. [39946622273041]
- Enable or disable remote clock-in per policy with the Mobile clock-in toggle. It takes effect immediately. [39946615276177]
- Geo locations:
  - In the policy: Mobile clock-in > enable geo-fencing > Choose location (search, set radius) > +Add more. [39946686482449]
  - In settings: Time Attend > Settings > Geo Locations > +Add Location (type an address or drop a pin, set a radius in metres) > Assign Employees (filter by department, location or time tracking policy) > Confirm. [39946686482449]
  - View or remove assigned employees: click the number under Employees Assigned, then use the Delete icon or bulk Remove. A removed employee may then be able to clock in from anywhere, depending on the policy. [39946736681105; 39946634095761]
  - Bulk import: Geo Locations > Import Employee Geo Locations. The template columns are Employee Number, Employee Name, Location Name. [39946568814097]
  - Employee Geolocation Report: Time Attend > Settings > Geolocations > Employees > Download. Excel with 2 sheets, "Employees with Assigned Geolocations" and "Employees Without Geolocations". Admin only. [39946853420305 (Mar 2025); 39946793106961]
- Continuous Punches:
  - Prerequisite: Enable Mobile Clock In plus "Automatically capture employee location every X minutes". [39946587365521]
  - Report: Time & Attendance > search "Mobile Location Punches" > date range > Download. [50729426497169; 50729459369745]
  - Location punches can also be viewed via Reports > Attendance Request Reports > Mobile Location Punches (Excel/PDF). [39946610945297]
- Location pin in logs: on Me > Attendance > Attendance Logs, a pin sits between Attendance Visual and Effective Hours. Admins see the same pin on the profile. The Remote Clock-ins and Mobile Location Punches reports give latitude, longitude and address. [39946662061841]
- Missing clock-out after leaving the geo-location:
  - Phone checks: location permission set to "Always", Precise Location on, GPS and internet on, background run allowed, no battery optimisation.
  - Moving outside the geo-fence is **not a guaranteed automatic clock-out** unless the configuration supports it.
  - Src: 52475341331985 (Upd 2026-10-30)
- Offline attendance (Android only, May 2025): enable **Continuous Punching** in the app's Attendance Settings. Punches are stored locally and auto-synced when back online. Offline punches are timestamped and flagged in logs and reports. [39946785089041]
- [marketing] The product page lists 8 capture modes: biometric, remote clock-in, geo tracking, continuous tracking, IP restrictions, facial recognition, selfie attendance (a selfie matched against the employee database) and timesheet-based. It also claims WiFi/IoT clock-in. Selfie attendance is **not described in any help article read.**

### Keka Kiosk (add-on)
- A dedicated attendance app for blue-collar and frontline teams, sold as an **add-on** to Time & Attendance (launched Mar 2025).
- Capabilities:
  - face recognition check-in/out at a fixed shared device, with no personal phones or ID cards;
  - works **offline** (stores locally, syncs when online);
  - supports multiple locations;
  - real-time sync to HRMS and payroll;
  - claimed to prevent buddy punching.
- Linked guides (titles only): Kiosk Employee View; Create a new Kiosk and Key; Regularise in Kiosk; Sync unsynced data.
- Src: 39946777733521 (Upd 2025-12-22)
- Regularise in Kiosk: Kiosk app > People > My Reports > employee > Attendance Logs > three dots > Regularize Logs > + Add time logs > Update logs. Available to managers for their reports. [39946870443281]

### Biometric devices
- Four integration methods (biometric devices only):
  - **SQL** (MS-SQL only). Pros: customisable, reliable. Cons: needs SQL knowledge; some devices cannot export to SQL.
  - **SDK** (needs the manufacturer SDK). Real-time, but more complex to build.
  - **Push** (the device pushes to Keka at intervals). Hands-off, but not all devices support it and it needs a stable network.
  - **API**. Device-agnostic and the most scalable, but older devices may lack API support.
  - "Our team will handle the integration process." API and Push need less maintenance than SQL or SDK.
  - [39946668716817; 39946694933009 (Upd 2026-12-14)]
- Keka Sync tool (used for SQL, SDK and Push):
  - Minimum: Windows 10, Pentium 4 or higher, 4 GB RAM, ~500 GB disk. [39946719141265]
  - Another FAQ says Windows 8+ servers only. [39946737843089]
- Standard prerequisites:
  - devices on the LAN;
  - the sync PC always on and online;
  - correct device date, time and time zone;
  - **the attendance number in Keka matches the device user id**;
  - the firewall whitelists host `a.keka.com` on ports 80/443;
  - AnyDesk installed for remote support.
  - Assign premises to devices only after these checks, or attendance summaries may be wrong.
  - [39946719141265]
- MS-SQL details needed: Server Name, Database Name, Auth Type, Username, Password, Table Name.
  - Table columns: Device Number varchar(64), User ID varchar(64) (attendance number), Log Time datetime, Status varchar(64) (0=IN, 1=OUT), Log Index INT IDENTITY.
  - Single-device and multi-device table views are supported.
  - [39946719141265]
- Push/SDK details needed: device images (mandatory), serial number (Menu > System Info > Device Info, mandatory) and IP address (Menu > Comm > Ethernet, mandatory). For Push, set Cloud Server Settings > Server Address = a.keka.com.
- API details needed: device count, names, images and manufacturer. [39946719141265]
- A **static IP** is required for biometric integration. [39946567469201]
- Sync troubleshooting checklist: network, sync PC online, attendance number match, device date/time/zone, firewall host/ports. [52570150980113 (Upd 2026-12-14)]
- The "Attendance sync tool alert" email can be disabled at Global Settings > Communications > Event Triggers > Attendance. [39946556321297]
- Attendance number:
  - Set per employee: profile > Job > Employee Time > Attendance Number edit > New Attendance Number + note. [39946789223569]
  - Bulk: Org > Dashboard > Summary > Import Employee Job Details. The template includes Attendance Number, Weekly Off and Shift. [39946661473809]
  - Check whether a number is already used: Org > Dashboard > Employee Reports > Employee Master Details Report (Business Unit is mandatory) > column filter on Attendance Number. [39946573104657]
- Log handling:
  - **First Clock-in Last Clock-out**: Time Attend > Settings > General > Attendance tracking settings. Intermediate punches are ignored for hours, status, OT and payroll. [49499295037713 (Upd 2026-08-05)]
  - Pair subsequent logs: Settings > Device Clocking > Summary > device group > Manage Access Area > edit > "Yes. Group all the logs of this premise and pair subsequent logs". [39946655656977]
  - Missing swipes still show if pairing is incomplete. [39946660889873]
  - Display first and last punch: Settings > General > Attendance Display Settings > "Display First & Last Punch attendance entries". [39946661110929]
- Biometric Attendance Logs and Device Attendance Sync Logs reports need a **Support login**. [39946633093905]
- [marketing] Claims support for biometric, smart card, RFID, face and NFC devices ("200+" in one place, "1000+" in another), alerts to IT when devices fail, and recovery of offline device logs.

### Data imports
- Global Settings > Data Imports > Attendance covers Attendance Logs, Shifts & Weekly Offs, Holiday Imports, Shift Board Imports, Overtime Assignments and Overtime Requests.
- **Imported attendance data cannot be deleted from Data Imports.** [53675836343441 (Upd 2026-12-03)]
- "You cannot import clock-in/out times for past dates from Excel." [50024753137681]

## 2. Policy assignment, exemptions and disabling tracking

### Allocation
- Time Attend > Attendance Tracking has two allocation tabs: **Time Tracking Policy Allocation** and **Penalisation Policy Allocation**.
  - Both filter by Department, Location or Current Policy, then multi-select > Update.
  - Penalisation allocation adds an "exempt from penalisation" checkbox and an **Effective Date Range**.
  - Policies can also be changed from the employee profile Job section.
  - [39946708595217 (Upd 2026-02-19)]
- Remove the penalisation policy from many employees: Penalisation Policy Allocation > select > Update > "Employees are no longer part of any Penalisation Policy" + Effective Date + No end date yet. [39946499967889]
- Remove it from one employee: profile > Job > Employee Time > Attendance Penalisation Policy edit > "Employee is no longer part of any tracking policy", Effective From/Up To, Note. [39946655761425]

### Rule-based assignment
- Keka auto-assigns leave and attendance policies to new hires, whether added in the UI or by bulk import.
- Rules can use Department, Location, Job title, Worker type, Business unit or Probation status.
- Path: Time Attend > Attendance Tracking > Time Tracking Policy > a policy > Rule-Based Assignment panel > Add Rule. [39946853937041]
- Reassignment on internal moves:
  - Trigger: a change of department, designation, location (or role).
  - The prompt reads "The assigned policies don't match the configured rules. Would you like to assign policies based on defined rules?"
  - A side panel shows old vs new policies, checkboxes and an effective date, then Assign Policies.
  - Covers Attendance, Shift, Holiday calendar and WFH policies. **Leave plan reassignment is not yet supported.** Admins can override.
  - Paid **Strength Plan add-on at ₹10 per employee per month.**
  - [39946844994961; 39946844916113]

### Exemptions
- New joiners: Time Attend > Settings > General > Additional Settings > "Exempt employees from all penalization for 'x' days after their joining date". [39946656877329]
- Disable attendance tracking (for CEOs, CTOs and similar):
  - During onboarding: step 3, Time Tracking Policy section.
  - Later: profile > Job > Employee Time > Disable Attendance Tracking.
  - Effect: time tracking and overtime policies are disabled from the current day (past records stay). The employee is excluded from attendance reports, absconding records, policy assignments and dashboards, and is never penalised.
  - **No bulk disable.**
  - The article contradicts itself: it says assigned shifts, weekly offs and allowances are auto-disabled, and also that shifts and weekly offs stay active for payroll.
  - Src: 39946769593489 (Upd 2026-04-07)

## 3. Hours, breaks and the day definition

### Gross vs effective hours
- **Gross** = first clock-in to last clock-out, including breaks.
- **Effective** = the sum of in-to-out periods, excluding breaks. [39946601153041]
- Show both on profiles: Settings > General > Attendance Display Settings > "Display ____ work hours of employees as daily work hours" = Both Gross & Effective. [39946686657681]
- Attendance Display Settings stay **organisation-wide** even under RBAC. A scoped admin's change applies to everyone. [51706879086481]

### Fixed break timings
- Shifts > select a shift > Track Shift Versions > Update > pick the days > "Add fixed break timings" (start/end, + for more breaks). [41812045095569 (Upd 2026-06-16)]
- Fixed breaks apply only to regular shifts, not flexible ones.
- Validation messages: "Break time must fall within the shift duration." and "Break duration must match the difference between break start and end time."
- Effective hours = shift hours with work done inside a scheduled break nullified and unsanctioned break time deducted.
- Example: with a fixed break of 1–2 PM, a break taken 1:30–2:30 gives a 30-minute penalty.
- Penalty text: "An additional break of [X] minutes was taken between [Start] and [End], beyond the scheduled break duration."
- Src: 39946839110929
- There is **no "clock in for break/lunch" feature**; you set break times in the shift instead. [39946530042513]

### Break Regularisation (GCC/FR, Jan–Feb 2026)
- Breaks are auto-detected from gaps between swipes within shift hours. Breaks outside shift hours are ignored. Time fields are locked unless the user has an override permission.
- The employee picks a reason per break from a predefined list. Multiple breaks per day are allowed, and the employee can submit all or some of them. **Unsubmitted breaks count as unpaid.**
- A supervisor approves or rejects the whole request or each break, individually or in bulk. Approved breaks are marked Regularised.
- Effective hours = Shift Duration – Unapproved Break Duration. Leave deduction can trigger if effective hours fall below the threshold.
- Every decision is logged with a timestamp and the approver.
- Src: 43922826184593; 44257194699537; 43922862278417; 44656473238929

## 4. Penalisation (tracking) policy: late, early, short hours, absent, missing logs

### Policy structure
- Path: Time Attend > Attendance Tracking > Penalization Policy > +Add > pick parameters > name.
- **Basic Information** sets how penalties are applied: **Loss of Pay** or **Deducted Paid Leave**. It also sets a buffer period.
- Sections:
  - **No Attendance:** leaves to deduct per day of no attendance; optional penalty for short hours; consider adjacent holidays/weekly offs.
  - **Late Arrival:** by number of incidents or total hours late; grace period in minutes; exempt N incidents per week or month; leaves deducted after the buffer.
    - Advanced: ignore if effective/gross hours are completed; scale deduction by lateness; rule for late arrival plus short hours together; penalise lateness caused by missing logs.
  - **Work Hours:** penalise effective or gross shortage per day, week or month; "less than assigned shift hours" rule; a built-in hours-to-percent calculator; exclude hours outside shift timings; penalise shortage caused by missing logs.
  - **Missing Logs:** exempt N days per week or month, then deduct; ignore if the employee exceeds shift hours by X%.
- Editing goes through **Versions** > edit > a **future Effective Date** (past dates cannot be chosen).
- Employees get alerts and profile banners when a policy changes mid-cycle.
- Src: 39946747232529 (Upd 2026-11-03); 39946559810065; 39946568943889; 39946623701905
- Approved hourly or quarter-day leave automatically reduces expected hours and in/out expectations before late, missing or short-hour penalties are evaluated. The adjusted hours show in the Attendance Summary. [39946853921937 (Jun 2025)]
- Specific setups:
  - "No show if worked less than X gross/effective hours" (No Attendance section). [39946618562705]
  - "Mark absent if less than X% of shift hours" (Work Hours section, % of shift hours > leaves deducted, +Add rule for tiers). Week/month periods can pick a specific weekday or date. [39946736882833; 39946557222929]
  - "Ignore late arrival penalty when employee completes desired Effective/Gross hours". [39946532847505]
- **Sandwich rule for no attendance:** "Penalise adjoining holiday / week-off if there are X or more days of no attendance". Applies to everyone on that policy. [39946737693713]
- Absconding:
  - The No Attendance rule tracks and penalises missed days. Set Deduct = 0 to only send irregularity emails.
  - It **does not start an absconding workflow** automatically. [53055678946065]
  - AWOL is handled through the existing Absconding process. [52585626217233]
  - The dashboard leave stats show an AWOL count. [39946713038609]

### Early Leaving penalisation (Aug 2026)
- A new method, separate from Late Arrival and Short Hours. Path: Penalisation Policy > policy > versions > pencil > Penalisation Method = Early Leaving.
- Criteria: number of incidents (for example 3 per month) **or** total early-leaving hours (for example >2 h per month).
- Grace minutes (for example 10). Grace exemptions per week or month (for example 2 per week, 4 per month).
- Leave deduction "for every X days deduct Y". Ignore if effective/gross hours are completed. Penalise when missing logs cause the early leave. When both thresholds are crossed, apply one penalty or both.
- Before this release the engine covered Late Arrivals, Short Hours, Missing Swipes and No-Shows.
- Who can configure it: Global, HR and Attendance admins, or anyone with permission to manage attendance policies.
- Src: 49983880761233; 49983867942929

### Cycles and effective dates
- Cycles are Daily, Weekly (Mon–Sun) or Monthly (1st–last).
- A policy assigned mid-cycle starts tracking at the **next full cycle**. Example: effective Tue 22 Jul gives penalties from Mon 28 Jul. This is by design, to avoid retroactive penalties. Workaround: change the cycle start date (not recommended). [39946839772817; 39946801463441]
- Changing frequency mid-cycle (for example weekly to monthly on 15 Oct) applies from the next cycle (for example 1 Nov). Penalties already calculated stay; there is no recalculation. [39991534929425]

### Penalty reminders and payroll link
- Penalty prevention alerts: Global Settings > Communications > Event Triggers > Attendance > Add New Event > "Employee Penalty Reminder Notification" > Send Email, with a filterable recipient list and an editable template.
- Frequency is automatic by buffer: up to 3 days gives 1 reminder, 4–6 days gives 2, 7+ days gives 4. [39946845188241]
- Penalisation turns into LOP when thresholds are crossed (for example 3 missed swipes = 1 LOP day). Keka "may first deduct from available paid leaves (if allowed)".
- Visible in Payroll > Run Payroll > **Leave, Attendance & Payable Units**. [39946662129169]

## 5. Regularisation, attendance adjustment, partial day

### Types
- **Attendance Adjustment** (add or edit time logs; penalties may still apply if the logs fail the policy).
- **Attendance Regularisation** (exempt the day from penalisation; only a note is needed, no logs).
- Each can be limited by number and time window. The organisation can enable one or both. [39946614770321; 39946633063697]
- Employee path: Me > Attendance > Logs & Requests > Attendance Log > three dots on the date > Regularize. The screen shows the remaining regularisation balance. [39946870714385]
- On behalf of an employee: profile > Time > Attendance > Attendance Log > three dots > Regularize, then choose "Add/update time entries" or "Raise regularization request to exempt this day", add a note, Request. [39946625324049]
- Settings: Time Tracking Policy > Update > Regularise section:
  - limit the number of requests per period;
  - limit how far back requests can go;
  - set a multi-level approval chain;
  - set the limit to zero to send every request for approval.
  - [39946525180305]
- Past-date limits:
  - "Let employees adjust/regularise up to X days after the incident".
  - Optionally a monthly cutoff date after which past-dated requests are blocked.
  - Takes effect immediately. [39946630587793; 39946574870801; 39946633063697]
- **Regularisation cycle** (May 2026):
  - The window follows the organisation's configured cycle boundary (for example a reset on the 25th) instead of the calendar month.
  - A penalty raised on 28 June can be regularised immediately.
  - Changes apply only to future penalties. Previously locked penalties are not unlocked.
  - Organisations without a custom cycle keep calendar-month behaviour.
  - Src: 48302773492241; 50024753137681 (Upd 2026-12-03)
- For overnight/multi-day shifts (Dec 2025), regularisation follows the shift end and day definition, not the calendar day end. [43011087872017]
- Regularisation to leave:
  - **Cancel the regularisation first**, then apply leave for the same dates.
  - A manager does this from profile > Time > Leave > Request leave. Leave requested this way is **auto-approved**.
  - Src: 49461024024465; 49461002083217
- Holiday list correction:
  - After a backdated holiday-list change, Keka Support must recalculate the attendance summary.
  - **Recalculation erases existing Regularization Requests** (WFH/OD stay). [39946643612049]

### Partial day
- For late arrival, early departure or time out during the shift ("Employees can request permission for coming late, leaving early, or any time during the shift hours").
- Rules:
  - total minutes allowed (for example 30–120);
  - a frequency cap per week, month, quarter, half-year or year;
  - maximum minutes per instance or cumulative over a period;
  - limits by minutes or by number of times;
  - restrictions for early departure or shift absences;
  - mandatory comment and/or prior notice.
  - [39946647516433; 39946571949073; 39946633063697]
- Partial Day requests are attendance requests, **not in Leave History**. Find them at Me > Attendance > Logs & Requests > Attendance Requests > Partial Day.
- No edit; cancel and re-raise instead. [52475491664145; 52475488818833]

### Bulk regularisation and penalty cancellation
- Time Attend > Attendance Tracking > **Regularize & Cancel Penalties**: date range + status > select employees > Regularise.
- **Bypasses the approval workflow.** Records show "R" in reports.
- Use cases: biometric failure, sync issue, policy change, company event.
- Oct 2025: tab renamed, Bulk Regularisation moved first, and Incident Date and Penalised On Date columns added.
- Managers have a Bulk Regulation tab in My Team > Attendance.
- Src: 39946611032721 (Upd 2026-07-06); 41514767543953; 39946857859985

### Usage counters
- While applying for WFH, OD, Partial Day or Regularisation, employees see Total allowed, Used and Remaining.
  - Pending requests count as used.
  - Requests over the quota are blocked with an error.
  - A mid-cycle policy change does not affect already-approved requests.
- Also on mobile. Mobile error text: "Requested days exceed your available limit…".
- Src: 39946825111569; 48031016069521; 39946870714385

## 6. Work From Home and On Duty (remote work)

### Settings in Time Tracking Policy > Remote Work
- Options:
  - toggles for WFH and OD;
  - how often employees can request;
  - **half-day** WFH (first/second half);
  - **hourly WFH** ("This is an hourly WFH request" with a time range);
  - prior notice;
  - "Approval mandatory if requests exceed X times" plus Level 1..n approvers (Reporting Manager, Project Manager, specific people);
  - a total cap.
- Additional settings:
  - block requests on holidays/weekly offs;
  - block prior-date requests;
  - require attachments;
  - allow or block clock-in/out during WFH/OD.
- Src: 39946633063697; 39946498147601; 39946613720721; 39946570705553; 39946524561297
- **Backdated WFH is blocked while "Employees can clock in/out during remote work" is on**, because Keka then expects live logs. When it is off, shift timings are auto-logged. Also check the "within X days of incident" and "last date in month" limits. [53428602894993; 39946847666577]
- OD same-day only: enable "apply within [X] day(s) of the incident" and leave "[X] days of prior notice" unchecked. [39946737477521]
- Disabling WFH or OD is done per policy (Step 3 Remote Work). [39946686446353]
- **No setting auto-disables WFH during the notice period.** Assign such employees a policy with WFH off. [39946624831249 (Upd 2026-11-02)]
- WFH quota proration (May 2026):
  - Prorated by the remaining calendar days for mid-cycle joiners or probation completers.
  - Joiners on or before the period start get the full quota. Rounded **down to the nearest half day**.
  - Applies only to new allocations. [48300473264913]
- **Carrying forward WFH balances is not supported.** [39946825111569; 39946688266513]

### Admin actions
- Apply WFH on behalf: profile > Time > Attendance > Attendance Log > three dots > Apply WFH Request (dates, Full/First/Second half, notes, notify). [39946688266513]
- Cancel: profile > Time > Attendance > Attendance Requests > Cancel icon > optional reason > Confirm. [39946576386705]
- Revoke or reject: Time Attend > Approvals > WFH/OD, single or bulk. [39946679711889; 39946692333201]
- Flexible shifts with WFH (May 2026): the slot is recalculated at the first clock-in even if the WFH request is still pending, so late workers can clock out past midnight. [48299952356881]

## 7. Shifts

### Creating shifts
- Path: Time Attend > Shifts/Weekly Offs & Holidays > Shifts & Weekly Offs > Shifts > +Add Shifts. The two options are Create from scratch and Configure Shift Auto Assignment.
- Fields: Shift Name, Shift Code (internal id), Description; Fixed shift timings or Flexible work hours; timings per weekday; break duration; ⊕ for multiple instances per day. [39946616397329; 39946687639441]
- Versions: Track Shift Versions > View/Update/Delete.
  - **A shift version that was assigned, or whose effective date is past with employees on it, cannot be deleted.** [39946616397329; 39946687639441]
- If no shift is assigned, the **default shift** applies to everyone. [39946685929489]

### Flexible shift and slot duration
- Flexible Work Hours option: "Employees are expected to complete defined Gross hours once they come in" (gross hours + break duration). Advanced: **Maximum Shift Duration**. [39946625742737]
- **Slot Duration** is the maximum time a session stays open after clock-in, not the required hours. Example: a 16 h slot from 9 AM lasts until about 1 AM. Optional auto clock-out at the limit. [52906939576977 (Upd 2026-11-11)]

### Auto shift assignment
- Assigns the shift from the **first punch time range**.
  - Example: 7:30–10:30 gives Morning 9:30–5:30 with a 12 h maximum window; 10:30–4:30 gives Afternoon; 4:30–7:30 gives Evening 7:30 PM–1:30 AM.
- Rules per row: punch range, shift timing, break, Maximum Slot Duration (auto clock-out). Add rows until 24 h is covered. A punch in an uncovered gap is mapped to the last shift (a warning appears; you can proceed anyway).
- A default shift covers weekly offs, holidays and missed punches, which prevents LOP.
- Warnings:
  - first punch = in, second = out;
  - an early clock-out blocks the next shift that day;
  - **missed punch-ins cannot be regularised**;
  - **not compatible with OD/WFH**;
  - **only one Auto Assigner shift per account** (labelled "Auto Assigner").
- Available to Global Admins, HR and permitted managers.
- Src: 39946624203409; 39946616397329
- Advanced Auto Shift Assigner (Dec 2025):
  - Better overnight and multi-day handling based on the day definition.
  - A missing in-punch with an out-punch inside the default slot gives "Present with missing logs" (previously Absent). Outside the slot it gives "No entries logged". Adding the in-log re-runs assignment.
  - A policy change uses the version active on the day.
  - Src: 43011087872017

### Multiple shifts (Oct 2026)
- Up to **3 non-overlapping shifts per day**. Enable it on profile > Job > Employee Time > "Employee can work in multiple shifts". After that, allocation goes **only through the Multiple Shift Board** (Add Shift per date).
- The employee picks the shift at clock-in. A separate in and out per shift is mandatory. Attendance, effective and gross hours are tracked per shift.
- **Web and Mobile clock-in only** for multiple shifts. Missing punches are fixed via Attendance Adjustment (Add Logs).
- OT per shift or across the day. Penalisation per shift or across all shifts (late, early exit, grace).
- Shift change requests are applied after approval. Board managers may assign any job code.
- Target industries: hospitality, healthcare, retail, BPO, GCC.
- Src: 49548664317457; 49548508476049

### Shift auto-assign on parameter change
- See Section 2 (Strength add-on).

## 8. Scheduler, assignments and employee shift/weekly-off requests

### Scheduler add-on
- Path: Time Attend > Shifts/Weekly Offs & Holidays > Scheduler.
- **Shift Board:**
  - Name, Description;
  - "Board managers can assign only predefined shifts" / "only weekly-offs";
  - limit managers to their BU, Location or Department;
  - assign Board Managers;
  - +Add Employees (filter by Dept, Location, BU, Shift, Weekly Off);
  - three dots > Update Shift/Weekly Off (a note is required) > **Publish Changes**;
  - Excel import with codes **WO** (full), **WOF** (first half) and **WOS** (second half) weekly off, then Publish.
- **Shift Rotation:**
  - Name, number of shifts (each with its own name and icon), weekly off and timings per shift;
  - "For how many week(s) does each shift last?", start date, teams;
  - Manage Employee Allocation: move within, move from another rotation, or pick unassigned; effective date; "Move n employees".
- Src: 39946613837073; 39946666949521 (Upd 2026-05-11)

### Assignments tab
- Single or multi-select Update Shift/Update Weekly Off with an effective date range and "This shift doesn't have an end date yet".
- **Any attendance adjustments already made for that duration are deleted** when a new assignment is applied.
- Bulk: Import Shifts & Weekly Offs, a template for the next month with a dropdown of valid shift codes only.
- Src: 39946711203601; 39946496967825; 39946687639441
- Profile edit: Job > Employee Time > Shift Policy edit. Reason: "Correction of shift timings" or "Assigning upcoming shift timings". The weekly-off equivalents work the same way. [39946665116945; 39946662834577]

### Shift & Weekly Off Rules
- Path: Shift & Weekly Offs > Shift & Weekly Off Rules > + Add Rules (Name, Description).
- Shift assignment requests: which shift schedules, when they can be raised, how many times, approval levels.
- Weekly off requests: when, how often, approval levels.
- A rule linked to an active employee cannot be deleted.
- Employees can request a shift on a weekly off/holiday, or a shift change on weekdays, if the admin enables it.
- Assign via Assignments > Shift & Weekly Off Rules Assignments.
- Src: 39946624296849 (Upd 2026-07-07); 39946711203601
- Employee side: Me > Attendance > Logs and Requests > Calendar > Request Shift Change / Request Weekly Off. A shift and weekly off must already be assigned. [39946813188497]
- Manager side: My Team > Attendance > Shift & Weekly Approvals. [39946857859985]

## 9. Weekly offs
- Path: Shifts & Weekly Offs > Weekly Offs > +Add Weekly Off: Name, select days, then **Customize** each day as full day, first half or second half.
- Track Weekly Off Versions > View/Edit/Delete. Versioned for audit.
- Src: 39946725502609
- **No dedicated "alternate Saturday / nth week" pattern is documented** in the weekly-off article. Per-week variation is done with the Shift Board/Rotation or monthly Excel import. [39946725502609; 39946666949521]
- Weekly OT rule: on a weekly off, all hours worked are paid, except on a half-day weekly off. [39946575408145]

## 10. Holidays (attendance side)
- Path: Time Attend > Shifts/Weekly Offs & Holidays > Holidays > +Add New Holiday Plan.
  - Name + **country**, then pick from the country's holiday list.
  - Mark holidays Optional/Floater.
  - **Multiple calendars** by location or region. [39946778402449; 39946736079889]
- Add a holiday: +Add Holiday (name, date, Optional toggle, Special toggle) > green tick. Bulk: three dots > Import from Excel (Name, Description, Date, Floater). [39946572846097; 39946525259665]
- Next year's holidays can go into the same list; no new list is needed per year. [39946525259665]
- **Past-dated holidays cannot be deleted.** Date change uses the Update icon. [39946627805841; 39946653056913]
- Unplanned holiday (late government declaration, emergency closure): +Add Holiday on the plan. It applies immediately. [46153305273233]
- Floater and Mandatory can be switched at any time. [39946623752209]
- **Special holiday** toggle allows a higher OT rate (for example Republic Day). [39946813334033]
- Assignment:
  - Per employee: profile > Job > Employee Time > Holiday List > "Holiday Calendar Change" or "Correction of data" (which allows an effective date).
  - Bulk: via Import Employee Job Details. **Correction of data is not supported in bulk.**
  - [39946643612049; 39946778402449]
- **A holiday cannot be assigned to a single employee.** Workarounds: a separate calendar, apply leave, or adjust attendance. [48375521330449]
- **A holiday added after the date is not reflected automatically**; recalculation is needed. The holiday also must exist in the employee's assigned list. [39946855861649]
- Employees view the year's holidays on the Home > Holidays widget > View All. [39946615892881]

## 11. Shift allowance
- First create **Shift Allowance Codes**: Shifts/Weekly Offs & Holidays > Shift Allowance > Shift Allowance Code > + Add.
  - Fields: Name, Description, Pay Code, and a **formula** in JavaScript syntax with salary components in brackets, for example `[CTC]`, `[Basic]`. BODMAS order applies.
  - Global Payroll supports several pay-code methods; **India Payroll supports only one method**.
- Then a **Shift Allowance Policy** (scratch or template).
  - Application criteria: **by clock-in time** or **by shift**.
  - For clock-in based: "Exclude flexible shift employees" and "Restrict allowance if shift hours are not completed".
  - Versions: View/Edit/Delete. A past-dated policy cannot be deleted; editing creates a new version.
- Examples: night shift after 10 PM, weekend shift bonus, peak-hour support.
- Troubleshooting: formula syntax errors, or hours not met.
- Src: 39946741606929 (Upd 2026-07-29)
- Assign:
  - per employee: profile > Job > Employee Time > Shift Allowance Policy (Effective From, No End Date);
  - in bulk: Assignments > Shift Allowance Assignments > Update shift allowance policy;
  - remove with "Employees are no longer part of any Shift Allowance Policy".
  - [49060357248401; 39946711203601]
- The Shift Allowance Details report lists recipients. [39946612402193]

## 12. Overtime, comp-off and pay codes

### Overtime policy
- Path: Time Attend > Overtime > Policies > Add Overtime Policy (from scratch or from a template).
- Basic: name, description, **Daily or Weekly** OT, **Gross or Effective** hours.
- Day types: **Working Day** (hours beyond the shift), **Weekly Off** (all hours, except half-day weekly off) and **Holiday** (all hours). Each one is **Pay** or **Comp-off**.
- Pay options:
  - which hours count: all extra, before shift or after shift;
  - hours considered + Pay Code;
  - ignore OT below X hours;
  - half-day leave handling.
- Comp-off options:
  - credit by rate/factor per OT hour, or full/partial days by OT hours;
  - which hours count;
  - credit rate;
  - minimum threshold;
  - **leave type to credit** (for example Comp Off, Special Leave);
  - hours per full comp-off day.
- **Extended OT rate rules**: a different rate after a threshold, for a set duration, with its own pay code.
- Decimals: keep as decimal, or round up, down or to nearest at an interval.
- Requests & approvals:
  - "Employees need to inform their managers in advance" (then only approved OT counts);
  - prior notice and maximum days in advance;
  - comment required;
  - maximum OT hours per request;
  - past-dated requests allowed, how many days back, and a monthly cutoff date;
  - approval chain.
- Edits go through Versions with an effective date.
- Src: 39946620393361; 39946575408145; 39946497052177
- Allocation:
  - Time Attend > Overtime > Overtime Policy Allocation > select > Update Overtime Policy (Effective From/To, or "Overtime doesn't have end date yet").
  - Excel via **Import Overtime Policies**.
  - [39946612312721; 39946556321297]

### Pay codes
- Path: Overtime > Pay Codes > Add Pay Code. Fields: Name, Description, Pay Code (about 3 characters recommended).
- Three methods:
  - **multiple of hourly rate** (for example ₹500 × 2);
  - **fixed amount per OT hour**;
  - **lump sum** (for example derived from CTC or a daily allowance).
- Without the Payroll module, pay codes can be created but **rates do not apply**.
- Src: 39946765254673

### Weekly OT approval chain (Aug 2026)
- Path: Time & Attendance > Overtime Policy > Weekly Overtime Settings.
- Modes:
  - (1) the system calculates weekly OT, creates the request and routes it for approval; pay or comp-off follows approval;
  - (2) the system calculates and processes automatically, with no request and no approval.
- Daily and weekly OT policies coexist independently. Previously processed weekly OT is unchanged.
- Src: 49984319712529; 49984286388369

### Custom OT events and holiday-specific rates (Sep 2026)
- "Define different pay rates for specific holidays": lists holidays from active plans; set a rate per holiday.
- **Custom Overtime Events** (for example Emergency Response): Add OT Event (name + rate). Enabled by default; several are allowed per policy.
  - **Pay only, no comp-off.**
  - Employees pick the event in the OT request. A date-range warning asks them to select only the event dates. The approver's Inbox shows the event.
- Src: 51210798972817; 51210811475089

### Requests and bulk import
- Employee: Me > Attendance > Overtime Requests > Request Overtime.
  - Fields: date (a **future date** if the policy allows), hours, optional note, notify.
  - Admins see future-dated OT at Time Attend > Approvals > Overtime with a future date range.
  - Src: 39946669153041 (Upd 2026-10-30)
- Android: Me > Attendance (Time) > Raise Request > Overtime. Fixed and flexible OT. Auto-validates eligibility and limits. Managers approve on mobile (May 2025). [39946811992849; 39946865001873]
- **Bulk Import Overtime Requests** (Aug 2026):
  - Path: Approvals > Overtime > Import Overtime Requests.
  - Template columns: Employee Number, Name, BU, Dept, Location, OT Start Date, OT End Date, OT Hours, Overtime Type (custom only), Notes.
  - Day-wise (same start and end) or cumulative range.
  - Per-row validation:
    - errors: invalid employee, bad date, missing field, attendance conflict, duplicate;
    - warnings: no attendance found, soft threshold exceeded.
  - Valid rows proceed; an error file is produced; re-upload reprocesses only failed rows without duplicates.
  - Created as **Pending Approval** (never auto-approved).
  - Needs the "Apply for overtime (OT) on behalf of employees" permission. "Approve/Reject overtime (OT) requests" is a separate permission. The importer's scope is enforced.
  - Src: 49578006736273; 49578070699025

### Comp-off
- **Instant Comp-Off Credit** (Jun 2026):
  - Credit is added the moment the manager approves the OT request.
  - Fallback "Fetch pending comp-off credits" at Me > Leave or on the Apply Leave screen recalculates hours and approved OT. Message: "Comp-off credits fetched till {date time}…".
  - If attendance is later edited: with no leave applied, the balance is reduced; with leave applied, the balance is adjusted and **can go negative**. Message: "Comp-off credit recalled due to adjustment on {date}."
  - HR gets a warning before such edits. No duplicates; no credits for records before the release.
  - Src: 48024698901137
- Manual credit: profile > Time > Leave > Award Credit for Compensatory Off > Comp offs, dates, optional half day + reason > Confirm. [39946564274193]
- Leave plans are covered in leave-deep-keka.md.

## 13. Payroll link
- Penalisation LOP and leave deductions show in Payroll > Run Payroll > Leave, Attendance & Payable Units. [39946662129169]
- Approved breaks, OT pay codes and shift allowance formulas (CTC/Basic components) feed payroll. Only approved OT is paid when approval is on. [44257194699537; 39946765254673; 39946741606929; 39946620393361]
- The Regularisation cycle exists to avoid penalties being deducted in payroll before employees can act. [50024753137681]
- [marketing] "Integrated with Keka Payroll", syncing overtime and shift compensation, with LOP penalties for late arrivals or absences.
- No help article read describes an explicit "attendance lock/freeze for payroll month" control. Data import notes and the payroll FAQs cover this elsewhere.

## 14. Self-service: employee, manager, mobile

### Employee (web)
- Me > Attendance shows:
  - Attendance Stats (trend cards: on-time arrivals, average hours, compare periods);
  - Timings (the week's shifts, hover for hours and breaks, "View All Shifts");
  - Actions (Web Clock In, Remote Clock In, OD, Partial Day, WFH; varies by policy);
  - Logs & Requests (Attendance Log with effective vs gross, Shift Schedule calendar, Attendance Requests filter/cancel, Overtime Requests, Shift/Weekly-off Requests);
  - a 24-hour format toggle.
- Src: 39946840685969; 39946870714385

### Manager
- My Team > Attendance (sections for department, direct and indirect reports depending on role):
  - Attendance Approvals (regularisation, WFH/OD, remote clock-in, partial day);
  - OT;
  - Bulk Regulation (by date range);
  - Shift & Weekly Approvals;
  - Efforts/Punctuality (graphs + leaderboard);
  - Negligence (late, least hours, frequent breaks);
  - Employee Assignment (shift, weekly off, penalisation policy);
  - Reports (for example clock-in/out via search "clock").
- Src: 39946857859985; 52226825131793
- Admin Approvals hub: Time Attend > Approvals, tabs with live badge counts.
  - Bulk approve/reject with a select-all checkbox.
  - Filters: Business Unit, Legal Entity, Department, Location, Employee ID, date ranges, WFH/OD type, OT date. An Employee Number column on every approval table.
  - Src: 39946833656337; 42526802864273 (Upd 2026-01-05)

### Mobile app
- Me > Time > Attendance:
  - Clock In/Out (one tap);
  - three dots for Adjustment, Regularization, Leave, OD (with attachments), Partial Day (type + duration);
  - Raise Requests (WFH/OD/Partial/OT, notify others);
  - Logs and Shift; Request History.
- Leave section: Apply Leave (shows peers on leave), Leave Balance, Comp Off, Upcoming Holidays.
- Src: 39946863995153
- Upcoming Shifts (Sep 2026): Home > Me > Time > Logs and Shifts > Upcoming Shifts.
  - List view by default (date, shift name/time, type, effective hours, break). The current month starts from tomorrow.
  - Month selector and calendar view. "You don't have any shifts assigned" when empty.
  - Src: 51167859284881
- SSO: Entra ID, Google Workspace, Okta, OneLogin and JumpCloud via OAuth 2.0/OIDC, including mobile. **SSO inside an Android Enterprise Work Profile is not officially verified.** [52618223045009]

## 15. Notifications
- Event Triggers live at Global Settings > Communications > Event Triggers > Attendance. Documented events:
  - Employee Clock-In/Clock-Out Reminder Notification (push, with conditional criteria) [39946824768401];
  - Employee Penalty Reminder Notification (email, auto frequency) [39946845188241];
  - remote clock-in approve/reject emails (toggle per action type) [39946497546385];
  - Attendance sync tool alert [39946556321297];
  - irregularity emails for no attendance [53055678946065].
- Real-time **Notification Bell** (Jun 2025): browser notifications with sound and mark-as-read; opt-in prompt on first visit. [39946785952657]
- Policy-change banners and alerts on the employee profile when penalisation changes mid-cycle. [39946747232529]

## 16. Dashboard and reports

### Dashboard
- Time Attend dashboard tabs:
  - **Attendance Summary:** today's tiles (Total, Early/On Time, Late, WFH, OD, Remote Clock-In, Not In Yet, Holiday/Weekly Off, each with View Employees); past dates (Present %, Avg Work Hours, Avg OT Hours, Total Discrepancies); arrival and WFH/OD graphs as count or % with PDF/PNG export.
  - **Attendance Analytics:** leaderboards for Most Hours Worked, Overtime Hours, Work Hours Shortage, Most Breaks Taken, filterable by BU, Dept and Location.
  - **Leave Summary** (Paid, Unpaid, Sick, AWOL) and **Leave Analytics**.
- Src: 39946713038609; 39946619415313

### Standard reports (Time Attend > Reports)
- **Attendance Reports:**
  - Working Days & Effective Hours Summary, Worked on Holidays Summary, Attendance Status Report, Working Days Summary, Employee Attendance Report;
  - Attendance Exception Logs (request submission errors), Employees Time Assignments;
  - Overtime Breakup Details, Overtime Consolidated Hours, Overtime CompOff Details;
  - Shift Allowance Details.
  - [39946612402193]
- **Attendance Request Reports:**
  - Attendance Regularizations Summary, Partial Day Requests, Remote Clock-in Requests Summary;
  - Working Remotely (WFH/OD) Requests, Web Clock-ins (incl. Forgot ID), WFH/OD Clock-In/Out (coordinates), Remote Clock-ins (coordinates + address);
  - Mobile Location Punches, Overtime Requests, Shift & Weekly Off Requests, Web Clock-ins (IP).
  - [39946624223505]
- **Negligence Reports:** No Shows, Late Comers, Early Leavers, Missing Swipes, Frequent Breaks, Least Hours Worked, Penalized Leave (by cause). [39946741682833]
- **Punctuality Reports:** Arrival Details, Break Time Details, Average Work Hours, Daily Performance, Monthly Performance, Over Time Details, Monthly Over Time, First and Last Log, Biometric Attendance Logs and Device Sync Logs (both need Support login). [39946633093905]
- **Leave Reports** incl. Employee Compensatory Off Requests. **Scheduled Reports** for recurring delivery. [39946616347409; 39946610275089; 39946554704145]
- Common controls: date range, Advanced Filters (BU, Dept, Location), three dots to show/hide or filter columns, download Excel/PDF, Schedule. [39946624954257; 39946515524113]

### Custom Report Builder for T&A (Apr 2026)
- Report types:
  - Attendance Compliance/Exception (late, early, missing swipes, short hours, no shows, penalised leave);
  - Attendance Requests;
  - Attendance (shift and working hours);
  - Leave (encashment, leave and comp-off requests);
  - Attendance Summary (working days, hours, OT).
- Drag-and-drop columns, filters, grouping, aggregation (totals, averages), preview, save view, export, schedule.
- Privileges: View Custom Reports and Manage Custom Reports.
- Limits:
  - up to **12 consecutive months** per export;
  - no historical age restriction;
  - **150 columns maximum** (soft warning at 90%);
  - **no row limit**.
- Filters are mainly employee-level. Saved views are tied to their creator unless shared.
- Src: 45947206530961; 45797139032081

## 17. Roles, permissions and scoping
- **RBAC for Leave & Attendance** (Oct 2026):
  - Scoped admins manage configurations within a boundary of Legal Entity, Business Unit, Location, Department or Sub-Department. Previously only Global Admins could.
  - Covers: leave plans and year-end processing; holiday lists; shifts and weekly-offs and their rules; time tracking policies; penalisation (late-in, early-out, LOP); shift boards; rotations; geo locations; device clocking settings.
  - Out-of-scope configurations are hidden.
  - Leave plans can be edited only when the assignment is **fully** covered by the admin's scope; partial overlaps are hidden.
  - Global Admins are unchanged. **Attendance Display Settings stay org-wide.**
  - Src: 51706879086481
- **Advanced Scoping** for user roles (Jun 2026):
  - OR within a category, AND between categories via Nested Scopes (Location, Department, Business Unit, Sub Business Unit).
  - "Location == Delhi AND Location == Noida" returns zero employees.
  - Path: Settings > Roles & Permissions > User Roles > role > Manage Users for Role > + Add New.
  - Src: 47821169542289
- Named OT permissions: "Apply for overtime (OT) on behalf of employees" and "Approve/Reject overtime (OT) requests". [49578006736273]
- Early Leaving configuration: Global, HR or Attendance Administrators, or anyone with permission to manage attendance policies. [49983880761233]

## 18. APIs and timesheets
- **GET APIs** for WFH, On-Duty and Regularisation requests (Feb 2026, Keka API plan).
  - Filters: employee ids, date range, last modified; pagination.
  - Returns status, approver, comments and metadata.
  - Src: 44585982894097
- Timesheets (PSA, attendance-adjacent):
  - Timesheet policy start day selectable per policy (Projects > Policies and Settings > Timesheet Policy). All PSA plans, Jun 2025. [39946824238353]
  - Project-level time entries without tasks (Policies & Settings > Timesheet > Settings). [39946813428369]
  - [marketing] lists "timesheet-based attendance" as a capture mode.

## 19. Release notes 2025–2026 (attendance)
- **Mar 2025:**
  - Keka Kiosk add-on [39946777733521];
  - Employee Geolocation Report [39946853420305];
  - leave items: next-year leave application, leave expiry options [39946783707537; 39946799531665].
- **May 2025:** Android offline attendance (Continuous Punching) [39946785089041]; Android OT logging [39946811992849].
- **Jun 2025:**
  - Notification Bell [39946785952657];
  - hourly/quarter-day leave adjusts penalisation [39946853921937];
  - real-time usage counters [39946825111569];
  - PSA flexible timesheet start day [39946824238353].
- **Oct 2025:** Regularize & Cancel Penalties tab changes [41514767543953].
- **Dec 2025:** Advanced Auto Shift Assigner [43011087872017]; onboarding templates [43010881192977].
- **Jan 2026:** Bulk approvals filters [42526802864273]; Break Regularisation GCC [43922826184593; 44257194699537].
- **Feb 2026:** GET APIs for WFH/OD/Regularisation [44585982894097]; Break Regularisation [44656473238929].
- **Apr 2026:** T&A Custom Report Builder [45947206530961]; 12-month range [45797139032081].
- **May 2026:**
  - regularisation cycle [48302773492241];
  - flexible shift slot recalculation [48299952356881];
  - WFH proration [48300473264913].
- **Jun 2026:** Instant Comp-Off Credit [48024698901137]; mobile usage display [48031016069521]; Advanced Scoping [47821169542289].
- **Aug 2026:**
  - Bulk Import OT Requests [49578070699025];
  - First In Last Out setting [49499295037713];
  - Early Leaving Penalisation [49983867942929];
  - Weekly OT Approval Chain [49984286388369].
- **Sep 2026:** Custom OT Events + holiday-specific rates [51210798972817]; mobile Upcoming Shifts [51167859284881]; Continuous Punches report [50729426497169].
- **Oct 2026:** Multiple Shifts [49548664317457]; RBAC for L&A [51706879086481].

## 20. Gaps and not possible list (from Keka's own help centre)
- **Geo alerts:** no alert or email (to the client, manager or anyone) when an employee leaves a geo-fenced area. Leaving the fence is not a guaranteed auto clock-out. [49970945864209; 52475341331985]
- **Absconding:** the No Attendance rule does not start an absconding workflow automatically. [53055678946065]
- **Breaks:** no clock-in for break or lunch. [39946530042513]
- **WFH:**
  - no carry-forward of WFH balance [39946825111569];
  - no auto-disable of WFH during the notice period [39946624831249];
  - backdated WFH is blocked while clock-in during remote work is on [53428602894993].
- **Holidays:**
  - a holiday cannot be assigned to one employee [48375521330449];
  - past-dated holidays cannot be deleted [39946627805841];
  - retroactive holidays need a recalculation [39946855861649];
  - a backdated holiday-list recalculation erases regularisation requests [39946643612049];
  - "Correction of data" is not allowed in bulk holiday-calendar updates [39946643612049].
- **Imports:**
  - imported attendance data cannot be deleted [53675836343441];
  - past-date clock-in/out times cannot be imported from Excel [50024753137681].
- **Auto shift assigner:** missed punch-ins cannot be regularised, it does not work with OD/WFH, there is only one per account, and an early clock-out blocks the next shift. [39946624203409]
- **Multiple shifts:** maximum 3 per day, no overlaps, web/mobile clock-in only. [49548508476049]
- **Penalisation timing:** a policy assigned or changed mid-cycle waits for the next cycle; there is no recalculation of the current one. [39946839772817; 39991534929425]
- **Disabling tracking:** no bulk disable. [39946769593489]
- **Rule-based reassignment:** does not cover leave plans, and is a paid add-on. [39946844994961]
- **Overtime:**
  - custom OT events are pay only, no comp-off [51210798972817];
  - pay codes have no rates without the Payroll module [39946765254673];
  - imported OT is never auto-approved [49578006736273].
- **Device and platform limits:**
  - SQL integration supports MS-SQL only [39946668716817];
  - the sync tool runs on Windows only [39946737843089];
  - offline punching is Android only [39946785089041];
  - web clock-in location is optional, so it can be missing [39946622273041];
  - device sync and biometric log reports need a Support login [39946633093905];
  - SSO in an Android Enterprise Work Profile is not verified [52618223045009].
- **Shifts and policies:**
  - an assigned shift version cannot be deleted [39946616397329];
  - shift allowance and other policies with past effective dates cannot be deleted [39946741606929];
  - a new shift/weekly-off assignment deletes existing attendance adjustments for that period [39946711203601];
  - fixed breaks are not available for flexible shifts [39946839110929].
- **Reports:** maximum 12 months and 150 columns per custom report export. [45797139032081]

## 21. Stub articles (title only or a link to a video)
- Admin Actions video academy: 39946881021073, 39946835939729, 39946880917137, 39946760473233, 39946892502161, 39946852082833, 39946878467857, 39946889906577.
- Employee and Manager videos: 39946903818257, 39946712872465.
- FAQs > Leave & Attendance (video or "click here" stubs): 39946885142545 (cancel penalties in bulk), 39946913211281, 39946875156881, 39946880480017, 39946869442961, 39946897711249, 39946881477265 (leave accrual based on attendance), 39946889544977, 39946902651921, 39946880527761, 39946906305937.
- Read but not attendance (Perform/PSA invoicing): 39946814579473, 39946809108625, 39946829537809.

---

## Things Keka does that a small/mid Indian company would care about
- One Time Tracking Policy combines web clock-in (optional IP lock), mobile clock-in with geo-fence radius and periodic location capture, WFH/OD requests, and regularisation and partial-day limits.
- Biometric integration with four methods (SQL, SDK, Push, API), set up by Keka's team. It needs a Windows PC running the Keka Sync tool and a static IP.
- A Kiosk add-on with face recognition and offline sync for factory, warehouse and site workers who have no smartphones.
- Android offline punching that syncs later. Offline punches are flagged in logs.
- Penalties can be charged as **LOP or paid-leave deduction**. They are fully configurable:
  - late arrival with grace minutes and N free incidents;
  - early leaving;
  - short hours (day, week or month; gross or effective; % of shift);
  - no attendance with a sandwich rule on adjoining holidays/weekly offs;
  - missing swipes.
- Approved hourly or quarter-day leave automatically lowers expected hours, so short-leave days are not penalised.
- Proactive penalty-reminder emails before the buffer runs out, plus clock-in/out push reminders.
- Regularisation windows can follow a custom payroll cycle (for example the 25th) instead of the calendar month.
- Bulk regularisation and penalty cancellation for device failures. It skips approvals and marks days "R".
- Partial-day permission in minutes with weekly or monthly caps.
- Live WFH/OD/regularisation balance counters, with a hard block when over the limit.
- Shifts:
  - fixed or flexible;
  - fixed break windows with penalties for breaks taken outside the window;
  - auto shift assignment from the first punch for multi-shift plants;
  - up to 3 split shifts per day;
  - a Scheduler add-on with shift boards and weekly rotations;
  - monthly Excel roster import using WO/WOF/WOS codes.
- Weekly offs with half-day options. Holiday plans per country or location with floater, optional and special flags, and next-year dates in the same list.
- Shift allowance by shift or by clock-in time, with formulas on salary components. India payroll supports one method.
- Overtime:
  - daily or weekly, on gross or effective hours, separately for working days, weekly offs and holidays;
  - paid by multiplier, fixed per hour or lump sum, or converted to comp-off;
  - rounding and minimum thresholds; extended-rate tiers; holiday-specific rates;
  - an advance approval option;
  - month-end Excel import of OT chits.
- Instant comp-off credit when the OT is approved.
- Penalty LOP flows into Run Payroll > Leave, Attendance & Payable Units.
- Exempt new joiners for N days. Switch off tracking for senior leaders individually.
- Rule-based policy assignment for new hires. Re-suggested policies on transfer is a paid add-on at ₹10 PEPM.
- Manager team view: approvals, bulk regularisation, punctuality and negligence leaderboards, team reports.
- About 45 standard attendance reports plus a custom report builder (12 months, 150 columns, scheduled).
- Scoped admin rights by entity, BU, location or department for multi-site companies.
